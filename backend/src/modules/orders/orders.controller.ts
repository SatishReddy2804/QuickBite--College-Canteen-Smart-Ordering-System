import { Request, Response } from 'express';
import { z } from 'zod';
import mongoose from 'mongoose';
import { Order, IOrderItem } from '../../models/Order.js';
import { MenuItem } from '../../models/MenuItem.js';
import { User } from '../../models/User.js';
import { PickupSlot } from '../../models/PickupSlot.js';
import { socketEvents } from '../../sockets/index.js';
import { reservePickupSlot } from '../pickup/pickup.controller.js';

const orderItemInputSchema = z.object({
  menuItemId: z.string(),
  quantity: z.number().int().positive(),
  customization: z.string().optional(),
});

const createOrderSchema = z.object({
  items: z.array(orderItemInputSchema).min(1, 'Order must contain at least 1 item'),
  pickupPreference: z.enum(['ASAP', 'SCHEDULED']).default('ASAP'),
  pickupSlotId: z.string().optional(),
});

// Helper to generate human-readable order number & token
const generateOrderIdentifiers = async () => {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const countToday = await Order.countDocuments({
    createdAt: { $gte: new Date(new Date().setHours(0, 0, 0, 0)) },
  });
  const seq = (countToday + 1).toString().padStart(4, '0');
  const orderNumber = `QB-${dateStr}-${seq}`;
  const token = `T-${((countToday % 99) + 1).toString().padStart(2, '0')}`;
  return { orderNumber, token };
};

export const createOrder = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const { items, pickupPreference, pickupSlotId } = createOrderSchema.parse(req.body);

  const customer = await User.findById(req.user.userId);
  if (!customer) {
    return res.status(404).json({ success: false, error: 'Customer record not found' });
  }

  // Authoritative validation of menu items and server-side pricing recalculation
  const orderItems: IOrderItem[] = [];
  let subtotal = 0;
  let maxPrepTimeMinutes = 10;

  for (const itemInput of items) {
    const menuItem = await MenuItem.findById(itemInput.menuItemId);
    if (!menuItem || menuItem.isArchived) {
      return res.status(400).json({
        success: false,
        error: `Item not available: ID ${itemInput.menuItemId}`,
      });
    }

    if (!menuItem.isAvailable || menuItem.isSoldOut) {
      return res.status(400).json({
        success: false,
        error: `"${menuItem.name}" is currently sold out or unavailable`,
      });
    }

    // Apply any active discount
    const effectivePrice = menuItem.discountPercent > 0
      ? menuItem.price * (1 - menuItem.discountPercent / 100)
      : menuItem.price;

    const itemSubtotal = Math.round(effectivePrice * itemInput.quantity * 100) / 100;
    subtotal += itemSubtotal;

    if (menuItem.prepTimeMinutes > maxPrepTimeMinutes) {
      maxPrepTimeMinutes = menuItem.prepTimeMinutes;
    }

    orderItems.push({
      menuItemId: menuItem._id as mongoose.Types.ObjectId,
      name: menuItem.name,
      unitPrice: effectivePrice,
      quantity: itemInput.quantity,
      itemSubtotal,
      customization: itemInput.customization || '',
    });
  }

  // Handle pickup slot reservation if scheduled
  let pickupSlotInfo = undefined;
  if (pickupPreference === 'SCHEDULED' && pickupSlotId) {
    try {
      const slot = await reservePickupSlot(pickupSlotId);
      pickupSlotInfo = {
        startTime: slot.startTime,
        endTime: slot.endTime,
        slotWindow: slot.windowLabel,
      };
      socketEvents.pickupSlotUpdated(slot);
    } catch (err: any) {
      return res.status(400).json({ success: false, error: err.message });
    }
  }

  // Tax calculation (e.g. 5% GST standard for college dining services)
  const tax = Math.round(subtotal * 0.05 * 100) / 100;
  const totalAmount = Math.round((subtotal + tax) * 100) / 100;

  const { orderNumber, token } = await generateOrderIdentifiers();

  // Dynamic ETA estimation
  const now = new Date();
  const estimatedReadyTime = new Date(now.getTime() + (maxPrepTimeMinutes + 5) * 60000);

  // Initial priority score (Urgency + batch consideration)
  const kitchenPriorityScore = 50 + (pickupPreference === 'ASAP' ? 10 : 0);

  const qrCodeToken = `QB-VERIFY:${orderNumber}:${token}:${Date.now()}`;

  const order = await Order.create({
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
    subtotal,
    discount: 0,
    tax,
    totalAmount,
    status: 'PLACED',
    paymentStatus: 'UNPAID', // Unpaid until verified by gateway
    pickupPreference,
    pickupSlot: pickupSlotInfo,
    kitchenPriorityScore,
    estimatedReadyTime,
    qrCodeToken,
  });

  socketEvents.orderCreated(order);

  res.status(201).json({
    success: true,
    message: 'Order created successfully',
    order,
  });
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

  // Authorization check: customer can only view own order; owner can view any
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
  if (search && typeof search === 'string') {
    filter.$or = [
      { orderNumber: { $regex: search, $options: 'i' } },
      { token: { $regex: search, $options: 'i' } },
      { 'customer.name': { $regex: search, $options: 'i' } },
      { 'customer.studentId': { $regex: search, $options: 'i' } },
    ];
  }

  const pageNum = parseInt(page as string, 10);
  const limitNum = parseInt(limit as string, 10);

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
  const { status } = req.body;
  const validStatuses = ['PLACED', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED', 'CANCELLED'];

  if (!validStatuses.includes(status)) {
    return res.status(400).json({ success: false, error: 'Invalid order status' });
  }

  const updates: any = { status };
  const now = new Date();

  if (status === 'PREPARING') {
    updates.actualStartTime = now;
  } else if (status === 'READY') {
    updates.actualReadyTime = now;
  } else if (status === 'COMPLETED') {
    updates.completedAt = now;
  }

  const order = await Order.findByIdAndUpdate(req.params.id, updates, { new: true });
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  socketEvents.orderStatusUpdated(order);

  res.json({ success: true, message: `Order transitioned to ${status}`, order });
};

export const verifyPickupByQR = async (req: Request, res: Response) => {
  const { qrToken, token } = req.body;

  let order = null;
  if (qrToken) {
    order = await Order.findOne({ qrCodeToken: qrToken });
  } else if (token) {
    order = await Order.findOne({ token, status: 'READY' });
  }

  if (!order) {
    return res.status(404).json({ success: false, error: 'Matching ready order not found' });
  }

  if (order.status === 'COMPLETED') {
    return res.status(400).json({ success: false, error: 'Order was already picked up and completed' });
  }

  order.status = 'COMPLETED';
  order.completedAt = new Date();
  await order.save();

  socketEvents.orderStatusUpdated(order);

  res.json({
    success: true,
    message: `Order ${order.orderNumber} (Token: ${order.token}) verified and completed!`,
    order,
  });
};

export const cancelOrder = async (req: Request, res: Response) => {
  const { reason } = req.body;
  const order = await Order.findById(req.params.id);

  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  // Customer can only cancel if status is PLACED
  if (req.user?.role !== 'OWNER') {
    if (order.customer.userId.toString() !== req.user?.userId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }
    if (order.status !== 'PLACED') {
      return res.status(400).json({
        success: false,
        error: 'Order cannot be cancelled after kitchen has confirmed or started preparation',
      });
    }
  }

  order.status = 'CANCELLED';
  order.cancellationReason = reason || 'Cancelled by customer';
  await order.save();

  socketEvents.orderStatusUpdated(order);

  res.json({ success: true, message: 'Order cancelled successfully', order });
};
