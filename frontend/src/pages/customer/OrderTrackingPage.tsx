import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  Clock,
  ChefHat,
  PackageCheck,
  AlertCircle,
  ArrowLeft,
  ShieldCheck,
  Printer,
  Star,
  XCircle,
  FlaskConical,
} from 'lucide-react';
import { api } from '../../services/api.js';
import { useSocket } from '../../contexts/SocketContext.js';
import { useAuth } from '../../contexts/AuthContext.js';
import { loadRazorpayCheckout } from '../../services/razorpay.js';
import { Order } from '../../types/index.js';

export const OrderTrackingPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { socket, joinOrderRoom, leaveOrderRoom } = useSocket();
  const { user } = useAuth();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [retryingPay, setRetryingPay] = useState<boolean>(false);

  // Review state per menuItemId
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [reviewedItems, setReviewedItems] = useState<Record<string, boolean>>({});

  const fetchOrder = async () => {
    if (!id) return;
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

  useEffect(() => {
    fetchOrder();
    if (id) joinOrderRoom(id);
    return () => {
      if (id) leaveOrderRoom(id);
    };
  }, [id]);

  useEffect(() => {
    if (!socket || !id) return;

    const onOrderUpdate = (updatedOrder: Order) => {
      if (updatedOrder._id === id) {
        setOrder(updatedOrder);
      }
    };
    const onPaymentUpdate = (payload: any) => {
      if (payload.orderId === id) {
        fetchOrder();
      }
    };
    const onReconnect = () => {
      joinOrderRoom(id);
      fetchOrder();
    };

    socket.on('order:status_updated', onOrderUpdate);
    socket.on('payment:updated', onPaymentUpdate);
    socket.on('connect', onReconnect);

    return () => {
      socket.off('order:status_updated', onOrderUpdate);
      socket.off('payment:updated', onPaymentUpdate);
      socket.off('connect', onReconnect);
    };
  }, [socket, id]);

  const handleCancelOrder = async () => {
    if (!order || !window.confirm(`Cancel order #${order.orderNumber}?`)) return;
    const res = await api.cancelOrder(order._id, 'Cancelled by customer from tracking screen');
    if (res.success && res.order) {
      setOrder(res.order);
      setActionMsg('Order cancelled and slot/stock reservations released.');
    } else {
      setActionMsg(res.error || 'Unable to cancel order.');
    }
  };

  const handleRetryPayment = async () => {
    if (!order) return;
    try {
      setRetryingPay(true);
      setActionMsg(null);
      const payRes = await api.createPaymentOrder(order._id);
      if (!payRes.success) {
        throw new Error(payRes.error || 'Failed to initialize payment');
      }

      if (payRes.gateway === 'RAZORPAY' && !payRes.isSimulated) {
        const loaded = await loadRazorpayCheckout();
        if (!loaded || !(window as any).Razorpay) {
          throw new Error('Could not load Razorpay Checkout');
        }
        const rzp = new (window as any).Razorpay({
          key: payRes.keyId,
          amount: payRes.amountPaise,
          currency: payRes.currency,
          name: 'QuickBite Campus Dining',
          description: `Retry Order #${order.orderNumber}`,
          order_id: payRes.gatewayOrderId,
          handler: async (resp: any) => {
            const vRes = await api.verifyPayment({
              orderId: order._id,
              gatewayOrderId: resp.razorpay_order_id,
              gatewayPaymentId: resp.razorpay_payment_id,
              signature: resp.razorpay_signature,
            });
            if (vRes.success && vRes.order) {
              setOrder(vRes.order);
              setActionMsg('Payment verified successfully!');
            }
          },
          prefill: { name: user?.name || '', email: user?.email || '' },
          theme: { color: '#0B132B' },
        });
        rzp.open();
      } else if (payRes.isSimulated && payRes.simulatorAllowed) {
        const simRes = await api.simulatePayment(order._id);
        if (simRes.success && simRes.order) {
          setOrder(simRes.order);
          setActionMsg('Recorded via Dev Simulator.');
        }
      }
    } catch (err: any) {
      setActionMsg(err.message || 'Retry payment failed');
    } finally {
      setRetryingPay(false);
    }
  };

  const handleSubmitReview = async (menuItemId: string) => {
    if (!order) return;
    const rating = ratings[menuItemId] || 5;
    const comment = comments[menuItemId] || '';
    const res = await api.submitReview({ orderId: order._id, menuItemId, rating, comment });
    if (res.success) {
      setReviewedItems((prev) => ({ ...prev, [menuItemId]: true }));
    }
  };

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
  const canRetryPayment =
    order.status !== 'CANCELLED' &&
    ['UNPAID', 'FAILED', 'PENDING'].includes(order.paymentStatus);

  const paymentBadgeColor =
    order.paymentStatus === 'PAID'
      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
      : order.paymentStatus === 'FAILED'
      ? 'text-red-700 bg-red-50 border-red-200'
      : order.paymentStatus === 'REFUNDED' || order.paymentStatus === 'REFUND_PENDING'
      ? 'text-purple-700 bg-purple-50 border-purple-200'
      : 'text-amber-700 bg-amber-50 border-amber-200';

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex items-center justify-between mb-6 print:hidden">
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-brand-navy"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to My Orders
        </Link>

        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <Printer className="w-3.5 h-3.5" /> Print Receipt
        </button>
      </div>

      {actionMsg && (
        <div className="mb-4 p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold">
          {actionMsg}
        </div>
      )}

      {/* Main Status Card */}
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm overflow-hidden mb-6">
        <div className="bg-brand-navy text-white p-6 sm:p-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="text-center sm:text-left">
            <span className="text-xs font-bold uppercase tracking-wider text-brand-lime">
              Live Order Tracking
            </span>
            <h1 className="text-xl sm:text-2xl font-extrabold mt-0.5">Order #{order.orderNumber}</h1>
            <p className="text-xs text-slate-300 mt-1">
              {order.status === 'CANCELLED'
                ? `Cancelled: ${order.cancellationReason || 'Order cancelled'}`
                : order.status === 'COMPLETED'
                ? `Collected at ${new Date(order.completedAt || order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                : `Estimated Ready: ${new Date(order.estimatedReadyTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
            </p>
          </div>

          <div className="bg-brand-midnight/90 border border-slate-700/60 rounded-2xl px-6 py-3 text-center shadow-inner">
            <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 block">
              Pickup Token
            </span>
            <span className="text-3xl sm:text-4xl font-black text-brand-lime tracking-tight">
              {order.token}
            </span>
          </div>
        </div>

        <div className="p-6 sm:p-8">
          {order.status === 'CANCELLED' ? (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-800 flex items-center gap-3 mb-6">
              <XCircle className="w-6 h-6 text-red-600 flex-shrink-0" />
              <div>
                <h4 className="font-bold text-sm">This order was cancelled</h4>
                <p className="text-xs text-red-700">{order.cancellationReason}</p>
              </div>
            </div>
          ) : (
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
                      className={`text-[10px] sm:text-xs font-semibold mt-2 text-center max-w-[75px] ${
                        isCurrent
                          ? 'text-brand-emerald font-bold'
                          : isPassed
                          ? 'text-brand-navy'
                          : 'text-slate-400'
                      }`}
                    >
                      {stage.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          {order.status === 'READY' && (
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 flex items-center gap-3 mb-6">
              <PackageCheck className="w-6 h-6 text-emerald-600 flex-shrink-0" />
              <div>
                <h4 className="font-bold text-sm">Your order is ready for collection!</h4>
                <p className="text-xs text-emerald-700">
                  Show this QR code or manual token <strong>{order.token}</strong> at the canteen counter.
                </p>
              </div>
            </div>
          )}

          {/* Real Scannable QR Pickup Pass */}
          {order.status !== 'CANCELLED' && (
            <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-5">
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div className="p-3 bg-white rounded-2xl border border-slate-200 shadow-xs">
                  <QRCodeSVG
                    value={order.qrCodeToken}
                    size={128}
                    level="M"
                    includeMargin={false}
                  />
                </div>
                <div className="text-center sm:text-left">
                  <span className="text-xs font-extrabold text-brand-navy block">
                    Verified Counter Pickup QR Pass
                  </span>
                  <p className="text-[11px] font-mono text-slate-500 mt-1 break-all max-w-xs">
                    {order.qrCodeToken}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Manual Fallback Token: <strong className="text-brand-navy">{order.token}</strong>
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-bold px-3 py-1.5 rounded-xl border ${
                  order.qrUsed
                    ? 'bg-slate-200 text-slate-600 border-slate-300'
                    : order.status === 'READY'
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                {order.qrUsed
                  ? 'QR Redeemed'
                  : order.status === 'READY'
                  ? 'Ready for Scan'
                  : `Prep Stage: ${order.status}`}
              </span>
            </div>
          )}

          {/* Action Controls */}
          <div className="mt-4 flex flex-wrap items-center gap-3 print:hidden">
            {canRetryPayment && (
              <button
                onClick={handleRetryPayment}
                disabled={retryingPay}
                className="px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white text-xs font-bold disabled:opacity-50"
              >
                {retryingPay ? 'Launching Checkout...' : 'Complete / Retry Payment'}
              </button>
            )}
            {order.status === 'PLACED' && (
              <button
                onClick={handleCancelOrder}
                className="px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold"
              >
                Cancel Order
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Receipt & Item Summary */}
      <div className="bg-white rounded-3xl border border-slate-100 p-6 sm:p-8 shadow-sm mb-6">
        <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider mb-4">
          Digital Receipt & Payment Details
        </h3>

        <div className="divide-y divide-slate-100 mb-6">
          {order.items.map((it, idx) => (
            <div key={idx} className="py-3 flex items-center justify-between text-sm">
              <div>
                <span className="font-semibold text-slate-800">
                  {it.quantity}x {it.name}
                </span>
                <span className="text-xs text-slate-400 ml-2">(₹{it.unitPrice} each)</span>
                {it.customization && (
                  <p className="text-xs text-slate-500 italic">&ldquo;{it.customization}&rdquo;</p>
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
            <span>Total</span>
            <span>₹{order.totalAmount}</span>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border font-bold ${paymentBadgeColor}`}>
              <ShieldCheck className="w-3.5 h-3.5" />
              {order.paymentStatus.replace(/_/g, ' ')}
            </span>
            {order.paymentMethod === 'DEV_SIMULATOR' && (
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 text-amber-700 border border-amber-200 font-semibold">
                <FlaskConical className="w-3 h-3" /> Simulated Test Mode
              </span>
            )}
            {order.gatewayPaymentId && (
              <span className="font-mono text-[11px] text-slate-400">
                Pay ID: {order.gatewayPaymentId}
              </span>
            )}
          </div>
          <span>
            Pickup: <strong>{order.pickupPreference}</strong>{' '}
            {order.pickupSlot?.slotWindow ? `(${order.pickupSlot.slotWindow})` : ''}
          </span>
        </div>
      </div>

      {/* Customer Feedback & Rating (Available after completion) */}
      {order.status === 'COMPLETED' && (
        <div className="bg-white rounded-3xl border border-slate-100 p-6 sm:p-8 shadow-sm print:hidden">
          <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider mb-1">
            Rate Your Meal
          </h3>
          <p className="text-xs text-slate-500 mb-4">
            Verified student feedback helps improve canteen recommendations and kitchen quality.
          </p>

          <div className="space-y-4">
            {order.items.map((it) => {
              const submitted = reviewedItems[it.menuItemId];
              const currentRating = ratings[it.menuItemId] || 5;

              return (
                <div
                  key={it.menuItemId}
                  className="p-4 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-slate-900">{it.name}</span>
                    {submitted ? (
                      <span className="text-xs font-bold text-emerald-700">✓ Feedback Saved</span>
                    ) : (
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            onClick={() =>
                              setRatings((prev) => ({ ...prev, [it.menuItemId]: star }))
                            }
                            className="p-0.5"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                star <= currentRating
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300'
                              }`}
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {!submitted && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Optional review comment (taste, freshness, packaging)..."
                        value={comments[it.menuItemId] || ''}
                        onChange={(e) =>
                          setComments((prev) => ({ ...prev, [it.menuItemId]: e.target.value }))
                        }
                        className="flex-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleSubmitReview(it.menuItemId)}
                        className="px-3.5 py-1.5 rounded-xl bg-brand-navy text-white text-xs font-bold hover:bg-brand-midnight"
                      >
                        Submit
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
