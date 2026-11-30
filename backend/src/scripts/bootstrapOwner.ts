import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { CanteenSettings } from '../models/CanteenSettings.js';
import { AuditLog } from '../models/AuditLog.js';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

/**
 * Idempotent one-time Owner bootstrap script.
 * Safe to run repeatedly in staging or production; never deletes business data.
 */
const run = async () => {
  const mongoUri = config.mongoUri;
  const email = (process.env.OWNER_INIT_EMAIL || config.ownerInit.email).trim().toLowerCase();
  const password = process.env.OWNER_INIT_PASSWORD || config.ownerInit.password;
  const name = process.env.OWNER_INIT_NAME || config.ownerInit.name || 'Campus Canteen Director';

  if (!mongoUri) {
    throw new Error('MONGODB_URI is required');
  }
  if (!email || !password || password.length < 8) {
    throw new Error('OWNER_INIT_EMAIL and a strong OWNER_INIT_PASSWORD (>=8 chars) must be set');
  }

  await mongoose.connect(mongoUri);

  const existing = await User.findOne({ email });
  if (existing) {
    if (existing.role !== 'OWNER') {
      throw new Error(`Email ${email} already exists as role ${existing.role}; refusing unsafe elevation`);
    }
    logger.info({ email }, 'Owner account already exists — skipping creation');
  } else {
    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(password, salt);

    const owner = await User.create({
      name,
      email,
      passwordHash,
      role: 'OWNER',
      department: 'Canteen Administration',
      accountStatus: 'ACTIVE',
    });

    await AuditLog.create({
      actorId: owner._id,
      actorRole: 'SYSTEM',
      action: 'OWNER_BOOTSTRAPPED',
      entity: 'User',
      entityId: owner._id.toString(),
      details: { email },
    });

    logger.info({ email }, 'Owner account bootstrapped cleanly');
  }

  await CanteenSettings.updateOne(
    { key: 'DEFAULT' },
    { $setOnInsert: { key: 'DEFAULT', isOpen: true } },
    { upsert: true }
  );

  await mongoose.disconnect();
};

run()
  .then(() => process.exit(0))
  .catch((err) => {
    logger.error({ err }, 'Owner bootstrap failed');
    process.exit(1);
  });
