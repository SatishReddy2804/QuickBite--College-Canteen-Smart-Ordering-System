import { Request, Response } from 'express';
import { z } from 'zod';
import { MenuItem } from '../../models/MenuItem.js';
import { Category } from '../../models/Category.js';
import { socketEvents } from '../../sockets/index.js';
import { recordAudit } from '../../services/audit.js';

const menuItemSchema = z.object({
  name: z.string().min(2, 'Item name must be at least 2 characters'),
  description: z.string().optional(),
  category: z.string().min(1, 'Category is required'),
  price: z.number().positive('Price must be greater than 0'),
  variableCost: z.number().nonnegative().default(0),
  image: z.string().optional(),
  prepTimeMinutes: z.number().int().positive().default(10),
  dietary: z.enum(['VEG', 'NON_VEG', 'VEGAN']).default('VEG'),
  allergens: z.array(z.string()).optional(),
  isSpecialToday: z.boolean().optional(),
  discountPercent: z.number().min(0).max(100).optional(),
});

export const getMenuItems = async (req: Request, res: Response) => {
  const { category, dietary, search, isSpecial, includeSoldOut } = req.query;

  const filter: any = { isArchived: false };

  if (category) filter.category = category;
  if (dietary && dietary !== 'ALL') filter.dietary = dietary;
  if (isSpecial === 'true') filter.isSpecialToday = true;
  if (includeSoldOut !== 'true') filter.isAvailable = true;
  if (search && typeof search === 'string') {
    filter.name = { $regex: search, $options: 'i' };
  }

  const items = await MenuItem.find(filter)
    .populate('category', 'name slug icon mealPeriod')
    .sort({ isSpecialToday: -1, createdAt: -1 });

  res.json({ success: true, count: items.length, items });
};

export const getCategories = async (_req: Request, res: Response) => {
  const categories = await Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 });
  res.json({ success: true, categories });
};

export const getMenuItemById = async (req: Request, res: Response) => {
  const item = await MenuItem.findById(req.params.id).populate('category');
  if (!item || item.isArchived) {
    return res.status(404).json({ success: false, error: 'Menu item not found' });
  }
  res.json({ success: true, item });
};

export const createMenuItem = async (req: Request, res: Response) => {
  const data = menuItemSchema.parse(req.body);

  const item = await MenuItem.create({
    ...data,
    isAvailable: true,
    isSoldOut: false,
    version: 1,
    isArchived: false,
  });

  const populated = await MenuItem.findById(item._id).populate('category', 'name slug icon mealPeriod');
  socketEvents.menuItemCreated(populated);

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: 'MENU_ITEM_CREATED',
    entity: 'MenuItem',
    entityId: item._id.toString(),
    details: { name: item.name, price: item.price, variableCost: item.variableCost },
    req,
  });

  res.status(201).json({ success: true, message: 'Item created and broadcasted', item: populated });
};

export const updateMenuItem = async (req: Request, res: Response) => {
  const data = menuItemSchema.partial().parse(req.body);
  const previous = await MenuItem.findById(req.params.id).select('name price variableCost').lean();

  const item = await MenuItem.findByIdAndUpdate(
    req.params.id,
    { ...data, $inc: { version: 1 } },
    { new: true }
  ).populate('category', 'name slug icon mealPeriod');

  if (!item) {
    return res.status(404).json({ success: false, error: 'Item not found' });
  }

  socketEvents.menuItemUpdated(item);

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: previous && data.price !== undefined && previous.price !== data.price
      ? 'MENU_PRICE_UPDATED'
      : 'MENU_ITEM_UPDATED',
    entity: 'MenuItem',
    entityId: item._id.toString(),
    details: { name: item.name, previousPrice: previous?.price, newPrice: item.price, changes: Object.keys(data) },
    req,
  });

  res.json({ success: true, message: 'Item updated and broadcasted', item });
};

export const updateAvailability = async (req: Request, res: Response) => {
  const { isAvailable, isSoldOut } = req.body;

  const item = await MenuItem.findByIdAndUpdate(
    req.params.id,
    {
      ...(isAvailable !== undefined && { isAvailable: Boolean(isAvailable) }),
      ...(isSoldOut !== undefined && { isSoldOut: Boolean(isSoldOut) }),
      $inc: { version: 1 },
    },
    { new: true }
  );

  if (!item) {
    return res.status(404).json({ success: false, error: 'Item not found' });
  }

  socketEvents.menuItemAvailabilityChanged({
    id: item._id.toString(),
    isAvailable: item.isAvailable,
    isSoldOut: item.isSoldOut,
  });

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: 'MENU_AVAILABILITY_CHANGED',
    entity: 'MenuItem',
    entityId: item._id.toString(),
    details: { name: item.name, isAvailable: item.isAvailable, isSoldOut: item.isSoldOut },
    req,
  });

  res.json({ success: true, item });
};

export const deleteMenuItem = async (req: Request, res: Response) => {
  const item = await MenuItem.findByIdAndUpdate(
    req.params.id,
    { isArchived: true, isAvailable: false },
    { new: true }
  );

  if (!item) {
    return res.status(404).json({ success: false, error: 'Item not found' });
  }

  socketEvents.menuItemDeleted(item._id.toString());

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: 'MENU_ITEM_ARCHIVED',
    entity: 'MenuItem',
    entityId: item._id.toString(),
    details: { name: item.name },
    req,
  });

  res.json({ success: true, message: 'Item archived and removed from active menu' });
};

export const createCategory = async (req: Request, res: Response) => {
  const { name, slug, icon, sortOrder, mealPeriod } = req.body;
  const category = await Category.create({
    name,
    slug: slug || name.toLowerCase().replace(/\s+/g, '-'),
    icon: icon || 'Utensils',
    sortOrder: sortOrder || 0,
    mealPeriod: mealPeriod || 'ALL_DAY',
    isActive: true,
  });
  res.status(201).json({ success: true, category });
};
