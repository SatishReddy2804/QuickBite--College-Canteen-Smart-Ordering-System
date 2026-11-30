import { Router } from 'express';
import { getPickupSlots } from './pickup.controller.js';

const router = Router();

router.get('/slots', getPickupSlots);

export default router;
