import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import mongoose from 'mongoose';
import { config, isOriginAllowed } from './config/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import { handleRazorpayWebhook } from './modules/payments/payments.controller.js';

import authRoutes from './modules/auth/auth.routes.js';
import menuRoutes from './modules/menu/menu.routes.js';
import ordersRoutes from './modules/orders/orders.routes.js';
import paymentsRoutes from './modules/payments/payments.routes.js';
import pickupRoutes from './modules/pickup/pickup.routes.js';
import kitchenRoutes from './modules/kitchen/kitchen.routes.js';
import inventoryRoutes from './modules/inventory/inventory.routes.js';
import analyticsRoutes from './modules/analytics/analytics.routes.js';
import settingsRoutes from './modules/settings/settings.routes.js';
import reviewsRoutes from './modules/reviews/reviews.routes.js';

export const createApp = () => {
  const app = express();

  app.set('trust proxy', 1);

  // Security Headers
  app.use(helmet());

  // Strict CORS Policy (No wildcard with credentials)
  app.use(
    cors({
      origin: (origin, callback) => {
        if (isOriginAllowed(origin, config.corsOrigins)) {
          callback(null, true);
        } else {
          callback(new Error(`CORS policy rejected origin: ${origin}`));
        }
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
    })
  );

  // Raw body webhook route MUST be mounted BEFORE express.json() so HMAC verification matches exact bytes
  app.post(
    '/api/v1/payments/webhook',
    express.raw({ type: 'application/json', limit: '2mb' }),
    handleRazorpayWebhook
  );

  // General API Rate Limiting
  const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 500,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, error: 'Too many requests. Please try again later.' },
  });
  app.use('/api', generalLimiter);

  // Request Body Parsers
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

  // Readiness & Health Endpoint (Reports actual DB connectivity)
  app.get('/health', (_req, res) => {
    const dbReady = mongoose.connection.readyState === 1;
    const statusCode = dbReady ? 200 : 503;

    res.status(statusCode).json({
      status: dbReady ? 'healthy' : 'unhealthy',
      service: 'quickbite-backend',
      database: dbReady ? 'connected' : 'disconnected',
      environment: config.nodeEnv,
      razorpayConfigured: config.isRazorpayConfigured,
      simulatorEnabled: config.enableDevPaymentSimulator,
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
  app.use('/api/v1/settings', settingsRoutes);
  app.use('/api/v1/reviews', reviewsRoutes);

  // Error Handling Middleware
  app.use(errorHandler);

  return app;
};
