import { Request, Response } from 'express';
import { Inventory } from '../../models/Inventory.js';
import { Recipe } from '../../models/Recipe.js';
import { WasteRecord } from '../../models/WasteRecord.js';
import { socketEvents } from '../../sockets/index.js';

export const getInventoryList = async (_req: Request, res: Response) => {
  const items = await Inventory.find().sort({ availableQty: 1, name: 1 });
  const lowStockCount = items.filter((it) => it.availableQty <= it.reorderThreshold).length;

  res.json({
    success: true,
    total: items.length,
    lowStockCount,
    inventory: items,
  });
};

export const createInventoryItem = async (req: Request, res: Response) => {
  const { name, category, availableQty, unit, costPerUnit, reorderThreshold, supplierInfo } = req.body;

  const item = await Inventory.create({
    name,
    category: category || 'GENERAL',
    availableQty: Number(availableQty) || 0,
    unit: unit || 'PIECES',
    costPerUnit: Number(costPerUnit) || 0,
    reorderThreshold: Number(reorderThreshold) || 10,
    supplierInfo,
    lastRestockedAt: new Date(),
  });

  res.status(201).json({ success: true, item });
};

export const updateInventoryItem = async (req: Request, res: Response) => {
  const { availableQty, costPerUnit, reorderThreshold, supplierInfo } = req.body;

  const item = await Inventory.findByIdAndUpdate(
    req.params.id,
    {
      ...(availableQty !== undefined && { availableQty: Number(availableQty) }),
      ...(costPerUnit !== undefined && { costPerUnit: Number(costPerUnit) }),
      ...(reorderThreshold !== undefined && { reorderThreshold: Number(reorderThreshold) }),
      ...(supplierInfo !== undefined && { supplierInfo }),
      lastRestockedAt: new Date(),
    },
    { new: true }
  );

  if (!item) {
    return res.status(404).json({ success: false, error: 'Ingredient not found' });
  }

  // Trigger low-stock alert if below threshold
  if (item.availableQty <= item.reorderThreshold) {
    socketEvents.inventoryLowStock(item);
  }

  res.json({ success: true, item });
};

export const getRecipes = async (_req: Request, res: Response) => {
  const recipes = await Recipe.find()
    .populate('menuItemId', 'name price image category')
    .populate('ingredients.ingredientId', 'name unit availableQty');

  res.json({ success: true, count: recipes.length, recipes });
};

export const saveRecipe = async (req: Request, res: Response) => {
  const { menuItemId, ingredients } = req.body;

  let recipe = await Recipe.findOne({ menuItemId });
  if (recipe) {
    recipe.ingredients = ingredients;
    await recipe.save();
  } else {
    recipe = await Recipe.create({
      menuItemId,
      ingredients,
    });
  }

  const populated = await Recipe.findById(recipe._id)
    .populate('menuItemId', 'name price image')
    .populate('ingredients.ingredientId', 'name unit availableQty');

  res.json({ success: true, recipe: populated });
};

export const getWasteRecords = async (_req: Request, res: Response) => {
  const records = await WasteRecord.find().sort({ createdAt: -1 }).limit(50);
  const totalCost = records.reduce((sum, r) => sum + r.estimatedCost, 0);

  res.json({
    success: true,
    totalLossCost: totalCost,
    records,
  });
};

export const logWasteRecord = async (req: Request, res: Response) => {
  const { date, mealPeriod, menuItemId, itemName, preparedQty, soldQty, wastedQty, reason, estimatedCost } = req.body;

  const record = await WasteRecord.create({
    date: date || new Date().toISOString().split('T')[0],
    mealPeriod: mealPeriod || 'LUNCH',
    menuItemId,
    itemName,
    preparedQty: Number(preparedQty) || 0,
    soldQty: Number(soldQty) || 0,
    wastedQty: Number(wastedQty) || 0,
    reason: reason || 'UNSOLD_END_OF_DAY',
    estimatedCost: Number(estimatedCost) || 0,
  });

  res.status(201).json({ success: true, record });
};
