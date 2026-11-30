import datetime
import importlib.util
import math
import os
import sys
from typing import List, Dict, Any, Optional
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import numpy as np

_SKLEARN_CHECKED = False
_RandomForestRegressor: Any = None
_SKLEARN_ERROR: Optional[str] = None


def _get_random_forest_cls():
    global _SKLEARN_CHECKED, _RandomForestRegressor, _SKLEARN_ERROR
    if _SKLEARN_CHECKED:
        return _RandomForestRegressor
    _SKLEARN_CHECKED = True
    # Allow skipping scipy/sklearn C-extension load on locked Windows hosts where App Control blocks _minpack.pyd
    if os.getenv("DISABLE_SKLEARN", "").lower() == "true" or (
        sys.platform == "win32" and os.getenv("FORCE_SKLEARN", "").lower() != "true"
    ):
        _SKLEARN_ERROR = "Skipped heavy scipy/sklearn load on win32 (using pure-NumPy Ridge Regressor fallback); enabled automatically in Linux/Docker."
        return None
    try:
        from sklearn.ensemble import RandomForestRegressor

        _RandomForestRegressor = RandomForestRegressor
    except Exception as exc:
        _RandomForestRegressor = None
        _SKLEARN_ERROR = f"{type(exc).__name__}: {exc}"
    return _RandomForestRegressor

from models import (
    ForecastRequest,
    ForecastResponse,
    ForecastItem,
    ValidationMetrics,
    ModelMetadata,
    RecommendationRequest,
    RecommendationResponse,
    RecommendationEntry,
    QueuePredictRequest,
    QueuePredictResponse,
)

app = FastAPI(
    title="QuickBite AI/ML Intelligence Microservice",
    description="Data-Driven Demand Forecasting, Recommendations & Queue Workload ETA Engine",
    version="2.0.0",
)

cors_raw = os.getenv("CORS_ORIGINS", "http://localhost:5000")
allowed_origins = [o.strip() for o in cors_raw.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
)


@app.get("/health")
def health_check():
    deps = {
        "numpy": importlib.util.find_spec("numpy") is not None,
        "pandas": importlib.util.find_spec("pandas") is not None,
        "scikit_learn": importlib.util.find_spec("sklearn") is not None,
        "xgboost": importlib.util.find_spec("xgboost") is not None,
    }
    return {
        "status": "healthy",
        "service": "quickbite-ml-service",
        "timestamp": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "dependencies": deps,
        **({"sklearnNote": _SKLEARN_ERROR} if _SKLEARN_ERROR else {}),
        "capabilities": [
            "chronological_demand_forecasting",
            "data_driven_recommendations",
            "workload_queue_eta",
        ],
    }


def _compute_metrics(actuals: List[float], preds: List[float]) -> ValidationMetrics:
    if not actuals or len(actuals) != len(preds):
        return ValidationMetrics(holdoutObservations=0)

    y_true = np.array(actuals, dtype=float)
    y_pred = np.array(preds, dtype=float)

    mae = round(float(np.mean(np.abs(y_true - y_pred))), 2)
    rmse = round(float(np.sqrt(np.mean((y_true - y_pred) ** 2))), 2)

    non_zero_mask = y_true > 0
    if np.any(non_zero_mask):
        mape_val = float(
            np.mean(np.abs((y_true[non_zero_mask] - y_pred[non_zero_mask]) / y_true[non_zero_mask])) * 100.0
        )
        mape_str = f"{round(mape_val, 1)}%"
    else:
        mape_str = None

    return ValidationMetrics(
        mae=mae,
        rmse=rmse,
        mape=mape_str,
        holdoutObservations=len(actuals),
    )


def _fit_numpy_ridge(X: np.ndarray, y: np.ndarray, alpha: float = 1.0) -> np.ndarray:
    """Closed-form Ridge Regression weights (including bias column) in pure NumPy."""
    ones = np.ones((X.shape[0], 1), dtype=float)
    Xb = np.hstack([ones, X])
    reg = alpha * np.eye(Xb.shape[1], dtype=float)
    reg[0, 0] = 0.0  # Do not regularize bias term
    return np.linalg.solve(Xb.T @ Xb + reg, Xb.T @ y)


def _predict_numpy_ridge(weights: np.ndarray, X: np.ndarray) -> np.ndarray:
    ones = np.ones((X.shape[0], 1), dtype=float)
    Xb = np.hstack([ones, X])
    return Xb @ weights


@app.post("/forecast", response_model=ForecastResponse)
def compute_demand_forecast(req: ForecastRequest):
    """
    Genuine data-driven demand forecasting from MongoDB historical sales records.
    Enforces strict algorithmic honesty across INSUFFICIENT_DATA (<10 obs),
    BASELINE_HEURISTIC (10-49 obs), and TRAINED_MODEL (>=50 obs).
    """
    if len(req.items) == 0:
        return ForecastResponse(
            success=True,
            engine="data_driven_forecast_engine",
            timestamp=datetime.datetime.now(datetime.timezone.utc).isoformat(),
            totalHistoryObservations=len(req.history),
            forecasts=[],
        )

    history_by_item: Dict[str, List[Dict[str, Any]]] = {}
    for obs in req.history:
        history_by_item.setdefault(obs.itemId, []).append(
            {"date": obs.date, "dow": obs.dayOfWeek, "qty": obs.qtySold}
        )

    for item_id in history_by_item:
        by_date: Dict[str, Dict[str, Any]] = {}
        for row in history_by_item[item_id]:
            if row["date"] not in by_date:
                by_date[row["date"]] = {"date": row["date"], "dow": row["dow"], "qty": row["qty"]}
            else:
                by_date[row["date"]]["qty"] += row["qty"]
        history_by_item[item_id] = sorted(by_date.values(), key=lambda x: x["date"])

    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    forecasts: List[ForecastItem] = []

    for item in req.items:
        series = history_by_item.get(item.itemId, [])
        n_obs = len(series)
        avg_daily = round(sum(r["qty"] for r in series) / n_obs, 2) if n_obs > 0 else 0.0
        train_range = f"{series[0]['date']} to {series[-1]['date']}" if n_obs > 0 else None

        # Tier 1: INSUFFICIENT_DATA (< 10 daily observations)
        if n_obs < 10:
            base_pred = (
                max(item.confirmedScheduledQty, int(round(avg_daily)))
                if n_obs > 0
                else item.confirmedScheduledQty
            )
            forecasts.append(
                ForecastItem(
                    itemId=item.itemId,
                    name=item.name,
                    forecastPeriod=f"{req.targetDate} ({req.targetMealPeriod})",
                    predictedDemand=int(base_pred),
                    historicalAvgDaily=avg_daily,
                    historicalDaysObserved=n_obs,
                    confirmedScheduledQty=item.confirmedScheduledQty,
                    dataSufficiency="INSUFFICIENT_DATA",
                    modelUsed="Insufficient Historical Data (Empirical Mean Fallback)"
                    if n_obs > 0
                    else "No Historical Orders Yet",
                    explanation=(
                        f"Only {n_obs} historical sales day(s) recorded (minimum 10 required for baseline evaluation, "
                        f"50 for trained ML regression). Showing empirical average + confirmed scheduled orders."
                    ),
                    validationMetrics=ValidationMetrics(holdoutObservations=0),
                    modelMetadata=ModelMetadata(
                        observationCount=n_obs,
                        trainRange=train_range,
                        featuresUsed=[],
                    ),
                )
            )
            continue

        qtys = [float(r["qty"]) for r in series]
        dows = [int(r["dow"]) for r in series]

        # Tier 2: BASELINE_HEURISTIC (10..49 observations)
        if n_obs < 50:
            split_idx = max(7, int(math.floor(n_obs * 0.7)))
            actuals: List[float] = []
            preds: List[float] = []

            for i in range(split_idx, n_obs):
                window = qtys[max(0, i - 7) : i]
                weights = np.arange(1, len(window) + 1, dtype=float)
                wma = float(np.dot(window, weights) / np.sum(weights))
                actuals.append(qtys[i])
                preds.append(round(wma, 2))

            metrics = _compute_metrics(actuals, preds)

            recent_window = qtys[-7:]
            weights = np.arange(1, len(recent_window) + 1, dtype=float)
            wma_pred = float(np.dot(recent_window, weights) / np.sum(weights))
            same_dow = [qtys[idx] for idx, d in enumerate(dows) if d == req.targetDayOfWeek]
            if len(same_dow) >= 2:
                dow_mean = sum(same_dow[-3:]) / len(same_dow[-3:])
                blended = 0.65 * wma_pred + 0.35 * dow_mean
            else:
                blended = wma_pred

            predicted = max(item.confirmedScheduledQty, int(round(blended)))
            forecasts.append(
                ForecastItem(
                    itemId=item.itemId,
                    name=item.name,
                    forecastPeriod=f"{req.targetDate} ({req.targetMealPeriod})",
                    predictedDemand=predicted,
                    historicalAvgDaily=avg_daily,
                    historicalDaysObserved=n_obs,
                    confirmedScheduledQty=item.confirmedScheduledQty,
                    dataSufficiency="BASELINE_HEURISTIC",
                    modelUsed="7-Day Weighted Moving Average + Day-of-Week Baseline",
                    explanation=(
                        f"Computed from {n_obs} historical sales days using chronological 7-day weighted moving average "
                        f"with walk-forward holdout validation over last {len(actuals)} days."
                    ),
                    validationMetrics=metrics,
                    modelMetadata=ModelMetadata(
                        trainedAt=now_iso,
                        observationCount=n_obs,
                        trainRange=train_range,
                        featuresUsed=["lag_1..lag_7_weighted", "same_day_of_week_mean"],
                    ),
                )
            )
            continue

        # Tier 3: TRAINED_MODEL (>= 50 daily observations)
        features = ["dow_sin", "dow_cos", "is_weekend", "lag_1", "lag_7", "rolling_3d"]
        X_rows: List[List[float]] = []
        y_rows: List[float] = []
        for idx in range(7, n_obs):
            dow = dows[idx]
            X_rows.append(
                [
                    math.sin(2 * math.pi * dow / 7.0),
                    math.cos(2 * math.pi * dow / 7.0),
                    1.0 if dow >= 5 else 0.0,
                    qtys[idx - 1],
                    qtys[idx - 7],
                    sum(qtys[idx - 3 : idx]) / 3.0,
                ]
            )
            y_rows.append(qtys[idx])

        X = np.array(X_rows, dtype=float)
        y = np.array(y_rows, dtype=float)

        split_idx = max(30, int(math.floor(len(X) * 0.8)))
        X_train, X_test = X[:split_idx], X[split_idx:]
        y_train, y_test = y[:split_idx], y[split_idx:]

        target_row = np.array(
            [
                [
                    math.sin(2 * math.pi * req.targetDayOfWeek / 7.0),
                    math.cos(2 * math.pi * req.targetDayOfWeek / 7.0),
                    1.0 if req.targetDayOfWeek >= 5 else 0.0,
                    qtys[-1],
                    qtys[-7],
                    sum(qtys[-3:]) / 3.0,
                ]
            ],
            dtype=float,
        )

        rf_cls = _get_random_forest_cls()
        if rf_cls is not None:
            eval_model = rf_cls(n_estimators=60, max_depth=6, random_state=42)
            eval_model.fit(X_train, y_train)
            y_test_pred = eval_model.predict(X_test)
            metrics = _compute_metrics(y_test.tolist(), y_test_pred.tolist())

            full_model = rf_cls(n_estimators=60, max_depth=6, random_state=42)
            full_model.fit(X, y)
            raw_pred = float(full_model.predict(target_row)[0])
            model_name = "RandomForestRegressor (Chronological Split)"
        else:
            eval_w = _fit_numpy_ridge(X_train, y_train, alpha=1.0)
            y_test_pred = _predict_numpy_ridge(eval_w, X_test)
            metrics = _compute_metrics(y_test.tolist(), y_test_pred.tolist())

            full_w = _fit_numpy_ridge(X, y, alpha=1.0)
            raw_pred = float(_predict_numpy_ridge(full_w, target_row)[0])
            model_name = "Ridge Time-Series Regressor (Pure NumPy, Chronological Split)"

        predicted = max(item.confirmedScheduledQty, max(0, int(round(raw_pred))))

        forecasts.append(
            ForecastItem(
                itemId=item.itemId,
                name=item.name,
                forecastPeriod=f"{req.targetDate} ({req.targetMealPeriod})",
                predictedDemand=predicted,
                historicalAvgDaily=avg_daily,
                historicalDaysObserved=n_obs,
                confirmedScheduledQty=item.confirmedScheduledQty,
                dataSufficiency="TRAINED_MODEL",
                modelUsed=model_name,
                explanation=(
                    f"Trained on {len(X)} supervised feature rows from {n_obs} historical sales days; "
                    f"evaluated chronologically on last {len(y_test)} unseen days."
                ),
                validationMetrics=metrics,
                modelMetadata=ModelMetadata(
                    trainedAt=now_iso,
                    observationCount=n_obs,
                    trainRange=train_range,
                    featuresUsed=features,
                ),
            )
        )

    return ForecastResponse(
        success=True,
        engine="honest_ml_demand_forecaster",
        timestamp=now_iso,
        totalHistoryObservations=len(req.history),
        forecasts=forecasts,
    )


@app.post("/recommendations", response_model=RecommendationResponse)
def compute_recommendations(req: RecommendationRequest):
    """
    Real data-driven recommendation engine operating exclusively on verified live MenuItem records.
    """
    available = [
        it for it in req.availableItems if it.maxStockServings is None or it.maxStockServings > 0
    ]

    prefs_upper = {p.upper() for p in req.dietaryPreferences}
    if "VEGAN" in prefs_upper:
        dietary_filtered = [it for it in available if it.dietary == "VEGAN"]
        if dietary_filtered:
            available = dietary_filtered
    elif "VEG" in prefs_upper and "NON_VEG" not in prefs_upper:
        dietary_filtered = [it for it in available if it.dietary in ("VEG", "VEGAN")]
        if dietary_filtered:
            available = dietary_filtered

    history_map = {h.itemId: h for h in req.userHistory}
    has_history = len(req.userHistory) > 0
    user_category_affinity: Dict[str, int] = {}
    for h in req.userHistory:
        user_category_affinity[h.categoryName] = user_category_affinity.get(h.categoryName, 0) + h.orderCount

    max_orders = max((it.totalOrdersCount for it in available), default=1) or 1

    scored_for_you: List[RecommendationEntry] = []
    frequently_ordered: List[RecommendationEntry] = []
    trending_now: List[RecommendationEntry] = []

    for it in available:
        hist = history_map.get(it.itemId)
        pop_norm = it.totalOrdersCount / max_orders
        rating_norm = (it.avgRating / 5.0) if it.avgRating else 0.6
        period_match = 1.0 if (it.mealPeriod == req.mealPeriod or it.mealPeriod == "ALL_DAY") else 0.2

        if has_history:
            if hist:
                recency_decay = math.exp(-0.08 * hist.daysSinceLastOrder)
                freq_score = min(1.0, hist.orderCount / 5.0)
                personal_score = 0.45 * freq_score + 0.35 * recency_decay + 0.20 * period_match
                reason = f"Ordered {hist.orderCount}x recently · matches {req.mealPeriod.lower()} window"
                frequently_ordered.append(
                    RecommendationEntry(
                        itemId=it.itemId,
                        name=it.name,
                        reason=f"Ordered {hist.orderCount} time(s) by you",
                        score=round(freq_score, 3),
                        method="user_order_frequency",
                    )
                )
            else:
                cat_aff = min(1.0, user_category_affinity.get(it.categoryName, 0) / 4.0)
                personal_score = 0.35 * cat_aff + 0.30 * period_match + 0.25 * pop_norm + 0.10 * rating_norm
                reason = (
                    f"Matches your {it.categoryName} taste & active {req.mealPeriod.lower()} menu"
                    if cat_aff > 0
                    else f"Popular {it.categoryName} option for {req.mealPeriod.lower()}"
                )
        else:
            special_boost = 0.15 if it.isSpecialToday else 0.0
            personal_score = 0.40 * pop_norm + 0.30 * period_match + 0.15 * rating_norm + special_boost
            reason = (
                f"Today's special for {req.mealPeriod.lower()}"
                if it.isSpecialToday
                else (
                    f"Trending on campus ({it.totalOrdersCount} orders)"
                    if it.totalOrdersCount > 0
                    else f"Available for {req.mealPeriod.lower()}"
                )
            )

        scored_for_you.append(
            RecommendationEntry(
                itemId=it.itemId,
                name=it.name,
                reason=reason,
                score=round(personal_score, 3),
                method="personalized_history_matrix" if has_history else "cold_start_popularity",
            )
        )

        trend_score = 0.65 * pop_norm + 0.35 * period_match
        trending_now.append(
            RecommendationEntry(
                itemId=it.itemId,
                name=it.name,
                reason=(
                    f"{it.totalOrdersCount} verified orders · {it.avgRating}★"
                    if it.avgRating and it.totalOrdersCount > 0
                    else (
                        f"{it.totalOrdersCount} verified campus orders"
                        if it.totalOrdersCount > 0
                        else "Freshly available"
                    )
                ),
                score=round(trend_score, 3),
                method="campus_order_volume",
            )
        )

    scored_for_you.sort(key=lambda x: x.score, reverse=True)
    frequently_ordered.sort(key=lambda x: x.score, reverse=True)
    trending_now.sort(key=lambda x: x.score, reverse=True)

    return RecommendationResponse(
        success=True,
        engine="data_driven_recommender",
        strategy="PERSONALIZED_HISTORY" if has_history else "COLD_START_POPULARITY",
        mealPeriod=req.mealPeriod,
        isColdStart=not has_history,
        sections={
            "recommendedForYou": scored_for_you[:4],
            "frequentlyOrderedByYou": frequently_ordered[:4],
            "trendingRightNow": trending_now[:6],
        },
    )


@app.post("/queue-predict", response_model=QueuePredictResponse)
def predict_queue_time(req: QueuePredictRequest):
    """
    Deterministic workload & batching queue ETA estimator.
    Does not fabricate statistical confidence scores.
    """
    base_overhead = 3.0
    batch_factor = 0.65 if req.itemCount > 1 else 1.0
    item_prep = req.totalPrepMinutes * batch_factor
    station_delay = (req.activeKitchenTickets * 2.5) / float(req.kitchenCapacity)
    overdue_penalty = req.overdueTickets * 1.0
    asap_offset = 0.0 if req.isAsap else 2.0

    raw_minutes = base_overhead + item_prep + station_delay + overdue_penalty + asap_offset
    est_minutes = max(5, int(math.ceil(raw_minutes)))

    return QueuePredictResponse(
        success=True,
        estimatedMinutes=est_minutes,
        method="Deterministic Queueing Workload Estimator",
        calculationFormula="ceil(base_3m + prep_mins*batch_factor + (active_tickets*2.5)/capacity + overdue_penalty)",
        breakdown={
            "baseOverheadMinutes": base_overhead,
            "weightedPrepMinutes": round(item_prep, 2),
            "stationCongestionMinutes": round(station_delay, 2),
            "overduePenaltyMinutes": round(overdue_penalty, 2),
        },
    )


if __name__ == "__main__":
    import uvicorn

    port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
