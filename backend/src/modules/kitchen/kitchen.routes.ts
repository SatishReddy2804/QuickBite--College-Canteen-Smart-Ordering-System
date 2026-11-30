import { Router } from 'express';
import { getKdsFeed, getIntelligentQueue } from './kitchen.controller.js';
import { authenticate, requireRole } from '../../middleware/auth.js';

const router = Router();

router.get('/kds', authenticate, requireRole('OWNER'), getKdsFeed);
router.get('/queue', authenticate, requireRole('OWNER'), getIntelligentQueue);

export default router;
