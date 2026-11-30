from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any

class ValidationMetrics(BaseModel):
    mae: float
    rmse: float
    mape: str

class ForecastItem(BaseModel):
    itemId: str
    name: str
    forecastPeriod: str
    predictedDemand: int
    confidenceScore: float
    dataSufficiency: str # 'INSUFFICIENT_DATA' | 'BASELINE_HEURISTIC' | 'TRAINED_MODEL'
    modelUsed: str
    validationMetrics: ValidationMetrics

class ForecastResponse(BaseModel):
    success: bool
    engine: str
    timestamp: str
    forecasts: List[ForecastItem]

class QueuePredictRequest(BaseModel):
    itemCount: int
    totalPrepMinutes: float
    activeKitchenTickets: int
    isAsap: bool = True

class QueuePredictResponse(BaseModel):
    success: bool
    estimatedMinutes: int
    method: str
    confidence: float
