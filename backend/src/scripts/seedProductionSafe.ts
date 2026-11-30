import mongoose from 'mongoose';
import { Category } from '../models/Category.js';
import { CanteenSettings } from '../models/CanteenSettings.js';
import { ensureSlotsForDate } from '../modules/pickup/pickup.controller.js';
import { getCampusNow } from '../services/time.service.js';
import { config } from '../config/index.js';
import { logger } from '../utils/logger.js';

const DEFAULT_CATEGORIES = [
  { name: 'Breakfast & Morning Bites', slug: 'breakfast', icon: 'Coffee', sortOrder: 1, mealPeriod: 'BREAKFAST' },
  { name: 'Value Meals & Combos', slug: 'meals-combos', icon: 'Utensils', sortOrder: 2, mealPeriod: 'LUNCH' },
  { name: 'Quick Snacks & Burgers', slug: 'snacks', icon: 'Pizza', sortOrder: 3, mealPeriod: 'SNACKS' },
  { name: 'Beverages & Coolers', slug: 'beverages', icon: 'CupSoda', sortOrder: 4, mealPeriod: 'ALL_DAY' },
];

/**
 * Production-safe idempotent setup:
 * Ensures singleton CanteenSettings, baseline categories (if missing), and today's pickup slots.
 * NEVER deletes or overwrites users, orders, payments, menu items, inventory, recipes, or logs.
 */
const run = async () => {
  if (!config.mongoUri) {
    throw new Error('MONGODB_URI is required');
  }

  await mongoose.connect(config.mongoUri);

  await CanteenSettings.updateOne(
    { key: 'DEFAULT' },
    { $setOnInsert: { key: 'DEFAULT', isOpen: true } },
    { upsert: true }
  );

  for (const cat of DEFAULT_CATEGORIES) {
    await Category.updateOne({ slug: cat.slug }, { $setOnInsert: cat }, { upsert: true });
  }

  const today = getCampusNow().dateStr;
  await ensureSlotsForDate(today);

  logger.info({ date: today }, 'Production-safe idempotent seed completed without deleting existing data');
  await mongoose.disconnect();
};

run()
  .then(() => process.exit(0))
  .catch((err) => {
    logger.error({ err }, 'Production-safe seed failed');
    process.exit(1);
  });
