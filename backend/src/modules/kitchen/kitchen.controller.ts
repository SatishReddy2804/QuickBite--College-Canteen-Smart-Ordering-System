import { Request, Response } from 'express';
import { Order } from '../../models/Order.js';

// Calculate intelligent dynamic queue priority score
const calculatePriorityScore = (order: any, now: Date) => {
  const waitMinutes = (now.getTime() - new Date(order.createdAt).getTime()) / 60000;
  let score = 50;

  // Starvation prevention: boost priority for every 5 minutes waiting
  score += Math.min(waitMinutes * 2.5, 40);

  // Urgency for ASAP orders
  if (order.pickupPreference === 'ASAP') {
    score += 15;
  } else if (order.pickupSlot?.startTime) {
    // Scheduled slot urgency check
    const [slotHour, slotMin] = order.pickupSlot.startTime.split(':').map(Number);
    const slotTime = new Date(now);
    slotTime.setHours(slotHour, slotMin, 0, 0);
    const minutesToSlot = (slotTime.getTime() - now.getTime()) / 60000;
    if (minutesToSlot <= 20) {
      score += 25; // Close to scheduled window
    }
  }

  // Large order complexity factor (prioritize smaller quick items while balancing large batches)
  const totalItemCount = order.items.reduce((sum: number, it: any) => sum + it.quantity, 0);
  if (totalItemCount <= 2) {
    score += 5; // Quick turnaround item
  }

  return Math.round(score);
};

export const getKdsFeed = async (_req: Request, res: Response) => {
  const now = new Date();

  // Active orders in kitchen
  const activeOrders = await Order.find({
    status: { $in: ['PLACED', 'CONFIRMED', 'PREPARING'] },
  }).sort({ createdAt: 1 });

  // Ready orders waiting for customer pickup
  const readyOrders = await Order.find({
    status: 'READY',
  }).sort({ actualReadyTime: -1 });

  // Completed today
  const completedCount = await Order.countDocuments({
    status: 'COMPLETED',
    createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
  });

  // Calculate prioritized queue with scores
  const prioritizedQueue = activeOrders.map((ord, idx) => {
    const score = calculatePriorityScore(ord, now);
    return {
      ...ord.toObject(),
      kitchenPriorityScore: score,
      queuePosition: idx + 1,
    };
  }).sort((a, b) => b.kitchenPriorityScore - a.kitchenPriorityScore);

  // Grouped Item Batches (e.g. 6 Veg Burgers across all active tickets)
  const batchMap: Record<string, { name: string; quantity: number; orderTokens: string[]; specialNotes: string[] }> = {};

  activeOrders.forEach((ord) => {
    ord.items.forEach((item) => {
      const key = item.name;
      if (!batchMap[key]) {
        batchMap[key] = {
          name: item.name,
          quantity: 0,
          orderTokens: [],
          specialNotes: [],
        };
      }
      batchMap[key].quantity += item.quantity;
      if (!batchMap[key].orderTokens.includes(ord.token)) {
        batchMap[key].orderTokens.push(ord.token);
      }
      if (item.customization && !batchMap[key].specialNotes.includes(item.customization)) {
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
  const activeOrders = await Order.find({
    status: { $in: ['PLACED', 'CONFIRMED', 'PREPARING'] },
  }).sort({ createdAt: 1 });

  const scheduledQueue = activeOrders.map((ord) => {
    const score = calculatePriorityScore(ord, now);
    const waitMins = Math.round((now.getTime() - new Date(ord.createdAt).getTime()) / 60000);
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
      waitMinutes: waitMins,
      priorityScore: score,
      schedulingReason:
        waitMins > 10
          ? 'Starvation Prevention (Waiting > 10m)'
          : ord.pickupPreference === 'ASAP'
          ? 'ASAP Priority Order'
          : 'Scheduled Slot Window Urgency',
    };
  }).sort((a, b) => b.priorityScore - a.priorityScore);

  res.json({ success: true, count: scheduledQueue.length, queue: scheduledQueue });
};
