import { Request, Response } from 'express';
import axios from 'axios';
import mongoose from 'mongoose';
import { z } from 'zod';
import { Order } from '../../models/Order.js';
import { MenuItem } from '../../models/MenuItem.js';
import { Inventory } from '../../models/Inventory.js';
import { WasteRecord } from '../../models/WasteRecord.js';
import { Review } from '../../models/Review.js';
import { User } from '../../models/User.js';
import { AuditLog } from '../../models/AuditLog.js';
import { PreparationSuggestion } from '../../models/PreparationSuggestion.js';
import { config } from '../../config/index.js';
import { computeMenuItemStockCapability } from '../../services/inventory.service.js';
import { getOrCreateCanteenSettings } from '../settings/settings.controller.js';
import { getCampusNow } from '../../services/time.service.js';
import { recordAudit } from '../../services/audit.js';

const getCurrentMealPeriod = (hour: number): 'BREAKFAST' | 'LUNCH' | 'SNACKS' | 'EVENING' => {
  if (hour < 11) return 'BREAKFAST';
  if (hour < 15) return 'LUNCH';
  if (hour < 18) return 'SNACKS';
  return 'EVENING';
};

export const getOwnerOverview = async (_req: Request, res: Response) => {
  const startOfDay = new Date(new Date().setHours(0, 0, 0, 0));

  const [todayOrders, activeOrdersCount, readyOrdersCount, lowStockCount, allMenuItems] =
    await Promise.all([
      Order.find({ createdAt: { $gte: startOfDay }, status: { $ne: 'CANCELLED' } }),
      Order.countDocuments({ status: { $in: ['PLACED', 'CONFIRMED', 'PREPARING'] } }),
      Order.countDocuments({ status: 'READY' }),
      Inventory.countDocuments({ $expr: { $lte: ['$availableQty', '$reorderThreshold'] } }),
      MenuItem.find({ isArchived: false }).select('name variableCost'),
    ]);

  const paidOrders = todayOrders.filter((o) => o.paymentStatus === 'PAID');
  const totalRevenue = paidOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const averageOrderValue =
    paidOrders.length > 0 ? Math.round((totalRevenue / paidOrders.length) * 100) / 100 : 0;

  let totalVariableCost = 0;
  const itemCostMap = new Map<string, number>();
  allMenuItems.forEach((it) => itemCostMap.set(it.name, it.variableCost));

  paidOrders.forEach((ord) => {
    ord.items.forEach((it) => {
      const vCost =
        typeof it.variableCostSnapshot === 'number' && it.variableCostSnapshot > 0
          ? it.variableCostSnapshot
          : itemCostMap.get(it.name) || 0;
      totalVariableCost += vCost * it.quantity;
    });
  });

  const grossContribution = Math.round((totalRevenue - totalVariableCost) * 100) / 100;
  const grossMarginPercent =
    totalRevenue > 0 ? Math.round((grossContribution / totalRevenue) * 1000) / 10 : 0;

  res.json({
    success: true,
    kpis: {
      todayRevenue: Math.round(totalRevenue * 100) / 100,
      grossContribution,
      grossMarginPercent,
      averageOrderValue,
      totalOrdersToday: todayOrders.length,
      paidOrdersCount: paidOrders.length,
      activeOrdersCount,
      readyOrdersCount,
      lowStockCount,
    },
  });
};

export const getRecommendations = async (req: Request, res: Response) => {
  const userId = req.user?.userId;
  const campus = getCampusNow();
  const mealPeriod = getCurrentMealPeriod(campus.hour);

  const availableItems = await MenuItem.find({
    isArchived: false,
    isAvailable: true,
    isSoldOut: false,
  })
    .populate('category', 'name mealPeriod')
    .lean();

  if (availableItems.length === 0) {
    return res.json({
      success: true,
      engine: 'no_items_available',
      strategy: 'COLD_START_POPULARITY',
      mealPeriod,
      isColdStart: true,
      sections: { recommendedForYou: [], frequentlyOrderedByYou: [], trendingRightNow: [] },
    });
  }

  const itemIds = availableItems.map((i) => i._id as mongoose.Types.ObjectId);
  const [ratingsAgg, popularityAgg, stockCapMap, userDoc, userOrders] = await Promise.all([
    Review.aggregate([
      { $match: { menuItemId: { $in: itemIds } } },
      { $group: { _id: '$menuItemId', avgRating: { $avg: '$rating' }, count: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: { status: { $ne: 'CANCELLED' } } },
      { $unwind: '$items' },
      { $group: { _id: '$items.menuItemId', totalOrders: { $sum: '$items.quantity' } } },
    ]),
    computeMenuItemStockCapability(itemIds),
    userId ? User.findById(userId).select('dietaryPreferences favoriteCategories').lean() : null,
    userId
      ? Order.find({ 'customer.userId': userId, status: { $ne: 'CANCELLED' } })
          .sort({ createdAt: -1 })
          .limit(50)
          .lean()
      : [],
  ]);

  const ratingMap = new Map(ratingsAgg.map((r) => [r._id.toString(), r]));
  const popMap = new Map(popularityAgg.map((p) => [p._id.toString(), p.totalOrders]));
  const itemById = new Map(availableItems.map((it) => [it._id.toString(), it]));

  // Aggregate customer order history
  const histMap = new Map<
    string,
    { itemId: string; categoryName: string; orderCount: number; totalQty: number; daysSinceLastOrder: number }
  >();
  const nowMs = Date.now();
  for (const ord of userOrders) {
    const daysAgo = Math.max(0, (nowMs - new Date(ord.createdAt).getTime()) / (1000 * 60 * 60 * 24));
    for (const it of ord.items) {
      const idStr = it.menuItemId.toString();
      const matchedItem = itemById.get(idStr);
      const catName = (matchedItem?.category as any)?.name || 'General';
      const existing = histMap.get(idStr);
      if (!existing) {
        histMap.set(idStr, {
          itemId: idStr,
          categoryName: catName,
          orderCount: 1,
          totalQty: it.quantity,
          daysSinceLastOrder: Math.round(daysAgo * 10) / 10,
        });
      } else {
        existing.orderCount += 1;
        existing.totalQty += it.quantity;
        existing.daysSinceLastOrder = Math.min(existing.daysSinceLastOrder, daysAgo);
      }
    }
  }

  const mlPayload = {
    userId: userId || null,
    mealPeriod,
    dietaryPreferences: userDoc?.dietaryPreferences || [],
    favoriteCategories: (userDoc?.favoriteCategories || []).map((c: any) => c.toString()),
    availableItems: availableItems.map((it) => {
      const idStr = it._id.toString();
      const rating = ratingMap.get(idStr);
      const stockInfo = stockCapMap.get(idStr);
      return {
        itemId: idStr,
        name: it.name,
        categoryName: (it.category as any)?.name || 'General',
        mealPeriod: (it.category as any)?.mealPeriod || 'ALL_DAY',
        dietary: it.dietary,
        price: it.price,
        isSpecialToday: it.isSpecialToday,
        avgRating: rating ? Math.round(rating.avgRating * 10) / 10 : null,
        reviewCount: rating ? rating.count : 0,
        totalOrdersCount: popMap.get(idStr) || 0,
        maxStockServings: stockInfo?.maxUnits ?? null,
      };
    }),
    userHistory: Array.from(histMap.values()),
  };

  try {
    const mlRes = await axios.post(`${config.mlServiceUrl}/recommendations`, mlPayload, {
      timeout: 3000,
    });
    if (mlRes.data && mlRes.data.success) {
      return res.json(mlRes.data);
    }
  } catch {
    // Transparent heuristic fallback strictly using real DB records
  }

  const inStockItems = availableItems.filter((it) => {
    const cap = stockCapMap.get(it._id.toString());
    return cap?.maxUnits === null || cap?.maxUnits === undefined || cap.maxUnits > 0;
  });

  const sortedByPop = [...inStockItems].sort(
    (a, b) => (popMap.get(b._id.toString()) || 0) - (popMap.get(a._id.toString()) || 0)
  );

  const mapEntry = (it: any, reason: string, method: string) => ({
    itemId: it._id.toString(),
    name: it.name,
    reason,
    score: popMap.get(it._id.toString()) || 0,
    method,
  });

  res.json({
    success: true,
    engine: 'node_db_fallback_recommender',
    strategy: histMap.size > 0 ? 'PERSONALIZED_HISTORY' : 'COLD_START_POPULARITY',
    mealPeriod,
    isColdStart: histMap.size === 0,
    sections: {
      recommendedForYou: sortedByPop
        .slice(0, 4)
        .map((it) =>
          mapEntry(
            it,
            it.isSpecialToday ? `Today's special (${mealPeriod.toLowerCase()})` : 'Verified available menu item',
            histMap.size > 0 ? 'history_fallback' : 'cold_start_popularity'
          )
        ),
      frequentlyOrderedByYou: Array.from(histMap.values())
        .sort((a, b) => b.orderCount - a.orderCount)
        .slice(0, 4)
        .map((h) => ({
          itemId: h.itemId,
          name: itemById.get(h.itemId)?.name || 'Previously Ordered Item',
          reason: `Ordered ${h.orderCount} time(s) by you`,
          score: h.orderCount,
          method: 'user_order_frequency',
        })),
      trendingRightNow: sortedByPop
        .slice(0, 6)
        .map((it) =>
          mapEntry(
            it,
            `${popMap.get(it._id.toString()) || 0} campus order(s)`,
            'campus_order_volume'
          )
        ),
    },
  });
};

const buildForecastPayloadFromDB = async () => {
  const campus = getCampusNow();
  const targetDateObj = new Date();
  const targetDow = targetDateObj.getDay() === 0 ? 6 : targetDateObj.getDay() - 1; // 0=Mon..6=Sun

  const [menuItems, dailySalesAgg, confirmedUpcomingAgg] = await Promise.all([
    MenuItem.find({ isArchived: false }).populate('category', 'name mealPeriod').lean(),
    Order.aggregate([
      { $match: { status: { $ne: 'CANCELLED' } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: {
            itemId: '$items.menuItemId',
            date: {
              $dateToString: {
                format: '%Y-%m-%d',
                date: '$createdAt',
                timezone: config.campusTimezone,
              },
            },
          },
          qtySold: { $sum: '$items.quantity' },
          dayOfWeekMongo: { $first: { $dayOfWeek: '$createdAt' } }, // 1=Sun..7=Sat
        },
      },
      { $sort: { '_id.date': 1 } },
    ]),
    Order.aggregate([
      { $match: { status: { $in: ['PLACED', 'CONFIRMED', 'PREPARING'] } } },
      { $unwind: '$items' },
      { $group: { _id: '$items.menuItemId', confirmedQty: { $sum: '$items.quantity' } } },
    ]),
  ]);

  const confirmedMap = new Map(confirmedUpcomingAgg.map((c) => [c._id.toString(), c.confirmedQty]));
  const stockCapMap = await computeMenuItemStockCapability(
    menuItems.map((m) => m._id as mongoose.Types.ObjectId)
  );

  const history = dailySalesAgg.map((row) => {
    // Convert Mongo 1=Sun..7=Sat -> Python weekday 0=Mon..6=Sun
    const pyDow = (row.dayOfWeekMongo + 5) % 7;
    return {
      date: row._id.date,
      dayOfWeek: pyDow,
      itemId: row._id.itemId.toString(),
      qtySold: row.qtySold,
      mealPeriod: 'ALL_DAY',
    };
  });

  return {
    targetDate: campus.dateStr,
    targetDayOfWeek: targetDow,
    targetMealPeriod: getCurrentMealPeriod(campus.hour),
    items: menuItems.map((it) => ({
      itemId: it._id.toString(),
      name: it.name,
      price: it.price,
      categoryName: (it.category as any)?.name || 'General',
      mealPeriod: (it.category as any)?.mealPeriod || 'ALL_DAY',
      isSpecialToday: it.isSpecialToday,
      confirmedScheduledQty: confirmedMap.get(it._id.toString()) || 0,
      maxStockServings: stockCapMap.get(it._id.toString())?.maxUnits ?? null,
    })),
    history,
    menuItems,
    stockCapMap,
    confirmedMap,
  };
};

export const getForecasting = async (_req: Request, res: Response) => {
  const payload = await buildForecastPayloadFromDB();

  try {
    const mlResponse = await axios.post(
      `${config.mlServiceUrl}/forecast`,
      {
        targetDate: payload.targetDate,
        targetDayOfWeek: payload.targetDayOfWeek,
        targetMealPeriod: payload.targetMealPeriod,
        items: payload.items,
        history: payload.history,
      },
      { timeout: 5000 }
    );
    if (mlResponse.data && mlResponse.data.success) {
      return res.json(mlResponse.data);
    }
  } catch {
    // Honest fallback computed strictly from real MongoDB sales history
  }

  const histByItem = new Map<string, number[]>();
  for (const h of payload.history) {
    const arr = histByItem.get(h.itemId) || [];
    arr.push(h.qtySold);
    histByItem.set(h.itemId, arr);
  }

  const forecasts = payload.items.map((it) => {
    const series = histByItem.get(it.itemId) || [];
    const nObs = series.length;
    const avg = nObs > 0 ? Math.round((series.reduce((s, v) => s + v, 0) / nObs) * 100) / 100 : 0;

    return {
      itemId: it.itemId,
      name: it.name,
      forecastPeriod: `${payload.targetDate} (${payload.targetMealPeriod})`,
      predictedDemand: Math.max(it.confirmedScheduledQty, Math.round(avg)),
      historicalAvgDaily: avg,
      historicalDaysObserved: nObs,
      confirmedScheduledQty: it.confirmedScheduledQty,
      dataSufficiency: nObs < 10 ? 'INSUFFICIENT_DATA' : 'BASELINE_HEURISTIC',
      modelUsed:
        nObs < 10
          ? 'Node Empirical Fallback (Insufficient History — ML Service Offline)'
          : 'Node Weighted Empirical Average (ML Service Offline)',
      explanation: `Aggregated from ${nObs} actual sales day(s) in MongoDB. Start ML service for full Scikit-learn walk-forward validation.`,
      validationMetrics: { mae: null, rmse: null, mape: null, holdoutObservations: 0 },
      modelMetadata: { observationCount: nObs, featuresUsed: [] },
    };
  });

  res.json({
    success: true,
    engine: 'node_empirical_fallback',
    timestamp: new Date().toISOString(),
    totalHistoryObservations: payload.history.length,
    forecasts,
  });
};

export const getPreparationPlanner = async (_req: Request, res: Response) => {
  const campus = getCampusNow();
  const currentPeriod = getCurrentMealPeriod(campus.hour);

  const [forecastInput, settingsWrap, recentWaste, savedSuggestions] = await Promise.all([
    buildForecastPayloadFromDB(),
    getOrCreateCanteenSettings(),
    WasteRecord.aggregate([
      {
        $group: {
          _id: '$itemName',
          totalWasted: { $sum: '$wastedQty' },
          totalPrepared: { $sum: '$preparedQty' },
        },
      },
    ]),
    PreparationSuggestion.find({ date: campus.dateStr, mealPeriod: currentPeriod }).lean(),
  ]);

  let forecastsById = new Map<string, any>();
  try {
    const mlRes = await axios.post(
      `${config.mlServiceUrl}/forecast`,
      {
        targetDate: forecastInput.targetDate,
        targetDayOfWeek: forecastInput.targetDayOfWeek,
        targetMealPeriod: currentPeriod,
        items: forecastInput.items,
        history: forecastInput.history,
      },
      { timeout: 4000 }
    );
    if (mlRes.data?.forecasts) {
      mlRes.data.forecasts.forEach((f: any) => forecastsById.set(f.itemId, f));
    }
  } catch {
    // Use empirical counts below if ML unavailable
  }

  const wasteMap = new Map(recentWaste.map((w) => [w._id, w]));
  const savedMap = new Map(savedSuggestions.map((s) => [s.menuItemId.toString(), s]));

  const histSumMap = new Map<string, number>();
  const histDaysMap = new Map<string, number>();
  for (const h of forecastInput.history) {
    histSumMap.set(h.itemId, (histSumMap.get(h.itemId) || 0) + h.qtySold);
    histDaysMap.set(h.itemId, (histDaysMap.get(h.itemId) || 0) + 1);
  }

  const suggestions = forecastInput.menuItems
    .filter((it) => it.isAvailable)
    .map((item) => {
      const idStr = item._id.toString();
      const mlF = forecastsById.get(idStr);
      const stockInfo = forecastInput.stockCapMap.get(idStr);
      const confirmedOrders = forecastInput.confirmedMap.get(idStr) || 0;
      const totalHistUnits = histSumMap.get(idStr) || 0;
      const daysObserved = histDaysMap.get(idStr) || 0;
      const histAvg = daysObserved > 0 ? Math.round((totalHistUnits / daysObserved) * 10) / 10 : 0;

      const predictedDemand = mlF ? mlF.predictedDemand : Math.max(confirmedOrders, Math.round(histAvg));
      const sufficiency = mlF?.dataSufficiency || (daysObserved >= 10 ? 'BASELINE_HEURISTIC' : 'INSUFFICIENT_DATA');

      const maxServingsByIngredients = stockInfo?.maxUnits ?? null;
      const rawNeeded = Math.max(confirmedOrders, predictedDemand);

      // Never blindly recommend exceeding actual available ingredients without flagging shortfall
      const recommendedPrepQty =
        maxServingsByIngredients !== null ? Math.min(rawNeeded, maxServingsByIngredients) : rawNeeded;
      const ingredientShortfall =
        maxServingsByIngredients !== null && rawNeeded > maxServingsByIngredients
          ? rawNeeded - maxServingsByIngredients
          : 0;

      const wasteInfo = wasteMap.get(item.name);
      const wasteRatio =
        wasteInfo && wasteInfo.totalPrepared > 0
          ? wasteInfo.totalWasted / wasteInfo.totalPrepared
          : 0;

      const shortageRisk =
        ingredientShortfall > 0 || (maxServingsByIngredients !== null && maxServingsByIngredients <= 3)
          ? 'HIGH'
          : predictedDemand > confirmedOrders * 2 && daysObserved >= 5
          ? 'MEDIUM'
          : 'LOW';

      const wasteRisk = wasteRatio >= 0.2 ? 'HIGH' : wasteRatio >= 0.08 ? 'MEDIUM' : 'LOW';

      const grossContribution = Math.round((item.price - item.variableCost) * 100) / 100;
      const existingSaved = savedMap.get(idStr);

      let explanation =
        daysObserved === 0
          ? `No prior sales history yet; baseline anchored to ${confirmedOrders} confirmed order(s).`
          : `Avg ${histAvg} units/day over ${daysObserved} day(s); ${confirmedOrders} confirmed upcoming order(s).`;

      if (ingredientShortfall > 0) {
        explanation += ` Ingredient bottleneck (${stockInfo?.limitingIngredient}) caps prep at ${recommendedPrepQty} units — replenish to cover ${ingredientShortfall} more.`;
      }

      const categoryMeal = (item.category as any)?.mealPeriod || 'ALL_DAY';
      const recommendedPrepTime =
        categoryMeal === 'BREAKFAST'
          ? '08:00 AM'
          : categoryMeal === 'LUNCH'
          ? '11:15 AM'
          : categoryMeal === 'SNACKS'
          ? '03:30 PM'
          : settingsWrap.settings.openTime || '08:30 AM';

      return {
        menuItemId: idStr,
        name: item.name,
        mealPeriod: categoryMeal,
        price: item.price,
        variableCost: item.variableCost,
        grossContribution,
        historicalUnitsSold: totalHistUnits,
        historicalAvgSold: histAvg,
        expectedDemand: predictedDemand,
        confirmedUpcomingOrders: confirmedOrders,
        maxIngredientServings: maxServingsByIngredients,
        limitingIngredient: stockInfo?.limitingIngredient || null,
        missingIngredients: stockInfo?.missingIngredients || [],
        ingredientShortfall,
        recommendedPreparation: recommendedPrepQty,
        recommendedPrepTime,
        shortageRisk,
        wasteRisk,
        confidenceLabel: sufficiency,
        explanation,
        status: existingSaved?.status || 'PENDING',
        actualPreparedQty: existingSaved?.actualPreparedQty,
        ownerNotes: existingSaved?.ownerNotes,
      };
    });

  const timeline = [
    { time: settingsWrap.settings.openTime || '08:00', activity: 'Morning opening check, pre-heat equipment & prep Breakfast targets', period: 'BREAKFAST' },
    { time: '11:15', activity: 'Verify lunch recipe inventory stock & batch Lunch staples', period: 'LUNCH' },
    { time: '12:00', activity: 'Peak pickup window execution with KDS batch grouping', period: 'LUNCH' },
    { time: '15:30', activity: 'Snacks & beverage batch prep based on afternoon orders', period: 'SNACKS' },
    { time: settingsWrap.settings.closeTime || '20:30', activity: 'End-of-day waste logging & inventory reconciliation', period: 'EVENING' },
  ];

  res.json({
    success: true,
    currentPeriod,
    date: campus.dateStr,
    operatingHours: `${settingsWrap.settings.openTime} - ${settingsWrap.settings.closeTime}`,
    timeline,
    suggestions,
  });
};

const plannerActionSchema = z.object({
  menuItemId: z.string().min(1),
  mealPeriod: z.enum(['BREAKFAST', 'LUNCH', 'SNACKS', 'EVENING']),
  action: z.enum(['APPROVED', 'MODIFIED', 'REJECTED', 'PREPARED']),
  actualPreparedQty: z.number().int().nonnegative().optional(),
  ownerNotes: z.string().max(300).optional(),
});

export const updatePlannerSuggestion = async (req: Request, res: Response) => {
  const parsed = plannerActionSchema.parse({
    ...req.body,
    ...(req.body.actualPreparedQty !== undefined && {
      actualPreparedQty: Number(req.body.actualPreparedQty),
    }),
  });

  const item = await MenuItem.findById(parsed.menuItemId);
  if (!item) {
    return res.status(404).json({ success: false, error: 'Menu item not found' });
  }

  const dateStr = getCampusNow().dateStr;
  const grossContribution = Math.round((item.price - item.variableCost) * 100) / 100;

  const doc = await PreparationSuggestion.findOneAndUpdate(
    { date: dateStr, mealPeriod: parsed.mealPeriod, menuItemId: item._id },
    {
      date: dateStr,
      mealPeriod: parsed.mealPeriod,
      menuItemId: item._id,
      name: item.name,
      sellingPrice: item.price,
      variableCost: item.variableCost,
      grossContribution,
      status: parsed.action,
      ...(parsed.actualPreparedQty !== undefined && { actualPreparedQty: parsed.actualPreparedQty }),
      ...(parsed.ownerNotes !== undefined && { ownerNotes: parsed.ownerNotes }),
    },
    { new: true, upsert: true }
  );

  await recordAudit({
    actorId: req.user?.userId,
    actorRole: 'OWNER',
    action: `PREP_PLANNER_${parsed.action}`,
    entity: 'PreparationSuggestion',
    entityId: doc._id.toString(),
    details: {
      itemName: item.name,
      mealPeriod: parsed.mealPeriod,
      actualPreparedQty: parsed.actualPreparedQty,
      ownerNotes: parsed.ownerNotes,
    },
    req,
  });

  res.json({ success: true, suggestion: doc });
};

export const getProfitability = async (_req: Request, res: Response) => {
  const [items, salesAgg] = await Promise.all([
    MenuItem.find({ isArchived: false }),
    Order.aggregate([
      { $match: { status: { $ne: 'CANCELLED' }, paymentStatus: 'PAID' } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.menuItemId',
          unitsSold: { $sum: '$items.quantity' },
          totalRevenue: { $sum: '$items.itemSubtotal' },
        },
      },
    ]),
  ]);

  const salesMap = new Map(salesAgg.map((s) => [s._id.toString(), s]));

  const profitability = items
    .map((it) => {
      const s = salesMap.get(it._id.toString());
      const grossContrib = Math.round((it.price - it.variableCost) * 100) / 100;
      const marginPct = it.price > 0 ? Math.round((grossContrib / it.price) * 1000) / 10 : 0;
      const unitsSold = s?.unitsSold || 0;
      return {
        id: it._id,
        name: it.name,
        sellingPrice: it.price,
        variableCost: it.variableCost,
        grossContribution: grossContrib,
        marginPercent: marginPct,
        unitsSold,
        realizedProfit: Math.round(grossContrib * unitsSold * 100) / 100,
        isLowMargin: marginPct < 35,
      };
    })
    .sort((a, b) => b.grossContribution - a.grossContribution);

  res.json({
    success: true,
    topProfitable: profitability.slice(0, 5),
    lowMarginWarnings: profitability.filter((p) => p.isLowMargin),
    allItems: profitability,
  });
};

export const getSalesReports = async (req: Request, res: Response) => {
  const { startDate, endDate, format } = req.query as Record<string, string | undefined>;

  const start = startDate
    ? new Date(`${startDate}T00:00:00.000Z`)
    : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const end = endDate ? new Date(`${endDate}T23:59:59.999Z`) : new Date();

  const orders = await Order.find({
    createdAt: { $gte: start, $lte: end },
    status: { $ne: 'CANCELLED' },
  }).sort({ createdAt: 1 });

  const dateMap: Record<
    string,
    { date: string; revenue: number; simulatedRevenue: number; orderCount: number; paidCount: number }
  > = {};

  orders.forEach((ord) => {
    const d = ord.createdAt.toISOString().split('T')[0];
    if (!dateMap[d]) {
      dateMap[d] = { date: d, revenue: 0, simulatedRevenue: 0, orderCount: 0, paidCount: 0 };
    }
    dateMap[d].orderCount += 1;
    if (ord.paymentStatus === 'PAID') {
      dateMap[d].paidCount += 1;
      dateMap[d].revenue = Math.round((dateMap[d].revenue + ord.totalAmount) * 100) / 100;
      if (ord.paymentMethod === 'DEV_SIMULATOR') {
        dateMap[d].simulatedRevenue =
          Math.round((dateMap[d].simulatedRevenue + ord.totalAmount) * 100) / 100;
      }
    }
  });

  const dailyTrend = Object.values(dateMap);

  if (format === 'csv') {
    const header = 'Date,TotalOrders,PaidOrders,TotalRevenueINR,SimulatedRevenueINR\n';
    const rows = dailyTrend
      .map((r) => `${r.date},${r.orderCount},${r.paidCount},${r.revenue},${r.simulatedRevenue}`)
      .join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="quickbite-sales-report.csv"');
    return res.send(header + rows);
  }

  const totalRevenue = Math.round(dailyTrend.reduce((s, d) => s + d.revenue, 0) * 100) / 100;
  const paidOrders = orders.filter((o) => o.paymentStatus === 'PAID').length;

  res.json({
    success: true,
    period: `${start.toISOString().split('T')[0]} to ${end.toISOString().split('T')[0]}`,
    totalOrders: orders.length,
    paidOrders,
    totalRevenue,
    dailyTrend,
  });
};

export const getAuditLogs = async (req: Request, res: Response) => {
  const { action, entity, limit = '100' } = req.query as Record<string, string | undefined>;
  const filter: any = {};
  if (action && action !== 'ALL') filter.action = action;
  if (entity && entity !== 'ALL') filter.entity = entity;

  const limitNum = Math.min(250, Math.max(1, parseInt(limit || '100', 10)));
  const logs = await AuditLog.find(filter)
    .populate('actorId', 'name email role')
    .sort({ createdAt: -1 })
    .limit(limitNum);

  res.json({ success: true, count: logs.length, logs });
};
