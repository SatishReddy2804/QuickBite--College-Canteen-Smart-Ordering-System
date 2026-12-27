import React, { useState, useEffect } from 'react';
import { Star, Search, MessageSquare, RefreshCw } from 'lucide-react';
import { api } from '../../services/api.js';
import { OrderFeedback } from '../../types/index.js';

export const FeedbackPage: React.FC = () => {
  const [feedbacks, setFeedbacks] = useState<OrderFeedback[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [ratingFilter, setRatingFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const fetchFeedback = async () => {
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
  };

  useEffect(() => {
    fetchFeedback();
  }, [ratingFilter, search, startDate, endDate]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">Customer Order Feedback</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Verified post-order ratings across food quality, taste, packaging, and pickup speed
          </p>
        </div>
        <button
          onClick={fetchFeedback}
          className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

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
    </div>
  );
};
