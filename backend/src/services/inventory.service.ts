import mongoose from 'mongoose';
import { Inventory } from '../models/Inventory.js';
import { Recipe } from '../models/Recipe.js';
import { InventoryMovement } from '../models/InventoryMovement.js';
import { socketEvents } from '../sockets/index.js';

export interface OrderItemQty {
  menuItemId: mongoose.Types.ObjectId | string;
  name: string;
  quantity: number;
}

export interface AppliedReservation {
  ingredientId: mongoose.Types.ObjectId;
  ingredientName: string;
  unit: string;
  qty: number;
}

/**
 * Computes aggregated raw ingredient requirements for a list of ordered items
 * based on mapped Recipe documents.
 */
export const aggregateRecipeRequirements = async (items: OrderItemQty[]) => {
  const menuIds = items.map((i) => i.menuItemId);
  const recipes = await Recipe.find({ menuItemId: { $in: menuIds } });

  const recipeMap = new Map<string, typeof recipes[number]>();
  recipes.forEach((r) => recipeMap.set(r.menuItemId.toString(), r));

  const requiredMap = new Map<
    string,
    { ingredientId: mongoose.Types.ObjectId; name: string; unit: string; requiredQty: number }
  >();

  for (const item of items) {
    const recipe = recipeMap.get(item.menuItemId.toString());
    if (!recipe || !recipe.ingredients.length) continue;

    for (const ing of recipe.ingredients) {
      const ingIdStr = ing.ingredientId.toString();
      const needed = Number((ing.requiredQty * item.quantity).toFixed(4));
      if (needed <= 0) continue;

      const existing = requiredMap.get(ingIdStr);
      if (existing) {
        existing.requiredQty = Number((existing.requiredQty + needed).toFixed(4));
      } else {
        requiredMap.set(ingIdStr, {
          ingredientId: ing.ingredientId,
          name: ing.name,
          unit: ing.unit,
          requiredQty: needed,
        });
      }
    }
  }

  return Array.from(requiredMap.values());
};

/**
 * Atomically reserves recipe ingredients from Inventory (`availableQty` -> `reservedQty`)
 * preventing negative stock. Automatically rolls back all applied deductions if any ingredient
 * runs short.
 */
export const reserveInventoryForOrder = async (
  items: OrderItemQty[],
  context: { orderId?: mongoose.Types.ObjectId; orderNumber?: string; actorId?: string }
): Promise<AppliedReservation[]> => {
  const requirements = await aggregateRecipeRequirements(items);
  if (requirements.length === 0) return [];

  const applied: AppliedReservation[] = [];

  try {
    for (const req of requirements) {
      const updated = await Inventory.findOneAndUpdate(
        {
          _id: req.ingredientId,
          availableQty: { $gte: req.requiredQty },
        },
        {
          $inc: {
            availableQty: -req.requiredQty,
            reservedQty: req.requiredQty,
          },
        },
        { new: true }
      );

      if (!updated) {
        const current = await Inventory.findById(req.ingredientId);
        const avail = current ? `${current.availableQty} ${current.unit}` : '0';
        throw new Error(
          `Insufficient ingredient stock for "${req.name}": needed ${req.requiredQty} ${req.unit}, available ${avail}`
        );
      }

      applied.push({
        ingredientId: updated._id as mongoose.Types.ObjectId,
        ingredientName: updated.name,
        unit: updated.unit,
        qty: req.requiredQty,
      });

      await InventoryMovement.create({
        ingredientId: updated._id,
        ingredientName: updated.name,
        type: 'RESERVE',
        qtyDelta: -req.requiredQty,
        previousAvailableQty: Number((updated.availableQty + req.requiredQty).toFixed(4)),
        newAvailableQty: updated.availableQty,
        unit: updated.unit,
        orderId: context.orderId,
        orderNumber: context.orderNumber,
        actorId: context.actorId,
        reason: context.orderNumber
          ? `Reserved for order ${context.orderNumber}`
          : 'Reserved at checkout',
      });

      if (updated.availableQty <= updated.reorderThreshold) {
        socketEvents.inventoryLowStock(updated);
      }
    }

    return applied;
  } catch (err) {
    // Roll back any reservations already made for earlier ingredients
    for (const r of applied) {
      await Inventory.findByIdAndUpdate(r.ingredientId, {
        $inc: { availableQty: r.qty, reservedQty: -r.qty },
      });
      await InventoryMovement.create({
        ingredientId: r.ingredientId,
        ingredientName: r.ingredientName,
        type: 'RELEASE',
        qtyDelta: r.qty,
        previousAvailableQty: 0,
        newAvailableQty: 0,
        unit: r.unit,
        orderId: context.orderId,
        orderNumber: context.orderNumber,
        actorId: context.actorId,
        reason: 'Rollback after checkout stock validation failure',
      });
    }
    throw err;
  }
};

/**
 * Converts reserved ingredient stock into final consumption when order prep starts/confirms.
 * Idempotent via caller `order.inventoryConsumed` flag.
 */
export const consumeReservedInventoryForOrder = async (
  items: OrderItemQty[],
  context: { orderId: mongoose.Types.ObjectId; orderNumber: string; actorId?: string }
): Promise<void> => {
  const requirements = await aggregateRecipeRequirements(items);
  for (const req of requirements) {
    const updated = await Inventory.findOneAndUpdate(
      { _id: req.ingredientId, reservedQty: { $gte: req.requiredQty } },
      { $inc: { reservedQty: -req.requiredQty } },
      { new: true }
    );

    if (updated) {
      await InventoryMovement.create({
        ingredientId: updated._id,
        ingredientName: updated.name,
        type: 'CONSUME',
        qtyDelta: 0,
        previousAvailableQty: updated.availableQty,
        newAvailableQty: updated.availableQty,
        unit: updated.unit,
        orderId: context.orderId,
        orderNumber: context.orderNumber,
        actorId: context.actorId,
        reason: `Consumed in kitchen preparation for ${context.orderNumber}`,
      });
    }
  }
};

/**
 * Releases unconsumed reserved ingredient stock back into `availableQty` on order cancellation
 * or payment failure.
 */
export const releaseReservedInventoryForOrder = async (
  items: OrderItemQty[],
  context: { orderId: mongoose.Types.ObjectId; orderNumber: string; actorId?: string; reason?: string }
): Promise<void> => {
  const requirements = await aggregateRecipeRequirements(items);
  for (const req of requirements) {
    const updated = await Inventory.findOneAndUpdate(
      { _id: req.ingredientId, reservedQty: { $gte: req.requiredQty } },
      {
        $inc: {
          availableQty: req.requiredQty,
          reservedQty: -req.requiredQty,
        },
      },
      { new: true }
    );

    if (updated) {
      await InventoryMovement.create({
        ingredientId: updated._id,
        ingredientName: updated.name,
        type: 'RELEASE',
        qtyDelta: req.requiredQty,
        previousAvailableQty: Number((updated.availableQty - req.requiredQty).toFixed(4)),
        newAvailableQty: updated.availableQty,
        unit: updated.unit,
        orderId: context.orderId,
        orderNumber: context.orderNumber,
        actorId: context.actorId,
        reason: context.reason || `Released reservation from cancelled order ${context.orderNumber}`,
      });
    }
  }
};

/**
 * Calculates how many units of each menu item can currently be made based on recipe ingredients
 * and real Inventory stock.
 */
export const computeMenuItemStockCapability = async (menuItemIds: mongoose.Types.ObjectId[]) => {
  const recipes = await Recipe.find({ menuItemId: { $in: menuItemIds } }).populate(
    'ingredients.ingredientId',
    'name availableQty unit reorderThreshold'
  );

  const result = new Map<
    string,
    { maxUnits: number | null; limitingIngredient?: string; missingIngredients: string[] }
  >();

  for (const recipe of recipes) {
    if (!recipe.ingredients || recipe.ingredients.length === 0) {
      result.set(recipe.menuItemId.toString(), { maxUnits: null, missingIngredients: [] });
      continue;
    }

    let minServings = Infinity;
    let limitingIngredient: string | undefined;
    const missingIngredients: string[] = [];

    for (const ing of recipe.ingredients) {
      const invDoc = ing.ingredientId as any;
      if (!invDoc || typeof invDoc.availableQty !== 'number') {
        missingIngredients.push(ing.name);
        minServings = 0;
        limitingIngredient = ing.name;
        continue;
      }
      if (ing.requiredQty <= 0) continue;

      const possible = Math.floor(invDoc.availableQty / ing.requiredQty);
      if (possible < minServings) {
        minServings = possible;
        limitingIngredient = invDoc.name;
      }
      if (possible === 0) {
        missingIngredients.push(invDoc.name);
      }
    }

    result.set(recipe.menuItemId.toString(), {
      maxUnits: minServings === Infinity ? null : minServings,
      limitingIngredient,
      missingIngredients,
    });
  }

  return result;
};
