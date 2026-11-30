import { Request, Response } from 'express';
import { z } from 'zod';
import { Order } from '../../models/Order.js';
import { getOrCreateCanteenSettings } from '../settings/settings.controller.js';
import { recordAudit } from '../../services/audit.js';
import { socketEvents } from '../../sockets/index.js';

const overrideQueueSchema = z.object({
  priorityScore: z.number().min(0).max(500),
  reason: z.string().min(3, 'Override reason is required for auditability').max(200),
});

const calculatePriorityScore = (order: any, now: Date) => {
  if (order.priorityOverridden && typeof order.kitchenPriorityScore === 'number') {
    return {
      score: order.kitchenPriorityScore,
      reason: `Manual Override: ${order.priorityOverrideReason || 'Owner priority boost'}`,
      isOverdue: now.getTime() > new Date(order.estimatedReadyTime).getTime(),
      isAtRisk: false,
    };
  }

  const waitMinutes = (now.getTime() - new Date(order.createdAt).getTime()) / 60000;
  const estReadyMs = new Date(order.estimatedReadyTime).getTime();
  const minsToEstReady = (estReadyMs - now.getTime()) / 60000;
  const isOverdue = now.getTime() > estReadyMs;
  let score = 50;

  // Starvation prevention: fairness boost up to +45 pts
  score += Math.min(waitMinutes * 2.5, 45);

  let reason = 'Standard Queue Ordering';
  if (isOverdue) {
    score += 30;
    reason = 'Overdue SLA Recovery Priority';
  } else if (waitMinutes > 12) {
    reason = 'Starvation Prevention (Wait > 12m)';
  } else if (order.pickupPreference === 'ASAP') {
    score += 15;
    reason = 'ASAP Order Priority';
  } else if (order.pickupSlot?.startTime) {
    const [slotHour, slotMin] = order.pickupSlot.startTime.split(':').map(Number);
    const slotTime = new Date(now);
    slotTime.setHours(slotHour, slotMin, 0, 0);
    const minutesToSlot = (slotTime.getTime() - now.getTime()) / 60000;
    if (minutesToSlot <= 20) {
      score += 25;
      reason = 'Scheduled Slot Window Imminent';
    } else {
      reason = 'Scheduled Slot Queued';
    }
  }

  const totalItemCount = order.items.reduce((sum: number, it: any) => sum + it.quantity, 0);
  if (totalItemCount <= 2) {
    score += 5;
  }

  return {
    score: Math.round(score),
    reason,
    isOverdue,
    isAtRisk: !isOverdue && minsToEstReady <= 5,
  };
};

export const getKdsFeed = async (_req: Request, res: Response) => {
  const now = new Date();
  const startOfDay = new Date(new Date().setHours(0, 0, 0, 0));

  const [activeOrders, readyOrders, completedCount] = await Promise.all([
    Order.find({ status: { $in: ['PLACED', 'CONFIRMED', 'PREPARING'] } }).sort({ createdAt: 1 }),
    Order.find({ status: 'READY' }).sort({ actualReadyTime: -1 }),
    Order.countDocuments({ status: 'COMPLETED', createdAt: { $gte: startOfDay } }),
  ]);

  const prioritizedQueue = activeOrders
    .map((ord) => {
      const p = calculatePriorityScore(ord, now);
      return {
        ...ord.toObject(),
        kitchenPriorityScore: p.score,
        schedulingReason: p.reason,
        isOverdue: p.isOverdue,
        isAtRisk: p.isAtRisk,
      };
    })
    .sort((a, b) => b.kitchenPriorityScore - a.kitchenPriorityScore)
    .map((item, idx) => ({ ...item, queuePosition: idx + 1 }));

  // Grouped Item Batches while keeping individual customer order tokens intact
  const batchMap: Record<
    string,
    {
      name: string;
      quantity: number;
      orderTokens: string[];
      orders: Array<{ orderId: string; orderNumber: string; token: string; quantity: number; customization?: string }>;
      specialNotes: string[];
    }
  > = {};

  activeOrders.forEach((ord) => {
    ord.items.forEach((item) => {
      const key = item.name;
      if (!batchMap[key]) {
        batchMap[key] = {
          name: item.name,
          quantity: 0,
          orderTokens: [],
          orders: [],
          specialNotes: [],
        };
      }
      batchMap[key].quantity += item.quantity;
      if (!batchMap[key].orderTokens.includes(ord.token)) {
        batchMap[key].orderTokens.push(ord.token);
      }
      batchMap[key].orders.push({
        orderId: ord._id.toString(),
        orderNumber: ord.orderNumber,
        token: ord.token,
        quantity: item.quantity,
        customization: item.customization,
      });
      if (item.customization) {
        batchMap[key].specialNotes.push(`${ord.token}: ${item.customization}`);
      }
    });
  });

  const batches = Object.values(batchMap).sort((a, b) => b.quantity - a.quantity);

  res.json({
    success: true,
    stats: {
      activeCount: activeOrders.length,
      readyCount: readyOrders.length,
      completedToday: completedCount,
      overdueCount: prioritizedQueue.filter((q) => q.isOverdue).length,
    },
    views: {
      customerOrders: prioritizedQueue,
      preparationBatches: batches,
      pickupHandover: readyOrders,
    },
  });
};

export const getIntelligentQueue = async (_req: Request, res: Response) => {
  const now = new Date();
  const [{ settings }, activeOrders] = await Promise.all([
    getOrCreateCanteenSettings(),
    Order.find({ status: { $in: ['PLACED', 'CONFIRMED', 'PREPARING'] } }).sort({ createdAt: 1 }),
  ]);

  const capacity = Math.max(settings.kitchenCapacity || 4, 1);

  const scheduledQueue = activeOrders
    .map((ord) => {
      const p = calculatePriorityScore(ord, now);
      const waitMins = Math.max(0, Math.round((now.getTime() - new Date(ord.createdAt).getTime()) / 60000));
      const estRemainMins = Math.max(
        1,
        Math.round((new Date(ord.estimatedReadyTime).getTime() - now.getTime()) / 60000)
      );

      return {
        id: ord._id,
        orderNumber: ord.orderNumber,
        token: ord.token,
        customerName: ord.customer.name,
        items: ord.items,
        status: ord.status,
        paymentStatus: ord.paymentStatus,
        pickupPreference: ord.pickupPreference,
        pickupSlot: ord.pickupSlot,
        estimatedReadyTime: ord.estimatedReadyTime,
        estimatedRemainingMinutes: estRemainMins,
        waitMinutes: waitMins,
        priorityScore: p.score,
        priorityOverridden: ord.priorityOverridden,
        priorityOverrideReason: ord.priorityOverrideReason,
        isOverdue: p.isOverdue,
        isAtRisk: p.isAtRisk,
        schedulingReason: p.reason,
      };
    })
    .sort((a, b) => b.priorityScore - a.priorityScore)
    .map((item, idx) => ({ ...item, queuePosition: idx + 1 }));

  res.json({
    success: true,
    kitchenCapacity: capacity,
    count: scheduledQueue.length,
    overdueCount: scheduledQueue.filter((q) => q.isOverdue).length,
    atRiskCount: scheduledQueue.filter((q) => q.isAtRisk).length,
    queue: scheduledQueue,
  });
};

export const overrideQueuePriority = async (req: Request, res: Response) => {
  const { priorityScore, reason } = overrideQueueSchema.parse({
    priorityScore: Number(req.body.priorityScore),
    reason: req.body.reason,
  });

  const order = await Order.findById(req.params.orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  if (!['PLACED', 'CONFIRMED', 'PREPARING'].includes(order.status)) {
    return res.status(400).json({
      success: false,
      error: `Cannot override priority for ${order.status} order`,
    });
  }

  const previousScore = order.kitchenPriorityScore;
  order.kitchenPriorityScore = priorityScore;
  order.priorityOverridden = true;
  order.priorityOverrideReason = reason.trim();
  await order.save();

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: 'QUEUE_PRIORITY_OVERRIDDEN',
    entity: 'Order',
    entityId: order._id.toString(),
    details: {
      orderNumber: order.orderNumber,
      token: order.token,
      previousScore,
      newScore: priorityScore,
      reason,
    },
    req,
  });

  socketEvents.orderStatusUpdated(order);

  res.json({
    success: true,
    message: `Queue priority updated to ${priorityScore} for ${order.orderNumber}`,
    order,
  });
};
