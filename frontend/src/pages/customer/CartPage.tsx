import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  Trash2,
  Plus,
  Minus,
  Clock,
  ShieldCheck,
  ArrowRight,
  AlertTriangle,
  CreditCard,
  Banknote,
  FlaskConical,
  Store,
  Zap,
  MessageSquare,
} from 'lucide-react';
import { useCart } from '../../contexts/CartContext.js';
import { useAuth } from '../../contexts/AuthContext.js';
import { useSocket } from '../../contexts/SocketContext.js';
import { api } from '../../services/api.js';
import {
  loadRazorpayCheckout,
  openRazorpayCheckout,
  isRazorpayRateLimitError,
} from '../../services/razorpay.js';
import { PickupSlot, CanteenSettings } from '../../types/index.js';

export const CartPage: React.FC = () => {
  const {
    items,
    updateQuantity,
    removeItem,
    clearCart,
    subtotal,
    tax,
    total,
    specialInstructions,
    setSpecialInstructions,
    directItem,
    updateDirectQuantity,
    clearDirectCheckout,
    directSubtotal,
    directTax,
    directTotal,
    directSpecialInstructions,
    setDirectSpecialInstructions,
  } = useCart();
  const { isAuthenticated, user } = useAuth();
  const { socket } = useSocket();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const isDirectMode = searchParams.get('mode') === 'direct' && Boolean(directItem);
  const activeItems = isDirectMode && directItem ? [directItem] : items;
  const activeSubtotal = isDirectMode ? directSubtotal : subtotal;
  const activeTax = isDirectMode ? directTax : tax;
  const activeTotal = isDirectMode ? directTotal : total;
  const activeNotes = isDirectMode ? directSpecialInstructions : specialInstructions;
  const setActiveNotes = isDirectMode ? setDirectSpecialInstructions : setSpecialInstructions;

  const [pickupPreference, setPickupPreference] = useState<'ASAP' | 'SCHEDULED'>('ASAP');
  const [pickupSlots, setPickupSlots] = useState<PickupSlot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [paymentChoice, setPaymentChoice] = useState<'ONLINE' | 'COUNTER'>('ONLINE');
  const [loadingSlots, setLoadingSlots] = useState<boolean>(false);
  const [orderProcessing, setOrderProcessing] = useState<boolean>(false);
  const [paymentStepMessage, setPaymentStepMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [pendingOrderNotice, setPendingOrderNotice] = useState<{
    orderId: string;
    message: string;
  } | null>(null);
  const [gatewayMode, setGatewayMode] = useState<'TEST' | 'LIVE' | null>(null);
  const [canteenSettings, setCanteenSettings] = useState<CanteenSettings | null>(null);

  const idempotencyKeyRef = useRef<string>(
    `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );

  // Refresh idempotency key whenever active checkout contents or mode change
  useEffect(() => {
    idempotencyKeyRef.current = `idem_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }, [items, directItem, isDirectMode, pickupPreference, selectedSlotId]);

  useEffect(() => {
    api.getCanteenStatus().then((res) => {
      if (res.success && res.settings) {
        setCanteenSettings(res.settings);
        if (!res.settings.effectivelyOpen && res.settings.allowScheduledWhenClosed) {
          setPickupPreference('SCHEDULED');
        }
      }
    });
  }, []);

  useEffect(() => {
    if (!socket) return;
    const onSlotUpdate = (updatedSlot: any) => {
      setPickupSlots((prev) =>
        prev.map((s) =>
          s._id === updatedSlot._id
            ? { ...s, reservedCount: updatedSlot.reservedCount, status: updatedSlot.status }
            : s
        )
      );
    };
    const onCanteenChange = (st: any) => {
      setCanteenSettings((prev) =>
        prev ? { ...prev, isOpen: st.isOpen, effectivelyOpen: st.effectivelyOpen ?? st.isOpen } : st
      );
    };
    socket.on('pickup:slot_updated', onSlotUpdate);
    socket.on('canteen:status_changed', onCanteenChange);
    return () => {
      socket.off('pickup:slot_updated', onSlotUpdate);
      socket.off('canteen:status_changed', onCanteenChange);
    };
  }, [socket]);

  useEffect(() => {
    if (pickupPreference === 'SCHEDULED') {
      const loadSlots = async () => {
        try {
          setLoadingSlots(true);
          const res = await api.getPickupSlots();
          if (res.success && res.slots) {
            setPickupSlots(res.slots);
            const firstAvailable = res.slots.find(
              (s: PickupSlot) => s.status !== 'FULL' && !s.isExpired
            );
            if (firstAvailable) setSelectedSlotId(firstAvailable._id);
          }
        } catch (err) {
          console.error('Failed to load slots', err);
        } finally {
          setLoadingSlots(false);
        }
      };
      loadSlots();
    }
  }, [pickupPreference]);

  const devSimUiAllowed =
    !import.meta.env.PROD && import.meta.env.VITE_ENABLE_DEV_PAYMENT_SIMULATOR === 'true';

  const isCanteenClosed = canteenSettings ? !canteenSettings.effectivelyOpen : false;
  const asapBlocked = isCanteenClosed;
  const scheduledBlocked = isCanteenClosed && !canteenSettings?.allowScheduledWhenClosed;

  const clearActiveCheckout = () => {
    if (isDirectMode) {
      clearDirectCheckout();
    } else {
      clearCart();
    }
  };

  const handleCheckout = async () => {
    if (!isAuthenticated) {
      navigate(isDirectMode ? '/login?redirect=/cart?mode=direct' : '/login?redirect=/cart');
      return;
    }

    if (activeItems.length === 0 || orderProcessing) return;

    if (pickupPreference === 'ASAP' && asapBlocked) {
      setErrorMessage(
        canteenSettings?.closureMessage ||
          'Canteen is currently closed for ASAP orders. Select Scheduled Pickup if enabled.'
      );
      return;
    }

    if (pickupPreference === 'SCHEDULED' && !selectedSlotId) {
      setErrorMessage('Please select an available upcoming pickup time slot');
      return;
    }

    try {
      setOrderProcessing(true);
      setErrorMessage(null);
      setPendingOrderNotice(null);
      setPaymentStepMessage('Validating items, stock & slot capacity...');

      // 1. Create Order atomically on backend with idempotency key & special instructions
      const orderPayload = {
        items: activeItems.map((i) => ({
          menuItemId: i.menuItem._id,
          quantity: i.quantity,
          customization: i.customization || '',
        })),
        pickupPreference,
        pickupSlotId: pickupPreference === 'SCHEDULED' ? selectedSlotId : undefined,
        specialInstructions: activeNotes.trim() || undefined,
      };

      const orderRes = await api.createOrder(orderPayload, idempotencyKeyRef.current);
      if (!orderRes.success || !orderRes.order) {
        throw new Error(orderRes.error || 'Failed to place order');
      }

      const createdOrder = orderRes.order;

      // Option A: Customer selected Pay at Counter
      if (paymentChoice === 'COUNTER') {
        setPaymentStepMessage('Registering Pay at Counter order...');
        const counterRes = await api.payAtCounter(createdOrder._id);
        if (!counterRes.success) {
          throw new Error(counterRes.error || 'Failed to register counter payment');
        }
        clearActiveCheckout();
        navigate(`/orders/${createdOrder._id}`);
        return;
      }

      // Option B: Online Payment -> Create Gateway Order on Server
      setPaymentStepMessage('Initializing secure Razorpay payment order...');
      const paymentRes = await api.createPaymentOrder(createdOrder._id);
      if (!paymentRes.success) {
        if (paymentRes.code === 'GATEWAY_UNCONFIGURED') {
          throw new Error(
            'Online payment gateway is currently unconfigured. Please select "Pay at Counter" or try again later.'
          );
        }
        throw new Error(paymentRes.error || 'Payment gateway initialization failed');
      }

      if (paymentRes.alreadyPaid) {
        clearActiveCheckout();
        navigate(`/orders/${createdOrder._id}`);
        return;
      }

      // Live / Test Razorpay Checkout SDK Path
      if (paymentRes.gateway === 'RAZORPAY' && !paymentRes.isSimulated) {
        if (paymentRes.keyMode === 'TEST' || paymentRes.keyMode === 'LIVE') {
          setGatewayMode(paymentRes.keyMode);
        }
        const sdkLoaded = await loadRazorpayCheckout();
        if (!sdkLoaded || !(window as any).Razorpay) {
          await api.markPaymentFailed(
            createdOrder._id,
            'Unable to load Razorpay Checkout SDK in browser'
          );
          throw new Error('Could not load Razorpay Checkout SDK. Check network connection.');
        }

        const sanitizedContact = (user?.phone || '').replace(/[^\d+]/g, '');

        await new Promise<void>((resolve, reject) => {
          let settled = false;
          const options = {
            key: paymentRes.keyId,
            amount: paymentRes.amountPaise,
            currency: paymentRes.currency,
            name: 'QuickBite Campus Dining',
            description: `Order #${createdOrder.orderNumber}`,
            order_id: paymentRes.gatewayOrderId,
            retry: { enabled: true, max_count: 2 },
            handler: async (response: any) => {
              settled = true;
              try {
                setPaymentStepMessage('Verifying cryptographic payment signature with server...');
                const verifyRes = await api.verifyPayment({
                  orderId: createdOrder._id,
                  gatewayOrderId: response.razorpay_order_id,
                  gatewayPaymentId: response.razorpay_payment_id,
                  signature: response.razorpay_signature,
                });
                if (!verifyRes.success) {
                  reject(new Error(verifyRes.error || 'Server payment verification failed'));
                  return;
                }
                clearActiveCheckout();
                navigate(`/orders/${createdOrder._id}`);
                resolve();
              } catch (err) {
                reject(err);
              }
            },
            modal: {
              ondismiss: async () => {
                if (!settled) {
                  try {
                    const syncRes = await api.syncPaymentStatus(createdOrder._id);
                    if (syncRes?.synced && syncRes?.order?.paymentStatus === 'PAID') {
                      clearActiveCheckout();
                      navigate(`/orders/${createdOrder._id}`);
                      resolve();
                      return;
                    }
                    await api.markPaymentFailed(
                      createdOrder._id,
                      'Customer closed Razorpay checkout before completion',
                      true
                    );
                  } catch {
                    // Ignore transient network errors on dismissal
                  }
                  // NEVER show false success or clear saved cart when modal is closed without confirmation
                  setPendingOrderNotice({
                    orderId: createdOrder._id,
                    message:
                      'Payment window closed. Your payment status has not yet been confirmed. You can retry payment or check status in Track Order.',
                  });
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
          };

          const rzp = openRazorpayCheckout(options);
          rzp.on('payment.failed', async (resp: any) => {
            settled = true;
            const diagnostics = {
              code: resp?.error?.code,
              description: resp?.error?.description,
              source: resp?.error?.source,
              step: resp?.error?.step,
              reason: resp?.error?.reason,
              paymentId: resp?.error?.metadata?.payment_id,
              orderId: resp?.error?.metadata?.order_id || paymentRes.gatewayOrderId,
            };
            if (isRazorpayRateLimitError(resp)) {
              await api.markPaymentFailed(
                createdOrder._id,
                'Razorpay rate limit (429) during checkout status check',
                true,
                { ...diagnostics, httpStatus: 429 }
              );
              reject(
                new Error(
                  'Razorpay temporarily rate-limited status checks (HTTP 429). Please wait a few seconds and check payment status in Track Order. In Test Mode, use UPI ID success@razorpay instead of scanning QR with a real UPI app.'
                )
              );
              return;
            }
            const reason = resp?.error?.description || 'Razorpay payment declined';
            await api.markPaymentFailed(createdOrder._id, reason, false, diagnostics);
            reject(new Error(`Payment Failed: ${reason}`));
          });
        });
        return;
      }

      // Explicitly Gated Development Simulator Path (Disabled in Production)
      if (paymentRes.isSimulated && paymentRes.simulatorAllowed) {
        setPaymentStepMessage('Recording test transaction via Development Simulator...');
        const simRes = await api.simulatePayment(createdOrder._id);
        if (!simRes.success) {
          throw new Error(simRes.error || 'Simulated payment recording failed');
        }
        clearActiveCheckout();
        navigate(`/orders/${createdOrder._id}`);
        return;
      }

      throw new Error('Payment gateway could not be completed. Please review your order in My Orders.');
    } catch (err: any) {
      setErrorMessage(err.message || 'Error completing checkout. Please try again.');
    } finally {
      setOrderProcessing(false);
      setPaymentStepMessage(null);
    }
  };

  if (activeItems.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4 text-slate-400">
          <Clock className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Your Dining Cart is Empty</h2>
        <p className="text-sm text-slate-500 mb-6">Explore today&apos;s campus meals and snacks.</p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white text-sm font-semibold transition-colors"
        >
          Explore Menu
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      <h1 className="text-2xl font-extrabold text-brand-navy mb-6">
        {isDirectMode ? 'Direct Order Now — Express Checkout' : 'Review Order, Pickup & Payment'}
      </h1>

      {isDirectMode && (
        <div className="mb-6 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-brand-emerald flex-shrink-0" />
            <span>
              <strong>Direct Checkout Mode:</strong> Ordering this item directly.{' '}
              {items.length > 0
                ? `Your ${items.length} saved cart item(s) remain untouched.`
                : 'Your cart remains separate.'}
            </span>
          </div>
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className="font-bold text-brand-navy underline self-start sm:self-auto"
            >
              Switch to Cart ({items.length})
            </button>
          )}
        </div>
      )}

      {isCanteenClosed && (
        <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start gap-2.5">
          <Store className="w-5 h-5 flex-shrink-0 text-amber-600 mt-0.5" />
          <div>
            <strong className="block">Canteen Status: Closed</strong>
            <span className="text-xs">
              {canteenSettings?.closureMessage}{' '}
              {canteenSettings?.allowScheduledWhenClosed
                ? 'ASAP orders are paused, but you can reserve an upcoming Scheduled slot.'
                : 'Ordering is temporarily paused.'}
            </span>
          </div>
        </div>
      )}

      {pendingOrderNotice && (
        <div className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-5 h-5 flex-shrink-0 text-amber-600 mt-0.5" />
            <span className="text-xs font-semibold">{pendingOrderNotice.message}</span>
          </div>
          <Link
            to={`/orders/${pendingOrderNotice.orderId}`}
            className="px-3.5 py-2 rounded-xl bg-brand-navy text-white text-xs font-bold whitespace-nowrap self-start sm:self-auto"
          >
            Track &amp; Retry Payment
          </Link>
        </div>
      )}

      {errorMessage && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-5">
          {/* Items */}
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-4">
              {isDirectMode ? 'Selected Item (Direct Order)' : `Ordered Food Items (${activeItems.length})`}
            </h2>
            <div className="divide-y divide-slate-100">
              {activeItems.map((item) => {
                const effectivePrice =
                  item.menuItem.discountPercent > 0
                    ? Math.round(item.menuItem.price * (1 - item.menuItem.discountPercent / 100) * 100) /
                      100
                    : item.menuItem.price;

                return (
                  <div
                    key={item.menuItem._id}
                    className="py-4 flex items-center justify-between gap-4"
                  >
                    <img
                      src={
                        item.menuItem.image ||
                        'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=150&q=80'
                      }
                      alt={item.menuItem.name}
                      className="w-16 h-16 rounded-xl object-cover bg-slate-100 flex-shrink-0"
                    />

                    <div className="flex-1 min-w-0">
                      <h4 className="font-semibold text-sm text-slate-900 truncate">
                        {item.menuItem.name}
                      </h4>
                      <p className="text-xs text-slate-500">₹{effectivePrice} each</p>
                      {item.customization && (
                        <p className="text-[11px] text-amber-600 italic truncate">
                          Note: {item.customization}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg p-1">
                      <button
                        type="button"
                        onClick={() =>
                          isDirectMode
                            ? updateDirectQuantity(Math.max(1, item.quantity - 1))
                            : updateQuantity(item.menuItem._id, item.quantity - 1)
                        }
                        className="p-1 hover:bg-slate-200 rounded text-slate-600 transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-bold w-6 text-center">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() =>
                          isDirectMode
                            ? updateDirectQuantity(item.quantity + 1)
                            : updateQuantity(item.menuItem._id, item.quantity + 1)
                        }
                        className="p-1 hover:bg-slate-200 rounded text-slate-600 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <span className="text-sm font-bold text-slate-900 w-16 text-right">
                      ₹{Math.round(effectivePrice * item.quantity)}
                    </span>

                    {!isDirectMode && (
                      <button
                        type="button"
                        onClick={() => removeItem(item.menuItem._id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Special Instructions / Order Notes */}
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-brand-emerald" /> Special Instructions / Order Notes
              </h2>
              <span className="text-[11px] font-mono text-slate-400">
                {activeNotes.length}/500
              </span>
            </div>
            <textarea
              rows={2}
              maxLength={500}
              value={activeNotes}
              onChange={(e) => setActiveNotes(e.target.value)}
              placeholder="e.g., Less spicy, no onions, extra sauce, pack separately, prepare fresh..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-brand-navy/20"
            />
            <p className="text-[11px] text-slate-400 mt-1.5">
              Optional kitchen notes visible on your order ticket and the Owner Kitchen Display. Subject to kitchen feasibility; does not alter item pricing.
            </p>
          </div>

          {/* Pickup Slot Preferences */}
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-2">
              Pickup &amp; Collection Preferences
            </h2>
            <p className="text-xs text-slate-500 mb-4">
              Choose how and when you wish to collect your food at the canteen counter.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              <label
                className={`p-4 rounded-xl border transition-all flex flex-col justify-between ${
                  asapBlocked
                    ? 'opacity-50 cursor-not-allowed bg-slate-50 border-slate-200'
                    : pickupPreference === 'ASAP'
                    ? 'border-brand-navy bg-brand-navy/5 ring-2 ring-brand-navy cursor-pointer'
                    : 'border-slate-200 hover:border-slate-300 cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sm text-slate-900">Collect ASAP</span>
                  <input
                    type="radio"
                    name="pickupPreference"
                    value="ASAP"
                    disabled={asapBlocked}
                    checked={pickupPreference === 'ASAP'}
                    onChange={() => setPickupPreference('ASAP')}
                    className="accent-brand-navy"
                  />
                </div>
                <p className="text-xs text-slate-500">
                  {asapBlocked
                    ? 'Unavailable while canteen is closed'
                    : 'Prepared immediately upon queue prioritization.'}
                </p>
              </label>

              <label
                className={`p-4 rounded-xl border transition-all flex flex-col justify-between ${
                  scheduledBlocked
                    ? 'opacity-50 cursor-not-allowed bg-slate-50 border-slate-200'
                    : pickupPreference === 'SCHEDULED'
                    ? 'border-brand-navy bg-brand-navy/5 ring-2 ring-brand-navy cursor-pointer'
                    : 'border-slate-200 hover:border-slate-300 cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sm text-slate-900">Reserve Pickup Slot</span>
                  <input
                    type="radio"
                    name="pickupPreference"
                    value="SCHEDULED"
                    disabled={scheduledBlocked}
                    checked={pickupPreference === 'SCHEDULED'}
                    onChange={() => setPickupPreference('SCHEDULED')}
                    className="accent-brand-navy"
                  />
                </div>
                <p className="text-xs text-slate-500">
                  Select an upcoming capacity-protected pickup window.
                </p>
              </label>
            </div>

            {pickupPreference === 'SCHEDULED' && (
              <div className="mt-4 pt-4 border-t border-slate-100">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Live Pickup Slots Today
                </h3>
                {loadingSlots ? (
                  <p className="text-xs text-slate-500">Loading capacity slots...</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto p-1">
                    {pickupSlots.map((slot) => {
                      const isFull =
                        slot.status === 'FULL' ||
                        (slot.remainingCapacity ?? slot.maxCapacity - slot.reservedCount) <= 0;
                      const isDisabled = isFull || Boolean(slot.isExpired);
                      const isSelected = selectedSlotId === slot._id;

                      return (
                        <button
                          key={slot._id}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => setSelectedSlotId(slot._id)}
                          className={`p-2.5 rounded-lg border text-left transition-all ${
                            isDisabled
                              ? 'bg-slate-100 border-slate-200 opacity-50 cursor-not-allowed'
                              : isSelected
                              ? 'border-brand-navy bg-brand-navy text-white shadow-sm'
                              : 'border-slate-200 hover:border-slate-300 bg-white text-slate-800'
                          }`}
                        >
                          <div className="text-xs font-bold">{slot.windowLabel}</div>
                          <div
                            className={`text-[10px] font-medium ${
                              isSelected
                                ? 'text-brand-lime'
                                : slot.isExpired
                                ? 'text-slate-400'
                                : isFull
                                ? 'text-red-500'
                                : slot.status === 'LIMITED'
                                ? 'text-amber-600'
                                : 'text-emerald-600'
                            }`}
                          >
                            {slot.isExpired
                              ? 'Expired'
                              : isFull
                              ? 'Full'
                              : `${slot.maxCapacity - slot.reservedCount}/${slot.maxCapacity} left`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Payment Method Selection */}
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-3">Payment Method</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label
                className={`p-4 rounded-xl border cursor-pointer transition-all ${
                  paymentChoice === 'ONLINE'
                    ? 'border-brand-navy bg-brand-navy/5 ring-2 ring-brand-navy'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-brand-emerald" /> Online Payment
                  </span>
                  <input
                    type="radio"
                    name="paymentChoice"
                    checked={paymentChoice === 'ONLINE'}
                    onChange={() => setPaymentChoice('ONLINE')}
                    className="accent-brand-navy"
                  />
                </div>
                <p className="text-xs text-slate-500">
                  {devSimUiAllowed
                    ? 'Razorpay Checkout (or Dev Test Simulator if gateway keys not configured).'
                    : 'Secure UPI / Cards / NetBanking via Razorpay.'}
                </p>
              </label>

              <label
                className={`p-4 rounded-xl border cursor-pointer transition-all ${
                  paymentChoice === 'COUNTER'
                    ? 'border-brand-navy bg-brand-navy/5 ring-2 ring-brand-navy'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                    <Banknote className="w-4 h-4 text-amber-600" /> Pay at Counter
                  </span>
                  <input
                    type="radio"
                    name="paymentChoice"
                    checked={paymentChoice === 'COUNTER'}
                    onChange={() => setPaymentChoice('COUNTER')}
                    className="accent-brand-navy"
                  />
                </div>
                <p className="text-xs text-slate-500">
                  Pay via cash or UPI QR directly at the canteen pickup desk.
                </p>
              </label>
            </div>
          </div>
        </div>

        {/* Summary */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm sticky top-24">
            <h2 className="text-base font-bold text-slate-900 mb-4">Payment Summary</h2>

            <div className="space-y-2.5 text-sm mb-6">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>₹{activeSubtotal}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Dining GST (5%)</span>
                <span>₹{activeTax}</span>
              </div>
              <div className="border-t border-slate-100 pt-3 flex justify-between font-extrabold text-base text-brand-navy">
                <span>Total Amount</span>
                <span>₹{activeTotal}</span>
              </div>
            </div>

            {paymentStepMessage && (
              <div className="mb-3 p-3 rounded-xl bg-blue-50 text-blue-800 text-xs font-medium">
                {paymentStepMessage}
              </div>
            )}

            <button
              onClick={handleCheckout}
              disabled={orderProcessing || (asapBlocked && pickupPreference === 'ASAP') || scheduledBlocked}
              className="w-full py-3.5 px-4 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-md active:scale-98 disabled:opacity-50"
            >
              {orderProcessing ? (
                'Processing Order...'
              ) : (
                <>
                  {paymentChoice === 'COUNTER' ? 'Confirm Counter Order' : 'Proceed to Payment'}{' '}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="mt-4 pt-4 border-t border-slate-100 text-center space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                <ShieldCheck className="w-4 h-4 text-brand-emerald" />
                Server-Verified Pricing &amp; Capacity
              </span>
              {gatewayMode === 'TEST' && (
                <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-2 text-left">
                  <strong>Razorpay Test Mode:</strong> No real money is transferred. Real UPI apps cannot pay test QR codes — use Razorpay test UPI ID <code className="font-mono">success@razorpay</code> or Test Cards.
                </div>
              )}
              {devSimUiAllowed && (
                <div className="text-[11px] text-amber-600 flex items-center justify-center gap-1">
                  <FlaskConical className="w-3 h-3" /> Dev Simulator Fallback Active (Non-Prod)
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
