import { Router } from 'express';
import {
  getMenuItems,
  getCategories,
  getMenuItemById,
  createMenuItem,
  updateMenuItem,
  updateAvailability,
  deleteMenuItem,
  createCategory,
} from './menu.controller.js';
import { authenticate, requireRole } from '../../middleware/auth.js';

const router = Router();

// Public menu browsing
router.get('/', getMenuItems);
router.get('/categories', getCategories);
router.get('/:id', getMenuItemById);

// Owner menu operations
router.post('/', authenticate, requireRole('OWNER'), createMenuItem);
router.put('/:id', authenticate, requireRole('OWNER'), updateMenuItem);
router.patch('/:id/availability', authenticate, requireRole('OWNER'), updateAvailability);
router.delete('/:id', authenticate, requireRole('OWNER'), deleteMenuItem);
router.post('/categories', authenticate, requireRole('OWNER'), createCategory);

export default router;
