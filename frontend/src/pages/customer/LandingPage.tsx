import React, { useState, useEffect } from 'react';
import { Search, Sparkles, Clock, Flame, Check, Plus, AlertCircle } from 'lucide-react';
import { MenuItem, Category } from '../../types/index.js';
import { api } from '../../services/api.js';
import { useCart } from '../../contexts/CartContext.js';
import { useSocket } from '../../contexts/SocketContext.js';

export const LandingPage: React.FC = () => {
  const { addItem } = useCart();
  const { socket } = useSocket();

  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [dietaryFilter, setDietaryFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [recommendations, setRecommendations] = useState<any>(null);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);

  // Load menu data
  const fetchData = async () => {
    try {
      setLoading(true);
      const [menuRes, catRes, recRes] = await Promise.all([
        api.getMenuItems({ includeSoldOut: 'true' }),
        api.getCategories(),
        api.getRecommendations(),
      ]);

      if (menuRes.success) setMenuItems(menuRes.items);
      if (catRes.success) setCategories(catRes.categories);
      if (recRes.success) setRecommendations(recRes);
    } catch (err) {
      console.error('Failed to load menu data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Socket.IO real-time menu synchronization
  useEffect(() => {
    if (!socket) return;

    socket.on('menu:item:created', (newItem: MenuItem) => {
      setMenuItems((prev) => [newItem, ...prev]);
    });

    socket.on('menu:item:updated', (updatedItem: MenuItem) => {
      setMenuItems((prev) =>
        prev.map((it) => (it._id === updatedItem._id ? updatedItem : it))
      );
    });

    socket.on('menu:item:availability_changed', ({ id, isAvailable, isSoldOut }: any) => {
      setMenuItems((prev) =>
        prev.map((it) => (it._id === id ? { ...it, isAvailable, isSoldOut } : it))
      );
    });

    socket.on('menu:item:deleted', ({ id }: any) => {
      setMenuItems((prev) => prev.filter((it) => it._id !== id));
    });

    return () => {
      socket.off('menu:item:created');
      socket.off('menu:item:updated');
      socket.off('menu:item:availability_changed');
      socket.off('menu:item:deleted');
    };
  }, [socket]);

  const handleAddToCart = (item: MenuItem) => {
    if (item.isSoldOut || !item.isAvailable) return;
    addItem(item, 1);
    setAddedNotice(`Added "${item.name}" to cart`);
    setTimeout(() => setAddedNotice(null), 2500);
  };

  // Filter items
  const filteredItems = menuItems.filter((item) => {
    const matchesCategory =
      selectedCategory === 'ALL' ||
      (typeof item.category === 'object' && item.category?._id === selectedCategory) ||
      item.category === selectedCategory;

    const matchesDietary =
      dietaryFilter === 'ALL' || item.dietary === dietaryFilter;

    const matchesSearch =
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.description.toLowerCase().includes(searchTerm.toLowerCase());

    return matchesCategory && matchesDietary && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Toast Notice */}
      {addedNotice && (
        <div className="fixed bottom-6 right-6 z-50 bg-brand-navy text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-sm font-medium animate-bounce">
          <Check className="w-4 h-4 text-brand-lime" />
          {addedNotice}
        </div>
      )}

      {/* Hero Section */}
      <section className="bg-gradient-to-b from-brand-navy via-brand-midnight to-slate-900 text-white pt-12 pb-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto text-center">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-lime/10 border border-brand-lime/30 text-brand-lime text-xs font-semibold mb-4">
            <Sparkles className="w-3.5 h-3.5" /> Next-Gen Smart Dining Platform
          </span>
          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight mb-4 leading-tight">
            Smart Ordering. Less Waiting.<br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-lime to-emerald-400">
              Better Dining.
            </span>
          </h1>
          <p className="text-slate-300 text-sm sm:text-base max-w-2xl mx-auto mb-8">
            Skip long canteen lines. Discover daily specials, order from your lecture hall, and collect fresh hot meals at your reserved pickup slot.
          </p>

          {/* Search Bar */}
          <div className="relative max-w-xl mx-auto">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Search burgers, thali, coffee, sandwich, biryani..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-3.5 rounded-2xl bg-white text-slate-800 placeholder-slate-400 text-sm font-medium focus:outline-none focus:ring-4 focus:ring-brand-lime/30 shadow-xl"
            />
          </div>
        </div>
      </section>

      {/* Smart Picks Recommendation Section */}
      {recommendations?.sections?.recommendedForYou && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                  <Flame className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-bold text-base text-slate-900">QuickBite Smart Picks</h3>
                  <p className="text-xs text-slate-500">Personalized algorithmic recommendations for your day</p>
                </div>
              </div>
              <span className="text-xs font-semibold text-brand-emerald bg-emerald-50 px-2.5 py-1 rounded-md">
                AI Powered
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
              {recommendations.sections.recommendedForYou.map((rec: any, idx: number) => {
                const item = menuItems.find((m) => m.name === rec.name) || rec;
                return (
                  <div
                    key={idx}
                    className="p-3.5 rounded-xl border border-slate-100 hover:border-brand-lime/50 bg-slate-50/50 hover:bg-white transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 bg-amber-50 px-2 py-0.5 rounded">
                          {rec.reason || 'Popular Choice'}
                        </span>
                        {item.prepTimeMinutes && (
                          <span className="text-[11px] text-slate-500 flex items-center gap-0.5">
                            <Clock className="w-3 h-3" /> {item.prepTimeMinutes}m
                          </span>
                        )}
                      </div>
                      <h4 className="font-semibold text-sm text-slate-900 mb-1">{item.name}</h4>
                      {item.price && (
                        <p className="text-xs font-bold text-brand-navy">₹{item.price}</p>
                      )}
                    </div>
                    {item._id && (
                      <button
                        onClick={() => handleAddToCart(item)}
                        disabled={item.isSoldOut || !item.isAvailable}
                        className="mt-3 w-full py-1.5 px-3 rounded-lg bg-white border border-slate-200 hover:bg-brand-navy hover:text-white hover:border-brand-navy text-xs font-semibold text-slate-700 transition-colors flex items-center justify-center gap-1 disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Main Menu Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {/* Categories Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-2 overflow-x-auto pb-2 w-full sm:w-auto scrollbar-none">
            <button
              onClick={() => setSelectedCategory('ALL')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                selectedCategory === 'ALL'
                  ? 'bg-brand-navy text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              All Items ({menuItems.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat._id}
                onClick={() => setSelectedCategory(cat._id)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                  selectedCategory === cat._id
                    ? 'bg-brand-navy text-white shadow-sm'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {/* Dietary Filter */}
          <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-slate-200 text-xs font-semibold">
            {['ALL', 'VEG', 'NON_VEG', 'VEGAN'].map((diet) => (
              <button
                key={diet}
                onClick={() => setDietaryFilter(diet)}
                className={`px-3 py-1 rounded-lg transition-colors ${
                  dietaryFilter === diet
                    ? 'bg-brand-emerald text-white'
                    : 'text-slate-600 hover:text-brand-navy'
                }`}
              >
                {diet === 'ALL' ? 'All Diets' : diet.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Menu Items Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="bg-white rounded-2xl h-80 animate-pulse border border-slate-100" />
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-2xl border border-slate-100">
            <AlertCircle className="w-12 h-12 text-slate-300 mx-auto mb-3" />
            <h3 className="text-base font-bold text-slate-700">No menu items found</h3>
            <p className="text-xs text-slate-500 mt-1">Try adjusting your filters or search terms.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredItems.map((item) => (
              <div
                key={item._id}
                className="bg-white rounded-2xl overflow-hidden border border-slate-100 hover:border-slate-200 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group"
              >
                {/* Food Image */}
                <div className="relative h-48 w-full bg-slate-100 overflow-hidden">
                  <img
                    src={item.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80'}
                    alt={item.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    loading="lazy"
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    {item.dietary === 'VEG' && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold">
                        VEG
                      </span>
                    )}
                    {item.dietary === 'NON_VEG' && (
                      <span className="px-2 py-0.5 rounded-md bg-rose-600 text-white text-[10px] font-bold">
                        NON-VEG
                      </span>
                    )}
                    {item.dietary === 'VEGAN' && (
                      <span className="px-2 py-0.5 rounded-md bg-green-700 text-white text-[10px] font-bold">
                        VEGAN
                      </span>
                    )}
                    {item.isSpecialToday && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold flex items-center gap-0.5">
                        <Flame className="w-3 h-3" /> Today's Special
                      </span>
                    )}
                  </div>
                  {item.isSoldOut && (
                    <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center">
                      <span className="px-3 py-1 rounded-full bg-red-600 text-white text-xs font-bold uppercase tracking-wider">
                        Sold Out
                      </span>
                    </div>
                  )}
                </div>

                {/* Details */}
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                      <span className="flex items-center gap-1 font-medium">
                        <Clock className="w-3.5 h-3.5" /> {item.prepTimeMinutes} mins
                      </span>
                      {item.discountPercent > 0 && (
                        <span className="text-brand-emerald font-bold">{item.discountPercent}% OFF</span>
                      )}
                    </div>
                    <h3 className="font-bold text-base text-slate-900 mb-1.5 line-clamp-1">{item.name}</h3>
                    <p className="text-xs text-slate-500 line-clamp-2 mb-4 leading-relaxed">
                      {item.description || 'Prepared fresh upon order with quality campus kitchen ingredients.'}
                    </p>
                  </div>

                  {/* Price & Action */}
                  <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                    <div>
                      {item.discountPercent > 0 ? (
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-lg font-black text-brand-navy">
                            ₹{Math.round(item.price * (1 - item.discountPercent / 100))}
                          </span>
                          <span className="text-xs line-through text-slate-400">₹{item.price}</span>
                        </div>
                      ) : (
                        <span className="text-lg font-black text-brand-navy">₹{item.price}</span>
                      )}
                    </div>

                    <button
                      onClick={() => handleAddToCart(item)}
                      disabled={item.isSoldOut || !item.isAvailable}
                      className="px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
                    >
                      <Plus className="w-4 h-4" /> Add to Cart
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
