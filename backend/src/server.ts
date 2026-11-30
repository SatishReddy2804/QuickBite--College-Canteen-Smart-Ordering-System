import http from 'http';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { config, validateProductionConfig } from './config/index.js';
import { logger } from './utils/logger.js';
import { initSocket } from './sockets/index.js';
import { CanteenSettings } from './models/CanteenSettings.js';

const startServer = async () => {
  try {
    // Enforce production secret/CORS/payment invariants before accepting traffic
    validateProductionConfig();

    let mongoUri = config.mongoUri;
    const useMemoryDb = process.env.USE_MEMORY_DB === 'true';

    if (useMemoryDb && !config.isProduction) {
      logger.info('USE_MEMORY_DB=true — Starting in-memory MongoDB instance for local development...');
      const { MongoMemoryServer } = await import('mongodb-memory-server');
      const mongod = await MongoMemoryServer.create({
        instance: {
          launchTimeout: 30000,
        },
      });
      mongoUri = mongod.getUri();
      logger.info({ uri: mongoUri }, 'In-memory MongoDB started');

      // Clean up mongod on process exit
      const cleanupMongod = async () => {
        try { await mongod.stop(); } catch { /* ignore */ }
      };
      process.on('SIGTERM', cleanupMongod);
      process.on('SIGINT', cleanupMongod);
    } else if (!mongoUri || mongoUri.trim() === '') {
      logger.error('MONGODB_URI is not set. Set it in backend/.env, or set USE_MEMORY_DB=true for local development.');
      process.exit(1);
    }

    logger.info('Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    logger.info('MongoDB connected successfully');

    // Ensure singleton CanteenSettings exists safely (idempotent)
    await CanteenSettings.updateOne(
      { key: 'DEFAULT' },
      { $setOnInsert: { key: 'DEFAULT', isOpen: true } },
      { upsert: true }
    );

    // Auto-seed demo data when using in-memory DB (data is empty on every restart)
    if (useMemoryDb) {
      logger.info('Auto-seeding demo data into in-memory database...');
      try {
        const { seedDemoDatabase } = await import('./seed.js');
        await seedDemoDatabase({ confirmReset: true });
        logger.info('Demo data seeded successfully');
      } catch (seedErr: any) {
        logger.warn({ err: seedErr.message }, 'Demo seed skipped or partially failed — app will still start');
      }
    }

    const app = createApp();
    const server = http.createServer(app);
    initSocket(server);

    server.listen(config.port, '0.0.0.0', () => {
      logger.info(
        {
          port: config.port,
          env: config.nodeEnv,
          razorpayConfigured: config.isRazorpayConfigured,
          simulatorEnabled: config.enableDevPaymentSimulator,
        },
        `QuickBite Backend server listening on 0.0.0.0:${config.port}`
      );
    });

    const shutdown = async (signal: string) => {
      logger.info({ signal }, 'Shutting down server gracefully...');
      server.close(async () => {
        try {
          await mongoose.connection.close(false);
          logger.info('Database and HTTP server closed cleanly');
          process.exit(0);
        } catch (err) {
          logger.error({ err }, 'Error closing MongoDB connection');
          process.exit(1);
        }
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err: any) {
    logger.error({ err }, 'Fatal startup failure — refusing to serve in degraded/insecure mode');
    process.exit(1);
  }
};

startServer();
