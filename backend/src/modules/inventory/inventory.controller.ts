import { Request, Response } from 'express';
import { z } from 'zod';
import { Inventory } from '../../models/Inventory.js';
import { Recipe } from '../../models/Recipe.js';
import { WasteRecord } from '../../models/WasteRecord.js';
import { InventoryMovement } from '../../models/InventoryMovement.js';
import { MenuItem } from '../../models/MenuItem.js';
import { socketEvents } from '../../sockets/index.js';
import { recordAudit } from '../../services/audit.js';
import { getCampusNow } from '../../services/time.service.js';

const createInventorySchema = z.object({
  name: z.string().min(2).max(100),
  category: z.string().default('GENERAL'),
  availableQty: z.number().nonnegative(),
  unit: z.enum(['KG', 'GRAMS', 'LITERS', 'ML', 'PIECES', 'PACKS']),
  costPerUnit: z.number().nonnegative(),
  reorderThreshold: z.number().nonnegative().default(10),
  supplierInfo: z.string().optional(),
});

const updateInventorySchema = z.object({
  availableQty: z.number().nonnegative().optional(),
  addQty: z.number().optional(),
  costPerUnit: z.number().nonnegative().optional(),
  reorderThreshold: z.number().nonnegative().optional(),
  supplierInfo: z.string().optional(),
  reason: z.string().optional(),
});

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
  const lowStockItems = items.filter((it) => it.availableQty <= it.reorderThreshold);

  res.json({
    success: true,
    total: items.length,
    lowStockCount: lowStockItems.length,
    inventory: items,
  });
};

export const createInventoryItem = async (req: Request, res: Response) => {
  const data = createInventorySchema.parse({
    ...req.body,
    availableQty: Number(req.body.availableQty ?? 0),
    costPerUnit: Number(req.body.costPerUnit ?? 0),
    reorderThreshold: Number(req.body.reorderThreshold ?? 10),
  });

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
  const data = updateInventorySchema.parse({
    ...req.body,
    ...(req.body.availableQty !== undefined && { availableQty: Number(req.body.availableQty) }),
    ...(req.body.addQty !== undefined && { addQty: Number(req.body.addQty) }),
    ...(req.body.costPerUnit !== undefined && { costPerUnit: Number(req.body.costPerUnit) }),
    ...(req.body.reorderThreshold !== undefined && { reorderThreshold: Number(req.body.reorderThreshold) }),
  });

  const existing = await Inventory.findById(req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, error: 'Ingredient not found' });
  }

  const prevQty = existing.availableQty;
  let nextQty = prevQty;
  if (data.addQty !== undefined) {
    nextQty = Math.max(0, Number((prevQty + data.addQty).toFixed(4)));
  } else if (data.availableQty !== undefined) {
    nextQty = Math.max(0, Number(data.availableQty.toFixed(4)));
  }

  if (data.addQty !== undefined && prevQty + data.addQty < 0) {
    return res.status(400).json({
      success: false,
      error: `Cannot reduce stock below zero (available: ${prevQty} ${existing.unit})`,
    });
  }

  existing.availableQty = nextQty;
  if (data.costPerUnit !== undefined) existing.costPerUnit = data.costPerUnit;
  if (data.reorderThreshold !== undefined) existing.reorderThreshold = data.reorderThreshold;
  if (data.supplierInfo !== undefined) existing.supplierInfo = data.supplierInfo;
  if (nextQty > prevQty) existing.lastRestockedAt = new Date();
  await existing.save();

  const qtyDelta = Number((nextQty - prevQty).toFixed(4));
  if (qtyDelta !== 0) {
    await InventoryMovement.create({
      ingredientId: existing._id,
      ingredientName: existing.name,
      type: qtyDelta > 0 ? 'RESTOCK' : 'ADJUSTMENT',
      qtyDelta,
      previousAvailableQty: prevQty,
      newAvailableQty: nextQty,
      unit: existing.unit,
      actorId: req.user?.userId,
      reason: data.reason || (qtyDelta > 0 ? 'Owner stock replenishment' : 'Owner stock adjustment'),
    });
  }

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: 'INVENTORY_UPDATED',
    entity: 'Inventory',
    entityId: existing._id.toString(),
    details: { name: existing.name, prevQty, newQty: nextQty, unit: existing.unit },
    req,
  });

  if (existing.availableQty <= existing.reorderThreshold) {
    socketEvents.inventoryLowStock(existing);
  }

  res.json({ success: true, item: existing });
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

  const menuItem = await MenuItem.findById(parsed.menuItemId);
  if (!menuItem) {
    return res.status(404).json({ success: false, error: 'Menu item not found' });
  }

  // Enrich & validate ingredients against authoritative Inventory records
  const invDocs = await Inventory.find({
    _id: { $in: parsed.ingredients.map((i) => i.ingredientId) },
  });
  const invMap = new Map(invDocs.map((d) => [d._id.toString(), d]));

  const normalizedIngredients = parsed.ingredients.map((i) => {
    const inv = invMap.get(i.ingredientId);
    if (!inv) {
      throw new Error(`Ingredient not found: ${i.ingredientId}`);
    }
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
    .populate('menuItemId', 'name price variableCost image')
    .populate('ingredients.ingredientId', 'name unit availableQty costPerUnit');

  res.json({
    success: true,
    computedIngredientCost: Math.round(computedCost * 100) / 100,
    recipe: populated,
  });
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
