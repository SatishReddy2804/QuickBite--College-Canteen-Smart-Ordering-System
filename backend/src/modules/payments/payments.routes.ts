import { Router } from 'express';
import {
  createPaymentOrder,
  verifyPayment,
  simulatePaymentSuccess,
  getPaymentSummary,
} from './payments.controller.js';
import { authenticate, requireRole } from '../../middleware/auth.js';

const router = Router();

router.post('/create-order', authenticate, createPaymentOrder);
router.post('/verify', authenticate, verifyPayment);
router.post('/simulate-success', authenticate, simulatePaymentSuccess);
router.get('/summary', authenticate, requireRole('OWNER'), getPaymentSummary);

export default router;
