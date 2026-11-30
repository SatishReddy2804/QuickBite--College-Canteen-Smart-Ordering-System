from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any, Literal


class ValidationMetrics(BaseModel):
    mae: Optional[float] = None
    rmse: Optional[float] = None
    mape: Optional[str] = None
    holdoutObservations: int = 0


class ModelMetadata(BaseModel):
    trainedAt: Optional[str] = None
    observationCount: int = 0
    trainRange: Optional[str] = None
    featuresUsed: List[str] = []


class MenuItemForecastInput(BaseModel):
    itemId: str
    name: str
    price: float = 0.0
    categoryName: str = "General"
    mealPeriod: str = "ALL_DAY"
    isSpecialToday: bool = False
    confirmedScheduledQty: int = 0
    maxStockServings: Optional[int] = None


class SalesHistoryObservation(BaseModel):
    date: str  # YYYY-MM-DD
    dayOfWeek: int = Field(ge=0, le=6)
    itemId: str
    qtySold: int = Field(ge=0)
    mealPeriod: Optional[str] = None


class ForecastRequest(BaseModel):
    targetDate: str
    targetDayOfWeek: int = Field(ge=0, le=6)
    targetMealPeriod: Optional[str] = "ALL_DAY"
    items: List[MenuItemForecastInput]
    history: List[SalesHistoryObservation]


class ForecastItem(BaseModel):
    itemId: str
    name: str
    forecastPeriod: str
    predictedDemand: int
    historicalAvgDaily: float
    historicalDaysObserved: int
    confirmedScheduledQty: int
    dataSufficiency: Literal["INSUFFICIENT_DATA", "BASELINE_HEURISTIC", "TRAINED_MODEL"]
    modelUsed: str
    explanation: str
    validationMetrics: ValidationMetrics
    modelMetadata: ModelMetadata


class ForecastResponse(BaseModel):
    success: bool
    engine: str
    timestamp: str
    totalHistoryObservations: int
    forecasts: List[ForecastItem]


class AvailableMenuItemInput(BaseModel):
    itemId: str
    name: str
    categoryName: str = "General"
    mealPeriod: str = "ALL_DAY"
    dietary: str = "VEG"
    price: float
    isSpecialToday: bool = False
    avgRating: Optional[float] = None
    reviewCount: int = 0
    totalOrdersCount: int = 0
    maxStockServings: Optional[int] = None


class UserHistoryItemInput(BaseModel):
    itemId: str
    categoryName: str = "General"
    orderCount: int = Field(ge=0)
    totalQty: int = Field(ge=0)
    daysSinceLastOrder: float = Field(ge=0)


class RecommendationRequest(BaseModel):
    userId: Optional[str] = None
    mealPeriod: str = "LUNCH"
    dietaryPreferences: List[str] = []
    favoriteCategories: List[str] = []
    availableItems: List[AvailableMenuItemInput]
    userHistory: List[UserHistoryItemInput] = []


class RecommendationEntry(BaseModel):
    itemId: str
    name: str
    reason: str
    score: float
    method: str


class RecommendationResponse(BaseModel):
    success: bool
    engine: str
    strategy: Literal["PERSONALIZED_HISTORY", "COLD_START_POPULARITY"]
    mealPeriod: str
    isColdStart: bool
    sections: Dict[str, List[RecommendationEntry]]


class QueuePredictRequest(BaseModel):
    itemCount: int = Field(ge=1)
    totalPrepMinutes: float = Field(ge=0)
    activeKitchenTickets: int = Field(ge=0)
    kitchenCapacity: int = Field(default=4, ge=1)
    overdueTickets: int = Field(default=0, ge=0)
    isAsap: bool = True


class QueuePredictResponse(BaseModel):
    success: bool
    estimatedMinutes: int
    method: str
    calculationFormula: str
    breakdown: Dict[str, float]
