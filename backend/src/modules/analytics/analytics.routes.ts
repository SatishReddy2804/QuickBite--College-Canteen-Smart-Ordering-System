import { Router } from 'express';
import {
  getOwnerOverview,
  getRecommendations,
  getPreparationPlanner,
  updatePlannerSuggestion,
  getForecasting,
  getProfitability,
  getSalesReports,
  getAuditLogs,
} from './analytics.controller.js';
import { authenticate, requireRole, optionalAuth } from '../../middleware/auth.js';

const router = Router();

// Customer Smart Picks
router.get('/recommendations', optionalAuth, getRecommendations);

// Owner Intelligence & Analytics
router.get('/overview', authenticate, requireRole('OWNER'), getOwnerOverview);
router.get('/planner', authenticate, requireRole('OWNER'), getPreparationPlanner);
router.post('/planner/action', authenticate, requireRole('OWNER'), updatePlannerSuggestion);
router.get('/forecasting', authenticate, requireRole('OWNER'), getForecasting);
router.get('/profitability', authenticate, requireRole('OWNER'), getProfitability);
router.get('/reports/sales', authenticate, requireRole('OWNER'), getSalesReports);
router.get('/audit-logs', authenticate, requireRole('OWNER'), getAuditLogs);

export default router;
