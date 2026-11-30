import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { User } from './models/User.js';
import { Category } from './models/Category.js';
import { MenuItem } from './models/MenuItem.js';
import { Inventory } from './models/Inventory.js';
import { Recipe } from './models/Recipe.js';
import { Order } from './models/Order.js';
import { Payment } from './models/Payment.js';
import { WasteRecord } from './models/WasteRecord.js';
import { CanteenSettings } from './models/CanteenSettings.js';
import { AuditLog } from './models/AuditLog.js';
import { config } from './config/index.js';
import { logger } from './utils/logger.js';
import { ensureSlotsForDate } from './modules/pickup/pickup.controller.js';
import { getCampusNow } from './services/time.service.js';

export const seedDemoDatabase = async (options: { confirmReset?: boolean } = {}) => {
  if (config.isProduction) {
    throw new Error('Refusing to run destructive demo seed in production environment!');
  }
  if (!options.confirmReset) {
    throw new Error(
      'Demo seed clears existing data. Pass --confirm-reset to acknowledge destructive reset.'
    );
  }

  if (mongoose.connection.readyState !== 1) {
    const mongoUri = config.mongoUri;
    if (!mongoUri || mongoUri.trim() === '') {
      throw new Error('MONGODB_URI is not set. Set it in backend/.env');
    }

    logger.info('Starting QuickBite local demo database seeding...');
    await mongoose.connect(mongoUri);
  } else {
    logger.info('Starting QuickBite local demo database seeding on active connection...');
  }

  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    MenuItem.deleteMany({}),
    Inventory.deleteMany({}),
    Recipe.deleteMany({}),
    Order.deleteMany({}),
    Payment.deleteMany({}),
    WasteRecord.deleteMany({}),
    AuditLog.deleteMany({}),
  ]);

  const salt = await bcrypt.genSalt(10);
  const ownerPassword = process.env.OWNER_INIT_PASSWORD || 'QuickBiteAdmin2026!';
  const ownerEmail = (process.env.OWNER_INIT_EMAIL || 'owner@quickbite.com').toLowerCase();

  const [ownerHash, student1Hash, student2Hash] = await Promise.all([
    bcrypt.hash(ownerPassword, salt),
    bcrypt.hash('Student123!', salt),
    bcrypt.hash('Student123!', salt),
  ]);

  const owner = await User.create({
    name: config.ownerInit.name || 'Campus Canteen Director',
    email: ownerEmail,
    passwordHash: ownerHash,
    role: 'OWNER',
    department: 'Hospitality & Dining Services',
    phone: '+91 98765 43210',
    accountStatus: 'ACTIVE',
  });

  const student1 = await User.create({
    name: 'Rohit Sharma',
    email: 'rohit@campus.edu',
    passwordHash: student1Hash,
    role: 'CUSTOMER',
    studentId: 'CS2023-042',
    department: 'Computer Science',
    phone: '+91 98111 22334',
    dietaryPreferences: ['VEG'],
    accountStatus: 'ACTIVE',
  });

  const student2 = await User.create({
    name: 'Priya Patel',
    email: 'priya@campus.edu',
    passwordHash: student2Hash,
    role: 'CUSTOMER',
    studentId: 'EC2024-118',
    department: 'Electronics & Communication',
    phone: '+91 98222 33445',
    dietaryPreferences: [],
    accountStatus: 'ACTIVE',
  });

  await CanteenSettings.findOneAndUpdate(
    { key: 'DEFAULT' },
    {
      key: 'DEFAULT',
      canteenName: 'QuickBite Campus Canteen',
      isOpen: true,
      scheduleEnabled: false,
      openTime: '08:00',
      closeTime: '20:30',
      allowScheduledWhenClosed: true,
      kitchenCapacity: 4,
      updatedBy: owner._id,
    },
    { upsert: true }
  );

  const [catBreakfast, catLunch, catSnacks, catBeverages] = await Category.create([
    { name: 'Breakfast & Morning Bites', slug: 'breakfast', icon: 'Coffee', sortOrder: 1, mealPeriod: 'BREAKFAST' },
    { name: 'Value Meals & Combos', slug: 'meals-combos', icon: 'Utensils', sortOrder: 2, mealPeriod: 'LUNCH' },
    { name: 'Quick Snacks & Burgers', slug: 'snacks', icon: 'Pizza', sortOrder: 3, mealPeriod: 'SNACKS' },
    { name: 'Beverages & Coolers', slug: 'beverages', icon: 'CupSoda', sortOrder: 4, mealPeriod: 'ALL_DAY' },
  ]);

  const [invBun, invPatty, invCheese, invRice, invPaneer, invTeaLeaves, invMilk] = await Inventory.create([
    { name: 'Burger Bun (Pair)', category: 'BAKERY', availableQty: 180, unit: 'PIECES', costPerUnit: 6, reorderThreshold: 30, supplierInfo: 'FreshBake Campus Bakery' },
    { name: 'Crispy Veg Patty', category: 'FROZEN', availableQty: 140, unit: 'PIECES', costPerUnit: 14, reorderThreshold: 25, supplierInfo: 'AgroFoods Supply' },
    { name: 'Amul Cheese Slice', category: 'DAIRY', availableQty: 85, unit: 'PIECES', costPerUnit: 11, reorderThreshold: 20, supplierInfo: 'Campus Dairy Hub' },
    { name: 'Basmati Rice', category: 'GRAINS', availableQty: 45, unit: 'KG', costPerUnit: 65, reorderThreshold: 10, supplierInfo: 'Wholesale Grains Co' },
    { name: 'Fresh Dairy Paneer', category: 'DAIRY', availableQty: 18, unit: 'KG', costPerUnit: 340, reorderThreshold: 5, supplierInfo: 'Campus Dairy Hub' },
    { name: 'Assam Gold Tea Leaves', category: 'BEVERAGE_BASE', availableQty: 8, unit: 'KG', costPerUnit: 280, reorderThreshold: 2, supplierInfo: 'Tea Estates Direct' },
    { name: 'Standardized Fresh Milk', category: 'DAIRY', availableQty: 35, unit: 'LITERS', costPerUnit: 58, reorderThreshold: 10, supplierInfo: 'Campus Dairy Hub' },
  ]);

  const [itemBurger, itemPaneerWrap, itemThali, itemPoha, itemChai, itemColdCoffee] = await MenuItem.create([
    {
      name: 'Classic Crispy Veg Burger',
      description: 'Golden spiced vegetable patty with crisp lettuce, sliced tomato, and creamy herb mayonnaise.',
      category: catSnacks._id,
      price: 65,
      variableCost: 31,
      image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80',
      isAvailable: true,
      isSoldOut: false,
      prepTimeMinutes: 8,
      dietary: 'VEG',
      allergens: ['Gluten', 'Dairy'],
      isSpecialToday: true,
      discountPercent: 10,
    },
    {
      name: 'Smoky Paneer Tikka Wrap',
      description: 'Char-grilled cottage cheese cubes tossed in spicy tandoori mint chutney rolled in soft paratha.',
      category: catSnacks._id,
      price: 90,
      variableCost: 42,
      image: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=600&q=80',
      isAvailable: true,
      isSoldOut: false,
      prepTimeMinutes: 10,
      dietary: 'VEG',
      allergens: ['Dairy', 'Gluten'],
      isSpecialToday: false,
    },
    {
      name: 'Executive Deluxe Thali Combo',
      description: 'Paneer butter masala, dal tadka, 2 butter rotis, fragrant jeera rice, salad & sweet gulab jamun.',
      category: catLunch._id,
      price: 130,
      variableCost: 55,
      image: 'https://images.unsplash.com/photo-1610057099443-fde8c4d50f91?auto=format&fit=crop&w=600&q=80',
      isAvailable: true,
      isSoldOut: false,
      prepTimeMinutes: 12,
      dietary: 'VEG',
      allergens: ['Dairy', 'Gluten'],
      isSpecialToday: true,
    },
    {
      name: 'Indori Spiced Poha',
      description: 'Fluffy beaten rice tempered with mustard, roasted peanuts, green chillies & fresh coriander.',
      category: catBreakfast._id,
      price: 35,
      variableCost: 12,
      image: 'https://images.unsplash.com/photo-1645177628172-a94c1f96e6db?auto=format&fit=crop&w=600&q=80',
      isAvailable: true,
      isSoldOut: false,
      prepTimeMinutes: 5,
      dietary: 'VEGAN',
      allergens: ['Peanuts'],
      isSpecialToday: false,
    },
    {
      name: 'Kullad Special Masala Chai',
      description: 'Slow-brewed strong Assam tea infused with fresh crushed cardamom, ginger and holy basil.',
      category: catBeverages._id,
      price: 20,
      variableCost: 11.16,
      image: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=600&q=80',
      isAvailable: true,
      isSoldOut: false,
      prepTimeMinutes: 4,
      dietary: 'VEG',
      allergens: ['Dairy'],
      isSpecialToday: false,
    },
    {
      name: 'Frothy Cold Coffee with Vanilla',
      description: 'Thick blended iced espresso with chilled rich milk and a scoop of vanilla ice cream.',
      category: catBeverages._id,
      price: 55,
      variableCost: 20,
      image: 'https://images.unsplash.com/photo-1517701550927-30cf4ba1dba5?auto=format&fit=crop&w=600&q=80',
      isAvailable: true,
      isSoldOut: false,
      prepTimeMinutes: 6,
      dietary: 'VEG',
      allergens: ['Dairy'],
      isSpecialToday: true,
    },
  ]);

  await Recipe.create([
    {
      menuItemId: itemBurger._id,
      ingredients: [
        { ingredientId: invBun._id, name: invBun.name, requiredQty: 1, unit: 'PIECES' },
        { ingredientId: invPatty._id, name: invPatty.name, requiredQty: 1, unit: 'PIECES' },
        { ingredientId: invCheese._id, name: invCheese.name, requiredQty: 1, unit: 'PIECES' },
      ],
    },
    {
      menuItemId: itemChai._id,
      ingredients: [
        { ingredientId: invTeaLeaves._id, name: invTeaLeaves.name, requiredQty: 0.015, unit: 'KG' },
        { ingredientId: invMilk._id, name: invMilk.name, requiredQty: 0.12, unit: 'LITERS' },
      ],
    },
  ]);

  const todayStr = getCampusNow().dateStr;
  await ensureSlotsForDate(todayStr);

  const ord1Num = `QB-${todayStr.replace(/-/g, '')}-0001`;
  const ord1 = await Order.create({
    orderNumber: ord1Num,
    token: 'T-01',
    customer: {
      userId: student1._id,
      name: student1.name,
      email: student1.email,
      phone: student1.phone,
      studentId: student1.studentId,
    },
    items: [
      {
        menuItemId: itemBurger._id,
        name: itemBurger.name,
        unitPrice: 58.5,
        variableCostSnapshot: itemBurger.variableCost,
        quantity: 2,
        itemSubtotal: 117,
        customization: 'Extra spicy, no onions',
      },
      {
        menuItemId: itemChai._id,
        name: itemChai.name,
        unitPrice: 20,
        variableCostSnapshot: itemChai.variableCost,
        quantity: 2,
        itemSubtotal: 40,
        customization: 'Less sugar',
      },
    ],
    subtotal: 157,
    discount: 0,
    tax: 7.85,
    totalAmount: 164.85,
    status: 'PREPARING',
    paymentStatus: 'PAID',
    paymentMethod: 'DEV_SIMULATOR',
    gatewayOrderId: `dev_sim_seed_ord_1`,
    gatewayPaymentId: `dev_sim_seed_pay_1`,
    pickupPreference: 'ASAP',
    kitchenPriorityScore: 78,
    estimatedReadyTime: new Date(Date.now() + 8 * 60000),
    actualStartTime: new Date(),
    qrCodeToken: `QBV2-${crypto.randomBytes(18).toString('hex')}-01`,
    inventoryReserved: true,
    inventoryConsumed: true,
  });

  await Payment.create({
    orderId: ord1._id,
    orderNumber: ord1.orderNumber,
    customerId: student1._id,
    gateway: 'DEV_SIMULATOR',
    gatewayOrderId: 'dev_sim_seed_ord_1',
    gatewayPaymentId: 'dev_sim_seed_pay_1',
    method: 'DEV_SIMULATOR',
    amount: 164.85,
    amountPaise: 16485,
    currency: 'INR',
    status: 'SUCCESS',
    reconciliationStatus: 'SIMULATED',
    verifiedAt: new Date(),
    isSimulated: true,
  });

  const ord2Num = `QB-${todayStr.replace(/-/g, '')}-0002`;
  const ord2 = await Order.create({
    orderNumber: ord2Num,
    token: 'T-02',
    customer: {
      userId: student2._id,
      name: student2.name,
      email: student2.email,
      phone: student2.phone,
      studentId: student2.studentId,
    },
    items: [
      {
        menuItemId: itemThali._id,
        name: itemThali.name,
        unitPrice: 130,
        variableCostSnapshot: itemThali.variableCost,
        quantity: 1,
        itemSubtotal: 130,
      },
    ],
    subtotal: 130,
    discount: 0,
    tax: 6.5,
    totalAmount: 136.5,
    status: 'READY',
    paymentStatus: 'PAID',
    paymentMethod: 'DEV_SIMULATOR',
    gatewayOrderId: `dev_sim_seed_ord_2`,
    gatewayPaymentId: `dev_sim_seed_pay_2`,
    pickupPreference: 'SCHEDULED',
    pickupSlot: {
      date: todayStr,
      startTime: '12:30',
      endTime: '12:45',
      slotWindow: '12:30 – 12:45',
    },
    kitchenPriorityScore: 92,
    estimatedReadyTime: new Date(),
    actualStartTime: new Date(Date.now() - 15 * 60000),
    actualReadyTime: new Date(),
    qrCodeToken: `QBV2-${crypto.randomBytes(18).toString('hex')}-02`,
    inventoryReserved: true,
    inventoryConsumed: true,
  });

  await Payment.create({
    orderId: ord2._id,
    orderNumber: ord2.orderNumber,
    customerId: student2._id,
    gateway: 'DEV_SIMULATOR',
    gatewayOrderId: 'dev_sim_seed_ord_2',
    gatewayPaymentId: 'dev_sim_seed_pay_2',
    method: 'DEV_SIMULATOR',
    amount: 136.5,
    amountPaise: 13650,
    currency: 'INR',
    status: 'SUCCESS',
    reconciliationStatus: 'SIMULATED',
    verifiedAt: new Date(),
    isSimulated: true,
  });

  await WasteRecord.create({
    date: todayStr,
    mealPeriod: 'BREAKFAST',
    menuItemId: itemPoha._id,
    itemName: itemPoha.name,
    preparedQty: 25,
    soldQty: 22,
    wastedQty: 3,
    reason: 'UNSOLD_END_OF_DAY',
    estimatedCost: 36,
  });

  logger.info('Demo database seeding completed cleanly!');
};

if (process.argv[1]?.includes('seed')) {
  const confirmReset = process.argv.includes('--confirm-reset');
  seedDemoDatabase({ confirmReset })
    .then(() => {
      logger.info('Demo seed finished.');
      process.exit(0);
    })
    .catch((err) => {
      logger.error({ err }, 'Demo seed aborted');
      process.exit(1);
    });
}
