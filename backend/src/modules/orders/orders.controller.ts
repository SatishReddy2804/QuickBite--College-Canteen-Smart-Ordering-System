import { Request, Response } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Order, IOrderItem, OrderStatus } from '../../models/Order.js';
import { MenuItem } from '../../models/MenuItem.js';
import { User } from '../../models/User.js';
import { socketEvents } from '../../sockets/index.js';
import { reservePickupSlot, releasePickupSlot } from '../pickup/pickup.controller.js';
import {
  reserveInventoryForOrder,
  consumeReservedInventoryForOrder,
  releaseReservedInventoryForOrder,
} from '../../services/inventory.service.js';
import { getOrCreateCanteenSettings } from '../settings/settings.controller.js';
import { recordAudit } from '../../services/audit.js';
import { getCampusNow } from '../../services/time.service.js';

const orderItemInputSchema = z.object({
  menuItemId: z.string().min(1),
  quantity: z.number().int().min(1).max(50),
  customization: z.string().max(200).optional(),
});

const createOrderSchema = z.object({
  items: z.array(orderItemInputSchema).min(1, 'Order must contain at least 1 item'),
  pickupPreference: z.enum(['ASAP', 'SCHEDULED']).default('ASAP'),
  pickupSlotId: z.string().optional(),
  specialInstructions: z.string().max(500, 'Special instructions cannot exceed 500 characters').optional(),
  idempotencyKey: z.string().max(128).optional(),
});

const sanitizePlainText = (raw?: string): string =>
  (raw || '').replace(/<[^>]*>/g, '').trim();

// Strict Order Lifecycle State Machine
const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PREPARING', 'CANCELLED'],
  PREPARING: ['READY', 'CANCELLED'],
  READY: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

const generateOrderIdentifiers = async () => {
  const { dateStr } = getCampusNow();
  const compactDate = dateStr.replace(/-/g, '');
  const prefix = `QB-${compactDate}-`;
  const countToday = await Order.countDocuments({
    orderNumber: { $regex: `^${prefix}` },
  });
  const randSuffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  const seq = (countToday + 1).toString().padStart(4, '0');
  const orderNumber = `${prefix}${seq}`;
  const token = `T-${((countToday % 99) + 1).toString().padStart(2, '0')}`;
  // Cryptographically unguessable QR token (never derived purely from sequential numbers or DB ID)
  const qrCodeToken = `QBV2-${crypto.randomBytes(18).toString('hex')}-${randSuffix}`;
  return { orderNumber, token, qrCodeToken };
};

export const createOrder = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const parsed = createOrderSchema.parse(req.body);
  const idempotencyKey =
    parsed.idempotencyKey || (req.headers['idempotency-key'] as string | undefined);

  // Prevent duplicate submissions with matching idempotencyKey (ignore cancelled orders)
  if (idempotencyKey) {
    const existingOrder = await Order.findOne({
      'customer.userId': req.user.userId,
      idempotencyKey,
      status: { $ne: 'CANCELLED' },
    });
    if (existingOrder) {
      return res.status(200).json({
        success: true,
        idempotentReplay: true,
        message: 'Order already registered',
        order: existingOrder,
      });
    }
  }

  // Enforce persistent canteen open/closed status
  const { settings, effectivelyOpen } = await getOrCreateCanteenSettings();
  if (!effectivelyOpen) {
    const canSchedule = settings.allowScheduledWhenClosed && parsed.pickupPreference === 'SCHEDULED';
    if (!canSchedule) {
      return res.status(409).json({
        success: false,
        code: 'CANTEEN_CLOSED',
        error:
          settings.closureMessage ||
          'Canteen is currently closed and not accepting immediate orders.',
      });
    }
  }

  if (parsed.pickupPreference === 'SCHEDULED' && !parsed.pickupSlotId) {
    return res.status(400).json({ success: false, error: 'pickupSlotId is required for SCHEDULED pickup' });
  }

  const customer = await User.findById(req.user.userId);
  if (!customer) {
    return res.status(404).json({ success: false, error: 'Customer record not found' });
  }

  // Validate all menu items and recalculate authoritative server pricing
  const orderItems: IOrderItem[] = [];
  let subtotal = 0;
  let totalPrepMinutes = 0;

  for (const itemInput of parsed.items) {
    if (!mongoose.Types.ObjectId.isValid(itemInput.menuItemId)) {
      return res.status(400).json({ success: false, error: `Invalid menuItemId: ${itemInput.menuItemId}` });
    }

    const menuItem = await MenuItem.findById(itemInput.menuItemId);
    if (!menuItem || menuItem.isArchived) {
      return res.status(400).json({
        success: false,
        error: `Item not found or archived: ${itemInput.menuItemId}`,
      });
    }

    if (!menuItem.isAvailable || menuItem.isSoldOut) {
      return res.status(400).json({
        success: false,
        error: `"${menuItem.name}" is currently sold out or unavailable`,
      });
    }

    const effectivePrice =
      menuItem.discountPercent > 0
        ? Math.round(menuItem.price * (1 - menuItem.discountPercent / 100) * 100) / 100
        : menuItem.price;

    const itemSubtotal = Math.round(effectivePrice * itemInput.quantity * 100) / 100;
    subtotal += itemSubtotal;
    totalPrepMinutes += menuItem.prepTimeMinutes * Math.min(itemInput.quantity, 3);

    orderItems.push({
      menuItemId: menuItem._id as mongoose.Types.ObjectId,
      name: menuItem.name,
      unitPrice: effectivePrice,
      variableCostSnapshot: menuItem.variableCost || 0,
      quantity: itemInput.quantity,
      itemSubtotal,
      customization: sanitizePlainText(itemInput.customization),
    });
  }

  const { orderNumber, token, qrCodeToken } = await generateOrderIdentifiers();
  const orderId = new mongoose.Types.ObjectId();

  // Step A: Atomic pickup slot reservation (with expiration + capacity guard)
  let reservedSlotId: mongoose.Types.ObjectId | undefined;
  let pickupSlotInfo:
    | { date: string; startTime: string; endTime: string; slotWindow: string }
    | undefined;

  if (parsed.pickupPreference === 'SCHEDULED' && parsed.pickupSlotId) {
    try {
      const slot = await reservePickupSlot(parsed.pickupSlotId);
      reservedSlotId = slot._id as mongoose.Types.ObjectId;
      pickupSlotInfo = {
        date: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        slotWindow: slot.windowLabel,
      };
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  // Step B: Atomic ingredient reservation (rolled back if slot or DB insert fails)
  let inventoryReserved = false;
  try {
    const applied = await reserveInventoryForOrder(
      orderItems.map((i) => ({ menuItemId: i.menuItemId, name: i.name, quantity: i.quantity })),
      { orderId, orderNumber, actorId: req.user.userId }
    );
    inventoryReserved = applied.length > 0;
  } catch (err: any) {
    if (reservedSlotId) {
      await releasePickupSlot(reservedSlotId.toString());
    }
    return res.status(400).json({ success: false, error: err.message });
  }

  // Step C: Create Order Snapshot (rolling back both reservations on error)
  try {
    const roundedSubtotal = Math.round(subtotal * 100) / 100;
    const tax = Math.round(roundedSubtotal * 0.05 * 100) / 100;
    const totalAmount = Math.round((roundedSubtotal + tax) * 100) / 100;

    // Queue-aware ETA calculation
    const activeKitchenCount = await Order.countDocuments({
      status: { $in: ['CONFIRMED', 'PREPARING'] },
    });
    const capacity = Math.max(settings.kitchenCapacity || 4, 1);
    const estMinutes = Math.max(
      8,
      Math.ceil(3 + totalPrepMinutes * 0.65 + (activeKitchenCount * 2.5) / capacity)
    );
    const estimatedReadyTime = new Date(Date.now() + estMinutes * 60000);
    const kitchenPriorityScore = 50 + (parsed.pickupPreference === 'ASAP' ? 10 : 0);

    const order = await Order.create({
      _id: orderId,
      orderNumber,
      token,
      customer: {
        userId: customer._id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        studentId: customer.studentId,
      },
      items: orderItems,
      subtotal: roundedSubtotal,
      discount: 0,
      tax,
      totalAmount,
      status: 'PLACED',
      paymentStatus: 'UNPAID',
      pickupPreference: parsed.pickupPreference,
      pickupSlotId: reservedSlotId,
      pickupSlot: pickupSlotInfo,
      specialInstructions: sanitizePlainText(parsed.specialInstructions),
      kitchenPriorityScore,
      estimatedReadyTime,
      qrCodeToken,
      qrUsed: false,
      idempotencyKey: idempotencyKey || undefined,
      inventoryReserved,
      inventoryConsumed: false,
      inventoryReleased: false,
      statusHistory: [
        {
          status: 'PLACED',
          changedAt: new Date(),
          changedBy: customer._id,
          changedByRole: 'CUSTOMER',
          note: `Order placed (${parsed.pickupPreference})`,
        },
      ],
    });

    await recordAudit({
      actorId: req.user.userId,
      actorRole: 'CUSTOMER',
      action: 'ORDER_CREATED',
      entity: 'Order',
      entityId: order._id.toString(),
      details: {
        orderNumber: order.orderNumber,
        totalAmount: order.totalAmount,
        pickupPreference: order.pickupPreference,
        inventoryReserved,
      },
      req,
    });

    socketEvents.orderCreated(order);

    res.status(201).json({
      success: true,
      message: 'Order created successfully',
      order,
    });
  } catch (err: any) {
    // Full compensating rollback
    if (reservedSlotId) {
      await releasePickupSlot(reservedSlotId.toString());
    }
    if (inventoryReserved) {
      await releaseReservedInventoryForOrder(
        orderItems.map((i) => ({ menuItemId: i.menuItemId, name: i.name, quantity: i.quantity })),
        { orderId, orderNumber, actorId: req.user.userId, reason: 'Rollback due to order persistence failure' }
      );
    }
    throw err;
  }
};

export const getMyOrders = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  const orders = await Order.find({ 'customer.userId': req.user.userId })
    .sort({ createdAt: -1 })
    .limit(50);

  res.json({ success: true, count: orders.length, orders });
};

export const getOrderById = async (req: Request, res: Response) => {
  const order = await Order.findById(req.params.id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  if (req.user?.role !== 'OWNER' && order.customer.userId.toString() !== req.user?.userId) {
    return res.status(403).json({ success: false, error: 'Access denied to this order' });
  }

  res.json({ success: true, order });
};

export const getOwnerOrders = async (req: Request, res: Response) => {
  const { status, paymentStatus, search, page = '1', limit = '30' } = req.query;

  const filter: any = {};
  if (status && status !== 'ALL') {
    filter.status = status;
  }
  if (paymentStatus && paymentStatus !== 'ALL') {
    filter.paymentStatus = paymentStatus;
  }
  if (search && typeof search === 'string' && search.trim() !== '') {
    const safeSearch = search.trim();
    filter.$or = [
      { orderNumber: { $regex: safeSearch, $options: 'i' } },
      { token: { $regex: safeSearch, $options: 'i' } },
      { 'customer.name': { $regex: safeSearch, $options: 'i' } },
      { 'customer.studentId': { $regex: safeSearch, $options: 'i' } },
      { gatewayPaymentId: { $regex: safeSearch, $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit as string, 10) || 30));

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Order.countDocuments(filter),
  ]);

  res.json({
    success: true,
    total,
    page: pageNum,
    totalPages: Math.ceil(total / limitNum),
    orders,
  });
};

export const updateOrderStatus = async (req: Request, res: Response) => {
  const { status, note } = req.body as { status: OrderStatus; note?: string };
  const validStatuses: OrderStatus[] = [
    'PLACED',
    'CONFIRMED',
    'PREPARING',
    'READY',
    'COMPLETED',
    'CANCELLED',
  ];

  if (!validStatuses.includes(status)) {
    return res.status(400).json({ success: false, error: 'Invalid order status' });
  }

  const order = await Order.findById(req.params.id);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  const allowedNext = ALLOWED_TRANSITIONS[order.status] || [];
  if (!allowedNext.includes(status)) {
    return res.status(400).json({
      success: false,
      error: `Invalid lifecycle transition: cannot move from ${order.status} to ${status}`,
    });
  }

  const previousStatus = order.status;
  const now = new Date();
  order.status = status;

  if (status === 'PREPARING') {
    order.actualStartTime = now;
    if (order.inventoryReserved && !order.inventoryConsumed && !order.inventoryReleased) {
      await consumeReservedInventoryForOrder(
        order.items.map((i) => ({ menuItemId: i.menuItemId, name: i.name, quantity: i.quantity })),
        { orderId: order._id as mongoose.Types.ObjectId, orderNumber: order.orderNumber, actorId: req.user?.userId }
      );
      order.inventoryConsumed = true;
    }
  } else if (status === 'CONFIRMED') {
    if (order.inventoryReserved && !order.inventoryConsumed && !order.inventoryReleased) {
      await consumeReservedInventoryForOrder(
        order.items.map((i) => ({ menuItemId: i.menuItemId, name: i.name, quantity: i.quantity })),
        { orderId: order._id as mongoose.Types.ObjectId, orderNumber: order.orderNumber, actorId: req.user?.userId }
      );
      order.inventoryConsumed = true;
    }
  } else if (status === 'READY') {
    order.actualReadyTime = now;
  } else if (status === 'COMPLETED') {
    order.completedAt = now;
    order.qrUsed = true;
    if (req.user?.userId) {
      order.pickupVerifiedBy = new mongoose.Types.ObjectId(req.user.userId);
    }
    order.pickupVerifiedAt = now;
    if (order.paymentStatus === 'PAY_AT_COUNTER' || order.paymentStatus === 'UNPAID') {
      order.paymentStatus = 'PAID';
    }
  } else if (status === 'CANCELLED') {
    order.cancelledAt = now;
    order.cancellationReason = note || 'Cancelled by owner';
    if (order.pickupSlotId) {
      await releasePickupSlot(order.pickupSlotId.toString());
    }
    if (order.inventoryReserved && !order.inventoryConsumed && !order.inventoryReleased) {
      await releaseReservedInventoryForOrder(
        order.items.map((i) => ({ menuItemId: i.menuItemId, name: i.name, quantity: i.quantity })),
        {
          orderId: order._id as mongoose.Types.ObjectId,
          orderNumber: order.orderNumber,
          actorId: req.user?.userId,
          reason: order.cancellationReason,
        }
      );
      order.inventoryReleased = true;
    }
  }

  order.statusHistory.push({
    status,
    changedAt: now,
    changedBy: req.user?.userId ? new mongoose.Types.ObjectId(req.user.userId) : undefined,
    changedByRole: req.user?.role || 'OWNER',
    note: note || `Transitioned ${previousStatus} -> ${status}`,
  });

  await order.save();

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: 'ORDER_STATUS_UPDATED',
    entity: 'Order',
    entityId: order._id.toString(),
    details: { orderNumber: order.orderNumber, from: previousStatus, to: status, note },
    req,
  });

  socketEvents.orderStatusUpdated(order);

  res.json({ success: true, message: `Order transitioned to ${status}`, order });
};

export const verifyPickupByQR = async (req: Request, res: Response) => {
  const { qrToken, token } = req.body as { qrToken?: string; token?: string };

  if (!qrToken && !token) {
    return res.status(400).json({ success: false, error: 'Provide either qrToken or manual token' });
  }

  let order = null;
  if (qrToken) {
    order = await Order.findOne({ qrCodeToken: qrToken.trim() });
  } else if (token) {
    // Prefer today's READY order matching manual pickup token
    order = await Order.findOne({ token: token.trim().toUpperCase(), status: 'READY' }).sort({
      createdAt: -1,
    });
    if (!order) {
      // Check if it exists in non-READY state so we return an informative message
      order = await Order.findOne({ token: token.trim().toUpperCase() }).sort({ createdAt: -1 });
    }
  }

  if (!order) {
    return res.status(404).json({ success: false, error: 'Matching order not found' });
  }

  if (order.qrUsed || order.status === 'COMPLETED') {
    return res.status(409).json({
      success: false,
      error: `QR/Pickup token already redeemed for ${order.orderNumber}`,
    });
  }

  if (order.status === 'CANCELLED') {
    return res.status(400).json({
      success: false,
      error: `Order ${order.orderNumber} was cancelled and cannot be handed over`,
    });
  }

  if (order.status !== 'READY') {
    return res.status(400).json({
      success: false,
      error: `Order ${order.orderNumber} is currently "${order.status}" and must be READY before pickup handover`,
    });
  }

  const now = new Date();
  order.status = 'COMPLETED';
  order.completedAt = now;
  order.qrUsed = true;
  order.pickupVerifiedAt = now;
  if (req.user?.userId) {
    order.pickupVerifiedBy = new mongoose.Types.ObjectId(req.user.userId);
  }
  order.statusHistory.push({
    status: 'COMPLETED',
    changedAt: now,
    changedBy: req.user?.userId ? new mongoose.Types.ObjectId(req.user.userId) : undefined,
    changedByRole: 'OWNER',
    note: qrToken ? 'Verified via QR scan' : 'Verified via manual token handover',
  });

  await order.save();

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: 'ORDER_PICKUP_VERIFIED',
    entity: 'Order',
    entityId: order._id.toString(),
    details: {
      orderNumber: order.orderNumber,
      token: order.token,
      method: qrToken ? 'QR_SCAN' : 'MANUAL_TOKEN',
    },
    req,
  });

  socketEvents.orderStatusUpdated(order);

  res.json({
    success: true,
    message: `Order ${order.orderNumber} (Token: ${order.token}) verified and completed!`,
    order,
  });
};

export const cancelOrder = async (req: Request, res: Response) => {
  const { reason } = req.body as { reason?: string };
  const order = await Order.findById(req.params.id);

  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  if (order.status === 'COMPLETED' || order.status === 'CANCELLED') {
    return res.status(400).json({
      success: false,
      error: `Order is already ${order.status}`,
    });
  }

  if (req.user?.role !== 'OWNER') {
    if (order.customer.userId.toString() !== req.user?.userId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }
    if (order.status !== 'PLACED') {
      return res.status(400).json({
        success: false,
        error: 'Order cannot be cancelled after kitchen confirmation/preparation',
      });
    }
  }

  const previousStatus = order.status;
  const now = new Date();
  order.status = 'CANCELLED';
  order.cancelledAt = now;
  order.cancellationReason =
    reason || (req.user?.role === 'OWNER' ? 'Cancelled by owner' : 'Cancelled by customer');

  if (order.pickupSlotId) {
    await releasePickupSlot(order.pickupSlotId.toString());
  }

  if (order.inventoryReserved && !order.inventoryConsumed && !order.inventoryReleased) {
    await releaseReservedInventoryForOrder(
      order.items.map((i) => ({ menuItemId: i.menuItemId, name: i.name, quantity: i.quantity })),
      {
        orderId: order._id as mongoose.Types.ObjectId,
        orderNumber: order.orderNumber,
        actorId: req.user?.userId,
        reason: order.cancellationReason,
      }
    );
    order.inventoryReleased = true;
  }

  order.statusHistory.push({
    status: 'CANCELLED',
    changedAt: now,
    changedBy: req.user?.userId ? new mongoose.Types.ObjectId(req.user.userId) : undefined,
    changedByRole: req.user?.role || 'CUSTOMER',
    note: order.cancellationReason,
  });

  await order.save();

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: req.user?.role || 'CUSTOMER',
    action: 'ORDER_CANCELLED',
    entity: 'Order',
    entityId: order._id.toString(),
    details: {
      orderNumber: order.orderNumber,
      previousStatus,
      reason: order.cancellationReason,
    },
    req,
  });

  socketEvents.orderStatusUpdated(order);

  res.json({ success: true, message: 'Order cancelled successfully', order });
};
