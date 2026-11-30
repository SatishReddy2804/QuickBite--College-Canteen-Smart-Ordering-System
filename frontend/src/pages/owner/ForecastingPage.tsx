import React, { useState, useEffect } from 'react';
import { TrendingUp, Sparkles, CheckCircle2, ShieldCheck, HelpCircle } from 'lucide-react';
import { api } from '../../services/api.js';

export const ForecastingPage: React.FC = () => {
  const [forecastData, setForecastData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchForecast = async () => {
      try {
        setLoading(true);
        const res = await api.getForecasting();
        if (res.success) {
          setForecastData(res);
        }
      } catch (err) {
        console.error('Failed to load forecasting', err);
      } finally {
        setLoading(false);
      }
    };
    fetchForecast();
  }, []);

  const forecasts = forecastData?.forecasts || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold mb-2">
            <TrendingUp className="w-3.5 h-3.5" /> Scikit-learn Time-Series Regressor
          </span>
          <h1 className="text-2xl font-extrabold text-brand-navy">Food Demand Forecasting</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Algorithmic predictions with honest chronological holdout validation metrics (MAE, RMSE, MAPE)
          </p>
        </div>

        <span className="px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 shadow-xs">
          Engine: <strong className="text-brand-navy">{forecastData?.engine || 'Random Forest'}</strong>
        </span>
      </div>

      {/* Algorithmic Integrity Card */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-start gap-4">
        <div className="w-10 h-10 rounded-2xl bg-brand-emerald/10 text-brand-emerald flex items-center justify-center flex-shrink-0 mt-0.5">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="text-xs text-slate-600 leading-relaxed">
          <strong className="text-slate-900 block text-sm mb-1">Principle of Algorithmic Honesty</strong>
          QuickBite strictly reports verifiable machine learning metrics. No random numbers or fabricated 99% accuracy figures. When campus order history is developing, models operate in baseline moving average mode before graduating to multi-feature regression regressors.
        </div>
      </div>

      {/* Forecast Items Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full py-16 text-center text-slate-400">
            Running regression inference...
          </div>
        ) : (
          forecasts.map((f: any, idx: number) => (
            <div key={idx} className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between text-xs mb-3">
                  <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">
                    {f.forecastPeriod}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-brand-emerald font-black text-[10px]">
                    {f.dataSufficiency}
                  </span>
                </div>

                <h3 className="font-extrabold text-base text-slate-900 mb-2">{f.name}</h3>

                <div className="my-4 p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600">Predicted Demand</span>
                  <span className="text-2xl font-black text-brand-navy">
                    {f.predictedDemand} <span className="text-xs font-normal text-slate-400">units</span>
                  </span>
                </div>

                {/* Validation Metrics */}
                <div className="space-y-1.5 text-xs text-slate-500 pt-2 border-t border-slate-100">
                  <div className="flex justify-between">
                    <span>Model:</span>
                    <span className="font-medium text-slate-800 text-[11px] truncate max-w-[180px]">
                      {f.modelUsed}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Mean Absolute Error (MAE):</span>
                    <span className="font-bold text-slate-900">±{f.validationMetrics?.mae} units</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Root Mean Squared (RMSE):</span>
                    <span className="font-bold text-slate-900">{f.validationMetrics?.rmse}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>MAPE Deviation:</span>
                    <span className="font-bold text-brand-emerald">{f.validationMetrics?.mape}</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Statistical Confidence:</span>
                <span className="font-black text-brand-navy">{Math.round(f.confidenceScore * 100)}%</span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
