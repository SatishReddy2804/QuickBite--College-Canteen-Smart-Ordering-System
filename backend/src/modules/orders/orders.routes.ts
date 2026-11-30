import { Router } from 'express';
import {
  createOrder,
  getMyOrders,
  getOrderById,
  getOwnerOrders,
  updateOrderStatus,
  verifyPickupByQR,
  cancelOrder,
} from './orders.controller.js';
import { authenticate, requireRole } from '../../middleware/auth.js';

const router = Router();

// Customer endpoints
router.post('/', authenticate, createOrder);
router.get('/my', authenticate, getMyOrders);

// Owner endpoints
router.get('/owner/all', authenticate, requireRole('OWNER'), getOwnerOrders);
router.patch('/:id/status', authenticate, requireRole('OWNER'), updateOrderStatus);
router.post('/verify-pickup', authenticate, requireRole('OWNER'), verifyPickupByQR);

// Shared / authorized endpoints
router.get('/:id', authenticate, getOrderById);
router.post('/:id/cancel', authenticate, cancelOrder);

export default router;
