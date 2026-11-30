import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  register,
  login,
  refreshAccessToken,
  getMe,
  logout,
  toggleFavoriteMenuItem,
  getFavorites,
} from './auth.controller.js';
import { authenticate, optionalAuth } from '../../middleware/auth.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many authentication attempts. Please wait 15 minutes.' },
});

router.post('/register', authLimiter, register);
router.post('/login', authLimiter, login);
router.post('/refresh', refreshAccessToken);
router.get('/me', authenticate, getMe);
router.post('/logout', optionalAuth, logout);

router.get('/favorites', authenticate, getFavorites);
router.post('/favorites/:menuItemId', authenticate, toggleFavoriteMenuItem);

export default router;
