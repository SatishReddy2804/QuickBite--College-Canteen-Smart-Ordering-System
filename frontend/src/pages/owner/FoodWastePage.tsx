import React, { useState, useEffect } from 'react';
import { Trash2, AlertCircle, Plus, X, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/api.js';

export const FoodWastePage: React.FC = () => {
  const [wasteData, setWasteData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    mealPeriod: 'LUNCH',
    itemName: '',
    preparedQty: 20,
    soldQty: 18,
    wastedQty: 2,
    reason: 'UNSOLD_END_OF_DAY',
    estimatedCost: 35,
  });

  const fetchWaste = async () => {
    try {
      setLoading(true);
      const res = await api.getWasteRecords();
      if (res.success) {
        setWasteData(res);
      }
    } catch (err) {
      console.error('Failed to load waste records', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWaste();
  }, []);

  const handleCreateRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.itemName) return;

    try {
      const res = await api.logWasteRecord(formData);
      if (res.success && res.record) {
        setWasteData((prev: any) => ({
          ...prev,
          totalLossCost: (prev?.totalLossCost || 0) + res.record.estimatedCost,
          records: [res.record, ...(prev?.records || [])],
        }));
        setIsModalOpen(false);
      }
    } catch (err) {
      console.error('Failed to log waste', err);
    }
  };

  const records = wasteData?.records || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">Food Waste & Loss Optimization</h1>
          <p className="text-xs text-slate-500 mt-0.5">Track spoiled, overcooked, and unsold meal portions to adjust batch sizes</p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4 text-brand-lime" /> Log Waste Incident
        </button>
      </div>

      {/* KPI Loss Card */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs flex items-center justify-between">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
            Total Recorded Waste Loss
          </span>
          <span className="text-2xl font-black text-red-600">
            ₹{wasteData?.totalLossCost ?? '0.00'}
          </span>
        </div>
        <p className="text-xs text-slate-500 max-w-sm text-right leading-relaxed">
          Logged waste records feed directly into QuickBite's forecasting engine to prevent recurring over-preparation.
        </p>
      </div>

      {/* Records Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Date & Meal Period</th>
                <th className="py-3 px-4">Item Name</th>
                <th className="py-3 px-4">Prepared</th>
                <th className="py-3 px-4">Sold</th>
                <th className="py-3 px-4">Wasted Units</th>
                <th className="py-3 px-4">Reason</th>
                <th className="py-3 px-4 text-right">Estimated Loss</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    Loading waste records...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    No waste incidents logged. Outstanding kitchen efficiency!
                  </td>
                </tr>
              ) : (
                records.map((r: any, idx: number) => (
                  <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-4">
                      <span className="font-bold text-slate-900 block">{r.date}</span>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold">{r.mealPeriod}</span>
                    </td>
                    <td className="py-3.5 px-4 font-bold text-slate-800">{r.itemName}</td>
                    <td className="py-3.5 px-4 text-slate-600">{r.preparedQty}</td>
                    <td className="py-3.5 px-4 text-slate-600">{r.soldQty}</td>
                    <td className="py-3.5 px-4">
                      <span className="font-black text-red-600 bg-red-50 px-2 py-0.5 rounded">
                        {r.wastedQty} units
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-slate-600">
                      {r.reason.replace(/_/g, ' ')}
                    </td>
                    <td className="py-3.5 px-4 text-right font-black text-red-600">
                      ₹{r.estimatedCost}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Log Waste Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base text-brand-navy flex items-center gap-2">
                <Trash2 className="w-5 h-5 text-red-500" /> Log Waste Incident
              </h3>
              <button onClick={() => setIsModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleCreateRecord} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Item Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Masala Dosa Batter"
                  value={formData.itemName}
                  onChange={(e) => setFormData({ ...formData, itemName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Wasted Units</label>
                  <input
                    type="number"
                    min={1}
                    value={formData.wastedQty}
                    onChange={(e) => setFormData({ ...formData, wastedQty: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Estimated Loss (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.estimatedCost}
                    onChange={(e) => setFormData({ ...formData, estimatedCost: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Reason</label>
                <select
                  value={formData.reason}
                  onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                >
                  <option value="UNSOLD_END_OF_DAY">Unsold End of Day</option>
                  <option value="EXPIRED">Ingredient Expired</option>
                  <option value="OVERCOOKED">Burnt / Overcooked</option>
                  <option value="DROPPED">Accidental Spill / Dropped</option>
                </select>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-brand-navy text-white font-bold hover:bg-brand-midnight transition-colors"
              >
                Save Waste Record
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
