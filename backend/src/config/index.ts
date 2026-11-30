import dotenv from 'dotenv';
dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  mongoUri: process.env.MONGODB_URI || '',  // empty string triggers in-memory MongoDB in development
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || 'quickbite_dev_jwt_access_secret_key_32chars',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'quickbite_dev_jwt_refresh_secret_key_32chars',
  jwtAccessExpiry: process.env.JWT_ACCESS_EXPIRY || '1h',
  jwtRefreshExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:3000').split(','),
  mlServiceUrl: process.env.ML_SERVICE_URL || 'http://localhost:8000',
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_quickbite_demo',
    keySecret: process.env.RAZORPAY_KEY_SECRET || 'rzp_test_secret_demo',
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || 'quickbite_webhook_secret',
  },
  ownerInit: {
    email: process.env.OWNER_INIT_EMAIL || 'owner@quickbite.com',
    password: process.env.OWNER_INIT_PASSWORD || 'QuickBiteAdmin2026!',
    name: process.env.OWNER_INIT_NAME || 'Campus Canteen Director',
  }
};
