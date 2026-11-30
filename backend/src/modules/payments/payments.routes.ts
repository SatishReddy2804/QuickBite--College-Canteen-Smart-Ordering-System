import { Router } from 'express';
import {
  createPaymentOrder,
  verifyPayment,
  markPaymentFailedOrCancelled,
  payAtCounter,
  simulatePaymentSuccess,
  getPaymentSummary,
  getOwnerPayments,
  initiateRefund,
} from './payments.controller.js';
import { authenticate, requireRole } from '../../middleware/auth.js';

const router = Router();

router.post('/create-order', authenticate, createPaymentOrder);
router.post('/verify', authenticate, verifyPayment);
router.post('/mark-failed', authenticate, markPaymentFailedOrCancelled);
router.post('/pay-at-counter', authenticate, payAtCounter);
router.post('/simulate-success', authenticate, simulatePaymentSuccess);

// Owner Payment Management Workspace
router.get('/summary', authenticate, requireRole('OWNER'), getPaymentSummary);
router.get('/owner/list', authenticate, requireRole('OWNER'), getOwnerPayments);
router.post('/:id/refund', authenticate, requireRole('OWNER'), initiateRefund);

export default router;
