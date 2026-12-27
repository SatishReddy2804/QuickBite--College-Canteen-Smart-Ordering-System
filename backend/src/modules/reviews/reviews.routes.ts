import { Router } from 'express';
import {
  createReview,
  getMenuReviews,
  getAllRatingsSummary,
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
router.post('/', authenticate, createReview);

// Order-specific feedback
router.get('/order/my', authenticate, getMyOrderFeedback);
router.get('/order/:orderId', authenticate, getOrderFeedbackByOrder);
router.post('/order', authenticate, submitOrderFeedback);
router.put('/order/:orderId', authenticate, updateOrderFeedback);

// Owner feedback management
router.get('/owner/feedback', authenticate, requireRole('OWNER'), getOwnerOrderFeedback);

export default router;
