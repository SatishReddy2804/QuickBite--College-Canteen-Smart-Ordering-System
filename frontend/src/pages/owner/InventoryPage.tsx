import React, { useState, useEffect, useMemo } from 'react';
import {
  Boxes,
  AlertTriangle,
  Plus,
  CheckCircle2,
  RefreshCw,
  X,
  BookOpen,
  Search,
  Edit2,
  Trash2,
  History,
  ShoppingCart,
  IndianRupee,
  Target,
  Download,
  SlidersHorizontal,
} from 'lucide-react';
import { api } from '../../services/api.js';
import { InventoryItem, MenuItem } from '../../types/index.js';

const INVENTORY_UNITS = ['KG', 'GRAMS', 'LITERS', 'ML', 'PIECES', 'PACKS'] as const;
type InventoryUnit = (typeof INVENTORY_UNITS)[number];

interface RecipeRow {
  ingredientId: string;
  requiredQty: string;
}

export const InventoryPage: React.FC = () => {
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [recipes, setRecipes] = useState<any[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [reorderSuggestions, setReorderSuggestions] = useState<any[]>([]);
  const [targetData, setTargetData] = useState<any>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<
    'STOCK' | 'RECIPES' | 'MOVEMENTS' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'YOUR_TARGET'
  >('STOCK');

  // Toast feedback
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Filters for Raw Materials
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'LOW' | 'HEALTHY'>('ALL');
  const [movementTypeFilter, setMovementTypeFilter] = useState('ALL');

  // Add / Edit Raw Material Modal
  const [materialModalOpen, setMaterialModalOpen] = useState(false);
  const [editingMaterial, setEditingMaterial] = useState<InventoryItem | null>(null);
  const [materialForm, setMaterialForm] = useState({
    name: '',
    category: 'GENERAL',
    availableQty: '0',
    unit: 'PIECES' as InventoryUnit,
    costPerUnit: '0',
    reorderThreshold: '10',
    supplierInfo: '',
  });
  const [materialSubmitting, setMaterialSubmitting] = useState(false);
  const [materialError, setMaterialError] = useState<string | null>(null);

  // Atomic Add Stock Modal
  const [restockItem, setRestockItem] = useState<InventoryItem | null>(null);
  const [addedQty, setAddedQty] = useState<string>('10');
  const [restockReason, setRestockReason] = useState<string>('Supplier stock replenishment');
  const [restockSubmitting, setRestockSubmitting] = useState(false);
  const [restockError, setRestockError] = useState<string | null>(null);

  // Stock Adjustment Modal (increase or decrease with mandatory reason)
  const [adjustItem, setAdjustItem] = useState<InventoryItem | null>(null);
  const [adjustDirection, setAdjustDirection] = useState<'INCREASE' | 'DECREASE'>('DECREASE');
  const [adjustQty, setAdjustQty] = useState<string>('1');
  const [adjustReason, setAdjustReason] = useState<string>('');
  const [adjustSubmitting, setAdjustSubmitting] = useState(false);
  const [adjustError, setAdjustError] = useState<string | null>(null);

  // Create / Edit Recipe Modal
  const [recipeModalOpen, setRecipeModalOpen] = useState(false);
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const [selectedMenuItemId, setSelectedMenuItemId] = useState<string>('');
  const [recipeRows, setRecipeRows] = useState<RecipeRow[]>([{ ingredientId: '', requiredQty: '1' }]);
  const [recipeSubmitting, setRecipeSubmitting] = useState(false);
  const [recipeError, setRecipeError] = useState<string | null>(null);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [invRes, recRes, menuRes, movRes, reoRes, targetRes] = await Promise.all([
        api.getInventory(),
        api.getRecipes(),
        api.getMenuItems({ includeSoldOut: 'true' }),
        api.getInventoryMovements(),
        api.getReorderSuggestions(),
        api.getYourTargetForecast().catch(() => null),
      ]);

      if (!invRes.success) {
        throw new Error(invRes.error || 'Failed to load inventory');
      }

      setInventory(invRes.inventory || []);
      if (recRes?.success) setRecipes(recRes.recipes || []);
      if (menuRes?.success) setMenuItems(menuRes.items || []);
      if (movRes?.success) setMovements(movRes.movements || []);
      if (reoRes?.success) setReorderSuggestions(reoRes.suggestions || []);
      if (targetRes?.success) setTargetData(targetRes);
    } catch (err: any) {
      setLoadError(err.message || 'Unable to load inventory and recipe data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Derived summary metrics
  const summary = useMemo(() => {
    const outOfStock = inventory.filter((i) => i.availableQty <= 0).length;
    const lowStock = inventory.filter(
      (i) => i.availableQty > 0 && i.availableQty <= i.reorderThreshold
    ).length;
    const totalValue = inventory.reduce((sum, i) => sum + i.availableQty * i.costPerUnit, 0);
    return {
      totalMaterials: inventory.length,
      totalValue: Math.round(totalValue * 100) / 100,
      lowStockCount: lowStock,
      outOfStockCount: outOfStock,
      healthyCount: inventory.length - lowStock - outOfStock,
      totalRecipes: recipes.length,
    };
  }, [inventory, recipes]);

  const lowStockList = useMemo(
    () => inventory.filter((i) => i.availableQty > 0 && i.availableQty <= i.reorderThreshold),
    [inventory]
  );

  const outOfStockList = useMemo(
    () => inventory.filter((i) => i.availableQty <= 0),
    [inventory]
  );

  const categories = useMemo(() => {
    const set = new Set<string>(inventory.map((i) => i.category || 'GENERAL'));
    return ['ALL', ...Array.from(set).sort()];
  }, [inventory]);

  const filteredInventory = useMemo(() => {
    return inventory.filter((item) => {
      const matchesSearch =
        !searchTerm.trim() ||
        item.name.toLowerCase().includes(searchTerm.trim().toLowerCase()) ||
        (item.supplierInfo || '').toLowerCase().includes(searchTerm.trim().toLowerCase());
      const matchesCat = categoryFilter === 'ALL' || (item.category || 'GENERAL') === categoryFilter;
      const isLow = item.availableQty <= item.reorderThreshold;
      const matchesStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'LOW' && isLow) ||
        (statusFilter === 'HEALTHY' && !isLow);
      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [inventory, searchTerm, categoryFilter, statusFilter]);

  const filteredMovements = useMemo(() => {
    if (movementTypeFilter === 'ALL') return movements;
    return movements.filter((m) => m.type === movementTypeFilter);
  }, [movements, movementTypeFilter]);

  // --- Raw Material Create / Edit ---
  const openCreateMaterialModal = () => {
    setEditingMaterial(null);
    setMaterialForm({
      name: '',
      category: 'GENERAL',
      availableQty: '0',
      unit: 'PIECES',
      costPerUnit: '0',
      reorderThreshold: '10',
      supplierInfo: '',
    });
    setMaterialError(null);
    setMaterialModalOpen(true);
  };

  const openEditMaterialModal = (item: InventoryItem) => {
    setEditingMaterial(item);
    setMaterialForm({
      name: item.name,
      category: item.category || 'GENERAL',
      availableQty: String(item.availableQty),
      unit: (item.unit as InventoryUnit) || 'PIECES',
      costPerUnit: String(item.costPerUnit),
      reorderThreshold: String(item.reorderThreshold),
      supplierInfo: item.supplierInfo || '',
    });
    setMaterialError(null);
    setMaterialModalOpen(true);
  };

  const handleMaterialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (materialSubmitting) return;

    const trimmedName = materialForm.name.trim();
    const qty = Number(materialForm.availableQty);
    const cost = Number(materialForm.costPerUnit);
    const threshold = Number(materialForm.reorderThreshold);

    if (trimmedName.length < 2) {
      setMaterialError('Ingredient name must be at least 2 characters.');
      return;
    }
    if (Number.isNaN(qty) || qty < 0) {
      setMaterialError('Quantity must be 0 or greater.');
      return;
    }
    if (Number.isNaN(cost) || cost < 0) {
      setMaterialError('Cost per unit must be 0 or greater.');
      return;
    }
    if (Number.isNaN(threshold) || threshold < 0) {
      setMaterialError('Reorder threshold must be 0 or greater.');
      return;
    }

    try {
      setMaterialSubmitting(true);
      setMaterialError(null);

      if (editingMaterial) {
        const res = await api.updateInventory(editingMaterial._id, {
          name: trimmedName,
          category: materialForm.category.trim() || 'GENERAL',
          costPerUnit: cost,
          reorderThreshold: threshold,
          supplierInfo: materialForm.supplierInfo.trim(),
        });
        if (!res.success) {
          throw new Error(res.error || 'Failed to update ingredient');
        }
        showToast('success', `Updated "${res.item.name}" successfully.`);
      } else {
        const res = await api.createInventory({
          name: trimmedName,
          category: materialForm.category.trim() || 'GENERAL',
          availableQty: qty,
          unit: materialForm.unit,
          costPerUnit: cost,
          reorderThreshold: threshold,
          supplierInfo: materialForm.supplierInfo.trim() || undefined,
        });
        if (!res.success) {
          throw new Error(res.error || 'Failed to create raw material');
        }
        showToast('success', `Added raw material "${res.item.name}" to inventory.`);
      }

      setMaterialModalOpen(false);
      await fetchData();
    } catch (err: any) {
      setMaterialError(err.message || 'Failed to save raw material');
    } finally {
      setMaterialSubmitting(false);
    }
  };

  // --- Atomic Restock ---
  const openRestockModal = (item: InventoryItem, suggestedQty?: number) => {
    setRestockItem(item);
    setAddedQty(String(suggestedQty && suggestedQty > 0 ? suggestedQty : 10));
    setRestockReason('Supplier stock replenishment');
    setRestockError(null);
  };

  const handleRestockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockItem || restockSubmitting) return;

    const delta = Number(addedQty);
    if (Number.isNaN(delta) || delta <= 0) {
      setRestockError('Restock quantity must be greater than 0.');
      return;
    }

    try {
      setRestockSubmitting(true);
      setRestockError(null);
      const res = await api.updateInventory(restockItem._id, {
        addQty: delta,
        reason: restockReason.trim() || 'Owner stock replenishment',
      });
      if (!res.success || !res.item) {
        throw new Error(res.error || 'Failed to restock ingredient');
      }
      setRestockItem(null);
      showToast('success', `Restocked +${delta} ${res.item.unit} of ${res.item.name}.`);
      await fetchData();
    } catch (err: any) {
      setRestockError(err.message || 'Failed to restock item');
    } finally {
      setRestockSubmitting(false);
    }
  };

  // --- Stock Adjustment (Increase / Decrease) ---
  const openAdjustModal = (item: InventoryItem) => {
    setAdjustItem(item);
    setAdjustDirection('DECREASE');
    setAdjustQty('1');
    setAdjustReason('');
    setAdjustError(null);
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItem || adjustSubmitting) return;
    const mag = Number(adjustQty);
    if (Number.isNaN(mag) || mag <= 0) {
      setAdjustError('Adjustment quantity must be greater than 0.');
      return;
    }
    if (!adjustReason.trim()) {
      setAdjustError('A reason is required for stock adjustments.');
      return;
    }
    const delta = adjustDirection === 'INCREASE' ? mag : -mag;
    try {
      setAdjustSubmitting(true);
      setAdjustError(null);
      const res = await api.updateInventory(adjustItem._id, {
        addQty: delta,
        reason: adjustReason.trim(),
      });
      if (!res.success || !res.item) {
        throw new Error(res.error || 'Failed to adjust stock');
      }
      setAdjustItem(null);
      showToast(
        'success',
        `Adjusted ${res.item.name} by ${delta > 0 ? '+' : ''}${delta} ${res.item.unit}.`
      );
      await fetchData();
    } catch (err: any) {
      setAdjustError(err.message || 'Stock adjustment failed');
    } finally {
      setAdjustSubmitting(false);
    }
  };

  const exportTargetCsv = () => {
    if (!targetData) return;
    const headers = [
      'Ingredient',
      'Unit',
      'Available Qty',
      'Reserved Qty',
      'Forecast Demand Qty',
      'Safety Stock Qty',
      'Shortage Qty',
      'Recommended Restock Qty',
      'Est. Cost (INR)',
      'Priority',
    ];
    const rows = (targetData.ingredientRequirements || []).map((r: any) =>
      [
        `"${String(r.name).replace(/"/g, '""')}"`,
        r.unit,
        r.availableQty,
        r.reservedQty,
        r.forecastDemandQty,
        r.safetyStockQty,
        r.shortageQty,
        r.recommendedRestockQty,
        r.estimatedRestockCost,
        r.priority,
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quickbite-your-target-${targetData.forecastDate || 'tomorrow'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // --- Recipe Create / Edit / Delete ---
  const openCreateRecipeModal = () => {
    setEditingRecipeId(null);
    setSelectedMenuItemId('');
    setRecipeRows([{ ingredientId: inventory[0]?._id || '', requiredQty: '1' }]);
    setRecipeError(null);
    setRecipeModalOpen(true);
  };

  const openEditRecipeModal = (recipe: any) => {
    const mId =
      typeof recipe.menuItemId === 'object' ? recipe.menuItemId?._id : recipe.menuItemId;
    setEditingRecipeId(recipe._id);
    setSelectedMenuItemId(mId || '');
    setRecipeRows(
      (recipe.ingredients || []).map((ing: any) => ({
        ingredientId:
          typeof ing.ingredientId === 'object' ? ing.ingredientId?._id : ing.ingredientId,
        requiredQty: String(ing.requiredQty),
      }))
    );
    setRecipeError(null);
    setRecipeModalOpen(true);
  };

  const handleMenuItemSelect = (menuId: string) => {
    setSelectedMenuItemId(menuId);
    setRecipeError(null);
    const existing = recipes.find((r) => {
      const rMenuId = typeof r.menuItemId === 'object' ? r.menuItemId?._id : r.menuItemId;
      return rMenuId === menuId;
    });
    if (existing) {
      setEditingRecipeId(existing._id);
      setRecipeRows(
        (existing.ingredients || []).map((ing: any) => ({
          ingredientId:
            typeof ing.ingredientId === 'object' ? ing.ingredientId?._id : ing.ingredientId,
          requiredQty: String(ing.requiredQty),
        }))
      );
    } else {
      setEditingRecipeId(null);
    }
  };

  const addRecipeRow = () => {
    setRecipeRows((prev) => [...prev, { ingredientId: '', requiredQty: '1' }]);
  };

  const removeRecipeRow = (index: number) => {
    if (recipeRows.length <= 1) return;
    setRecipeRows((prev) => prev.filter((_, idx) => idx !== index));
  };

  const updateRecipeRow = (index: number, field: keyof RecipeRow, value: string) => {
    setRecipeRows((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  };

  const estimatedRecipeCost = useMemo(() => {
    const invMap = new Map(inventory.map((i) => [i._id, i]));
    const sum = recipeRows.reduce((acc, row) => {
      const inv = invMap.get(row.ingredientId);
      const qty = Number(row.requiredQty);
      if (!inv || Number.isNaN(qty) || qty <= 0) return acc;
      return acc + inv.costPerUnit * qty;
    }, 0);
    return Math.round(sum * 100) / 100;
  }, [recipeRows, inventory]);

  const handleRecipeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (recipeSubmitting) return;

    if (!selectedMenuItemId) {
      setRecipeError('Please select a menu item.');
      return;
    }

    if (recipeRows.length === 0) {
      setRecipeError('At least one ingredient is required.');
      return;
    }

    const seen = new Set<string>();
    const payloadIngredients: Array<{ ingredientId: string; requiredQty: number }> = [];

    for (let i = 0; i < recipeRows.length; i++) {
      const row = recipeRows[i];
      if (!row.ingredientId) {
        setRecipeError(`Please select an ingredient for row ${i + 1}.`);
        return;
      }
      if (seen.has(row.ingredientId)) {
        setRecipeError('Duplicate ingredients are not allowed in a recipe. Combine their quantities.');
        return;
      }
      const qty = Number(row.requiredQty);
      if (Number.isNaN(qty) || qty <= 0) {
        setRecipeError(`Required quantity in row ${i + 1} must be greater than 0.`);
        return;
      }
      seen.add(row.ingredientId);
      payloadIngredients.push({ ingredientId: row.ingredientId, requiredQty: qty });
    }

    try {
      setRecipeSubmitting(true);
      setRecipeError(null);
      const res = await api.saveRecipe({
        menuItemId: selectedMenuItemId,
        ingredients: payloadIngredients,
      });
      if (!res.success) {
        throw new Error(res.error || 'Failed to save recipe mapping');
      }
      setRecipeModalOpen(false);
      showToast(
        'success',
        editingRecipeId
          ? 'Recipe mapping updated successfully.'
          : 'Recipe mapping created successfully.'
      );
      await fetchData();
    } catch (err: any) {
      setRecipeError(err.message || 'Failed to save recipe');
    } finally {
      setRecipeSubmitting(false);
    }
  };

  const handleDeleteRecipe = async (recipe: any) => {
    const itemName = recipe.menuItemId?.name || 'this menu item';
    if (
      !window.confirm(
        `Delete recipe mapping for "${itemName}"? Future orders for this item will not deduct raw ingredients.`
      )
    ) {
      return;
    }

    try {
      const res = await api.deleteRecipe(recipe._id);
      if (!res.success) {
        throw new Error(res.error || 'Failed to delete recipe');
      }
      showToast('success', `Deleted recipe mapping for "${itemName}".`);
      await fetchData();
    } catch (err: any) {
      showToast('error', err.message || 'Could not delete recipe');
    }
  };

  const invById = useMemo(() => new Map(inventory.map((i) => [i._id, i])), [inventory]);

  return (
    <div className="space-y-6">
      {/* Header & Primary Actions */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">Inventory &amp; Recipe Architecture</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Atomic stock reservations, recipe-driven consumption, movement ledger, and reorder alerts
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openCreateMaterialModal}
            className="px-3.5 py-2 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4 text-brand-lime" /> Add Raw Material
          </button>

          <button
            type="button"
            onClick={openCreateRecipeModal}
            disabled={inventory.length === 0 || menuItems.length === 0}
            title={
              inventory.length === 0
                ? 'Add at least one raw material first'
                : menuItems.length === 0
                ? 'Add menu items first'
                : 'Map ingredients to a menu item'
            }
            className="px-3.5 py-2 rounded-xl bg-brand-emerald hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <BookOpen className="w-4 h-4" /> Create Recipe
          </button>

          <button
            type="button"
            onClick={fetchData}
            className="p-2 rounded-xl bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
            title="Refresh inventory data"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-semibold flex items-center justify-between ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
          <button onClick={() => setToast(null)} className="text-xs underline ml-4">
            Dismiss
          </button>
        </div>
      )}

      {/* Load Error */}
      {loadError && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            <span>{loadError}</span>
          </div>
          <button
            onClick={fetchData}
            className="px-3 py-1 rounded-lg bg-red-600 text-white font-bold hover:bg-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Raw Materials</span>
            <Boxes className="w-4 h-4 text-brand-navy" />
          </div>
          <div className="text-xl font-black text-brand-navy">{summary.totalMaterials}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Tracked ingredients</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Stock Value</span>
            <IndianRupee className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-brand-navy">₹{summary.totalValue}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Available qty × unit cost</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Low Stock</span>
            <AlertTriangle className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-xl font-black text-red-600">{summary.lowStockCount}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">At or below threshold</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Healthy Stock</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-emerald-600">{summary.healthyCount}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Above reorder point</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider">Recipe Mappings</span>
            <BookOpen className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-black text-brand-navy">{summary.totalRecipes}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Linked menu items</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 text-xs font-bold w-fit">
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
        <button
          onClick={() => setActiveTab('MOVEMENTS')}
          className={`px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 ${
            activeTab === 'MOVEMENTS' ? 'bg-brand-navy text-white shadow-xs' : 'text-slate-600 hover:text-brand-navy'
          }`}
        >
          <History className="w-3.5 h-3.5" /> Stock Movements ({movements.length})
        </button>
        <button
          onClick={() => setActiveTab('LOW_STOCK')}
          className={`px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 ${
            activeTab === 'LOW_STOCK' ? 'bg-amber-600 text-white shadow-xs' : 'text-amber-700 hover:bg-amber-50'
          }`}
        >
          <AlertTriangle className="w-3.5 h-3.5" /> Low Stock ({lowStockList.length})
        </button>
        <button
          onClick={() => setActiveTab('OUT_OF_STOCK')}
          className={`px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 ${
            activeTab === 'OUT_OF_STOCK' ? 'bg-red-600 text-white shadow-xs' : 'text-red-700 hover:bg-red-50'
          }`}
        >
          Out of Stock ({outOfStockList.length})
        </button>
        <button
          onClick={() => setActiveTab('YOUR_TARGET')}
          className={`px-3.5 py-1.5 rounded-xl transition-all flex items-center gap-1.5 ${
            activeTab === 'YOUR_TARGET'
              ? 'bg-brand-emerald text-white shadow-xs'
              : 'text-brand-emerald hover:bg-emerald-50'
          }`}
        >
          <Target className="w-3.5 h-3.5" /> Your Target
        </button>
      </div>

      {/* TAB 1: RAW MATERIALS */}
      {activeTab === 'STOCK' && (
        <div className="space-y-4">
          {/* Search & Filters */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative md:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search ingredient name or supplier..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-navy/20"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'ALL' ? 'All Categories' : cat}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'LOW' | 'HEALTHY')}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
            >
              <option value="ALL">All Stock Statuses</option>
              <option value="LOW">Low Stock Only</option>
              <option value="HEALTHY">Healthy Stock Only</option>
            </select>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Ingredient &amp; Supplier</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Available / Reserved</th>
                    <th className="py-3 px-4">Unit Cost</th>
                    <th className="py-3 px-4">Threshold</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    Array.from({ length: 4 }).map((_, idx) => (
                      <tr key={idx}>
                        <td colSpan={7} className="py-4 px-4">
                          <div className="h-6 bg-slate-100 rounded-lg animate-pulse" />
                        </td>
                      </tr>
                    ))
                  ) : filteredInventory.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-14 px-4">
                        <Boxes className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                        <p className="font-bold text-slate-700 text-sm">
                          {inventory.length === 0
                            ? 'No raw materials added yet'
                            : 'No ingredients match your filters'}
                        </p>
                        <p className="text-slate-400 text-xs mt-1 mb-4">
                          {inventory.length === 0
                            ? 'Add your first raw material to track stock levels and link recipes.'
                            : 'Try clearing your search or category filter.'}
                        </p>
                        {inventory.length === 0 && (
                          <button
                            onClick={openCreateMaterialModal}
                            className="px-4 py-2 rounded-xl bg-brand-navy text-white font-bold text-xs inline-flex items-center gap-1.5"
                          >
                            <Plus className="w-4 h-4 text-brand-lime" /> Add Raw Material
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredInventory.map((item) => {
                      const isLow = item.availableQty <= item.reorderThreshold;

                      return (
                        <tr key={item._id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-4">
                            <span className="font-bold text-slate-900 block">{item.name}</span>
                            {item.supplierInfo && (
                              <span className="text-[10px] text-slate-400">{item.supplierInfo}</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-600">{item.category}</td>
                          <td className="py-3.5 px-4">
                            <span className="font-black text-sm text-brand-navy">{item.availableQty}</span>{' '}
                            <span className="text-[10px] text-slate-400 uppercase">{item.unit}</span>
                            {item.reservedQty > 0 && (
                              <span className="block text-[10px] text-amber-600 font-semibold">
                                {item.reservedQty} {item.unit} reserved
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-700">₹{item.costPerUnit}</td>
                          <td className="py-3.5 px-4 text-slate-600 font-medium">
                            {item.reorderThreshold} {item.unit}
                          </td>
                          <td className="py-3.5 px-4">
                            {item.availableQty <= 0 ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-800 bg-red-100 border border-red-300 px-2.5 py-0.5 rounded-full">
                                OUT OF STOCK
                              </span>
                            ) : item.availableQty <= item.reorderThreshold * 0.5 ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-red-700 bg-red-50 border border-red-200 px-2.5 py-0.5 rounded-full">
                                <AlertTriangle className="w-3 h-3 text-red-600" /> CRITICAL STOCK
                              </span>
                            ) : item.availableQty <= item.reorderThreshold ? (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                                <AlertTriangle className="w-3 h-3 text-amber-600" /> LOW STOCK
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> IN STOCK
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                            <button
                              onClick={() => openEditMaterialModal(item)}
                              className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 font-bold inline-flex items-center gap-1"
                              title="Edit details"
                            >
                              <Edit2 className="w-3 h-3" /> Edit
                            </button>
                            <button
                              onClick={() => openAdjustModal(item)}
                              className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 hover:bg-amber-50 text-amber-800 font-bold inline-flex items-center gap-1"
                              title="Adjust stock"
                            >
                              <SlidersHorizontal className="w-3 h-3" /> Adjust
                            </button>
                            <button
                              onClick={() => openRestockModal(item)}
                              className="px-3 py-1 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white font-bold transition-colors"
                            >
                              + Add Stock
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
        </div>
      )}

      {/* TAB 2: RECIPE MAPPINGS */}
      {activeTab === 'RECIPES' && (
        <div>
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-40 bg-white rounded-2xl border border-slate-200 animate-pulse" />
              ))}
            </div>
          ) : recipes.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200/80 py-14 px-4 text-center">
              <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="font-bold text-slate-700 text-sm">No recipe mappings configured yet</p>
              <p className="text-slate-400 text-xs mt-1 mb-4 max-w-md mx-auto">
                Link raw materials to menu items so every customer order automatically reserves and deducts exact ingredient quantities.
              </p>
              <button
                onClick={openCreateRecipeModal}
                disabled={inventory.length === 0 || menuItems.length === 0}
                className="px-4 py-2 rounded-xl bg-brand-emerald text-white font-bold text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" /> Create Recipe Mapping
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {recipes.map((rec) => {
                const recipeCost = (rec.ingredients || []).reduce((sum: number, ing: any) => {
                  const inv = typeof ing.ingredientId === 'object' ? ing.ingredientId : invById.get(ing.ingredientId);
                  return sum + (inv?.costPerUnit || 0) * ing.requiredQty;
                }, 0);

                return (
                  <div
                    key={rec._id}
                    className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div>
                          <h3 className="font-extrabold text-sm text-slate-900 flex items-center gap-2">
                            <BookOpen className="w-4 h-4 text-brand-emerald flex-shrink-0" />
                            <span>{rec.menuItemId?.name || 'Menu Item'}</span>
                          </h3>
                          <span className="text-[11px] text-slate-500 block mt-0.5">
                            Est. Ingredient Cost: <strong className="text-brand-navy">₹{Math.round(recipeCost * 100) / 100}</strong>
                          </span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => openEditRecipeModal(rec)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-brand-navy hover:bg-slate-100"
                            title="Edit recipe"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteRecipe(rec)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                            title="Delete recipe"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5 text-xs text-slate-600 divide-y divide-slate-100">
                        {rec.ingredients?.map((ing: any, iIdx: number) => {
                          const inv = typeof ing.ingredientId === 'object' ? ing.ingredientId : null;
                          return (
                            <div key={iIdx} className="pt-1.5 flex justify-between items-center">
                              <div>
                                <span className="font-medium text-slate-800">{ing.name}</span>
                                {inv && (
                                  <span className="block text-[10px] text-slate-400">
                                    Stock: {inv.availableQty} {inv.unit}
                                  </span>
                                )}
                              </div>
                              <span className="font-bold text-slate-900">
                                {ing.requiredQty} {ing.unit}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: STOCK MOVEMENTS */}
      {activeTab === 'MOVEMENTS' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <select
              value={movementTypeFilter}
              onChange={(e) => setMovementTypeFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
            >
              <option value="ALL">All Movement Types</option>
              <option value="RESTOCK">RESTOCK</option>
              <option value="RESERVE">RESERVE</option>
              <option value="CONSUME">CONSUME</option>
              <option value="RELEASE">RELEASE</option>
              <option value="WASTE">WASTE</option>
              <option value="ADJUSTMENT">ADJUSTMENT</option>
            </select>
          </div>

          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Ingredient</th>
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Delta</th>
                    <th className="py-3 px-4">Before → After</th>
                    <th className="py-3 px-4">Order / Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredMovements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-center py-12 text-slate-400">
                        No inventory movements recorded yet.
                      </td>
                    </tr>
                  ) : (
                    filteredMovements.map((m) => (
                      <tr key={m._id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(m.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 font-bold text-slate-900">{m.ingredientName}</td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                            {m.type}
                          </span>
                        </td>
                        <td
                          className={`py-3 px-4 font-black ${
                            m.qtyDelta > 0 ? 'text-emerald-600' : m.qtyDelta < 0 ? 'text-red-600' : 'text-slate-500'
                          }`}
                        >
                          {m.qtyDelta > 0 ? `+${m.qtyDelta}` : m.qtyDelta} {m.unit}
                        </td>
                        <td className="py-3 px-4 text-slate-600 font-mono text-[11px]">
                          {m.previousAvailableQty} → {m.newAvailableQty} {m.unit}
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          {m.orderNumber && <span className="font-mono font-bold mr-1.5">{m.orderNumber}</span>}
                          <span>{m.reason || '—'}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: LOW STOCK */}
      {activeTab === 'LOW_STOCK' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-amber-50 border-b border-amber-200/60 text-amber-900 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Ingredient</th>
                  <th className="py-3 px-4">Available / Threshold</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lowStockList.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="text-center py-12 text-slate-400">
                      No low-stock ingredients right now.
                    </td>
                  </tr>
                ) : (
                  lowStockList.map((item) => (
                    <tr key={item._id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 font-bold text-slate-900">{item.name}</td>
                      <td className="py-3.5 px-4 font-black text-amber-700">
                        {item.availableQty} / {item.reorderThreshold} {item.unit}
                      </td>
                      <td className="py-3.5 px-4 text-slate-500">{item.supplierInfo || 'Not configured'}</td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => openRestockModal(item)}
                          className="px-3 py-1 rounded-xl bg-brand-navy text-white font-bold"
                        >
                          + Add Stock
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: OUT OF STOCK */}
      {activeTab === 'OUT_OF_STOCK' && (
        <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-red-50 border-b border-red-200/60 text-red-900 font-bold uppercase tracking-wider text-[11px]">
                  <th className="py-3 px-4">Ingredient</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Unit</th>
                  <th className="py-3 px-4">Supplier</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {outOfStockList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-12 text-slate-400">
                      No out-of-stock ingredients.
                    </td>
                  </tr>
                ) : (
                  outOfStockList.map((item) => (
                    <tr key={item._id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-4 font-bold text-red-700">{item.name}</td>
                      <td className="py-3.5 px-4 text-slate-600">{item.category}</td>
                      <td className="py-3.5 px-4 text-slate-600">{item.unit}</td>
                      <td className="py-3.5 px-4 text-slate-500">{item.supplierInfo || 'Not configured'}</td>
                      <td className="py-3.5 px-4 text-right">
                        <button
                          onClick={() => openRestockModal(item)}
                          className="px-3 py-1 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold"
                        >
                          Restock Now
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: YOUR TARGET — TOMORROW'S DEMAND & SMART RESTOCKING INTELLIGENCE */}
      {activeTab === 'YOUR_TARGET' && (
        <div className="space-y-6">
          <div className="bg-gradient-to-r from-brand-navy to-brand-midnight text-white rounded-3xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1.5 text-brand-lime text-xs font-extrabold uppercase tracking-wider">
                  <Target className="w-4 h-4" /> Your Target
                </span>
                {targetData?.methodology?.confidence && (
                  <span className="px-2 py-0.5 rounded-md bg-white/15 text-[10px] font-bold">
                    {targetData.methodology.confidence.replace(/_/g, ' ')}
                  </span>
                )}
              </div>
              <h2 className="text-xl font-extrabold">
                Tomorrow&apos;s Demand &amp; Smart Restocking Intelligence
              </h2>
              <p className="text-xs text-slate-300 mt-1">
                Target Date: <strong>{targetData?.forecastDate || '—'}</strong> · Method:{' '}
                <strong>{targetData?.methodology?.method?.replace(/_/g, ' ') || 'Loading'}</strong> ·{' '}
                {targetData?.methodology?.activeOrderDaysAnalyzed ?? 0} historical active days analyzed
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={fetchData}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh Forecast
              </button>
              <button
                type="button"
                onClick={exportTargetCsv}
                disabled={!targetData}
                className="px-3.5 py-2 rounded-xl bg-brand-lime text-brand-navy text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
          </div>

          {targetData?.methodology?.confidence === 'INSUFFICIENT_DATA' && (
            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
              <strong>Limited Historical Data:</strong> Fewer than 3 active historical order days are available (excluding cancelled, failed, refunded, and dev-simulated orders). Predictions remain conservative until real orders accumulate; safety-stock reorder thresholds still apply.
            </div>
          )}

          {/* Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              { label: "Tomorrow's Orders", val: targetData?.summary?.tomorrowPredictedOrders ?? 0 },
              { label: 'Ingredients Required', val: targetData?.summary?.totalIngredientsRequired ?? 0 },
              { label: 'Ingredients Available', val: targetData?.summary?.ingredientsAvailable ?? 0 },
              { label: 'Items at Risk', val: targetData?.summary?.itemsAtRisk ?? 0, danger: true },
              { label: 'Restock Actions', val: targetData?.summary?.recommendedRestockActions ?? 0 },
            ].map((card) => (
              <div key={card.label} className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                  {card.label}
                </span>
                <div className={`text-xl font-black ${card.danger && card.val > 0 ? 'text-red-600' : 'text-brand-navy'}`}>
                  {card.val}
                </div>
              </div>
            ))}
          </div>

          {/* Tomorrow's Menu Demand */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-sm font-extrabold text-brand-navy">Tomorrow&apos;s Menu Demand</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase text-[11px]">
                    <th className="py-3 px-4">Menu Item</th>
                    <th className="py-3 px-4">Tracking Mode</th>
                    <th className="py-3 px-4">Predicted Demand</th>
                    <th className="py-3 px-4">Confirmed Future</th>
                    <th className="py-3 px-4">Current Sellable</th>
                    <th className="py-3 px-4">Expected Shortage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(targetData?.menuDemand || []).map((row: any) => (
                    <tr key={row.menuItemId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-bold text-slate-900">{row.name}</td>
                      <td className="py-3 px-4 text-slate-500">{row.trackingMode.replace(/_/g, ' ')}</td>
                      <td className="py-3 px-4 font-bold text-brand-navy">{row.predictedDemand}</td>
                      <td className="py-3 px-4 text-slate-600">{row.confirmedFutureOrders}</td>
                      <td className="py-3 px-4 text-slate-700">
                        {row.currentSellableStock === null ? 'Not tracked' : `${row.currentSellableStock} servings`}
                      </td>
                      <td className={`py-3 px-4 font-black ${row.expectedShortage > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                        {row.expectedShortage}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Ingredient Requirements & Restock Recommendations */}
          <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-brand-navy">
                Ingredient Requirements &amp; Smart Restock Recommendations
              </h3>
              <span className="text-[10px] text-slate-400">
                Recommendations never auto-modify physical stock
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase text-[11px]">
                    <th className="py-3 px-4">Ingredient</th>
                    <th className="py-3 px-4">Forecast Req</th>
                    <th className="py-3 px-4">Available / Reserved</th>
                    <th className="py-3 px-4">Shortage</th>
                    <th className="py-3 px-4">Recommended Restock</th>
                    <th className="py-3 px-4">Priority</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(targetData?.ingredientRequirements || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-10 text-slate-400">
                        No raw materials tracked yet. Add raw materials and map recipes to generate restock plans.
                      </td>
                    </tr>
                  ) : (
                    (targetData?.ingredientRequirements || []).map((req: any) => {
                      const invItem = invById.get(req.ingredientId);
                      return (
                        <tr key={req.ingredientId} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-bold text-slate-900">{req.name}</td>
                          <td className="py-3 px-4 text-slate-700">
                            {req.forecastDemandQty} {req.unit}
                          </td>
                          <td className="py-3 px-4 text-slate-600">
                            {req.availableQty} / {req.reservedQty} {req.unit}
                          </td>
                          <td className={`py-3 px-4 font-bold ${req.shortageQty > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                            {req.shortageQty} {req.unit}
                          </td>
                          <td className="py-3 px-4 font-black text-brand-navy">
                            {req.recommendedRestockQty > 0
                              ? `${req.recommendedRestockQty} ${req.unit} (₹${req.estimatedRestockCost})`
                              : 'No restock needed'}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                req.priority === 'CRITICAL'
                                  ? 'bg-red-100 text-red-800'
                                  : req.priority === 'HIGH'
                                  ? 'bg-amber-100 text-amber-800'
                                  : req.priority === 'MEDIUM'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {req.priority}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            {invItem && req.recommendedRestockQty > 0 ? (
                              <button
                                onClick={() => openRestockModal(invItem, req.recommendedRestockQty)}
                                className="px-3 py-1 rounded-xl bg-brand-navy text-white font-bold"
                              >
                                Add Recommended Stock
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-400">Sufficient</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ADD / EDIT RAW MATERIAL MODAL */}
      {materialModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-md w-full shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-brand-navy flex items-center gap-2">
                <Boxes className="w-5 h-5 text-brand-emerald" />
                {editingMaterial ? 'Edit Raw Material' : 'Add Raw Material'}
              </h3>
              <button onClick={() => setMaterialModalOpen(false)} aria-label="Close modal">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {materialError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {materialError}
              </div>
            )}

            <form onSubmit={handleMaterialSubmit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Ingredient Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Burger Bun, Fresh Paneer, Cooking Oil"
                  value={materialForm.name}
                  onChange={(e) => setMaterialForm({ ...materialForm, name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Category *</label>
                  <input
                    type="text"
                    required
                    placeholder="DAIRY / BAKERY / GRAINS"
                    value={materialForm.category}
                    onChange={(e) => setMaterialForm({ ...materialForm, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">Unit *</label>
                  <select
                    value={materialForm.unit}
                    disabled={Boolean(editingMaterial)}
                    onChange={(e) =>
                      setMaterialForm({ ...materialForm, unit: e.target.value as InventoryUnit })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium bg-white disabled:bg-slate-100"
                  >
                    {INVENTORY_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {!editingMaterial && (
                  <div>
                    <label className="block font-bold text-slate-700 uppercase mb-1">
                      Opening Quantity *
                    </label>
                    <input
                      type="number"
                      step="any"
                      min={0}
                      required
                      value={materialForm.availableQty}
                      onChange={(e) =>
                        setMaterialForm({ ...materialForm, availableQty: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                    />
                  </div>
                )}

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Cost Per Unit (₹) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    required
                    value={materialForm.costPerUnit}
                    onChange={(e) =>
                      setMaterialForm({ ...materialForm, costPerUnit: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 uppercase mb-1">
                    Reorder Threshold *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    required
                    value={materialForm.reorderThreshold}
                    onChange={(e) =>
                      setMaterialForm({ ...materialForm, reorderThreshold: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Supplier Information
                </label>
                <input
                  type="text"
                  placeholder="e.g. Campus Dairy Hub"
                  value={materialForm.supplierInfo}
                  onChange={(e) =>
                    setMaterialForm({ ...materialForm, supplierInfo: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-medium"
                />
              </div>

              <button
                type="submit"
                disabled={materialSubmitting}
                className="w-full py-2.5 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white font-bold transition-colors disabled:opacity-50"
              >
                {materialSubmitting
                  ? 'Saving...'
                  : editingMaterial
                  ? 'Save Changes'
                  : 'Create Raw Material'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ATOMIC RESTOCK MODAL */}
      {restockItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base text-brand-navy flex items-center gap-2">
                <RefreshCw className="w-4 h-4 text-brand-emerald" /> Restock Ingredient
              </h3>
              <button onClick={() => setRestockItem(null)} aria-label="Close modal">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {restockError && (
              <div className="mb-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {restockError}
              </div>
            )}

            <div className="p-3 rounded-xl bg-slate-50 text-xs mb-4">
              <span className="font-bold text-slate-800">{restockItem.name}</span>
              <p className="text-slate-500">
                Current Available: {restockItem.availableQty} {restockItem.unit}
              </p>
            </div>

            <form onSubmit={handleRestockSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Add Quantity ({restockItem.unit}) *
                </label>
                <input
                  type="number"
                  required
                  step="any"
                  min={0.01}
                  value={addedQty}
                  onChange={(e) => setAddedQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-sm"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">Reason</label>
                <input
                  type="text"
                  value={restockReason}
                  onChange={(e) => setRestockReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <button
                type="submit"
                disabled={restockSubmitting}
                className="w-full py-2.5 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white font-bold transition-colors disabled:opacity-50"
              >
                {restockSubmitting
                  ? 'Updating Stock...'
                  : `Confirm Atomic Restock (+${addedQty || 0} ${restockItem.unit})`}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* STOCK ADJUSTMENT MODAL */}
      {adjustItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base text-brand-navy flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-amber-600" /> Adjust Stock
              </h3>
              <button onClick={() => setAdjustItem(null)} aria-label="Close modal">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {adjustError && (
              <div className="mb-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {adjustError}
              </div>
            )}

            <div className="p-3 rounded-xl bg-slate-50 text-xs mb-4">
              <span className="font-bold text-slate-800">{adjustItem.name}</span>
              <p className="text-slate-500">
                Current Available: {adjustItem.availableQty} {adjustItem.unit}
              </p>
            </div>

            <form onSubmit={handleAdjustSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setAdjustDirection('DECREASE')}
                  className={`py-2 rounded-xl font-bold border ${
                    adjustDirection === 'DECREASE'
                      ? 'bg-red-600 text-white border-red-600'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  − Decrease
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustDirection('INCREASE')}
                  className={`py-2 rounded-xl font-bold border ${
                    adjustDirection === 'INCREASE'
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  + Increase
                </button>
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Quantity ({adjustItem.unit}) *
                </label>
                <input
                  type="number"
                  required
                  step="any"
                  min={0.01}
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-bold text-sm"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Adjustment Reason *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Spoilage, physical recount, damage..."
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <button
                type="submit"
                disabled={adjustSubmitting}
                className="w-full py-2.5 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white font-bold disabled:opacity-50"
              >
                {adjustSubmitting ? 'Applying Adjustment...' : 'Confirm Adjustment'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* CREATE / EDIT RECIPE MODAL */}
      {recipeModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-lg w-full shadow-2xl border border-slate-100 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
              <h3 className="font-bold text-base text-brand-navy flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-brand-emerald" />
                {editingRecipeId ? 'Edit Recipe Mapping' : 'Create Recipe Mapping'}
              </h3>
              <button onClick={() => setRecipeModalOpen(false)} aria-label="Close modal">
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {recipeError && (
              <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
                {recipeError}
              </div>
            )}

            <form onSubmit={handleRecipeSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 uppercase mb-1">
                  Menu Item *
                </label>
                <select
                  required
                  value={selectedMenuItemId}
                  onChange={(e) => handleMenuItemSelect(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold bg-white"
                >
                  <option value="">Select a menu item...</option>
                  {menuItems.map((m) => (
                    <option key={m._id} value={m._id}>
                      {m.name} (₹{m.price})
                    </option>
                  ))}
                </select>
                {editingRecipeId && (
                  <p className="text-[11px] text-amber-700 mt-1 font-medium">
                    Editing existing recipe mapping for this menu item.
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="font-bold text-slate-700 uppercase">
                    Required Ingredients *
                  </label>
                  <button
                    type="button"
                    onClick={addRecipeRow}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-brand-navy font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Row
                  </button>
                </div>

                {recipeRows.map((row, idx) => {
                  const selectedInv = invById.get(row.ingredientId);
                  return (
                    <div key={idx} className="flex items-center gap-2">
                      <select
                        required
                        value={row.ingredientId}
                        onChange={(e) => updateRecipeRow(idx, 'ingredientId', e.target.value)}
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium"
                      >
                        <option value="">Select ingredient...</option>
                        {inventory.map((inv) => (
                          <option key={inv._id} value={inv._id}>
                            {inv.name} ({inv.availableQty} {inv.unit} avail)
                          </option>
                        ))}
                      </select>

                      <input
                        type="number"
                        step="any"
                        min={0.0001}
                        required
                        value={row.requiredQty}
                        onChange={(e) => updateRecipeRow(idx, 'requiredQty', e.target.value)}
                        placeholder="Qty"
                        className="w-24 px-3 py-2 rounded-xl border border-slate-200 font-bold"
                      />

                      <span className="w-16 text-[10px] font-bold uppercase text-slate-500 text-center">
                        {selectedInv?.unit || 'UNIT'}
                      </span>

                      <button
                        type="button"
                        onClick={() => removeRecipeRow(idx)}
                        disabled={recipeRows.length <= 1}
                        className="p-2 rounded-lg text-slate-400 hover:text-red-600 disabled:opacity-30"
                        title="Remove row"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
                <span className="font-semibold text-slate-600">
                  Live Ingredient Cost per Serving
                </span>
                <span className="font-black text-sm text-brand-navy">₹{estimatedRecipeCost}</span>
              </div>

              <button
                type="submit"
                disabled={recipeSubmitting}
                className="w-full py-2.5 rounded-xl bg-brand-emerald hover:bg-emerald-700 text-white font-bold transition-colors disabled:opacity-50"
              >
                {recipeSubmitting
                  ? 'Saving Recipe...'
                  : editingRecipeId
                  ? 'Update Recipe Mapping'
                  : 'Save Recipe Mapping'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
