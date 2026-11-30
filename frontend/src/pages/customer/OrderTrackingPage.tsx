import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { CheckCircle2, Clock, ChefHat, PackageCheck, AlertCircle, ArrowLeft, ShieldCheck, QrCode } from 'lucide-react';
import { api } from '../../services/api.js';
import { useSocket } from '../../contexts/SocketContext.js';
import { Order } from '../../types/index.js';

export const OrderTrackingPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { socket, joinOrderRoom, leaveOrderRoom } = useSocket();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;

    const fetchOrder = async () => {
      try {
        setLoading(true);
        const res = await api.getOrderById(id);
        if (res.success && res.order) {
          setOrder(res.order);
        } else {
          setError(res.error || 'Order not found');
        }
      } catch (err: any) {
        setError(err.message || 'Error fetching order');
      } finally {
        setLoading(false);
      }
    };

    fetchOrder();
    joinOrderRoom(id);

    return () => {
      leaveOrderRoom(id);
    };
  }, [id]);

  // Real-time updates via Socket.IO
  useEffect(() => {
    if (!socket) return;

    socket.on('order:status_updated', (updatedOrder: Order) => {
      if (updatedOrder._id === id) {
        setOrder(updatedOrder);
      }
    });

    return () => {
      socket.off('order:status_updated');
    };
  }, [socket, id]);

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-20 text-center">
        <div className="w-12 h-12 border-4 border-brand-navy border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-sm text-slate-500 font-medium">Connecting to kitchen live stream...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center">
        <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-800 mb-2">Order Not Found</h2>
        <p className="text-xs text-slate-500 mb-6">{error || 'Unable to locate this order.'}</p>
        <Link to="/" className="text-sm font-semibold text-brand-navy hover:underline">
          Return to Menu
        </Link>
      </div>
    );
  }

  const stages = [
    { key: 'PLACED', label: 'Order Placed', icon: Clock },
    { key: 'CONFIRMED', label: 'Confirmed', icon: CheckCircle2 },
    { key: 'PREPARING', label: 'Kitchen Preparing', icon: ChefHat },
    { key: 'READY', label: 'Ready for Pickup', icon: PackageCheck },
    { key: 'COMPLETED', label: 'Completed', icon: CheckCircle2 },
  ];

  const currentStageIndex = stages.findIndex((s) => s.key === order.status);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <Link to="/orders" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-brand-navy mb-6">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to My Orders
      </Link>

      {/* Main Status Card */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden mb-6">
        {/* Token Banner */}
        <div className="bg-brand-navy text-white p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="text-center sm:text-left">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-lime">
              Live Order Tracking
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-0.5">Order #{order.orderNumber}</h1>
            <p className="text-xs text-slate-400 mt-1">
              Estimated Ready: {new Date(order.estimatedReadyTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </p>
          </div>

          {/* Big Token Display */}
          <div className="bg-brand-midnight/90 border border-slate-700/60 rounded-2xl px-6 py-3 text-center shadow-inner">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 block">
              Pickup Token
            </span>
            <span className="text-3xl sm:text-4xl font-black text-brand-lime tracking-tight">
              {order.token}
            </span>
          </div>
        </div>

        {/* Status Stepper */}
        <div className="p-6 sm:p-8">
          <div className="relative flex items-center justify-between mb-8">
            <div className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-slate-100 w-full z-0" />
            <div
              className="absolute left-0 top-1/2 -translate-y-1/2 h-1 bg-brand-emerald transition-all duration-500 z-0"
              style={{
                width: `${(Math.max(0, currentStageIndex) / (stages.length - 1)) * 100}%`,
              }}
            />

            {stages.map((stage, idx) => {
              const isPassed = idx <= currentStageIndex;
              const isCurrent = idx === currentStageIndex;
              const IconComponent = stage.icon;

              return (
                <div key={stage.key} className="relative z-10 flex flex-col items-center">
                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center transition-all ${
                      isCurrent
                        ? 'bg-brand-emerald text-white ring-4 ring-emerald-100 scale-110'
                        : isPassed
                        ? 'bg-brand-navy text-white'
                        : 'bg-white border-2 border-slate-200 text-slate-400'
                    }`}
                  >
                    <IconComponent className="w-4 h-4" />
                  </div>
                  <span
                    className={`text-[10px] sm:text-xs font-semibold mt-2 text-center max-w-[70px] ${
                      isCurrent ? 'text-brand-emerald font-bold' : isPassed ? 'text-brand-navy' : 'text-slate-400'
                    }`}
                  >
                    {stage.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Action Notification if READY */}
          {order.status === 'READY' && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center justify-between gap-4 mb-6 animate-pulse">
              <div className="flex items-center gap-3">
                <PackageCheck className="w-6 h-6 text-emerald-600 flex-shrink-0" />
                <div>
                  <h4 className="font-bold text-sm">Your order is ready for collection!</h4>
                  <p className="text-xs text-emerald-700">Please present token {order.token} or scan QR at the counter.</p>
                </div>
              </div>
            </div>
          )}

          {/* QR Pickup Token Verification Box */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-brand-navy">
                <QrCode className="w-5 h-5" />
              </div>
              <div>
                <span className="text-xs font-bold text-slate-800">Counter QR Handover Token</span>
                <p className="text-[11px] font-mono text-slate-500">{order.qrCodeToken}</p>
              </div>
            </div>
            <span className="text-xs font-semibold text-brand-emerald bg-emerald-50 px-3 py-1 rounded-lg">
              Verified Pickup Ready
            </span>
          </div>
        </div>
      </div>

      {/* Order Item Details */}
      <div className="bg-white rounded-3xl border border-slate-100 p-6 sm:p-8 shadow-sm">
        <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider mb-4">
          Order Summary & Payment
        </h3>

        <div className="divide-y divide-slate-100 mb-6">
          {order.items.map((it, idx) => (
            <div key={idx} className="py-3 flex items-center justify-between text-sm">
              <div>
                <span className="font-semibold text-slate-800">{it.quantity}x {it.name}</span>
                {it.customization && (
                  <p className="text-xs text-slate-400 italic">"{it.customization}"</p>
                )}
              </div>
              <span className="font-semibold text-slate-900">₹{it.itemSubtotal}</span>
            </div>
          ))}
        </div>

        <div className="space-y-2 pt-3 border-t border-slate-100 text-sm">
          <div className="flex justify-between text-slate-500">
            <span>Subtotal</span>
            <span>₹{order.subtotal}</span>
          </div>
          <div className="flex justify-between text-slate-500">
            <span>Tax (5% GST)</span>
            <span>₹{order.tax}</span>
          </div>
          <div className="flex justify-between font-extrabold text-base text-brand-navy pt-2 border-t border-slate-100">
            <span>Total Paid</span>
            <span>₹{order.totalAmount}</span>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
          <span className="flex items-center gap-1 font-medium">
            <ShieldCheck className="w-4 h-4 text-brand-emerald" />
            Payment Status: <strong className="text-brand-emerald font-bold">{order.paymentStatus}</strong>
          </span>
          <span>Pickup: <strong>{order.pickupPreference}</strong> {order.pickupSlot?.slotWindow ? `(${order.pickupSlot.slotWindow})` : ''}</span>
        </div>
      </div>
    </div>
  );
};
