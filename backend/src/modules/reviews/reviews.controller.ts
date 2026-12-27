import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Review } from '../../models/Review.js';
import { OrderFeedback } from '../../models/OrderFeedback.js';
import { Order } from '../../models/Order.js';
import { MenuItem } from '../../models/MenuItem.js';
import { recordAudit } from '../../services/audit.js';
import { socketEvents } from '../../sockets/index.js';

const sanitizeText = (raw?: string): string =>
  (raw || '').replace(/<[^>]*>/g, '').trim();

const createReviewSchema = z.object({
  orderId: z.string().min(1),
  menuItemId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(400).optional(),
});

const orderFeedbackSchema = z.object({
  orderId: z.string().min(1),
  overallRating: z.number().int().min(1).max(5),
  foodQualityRating: z.number().int().min(1).max(5),
  tasteRating: z.number().int().min(1).max(5),
  packagingRating: z.number().int().min(1).max(5),
  pickupExperienceRating: z.number().int().min(1).max(5),
  comment: z.string().max(500).optional(),
  suggestions: z.string().max(500).optional(),
});

export const createReview = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const data = createReviewSchema.parse(req.body);

  const order = await Order.findById(data.orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  if (order.customer.userId.toString() !== req.user.userId) {
    return res.status(403).json({ success: false, error: 'You can only review your own orders' });
  }

  if (order.status !== 'COMPLETED') {
    return res.status(400).json({ success: false, error: 'Ratings are allowed only after order completion' });
  }

  const itemInOrder = order.items.some((it) => it.menuItemId.toString() === data.menuItemId);
  if (!itemInOrder) {
    return res.status(400).json({ success: false, error: 'Menu item is not part of this order' });
  }

  const existing = await Review.findOne({
    orderId: order._id,
    customerId: req.user.userId,
    menuItemId: data.menuItemId,
  });

  let savedReview: any;
  let isUpdate = false;

  if (existing) {
    isUpdate = true;
    existing.rating = data.rating;
    existing.comment = sanitizeText(data.comment);
    await existing.save();
    savedReview = existing;
  } else {
    savedReview = await Review.create({
      orderId: order._id,
      customerId: req.user.userId,
      menuItemId: data.menuItemId,
      rating: data.rating,
      comment: sanitizeText(data.comment),
    });
  }

  // Compute authoritative rating aggregate for this menu item and broadcast via Socket.IO
  const agg = await Review.aggregate([
    { $match: { menuItemId: new mongoose.Types.ObjectId(data.menuItemId) } },
    { $group: { _id: '$menuItemId', avgRating: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  const updatedAverageRating = agg[0] ? Math.round(agg[0].avgRating * 10) / 10 : data.rating;
  const updatedReviewCount = agg[0] ? agg[0].count : 1;

  await recordAudit({
    actorId: req.user.userId,
    actorRole: 'CUSTOMER',
    action: isUpdate ? 'REVIEW_UPDATED' : 'REVIEW_SUBMITTED',
    entity: 'Review',
    entityId: savedReview._id.toString(),
    details: { menuItemId: data.menuItemId, rating: data.rating },
    req,
  });

  socketEvents.reviewCreated({
    reviewId: savedReview._id.toString(),
    menuItemId: data.menuItemId,
    rating: savedReview.rating,
    comment: savedReview.comment,
    customerDisplayName: req.user.name || order.customer?.name || 'Verified Student',
    verifiedPurchase: true,
    createdAt: savedReview.createdAt || new Date(),
    updatedAverageRating,
    updatedReviewCount,
  });

  if (isUpdate) {
    return res.json({
      success: true,
      message: 'Review updated',
      review: savedReview,
      updatedAverageRating,
      updatedReviewCount,
    });
  }

  res.status(201).json({
    success: true,
    message: 'Thank you for your feedback!',
    review: savedReview,
    updatedAverageRating,
    updatedReviewCount,
  });
};

export const getMenuReviews = async (req: Request, res: Response) => {
  const { menuItemId } = req.params;
  const item = await MenuItem.findById(menuItemId).select('_id name');
  if (!item) {
    return res.status(404).json({ success: false, error: 'Menu item not found' });
  }

  const reviews = await Review.find({ menuItemId })
    .populate('customerId', 'name')
    .sort({ createdAt: -1 })
    .limit(30);

  const count = reviews.length;
  const averageRating =
    count > 0 ? Math.round((reviews.reduce((sum, r) => sum + r.rating, 0) / count) * 10) / 10 : null;

  res.json({
    success: true,
    menuItemId,
    count,
    averageRating,
    reviews,
  });
};

export const getAllRatingsSummary = async (_req: Request, res: Response) => {
  const agg = await Review.aggregate([
    {
      $group: {
        _id: '$menuItemId',
        avgRating: { $avg: '$rating' },
        reviewCount: { $sum: 1 },
      },
    },
  ]);

  const ratingsMap: Record<string, { avgRating: number; reviewCount: number }> = {};
  agg.forEach((row) => {
    ratingsMap[row._id.toString()] = {
      avgRating: Math.round(row.avgRating * 10) / 10,
      reviewCount: row.reviewCount,
    };
  });

  res.json({ success: true, ratings: ratingsMap });
};

export const submitOrderFeedback = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const data = orderFeedbackSchema.parse(req.body);
  if (!mongoose.Types.ObjectId.isValid(data.orderId)) {
    return res.status(400).json({ success: false, error: 'Invalid orderId' });
  }

  const order = await Order.findById(data.orderId);
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  if (order.customer.userId.toString() !== req.user.userId) {
    return res.status(403).json({ success: false, error: 'You can only submit feedback for your own orders' });
  }

  if (order.status !== 'COMPLETED') {
    return res.status(400).json({
      success: false,
      error: 'Order feedback can be submitted after the order is completed',
    });
  }

  const existing = await OrderFeedback.findOne({ orderId: order._id });
  if (existing) {
    return res.status(409).json({
      success: false,
      error: 'Feedback has already been submitted for this order. Use edit to update it.',
    });
  }

  const feedback = await OrderFeedback.create({
    orderId: order._id,
    orderNumber: order.orderNumber,
    customerId: new mongoose.Types.ObjectId(req.user.userId),
    menuItemIds: order.items.map((i) => i.menuItemId),
    overallRating: data.overallRating,
    foodQualityRating: data.foodQualityRating,
    tasteRating: data.tasteRating,
    packagingRating: data.packagingRating,
    pickupExperienceRating: data.pickupExperienceRating,
    comment: sanitizeText(data.comment),
    suggestions: sanitizeText(data.suggestions),
    moderationStatus: 'PUBLISHED',
  });

  await recordAudit({
    actorId: req.user.userId,
    actorRole: 'CUSTOMER',
    action: 'ORDER_FEEDBACK_SUBMITTED',
    entity: 'OrderFeedback',
    entityId: feedback._id.toString(),
    details: { orderNumber: order.orderNumber, overallRating: data.overallRating },
    req,
  });

  res.status(201).json({ success: true, message: 'Thank you for your order feedback!', feedback });
};

export const updateOrderFeedback = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const orderId = String(req.params.orderId || '');
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    return res.status(400).json({ success: false, error: 'Invalid orderId' });
  }

  const data = orderFeedbackSchema.omit({ orderId: true }).parse(req.body);
  const existing = await OrderFeedback.findOne({ orderId });
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Feedback not found for this order' });
  }

  if (existing.customerId.toString() !== req.user.userId) {
    return res.status(403).json({ success: false, error: 'Access denied: you do not own this feedback' });
  }

  existing.overallRating = data.overallRating;
  existing.foodQualityRating = data.foodQualityRating;
  existing.tasteRating = data.tasteRating;
  existing.packagingRating = data.packagingRating;
  existing.pickupExperienceRating = data.pickupExperienceRating;
  existing.comment = sanitizeText(data.comment);
  existing.suggestions = sanitizeText(data.suggestions);
  await existing.save();

  await recordAudit({
    actorId: req.user.userId,
    actorRole: 'CUSTOMER',
    action: 'ORDER_FEEDBACK_UPDATED',
    entity: 'OrderFeedback',
    entityId: existing._id.toString(),
    details: { orderNumber: existing.orderNumber, overallRating: data.overallRating },
    req,
  });

  res.json({ success: true, message: 'Feedback updated successfully', feedback: existing });
};

export const getMyOrderFeedback = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const feedbacks = await OrderFeedback.find({ customerId: req.user.userId })
    .populate('orderId', 'orderNumber totalAmount status items createdAt')
    .sort({ createdAt: -1 })
    .limit(50);

  res.json({ success: true, count: feedbacks.length, feedbacks });
};

export const getOrderFeedbackByOrder = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const orderId = String(req.params.orderId || '');
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    return res.status(400).json({ success: false, error: 'Invalid orderId' });
  }

  const order = await Order.findById(orderId).select('customer.userId');
  if (!order) {
    return res.status(404).json({ success: false, error: 'Order not found' });
  }

  if (req.user.role !== 'OWNER' && order.customer.userId.toString() !== req.user.userId) {
    return res.status(403).json({ success: false, error: 'Access denied' });
  }

  const feedback = await OrderFeedback.findOne({ orderId });
  res.json({ success: true, feedback });
};

export const getOwnerOrderFeedback = async (req: Request, res: Response) => {
  const { rating, search, startDate, endDate } = req.query as Record<string, string | undefined>;

  const filter: any = {};
  if (rating && rating !== 'ALL') {
    const r = Number(rating);
    if (r >= 1 && r <= 5) filter.overallRating = r;
  }
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(`${startDate}T00:00:00.000Z`);
    if (endDate) filter.createdAt.$lte = new Date(`${endDate}T23:59:59.999Z`);
  }
  if (search && search.trim()) {
    const q = search.trim();
    filter.$or = [
      { orderNumber: { $regex: q, $options: 'i' } },
      { comment: { $regex: q, $options: 'i' } },
      { suggestions: { $regex: q, $options: 'i' } },
    ];
  }

  const [feedbacks, allDocs] = await Promise.all([
    OrderFeedback.find(filter)
      .populate('orderId', 'orderNumber totalAmount items createdAt pickupPreference')
      .populate('customerId', 'name studentId')
      .sort({ createdAt: -1 })
      .limit(200),
    OrderFeedback.find({}).select('overallRating foodQualityRating tasteRating packagingRating pickupExperienceRating').lean(),
  ]);

  const totalCount = allDocs.length;
  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sumOverall = 0;
  let sumFood = 0;
  let sumTaste = 0;
  let sumPkg = 0;
  let sumPickup = 0;

  for (const doc of allDocs) {
    distribution[doc.overallRating] = (distribution[doc.overallRating] || 0) + 1;
    sumOverall += doc.overallRating;
    sumFood += doc.foodQualityRating;
    sumTaste += doc.tasteRating;
    sumPkg += doc.packagingRating;
    sumPickup += doc.pickupExperienceRating;
  }

  const avg = (total: number) => (totalCount > 0 ? Math.round((total / totalCount) * 10) / 10 : 0);

  res.json({
    success: true,
    summary: {
      totalCount,
      averageOverall: avg(sumOverall),
      averageFoodQuality: avg(sumFood),
      averageTaste: avg(sumTaste),
      averagePackaging: avg(sumPkg),
      averagePickupExperience: avg(sumPickup),
      distribution,
    },
    feedbacks,
  });
};

export const getEligibleOrdersForItemReview = async (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required' });
  }

  const menuItemId = String(req.params.menuItemId || '');
  if (!mongoose.Types.ObjectId.isValid(menuItemId)) {
    return res.status(400).json({ success: false, error: 'Invalid menuItemId' });
  }

  const [orders, existingReviews] = await Promise.all([
    Order.find({
      'customer.userId': req.user.userId,
      status: 'COMPLETED',
      'items.menuItemId': new mongoose.Types.ObjectId(menuItemId),
    })
      .select('_id orderNumber createdAt')
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
    Review.find({
      customerId: req.user.userId,
      menuItemId: new mongoose.Types.ObjectId(menuItemId),
    })
      .select('orderId rating comment')
      .lean(),
  ]);

  const reviewByOrderId = new Map<string, any>();
  existingReviews.forEach((r: any) => reviewByOrderId.set(r.orderId.toString(), r));

  const eligibleOrders = orders.map((o: any) => {
    const existing = reviewByOrderId.get(o._id.toString());
    return {
      orderId: o._id.toString(),
      orderNumber: o.orderNumber,
      createdAt: o.createdAt,
      existingReview: existing
        ? { rating: existing.rating, comment: existing.comment || '' }
        : null,
    };
  });

  res.json({ success: true, eligibleOrders });
};

export const getOwnerItemReviews = async (req: Request, res: Response) => {
  const { menuItemId, rating, search, startDate, endDate } = req.query as Record<
    string,
    string | undefined
  >;

  const filter: any = {};
  if (menuItemId && menuItemId !== 'ALL' && mongoose.Types.ObjectId.isValid(menuItemId)) {
    filter.menuItemId = new mongoose.Types.ObjectId(menuItemId);
  }
  if (rating && rating !== 'ALL') {
    const r = Number(rating);
    if (r >= 1 && r <= 5) filter.rating = r;
  }
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(`${startDate}T00:00:00.000Z`);
    if (endDate) filter.createdAt.$lte = new Date(`${endDate}T23:59:59.999Z`);
  }
  if (search && search.trim()) {
    const q = search.trim();
    filter.comment = { $regex: q, $options: 'i' };
  }

  const reviews = await Review.find(filter)
    .populate('menuItemId', 'name price category')
    .populate('customerId', 'name')
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  const totalCount = reviews.length;
  const averageRating =
    totalCount > 0
      ? Math.round((reviews.reduce((s: number, r: any) => s + r.rating, 0) / totalCount) * 10) / 10
      : 0;

  res.json({
    success: true,
    summary: {
      totalCount,
      averageRating,
    },
    reviews,
  });
};
