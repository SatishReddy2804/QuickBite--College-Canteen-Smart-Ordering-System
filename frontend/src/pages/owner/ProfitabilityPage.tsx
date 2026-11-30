import React, { useState, useEffect } from 'react';
import { DollarSign, AlertTriangle, TrendingUp, HelpCircle } from 'lucide-react';
import { api } from '../../services/api.js';

export const ProfitabilityPage: React.FC = () => {
  const [profitData, setProfitData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchProfit = async () => {
      try {
        setLoading(true);
        const res = await api.getProfitability();
        if (res.success) {
          setProfitData(res);
        }
      } catch (err) {
        console.error('Failed to load profitability', err);
      } finally {
        setLoading(false);
      }
    };
    fetchProfit();
  }, []);

  const allItems = profitData?.allItems || [];
  const lowMarginWarnings = profitData?.lowMarginWarnings || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">Profitability & Margin Intelligence</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Unit economics: selling price, ingredient variable costs, and gross contribution analysis
          </p>
        </div>
      </div>

      {/* Accounting Clarification Banner */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs text-xs text-slate-600 leading-relaxed flex items-start gap-3">
        <HelpCircle className="w-5 h-5 text-brand-navy flex-shrink-0 mt-0.5" />
        <div>
          <strong className="text-slate-900 block text-sm mb-0.5">Commercial Unit Economics Standard</strong>
          <span className="font-semibold text-brand-navy">Gross Contribution</span> = Selling Price − (Ingredient + Direct Variable Costs). True Net Profit is computed exclusively after factoring operating overheads, staff wages, and campus facility rental.
        </div>
      </div>

      {/* Low Margin Warning Alert */}
      {lowMarginWarnings.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0" />
          <div>
            <strong>Low-Margin Advisory:</strong> {lowMarginWarnings.length} menu items operate with gross margins below 35%. Review ingredient procurement costs or adjust menu pricing.
          </div>
        </div>
      )}

      {/* Profitability Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Menu Item</th>
                <th className="py-3 px-4">Selling Price</th>
                <th className="py-3 px-4">Variable Cost</th>
                <th className="py-3 px-4">Gross Contribution</th>
                <th className="py-3 px-4">Margin %</th>
                <th className="py-3 px-4 text-right">Health Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-400">
                    Computing unit economics...
                  </td>
                </tr>
              ) : (
                allItems.map((it: any) => (
                  <tr key={it.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4 font-bold text-slate-900">{it.name}</td>
                    <td className="py-3.5 px-4 font-bold text-slate-900">₹{it.sellingPrice}</td>
                    <td className="py-3.5 px-4 text-slate-500">₹{it.variableCost}</td>
                    <td className="py-3.5 px-4 font-extrabold text-brand-emerald">₹{it.grossContribution}</td>
                    <td className="py-3.5 px-4 font-black text-brand-navy">{it.marginPercent}%</td>
                    <td className="py-3.5 px-4 text-right">
                      {it.isLowMargin ? (
                        <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px] uppercase">
                          Low Margin Alert
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] uppercase">
                          Healthy Margin
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
