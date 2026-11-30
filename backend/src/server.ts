import http from 'http';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { config } from './config/index.js';
import { logger } from './utils/logger.js';
import { initSocket } from './sockets/index.js';

const app = createApp();
const server = http.createServer(app);

// Initialize Socket.IO
initSocket(server);

// Connect to MongoDB & start server
const startServer = async () => {
  try {
    const mongoUri = config.mongoUri;

    if (!mongoUri || mongoUri.trim() === '') {
      logger.error('MONGODB_URI is not set. Please set it in backend/.env and restart.');
      process.exit(1);
    }

    logger.info('Connecting to MongoDB...');
    await mongoose.connect(mongoUri);
    logger.info('MongoDB connected successfully');

    server.listen(config.port, () => {
      logger.info(`QuickBite Backend server running on port ${config.port} [${config.nodeEnv}]`);
    });
  } catch (err: any) {
    logger.error({ err }, 'Failed to connect to database or start server');
    // If local development without local mongod running, keep server alive with warning for routing inspection
    server.listen(config.port, () => {
      logger.warn(`QuickBite Backend running in DEGRADED mode (Database disconnected) on port ${config.port}`);
    });
  }
};

startServer();

// Graceful shutdown
const shutdown = async () => {
  logger.info('Shutting down server gracefully...');
  server.close(() => {
    mongoose.connection.close(false);
    logger.info('Server closed');
    process.exit(0);
  });
};

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
