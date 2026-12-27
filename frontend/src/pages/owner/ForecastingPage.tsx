import React, { useState, useEffect } from 'react';
import { TrendingUp, ShieldCheck, AlertCircle } from 'lucide-react';
import { api } from '../../services/api.js';

const formatFiniteMetric = (value: unknown, prefix = '', suffix = ''): string => {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'N/A';
  }
  return `${prefix}${value}${suffix}`;
};

const getHonestConfidence = (forecast: any): { label: string; tone: string } => {
  const sufficiency = String(forecast?.dataSufficiency || '').toUpperCase();
  const holdout = forecast?.validationMetrics?.holdoutObservations;
  const days = forecast?.historicalDaysObserved ?? 0;

  if (sufficiency === 'INSUFFICIENT_DATA' || days < 3) {
    return { label: 'INSUFFICIENT DATA', tone: 'bg-amber-50 text-amber-800 border-amber-200' };
  }
  if (sufficiency === 'TRAINED_MODEL' && typeof holdout === 'number' && holdout >= 14) {
    return { label: 'HIGH CONFIDENCE', tone: 'bg-emerald-50 text-emerald-800 border-emerald-200' };
  }
  if (days >= 10 && typeof holdout === 'number' && holdout >= 5) {
    return { label: 'MODERATE CONFIDENCE', tone: 'bg-blue-50 text-blue-800 border-blue-200' };
  }
  return { label: 'LOW CONFIDENCE', tone: 'bg-slate-100 text-slate-700 border-slate-200' };
};

export const ForecastingPage: React.FC = () => {
  const [forecastData, setForecastData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchForecast = async () => {
      try {
        setLoading(true);
        setError(null);
        const res = await api.getForecasting();
        if (res.success) {
          setForecastData(res);
        } else {
          setError(res.error || 'Failed to load forecasting data');
        }
      } catch (err: any) {
        setError(err.message || 'Failed to load forecasting');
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
          Engine: <strong className="text-brand-navy">{forecastData?.engine || 'Loading'}</strong>
        </span>
      </div>

      {/* Algorithmic Integrity Card */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-start gap-4">
        <div className="w-10 h-10 rounded-2xl bg-brand-emerald/10 text-brand-emerald flex items-center justify-center flex-shrink-0 mt-0.5">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="text-xs text-slate-600 leading-relaxed">
          <strong className="text-slate-900 block text-sm mb-1">Principle of Algorithmic Honesty</strong>
          QuickBite strictly reports verifiable machine learning metrics. No random numbers or fabricated accuracy percentages. When campus order history is developing or the ML service is offline, models operate in empirical baseline mode and report <strong>N/A</strong> for unvalidated error metrics.
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Forecast Items Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full py-16 text-center text-slate-400">
            Running regression inference...
          </div>
        ) : forecasts.length === 0 ? (
          <div className="col-span-full py-16 text-center text-slate-400 bg-white rounded-3xl border border-slate-200">
            No menu items available for demand forecasting yet.
          </div>
        ) : (
          forecasts.map((f: any, idx: number) => {
            const predicted =
              typeof f.predictedDemand === 'number' && Number.isFinite(f.predictedDemand)
                ? f.predictedDemand
                : 0;
            const maeDisplay = formatFiniteMetric(f.validationMetrics?.mae, '±', ' units');
            const rmseDisplay = formatFiniteMetric(f.validationMetrics?.rmse, '', ' units');
            const rawMape = f.validationMetrics?.mape;
            const mapeDisplay =
              typeof rawMape === 'number' && Number.isFinite(rawMape)
                ? `${rawMape}%`
                : typeof rawMape === 'string' && rawMape.trim() && !rawMape.includes('NaN')
                ? rawMape
                : 'N/A';

            const conf = getHonestConfidence(f);

            return (
              <div
                key={f.itemId || idx}
                className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between text-xs mb-3 gap-2">
                    <span className="font-bold text-slate-500 uppercase tracking-wider text-[10px]">
                      {f.forecastPeriod}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-brand-emerald font-black text-[10px]">
                      {f.dataSufficiency || 'INSUFFICIENT_DATA'}
                    </span>
                  </div>

                  <h3 className="font-extrabold text-base text-slate-900 mb-2">{f.name}</h3>

                  <div className="my-4 p-4 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">Predicted Demand</span>
                    <span className="text-2xl font-black text-brand-navy">
                      {predicted} <span className="text-xs font-normal text-slate-400">units</span>
                    </span>
                  </div>

                  {/* Validation Metrics */}
                  <div className="space-y-1.5 text-xs text-slate-500 pt-2 border-t border-slate-100">
                    <div className="flex justify-between gap-2">
                      <span>Model:</span>
                      <span className="font-medium text-slate-800 text-[11px] truncate max-w-[180px]" title={f.modelUsed}>
                        {f.modelUsed || 'Empirical Baseline'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Mean Absolute Error (MAE):</span>
                      <span className="font-bold text-slate-900">{maeDisplay}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Root Mean Squared (RMSE):</span>
                      <span className="font-bold text-slate-900">{rmseDisplay}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>MAPE Deviation:</span>
                      <span className="font-bold text-brand-emerald">{mapeDisplay}</span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Confidence Level:</span>
                  <span className={`px-2 py-0.5 rounded-md border font-black text-[10px] ${conf.tone}`}>
                    {conf.label}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
