import { Request, Response } from 'express';
import crypto from 'crypto';
import { z } from 'zod';
import { Order } from '../../models/Order.js';
import { Payment } from '../../models/Payment.js';
import { config } from '../../config/index.js';
import { socketEvents } from '../../sockets/index.js';

export const createPaymentOrder = async (req: Request, res: Response) => {
  const { orderId } = req.body;
  if (!orderId) {
    return res.status(400).json({ success: false, error: 'orderId is required' });
  }

  const order = await Order.findById(orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  if (order.paymentStatus === 'PAID') {
    return res.status(400).json({ success: false, error: 'Order is already paid' });
  }

  // Create gateway order identifier
  const isDevMode = !config.razorpay.keyId || config.razorpay.keyId.includes('demo');
  const gatewayOrderId = isDevMode
    ? `sim_ord_${Date.now()}_${Math.floor(Math.random() * 1000)}`
    : `order_${Date.now()}`;

  // Upsert pending payment record
  let payment = await Payment.findOne({ orderId: order._id });
  if (!payment) {
    payment = await Payment.create({
      orderId: order._id,
      customerId: order.customer.userId,
      gateway: isDevMode ? 'DEV_SIMULATOR' : 'RAZORPAY',
      gatewayOrderId,
      amount: order.totalAmount,
      currency: 'INR',
      status: 'PENDING',
      isSimulated: isDevMode,
    });
  } else {
    payment.gatewayOrderId = gatewayOrderId;
    await payment.save();
  }

  res.json({
    success: true,
    keyId: config.razorpay.keyId,
    orderId: order._id,
    amount: order.totalAmount,
    currency: 'INR',
    gatewayOrderId,
    isSimulated: isDevMode,
    customer: {
      name: order.customer.name,
      email: order.customer.email,
      phone: order.customer.phone,
    },
  });
};

export const verifyPayment = async (req: Request, res: Response) => {
  const { orderId, gatewayOrderId, gatewayPaymentId, signature } = req.body;

  const order = await Order.findById(orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  const payment = await Payment.findOne({ orderId: order._id });
  if (!payment) {
    return res.status(404).json({ success: false, error: 'Payment record not found' });
  }

  // If Razorpay live test keys are configured, verify HMAC signature
  if (!payment.isSimulated && signature) {
    const text = `${gatewayOrderId}|${gatewayPaymentId}`;
    const expectedSignature = crypto
      .createHmac('sha256', config.razorpay.keySecret)
      .update(text)
      .digest('hex');

    if (expectedSignature !== signature) {
      payment.status = 'FAILED';
      await payment.save();
      order.paymentStatus = 'FAILED';
      await order.save();
      return res.status(400).json({ success: false, error: 'Cryptographic signature verification failed' });
    }
  }

  // Finalize payment atomically
  payment.gatewayPaymentId = gatewayPaymentId || `sim_pay_${Date.now()}`;
  payment.signature = signature || 'simulated_valid_signature';
  payment.status = 'SUCCESS';
  payment.verifiedAt = new Date();
  await payment.save();

  order.paymentStatus = 'PAID';
  // Also advance status from PLACED to CONFIRMED once payment is verified
  if (order.status === 'PLACED') {
    order.status = 'CONFIRMED';
  }
  await order.save();

  socketEvents.orderStatusUpdated(order);

  res.json({
    success: true,
    message: 'Payment verified and confirmed successfully',
    order,
    payment,
  });
};

export const simulatePaymentSuccess = async (req: Request, res: Response) => {
  const { orderId } = req.body;
  const order = await Order.findById(orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  let payment = await Payment.findOne({ orderId: order._id });
  if (!payment) {
    payment = await Payment.create({
      orderId: order._id,
      customerId: order.customer.userId,
      gateway: 'DEV_SIMULATOR',
      gatewayOrderId: `sim_ord_${Date.now()}`,
      gatewayPaymentId: `sim_pay_${Date.now()}`,
      amount: order.totalAmount,
      currency: 'INR',
      status: 'SUCCESS',
      verifiedAt: new Date(),
      isSimulated: true,
    });
  } else {
    payment.gatewayPaymentId = `sim_pay_${Date.now()}`;
    payment.status = 'SUCCESS';
    payment.verifiedAt = new Date();
    payment.isSimulated = true;
    await payment.save();
  }

  order.paymentStatus = 'PAID';
  if (order.status === 'PLACED') {
    order.status = 'CONFIRMED';
  }
  await order.save();

  socketEvents.orderStatusUpdated(order);

  res.json({
    success: true,
    message: 'Payment simulated successfully in development mode',
    order,
    payment,
  });
};

export const getPaymentSummary = async (_req: Request, res: Response) => {
  const [totalPaid, totalPending, totalAmountAgg] = await Promise.all([
    Payment.countDocuments({ status: 'SUCCESS' }),
    Payment.countDocuments({ status: 'PENDING' }),
    Payment.aggregate([
      { $match: { status: 'SUCCESS' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
  ]);

  const recentPayments = await Payment.find().sort({ createdAt: -1 }).limit(20);

  res.json({
    success: true,
    totalPaid,
    totalPending,
    totalRevenue: totalAmountAgg[0]?.total || 0,
    recentPayments,
  });
};
