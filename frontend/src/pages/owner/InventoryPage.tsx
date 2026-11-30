import React, { useState, useEffect } from 'react';
import { Boxes, AlertTriangle, Plus, CheckCircle2, RefreshCw, X, BookOpen } from 'lucide-react';
import { api } from '../../services/api.js';
import { InventoryItem } from '../../types/index.js';

export const InventoryPage: React.FC = () => {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<'STOCK' | 'RECIPES'>('STOCK');

  // Restock modal
  const [restockItem, setRestockItem] = useState<InventoryItem | null>(null);
  const [addedQty, setAddedQty] = useState<number>(10);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [invRes, recRes] = await Promise.all([
        api.getInventory(),
        api.getRecipes(),
      ]);

      if (invRes.success) setInventory(invRes.inventory);
      if (recRes?.success) setRecipes(recRes.recipes);
    } catch (err) {
      console.error('Failed to load inventory', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockItem) return;

    try {
      const newQty = restockItem.availableQty + Number(addedQty);
      const res = await api.updateInventory(restockItem._id, { availableQty: newQty });
      if (res.success && res.item) {
        setInventory((prev) =>
          prev.map((i) => (i._id === restockItem._id ? res.item : i))
        );
        setRestockItem(null);
        setAddedQty(10);
      }
    } catch (err) {
      console.error('Failed to restock item', err);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">Inventory & Recipe Architecture</h1>
          <p className="text-xs text-slate-500 mt-0.5">Automated stock deductions, ingredient cost tracking, and threshold alerts</p>
        </div>

        <div className="flex items-center gap-1.5 bg-white p-1 rounded-2xl border border-slate-200 text-xs font-bold">
          <button
            onClick={() => setActiveTab('STOCK')}
            className={`px-3.5 py-1.5 rounded-xl transition-all ${
              activeTab === 'STOCK' ? 'bg-brand-navy text-white shadow-xs' : 'text-slate-600 hover:text-brand-navy'
            }`}
          >
            Raw Materials ({inventory.length})
          </button>
          <button
            onClick={() => setActiveTab('RECIPES')}
            className={`px-3.5 py-1.5 rounded-xl transition-all ${
              activeTab === 'RECIPES' ? 'bg-brand-navy text-white shadow-xs' : 'text-slate-600 hover:text-brand-navy'
            }`}
          >
            Recipe Mappings ({recipes.length})
          </button>
        </div>
      </div>

      {activeTab === 'STOCK' ? (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Ingredient Name</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Available Stock</th>
                  <th className="py-3 px-4">Unit Cost</th>
                  <th className="py-3 px-4">Reorder Threshold</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Restock Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-slate-400">
                      Loading stock items...
                    </td>
                  </tr>
                ) : inventory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-slate-400">
                      No inventory records found.
                    </td>
                  </tr>
                ) : (
                  inventory.map((item) => {
                    const isLow = item.availableQty <= item.reorderThreshold;

                    return (
                      <tr key={item._id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3.5 px-4 font-bold text-slate-900">{item.name}</td>
                        <td className="py-3.5 px-4 font-semibold text-slate-600">{item.category}</td>
                        <td className="py-3.5 px-4">
                          <span className="font-black text-sm text-brand-navy">{item.availableQty}</span>{' '}
                          <span className="text-[10px] text-slate-400 uppercase">{item.unit}</span>
                        </td>
                        <td className="py-3.5 px-4 font-bold text-slate-700">₹{item.costPerUnit}</td>
                        <td className="py-3.5 px-4 text-slate-600 font-medium">
                          {item.reorderThreshold} {item.unit}
                        </td>
                        <td className="py-3.5 px-4">
                          {isLow ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-0.5 rounded-full">
                              <AlertTriangle className="w-3 h-3 text-red-600" /> Low Stock
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Healthy
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            onClick={() => setRestockItem(item)}
                            className="px-3 py-1 rounded-xl bg-slate-100 hover:bg-brand-navy hover:text-white text-slate-700 font-bold transition-colors"
                          >
                            + Restock
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {recipes.map((rec) => (
            <div key={rec._id} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <h3 className="font-extrabold text-sm text-slate-900 mb-3 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-brand-emerald" />
                {rec.menuItemId?.name || 'Recipe'}
              </h3>
              <div className="space-y-1.5 text-xs text-slate-600 divide-y divide-slate-100">
                {rec.ingredients?.map((ing: any, iIdx: number) => (
                  <div key={iIdx} className="pt-1.5 flex justify-between">
                    <span>{ing.name}</span>
                    <span className="font-bold text-slate-900">
                      {ing.requiredQty} {ing.unit}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Restock Modal */}
      {restockItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base text-brand-navy flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-brand-emerald" /> Restock Ingredient
              </h3>
              <button onClick={() => setRestockItem(null)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 text-xs mb-4">
              <span className="font-bold text-slate-800">{restockItem.name}</span>
              <p className="text-slate-500">
                Current: {restockItem.availableQty} {restockItem.unit}
              </p>
            </div>

            <form onSubmit={handleRestockSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Add Quantity ({restockItem.unit})
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  value={addedQty}
                  onChange={(e) => setAddedQty(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-sm"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white font-bold transition-colors"
              >
                Confirm Restock (+{addedQty} {restockItem.unit})
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
