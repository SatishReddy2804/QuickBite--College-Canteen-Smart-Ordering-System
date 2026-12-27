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
  MessageSquare,
  CreditCard,
} from 'lucide-react';
import { api } from '../../services/api.js';
import { useSocket } from '../../contexts/SocketContext.js';
import { useAuth } from '../../contexts/AuthContext.js';
import {
  loadRazorpayCheckout,
  openRazorpayCheckout,
  isRazorpayRateLimitError,
} from '../../services/razorpay.js';
import { Order, OrderFeedback } from '../../types/index.js';

export const OrderTrackingPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { socket, joinOrderRoom, leaveOrderRoom } = useSocket();
  const { user } = useAuth();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [retryingPay, setRetryingPay] = useState<boolean>(false);
  const [syncCooldownUntil, setSyncCooldownUntil] = useState<number>(0);

  // Review state per menuItemId
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [comments, setComments] = useState<Record<string, string>>({});
  const [reviewedItems, setReviewedItems] = useState<Record<string, boolean>>({});

  // Payment details & Order-level feedback state
  const [paymentDetail, setPaymentDetail] = useState<any>(null);
  const [orderFeedback, setOrderFeedback] = useState<OrderFeedback | null>(null);
  const [editingFeedback, setEditingFeedback] = useState<boolean>(false);
  const [fbOverall, setFbOverall] = useState<number>(5);
  const [fbFood, setFbFood] = useState<number>(5);
  const [fbTaste, setFbTaste] = useState<number>(5);
  const [fbPackaging, setFbPackaging] = useState<number>(5);
  const [fbPickup, setFbPickup] = useState<number>(5);
  const [fbComment, setFbComment] = useState<string>('');
  const [fbSuggestions, setFbSuggestions] = useState<string>('');
  const [fbSubmitting, setFbSubmitting] = useState<boolean>(false);
  const [fbMessage, setFbMessage] = useState<string | null>(null);

  const fetchOrder = async () => {
    if (!id) return;
    try {
      setLoading(true);
      const [res, payDetRes, fbRes] = await Promise.all([
        api.getOrderById(id),
        api.getOrderPaymentDetails(id).catch(() => null),
        api.getOrderFeedbackByOrder(id).catch(() => null),
      ]);
      if (res.success && res.order) {
        setOrder(res.order);
      } else {
        setError(res.error || 'Order not found');
      }
      if (payDetRes?.success && payDetRes.payment) {
        setPaymentDetail(payDetRes.payment);
      }
      if (fbRes?.success && fbRes.feedback) {
        const fb: OrderFeedback = fbRes.feedback;
        setOrderFeedback(fb);
        setFbOverall(fb.overallRating);
        setFbFood(fb.foodQualityRating);
        setFbTaste(fb.tasteRating);
        setFbPackaging(fb.packagingRating);
        setFbPickup(fb.pickupExperienceRating);
        setFbComment(fb.comment || '');
        setFbSuggestions(fb.suggestions || '');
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

  const handleSyncPayment = async () => {
    if (!order || retryingPay) return;
    if (Date.now() < syncCooldownUntil) {
      setActionMsg('Please wait a few seconds before checking payment status again.');
      return;
    }
    try {
      setRetryingPay(true);
      setActionMsg(null);
      setSyncCooldownUntil(Date.now() + 3000);
      const syncRes = await api.syncPaymentStatus(order._id);
      if (syncRes.success && syncRes.order) {
        setOrder(syncRes.order);
        if (syncRes.rateLimited) {
          setActionMsg('Razorpay rate limit active (HTTP 429). Please wait 10–15 seconds before checking again.');
        } else if (syncRes.synced && syncRes.order.paymentStatus === 'PAID') {
          setActionMsg('Payment confirmed from Razorpay gateway!');
        } else {
          setActionMsg('No captured payment found yet on Razorpay. You can retry payment below.');
        }
      }
    } catch (err: any) {
      setActionMsg(err.message || 'Unable to check payment status');
    } finally {
      setRetryingPay(false);
    }
  };

  const handleRetryPayment = async () => {
    if (!order || retryingPay) return;
    try {
      setRetryingPay(true);
      setActionMsg(null);
      const payRes = await api.createPaymentOrder(order._id);
      if (!payRes.success) {
        throw new Error(payRes.error || 'Failed to initialize payment');
      }

      if (payRes.alreadyPaid && payRes.order) {
        setOrder(payRes.order);
        setActionMsg('Payment was already captured and is now confirmed!');
        return;
      }

      if (payRes.gateway === 'RAZORPAY' && !payRes.isSimulated) {
        const loaded = await loadRazorpayCheckout();
        if (!loaded || !(window as any).Razorpay) {
          throw new Error('Could not load Razorpay Checkout');
        }
        const sanitizedContact = (user?.phone || '').replace(/[^\d+]/g, '');

        await new Promise<void>((resolve, reject) => {
          let settled = false;
          const rzp = openRazorpayCheckout({
            key: payRes.keyId,
            amount: payRes.amountPaise,
            currency: payRes.currency,
            name: 'QuickBite Campus Dining',
            description: `Retry Order #${order.orderNumber}`,
            order_id: payRes.gatewayOrderId,
            retry: { enabled: true, max_count: 2 },
            handler: async (resp: any) => {
              settled = true;
              try {
                const vRes = await api.verifyPayment({
                  orderId: order._id,
                  gatewayOrderId: resp.razorpay_order_id,
                  gatewayPaymentId: resp.razorpay_payment_id,
                  signature: resp.razorpay_signature,
                });
                if (vRes.success && vRes.order) {
                  setOrder(vRes.order);
                  setActionMsg('Payment verified successfully!');
                  resolve();
                } else {
                  reject(new Error(vRes.error || 'Payment verification failed'));
                }
              } catch (err) {
                reject(err);
              }
            },
            modal: {
              ondismiss: async () => {
                if (!settled) {
                  try {
                    const syncRes = await api.syncPaymentStatus(order._id);
                    if (syncRes?.synced && syncRes?.order) {
                      setOrder(syncRes.order);
                      setActionMsg('Payment confirmed from Razorpay!');
                      resolve();
                      return;
                    }
                    const mRes = await api.markPaymentFailed(
                      order._id,
                      'Customer closed Razorpay retry checkout',
                      true
                    );
                    if (mRes?.order) setOrder(mRes.order);
                  } catch {
                    // ignore
                  }
                  setActionMsg('Checkout closed. If you completed UPI payment, wait a moment and click "Check Payment Status".');
                  resolve();
                }
              },
            },
            prefill: {
              name: user?.name || '',
              email: user?.email || '',
              ...(sanitizedContact ? { contact: sanitizedContact } : {}),
            },
            theme: { color: '#0B132B' },
          });

          rzp.on('payment.failed', async (resp: any) => {
            settled = true;
            if (isRazorpayRateLimitError(resp)) {
              const mRes = await api.markPaymentFailed(
                order._id,
                'Razorpay rate limit (429) during checkout status check',
                true
              );
              if (mRes?.order) setOrder(mRes.order);
              reject(
                new Error(
                  'Razorpay temporarily rate-limited QR status checks (HTTP 429). Wait a few seconds and retry or click Check Payment Status. In Test Mode, use UPI ID success@razorpay.'
                )
              );
              return;
            }
            const reason = resp?.error?.description || 'Razorpay payment declined';
            const mRes = await api.markPaymentFailed(order._id, reason, false);
            if (mRes?.order) setOrder(mRes.order);
            reject(new Error(`Payment Failed: ${reason}`));
          });
        });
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

  const handleOrderFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order || fbSubmitting) return;
    try {
      setFbSubmitting(true);
      setFbMessage(null);
      const payload = {
        overallRating: fbOverall,
        foodQualityRating: fbFood,
        tasteRating: fbTaste,
        packagingRating: fbPackaging,
        pickupExperienceRating: fbPickup,
        comment: fbComment.trim() || undefined,
        suggestions: fbSuggestions.trim() || undefined,
      };
      const res = orderFeedback
        ? await api.updateOrderFeedback(order._id, payload)
        : await api.submitOrderFeedback({ orderId: order._id, ...payload });
      if (!res.success) {
        throw new Error(res.error || 'Failed to save feedback');
      }
      setOrderFeedback(res.feedback);
      setEditingFeedback(false);
      setFbMessage(orderFeedback ? 'Order feedback updated!' : 'Thank you! Order feedback saved.');
    } catch (err: any) {
      setFbMessage(err.message || 'Unable to save feedback');
    } finally {
      setFbSubmitting(false);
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

  const paymentLabelMap: Record<string, string> = {
    PAID: 'Payment Successful',
    PENDING: 'Payment Pending',
    UNPAID: 'Payment Pending',
    PAY_AT_COUNTER: 'Pay at Counter',
    FAILED: 'Payment Failed',
    REFUND_PENDING: 'Refund Processing',
    REFUNDED: 'Refunded',
  };
  const friendlyPaymentLabel = paymentLabelMap[order.paymentStatus] || order.paymentStatus;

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
              <>
                <button
                  onClick={handleRetryPayment}
                  disabled={retryingPay}
                  className="px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white text-xs font-bold disabled:opacity-50"
                >
                  {retryingPay ? 'Launching Checkout...' : 'Complete / Retry Payment'}
                </button>
                <button
                  onClick={handleSyncPayment}
                  disabled={retryingPay}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-50 text-brand-navy border border-slate-200 text-xs font-bold disabled:opacity-50"
                >
                  Check Payment Status
                </button>
              </>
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
              {friendlyPaymentLabel}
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

        {order.specialInstructions && (
          <div className="mt-4 p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 text-xs text-amber-900 flex items-start gap-2">
            <MessageSquare className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
            <div>
              <strong className="block">Special Instructions / Kitchen Notes</strong>
              <span>{order.specialInstructions}</span>
            </div>
          </div>
        )}

        {paymentDetail && (
          <div className="mt-4 p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70 text-[11px] text-slate-600 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <CreditCard className="w-3.5 h-3.5 text-brand-navy" />
                <span>
                  Gateway: <strong>{paymentDetail.gateway}</strong>
                  {paymentDetail.method ? ` (${paymentDetail.method})` : ''}
                </span>
                <span>· Recon: <strong>{paymentDetail.reconciliationStatus}</strong></span>
                {paymentDetail.settlementStatus && paymentDetail.settlementStatus !== 'NOT_APPLICABLE' && (
                  <span>· Settlement: <strong>{paymentDetail.settlementStatus.replace(/_/g, ' ')}</strong></span>
                )}
              </div>
              {paymentDetail.gatewayOrderId && (
                <span className="font-mono text-slate-400">Order Ref: {paymentDetail.gatewayOrderId}</span>
              )}
            </div>
            {paymentDetail.failureReason && paymentDetail.status !== 'SUCCESS' && (
              <div className="text-red-700 bg-red-50 border border-red-200/70 rounded-lg px-2.5 py-1.5">
                <strong>Last Attempt Diagnostic:</strong> {paymentDetail.failureReason}
                {paymentDetail.failureDiagnostics?.code && (
                  <span className="font-mono ml-1.5">({paymentDetail.failureDiagnostics.code})</span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Order-Specific Feedback (Available after completion) */}
      {order.status === 'COMPLETED' && (
        <div className="bg-white rounded-3xl border border-slate-100 p-6 sm:p-8 shadow-sm mb-6 print:hidden">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="font-bold text-sm text-slate-900 uppercase tracking-wider">
                Order Experience Feedback
              </h3>
              <p className="text-xs text-slate-500">
                Rate overall food quality, taste, packaging, and counter pickup speed.
              </p>
            </div>
            {orderFeedback && !editingFeedback && (
              <button
                type="button"
                onClick={() => setEditingFeedback(true)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-brand-navy"
              >
                Edit Feedback
              </button>
            )}
          </div>

          {fbMessage && (
            <div className="my-3 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              {fbMessage}
            </div>
          )}

          {orderFeedback && !editingFeedback ? (
            <div className="mt-4 p-4 rounded-2xl bg-slate-50 border border-slate-200/70 space-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-3 font-bold text-brand-navy">
                <span>Overall: {orderFeedback.overallRating}/5 ★</span>
                <span>Food Quality: {orderFeedback.foodQualityRating}/5</span>
                <span>Taste: {orderFeedback.tasteRating}/5</span>
                <span>Packaging: {orderFeedback.packagingRating}/5</span>
                <span>Pickup: {orderFeedback.pickupExperienceRating}/5</span>
              </div>
              {orderFeedback.comment && (
                <p className="text-slate-700">&ldquo;{orderFeedback.comment}&rdquo;</p>
              )}
              {orderFeedback.suggestions && (
                <p className="text-slate-500 italic">Suggestion: {orderFeedback.suggestions}</p>
              )}
            </div>
          ) : (
            <form onSubmit={handleOrderFeedbackSubmit} className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { label: 'Overall Rating', val: fbOverall, set: setFbOverall },
                  { label: 'Food Quality', val: fbFood, set: setFbFood },
                  { label: 'Taste', val: fbTaste, set: setFbTaste },
                  { label: 'Packaging', val: fbPackaging, set: setFbPackaging },
                  { label: 'Pickup Experience', val: fbPickup, set: setFbPickup },
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/70"
                  >
                    <span className="font-bold text-slate-700">{row.label}</span>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => row.set(star)}
                          className="p-0.5"
                        >
                          <Star
                            className={`w-4 h-4 ${
                              star <= row.val ? 'fill-amber-400 text-amber-400' : 'text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Order Comments (Optional)
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={fbComment}
                  onChange={(e) => setFbComment(e.target.value)}
                  placeholder="Share what you liked or what could be better..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Suggestions for Improvement (Optional)
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={fbSuggestions}
                  onChange={(e) => setFbSuggestions(e.target.value)}
                  placeholder="e.g., hotter packaging, faster counter handover..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200"
                />
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={fbSubmitting}
                  className="px-4 py-2 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white font-bold disabled:opacity-50"
                >
                  {fbSubmitting
                    ? 'Saving...'
                    : orderFeedback
                    ? 'Update Order Feedback'
                    : 'Submit Order Feedback'}
                </button>
                {editingFeedback && (
                  <button
                    type="button"
                    onClick={() => setEditingFeedback(false)}
                    className="px-3 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      )}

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
