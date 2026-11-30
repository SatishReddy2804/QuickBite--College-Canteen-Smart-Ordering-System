import React, { useState, useEffect } from 'react';
import { Sparkles, Calendar, Clock, ArrowUpRight, Check, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/api.js';

export const AiPlannerPage: React.FC = () => {
  const [plannerData, setPlannerData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchPlanner = async () => {
      try {
        setLoading(true);
        const res = await api.getPlanner();
        if (res.success) {
          setPlannerData(res);
        }
      } catch (err) {
        console.error('Failed to load preparation planner', err);
      } finally {
        setLoading(false);
      }
    };
    fetchPlanner();
  }, []);

  const suggestions = plannerData?.suggestions || [];
  const timeline = plannerData?.timeline || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-lime/10 border border-brand-lime/30 text-brand-emerald text-xs font-bold mb-2">
            <Sparkles className="w-3.5 h-3.5 text-brand-emerald" /> QuickBite Business Advisor
          </span>
          <h1 className="text-2xl font-extrabold text-brand-navy">What Should I Prepare Today?</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            AI-driven kitchen prep targets balancing forecasted student rush and gross contribution margins
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700">
          <Calendar className="w-4 h-4 text-brand-navy" />
          <span>Active Period: <strong className="text-brand-emerald uppercase">{plannerData?.currentPeriod || 'LUNCH'}</strong></span>
        </div>
      </div>

      {/* Suggested Prep Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-extrabold text-sm text-slate-900">
            Recommended Batch Quantities & Gross Margin Target
          </h3>
          <span className="text-xs text-slate-500">Based on recent campus demand patterns</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Menu Item</th>
                <th className="py-3 px-4">Forecast Demand</th>
                <th className="py-3 px-4">Current Buffer</th>
                <th className="py-3 px-4 font-black text-brand-navy">Recommended Prep</th>
                <th className="py-3 px-4">Unit Margin</th>
                <th className="py-3 px-4">Confidence</th>
                <th className="py-3 px-4 text-right">Action Directive</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    Running prep optimizer...
                  </td>
                </tr>
              ) : (
                suggestions.map((item: any, idx: number) => {
                  const isHighPriority = item.recommendationAction === 'PREPARE_HIGH_PRIORITY';

                  return (
                    <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-slate-900">{item.name}</td>
                      <td className="py-3.5 px-4 text-slate-700">{item.expectedDemand} units</td>
                      <td className="py-3.5 px-4 text-slate-500">{item.currentStock} units</td>
                      <td className="py-3.5 px-4">
                        <span className="w-10 h-7 rounded-lg bg-brand-navy text-white font-black text-xs inline-flex items-center justify-center">
                          +{item.recommendedPreparation}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-bold text-brand-emerald">₹{item.grossContribution}</span>{' '}
                        <span className="text-[10px] text-slate-400">({Math.round((item.grossContribution / item.price) * 100)}%)</span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                          {item.confidence}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase ${
                            isHighPriority
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {isHighPriority ? 'High Margin Rush' : 'Maintain Level'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Actionable Kitchen Preparation Timeline */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs">
        <h3 className="font-extrabold text-sm text-slate-900 mb-4 flex items-center gap-2">
          <Clock className="w-4 h-4 text-brand-navy" /> Kitchen Operational Timeline
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {timeline.map((t: any, idx: number) => (
            <div key={idx} className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70">
              <span className="font-black text-xs text-brand-navy block mb-1">{t.time}</span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-brand-emerald bg-emerald-50 px-2 py-0.5 rounded inline-block mb-2">
                {t.period}
              </span>
              <p className="text-xs text-slate-600 leading-relaxed font-medium">{t.activity}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
