import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config/index.js';
import { errorHandler } from './middleware/errorHandler.js';

import authRoutes from './modules/auth/auth.routes.js';
import menuRoutes from './modules/menu/menu.routes.js';
import ordersRoutes from './modules/orders/orders.routes.js';
import paymentsRoutes from './modules/payments/payments.routes.js';
import pickupRoutes from './modules/pickup/pickup.routes.js';
import kitchenRoutes from './modules/kitchen/kitchen.routes.js';
import inventoryRoutes from './modules/inventory/inventory.routes.js';
import analyticsRoutes from './modules/analytics/analytics.routes.js';

export const createApp = () => {
  const app = express();

  // Security Middleware
  app.use(helmet());
  app.use(
    cors({
      origin: '*', // Allow client connections
      credentials: true,
    })
  );

  // Rate Limiting
  const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 500,
    message: { success: false, error: 'Too many requests. Please try again later.' },
  });
  app.use('/api', generalLimiter);

  // Request Body Parsers
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Health Endpoint for Render and Monitoring
  app.get('/health', (_req, res) => {
    res.json({
      status: 'healthy',
      service: 'quickbite-backend',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  });

  // API v1 Routes
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/menu', menuRoutes);
  app.use('/api/v1/orders', ordersRoutes);
  app.use('/api/v1/payments', paymentsRoutes);
  app.use('/api/v1/pickup', pickupRoutes);
  app.use('/api/v1/kitchen', kitchenRoutes);
  app.use('/api/v1/inventory', inventoryRoutes);
  app.use('/api/v1/analytics', analyticsRoutes);

  // Error Handling Middleware
  app.use(errorHandler);

  return app;
};
