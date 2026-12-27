import dotenv from 'dotenv';
dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

const DEV_JWT_ACCESS_DEFAULT = 'quickbite_dev_jwt_access_secret_key_32chars_only_dev';
const DEV_JWT_REFRESH_DEFAULT = 'quickbite_dev_jwt_refresh_secret_key_32chars_only_dev';

const parseOrigins = (raw: string | undefined): string[] => {
  if (!raw) return [];
  return raw
    .split(',')
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
};

export const validateProductionConfig = () => {
  if (!isProduction) return;

  const errors: string[] = [];

  if (!process.env.MONGODB_URI || process.env.MONGODB_URI.trim() === '') {
    errors.push('MONGODB_URI must be configured in production');
  }

  const accessSecret = process.env.JWT_ACCESS_SECRET;
  const refreshSecret = process.env.JWT_REFRESH_SECRET;
  if (!accessSecret || accessSecret.length < 32 || accessSecret === DEV_JWT_ACCESS_DEFAULT) {
    errors.push('JWT_ACCESS_SECRET must be set to a strong >=32 char secret in production');
  }
  if (!refreshSecret || refreshSecret.length < 32 || refreshSecret === DEV_JWT_REFRESH_DEFAULT) {
    errors.push('JWT_REFRESH_SECRET must be set to a strong >=32 char secret in production');
  }

  const origins = parseOrigins(process.env.CORS_ORIGIN);
  if (origins.length === 0 || origins.includes('*')) {
    errors.push('CORS_ORIGIN must explicitly list allowed domains (no wildcard) in production');
  }

  const rzpKey = process.env.RAZORPAY_KEY_ID || '';
  const rzpSec = process.env.RAZORPAY_KEY_SECRET || '';
  if (rzpKey.includes('demo') || rzpSec.includes('demo') || rzpKey.includes('YourTestKey')) {
    errors.push('Demo/placeholder Razorpay credentials are forbidden in production');
  }

  const allowCounterOnly = process.env.ALLOW_COUNTER_ONLY_PAYMENTS === 'true';
  if ((!rzpKey || !rzpSec) && !allowCounterOnly) {
    errors.push(
      'RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET must be set in production (or explicitly set ALLOW_COUNTER_ONLY_PAYMENTS=true)'
    );
  }

  if (process.env.ENABLE_DEV_PAYMENT_SIMULATOR === 'true') {
    errors.push('ENABLE_DEV_PAYMENT_SIMULATOR cannot be enabled in production');
  }

  if (errors.length > 0) {
    throw new Error(`Production configuration validation failed:\n- ${errors.join('\n- ')}`);
  }
};

const razorpayKeyId = process.env.RAZORPAY_KEY_ID || '';
const razorpayKeySecret = process.env.RAZORPAY_KEY_SECRET || '';
const razorpayWebhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || '';

const isRazorpayConfigured =
  Boolean(razorpayKeyId) &&
  Boolean(razorpayKeySecret) &&
  !razorpayKeyId.includes('demo') &&
  !razorpayKeyId.includes('YourTestKey') &&
  !razorpayKeySecret.includes('demo') &&
  !razorpayKeySecret.includes('YourTestKey');

const razorpayKeyMode: 'TEST' | 'LIVE' | 'UNCONFIGURED' = !isRazorpayConfigured
  ? 'UNCONFIGURED'
  : razorpayKeyId.startsWith('rzp_live_')
  ? 'LIVE'
  : 'TEST';

// Simulator CANNOT be enabled in production under any circumstances
const enableDevPaymentSimulator =
  !isProduction && process.env.ENABLE_DEV_PAYMENT_SIMULATOR === 'true';

const defaultDevOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:3000'];
const configuredOrigins = parseOrigins(process.env.CORS_ORIGIN);
const corsOrigins =
  configuredOrigins.length > 0 ? configuredOrigins : isProduction ? [] : defaultDevOrigins;

const configuredSocketOrigins = parseOrigins(process.env.SOCKET_CORS_ORIGIN);
const socketCorsOrigins =
  configuredSocketOrigins.length > 0 ? configuredSocketOrigins : corsOrigins;

export const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv,
  isProduction,
  mongoUri: process.env.MONGODB_URI || '',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || DEV_JWT_ACCESS_DEFAULT,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || DEV_JWT_REFRESH_DEFAULT,
  jwtAccessExpiry: process.env.JWT_ACCESS_EXPIRY || '15m',
  jwtRefreshExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',
  corsOrigins,
  socketCorsOrigins,
  mlServiceUrl: (process.env.ML_SERVICE_URL || 'http://localhost:8000').replace(/\/$/, ''),
  enableDevPaymentSimulator,
  isRazorpayConfigured,
  razorpayKeyMode,
  razorpay: {
    keyId: razorpayKeyId,
    keySecret: razorpayKeySecret,
    webhookSecret: razorpayWebhookSecret,
  },
  ownerInit: {
    email: process.env.OWNER_INIT_EMAIL || '',
    password: process.env.OWNER_INIT_PASSWORD || '',
    name: process.env.OWNER_INIT_NAME || 'Campus Canteen Director',
  },
  campusTimezone: process.env.CAMPUS_TIMEZONE || 'Asia/Kolkata',
};

export const isOriginAllowed = (origin: string | undefined, allowedList = config.corsOrigins): boolean => {
  // Non-browser clients (curl, server-to-server, Postman) send no Origin header
  if (!origin) return true;
  const normalized = origin.trim().replace(/\/$/, '');
  if (allowedList.includes('*')) return false; // Never permit wildcard with credentials
  return allowedList.includes(normalized);
};
