import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Sparkles,
  Clock,
  Flame,
  Check,
  Plus,
  Zap,
  AlertCircle,
  Heart,
  Star,
  Store,
  X,
  Info,
} from 'lucide-react';
import { MenuItem, Category, CanteenSettings } from '../../types/index.js';
import { api } from '../../services/api.js';
import { useCart } from '../../contexts/CartContext.js';
import { useAuth } from '../../contexts/AuthContext.js';
import { useSocket } from '../../contexts/SocketContext.js';

export const LandingPage: React.FC = () => {
  const { addItem, startDirectCheckout } = useCart();
  const { isAuthenticated, user, refreshUser } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();

  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [canteenSettings, setCanteenSettings] = useState<CanteenSettings | null>(null);
  const [ratingsMap, setRatingsMap] = useState<Record<string, { avgRating: number; reviewCount: number }>>({});
  const [favoritesSet, setFavoritesSet] = useState<Set<string>>(new Set());

  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [dietaryFilter, setDietaryFilter] = useState<string>('ALL');
  const [onlyFavorites, setOnlyFavorites] = useState<boolean>(false);
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [recommendations, setRecommendations] = useState<any>(null);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);

  // Item Detail Modal
  const [detailItem, setDetailItem] = useState<MenuItem | null>(null);
  const detailItemRef = React.useRef<MenuItem | null>(null);
  detailItemRef.current = detailItem;
  const [detailReviews, setDetailReviews] = useState<any[]>([]);
  const [detailNote, setDetailNote] = useState<string>('');
  const [detailQty, setDetailQty] = useState<number>(1);
  const [eligibleOrders, setEligibleOrders] = useState<
    Array<{
      orderId: string;
      orderNumber: string;
      createdAt: string;
      existingReview: { rating: number; comment: string } | null;
    }>
  >([]);
  const [eligibleLoading, setEligibleLoading] = useState(false);
  const [selectedReviewOrderId, setSelectedReviewOrderId] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewSuccess, setReviewSuccess] = useState<string | null>(null);

  const fetchData = async () => {
    try {
      setLoading(true);
      const [menuRes, catRes, recRes, statusRes, ratingsRes] = await Promise.all([
        api.getMenuItems({ includeSoldOut: 'true' }),
        api.getCategories(),
        api.getRecommendations(),
        api.getCanteenStatus(),
        api.getRatingsSummary(),
      ]);

      if (menuRes.success) setMenuItems(menuRes.items);
      if (catRes.success) setCategories(catRes.categories);
      if (recRes.success) setRecommendations(recRes);
      if (statusRes.success && statusRes.settings) setCanteenSettings(statusRes.settings);
      if (ratingsRes.success && ratingsRes.ratings) setRatingsMap(ratingsRes.ratings);
    } catch (err) {
      console.error('Failed to load menu data', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [isAuthenticated]);

  useEffect(() => {
    if (user?.favoriteMenuItems) {
      setFavoritesSet(new Set(user.favoriteMenuItems.map((id) => id.toString())));
    } else {
      setFavoritesSet(new Set());
    }
  }, [user]);

  // Real-time Socket.IO menu & canteen synchronization
  useEffect(() => {
    if (!socket) return;

    const onCreated = (newItem: MenuItem) => {
      setMenuItems((prev) => (prev.some((i) => i._id === newItem._id) ? prev : [newItem, ...prev]));
    };
    const onUpdated = (updatedItem: MenuItem) => {
      setMenuItems((prev) => prev.map((it) => (it._id === updatedItem._id ? updatedItem : it)));
    };
    const onAvail = ({ id, isAvailable, isSoldOut }: any) => {
      setMenuItems((prev) =>
        prev.map((it) => (it._id === id ? { ...it, isAvailable, isSoldOut } : it))
      );
    };
    const onDeleted = ({ id }: any) => {
      setMenuItems((prev) => prev.filter((it) => it._id !== id));
    };
    const onCanteenStatus = (st: any) => {
      setCanteenSettings((prev) =>
        prev
          ? {
              ...prev,
              isOpen: st.isOpen,
              effectivelyOpen: st.effectivelyOpen ?? st.isOpen,
              closureMessage: st.closureMessage ?? prev.closureMessage,
            }
          : st
      );
    };

    const onReviewCreated = (payload: {
      reviewId: string;
      menuItemId: string;
      rating: number;
      comment: string;
      customerDisplayName: string;
      verifiedPurchase: boolean;
      createdAt: string;
      updatedAverageRating: number;
      updatedReviewCount: number;
    }) => {
      if (!payload?.menuItemId) return;
      setRatingsMap((prev) => ({
        ...prev,
        [payload.menuItemId]: {
          avgRating: payload.updatedAverageRating,
          reviewCount: payload.updatedReviewCount,
        },
      }));

      if (detailItemRef.current?._id === payload.menuItemId) {
        setDetailReviews((prev) => {
          const entry = {
            _id: payload.reviewId,
            menuItemId: payload.menuItemId,
            rating: payload.rating,
            comment: payload.comment,
            createdAt: payload.createdAt,
            customerId: { name: payload.customerDisplayName || 'Student' },
          };
          const existingIdx = prev.findIndex((r) => r._id === payload.reviewId);
          if (existingIdx >= 0) {
            const copy = [...prev];
            copy[existingIdx] = entry;
            return copy;
          }
          return [entry, ...prev];
        });
      }
    };

    const onConnect = async () => {
      await fetchData();
      if (detailItemRef.current?._id) {
        try {
          const res = await api.getMenuReviews(detailItemRef.current._id);
          if (res.success && res.reviews) {
            setDetailReviews(res.reviews);
          }
        } catch {
          // Ignore reconnect review refresh failure
        }
      }
    };

    socket.on('menu:item:created', onCreated);
    socket.on('menu:item:updated', onUpdated);
    socket.on('menu:item:availability_changed', onAvail);
    socket.on('menu:item:deleted', onDeleted);
    socket.on('canteen:status_changed', onCanteenStatus);
    socket.on('review:created', onReviewCreated);
    socket.on('connect', onConnect);

    return () => {
      socket.off('menu:item:created', onCreated);
      socket.off('menu:item:updated', onUpdated);
      socket.off('menu:item:availability_changed', onAvail);
      socket.off('menu:item:deleted', onDeleted);
      socket.off('canteen:status_changed', onCanteenStatus);
      socket.off('review:created', onReviewCreated);
      socket.off('connect', onConnect);
    };
  }, [socket]);

  const handleAddToCart = (item: MenuItem, qty = 1, note?: string) => {
    if (item.isSoldOut || !item.isAvailable || item.stockStatus === 'OUT_OF_STOCK') return;
    addItem(item, qty, note);
    setAddedNotice(`Added ${qty}x "${item.name}" to cart`);
    setTimeout(() => setAddedNotice(null), 2500);
  };

  const handleOrderNow = (item: MenuItem, qty = 1, note?: string) => {
    if (item.isSoldOut || !item.isAvailable || item.stockStatus === 'OUT_OF_STOCK') return;
    startDirectCheckout(item, qty, note);
    navigate('/cart?mode=direct');
  };

  const handleToggleFavorite = async (e: React.MouseEvent, menuItemId: string) => {
    e.stopPropagation();
    if (!isAuthenticated) {
      setAddedNotice('Sign in to save favourite items');
      setTimeout(() => setAddedNotice(null), 2500);
      return;
    }
    const res = await api.toggleFavorite(menuItemId);
    if (res.success && Array.isArray(res.favoriteMenuItems)) {
      setFavoritesSet(new Set(res.favoriteMenuItems.map((id: any) => id.toString())));
      refreshUser();
    }
  };

  const openDetailModal = async (item: MenuItem) => {
    setDetailItem(item);
    setDetailNote('');
    setDetailQty(1);
    setDetailReviews([]);
    setEligibleOrders([]);
    setSelectedReviewOrderId('');
    setReviewRating(5);
    setReviewComment('');
    setReviewError(null);
    setReviewSuccess(null);

    const loadReviewsPromise = api
      .getMenuReviews(item._id)
      .then((res) => {
        if (res.success && res.reviews) {
          setDetailReviews(res.reviews);
        }
      })
      .catch(() => {
        // Ignore transient review load failures
      });

    if (isAuthenticated) {
      setEligibleLoading(true);
      try {
        const [, eligRes] = await Promise.all([
          loadReviewsPromise,
          api.getEligibleOrdersForItemReview(item._id).catch(() => null),
        ]);
        if (eligRes?.success && Array.isArray(eligRes.eligibleOrders)) {
          setEligibleOrders(eligRes.eligibleOrders);
          if (eligRes.eligibleOrders.length > 0) {
            const first = eligRes.eligibleOrders[0];
            setSelectedReviewOrderId(first.orderId);
            if (first.existingReview) {
              setReviewRating(first.existingReview.rating);
              setReviewComment(first.existingReview.comment || '');
            }
          }
        }
      } finally {
        setEligibleLoading(false);
      }
    } else {
      await loadReviewsPromise;
    }
  };

  const handleSubmitItemReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailItem || !selectedReviewOrderId) return;
    setReviewError(null);
    setReviewSuccess(null);
    setReviewSubmitting(true);
    try {
      const res = await api.submitReview({
        orderId: selectedReviewOrderId,
        menuItemId: detailItem._id,
        rating: reviewRating,
        comment: reviewComment.trim() || undefined,
      });
      if (!res.success) {
        setReviewError(res.message || 'Could not submit review.');
        return;
      }

      if (res.review) {
        setDetailReviews((prev) => {
          const entry = res.review;
          const idx = prev.findIndex((r) => r._id === entry._id);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = entry;
            return copy;
          }
          return [entry, ...prev];
        });
      }
      if (typeof res.updatedAverageRating === 'number' && typeof res.updatedReviewCount === 'number') {
        setRatingsMap((prev) => ({
          ...prev,
          [detailItem._id]: {
            avgRating: res.updatedAverageRating,
            reviewCount: res.updatedReviewCount,
          },
        }));
      }
      setEligibleOrders((prev) =>
        prev.map((eo) =>
          eo.orderId === selectedReviewOrderId
            ? {
                ...eo,
                existingReview: { rating: reviewRating, comment: reviewComment.trim() },
              }
            : eo
        )
      );
      setReviewSuccess('Thank you! Your verified review has been saved.');
    } catch (err: any) {
      setReviewError(err?.message || 'Failed to submit review.');
    } finally {
      setReviewSubmitting(false);
    }
  };

  const filteredItems = menuItems.filter((item) => {
    const matchesCategory =
      selectedCategory === 'ALL' ||
      (typeof item.category === 'object' && item.category?._id === selectedCategory) ||
      item.category === selectedCategory;

    const matchesDietary = dietaryFilter === 'ALL' || item.dietary === dietaryFilter;
    const matchesFav = !onlyFavorites || favoritesSet.has(item._id);
    const matchesSearch =
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.description.toLowerCase().includes(searchTerm.toLowerCase());

    return matchesCategory && matchesDietary && matchesFav && matchesSearch;
  });

  const isClosed = canteenSettings ? !canteenSettings.effectivelyOpen : false;

  return (
    <div className="min-h-screen bg-slate-50">
      {addedNotice && (
        <div className="fixed bottom-6 right-6 z-50 bg-brand-navy text-white px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-sm font-medium">
          <Check className="w-4 h-4 text-brand-lime" />
          {addedNotice}
        </div>
      )}

      {/* Persistent Canteen Open/Closed Banner */}
      {isClosed && (
        <div className="bg-red-600 text-white px-4 py-3 text-center text-xs sm:text-sm font-semibold flex items-center justify-center gap-2">
          <Store className="w-4 h-4 flex-shrink-0" />
          <span>
            {canteenSettings?.closureMessage || 'Canteen is currently closed.'}
            {canteenSettings?.allowScheduledWhenClosed
              ? ' You can still schedule advance pickup slots for later.'
              : ' Ordering is paused until reopening.'}
          </span>
        </div>
      )}

      {/* Hero Section */}
      <section className="bg-gradient-to-b from-brand-navy via-brand-midnight to-slate-900 text-white pt-12 pb-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-4xl mx-auto text-center">
          <div className="flex items-center justify-center gap-2 mb-4">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-brand-lime/10 border border-brand-lime/30 text-brand-lime text-xs font-semibold">
              <Sparkles className="w-3.5 h-3.5" /> Next-Gen Smart Dining Platform
            </span>
            {canteenSettings && (
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                  isClosed
                    ? 'bg-red-500/20 text-red-200 border border-red-400/40'
                    : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                }`}
              >
                <span className={`w-2 h-2 rounded-full ${isClosed ? 'bg-red-400' : 'bg-emerald-400'}`} />
                {isClosed ? 'Canteen Closed' : 'Kitchen Open'}
              </span>
            )}
          </div>

          <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight mb-4 leading-tight">
            Smart Ordering. Less Waiting.
            <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-lime to-emerald-400">
              Better Dining.
            </span>
          </h1>
          <p className="text-slate-300 text-sm sm:text-base max-w-2xl mx-auto mb-8">
            Skip long canteen lines. Discover daily specials, order from your lecture hall, and collect fresh hot meals at your reserved pickup slot.
          </p>

          <div className="relative max-w-xl mx-auto">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Search burgers, thali, coffee, sandwich, poha..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-12 pr-4 py-3.5 rounded-2xl bg-white text-slate-800 placeholder-slate-400 text-sm font-medium focus:outline-none focus:ring-4 focus:ring-brand-lime/30 shadow-xl"
            />
          </div>
        </div>
      </section>

      {/* Data-Driven Smart Picks Recommendation Section */}
      {recommendations?.sections?.recommendedForYou &&
        recommendations.sections.recommendedForYou.length > 0 && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-6">
            <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center text-amber-500">
                    <Flame className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-slate-900">QuickBite Smart Picks</h3>
                    <p className="text-xs text-slate-500">
                      {recommendations.isColdStart
                        ? `Cold-start campus popularity picks (${recommendations.mealPeriod?.toLowerCase()} window)`
                        : `Personalized from your order history (${recommendations.mealPeriod?.toLowerCase()} window)`}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-semibold text-brand-emerald bg-emerald-50 px-2.5 py-1 rounded-md self-start">
                  {recommendations.strategy === 'PERSONALIZED_HISTORY'
                    ? 'Personalized History'
                    : 'Campus Cold-Start'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                {recommendations.sections.recommendedForYou.map((rec: any) => {
                  const item = menuItems.find((m) => m._id === rec.itemId);
                  if (!item || item.isSoldOut || !item.isAvailable) return null;

                  return (
                    <div
                      key={rec.itemId}
                      onClick={() => openDetailModal(item)}
                      className="p-3.5 rounded-xl border border-slate-100 hover:border-brand-lime/50 bg-slate-50/50 hover:bg-white transition-all flex flex-col justify-between cursor-pointer"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5 gap-1">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-0.5 rounded line-clamp-1">
                            {rec.reason}
                          </span>
                          <span className="text-[11px] text-slate-500 flex items-center gap-0.5 flex-shrink-0">
                            <Clock className="w-3 h-3" /> {item.prepTimeMinutes}m
                          </span>
                        </div>
                        <h4 className="font-semibold text-sm text-slate-900 mb-1">{item.name}</h4>
                        <p className="text-xs font-bold text-brand-navy">₹{item.price}</p>
                      </div>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddToCart(item);
                          }}
                          className="py-1.5 px-2.5 rounded-lg bg-white border border-slate-200 hover:bg-brand-navy hover:text-white hover:border-brand-navy text-xs font-semibold text-slate-700 transition-colors flex items-center justify-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOrderNow(item);
                          }}
                          className="py-1.5 px-2.5 rounded-lg bg-brand-emerald hover:bg-emerald-700 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1"
                        >
                          <Zap className="w-3.5 h-3.5" /> Order Now
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

      {/* Main Menu Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 mb-8">
          <div className="flex items-center gap-2 overflow-x-auto pb-2 w-full lg:w-auto scrollbar-none">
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

          <div className="flex flex-wrap items-center gap-2">
            {isAuthenticated && (
              <button
                onClick={() => setOnlyFavorites(!onlyFavorites)}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                  onlyFavorites
                    ? 'bg-rose-600 text-white border-rose-600'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-rose-300'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${onlyFavorites ? 'fill-white' : 'text-rose-500'}`} />
                Favourites ({favoritesSet.size})
              </button>
            )}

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
        </div>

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
            {filteredItems.map((item) => {
              const ratingInfo = ratingsMap[item._id];
              const isFav = favoritesSet.has(item._id);

              return (
                <div
                  key={item._id}
                  onClick={() => openDetailModal(item)}
                  className="bg-white rounded-2xl overflow-hidden border border-slate-100 hover:border-slate-200 shadow-sm hover:shadow-md transition-all flex flex-col justify-between group cursor-pointer"
                >
                  <div className="relative h-48 w-full bg-slate-100 overflow-hidden">
                    <img
                      src={
                        item.image ||
                        'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80'
                      }
                      alt={item.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md text-white text-[10px] font-bold ${
                          item.dietary === 'VEG'
                            ? 'bg-emerald-600'
                            : item.dietary === 'NON_VEG'
                            ? 'bg-rose-600'
                            : 'bg-green-700'
                        }`}
                      >
                        {item.dietary.replace('_', '-')}
                      </span>
                      {item.isSpecialToday && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-500 text-white text-[10px] font-bold flex items-center gap-0.5">
                          <Flame className="w-3 h-3" /> Special
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleToggleFavorite(e, item._id)}
                      aria-label="Toggle favourite"
                      className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/90 hover:bg-white flex items-center justify-center shadow-sm transition-colors"
                    >
                      <Heart
                        className={`w-4 h-4 ${
                          isFav ? 'text-rose-600 fill-rose-600' : 'text-slate-500'
                        }`}
                      />
                    </button>

                    {(item.isSoldOut || !item.isAvailable || item.stockStatus === 'OUT_OF_STOCK') ? (
                      <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center">
                        <span className="px-3 py-1 rounded-full bg-red-600 text-white text-xs font-bold uppercase tracking-wider">
                          Out of Stock
                        </span>
                      </div>
                    ) : item.stockStatus === 'LOW_STOCK' ? (
                      <div className="absolute bottom-2.5 left-3">
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/95 text-white text-[10px] font-bold uppercase tracking-wider shadow-xs">
                          Low Stock
                        </span>
                      </div>
                    ) : null}
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                        <span className="flex items-center gap-1 font-medium">
                          <Clock className="w-3.5 h-3.5" /> {item.prepTimeMinutes} mins
                        </span>
                        <div className="flex items-center gap-2">
                          {ratingInfo && (
                            <span className="inline-flex items-center gap-0.5 font-bold text-amber-600">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                              {ratingInfo.avgRating} ({ratingInfo.reviewCount})
                            </span>
                          )}
                          {item.discountPercent > 0 && (
                            <span className="text-brand-emerald font-bold">
                              {item.discountPercent}% OFF
                            </span>
                          )}
                        </div>
                      </div>
                      <h3 className="font-bold text-base text-slate-900 mb-1.5 line-clamp-1">
                        {item.name}
                      </h3>
                      <p className="text-xs text-slate-500 line-clamp-2 mb-3 leading-relaxed">
                        {item.description || 'Prepared fresh upon order with quality campus kitchen ingredients.'}
                      </p>
                      {item.allergens && item.allergens.length > 0 && (
                        <p className="text-[11px] text-slate-400 mb-3">
                          Contains: {item.allergens.join(', ')}
                        </p>
                      )}
                    </div>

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

                      <div className="flex items-center gap-2">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddToCart(item);
                          }}
                          disabled={item.isSoldOut || !item.isAvailable || item.stockStatus === 'OUT_OF_STOCK'}
                          className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-brand-navy hover:text-white hover:border-brand-navy text-slate-700 text-xs font-bold transition-all flex items-center gap-1 shadow-xs active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add to Cart
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOrderNow(item);
                          }}
                          disabled={item.isSoldOut || !item.isAvailable || item.stockStatus === 'OUT_OF_STOCK'}
                          className="px-3.5 py-2 rounded-xl bg-brand-emerald hover:bg-emerald-700 text-white text-xs font-bold transition-all flex items-center gap-1 shadow-sm active:scale-95 disabled:opacity-40 disabled:pointer-events-none"
                        >
                          <Zap className="w-3.5 h-3.5" /> Order Now
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Item Detail, Allergens, Special Instructions & Reviews Modal */}
      {detailItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-100 max-h-[90vh] flex flex-col">
            <div className="relative h-48 bg-slate-100 flex-shrink-0">
              <img
                src={
                  detailItem.image ||
                  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80'
                }
                alt={detailItem.name}
                className="w-full h-full object-cover"
              />
              <button
                onClick={() => setDetailItem(null)}
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white text-slate-700 flex items-center justify-center shadow"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-brand-emerald uppercase">
                    {detailItem.dietary.replace('_', ' ')} · {detailItem.prepTimeMinutes} mins prep
                  </span>
                  <span className="text-lg font-black text-brand-navy">
                    ₹
                    {detailItem.discountPercent > 0
                      ? Math.round(detailItem.price * (1 - detailItem.discountPercent / 100))
                      : detailItem.price}
                  </span>
                </div>
                <h3 className="text-xl font-extrabold text-slate-900 mt-1">{detailItem.name}</h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{detailItem.description}</p>
              </div>

              {detailItem.allergens && detailItem.allergens.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start gap-2">
                  <Info className="w-4 h-4 flex-shrink-0 mt-0.5" />
                  <div>
                    <strong className="block">Verified Allergen Notice</strong>
                    <span>Contains: {detailItem.allergens.join(', ')}</span>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Kitchen Customization / Instructions (Optional)
                </label>
                <input
                  type="text"
                  value={detailNote}
                  onChange={(e) => setDetailNote(e.target.value)}
                  placeholder="e.g., Less spicy, no onions, less sugar..."
                  maxLength={180}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs"
                />
              </div>

              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 border border-slate-200 rounded-xl px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                    className="px-2 font-bold text-slate-600"
                  >
                    -
                  </button>
                  <span className="text-sm font-bold w-6 text-center">{detailQty}</span>
                  <button
                    type="button"
                    onClick={() => setDetailQty((q) => q + 1)}
                    className="px-2 font-bold text-slate-600"
                  >
                    +
                  </button>
                </div>
                <button
                  type="button"
                  disabled={
                    detailItem.isSoldOut ||
                    !detailItem.isAvailable ||
                    detailItem.stockStatus === 'OUT_OF_STOCK'
                  }
                  onClick={() => {
                    handleAddToCart(detailItem, detailQty, detailNote.trim() || undefined);
                    setDetailItem(null);
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white text-xs font-bold disabled:opacity-40"
                >
                  {detailItem.isSoldOut || !detailItem.isAvailable || detailItem.stockStatus === 'OUT_OF_STOCK'
                    ? 'Sold Out'
                    : 'Add to Cart'}
                </button>
                <button
                  type="button"
                  disabled={
                    detailItem.isSoldOut ||
                    !detailItem.isAvailable ||
                    detailItem.stockStatus === 'OUT_OF_STOCK'
                  }
                  onClick={() => {
                    const note = detailNote.trim() || undefined;
                    setDetailItem(null);
                    handleOrderNow(detailItem, detailQty, note);
                  }}
                  className="flex-1 py-2.5 px-3 rounded-xl bg-brand-emerald hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1 disabled:opacity-40"
                >
                  <Zap className="w-3.5 h-3.5" /> Order Now
                </button>
              </div>

              {/* Write a Review (Verified Completed Purchases) */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Write a Review
                </h4>
                {!isAuthenticated ? (
                  <p className="text-xs text-slate-500 bg-slate-50 px-3 py-2 rounded-xl">
                    Sign in and complete an order containing {detailItem.name} to leave a verified review.
                  </p>
                ) : eligibleLoading ? (
                  <p className="text-xs text-slate-400">Checking your completed orders...</p>
                ) : eligibleOrders.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-slate-50 px-3 py-2 rounded-xl">
                    Reviews are unlocked once you complete an order containing {detailItem.name}.
                  </p>
                ) : (
                  <form onSubmit={handleSubmitItemReview} className="space-y-2.5 bg-slate-50/80 p-3 rounded-2xl border border-slate-100">
                    {eligibleOrders.length > 1 && (
                      <div>
                        <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                          Select Completed Order
                        </label>
                        <select
                          value={selectedReviewOrderId}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setSelectedReviewOrderId(nextId);
                            const found = eligibleOrders.find((eo) => eo.orderId === nextId);
                            if (found?.existingReview) {
                              setReviewRating(found.existingReview.rating);
                              setReviewComment(found.existingReview.comment || '');
                            } else {
                              setReviewRating(5);
                              setReviewComment('');
                            }
                            setReviewError(null);
                            setReviewSuccess(null);
                          }}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800"
                        >
                          {eligibleOrders.map((eo) => (
                            <option key={eo.orderId} value={eo.orderId}>
                              #{eo.orderNumber} · {new Date(eo.createdAt).toLocaleDateString()}
                              {eo.existingReview ? ' (Reviewed)' : ''}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-slate-600">Your Rating</span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((starVal) => (
                          <button
                            key={starVal}
                            type="button"
                            onClick={() => setReviewRating(starVal)}
                            aria-label={`Rate ${starVal} stars`}
                            className="p-0.5 transition-transform hover:scale-110"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                starVal <= reviewRating
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <textarea
                        rows={2}
                        maxLength={400}
                        value={reviewComment}
                        onChange={(e) => setReviewComment(e.target.value)}
                        placeholder={`How was your ${detailItem.name}?`}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 resize-none"
                      />
                      <div className="flex items-center justify-between mt-1">
                        <span className="text-[10px] text-slate-400">{reviewComment.length}/400</span>
                        <button
                          type="submit"
                          disabled={reviewSubmitting}
                          className="px-3 py-1.5 rounded-lg bg-brand-navy hover:bg-brand-midnight text-white text-xs font-bold disabled:opacity-50"
                        >
                          {reviewSubmitting
                            ? 'Saving...'
                            : eligibleOrders.find((eo) => eo.orderId === selectedReviewOrderId)?.existingReview
                            ? 'Update Review'
                            : 'Submit Review'}
                        </button>
                      </div>
                    </div>

                    {reviewError && <p className="text-[11px] text-rose-600 font-semibold">{reviewError}</p>}
                    {reviewSuccess && <p className="text-[11px] text-emerald-700 font-semibold">{reviewSuccess}</p>}
                  </form>
                )}
              </div>

              {/* Real Customer Reviews */}
              <div className="pt-3 border-t border-slate-100">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Verified Student Reviews ({detailReviews.length})
                </h4>
                {detailReviews.length === 0 ? (
                  <p className="text-xs text-slate-400">No reviews submitted yet for this item.</p>
                ) : (
                  <div className="space-y-2 max-h-36 overflow-y-auto">
                    {detailReviews.map((rev) => (
                      <div key={rev._id} className="p-2.5 rounded-xl bg-slate-50 text-xs">
                        <div className="flex items-center justify-between mb-0.5">
                          <span className="font-bold text-slate-800">{rev.customerId?.name || 'Student'}</span>
                          <span className="text-amber-600 font-bold">{'★'.repeat(rev.rating)}</span>
                        </div>
                        {rev.comment && <p className="text-slate-600">{rev.comment}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
