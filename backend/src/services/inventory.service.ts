import mongoose from 'mongoose';
import { Inventory } from '../models/Inventory.js';
import { MenuItem } from '../models/MenuItem.js';
import { Recipe } from '../models/Recipe.js';
import { InventoryMovement } from '../models/InventoryMovement.js';
import { socketEvents } from '../sockets/index.js';

export interface OrderItemQty {
  menuItemId: mongoose.Types.ObjectId | string;
  name: string;
  quantity: number;
}

export interface AppliedReservation {
  mode: 'RECIPE_BASED' | 'DIRECT_STOCK';
  ingredientId?: mongoose.Types.ObjectId;
  menuItemId?: mongoose.Types.ObjectId;
  name: string;
  unit: string;
  qty: number;
}

/**
 * Splits ordered items by authoritative tracking strategy so a menu item
 * is NEVER double-deducted from both direct stock and recipe ingredients.
 */
const classifyOrderItems = async (items: OrderItemQty[]) => {
  const menuIds = items.map((i) => i.menuItemId);
  const menuDocs = await MenuItem.find({ _id: { $in: menuIds } })
    .select('name inventoryTrackingMode directStockQuantity directReservedQuantity isAvailable isSoldOut')
    .lean();

  const menuMap = new Map<string, any>();
  menuDocs.forEach((m: any) => menuMap.set(m._id.toString(), m));

  const directItems: Array<OrderItemQty & { menuDoc: any }> = [];
  const recipeItems: OrderItemQty[] = [];

  for (const item of items) {
    const doc = menuMap.get(item.menuItemId.toString());
    if (doc && doc.inventoryTrackingMode === 'DIRECT_STOCK') {
      directItems.push({ ...item, menuDoc: doc });
    } else {
      recipeItems.push(item);
    }
  }

  return { directItems, recipeItems };
};

/**
 * Computes aggregated raw ingredient requirements for RECIPE_BASED items
 * using mapped Recipe documents.
 */
export const aggregateRecipeRequirements = async (items: OrderItemQty[]) => {
  if (items.length === 0) return [];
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
 * Broadcasts live availability updates for any RECIPE_BASED menu items that
 * reference the given ingredient IDs whenever stock hits 0 or recovers.
 */
export const broadcastAffectedMenuAvailability = async (ingredientIds: mongoose.Types.ObjectId[]) => {
  if (ingredientIds.length === 0) return;
  try {
    const affectedRecipes = await Recipe.find({ 'ingredients.ingredientId': { $in: ingredientIds } })
      .select('menuItemId')
      .lean();
    const menuIds = affectedRecipes.map((r: any) => r.menuItemId);
    if (menuIds.length === 0) return;

    const capabilities = await computeMenuItemStockCapability(menuIds);
    for (const mId of menuIds) {
      const cap = capabilities.get(mId.toString());
      if (!cap || cap.maxUnits === null) continue;
      const shouldBeSoldOut = cap.maxUnits <= 0;
      const menuDoc = await MenuItem.findById(mId).select('isAvailable isSoldOut inventoryTrackingMode');
      if (!menuDoc || menuDoc.inventoryTrackingMode === 'DIRECT_STOCK') continue;
      if (menuDoc.isSoldOut !== shouldBeSoldOut) {
        menuDoc.isSoldOut = shouldBeSoldOut;
        await menuDoc.save();
        socketEvents.menuItemAvailabilityChanged({
          id: menuDoc._id.toString(),
          isAvailable: menuDoc.isAvailable,
          isSoldOut: menuDoc.isSoldOut,
        });
      }
    }
  } catch {
    // Non-fatal real-time sync helper
  }
};

/**
 * Atomically reserves stock for an order across both DIRECT_STOCK menu items
 * and RECIPE_BASED raw ingredients. Prevents negative stock and rolls back all
 * applied reservations on any shortage.
 */
export const reserveInventoryForOrder = async (
  items: OrderItemQty[],
  context: { orderId?: mongoose.Types.ObjectId; orderNumber?: string; actorId?: string }
): Promise<AppliedReservation[]> => {
  const { directItems, recipeItems } = await classifyOrderItems(items);
  const requirements = await aggregateRecipeRequirements(recipeItems);

  if (directItems.length === 0 && requirements.length === 0) return [];

  const applied: AppliedReservation[] = [];
  const touchedIngredientIds: mongoose.Types.ObjectId[] = [];

  try {
    // 1. Reserve DIRECT_STOCK menu items atomically
    for (const di of directItems) {
      const updatedMenu = await MenuItem.findOneAndUpdate(
        {
          _id: di.menuItemId,
          inventoryTrackingMode: 'DIRECT_STOCK',
          directStockQuantity: { $gte: di.quantity },
        },
        {
          $inc: {
            directStockQuantity: -di.quantity,
            directReservedQuantity: di.quantity,
          },
        },
        { new: true }
      );

      if (!updatedMenu) {
        const current = await MenuItem.findById(di.menuItemId).select('directStockQuantity name');
        const avail = current?.directStockQuantity ?? 0;
        throw new Error(
          `Insufficient stock for "${di.name}": needed ${di.quantity}, available ${avail}`
        );
      }

      applied.push({
        mode: 'DIRECT_STOCK',
        menuItemId: updatedMenu._id as mongoose.Types.ObjectId,
        name: updatedMenu.name,
        unit: 'PIECES',
        qty: di.quantity,
      });

      if ((updatedMenu.directStockQuantity ?? 0) <= 0 && !updatedMenu.isSoldOut) {
        updatedMenu.isSoldOut = true;
        await updatedMenu.save();
        socketEvents.menuItemAvailabilityChanged({
          id: updatedMenu._id.toString(),
          isAvailable: updatedMenu.isAvailable,
          isSoldOut: true,
        });
      }
    }

    // 2. Reserve RECIPE_BASED raw ingredients atomically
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
        mode: 'RECIPE_BASED',
        ingredientId: updated._id as mongoose.Types.ObjectId,
        name: updated.name,
        unit: updated.unit,
        qty: req.requiredQty,
      });
      touchedIngredientIds.push(updated._id as mongoose.Types.ObjectId);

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

    if (touchedIngredientIds.length > 0) {
      await broadcastAffectedMenuAvailability(touchedIngredientIds);
    }

    return applied;
  } catch (err) {
    // Full compensating rollback for both DIRECT_STOCK and RECIPE_BASED reservations
    for (const r of applied) {
      if (r.mode === 'DIRECT_STOCK' && r.menuItemId) {
        const restored = await MenuItem.findByIdAndUpdate(
          r.menuItemId,
          { $inc: { directStockQuantity: r.qty, directReservedQuantity: -r.qty } },
          { new: true }
        );
        if (restored && (restored.directStockQuantity ?? 0) > 0 && restored.isSoldOut) {
          restored.isSoldOut = false;
          await restored.save();
          socketEvents.menuItemAvailabilityChanged({
            id: restored._id.toString(),
            isAvailable: restored.isAvailable,
            isSoldOut: false,
          });
        }
      } else if (r.mode === 'RECIPE_BASED' && r.ingredientId) {
        await Inventory.findByIdAndUpdate(r.ingredientId, {
          $inc: { availableQty: r.qty, reservedQty: -r.qty },
        });
        await InventoryMovement.create({
          ingredientId: r.ingredientId,
          ingredientName: r.name,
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
    }
    throw err;
  }
};

/**
 * Converts reserved stock into final consumption exactly once per order
 * (caller guards with `order.inventoryConsumed`).
 */
export const consumeReservedInventoryForOrder = async (
  items: OrderItemQty[],
  context: { orderId: mongoose.Types.ObjectId; orderNumber: string; actorId?: string }
): Promise<void> => {
  const { directItems, recipeItems } = await classifyOrderItems(items);

  for (const di of directItems) {
    await MenuItem.findOneAndUpdate(
      { _id: di.menuItemId, directReservedQuantity: { $gte: di.quantity } },
      { $inc: { directReservedQuantity: -di.quantity } }
    );
  }

  const requirements = await aggregateRecipeRequirements(recipeItems);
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
 * Releases unconsumed reserved stock back to available stock on cancellation
 * or rollback, restoring sold-out status when stock becomes positive again.
 */
export const releaseReservedInventoryForOrder = async (
  items: OrderItemQty[],
  context: { orderId: mongoose.Types.ObjectId; orderNumber: string; actorId?: string; reason?: string }
): Promise<void> => {
  const { directItems, recipeItems } = await classifyOrderItems(items);

  for (const di of directItems) {
    const restored = await MenuItem.findOneAndUpdate(
      { _id: di.menuItemId, directReservedQuantity: { $gte: di.quantity } },
      {
        $inc: {
          directStockQuantity: di.quantity,
          directReservedQuantity: -di.quantity,
        },
      },
      { new: true }
    );
    if (restored && (restored.directStockQuantity ?? 0) > 0 && restored.isSoldOut) {
      restored.isSoldOut = false;
      await restored.save();
      socketEvents.menuItemAvailabilityChanged({
        id: restored._id.toString(),
        isAvailable: restored.isAvailable,
        isSoldOut: false,
      });
    }
  }

  const requirements = await aggregateRecipeRequirements(recipeItems);
  const touchedIngredientIds: mongoose.Types.ObjectId[] = [];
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
      touchedIngredientIds.push(updated._id as mongoose.Types.ObjectId);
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

  if (touchedIngredientIds.length > 0) {
    await broadcastAffectedMenuAvailability(touchedIngredientIds);
  }
};

/**
 * Calculates how many sellable servings of each menu item can currently be made
 * based on DIRECT_STOCK or RECIPE_BASED Inventory stock.
 */
export const computeMenuItemStockCapability = async (menuItemIds: mongoose.Types.ObjectId[]) => {
  const [menuDocs, recipes] = await Promise.all([
    MenuItem.find({ _id: { $in: menuItemIds } })
      .select('inventoryTrackingMode directStockQuantity')
      .lean(),
    Recipe.find({ menuItemId: { $in: menuItemIds } }).populate(
      'ingredients.ingredientId',
      'name availableQty unit reorderThreshold'
    ),
  ]);

  const result = new Map<
    string,
    { maxUnits: number | null; limitingIngredient?: string; missingIngredients: string[]; trackingMode: 'RECIPE_BASED' | 'DIRECT_STOCK' }
  >();

  const directIds = new Set<string>();
  for (const m of menuDocs as any[]) {
    if (m.inventoryTrackingMode === 'DIRECT_STOCK') {
      const qty = typeof m.directStockQuantity === 'number' ? Math.max(0, m.directStockQuantity) : 0;
      directIds.add(m._id.toString());
      result.set(m._id.toString(), {
        maxUnits: qty,
        missingIngredients: qty <= 0 ? [m._id.toString()] : [],
        trackingMode: 'DIRECT_STOCK',
      });
    }
  }

  for (const recipe of recipes) {
    const mIdStr = recipe.menuItemId.toString();
    if (directIds.has(mIdStr)) continue;

    if (!recipe.ingredients || recipe.ingredients.length === 0) {
      result.set(mIdStr, { maxUnits: null, missingIngredients: [], trackingMode: 'RECIPE_BASED' });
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

    result.set(mIdStr, {
      maxUnits: minServings === Infinity ? null : minServings,
      limitingIngredient,
      missingIngredients,
      trackingMode: 'RECIPE_BASED',
    });
  }

  return result;
};
