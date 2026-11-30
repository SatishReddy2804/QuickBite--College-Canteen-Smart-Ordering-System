import { Router } from 'express';
import { createReview, getMenuReviews, getAllRatingsSummary } from './reviews.controller.js';
import { authenticate } from '../../middleware/auth.js';

const router = Router();

router.get('/summary', getAllRatingsSummary);
router.get('/menu/:menuItemId', getMenuReviews);
router.post('/', authenticate, createReview);

export default router;
