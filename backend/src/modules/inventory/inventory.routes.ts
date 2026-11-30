import { Router } from 'express';
import {
  getInventoryList,
  createInventoryItem,
  updateInventoryItem,
  getInventoryMovements,
  getReorderSuggestions,
  getRecipes,
  saveRecipe,
  getWasteRecords,
  logWasteRecord,
} from './inventory.controller.js';
import { authenticate, requireRole } from '../../middleware/auth.js';

const router = Router();

router.get('/', authenticate, requireRole('OWNER'), getInventoryList);
router.post('/', authenticate, requireRole('OWNER'), createInventoryItem);
router.put('/:id', authenticate, requireRole('OWNER'), updateInventoryItem);
router.get('/movements', authenticate, requireRole('OWNER'), getInventoryMovements);
router.get('/reorder-suggestions', authenticate, requireRole('OWNER'), getReorderSuggestions);

router.get('/recipes', authenticate, requireRole('OWNER'), getRecipes);
router.post('/recipes', authenticate, requireRole('OWNER'), saveRecipe);

router.get('/waste', authenticate, requireRole('OWNER'), getWasteRecords);
router.post('/waste', authenticate, requireRole('OWNER'), logWasteRecord);

export default router;
