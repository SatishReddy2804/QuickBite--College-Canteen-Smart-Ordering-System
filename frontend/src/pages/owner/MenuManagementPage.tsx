import React, { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, Eye, EyeOff, CheckCircle2, AlertCircle, X, Sparkles } from 'lucide-react';
import { api } from '../../services/api.js';
import { MenuItem, Category } from '../../types/index.js';

export const MenuManagementPage: React.FC = () => {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    category: '',
    price: 50,
    variableCost: 20,
    image: '',
    prepTimeMinutes: 10,
    dietary: 'VEG',
    isSpecialToday: false,
    discountPercent: 0,
    inventoryTrackingMode: 'RECIPE_BASED' as 'RECIPE_BASED' | 'DIRECT_STOCK',
    directStockQuantity: 0,
  });

  const fetchData = async () => {
    try {
      setLoading(true);
      const [menuRes, catRes] = await Promise.all([
        api.getMenuItems({ includeSoldOut: 'true' }),
        api.getCategories(),
      ]);
      if (menuRes.success) setItems(menuRes.items);
      if (catRes.success) setCategories(catRes.categories);
    } catch (err) {
      console.error('Failed to load menu items', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleToggleSoldOut = async (item: MenuItem) => {
    try {
      const nextSoldOut = !item.isSoldOut;
      const res = await api.updateAvailability(item._id, { isSoldOut: nextSoldOut });
      if (res.success) {
        setItems((prev) =>
          prev.map((i) => (i._id === item._id ? { ...i, isSoldOut: nextSoldOut } : i))
        );
      }
    } catch (err) {
      console.error('Failed to toggle sold out', err);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name || !formData.category) return;

    try {
      const res = await api.createMenuItem(formData);
      if (res.success && res.item) {
        setItems((prev) => [res.item, ...prev]);
        setIsModalOpen(false);
        setFormData({
          name: '',
          description: '',
          category: '',
          price: 50,
          variableCost: 20,
          image: '',
          prepTimeMinutes: 10,
          dietary: 'VEG',
          isSpecialToday: false,
          discountPercent: 0,
          inventoryTrackingMode: 'RECIPE_BASED',
          directStockQuantity: 0,
        });
      }
    } catch (err) {
      console.error('Failed to create menu item', err);
    }
  };

  const handleDeleteItem = async (id: string) => {
    if (!confirm('Are you sure you want to archive this menu item?')) return;
    try {
      await api.deleteMenuItem(id);
      setItems((prev) => prev.filter((i) => i._id !== id));
    } catch (err) {
      console.error('Failed to delete item', err);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">Menu Catalog Management</h1>
          <p className="text-xs text-slate-500 mt-0.5">Instant menu synchronization, price adjustments, and live stock toggles</p>
        </div>

        <button
          onClick={() => setIsModalOpen(true)}
          className="px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-colors"
        >
          <Plus className="w-4 h-4 text-brand-lime" /> Add New Food Item
        </button>
      </div>

      {/* Menu Items Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Item Details</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Price & Cost</th>
                <th className="py-3 px-4">Gross Margin</th>
                <th className="py-3 px-4">Prep Time</th>
                <th className="py-3 px-4">Live Availability</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    Loading catalog...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400">
                    No menu items found.
                  </td>
                </tr>
              ) : (
                items.map((item) => {
                  const grossContrib = Math.round((item.price - item.variableCost) * 100) / 100;
                  const marginPct = item.price > 0 ? Math.round((grossContrib / item.price) * 1000) / 10 : 0;

                  return (
                    <tr key={item._id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={item.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=100&q=80'}
                            alt={item.name}
                            className="w-10 h-10 rounded-xl object-cover bg-slate-100 flex-shrink-0"
                          />
                          <div>
                            <span className="font-bold text-slate-900 block">{item.name}</span>
                            <span className="text-[10px] text-slate-400 font-medium">
                              {item.dietary} {item.isSpecialToday && '• Special'}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 font-semibold text-slate-700">
                        {typeof item.category === 'object' ? item.category.name : 'Dining'}
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-black text-slate-900">₹{item.price}</span>
                        <span className="text-[10px] text-slate-400 block">Cost: ₹{item.variableCost}</span>
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-bold text-brand-emerald">₹{grossContrib}</span>
                        <span className="text-[10px] text-slate-500 block">({marginPct}%)</span>
                      </td>

                      <td className="py-3 px-4 text-slate-700 font-medium">
                        {item.prepTimeMinutes} mins
                      </td>

                      <td className="py-3 px-4">
                        <button
                          onClick={() => handleToggleSoldOut(item)}
                          className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                            item.isSoldOut
                              ? 'bg-red-100 text-red-700 hover:bg-red-200'
                              : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                          }`}
                        >
                          {item.isSoldOut ? 'Sold Out' : 'Available'}
                        </button>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <button
                          onClick={() => handleDeleteItem(item._id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg transition-colors"
                          title="Archive Item"
                        >
                          <Trash2 className="w-4 h-4" />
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

      {/* Add Item Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-brand-navy flex items-center gap-2">
                <Plus className="w-5 h-5 text-brand-lime" /> Add Menu Item
              </h3>
              <button onClick={() => setIsModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleCreateItem} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Item Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Crispy Paneer Burger"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 font-medium"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Category</label>
                <select
                  required
                  value={formData.category}
                  onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 font-medium"
                >
                  <option value="">Select Category</option>
                  {categories.map((cat) => (
                    <option key={cat._id} value={cat._id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Selling Price (₹)</label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Variable Cost (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.variableCost}
                    onChange={(e) => setFormData({ ...formData, variableCost: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Prep Time (mins)</label>
                  <input
                    type="number"
                    min={1}
                    value={formData.prepTimeMinutes}
                    onChange={(e) => setFormData({ ...formData, prepTimeMinutes: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Dietary Tag</label>
                  <select
                    value={formData.dietary}
                    onChange={(e) => setFormData({ ...formData, dietary: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                  >
                    <option value="VEG">Vegetarian</option>
                    <option value="NON_VEG">Non-Vegetarian</option>
                    <option value="VEGAN">Vegan</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Image URL</label>
                <input
                  type="url"
                  placeholder="https://images.unsplash.com/..."
                  value={formData.image}
                  onChange={(e) => setFormData({ ...formData, image: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Stock Tracking</label>
                  <select
                    value={formData.inventoryTrackingMode}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        inventoryTrackingMode: e.target.value as 'RECIPE_BASED' | 'DIRECT_STOCK',
                      })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium bg-white"
                  >
                    <option value="RECIPE_BASED">Recipe-Based</option>
                    <option value="DIRECT_STOCK">Direct Item Stock</option>
                  </select>
                </div>

                {formData.inventoryTrackingMode === 'DIRECT_STOCK' && (
                  <div>
                    <label className="block font-bold text-slate-700 uppercase mb-1">Opening Units</label>
                    <input
                      type="number"
                      min={0}
                      value={formData.directStockQuantity}
                      onChange={(e) =>
                        setFormData({ ...formData, directStockQuantity: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 pt-2">
                <input
                  type="checkbox"
                  id="isSpecial"
                  checked={formData.isSpecialToday}
                  onChange={(e) => setFormData({ ...formData, isSpecialToday: e.target.checked })}
                  className="accent-brand-navy"
                />
                <label htmlFor="isSpecial" className="font-bold text-slate-700">
                  Feature as "Today's Special"
                </label>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white font-bold transition-colors mt-4"
              >
                Create & Broadcast Item
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
