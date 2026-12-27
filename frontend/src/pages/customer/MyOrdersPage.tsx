import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Clock, ArrowRight, RotateCcw } from 'lucide-react';
import { api } from '../../services/api.js';
import { useCart } from '../../contexts/CartContext.js';
import { Order, MenuItem } from '../../types/index.js';

export const MyOrdersPage: React.FC = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [menuById, setMenuById] = useState<Record<string, MenuItem>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const { addItem } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    const fetchOrders = async () => {
      try {
        setLoading(true);
        const [ordersRes, menuRes] = await Promise.all([api.getMyOrders(), api.getMenuItems()]);
        if (ordersRes.success && ordersRes.orders) {
          setOrders(ordersRes.orders);
        }
        if (menuRes.success && menuRes.items) {
          const map: Record<string, MenuItem> = {};
          menuRes.items.forEach((m: MenuItem) => {
            map[m._id] = m;
          });
          setMenuById(map);
        }
      } catch (err) {
        console.error('Failed to load orders', err);
      } finally {
        setLoading(false);
      }
    };

    fetchOrders();
  }, []);

  const handleOrderAgain = (order: Order) => {
    let added = 0;
    for (const it of order.items) {
      const liveItem = menuById[it.menuItemId];
      if (liveItem && liveItem.isAvailable && !liveItem.isSoldOut) {
        addItem(liveItem, it.quantity, it.customization);
        added += 1;
      }
    }
    if (added > 0) {
      navigate('/cart');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">My Campus Orders</h1>
          <p className="text-xs text-slate-500 mt-1">
            Track active dining orders, review digital receipts &amp; reorder favourites
          </p>
        </div>
        <Link
          to="/"
          className="px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white text-xs font-semibold transition-colors"
        >
          Order Food
        </Link>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="bg-white rounded-2xl h-28 animate-pulse border border-slate-100" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-slate-100">
          <Clock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-700">No orders placed yet</h3>
          <p className="text-xs text-slate-500 mt-1 mb-4">
            You haven&apos;t placed any food orders today.
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-navy text-white text-xs font-semibold"
          >
            Browse Menu <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => {
            const isCompleted = order.status === 'COMPLETED';
            const isReady = order.status === 'READY';
            const isCancelled = order.status === 'CANCELLED';

            return (
              <div
                key={order._id}
                className="bg-white rounded-2xl border border-slate-100 p-5 shadow-sm hover:border-slate-200 transition-all flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <span className="font-mono text-xs font-bold text-brand-navy">
                      #{order.orderNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-brand-navy/5 text-brand-navy text-xs font-black">
                      Token {order.token}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                        isCancelled
                          ? 'bg-red-100 text-red-700'
                          : isCompleted
                          ? 'bg-slate-100 text-slate-600'
                          : isReady
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {order.status}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                      {order.paymentStatus.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 font-medium line-clamp-1 mb-1">
                    {order.items.map((it) => `${it.quantity}x ${it.name}`).join(', ')}
                  </p>

                  {order.specialInstructions && (
                    <p className="text-[11px] text-amber-700 italic line-clamp-1 mb-1">
                      Note: &ldquo;{order.specialInstructions}&rdquo;
                    </p>
                  )}

                  <span className="text-[11px] text-slate-400">
                    {new Date(order.createdAt).toLocaleDateString([], {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end pt-3 sm:pt-0 border-t sm:border-0 border-slate-100">
                  <span className="text-base font-extrabold text-brand-navy">
                    ₹{order.totalAmount}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOrderAgain(order)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reorder
                  </button>
                  <Link
                    to={`/orders/${order._id}`}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-brand-navy hover:text-white text-slate-700 text-xs font-semibold transition-colors"
                  >
                    Track &amp; QR <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
