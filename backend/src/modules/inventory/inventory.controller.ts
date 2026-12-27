import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Inventory } from '../../models/Inventory.js';
import { Recipe } from '../../models/Recipe.js';
import { WasteRecord } from '../../models/WasteRecord.js';
import { InventoryMovement } from '../../models/InventoryMovement.js';
import { MenuItem } from '../../models/MenuItem.js';
import { Order } from '../../models/Order.js';
import { socketEvents } from '../../sockets/index.js';
import { recordAudit } from '../../services/audit.js';
import { getCampusNow, getCampusTomorrow } from '../../services/time.service.js';
import {
  broadcastAffectedMenuAvailability,
  computeMenuItemStockCapability,
} from '../../services/inventory.service.js';

const createInventorySchema = z.object({
  name: z.string().trim().min(2, 'Ingredient name must be at least 2 characters').max(100),
  category: z.string().trim().min(1).default('GENERAL'),
  availableQty: z.number().nonnegative('Quantity cannot be negative'),
  unit: z.enum(['KG', 'GRAMS', 'LITERS', 'ML', 'PIECES', 'PACKS']),
  costPerUnit: z.number().nonnegative('Cost per unit cannot be negative'),
  reorderThreshold: z.number().nonnegative('Reorder threshold cannot be negative').default(10),
  targetStockLevel: z.number().nonnegative().optional(),
  supplierInfo: z.string().trim().optional(),
  expiryDate: z.string().optional(),
});

const updateInventorySchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  category: z.string().trim().min(1).optional(),
  availableQty: z.number().nonnegative().optional(),
  addQty: z.number().optional(),
  costPerUnit: z.number().nonnegative().optional(),
  reorderThreshold: z.number().nonnegative().optional(),
  targetStockLevel: z.number().nonnegative().optional(),
  supplierInfo: z.string().trim().optional(),
  expiryDate: z.string().optional(),
  reason: z.string().trim().optional(),
});

const computeStockStatus = (availableQty: number, reorderThreshold: number) => {
  if (availableQty <= 0) return 'OUT_OF_STOCK';
  if (availableQty <= reorderThreshold * 0.5) return 'CRITICAL_STOCK';
  if (availableQty <= reorderThreshold) return 'LOW_STOCK';
  return 'IN_STOCK';
};

const saveRecipeSchema = z.object({
  menuItemId: z.string().min(1),
  ingredients: z
    .array(
      z.object({
        ingredientId: z.string().min(1),
        name: z.string().optional(),
        requiredQty: z.number().positive(),
        unit: z.string().optional(),
      })
    )
    .min(1),
});

export const getInventoryList = async (_req: Request, res: Response) => {
  const items = await Inventory.find().sort({ availableQty: 1, name: 1 });
  const enriched = items.map((it) => {
    const obj: any = it.toObject();
    obj.stockStatus = computeStockStatus(obj.availableQty, obj.reorderThreshold);
    obj.totalStockValue = Math.round(obj.availableQty * obj.costPerUnit * 100) / 100;
    return obj;
  });
  const lowStockCount = enriched.filter((it) => it.availableQty <= it.reorderThreshold && it.availableQty > 0).length;
  const outOfStockCount = enriched.filter((it) => it.availableQty <= 0).length;

  res.json({
    success: true,
    total: enriched.length,
    lowStockCount,
    outOfStockCount,
    inventory: enriched,
  });
};

export const createInventoryItem = async (req: Request, res: Response) => {
  const data = createInventorySchema.parse({
    ...req.body,
    availableQty: Number(req.body.availableQty ?? 0),
    costPerUnit: Number(req.body.costPerUnit ?? 0),
    reorderThreshold: Number(req.body.reorderThreshold ?? 10),
  });

  const duplicate = await Inventory.findOne({
    name: { $regex: `^${data.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
  });
  if (duplicate) {
    return res.status(409).json({
      success: false,
      error: `Ingredient "${duplicate.name}" already exists`,
    });
  }

  const item = await Inventory.create({
    ...data,
    lastRestockedAt: new Date(),
  });

  await InventoryMovement.create({
    ingredientId: item._id,
    ingredientName: item.name,
    type: 'RESTOCK',
    qtyDelta: item.availableQty,
    previousAvailableQty: 0,
    newAvailableQty: item.availableQty,
    unit: item.unit,
    actorId: req.user?.userId,
    reason: 'Initial inventory creation',
  });

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: 'INVENTORY_CREATED',
    entity: 'Inventory',
    entityId: item._id.toString(),
    details: { name: item.name, availableQty: item.availableQty, unit: item.unit },
    req,
  });

  res.status(201).json({ success: true, item });
};

export const updateInventoryItem = async (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ success: false, error: 'Invalid inventory ID' });
  }

  const data = updateInventorySchema.parse({
    ...req.body,
    ...(req.body.availableQty !== undefined && { availableQty: Number(req.body.availableQty) }),
    ...(req.body.addQty !== undefined && { addQty: Number(req.body.addQty) }),
    ...(req.body.costPerUnit !== undefined && { costPerUnit: Number(req.body.costPerUnit) }),
    ...(req.body.reorderThreshold !== undefined && { reorderThreshold: Number(req.body.reorderThreshold) }),
  });

  const existing = await Inventory.findById(id);
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Ingredient not found' });
  }

  if (data.name && data.name.toLowerCase() !== existing.name.toLowerCase()) {
    const dup = await Inventory.findOne({
      _id: { $ne: existing._id },
      name: { $regex: `^${data.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
    });
    if (dup) {
      return res.status(409).json({
        success: false,
        error: `Another ingredient named "${dup.name}" already exists`,
      });
    }
  }

  const metadataUpdates: Record<string, any> = {};
  if (data.name !== undefined) metadataUpdates.name = data.name;
  if (data.category !== undefined) metadataUpdates.category = data.category;
  if (data.costPerUnit !== undefined) metadataUpdates.costPerUnit = data.costPerUnit;
  if (data.reorderThreshold !== undefined) metadataUpdates.reorderThreshold = data.reorderThreshold;
  if (data.targetStockLevel !== undefined) metadataUpdates.targetStockLevel = data.targetStockLevel;
  if (data.supplierInfo !== undefined) metadataUpdates.supplierInfo = data.supplierInfo;
  if (data.expiryDate !== undefined) {
    metadataUpdates.expiryDate = data.expiryDate ? new Date(data.expiryDate) : undefined;
  }

  let updatedDoc: any = null;
  let prevQty = existing.availableQty;

  if (data.addQty !== undefined) {
    const delta = Number(data.addQty.toFixed(4));
    const query: any = { _id: existing._id };
    if (delta < 0) {
      query.availableQty = { $gte: Math.abs(delta) };
    }
    if (delta > 0) {
      metadataUpdates.lastRestockedAt = new Date();
    }

    updatedDoc = await Inventory.findOneAndUpdate(
      query,
      {
        $inc: { availableQty: delta },
        ...(Object.keys(metadataUpdates).length > 0 ? { $set: metadataUpdates } : {}),
      },
      { new: true }
    );

    if (!updatedDoc) {
      return res.status(400).json({
        success: false,
        error: `Cannot reduce stock below zero (available: ${existing.availableQty} ${existing.unit})`,
      });
    }
    prevQty = Number((updatedDoc.availableQty - delta).toFixed(4));
  } else {
    const nextQty =
      data.availableQty !== undefined ? Math.max(0, Number(data.availableQty.toFixed(4))) : prevQty;
    if (nextQty > prevQty) {
      metadataUpdates.lastRestockedAt = new Date();
    }
    updatedDoc = await Inventory.findByIdAndUpdate(
      existing._id,
      { $set: { ...metadataUpdates, availableQty: nextQty } },
      { new: true }
    );
  }

  const nextQty = updatedDoc.availableQty;
  const qtyDelta = Number((nextQty - prevQty).toFixed(4));
  if (qtyDelta !== 0) {
    await InventoryMovement.create({
      ingredientId: updatedDoc._id,
      ingredientName: updatedDoc.name,
      type: qtyDelta > 0 ? 'RESTOCK' : 'ADJUSTMENT',
      qtyDelta,
      previousAvailableQty: prevQty,
      newAvailableQty: nextQty,
      unit: updatedDoc.unit,
      actorId: req.user?.userId,
      reason: data.reason || (qtyDelta > 0 ? 'Owner stock replenishment' : 'Owner stock adjustment'),
    });
  }

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: 'INVENTORY_UPDATED',
    entity: 'Inventory',
    entityId: updatedDoc._id.toString(),
    details: { name: updatedDoc.name, prevQty, newQty: nextQty, unit: updatedDoc.unit },
    req,
  });

  if (updatedDoc.availableQty <= updatedDoc.reorderThreshold) {
    socketEvents.inventoryLowStock(updatedDoc);
  }

  // Recompute & broadcast availability for any RECIPE_BASED menu items using this ingredient
  await broadcastAffectedMenuAvailability([updatedDoc._id as mongoose.Types.ObjectId]);

  res.json({ success: true, item: updatedDoc });
};

export const getInventoryMovements = async (req: Request, res: Response) => {
  const { ingredientId, type } = req.query as Record<string, string | undefined>;
  const filter: any = {};
  if (ingredientId) filter.ingredientId = ingredientId;
  if (type && type !== 'ALL') filter.type = type;

  const movements = await InventoryMovement.find(filter)
    .sort({ createdAt: -1 })
    .limit(100);

  res.json({ success: true, count: movements.length, movements });
};

export const getReorderSuggestions = async (_req: Request, res: Response) => {
  const items = await Inventory.find().lean();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const movements = await InventoryMovement.aggregate([
    { $match: { createdAt: { $gte: sevenDaysAgo }, type: { $in: ['RESERVE', 'WASTE'] } } },
    {
      $group: {
        _id: '$ingredientId',
        totalUsed: { $sum: { $abs: '$qtyDelta' } },
      },
    },
  ]);

  const usageMap = new Map<string, number>();
  movements.forEach((m) => usageMap.set(m._id.toString(), m.totalUsed));

  const suggestions = items
    .map((item) => {
      const weeklyUsage = usageMap.get(item._id.toString()) || 0;
      const dailyUsage = weeklyUsage / 7;
      const threeDayNeed = dailyUsage * 3;
      const targetLevel = Math.max(item.reorderThreshold * 2, threeDayNeed);
      const suggestedOrderQty = Math.max(0, Math.ceil(targetLevel - item.availableQty));
      const needsReorder = item.availableQty <= item.reorderThreshold;

      return {
        ingredientId: item._id,
        name: item.name,
        unit: item.unit,
        availableQty: item.availableQty,
        reservedQty: item.reservedQty,
        reorderThreshold: item.reorderThreshold,
        weeklyConsumption: Math.round(weeklyUsage * 100) / 100,
        needsReorder,
        suggestedOrderQty: needsReorder || suggestedOrderQty > 0 ? Math.max(suggestedOrderQty, 0) : 0,
        estimatedRestockCost: Math.round(suggestedOrderQty * item.costPerUnit * 100) / 100,
        supplierInfo: item.supplierInfo || 'Not configured',
      };
    })
    .filter((s) => s.needsReorder || s.suggestedOrderQty > 0)
    .sort((a, b) => Number(b.needsReorder) - Number(a.needsReorder));

  res.json({ success: true, count: suggestions.length, suggestions });
};

export const getRecipes = async (_req: Request, res: Response) => {
  const recipes = await Recipe.find()
    .populate('menuItemId', 'name price variableCost image category')
    .populate('ingredients.ingredientId', 'name unit availableQty costPerUnit');

  res.json({ success: true, count: recipes.length, recipes });
};

export const saveRecipe = async (req: Request, res: Response) => {
  const parsed = saveRecipeSchema.parse(req.body);

  if (!mongoose.Types.ObjectId.isValid(parsed.menuItemId)) {
    return res.status(400).json({ success: false, error: 'Invalid menuItemId' });
  }

  const seenIds = new Set<string>();
  for (const ing of parsed.ingredients) {
    if (!mongoose.Types.ObjectId.isValid(ing.ingredientId)) {
      return res.status(400).json({ success: false, error: `Invalid ingredientId: ${ing.ingredientId}` });
    }
    if (seenIds.has(ing.ingredientId)) {
      return res.status(400).json({
        success: false,
        error: 'Duplicate ingredients are not allowed in a single recipe',
      });
    }
    seenIds.add(ing.ingredientId);
  }

  const menuItem = await MenuItem.findById(parsed.menuItemId);
  if (!menuItem) {
    return res.status(404).json({ success: false, error: 'Menu item not found' });
  }

  // Enrich & validate ingredients against authoritative Inventory records
  const invDocs = await Inventory.find({
    _id: { $in: parsed.ingredients.map((i) => i.ingredientId) },
  });
  const invMap = new Map(invDocs.map((d) => [d._id.toString(), d]));

  for (const i of parsed.ingredients) {
    if (!invMap.has(i.ingredientId)) {
      return res.status(404).json({ success: false, error: `Ingredient not found: ${i.ingredientId}` });
    }
  }

  const normalizedIngredients = parsed.ingredients.map((i) => {
    const inv = invMap.get(i.ingredientId)!;
    return {
      ingredientId: inv._id,
      name: inv.name,
      requiredQty: i.requiredQty,
      unit: inv.unit,
    };
  });

  const recipe = await Recipe.findOneAndUpdate(
    { menuItemId: parsed.menuItemId },
    { menuItemId: parsed.menuItemId, ingredients: normalizedIngredients },
    { new: true, upsert: true }
  );

  // Also recompute recipe ingredient cost transparently if item had 0 cost
  const computedCost = normalizedIngredients.reduce((sum, ing) => {
    const inv = invMap.get(ing.ingredientId.toString());
    return sum + (inv ? inv.costPerUnit * ing.requiredQty : 0);
  }, 0);

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: 'RECIPE_SAVED',
    entity: 'Recipe',
    entityId: recipe._id.toString(),
    details: {
      menuItemName: menuItem.name,
      ingredientCount: normalizedIngredients.length,
      computedIngredientCost: Math.round(computedCost * 100) / 100,
    },
    req,
  });

  const populated = await Recipe.findById(recipe._id)
    .populate('menuItemId', 'name price variableCost image category')
    .populate('ingredients.ingredientId', 'name unit availableQty costPerUnit');

  res.json({
    success: true,
    computedIngredientCost: Math.round(computedCost * 100) / 100,
    recipe: populated,
  });
};

export const deleteRecipe = async (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ success: false, error: 'Invalid recipe ID' });
  }

  const recipe = await Recipe.findById(id).populate('menuItemId', 'name');
  if (!recipe) {
    return res.status(404).json({ success: false, error: 'Recipe not found' });
  }

  const menuItemId =
    typeof recipe.menuItemId === 'object' && (recipe.menuItemId as any)?._id
      ? (recipe.menuItemId as any)._id
      : recipe.menuItemId;

  // Prevent deleting a recipe while active orders hold unconsumed/unreleased reservations for it
  const activeReservedOrder = await Order.findOne({
    status: { $in: ['PLACED', 'CONFIRMED', 'PREPARING', 'READY'] },
    inventoryReserved: true,
    inventoryConsumed: false,
    inventoryReleased: false,
    'items.menuItemId': menuItemId,
  }).select('orderNumber');

  if (activeReservedOrder) {
    return res.status(409).json({
      success: false,
      error: `Cannot delete recipe while active order ${activeReservedOrder.orderNumber} has pending ingredient reservations`,
    });
  }

  await Recipe.deleteOne({ _id: recipe._id });

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: 'RECIPE_DELETED',
    entity: 'Recipe',
    entityId: recipe._id.toString(),
    details: {
      menuItemName: (recipe.menuItemId as any)?.name || menuItemId?.toString(),
    },
    req,
  });

  res.json({ success: true, message: 'Recipe mapping deleted' });
};

export const getWasteRecords = async (_req: Request, res: Response) => {
  const records = await WasteRecord.find().sort({ createdAt: -1 }).limit(100);
  const totalCost = Math.round(records.reduce((sum, r) => sum + r.estimatedCost, 0) * 100) / 100;
  const totalUnitsWasted = records.reduce((sum, r) => sum + r.wastedQty, 0);

  res.json({
    success: true,
    totalLossCost: totalCost,
    totalUnitsWasted,
    records,
  });
};

export const logWasteRecord = async (req: Request, res: Response) => {
  const {
    date,
    mealPeriod,
    menuItemId,
    ingredientId,
    itemName,
    preparedQty,
    soldQty,
    wastedQty,
    reason,
    estimatedCost,
    deductIngredientStock,
  } = req.body;

  const qtyWasted = Number(wastedQty) || 0;
  if (qtyWasted <= 0 || !itemName) {
    return res.status(400).json({ success: false, error: 'itemName and positive wastedQty are required' });
  }

  let computedCost = Number(estimatedCost) || 0;

  // Derive actual waste cost from configured recipe ingredient costs or MenuItem variableCost
  if (computedCost <= 0 && menuItemId) {
    const [recipe, menuItem] = await Promise.all([
      Recipe.findOne({ menuItemId }).populate('ingredients.ingredientId', 'costPerUnit availableQty unit name'),
      MenuItem.findById(menuItemId),
    ]);

    if (recipe && recipe.ingredients.length > 0) {
      const unitRecipeCost = recipe.ingredients.reduce((sum, ing: any) => {
        const inv = ing.ingredientId;
        return sum + (inv?.costPerUnit || 0) * ing.requiredQty;
      }, 0);
      computedCost = Math.round(unitRecipeCost * qtyWasted * 100) / 100;
    } else if (menuItem) {
      computedCost = Math.round((menuItem.variableCost || 0) * qtyWasted * 100) / 100;
    }
  } else if (computedCost <= 0 && ingredientId) {
    const inv = await Inventory.findById(ingredientId);
    if (inv) {
      computedCost = Math.round(inv.costPerUnit * qtyWasted * 100) / 100;
      if (deductIngredientStock) {
        const updated = await Inventory.findOneAndUpdate(
          { _id: inv._id, availableQty: { $gte: qtyWasted } },
          { $inc: { availableQty: -qtyWasted } },
          { new: true }
        );
        if (updated) {
          await InventoryMovement.create({
            ingredientId: updated._id,
            ingredientName: updated.name,
            type: 'WASTE',
            qtyDelta: -qtyWasted,
            previousAvailableQty: updated.availableQty + qtyWasted,
            newAvailableQty: updated.availableQty,
            unit: updated.unit,
            actorId: req.user?.userId,
            reason: reason || 'Logged waste',
          });
        }
      }
    }
  }

  const record = await WasteRecord.create({
    date: date || getCampusNow().dateStr,
    mealPeriod: mealPeriod || 'LUNCH',
    menuItemId: menuItemId || undefined,
    itemName,
    preparedQty: Number(preparedQty) || 0,
    soldQty: Number(soldQty) || 0,
    wastedQty: qtyWasted,
    reason: reason || 'UNSOLD_END_OF_DAY',
    estimatedCost: computedCost,
  });

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: 'WASTE_RECORDED',
    entity: 'WasteRecord',
    entityId: record._id.toString(),
    details: { itemName, wastedQty: qtyWasted, estimatedCost: computedCost, reason: record.reason },
    req,
  });

  res.status(201).json({ success: true, record });
};

/**
 * YOUR TARGET — Tomorrow's Demand & Smart Restocking Intelligence.
 * Uses real historical non-cancelled, non-failed, non-simulated orders (past 28 days)
 * in the configured campus timezone, maps predicted menu demand through actual Recipe
 * documents into ingredient requirements, and compares against live Inventory stock.
 * Never creates fake inventory movements or fabricates missing history.
 */
export const getYourTargetForecast = async (_req: Request, res: Response) => {
  const tomorrow = getCampusTomorrow();
  const twentyEightDaysAgo = new Date(Date.now() - 28 * 24 * 60 * 60 * 1000);

  const [menuItems, recipes, inventoryItems, historicalOrders, upcomingTomorrowOrders] =
    await Promise.all([
      MenuItem.find({ isArchived: false }).select('name price variableCost inventoryTrackingMode directStockQuantity isAvailable isSoldOut').lean(),
      Recipe.find().lean(),
      Inventory.find().lean(),
      Order.find({
        createdAt: { $gte: twentyEightDaysAgo },
        status: { $ne: 'CANCELLED' },
        paymentStatus: { $nin: ['FAILED', 'REFUNDED'] },
        paymentMethod: { $ne: 'DEV_SIMULATOR' },
      })
        .select('createdAt items paymentStatus status')
        .lean(),
      Order.find({
        status: { $in: ['PLACED', 'CONFIRMED', 'PREPARING'] },
        'pickupSlot.date': tomorrow.dateStr,
      })
        .select('items')
        .lean(),
    ]);

  // Bucket historical sales by menuItemId -> campus dateStr -> total quantity
  const activeDatesSet = new Set<string>();
  const weekdayDatesSet = new Set<string>();
  const itemDailySales = new Map<string, Map<string, number>>();
  const dateWeekdayMap = new Map<string, number>();

  for (const ord of historicalOrders as any[]) {
    const campus = getCampusNow(new Date(ord.createdAt));
    activeDatesSet.add(campus.dateStr);
    const [y, m, d] = campus.dateStr.split('-').map((n) => parseInt(n, 10));
    const wd = new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
    dateWeekdayMap.set(campus.dateStr, wd);
    if (wd === tomorrow.dayOfWeek) weekdayDatesSet.add(campus.dateStr);

    for (const it of ord.items || []) {
      const mId = it.menuItemId?.toString();
      if (!mId) continue;
      if (!itemDailySales.has(mId)) itemDailySales.set(mId, new Map());
      const dMap = itemDailySales.get(mId)!;
      dMap.set(campus.dateStr, (dMap.get(campus.dateStr) || 0) + (Number(it.quantity) || 0));
    }
  }

  // Confirmed future demand already scheduled for tomorrow
  const confirmedTomorrowMap = new Map<string, number>();
  for (const ord of upcomingTomorrowOrders as any[]) {
    for (const it of ord.items || []) {
      const mId = it.menuItemId?.toString();
      if (!mId) continue;
      confirmedTomorrowMap.set(mId, (confirmedTomorrowMap.get(mId) || 0) + (Number(it.quantity) || 0));
    }
  }

  const totalActiveDays = activeDatesSet.size;
  const comparableWeekdaysCount = weekdayDatesSet.size;

  const forecastMethod =
    comparableWeekdaysCount >= 2
      ? 'COMPARABLE_WEEKDAY_AVERAGE'
      : totalActiveDays >= 3
      ? 'MOVING_AVERAGE_BASELINE'
      : 'INSUFFICIENT_DATA';

  const confidence: 'HIGH_CONFIDENCE' | 'MEDIUM_CONFIDENCE' | 'LOW_CONFIDENCE' | 'INSUFFICIENT_DATA' =
    comparableWeekdaysCount >= 4
      ? 'HIGH_CONFIDENCE'
      : comparableWeekdaysCount >= 2
      ? 'MEDIUM_CONFIDENCE'
      : totalActiveDays >= 3
      ? 'LOW_CONFIDENCE'
      : 'INSUFFICIENT_DATA';

  const capabilities = await computeMenuItemStockCapability(
    menuItems.map((m: any) => m._id as mongoose.Types.ObjectId)
  );

  // Build tomorrow's menu demand rows
  const menuDemand: any[] = [];
  const recipeByMenuId = new Map<string, any>();
  recipes.forEach((r: any) => recipeByMenuId.set(r.menuItemId.toString(), r));

  // Aggregate ingredient forecast requirements across all RECIPE_BASED items
  const ingredientDemandMap = new Map<string, number>();
  let totalPredictedOrders = 0;

  for (const item of menuItems as any[]) {
    const mId = item._id.toString();
    const dMap = itemDailySales.get(mId) || new Map<string, number>();
    let predictedDemand = 0;

    if (forecastMethod === 'COMPARABLE_WEEKDAY_AVERAGE') {
      let sum = 0;
      for (const wdDate of weekdayDatesSet) {
        sum += dMap.get(wdDate) || 0;
      }
      predictedDemand = Math.ceil(sum / Math.max(comparableWeekdaysCount, 1));
    } else if (forecastMethod === 'MOVING_AVERAGE_BASELINE') {
      let sum = 0;
      for (const qty of dMap.values()) sum += qty;
      predictedDemand = Math.ceil(sum / Math.max(totalActiveDays, 1));
    } else {
      // Insufficient history: report 0 forecast honestly (confirmed tomorrow orders still count)
      predictedDemand = 0;
    }

    const confirmedFuture = confirmedTomorrowMap.get(mId) || 0;
    const cap = capabilities.get(mId);
    const currentSellableStock = cap?.maxUnits ?? null;
    const targetServings = Math.max(predictedDemand, confirmedFuture);
    const expectedShortage =
      currentSellableStock !== null ? Math.max(0, targetServings - currentSellableStock) : 0;

    totalPredictedOrders += targetServings;

    menuDemand.push({
      menuItemId: mId,
      name: item.name,
      trackingMode: item.inventoryTrackingMode || 'RECIPE_BASED',
      hasRecipe: recipeByMenuId.has(mId),
      predictedDemand,
      confirmedFutureOrders: confirmedFuture,
      currentSellableStock,
      expectedShortage,
      recommendedPrepQty: targetServings,
      confidence,
    });

    // Translate RECIPE_BASED menu demand into raw ingredient requirements
    if ((item.inventoryTrackingMode || 'RECIPE_BASED') === 'RECIPE_BASED' && targetServings > 0) {
      const recipe = recipeByMenuId.get(mId);
      if (recipe && Array.isArray(recipe.ingredients)) {
        for (const ing of recipe.ingredients) {
          const ingId = ing.ingredientId?.toString();
          if (!ingId || !ing.requiredQty) continue;
          const needed = Number((ing.requiredQty * targetServings).toFixed(4));
          ingredientDemandMap.set(ingId, Number(((ingredientDemandMap.get(ingId) || 0) + needed).toFixed(4)));
        }
      }
    }
  }

  // Compare forecast ingredient requirements vs live Inventory
  const ingredientRequirements: any[] = [];
  let ingredientsAvailableCount = 0;
  let itemsAtRiskCount = 0;
  let restockActionsCount = 0;

  for (const inv of inventoryItems as any[]) {
    const ingId = inv._id.toString();
    const forecastReq = ingredientDemandMap.get(ingId) || 0;
    const safetyStock = Math.max(0, inv.reorderThreshold || 0);
    const requiredWithSafety = Number((forecastReq + safetyStock).toFixed(4));
    const netAvailable = Number(Math.max(0, (inv.availableQty || 0) - (inv.reservedQty || 0)).toFixed(4));
    const shortage = Number(Math.max(0, forecastReq - netAvailable).toFixed(4));
    const recommendedRestockQty = Number(Math.max(0, requiredWithSafety - netAvailable).toFixed(4));

    let priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'HEALTHY' = 'HEALTHY';
    if (inv.availableQty <= 0 || (forecastReq > 0 && netAvailable < forecastReq)) {
      priority = 'CRITICAL';
      itemsAtRiskCount += 1;
    } else if (recommendedRestockQty > 0 && netAvailable <= safetyStock) {
      priority = 'HIGH';
      itemsAtRiskCount += 1;
    } else if (recommendedRestockQty > 0) {
      priority = 'MEDIUM';
    } else {
      ingredientsAvailableCount += 1;
    }

    if (recommendedRestockQty > 0) {
      restockActionsCount += 1;
    }

    ingredientRequirements.push({
      ingredientId: ingId,
      name: inv.name,
      unit: inv.unit,
      costPerUnit: inv.costPerUnit,
      availableQty: inv.availableQty,
      reservedQty: inv.reservedQty,
      netAvailableQty: netAvailable,
      forecastDemandQty: forecastReq,
      safetyStockQty: safetyStock,
      requiredStockQty: requiredWithSafety,
      shortageQty: shortage,
      recommendedRestockQty: Math.ceil(recommendedRestockQty * 100) / 100,
      estimatedRestockCost: Math.round(Math.ceil(recommendedRestockQty * 100) / 100 * inv.costPerUnit * 100) / 100,
      supplierInfo: inv.supplierInfo || 'Not configured',
      priority,
    });
  }

  const priorityRank: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, HEALTHY: 3 };
  ingredientRequirements.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);

  res.json({
    success: true,
    forecastDate: tomorrow.dateStr,
    generatedAt: new Date().toISOString(),
    methodology: {
      method: forecastMethod,
      confidence,
      activeOrderDaysAnalyzed: totalActiveDays,
      comparableWeekdaysAnalyzed: comparableWeekdaysCount,
      historicalOrdersExcluded: 'CANCELLED, FAILED, REFUNDED, and DEV_SIMULATOR orders are excluded.',
      formula: 'Recommended Restock = max(0, (Forecast Demand + Reorder Safety Stock) - (Available - Reserved))',
    },
    summary: {
      tomorrowPredictedOrders: totalPredictedOrders,
      totalIngredientsRequired: ingredientRequirements.filter((i) => i.forecastDemandQty > 0).length,
      ingredientsAvailable: ingredientsAvailableCount,
      itemsAtRisk: itemsAtRiskCount,
      recommendedRestockActions: restockActionsCount,
    },
    menuDemand: menuDemand.sort((a, b) => b.recommendedPrepQty - a.recommendedPrepQty),
    ingredientRequirements,
  });
};
