import { Request, Response } from 'express';
import { z } from 'zod';
import { Review } from '../../models/Review.js';
import { Order } from '../../models/Order.js';
import { MenuItem } from '../../models/MenuItem.js';
import { recordAudit } from '../../services/audit.js';

const createReviewSchema = z.object({
  orderId: z.string().min(1),
  menuItemId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().max(400).optional(),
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

  if (existing) {
    existing.rating = data.rating;
    existing.comment = data.comment?.trim();
    await existing.save();
    return res.json({ success: true, message: 'Review updated', review: existing });
  }

  const review = await Review.create({
    orderId: order._id,
    customerId: req.user.userId,
    menuItemId: data.menuItemId,
    rating: data.rating,
    comment: data.comment?.trim(),
  });

  await recordAudit({
    actorId: req.user.userId,
    actorRole: 'CUSTOMER',
    action: 'REVIEW_SUBMITTED',
    entity: 'Review',
    entityId: review._id.toString(),
    details: { menuItemId: data.menuItemId, rating: data.rating },
    req,
  });

  res.status(201).json({ success: true, message: 'Thank you for your feedback!', review });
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
