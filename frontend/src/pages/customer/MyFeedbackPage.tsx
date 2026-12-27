import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Star, MessageSquare, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { api } from '../../services/api.js';
import { Order, OrderFeedback } from '../../types/index.js';

export const MyFeedbackPage: React.FC = () => {
  const [feedbacks, setFeedbacks] = useState<OrderFeedback[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true);
        const [fbRes, ordRes] = await Promise.all([api.getMyOrderFeedback(), api.getMyOrders()]);
        if (fbRes?.success && fbRes.feedbacks) setFeedbacks(fbRes.feedbacks);
        if (ordRes?.success && ordRes.orders) setOrders(ordRes.orders);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const reviewedOrderIds = new Set(
    feedbacks.map((f) => (typeof f.orderId === 'object' ? f.orderId._id : f.orderId))
  );
  const eligiblePendingOrders = orders.filter(
    (o) => o.status === 'COMPLETED' && !reviewedOrderIds.has(o._id)
  );

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">My Order Feedback</h1>
          <p className="text-xs text-slate-500 mt-1">
            Review your submitted canteen ratings or share feedback on completed orders
          </p>
        </div>
        <Link
          to="/orders"
          className="px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white text-xs font-semibold"
        >
          View All Orders
        </Link>
      </div>

      {/* Orders awaiting feedback */}
      {!loading && eligiblePendingOrders.length > 0 && (
        <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-5 space-y-3">
          <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-amber-600" /> Completed Orders Awaiting Your Feedback ({eligiblePendingOrders.length})
          </h2>
          <div className="space-y-2">
            {eligiblePendingOrders.map((ord) => (
              <div
                key={ord._id}
                className="bg-white rounded-xl p-3.5 border border-amber-200/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="text-xs">
                  <span className="font-mono font-bold text-brand-navy">#{ord.orderNumber}</span>
                  <span className="text-slate-500 ml-2">
                    {ord.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                  </span>
                </div>
                <Link
                  to={`/orders/${ord._id}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-brand-emerald text-white text-xs font-bold self-start sm:self-auto"
                >
                  Rate Order <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Submitted feedback */}
      <div className="space-y-4">
        <h2 className="text-sm font-extrabold text-slate-800 uppercase tracking-wider">
          Submitted Feedback ({feedbacks.length})
        </h2>

        {loading ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div key={n} className="h-28 bg-white rounded-2xl border border-slate-100 animate-pulse" />
            ))}
          </div>
        ) : feedbacks.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-100 p-12 text-center">
            <MessageSquare className="w-10 h-10 text-slate-300 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-700">No feedback submitted yet</p>
            <p className="text-xs text-slate-400 mt-1">
              Once an order is completed, you can rate food quality, taste, packaging, and pickup speed.
            </p>
          </div>
        ) : (
          feedbacks.map((fb) => {
            const ordObj = typeof fb.orderId === 'object' ? fb.orderId : null;
            const orderIdStr = ordObj ? ordObj._id : (fb.orderId as string);
            return (
              <div
                key={fb._id}
                className="bg-white rounded-2xl border border-slate-100 p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-brand-navy">
                      #{fb.orderNumber}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold">
                      <CheckCircle2 className="w-3 h-3" /> Submitted
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-xs font-black text-amber-600">
                    <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                    {fb.overallRating}/5 Overall
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 text-[11px] text-slate-600">
                  <span>Food Quality: <strong>{fb.foodQualityRating}/5</strong></span>
                  <span>Taste: <strong>{fb.tasteRating}/5</strong></span>
                  <span>Packaging: <strong>{fb.packagingRating}/5</strong></span>
                  <span>Pickup: <strong>{fb.pickupExperienceRating}/5</strong></span>
                </div>

                {fb.comment && <p className="text-xs text-slate-700">&ldquo;{fb.comment}&rdquo;</p>}
                {fb.suggestions && (
                  <p className="text-[11px] text-slate-500 italic">Suggestion: {fb.suggestions}</p>
                )}

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                  <span>{new Date(fb.createdAt).toLocaleString()}</span>
                  <Link
                    to={`/orders/${orderIdStr}`}
                    className="font-bold text-brand-navy hover:underline"
                  >
                    View / Edit Order Feedback →
                  </Link>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
