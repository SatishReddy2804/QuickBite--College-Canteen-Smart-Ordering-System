import { Request, Response } from 'express';
import crypto from 'crypto';
import mongoose from 'mongoose';
import Razorpay from 'razorpay';
import { z } from 'zod';
import { Order } from '../../models/Order.js';
import { Payment } from '../../models/Payment.js';
import { WebhookEvent } from '../../models/WebhookEvent.js';
import { config } from '../../config/index.js';
import { socketEvents } from '../../sockets/index.js';
import { recordAudit } from '../../services/audit.js';
import { consumeReservedInventoryForOrder } from '../../services/inventory.service.js';
import { logger } from '../../utils/logger.js';

const getRazorpayClient = (): Razorpay | null => {
  if (!config.isRazorpayConfigured) return null;
  return new Razorpay({
    key_id: config.razorpay.keyId,
    key_secret: config.razorpay.keySecret,
  });
};

const timingSafeHexEqual = (expectedHex: string, receivedHex: string): boolean => {
  try {
    const a = Buffer.from(expectedHex, 'hex');
    const b = Buffer.from(receivedHex, 'hex');
    if (a.length === 0 || a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
};

const verifyPaymentSchema = z.object({
  orderId: z.string().min(1),
  gatewayOrderId: z.string().min(1),
  gatewayPaymentId: z.string().min(1),
  signature: z.string().min(1),
});

/**
 * Idempotently transitions a Razorpay Payment + Order to PAID/CONFIRMED
 * and consumes reserved recipe inventory exactly once.
 */
const finalizeRazorpayPaymentSuccess = async (params: {
  payment: any;
  order: any;
  gatewayPaymentId: string;
  method?: string;
  signatureLabel?: string;
  note: string;
  auditAction: string;
  actorId?: string;
  actorRole: 'CUSTOMER' | 'SYSTEM';
  req?: Request;
}) => {
  const {
    payment,
    order,
    gatewayPaymentId,
    method,
    signatureLabel,
    note,
    auditAction,
    actorId,
    actorRole,
    req,
  } = params;

  const alreadyPaid = payment.status === 'SUCCESS' && order.paymentStatus === 'PAID';
  if (alreadyPaid) {
    return { alreadyPaid: true, payment, order };
  }

  payment.gatewayPaymentId = gatewayPaymentId;
  if (method) payment.method = method;
  if (signatureLabel) payment.signature = signatureLabel;
  payment.status = 'SUCCESS';
  payment.reconciliationStatus = 'VERIFIED';
  payment.settlementStatus = payment.settlementStatus || 'PENDING_SETTLEMENT';
  payment.verifiedAt = payment.verifiedAt || new Date();
  await payment.save();

  order.paymentStatus = 'PAID';
  order.paymentMethod = 'RAZORPAY';
  order.gatewayOrderId = payment.gatewayOrderId;
  order.gatewayPaymentId = gatewayPaymentId;

  if (order.status === 'PLACED') {
    order.status = 'CONFIRMED';
    order.statusHistory.push({
      status: 'CONFIRMED',
      changedAt: new Date(),
      changedByRole: 'SYSTEM',
      note,
    });
  }

  if (order.inventoryReserved && !order.inventoryConsumed && !order.inventoryReleased) {
    await consumeReservedInventoryForOrder(
      order.items.map((i: any) => ({ menuItemId: i.menuItemId, name: i.name, quantity: i.quantity })),
      { orderId: order._id as mongoose.Types.ObjectId, orderNumber: order.orderNumber, actorId }
    );
    order.inventoryConsumed = true;
  }

  await order.save();

  await recordAudit({
    actorId,
    actorRole,
    action: auditAction,
    entity: 'Payment',
    entityId: payment._id.toString(),
    details: {
      orderNumber: order.orderNumber,
      gatewayOrderId: payment.gatewayOrderId,
      gatewayPaymentId,
      amount: payment.amount,
    },
    req,
  });

  socketEvents.orderStatusUpdated(order);
  socketEvents.paymentUpdated({
    orderId: order._id.toString(),
    customerId: order.customer.userId.toString(),
    status: payment.status,
    paymentStatus: order.paymentStatus,
  });

  return { alreadyPaid: false, payment, order };
};

export const createPaymentOrder = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const { orderId } = req.body as { orderId?: string };
  if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
    return res.status(400).json({ success: false, error: 'Valid orderId is required' });
  }

  const order = await Order.findById(orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  // Enforce ownership
  if (order.customer.userId.toString() !== req.user.userId) {
    return res.status(403).json({ success: false, error: 'You do not own this order' });
  }

  if (order.status === 'CANCELLED') {
    return res.status(400).json({ success: false, error: 'Cannot pay for a cancelled order' });
  }

  if (order.paymentStatus === 'PAID') {
    return res.status(409).json({ success: false, error: 'Order is already paid' });
  }

  // Authoritative paise conversion on server
  const amountPaise = Math.round(order.totalAmount * 100);
  if (amountPaise <= 0) {
    return res.status(400).json({ success: false, error: 'Invalid order amount' });
  }

  const razorpay = getRazorpayClient();

  // If Razorpay SDK is configured, create or reuse real Razorpay Order
  if (razorpay) {
    const existingPayment = await Payment.findOne({ orderId: order._id });

    // Reconcile with Razorpay if an existing gatewayOrderId is already captured (e.g. UPI QR paid out-of-band)
    if (
      existingPayment &&
      existingPayment.gateway === 'RAZORPAY' &&
      existingPayment.gatewayOrderId &&
      existingPayment.status !== 'SUCCESS'
    ) {
      try {
        const gwPayments: any = await razorpay.orders.fetchPayments(existingPayment.gatewayOrderId);
        const captured = gwPayments?.items?.find((p: any) => p.status === 'captured');
        if (captured) {
          await finalizeRazorpayPaymentSuccess({
            payment: existingPayment,
            order,
            gatewayPaymentId: captured.id,
            method: captured.method,
            signatureLabel: 'gateway_fetch_verified',
            note: `Razorpay payment reconciled from gateway (${captured.id})`,
            auditAction: 'PAYMENT_GATEWAY_RECONCILED',
            actorId: req.user.userId,
            actorRole: 'CUSTOMER',
            req,
          });
          return res.json({
            success: true,
            alreadyPaid: true,
            keyId: config.razorpay.keyId,
            keyMode: config.razorpayKeyMode,
            orderId: order._id,
            orderNumber: order.orderNumber,
            amount: order.totalAmount,
            amountPaise,
            currency: 'INR',
            gateway: 'RAZORPAY',
            gatewayOrderId: existingPayment.gatewayOrderId,
            isSimulated: false,
            simulatorAllowed: config.enableDevPaymentSimulator,
            order,
            payment: existingPayment,
          });
        }
      } catch (fetchErr) {
        logger.warn({ fetchErr, orderId: order._id }, 'Could not pre-fetch Razorpay order payments');
      }
    }

    if (
      existingPayment &&
      existingPayment.gateway === 'RAZORPAY' &&
      existingPayment.status === 'PENDING' &&
      existingPayment.amountPaise === amountPaise &&
      existingPayment.gatewayOrderId
    ) {
      return res.json({
        success: true,
        keyId: config.razorpay.keyId,
        keyMode: config.razorpayKeyMode,
        orderId: order._id,
        orderNumber: order.orderNumber,
        amount: order.totalAmount,
        amountPaise,
        currency: 'INR',
        gateway: 'RAZORPAY',
        gatewayOrderId: existingPayment.gatewayOrderId,
        isSimulated: false,
        simulatorAllowed: config.enableDevPaymentSimulator,
        customer: {
          name: order.customer.name,
          email: order.customer.email,
          phone: order.customer.phone,
        },
      });
    }

    try {
      const rzpOrder = await razorpay.orders.create({
        amount: amountPaise,
        currency: 'INR',
        receipt: order.orderNumber,
        notes: {
          orderId: order._id.toString(),
          orderNumber: order.orderNumber,
          customerId: order.customer.userId.toString(),
        },
      });

      const payment = await Payment.findOneAndUpdate(
        { orderId: order._id },
        {
          orderId: order._id,
          orderNumber: order.orderNumber,
          customerId: order.customer.userId,
          gateway: 'RAZORPAY',
          gatewayOrderId: rzpOrder.id,
          amount: order.totalAmount,
          amountPaise,
          currency: 'INR',
          status: 'PENDING',
          reconciliationStatus: 'UNRECONCILED',
          isSimulated: false,
        },
        { new: true, upsert: true }
      );

      order.paymentStatus = 'PENDING';
      order.paymentMethod = 'RAZORPAY';
      order.gatewayOrderId = rzpOrder.id;
      await order.save();

      await recordAudit({
        actorId: req.user.userId,
        actorRole: 'CUSTOMER',
        action: 'PAYMENT_GATEWAY_ORDER_CREATED',
        entity: 'Payment',
        entityId: payment._id.toString(),
        details: { orderNumber: order.orderNumber, gatewayOrderId: rzpOrder.id, amountPaise },
        req,
      });

      return res.json({
        success: true,
        keyId: config.razorpay.keyId,
        keyMode: config.razorpayKeyMode,
        orderId: order._id,
        orderNumber: order.orderNumber,
        amount: order.totalAmount,
        amountPaise,
        currency: 'INR',
        gateway: 'RAZORPAY',
        gatewayOrderId: rzpOrder.id,
        isSimulated: false,
        simulatorAllowed: config.enableDevPaymentSimulator,
        customer: {
          name: order.customer.name,
          email: order.customer.email,
          phone: order.customer.phone,
        },
      });
    } catch (err: any) {
      const statusCode = err?.statusCode === 429 ? 429 : 502;
      logger.error({ err, orderId: order._id, statusCode }, 'Razorpay order creation failed');
      return res.status(statusCode).json({
        success: false,
        rateLimited: statusCode === 429,
        error:
          statusCode === 429
            ? 'Razorpay rate limit reached. Please wait a few seconds and try again.'
            : err?.error?.description || err?.message || 'Razorpay gateway error creating order',
      });
    }
  }

  // Razorpay is NOT configured — check explicit development simulator toggle
  if (config.enableDevPaymentSimulator) {
    const existingSim = await Payment.findOne({ orderId: order._id });
    const simOrderId =
      existingSim?.gateway === 'DEV_SIMULATOR' && existingSim.status === 'PENDING' && existingSim.gatewayOrderId
        ? existingSim.gatewayOrderId
        : `dev_sim_ord_${crypto.randomBytes(8).toString('hex')}`;

    await Payment.findOneAndUpdate(
      { orderId: order._id },
      {
        orderId: order._id,
        orderNumber: order.orderNumber,
        customerId: order.customer.userId,
        gateway: 'DEV_SIMULATOR',
        gatewayOrderId: simOrderId,
        amount: order.totalAmount,
        amountPaise,
        currency: 'INR',
        status: 'PENDING',
        reconciliationStatus: 'UNRECONCILED',
        isSimulated: true,
      },
      { new: true, upsert: true }
    );

    order.paymentStatus = 'PENDING';
    order.paymentMethod = 'DEV_SIMULATOR';
    order.gatewayOrderId = simOrderId;
    await order.save();

    return res.json({
      success: true,
      keyId: null,
      orderId: order._id,
      orderNumber: order.orderNumber,
      amount: order.totalAmount,
      amountPaise,
      currency: 'INR',
      gateway: 'DEV_SIMULATOR',
      gatewayOrderId: simOrderId,
      isSimulated: true,
      simulatorAllowed: true,
      customer: {
        name: order.customer.name,
        email: order.customer.email,
        phone: order.customer.phone,
      },
    });
  }

  return res.status(503).json({
    success: false,
    code: 'GATEWAY_UNCONFIGURED',
    error:
      'Online payment gateway credentials are not configured on the server. Please select Pay at Counter or contact the administrator.',
  });
};

export const verifyPayment = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const parsed = verifyPaymentSchema.parse(req.body);
  if (!mongoose.Types.ObjectId.isValid(parsed.orderId)) {
    return res.status(400).json({ success: false, error: 'Invalid orderId' });
  }

  const order = await Order.findById(parsed.orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  // Enforce order ownership
  if (order.customer.userId.toString() !== req.user.userId) {
    return res.status(403).json({ success: false, error: 'Access denied: you do not own this order' });
  }

  const payment = await Payment.findOne({ orderId: order._id });
  if (!payment) {
    return res.status(404).json({ success: false, error: 'Payment record not found' });
  }

  // Idempotent success if webhook already finalized this exact Razorpay order/payment
  if (payment.status === 'SUCCESS' || order.paymentStatus === 'PAID') {
    if (
      payment.gateway === 'RAZORPAY' &&
      payment.gatewayOrderId === parsed.gatewayOrderId &&
      (!payment.gatewayPaymentId || payment.gatewayPaymentId === parsed.gatewayPaymentId)
    ) {
      return res.json({
        success: true,
        idempotent: true,
        message: 'Payment already verified and confirmed',
        order,
        payment,
      });
    }
    return res.status(409).json({
      success: false,
      error: 'Payment has already been verified and processed for this order',
    });
  }

  if (payment.isSimulated || payment.gateway !== 'RAZORPAY') {
    return res.status(400).json({
      success: false,
      error: 'Simulated payments cannot be verified through live Razorpay signature verification',
    });
  }

  if (!config.isRazorpayConfigured) {
    return res.status(503).json({ success: false, error: 'Razorpay credentials not configured' });
  }

  // Verify submitted gatewayOrderId matches server-stored gatewayOrderId
  if (!payment.gatewayOrderId || payment.gatewayOrderId !== parsed.gatewayOrderId) {
    await recordAudit({
      actorId: req.user.userId,
      actorRole: 'CUSTOMER',
      action: 'PAYMENT_VERIFICATION_ORDER_MISMATCH',
      entity: 'Payment',
      entityId: payment._id.toString(),
      details: { orderNumber: order.orderNumber },
      req,
    });
    return res.status(400).json({ success: false, error: 'Gateway order ID mismatch' });
  }

  // Timing-safe HMAC SHA-256 signature verification
  const payload = `${payment.gatewayOrderId}|${parsed.gatewayPaymentId}`;
  const expectedSignature = crypto
    .createHmac('sha256', config.razorpay.keySecret)
    .update(payload)
    .digest('hex');

  if (!timingSafeHexEqual(expectedSignature, parsed.signature)) {
    payment.status = 'FAILED';
    payment.reconciliationStatus = 'FAILED';
    payment.failureReason = 'HMAC signature mismatch';
    await payment.save();

    order.paymentStatus = 'FAILED';
    await order.save();

    await recordAudit({
      actorId: req.user.userId,
      actorRole: 'CUSTOMER',
      action: 'PAYMENT_SIGNATURE_FAILED',
      entity: 'Payment',
      entityId: payment._id.toString(),
      details: { orderNumber: order.orderNumber, gatewayOrderId: payment.gatewayOrderId },
      req,
    });

    socketEvents.paymentUpdated({
      orderId: order._id.toString(),
      customerId: order.customer.userId.toString(),
      status: payment.status,
      paymentStatus: order.paymentStatus,
    });

    return res.status(400).json({
      success: false,
      error: 'Cryptographic payment signature verification failed',
    });
  }

  // Valid cryptographic verification: transition payment & order atomically
  await finalizeRazorpayPaymentSuccess({
    payment,
    order,
    gatewayPaymentId: parsed.gatewayPaymentId,
    signatureLabel: 'hmac_sha256_verified',
    note: `Razorpay payment verified (${parsed.gatewayPaymentId})`,
    auditAction: 'PAYMENT_VERIFIED',
    actorId: req.user.userId,
    actorRole: 'CUSTOMER',
    req,
  });

  res.json({
    success: true,
    message: 'Payment verified cryptographically and order confirmed',
    order,
    payment,
  });
};

export const syncPaymentStatus = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const { orderId } = req.body as { orderId?: string };
  if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
    return res.status(400).json({ success: false, error: 'Valid orderId is required' });
  }

  const order = await Order.findById(orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  if (req.user.role !== 'OWNER' && order.customer.userId.toString() !== req.user.userId) {
    return res.status(403).json({ success: false, error: 'Access denied' });
  }

  const payment = await Payment.findOne({ orderId: order._id });
  if (!payment) {
    return res.json({ success: true, synced: false, order, payment: null });
  }

  if (payment.status === 'SUCCESS' || order.paymentStatus === 'PAID') {
    return res.json({ success: true, synced: true, order, payment });
  }

  const razorpay = getRazorpayClient();
  if (razorpay && payment.gateway === 'RAZORPAY' && payment.gatewayOrderId) {
    try {
      const gwPayments: any = await razorpay.orders.fetchPayments(payment.gatewayOrderId);
      const captured = gwPayments?.items?.find((p: any) => p.status === 'captured');
      if (captured) {
        await finalizeRazorpayPaymentSuccess({
          payment,
          order,
          gatewayPaymentId: captured.id,
          method: captured.method,
          signatureLabel: 'gateway_sync_verified',
          note: `Razorpay payment synced from gateway (${captured.id})`,
          auditAction: 'PAYMENT_GATEWAY_SYNCED',
          actorId: req.user.userId,
          actorRole: 'CUSTOMER',
          req,
        });
        return res.json({ success: true, synced: true, order, payment });
      }
    } catch (err: any) {
      const isRateLimited = err?.statusCode === 429;
      logger.warn({ err: err?.message, orderId, isRateLimited }, 'Razorpay sync-status check failed');
      if (isRateLimited) {
        return res.json({
          success: true,
          synced: false,
          rateLimited: true,
          order,
          payment,
        });
      }
    }
  }

  return res.json({ success: true, synced: false, order, payment });
};

export const markPaymentFailedOrCancelled = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const { orderId, reason, dismissed, diagnostics } = req.body as {
    orderId?: string;
    reason?: string;
    dismissed?: boolean;
    diagnostics?: {
      code?: string;
      description?: string;
      source?: string;
      step?: string;
      reason?: string;
      paymentId?: string;
      orderId?: string;
      httpStatus?: number;
    };
  };
  if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
    return res.status(400).json({ success: false, error: 'Valid orderId required' });
  }

  const order = await Order.findById(orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  if (order.customer.userId.toString() !== req.user.userId) {
    return res.status(403).json({ success: false, error: 'Access denied' });
  }

  const payment = await Payment.findOne({ orderId: order._id });
  if (order.paymentStatus === 'PAID' || payment?.status === 'SUCCESS') {
    return res.status(409).json({ success: false, error: 'Paid orders cannot be marked failed' });
  }

  // Modal dismissal leaves payment PENDING so out-of-band UPI QR captures aren't overwritten as FAILED
  const nextPaymentStatus = dismissed ? 'PENDING' : 'FAILED';
  if (payment) {
    payment.status = nextPaymentStatus;
    payment.reconciliationStatus = dismissed ? 'UNRECONCILED' : 'FAILED';
    payment.failureReason = reason || (dismissed ? 'Checkout modal dismissed by customer' : 'Cancelled or failed during checkout');
    if (diagnostics && typeof diagnostics === 'object') {
      payment.failureDiagnostics = {
        code: diagnostics.code ? String(diagnostics.code).slice(0, 80) : undefined,
        description: diagnostics.description ? String(diagnostics.description).slice(0, 300) : undefined,
        source: diagnostics.source ? String(diagnostics.source).slice(0, 80) : undefined,
        step: diagnostics.step ? String(diagnostics.step).slice(0, 80) : undefined,
        reason: diagnostics.reason ? String(diagnostics.reason).slice(0, 120) : undefined,
        paymentId: diagnostics.paymentId ? String(diagnostics.paymentId).slice(0, 80) : undefined,
        orderId: diagnostics.orderId ? String(diagnostics.orderId).slice(0, 80) : undefined,
        httpStatus: typeof diagnostics.httpStatus === 'number' ? diagnostics.httpStatus : undefined,
        recordedAt: new Date(),
      };
    }
    await payment.save();
  }

  order.paymentStatus = nextPaymentStatus;
  await order.save();

  await recordAudit({
    actorId: req.user.userId,
    actorRole: 'CUSTOMER',
    action: dismissed ? 'PAYMENT_CHECKOUT_DISMISSED' : 'PAYMENT_MARKED_FAILED',
    entity: 'Payment',
    entityId: payment?._id.toString(),
    details: { orderNumber: order.orderNumber, reason: reason || 'Checkout aborted', dismissed: Boolean(dismissed) },
    req,
  });

  socketEvents.paymentUpdated({
    orderId: order._id.toString(),
    customerId: order.customer.userId.toString(),
    status: nextPaymentStatus,
    paymentStatus: nextPaymentStatus,
  });

  res.json({ success: true, order, payment });
};

export const getOrderPaymentDetails = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const orderId = String(req.params.orderId || '');
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    return res.status(400).json({ success: false, error: 'Invalid orderId' });
  }

  const order = await Order.findById(orderId).select('customer.userId orderNumber paymentStatus paymentMethod');
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  if (req.user.role !== 'OWNER' && order.customer.userId.toString() !== req.user.userId) {
    return res.status(403).json({ success: false, error: 'Access denied' });
  }

  const payment = await Payment.findOne({ orderId }).select(
    'gateway gatewayOrderId gatewayPaymentId method amount amountPaise currency status reconciliationStatus settlementStatus verifiedAt failureReason failureDiagnostics refundId refundAmount refundReason refundedAt isSimulated createdAt'
  );

  res.json({ success: true, payment });
};

export const payAtCounter = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const { orderId } = req.body as { orderId?: string };
  if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
    return res.status(400).json({ success: false, error: 'Valid orderId is required' });
  }

  const order = await Order.findById(orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  if (order.customer.userId.toString() !== req.user.userId) {
    return res.status(403).json({ success: false, error: 'Access denied' });
  }

  if (order.paymentStatus === 'PAID') {
    return res.status(409).json({ success: false, error: 'Order is already paid' });
  }

  const amountPaise = Math.round(order.totalAmount * 100);
  const payment = await Payment.findOneAndUpdate(
    { orderId: order._id },
    {
      orderId: order._id,
      orderNumber: order.orderNumber,
      customerId: order.customer.userId,
      gateway: 'PAY_AT_COUNTER',
      method: 'CASH_OR_UPI_COUNTER',
      amount: order.totalAmount,
      amountPaise,
      currency: 'INR',
      status: 'PENDING',
      reconciliationStatus: 'UNRECONCILED',
      isSimulated: false,
    },
    { new: true, upsert: true }
  );

  order.paymentStatus = 'PAY_AT_COUNTER';
  order.paymentMethod = 'PAY_AT_COUNTER';
  await order.save();

  await recordAudit({
    actorId: req.user.userId,
    actorRole: 'CUSTOMER',
    action: 'PAYMENT_PAY_AT_COUNTER_SELECTED',
    entity: 'Payment',
    entityId: payment._id.toString(),
    details: { orderNumber: order.orderNumber, amount: order.totalAmount },
    req,
  });

  socketEvents.orderStatusUpdated(order);

  res.json({
    success: true,
    message: 'Order registered for Pay at Counter collection',
    order,
    payment,
  });
};

export const simulatePaymentSuccess = async (req: Request, res: Response) => {
  // Strictly forbidden in production or when explicitly disabled
  if (config.isProduction || !config.enableDevPaymentSimulator) {
    return res.status(403).json({
      success: false,
      error: 'Development payment simulator is disabled in this environment',
    });
  }

  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const { orderId } = req.body as { orderId?: string };
  if (!orderId || !mongoose.Types.ObjectId.isValid(orderId)) {
    return res.status(400).json({ success: false, error: 'Valid orderId is required' });
  }

  const order = await Order.findById(orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  // Enforce order ownership even in dev simulator
  if (order.customer.userId.toString() !== req.user.userId) {
    return res.status(403).json({
      success: false,
      error: 'Access denied: cannot simulate payment for another user order',
    });
  }

  if (order.paymentStatus === 'PAID') {
    return res.status(409).json({ success: false, error: 'Order is already paid' });
  }

  const amountPaise = Math.round(order.totalAmount * 100);
  const simOrderId = order.gatewayOrderId || `dev_sim_ord_${crypto.randomBytes(8).toString('hex')}`;
  const simPaymentId = `dev_sim_pay_${crypto.randomBytes(8).toString('hex')}`;

  const payment = await Payment.findOneAndUpdate(
    { orderId: order._id },
    {
      orderId: order._id,
      orderNumber: order.orderNumber,
      customerId: order.customer.userId,
      gateway: 'DEV_SIMULATOR',
      gatewayOrderId: simOrderId,
      gatewayPaymentId: simPaymentId,
      method: 'DEV_SIMULATOR',
      amount: order.totalAmount,
      amountPaise,
      currency: 'INR',
      status: 'SUCCESS',
      reconciliationStatus: 'SIMULATED',
      verifiedAt: new Date(),
      isSimulated: true,
    },
    { new: true, upsert: true }
  );

  order.paymentStatus = 'PAID';
  order.paymentMethod = 'DEV_SIMULATOR';
  order.gatewayOrderId = simOrderId;
  order.gatewayPaymentId = simPaymentId;
  if (order.status === 'PLACED') {
    order.status = 'CONFIRMED';
    order.statusHistory.push({
      status: 'CONFIRMED',
      changedAt: new Date(),
      changedByRole: 'SYSTEM',
      note: `Development test payment simulator (${simPaymentId})`,
    });
    if (order.inventoryReserved && !order.inventoryConsumed && !order.inventoryReleased) {
      await consumeReservedInventoryForOrder(
        order.items.map((i) => ({ menuItemId: i.menuItemId, name: i.name, quantity: i.quantity })),
        { orderId: order._id as mongoose.Types.ObjectId, orderNumber: order.orderNumber }
      );
      order.inventoryConsumed = true;
    }
  }
  await order.save();

  await recordAudit({
    actorId: req.user.userId,
    actorRole: 'CUSTOMER',
    action: 'PAYMENT_DEV_SIMULATED',
    entity: 'Payment',
    entityId: payment._id.toString(),
    details: { orderNumber: order.orderNumber, simPaymentId, isSimulated: true },
    req,
  });

  socketEvents.orderStatusUpdated(order);
  socketEvents.paymentUpdated({
    orderId: order._id.toString(),
    customerId: order.customer.userId.toString(),
    status: payment.status,
    paymentStatus: order.paymentStatus,
  });

  res.json({
    success: true,
    isSimulated: true,
    message: 'Payment recorded via Development Simulator (not a real Razorpay transaction)',
    order,
    payment,
  });
};

export const handleRazorpayWebhook = async (req: Request, res: Response) => {
  const signature = req.headers['x-razorpay-signature'] as string | undefined;
  const webhookSecret = config.razorpay.webhookSecret;

  if (!webhookSecret || webhookSecret.includes('YourRazorpay')) {
    logger.warn('Razorpay webhook received without configured RAZORPAY_WEBHOOK_SECRET');
    return res.status(503).json({ success: false, error: 'Webhook verification secret not configured' });
  }

  if (!signature || !Buffer.isBuffer(req.body)) {
    return res.status(400).json({ success: false, error: 'Missing webhook signature or raw body' });
  }

  const expectedSig = crypto
    .createHmac('sha256', webhookSecret)
    .update(req.body)
    .digest('hex');

  if (!timingSafeHexEqual(expectedSig, signature)) {
    logger.warn('Rejected Razorpay webhook with invalid HMAC signature');
    return res.status(401).json({ success: false, error: 'Invalid webhook signature' });
  }

  let parsedBody: any;
  try {
    parsedBody = JSON.parse(req.body.toString('utf8'));
  } catch {
    return res.status(400).json({ success: false, error: 'Malformed webhook JSON payload' });
  }

  const eventType: string = parsedBody.event || 'unknown';
  const payEntity = parsedBody?.payload?.payment?.entity;
  const refundEntity = parsedBody?.payload?.refund?.entity;

  const eventId =
    (req.headers['x-razorpay-event-id'] as string | undefined) ||
    `${eventType}:${crypto.createHash('sha256').update(req.body).digest('hex')}`;

  // Idempotent event deduplication via unique WebhookEvent.eventId
  try {
    await WebhookEvent.create({
      eventId,
      eventType,
      gateway: 'RAZORPAY',
      gatewayOrderId: payEntity?.order_id,
      gatewayPaymentId: payEntity?.id || refundEntity?.payment_id,
    });
  } catch (err: any) {
    if (err?.code === 11000) {
      return res.json({ received: true, idempotentDuplicate: true });
    }
    throw err;
  }

  if (eventType === 'payment.captured' || eventType === 'order.paid') {
    const gwOrderId = payEntity?.order_id;
    const gwPaymentId = payEntity?.id;
    if (gwOrderId && gwPaymentId) {
      const payment = await Payment.findOne({ gatewayOrderId: gwOrderId });
      if (payment && payment.status !== 'SUCCESS') {
        const order = await Order.findById(payment.orderId);
        if (order) {
          await finalizeRazorpayPaymentSuccess({
            payment,
            order,
            gatewayPaymentId: gwPaymentId,
            method: payEntity?.method || payment.method,
            signatureLabel: 'webhook_hmac_verified',
            note: `Confirmed via Razorpay webhook (${eventType})`,
            auditAction: 'WEBHOOK_PAYMENT_CAPTURED',
            actorRole: 'SYSTEM',
          });
        }
      }
    }
  } else if (eventType === 'payment.failed') {
    const gwOrderId = payEntity?.order_id;
    if (gwOrderId) {
      const payment = await Payment.findOne({ gatewayOrderId: gwOrderId });
      if (payment && payment.status !== 'SUCCESS') {
        payment.status = 'FAILED';
        payment.reconciliationStatus = 'FAILED';
        payment.failureReason = payEntity?.error_description || 'Payment failed at gateway';
        payment.failureDiagnostics = {
          code: payEntity?.error_code,
          description: payEntity?.error_description,
          source: payEntity?.error_source,
          step: payEntity?.error_step,
          reason: payEntity?.error_reason,
          paymentId: payEntity?.id,
          orderId: payEntity?.order_id,
          recordedAt: new Date(),
        };
        await payment.save();

        const order = await Order.findById(payment.orderId);
        if (order) {
          order.paymentStatus = 'FAILED';
          await order.save();
          socketEvents.paymentUpdated({
            orderId: order._id.toString(),
            customerId: order.customer.userId.toString(),
            status: 'FAILED',
            paymentStatus: 'FAILED',
          });
        }
      }
    }
  } else if (eventType === 'refund.processed' || eventType === 'refund.created') {
    const gwPaymentId = refundEntity?.payment_id || payEntity?.id;
    if (gwPaymentId) {
      const payment = await Payment.findOne({ gatewayPaymentId: gwPaymentId });
      if (payment) {
        payment.refundId = refundEntity?.id || payment.refundId;
        payment.refundAmount = refundEntity?.amount ? refundEntity.amount / 100 : payment.amount;
        payment.status = eventType === 'refund.processed' ? 'REFUNDED' : 'REFUND_PENDING';
        payment.reconciliationStatus = eventType === 'refund.processed' ? 'REFUNDED' : payment.reconciliationStatus;
        if (eventType === 'refund.processed') {
          payment.refundedAt = new Date();
        }
        await payment.save();

        const order = await Order.findById(payment.orderId);
        if (order) {
          order.paymentStatus = eventType === 'refund.processed' ? 'REFUNDED' : 'REFUND_PENDING';
          await order.save();
          socketEvents.orderStatusUpdated(order);
        }
      }
    }
  }

  res.json({ received: true, eventId, eventType });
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

export const getOwnerPayments = async (req: Request, res: Response) => {
  const { status, gateway, search, startDate, endDate } = req.query as Record<string, string | undefined>;

  const filter: any = {};
  if (status && status !== 'ALL') {
    filter.status = status;
  }
  if (gateway && gateway !== 'ALL') {
    if (gateway === 'SIMULATED') {
      filter.isSimulated = true;
    } else {
      filter.gateway = gateway;
    }
  }
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(`${startDate}T00:00:00.000Z`);
    if (endDate) filter.createdAt.$lte = new Date(`${endDate}T23:59:59.999Z`);
  }
  if (search && search.trim() !== '') {
    const q = search.trim();
    filter.$or = [
      { orderNumber: { $regex: q, $options: 'i' } },
      { gatewayPaymentId: { $regex: q, $options: 'i' } },
      { gatewayOrderId: { $regex: q, $options: 'i' } },
    ];
  }

  const [payments, allAgg] = await Promise.all([
    Payment.find(filter)
      .populate('customerId', 'name email studentId')
      .sort({ createdAt: -1 })
      .limit(200),
    Payment.find({}).select('status amount isSimulated gateway').lean(),
  ]);

  let totalCollected = 0;
  let pendingCount = 0;
  let pendingAmount = 0;
  let failedCount = 0;
  let simulatedCount = 0;
  let simulatedAmount = 0;
  let refundPendingCount = 0;
  let refundedCount = 0;
  let refundedAmount = 0;
  let payAtCounterCount = 0;

  for (const p of allAgg) {
    if (p.status === 'SUCCESS') {
      totalCollected += p.amount;
      if (p.isSimulated) {
        simulatedCount += 1;
        simulatedAmount += p.amount;
      }
    } else if (p.status === 'PENDING') {
      pendingCount += 1;
      pendingAmount += p.amount;
    } else if (p.status === 'FAILED') {
      failedCount += 1;
    } else if (p.status === 'REFUND_PENDING') {
      refundPendingCount += 1;
    } else if (p.status === 'REFUNDED') {
      refundedCount += 1;
      refundedAmount += p.amount;
    }
    if (p.gateway === 'PAY_AT_COUNTER') {
      payAtCounterCount += 1;
    }
  }

  res.json({
    success: true,
    summary: {
      totalCollected: Math.round(totalCollected * 100) / 100,
      pendingCount,
      pendingAmount: Math.round(pendingAmount * 100) / 100,
      failedCount,
      simulatedCount,
      simulatedAmount: Math.round(simulatedAmount * 100) / 100,
      refundPendingCount,
      refundedCount,
      refundedAmount: Math.round(refundedAmount * 100) / 100,
      payAtCounterCount,
    },
    payments,
  });
};

export const initiateRefund = async (req: Request, res: Response) => {
  const { reason } = req.body as { reason?: string };
  const payment = await Payment.findById(req.params.id);

  if (!payment) {
    return res.status(404).json({ success: false, error: 'Payment record not found' });
  }

  if (payment.status !== 'SUCCESS') {
    return res.status(400).json({
      success: false,
      error: `Only SUCCESS payments can be refunded (current status: ${payment.status})`,
    });
  }

  const order = await Order.findById(payment.orderId);
  const razorpay = getRazorpayClient();

  if (payment.gateway === 'RAZORPAY' && !payment.isSimulated) {
    if (!razorpay || !payment.gatewayPaymentId) {
      return res.status(503).json({
        success: false,
        error: 'Razorpay gateway credentials or payment ID missing for live refund',
      });
    }

    try {
      const refundRes: any = await razorpay.payments.refund(payment.gatewayPaymentId, {
        amount: payment.amountPaise,
        notes: {
          orderNumber: payment.orderNumber,
          reason: reason || 'Owner initiated refund',
        },
      });

      const isProcessed = refundRes.status === 'processed';
      payment.refundId = refundRes.id;
      payment.refundAmount = (refundRes.amount || payment.amountPaise) / 100;
      payment.refundReason = reason || 'Owner initiated refund';
      payment.status = isProcessed ? 'REFUNDED' : 'REFUND_PENDING';
      payment.reconciliationStatus = isProcessed ? 'REFUNDED' : 'VERIFIED';
      if (isProcessed) payment.refundedAt = new Date();
      await payment.save();

      if (order) {
        order.paymentStatus = isProcessed ? 'REFUNDED' : 'REFUND_PENDING';
        await order.save();
        socketEvents.orderStatusUpdated(order);
      }

      await recordAudit({
        actorId: req.user?.userId,
        actorRole: 'OWNER',
        action: 'PAYMENT_REFUND_INITIATED',
        entity: 'Payment',
        entityId: payment._id.toString(),
        details: {
          orderNumber: payment.orderNumber,
          refundId: refundRes.id,
          status: payment.status,
          reason,
        },
        req,
      });

      return res.json({
        success: true,
        message: `Razorpay refund initiated (${payment.status})`,
        payment,
      });
    } catch (err: any) {
      return res.status(502).json({
        success: false,
        error: err?.error?.description || err?.message || 'Razorpay refund API failed',
      });
    }
  }

  // Simulated or Counter payment refund
  payment.refundId = `local_ref_${crypto.randomBytes(6).toString('hex')}`;
  payment.refundAmount = payment.amount;
  payment.refundReason = reason || 'Owner refunded test/counter payment';
  payment.status = 'REFUNDED';
  payment.reconciliationStatus = 'REFUNDED';
  payment.refundedAt = new Date();
  await payment.save();

  if (order) {
    order.paymentStatus = 'REFUNDED';
    await order.save();
    socketEvents.orderStatusUpdated(order);
  }

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: 'PAYMENT_REFUNDED_LOCAL',
    entity: 'Payment',
    entityId: payment._id.toString(),
    details: { orderNumber: payment.orderNumber, isSimulated: payment.isSimulated, reason },
    req,
  });

  res.json({ success: true, message: 'Refund recorded cleanly', payment });
};
