import { Router } from 'express';
import {
  createReview,
  getMenuReviews,
  getAllRatingsSummary,
  getEligibleOrdersForItemReview,
  getOwnerItemReviews,
  submitOrderFeedback,
  updateOrderFeedback,
  getMyOrderFeedback,
  getOrderFeedbackByOrder,
  getOwnerOrderFeedback,
} from './reviews.controller.js';
import { authenticate, requireRole } from '../../middleware/auth.js';

const router = Router();

router.get('/summary', getAllRatingsSummary);
router.get('/menu/:menuItemId', getMenuReviews);
router.get('/eligible-orders/:menuItemId', authenticate, getEligibleOrdersForItemReview);
router.post('/', authenticate, createReview);

// Order-specific feedback
router.get('/order/my', authenticate, getMyOrderFeedback);
router.get('/order/:orderId', authenticate, getOrderFeedbackByOrder);
router.post('/order', authenticate, submitOrderFeedback);
router.put('/order/:orderId', authenticate, updateOrderFeedback);

// Owner feedback & item review management
router.get('/owner/feedback', authenticate, requireRole('OWNER'), getOwnerOrderFeedback);
router.get('/owner/item-reviews', authenticate, requireRole('OWNER'), getOwnerItemReviews);

export default router;
