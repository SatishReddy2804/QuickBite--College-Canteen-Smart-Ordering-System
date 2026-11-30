import { Router } from 'express';
import { getCanteenStatus, updateCanteenStatus } from './settings.controller.js';
import { authenticate, requireRole } from '../../middleware/auth.js';

const router = Router();

router.get('/canteen', getCanteenStatus);
router.put('/canteen', authenticate, requireRole('OWNER'), updateCanteenStatus);

export default router;
