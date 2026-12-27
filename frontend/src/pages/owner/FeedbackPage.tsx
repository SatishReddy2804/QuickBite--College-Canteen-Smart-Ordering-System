import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Star, Search, MessageSquare, RefreshCw, UtensilsCrossed, Bell } from 'lucide-react';
import { api } from '../../services/api.js';
import { OrderFeedback, MenuItem } from '../../types/index.js';
import { useSocket } from '../../contexts/SocketContext.js';

interface OwnerItemReviewRecord {
  _id: string;
  menuItemId?: { _id: string; name: string; price?: number } | string;
  customerId?: { _id: string; name: string } | string;
  orderId?: { _id: string; orderNumber?: string } | string;
  rating: number;
  comment?: string;
  createdAt: string;
}

export const FeedbackPage: React.FC = () => {
  const { socket } = useSocket();
  const [activeTab, setActiveTab] = useState<'order' | 'item'>('order');

  // Existing Order Feedback state (preserved intact)
  const [feedbacks, setFeedbacks] = useState<OrderFeedback[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [ratingFilter, setRatingFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Food Item Reviews state
  const [itemReviews, setItemReviews] = useState<OwnerItemReviewRecord[]>([]);
  const [itemSummary, setItemSummary] = useState<{ totalCount: number; averageRating: number }>({
    totalCount: 0,
    averageRating: 0,
  });
  const [itemLoading, setItemLoading] = useState(false);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [itemMenuFilter, setItemMenuFilter] = useState('ALL');
  const [itemRatingFilter, setItemRatingFilter] = useState('ALL');
  const [itemSearch, setItemSearch] = useState('');
  const [itemStartDate, setItemStartDate] = useState('');
  const [itemEndDate, setItemEndDate] = useState('');
  const [liveNotice, setLiveNotice] = useState<string | null>(null);

  const fetchFeedback = useCallback(async () => {
    try {
      setLoading(true);
      const params: Record<string, string> = {};
      if (ratingFilter !== 'ALL') params.rating = ratingFilter;
      if (search) params.search = search;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await api.getOwnerOrderFeedback(params);
      if (res.success) {
        setFeedbacks(res.feedbacks || []);
        setSummary(res.summary || null);
      }
    } finally {
      setLoading(false);
    }
  }, [ratingFilter, search, startDate, endDate]);

  const fetchItemReviews = useCallback(async () => {
    try {
      setItemLoading(true);
      const params: Record<string, string> = {};
      if (itemMenuFilter !== 'ALL') params.menuItemId = itemMenuFilter;
      if (itemRatingFilter !== 'ALL') params.rating = itemRatingFilter;
      if (itemSearch) params.search = itemSearch;
      if (itemStartDate) params.startDate = itemStartDate;
      if (itemEndDate) params.endDate = itemEndDate;

      const res = await api.getOwnerItemReviews(params);
      if (res.success) {
        setItemReviews(res.reviews || []);
        setItemSummary(res.summary || { totalCount: 0, averageRating: 0 });
      }
    } finally {
      setItemLoading(false);
    }
  }, [itemMenuFilter, itemRatingFilter, itemSearch, itemStartDate, itemEndDate]);

  useEffect(() => {
    fetchFeedback();
  }, [fetchFeedback]);

  useEffect(() => {
    api
      .getMenuItems()
      .then((res) => {
        if (res.success && Array.isArray(res.items)) {
          setMenuItems(res.items);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (activeTab === 'item') {
      fetchItemReviews();
    }
  }, [activeTab, fetchItemReviews]);

  useEffect(() => {
    if (!socket) return;

    const onReviewCreated = (payload: {
      reviewId: string;
      menuItemId: string;
      rating: number;
      comment: string;
      customerDisplayName: string;
      createdAt: string;
    }) => {
      if (!payload?.menuItemId) return;
      const matchedItem = menuItems.find((m) => m._id === payload.menuItemId);
      setLiveNotice(
        `New ${payload.rating}★ review for ${matchedItem?.name || 'menu item'} by ${
          payload.customerDisplayName || 'Student'
        }`
      );
      setTimeout(() => setLiveNotice(null), 5000);
      fetchItemReviews();
    };

    socket.on('review:created', onReviewCreated);
    return () => {
      socket.off('review:created', onReviewCreated);
    };
  }, [socket, menuItems, fetchItemReviews]);

  const groupedByItem = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number; sum: number }>();
    for (const r of itemReviews) {
      const id = typeof r.menuItemId === 'object' ? r.menuItemId?._id : r.menuItemId;
      const name = typeof r.menuItemId === 'object' ? r.menuItemId?.name : 'Menu Item';
      if (!id) continue;
      const curr = map.get(id) || { id, name: name || 'Menu Item', count: 0, sum: 0 };
      curr.count += 1;
      curr.sum += Number(r.rating || 0);
      map.set(id, curr);
    }
    return Array.from(map.values()).map((entry) => ({
      ...entry,
      avg: Math.round((entry.sum / entry.count) * 10) / 10,
    }));
  }, [itemReviews]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">Customer Feedback & Item Reviews</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Verified post-order ratings and real-time per-dish student reviews
          </p>
        </div>
        <button
          onClick={() => (activeTab === 'order' ? fetchFeedback() : fetchItemReviews())}
          className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Tab Switcher */}
      <div className="flex items-center gap-2 bg-white p-1.5 rounded-2xl border border-slate-200/80 w-fit">
        <button
          type="button"
          onClick={() => setActiveTab('order')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
            activeTab === 'order'
              ? 'bg-brand-navy text-white'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <MessageSquare className="w-3.5 h-3.5" /> Order Feedback
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('item')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
            activeTab === 'item'
              ? 'bg-brand-navy text-white'
              : 'text-slate-600 hover:bg-slate-50'
          }`}
        >
          <UtensilsCrossed className="w-3.5 h-3.5" /> Food Item Reviews
        </button>
      </div>

      {liveNotice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-2.5 rounded-2xl text-xs font-semibold flex items-center gap-2">
          <Bell className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{liveNotice}</span>
        </div>
      )}

      {activeTab === 'order' ? (
        <>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
            Overall Average
          </span>
          <div className="text-xl font-black text-brand-navy flex items-center gap-1.5">
            {summary?.averageOverall ?? 0} <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
          </div>
          <p className="text-[10px] text-slate-400 mt-0.5">{summary?.totalCount ?? 0} total reviews</p>
        </div>

        {[
          { label: 'Food Quality', val: summary?.averageFoodQuality ?? 0 },
          { label: 'Taste', val: summary?.averageTaste ?? 0 },
          { label: 'Packaging', val: summary?.averagePackaging ?? 0 },
          { label: 'Pickup Speed', val: summary?.averagePickupExperience ?? 0 },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
              {kpi.label}
            </span>
            <div className="text-xl font-black text-brand-navy">{kpi.val}/5</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by order # or comment..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200"
          />
        </div>

        <select
          value={ratingFilter}
          onChange={(e) => setRatingFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
        >
          <option value="ALL">All Star Ratings</option>
          <option value="5">5 Stars</option>
          <option value="4">4 Stars</option>
          <option value="3">3 Stars</option>
          <option value="2">2 Stars</option>
          <option value="1">1 Star</option>
        </select>

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-2 py-2 rounded-xl border border-slate-200 text-xs"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-2 py-2 rounded-xl border border-slate-200 text-xs"
          />
        </div>
      </div>

      {/* Feedback List */}
      <div className="space-y-3">
        {loading ? (
          <div className="bg-white rounded-3xl p-12 text-center text-xs text-slate-400 border border-slate-200/80">
            Loading customer feedback...
          </div>
        ) : feedbacks.length === 0 ? (
          <div className="bg-white rounded-3xl p-12 text-center text-xs text-slate-400 border border-slate-200/80">
            <MessageSquare className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            No customer feedback records found.
          </div>
        ) : (
          feedbacks.map((fb) => {
            const cust = typeof fb.customerId === 'object' ? fb.customerId : null;
            const ord = typeof fb.orderId === 'object' ? fb.orderId : null;
            return (
              <div
                key={fb._id}
                className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-brand-navy">#{fb.orderNumber}</span>
                    <span className="text-slate-600 font-semibold">
                      {cust?.name || 'Customer'}
                    </span>
                    {ord && (
                      <span className="text-[11px] text-slate-400">
                        · ₹{ord.totalAmount} ({ord.items?.map((i) => `${i.quantity}x ${i.name}`).join(', ')})
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1 font-black text-amber-600">
                    <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                    {fb.overallRating}/5
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-[11px] text-slate-500">
                  <span>Food: <strong>{fb.foodQualityRating}/5</strong></span>
                  <span>Taste: <strong>{fb.tasteRating}/5</strong></span>
                  <span>Packaging: <strong>{fb.packagingRating}/5</strong></span>
                  <span>Pickup: <strong>{fb.pickupExperienceRating}/5</strong></span>
                  <span className="ml-auto">{new Date(fb.createdAt).toLocaleString()}</span>
                </div>

                {fb.comment && (
                  <p className="text-slate-800 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    &ldquo;{fb.comment}&rdquo;
                  </p>
                )}
                {fb.suggestions && (
                  <p className="text-[11px] text-amber-800 bg-amber-50/70 px-3 py-2 rounded-xl">
                    <strong>Suggestion:</strong> {fb.suggestions}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>
        </>
      ) : (
        <div className="space-y-6">
          {/* Item Reviews KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-1">
                Average Item Rating
              </span>
              <div className="text-xl font-black text-brand-navy flex items-center gap-1.5">
                {itemSummary.averageRating ?? 0}{' '}
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
              </div>
              <p className="text-[10px] text-slate-400 mt-0.5">
                {itemSummary.totalCount ?? 0} verified dish reviews
              </p>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs sm:col-span-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-2">
                Reviewed Dishes Breakdown
              </span>
              {groupedByItem.length === 0 ? (
                <p className="text-xs text-slate-400">No dish breakdown for current filters.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {groupedByItem.slice(0, 6).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setItemMenuFilter(itemMenuFilter === g.id ? 'ALL' : g.id)}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors ${
                        itemMenuFilter === g.id
                          ? 'bg-brand-navy text-white border-brand-navy'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {g.name} · {g.avg}★ ({g.count})
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Item Reviews Filters */}
          <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs grid grid-cols-1 md:grid-cols-5 gap-3">
            <div className="relative md:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search item reviews..."
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200"
              />
            </div>

            <select
              value={itemMenuFilter}
              onChange={(e) => setItemMenuFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
            >
              <option value="ALL">All Menu Items</option>
              {menuItems.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.name}
                </option>
              ))}
            </select>

            <select
              value={itemRatingFilter}
              onChange={(e) => setItemRatingFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
            >
              <option value="ALL">All Ratings</option>
              <option value="5">5 Stars</option>
              <option value="4">4 Stars</option>
              <option value="3">3 Stars</option>
              <option value="2">2 Stars</option>
              <option value="1">1 Star</option>
            </select>

            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={itemStartDate}
                onChange={(e) => setItemStartDate(e.target.value)}
                className="w-full px-2 py-2 rounded-xl border border-slate-200 text-xs"
              />
              <input
                type="date"
                value={itemEndDate}
                onChange={(e) => setItemEndDate(e.target.value)}
                className="w-full px-2 py-2 rounded-xl border border-slate-200 text-xs"
              />
            </div>
          </div>

          {/* Item Reviews List */}
          <div className="space-y-3">
            {itemLoading ? (
              <div className="bg-white rounded-3xl p-12 text-center text-xs text-slate-400 border border-slate-200/80">
                Loading food item reviews...
              </div>
            ) : itemReviews.length === 0 ? (
              <div className="bg-white rounded-3xl p-12 text-center text-xs text-slate-400 border border-slate-200/80">
                <UtensilsCrossed className="w-8 h-8 mx-auto mb-2 text-slate-300" />
                No food item reviews found.
              </div>
            ) : (
              itemReviews.map((rev) => {
                const dish = typeof rev.menuItemId === 'object' ? rev.menuItemId : null;
                const cust = typeof rev.customerId === 'object' ? rev.customerId : null;
                const ord = typeof rev.orderId === 'object' ? rev.orderId : null;
                return (
                  <div
                    key={rev._id}
                    className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-brand-navy text-sm">
                          {dish?.name || 'Menu Item'}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                          Verified Purchase
                        </span>
                        {ord?.orderNumber && (
                          <span className="font-mono text-[11px] text-slate-500">
                            #{ord.orderNumber}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 font-black text-amber-600">
                        <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                        {rev.rating}/5
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>By {cust?.name || 'Student'}</span>
                      <span>{new Date(rev.createdAt).toLocaleString()}</span>
                    </div>
                    {rev.comment && (
                      <p className="text-slate-800 bg-slate-50 p-3 rounded-xl border border-slate-100">
                        &ldquo;{rev.comment}&rdquo;
                      </p>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
