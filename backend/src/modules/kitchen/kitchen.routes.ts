import { Router } from 'express';
import { getKdsFeed, getIntelligentQueue, overrideQueuePriority } from './kitchen.controller.js';
import { authenticate, requireRole } from '../../middleware/auth.js';

const router = Router();

router.get('/kds', authenticate, requireRole('OWNER'), getKdsFeed);
router.get('/queue', authenticate, requireRole('OWNER'), getIntelligentQueue);
router.patch('/queue/:orderId/override', authenticate, requireRole('OWNER'), overrideQueuePriority);

export default router;
