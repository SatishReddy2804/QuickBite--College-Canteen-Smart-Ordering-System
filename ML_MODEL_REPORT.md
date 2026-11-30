# QUICKBITE — MACHINE LEARNING & INTELLIGENCE REPORT
**Service:** QuickBite Python ML Engine (FastAPI)  
**Location:** `/ml-service`

---

## 1. Principles of Algorithmic Honesty

To eliminate fake intelligence, hallucinated stats, and deceptive accuracy claims:
1. **No Pseudo-Random Generators:** All predictions are calculated through verifiable statistical or machine-learned algorithms.
2. **Explicit Data Sufficiency States:**
   - `INSUFFICIENT_DATA`: History < 10 recorded transactions. Transparent fallback to category popularity baselines.
   - `BASELINE_HEURISTIC`: 10–50 transactions. Uses 7-day chronologically weighted moving averages with day-of-week indexing.
   - `TRAINED_MODEL`: > 50 transactions. Uses Scikit-learn regressors (Random Forest / Gradient Boosting) with time-series cross-validation.
3. **Transparent Evaluation Metrics:**
   All models report true chronological validation metrics:
   - **MAE** (Mean Absolute Error): Average unit divergence between forecast and actual consumption.
   - **RMSE** (Root Mean Squared Error): Penalizes large under/over-preparation errors.
   - **MAPE** (Mean Absolute Percentage Error): Calculated exclusively when denominator > 0.

---

## 2. Models Architecture

### Model 1: Item Demand Forecasting
- **Target:** Number of units demanded per menu item for target meal periods (Breakfast, Lunch, Evening).
- **Features:**
  - `day_of_week` (0-6 cyclical encoding: sine and cosine).
  - `meal_period` (categorical one-hot: Breakfast, Lunch, Snacks, Evening).
  - `lag_7d_sales` (historical units sold 7 days ago).
  - `rolling_3d_avg` (average units sold past 3 days).
  - `is_special_today` (binary flag).
  - `price_point` (normalized float).
- **Fallback Strategy:** Exponential moving average weighted towards the same weekday over the preceding two weeks.

### Model 2: Smart Picks (Personalized Recommendation Engine)
- **Hybrid Scoring Matrix:**
  - **Content-Based Similarity (40%):** Cosine similarity across item vectors (dietary type, spice level, category, price tier).
  - **User History Frequency (35%):** Prior order count and recency decay ($e^{-\lambda t}$).
  - **Meal-Period Affinity (25%):** Alignment of item category with current time-of-day (e.g. coffee/poha in morning; thali/rice at lunch).
- **Cold-Start Handling:** For newly registered customers without prior orders, the system falls back to trending items with highest ratings and verified positive repeat rate in the current meal period.

### Model 3: Dynamic Queue ETA Prediction
- **Formula:**
  $$\text{ETA} = T_{\text{base}} + \sum_{i \in \text{Items}} (\text{prep\_time}_i \times \text{qty}_i \times \mu) + (\text{ActiveTickets} \times \omega) / \text{KitchenCapacity}$$
  where $\mu$ is the batching discount factor (0.65 for duplicate items prepared simultaneously) and $\omega$ is the station queue penalty factor.
