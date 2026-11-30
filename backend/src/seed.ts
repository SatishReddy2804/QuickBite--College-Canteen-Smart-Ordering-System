import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from './models/User.js';
import { Category } from './models/Category.js';
import { MenuItem } from './models/MenuItem.js';
import { Inventory } from './models/Inventory.js';
import { Recipe } from './models/Recipe.js';
import { Order } from './models/Order.js';
import { WasteRecord } from './models/WasteRecord.js';
import { config } from './config/index.js';
import { logger } from './utils/logger.js';
import { ensureSlotsForDate } from './modules/pickup/pickup.controller.js';

export const seedDatabase = async () => {
  logger.info('Starting QuickBite comprehensive database seeding...');

  const mongoUri = config.mongoUri;
  if (!mongoUri || mongoUri.trim() === '') {
    logger.error('MONGODB_URI is not set. Cannot seed. Set it in backend/.env');
    process.exit(1);
  }

  await mongoose.connect(mongoUri);

  // Clear existing collections
  await Promise.all([
    User.deleteMany({}),
    Category.deleteMany({}),
    MenuItem.deleteMany({}),
    Inventory.deleteMany({}),
    Recipe.deleteMany({}),
    Order.deleteMany({}),
    WasteRecord.deleteMany({}),
  ]);

  logger.info('Cleaned old records. Creating Users...');

  // 1. Users
  const salt = await bcrypt.genSalt(10);
  const ownerHash = await bcrypt.hash(config.ownerInit.password, salt);
  const student1Hash = await bcrypt.hash('Student123!', salt);
  const student2Hash = await bcrypt.hash('Student123!', salt);

  const owner = await User.create({
    name: config.ownerInit.name,
    email: config.ownerInit.email.toLowerCase(),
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

  logger.info('Created Owner and Customer accounts');

  // 2. Categories
  const catBreakfast = await Category.create({
    name: 'Breakfast & Morning Bites',
    slug: 'breakfast',
    icon: 'Coffee',
    sortOrder: 1,
    mealPeriod: 'BREAKFAST',
  });

  const catLunch = await Category.create({
    name: 'Value Meals & Combos',
    slug: 'meals-combos',
    icon: 'Utensils',
    sortOrder: 2,
    mealPeriod: 'LUNCH',
  });

  const catSnacks = await Category.create({
    name: 'Quick Snacks & Burgers',
    slug: 'snacks',
    icon: 'Pizza',
    sortOrder: 3,
    mealPeriod: 'SNACKS',
  });

  const catBeverages = await Category.create({
    name: 'Beverages & Coolers',
    slug: 'beverages',
    icon: 'CupSoda',
    sortOrder: 4,
    mealPeriod: 'ALL_DAY',
  });

  logger.info('Created Categories');

  // 3. Raw Inventory Ingredients
  const invBun = await Inventory.create({
    name: 'Burger Bun (Pair)',
    category: 'BAKERY',
    availableQty: 180,
    unit: 'PIECES',
    costPerUnit: 6,
    reorderThreshold: 30,
  });

  const invPatty = await Inventory.create({
    name: 'Crispy Veg Patty',
    category: 'FROZEN',
    availableQty: 140,
    unit: 'PIECES',
    costPerUnit: 14,
    reorderThreshold: 25,
  });

  const invCheese = await Inventory.create({
    name: 'Amul Cheese Slice',
    category: 'DAIRY',
    availableQty: 85,
    unit: 'PIECES',
    costPerUnit: 11,
    reorderThreshold: 20,
  });

  const invRice = await Inventory.create({
    name: 'Basmati Rice',
    category: 'GRAINS',
    availableQty: 45,
    unit: 'KG',
    costPerUnit: 65,
    reorderThreshold: 10,
  });

  const invPaneer = await Inventory.create({
    name: 'Fresh Dairy Paneer',
    category: 'DAIRY',
    availableQty: 18,
    unit: 'KG',
    costPerUnit: 340,
    reorderThreshold: 5,
  });

  const invTeaLeaves = await Inventory.create({
    name: 'Assam Gold Tea Leaves',
    category: 'BEVERAGE_BASE',
    availableQty: 8,
    unit: 'KG',
    costPerUnit: 280,
    reorderThreshold: 2,
  });

  const invMilk = await Inventory.create({
    name: 'Standardized Fresh Milk',
    category: 'DAIRY',
    availableQty: 35,
    unit: 'LITERS',
    costPerUnit: 58,
    reorderThreshold: 10,
  });

  logger.info('Created Inventory items');

  // 4. Menu Items
  const itemBurger = await MenuItem.create({
    name: 'Classic Crispy Veg Burger',
    description: 'Golden spiced vegetable patty with crisp lettuce, sliced tomato, and creamy herb mayonnaise.',
    category: catSnacks._id,
    price: 65,
    variableCost: 28,
    image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80',
    isAvailable: true,
    isSoldOut: false,
    prepTimeMinutes: 8,
    dietary: 'VEG',
    allergens: ['Gluten', 'Dairy'],
    isSpecialToday: true,
    discountPercent: 10,
  });

  const itemPaneerWrap = await MenuItem.create({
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
  });

  const itemThali = await MenuItem.create({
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
  });

  const itemPoha = await MenuItem.create({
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
  });

  const itemChai = await MenuItem.create({
    name: 'Kullad Special Masala Chai',
    description: 'Slow-brewed strong Assam tea infused with fresh crushed cardamom, ginger and holy basil.',
    category: catBeverages._id,
    price: 20,
    variableCost: 6,
    image: 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=600&q=80',
    isAvailable: true,
    isSoldOut: false,
    prepTimeMinutes: 4,
    dietary: 'VEG',
    allergens: ['Dairy'],
    isSpecialToday: false,
  });

  const itemColdCoffee = await MenuItem.create({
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
  });

  logger.info('Created Menu Items');

  // 5. Recipes
  await Recipe.create({
    menuItemId: itemBurger._id,
    ingredients: [
      { ingredientId: invBun._id, name: invBun.name, requiredQty: 1, unit: 'PIECES' },
      { ingredientId: invPatty._id, name: invPatty.name, requiredQty: 1, unit: 'PIECES' },
      { ingredientId: invCheese._id, name: invCheese.name, requiredQty: 1, unit: 'PIECES' },
    ],
  });

  await Recipe.create({
    menuItemId: itemChai._id,
    ingredients: [
      { ingredientId: invTeaLeaves._id, name: invTeaLeaves.name, requiredQty: 0.015, unit: 'KG' },
      { ingredientId: invMilk._id, name: invMilk.name, requiredQty: 0.12, unit: 'LITERS' },
    ],
  });

  logger.info('Created Recipes');

  // 6. Ensure Pickup Slots for Today
  const todayStr = new Date().toISOString().split('T')[0];
  await ensureSlotsForDate(todayStr);

  // 7. Seed Sample Orders with authentic stages
  await Order.create({
    orderNumber: `QB-${todayStr.replace(/-/g, '')}-0001`,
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
        quantity: 2,
        itemSubtotal: 117,
        customization: 'Extra spicy, no onions',
      },
      {
        menuItemId: itemChai._id,
        name: itemChai.name,
        unitPrice: 20,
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
    pickupPreference: 'ASAP',
    kitchenPriorityScore: 78,
    estimatedReadyTime: new Date(Date.now() + 8 * 60000),
    actualStartTime: new Date(),
    qrCodeToken: `QB-VERIFY:QB-${todayStr.replace(/-/g, '')}-0001:T-01:${Date.now()}`,
  });

  await Order.create({
    orderNumber: `QB-${todayStr.replace(/-/g, '')}-0002`,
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
    pickupPreference: 'SCHEDULED',
    pickupSlot: {
      startTime: '12:30',
      endTime: '12:45',
      slotWindow: '12:30 – 12:45',
    },
    kitchenPriorityScore: 92,
    estimatedReadyTime: new Date(),
    actualStartTime: new Date(Date.now() - 15 * 60000),
    actualReadyTime: new Date(),
    qrCodeToken: `QB-VERIFY:QB-${todayStr.replace(/-/g, '')}-0002:T-02:${Date.now()}`,
  });

  // 8. Seed sample waste record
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

  logger.info('Database seeding completed successfully with all commercial-grade initial records!');
};

// If executed directly from command line
if (process.argv[1]?.includes('seed')) {
  seedDatabase()
    .then(() => {
      logger.info('Seeding finished. Exiting.');
      process.exit(0);
    })
    .catch((err) => {
      logger.error({ err }, 'Seeding failed');
      process.exit(1);
    });
}
