import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Trash2, Plus, Minus, Clock, ShieldCheck, ArrowRight, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useCart } from '../../contexts/CartContext.js';
import { useAuth } from '../../contexts/AuthContext.js';
import { api } from '../../services/api.js';
import { PickupSlot } from '../../types/index.js';

export const CartPage: React.FC = () => {
  const { items, updateQuantity, removeItem, clearCart, subtotal, tax, total } = useCart();
  const { isAuthenticated, user } = useAuth();
  const navigate = useNavigate();

  const [pickupPreference, setPickupPreference] = useState<'ASAP' | 'SCHEDULED'>('ASAP');
  const [pickupSlots, setPickupSlots] = useState<PickupSlot[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [loadingSlots, setLoadingSlots] = useState<boolean>(false);
  const [orderProcessing, setOrderProcessing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Load available pickup slots
  useEffect(() => {
    if (pickupPreference === 'SCHEDULED') {
      const loadSlots = async () => {
        try {
          setLoadingSlots(true);
          const res = await api.getPickupSlots();
          if (res.success && res.slots) {
            setPickupSlots(res.slots);
            const firstAvailable = res.slots.find((s: PickupSlot) => s.status !== 'FULL');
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

  const handleCheckout = async () => {
    if (!isAuthenticated) {
      navigate('/login?redirect=/cart');
      return;
    }

    if (items.length === 0) return;

    if (pickupPreference === 'SCHEDULED' && !selectedSlotId) {
      setErrorMessage('Please select a pickup time slot');
      return;
    }

    try {
      setOrderProcessing(true);
      setErrorMessage(null);

      // 1. Create Order on Backend
      const orderPayload = {
        items: items.map((i) => ({
          menuItemId: i.menuItem._id,
          quantity: i.quantity,
          customization: i.customization || '',
        })),
        pickupPreference,
        pickupSlotId: pickupPreference === 'SCHEDULED' ? selectedSlotId : undefined,
      };

      const orderRes = await api.createOrder(orderPayload);
      if (!orderRes.success || !orderRes.order) {
        throw new Error(orderRes.error || 'Failed to place order');
      }

      const createdOrder = orderRes.order;

      // 2. Initialize Payment Gateway / Dev Simulator
      const paymentRes = await api.createPaymentOrder(createdOrder._id);
      if (!paymentRes.success) {
        throw new Error(paymentRes.error || 'Payment gateway initialization failed');
      }

      // If Razorpay live SDK is available and configured
      if (!paymentRes.isSimulated && (window as any).Razorpay) {
        const options = {
          key: paymentRes.keyId,
          amount: paymentRes.amount * 100,
          currency: paymentRes.currency,
          name: 'QuickBite Campus Dining',
          description: `Order #${createdOrder.orderNumber}`,
          order_id: paymentRes.gatewayOrderId,
          handler: async (response: any) => {
            await api.verifyPayment({
              orderId: createdOrder._id,
              gatewayOrderId: response.razorpay_order_id,
              gatewayPaymentId: response.razorpay_payment_id,
              signature: response.razorpay_signature,
            });
            clearCart();
            navigate(`/orders/${createdOrder._id}`);
          },
          prefill: {
            name: user?.name,
            email: user?.email,
          },
          theme: { color: '#0B132B' },
        };
        const rzp = new (window as any).Razorpay(options);
        rzp.open();
      } else {
        // Fallback to Development Payment Simulator (verifies atomic transaction)
        await api.simulatePayment(createdOrder._id);
        clearCart();
        navigate(`/orders/${createdOrder._id}`);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Error completing checkout. Please try again.');
    } finally {
      setOrderProcessing(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4 text-slate-400">
          <Clock className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-slate-800 mb-2">Your Dining Cart is Empty</h2>
        <p className="text-sm text-slate-500 mb-6">Explore today's special campus meals and snacks.</p>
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
      <h1 className="text-2xl font-extrabold text-brand-navy mb-8">Review Order & Pickup</h1>

      {errorMessage && (
        <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Cart Items List */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-4">Ordered Food Items ({items.length})</h2>
            <div className="divide-y divide-slate-100">
              {items.map((item) => {
                const effectivePrice = item.menuItem.discountPercent > 0
                  ? item.menuItem.price * (1 - item.menuItem.discountPercent / 100)
                  : item.menuItem.price;

                return (
                  <div key={item.menuItem._id} className="py-4 flex items-center justify-between gap-4">
                    <img
                      src={item.menuItem.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=150&q=80'}
                      alt={item.menuItem.name}
                      className="w-16 h-16 rounded-xl object-cover bg-slate-100 flex-shrink-0"
                    />

                    <div className="flex-1 min-w-0">
                      <h4 className="font-semibold text-sm text-slate-900 truncate">{item.menuItem.name}</h4>
                      <p className="text-xs text-slate-500">₹{effectivePrice} each</p>
                    </div>

                    {/* Quantity Stepper */}
                    <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg p-1">
                      <button
                        onClick={() => updateQuantity(item.menuItem._id, item.quantity - 1)}
                        className="p-1 hover:bg-slate-200 rounded text-slate-600 transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="text-xs font-bold w-6 text-center">{item.quantity}</span>
                      <button
                        onClick={() => updateQuantity(item.menuItem._id, item.quantity + 1)}
                        className="p-1 hover:bg-slate-200 rounded text-slate-600 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <span className="text-sm font-bold text-slate-900 w-16 text-right">
                      ₹{Math.round(effectivePrice * item.quantity)}
                    </span>

                    <button
                      onClick={() => removeItem(item.menuItem._id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mandatory Pickup Preferences */}
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900 mb-2">Pickup & Collection Preferences</h2>
            <p className="text-xs text-slate-500 mb-4">Choose how and when you wish to collect your food at the canteen.</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              <label
                className={`p-4 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${
                  pickupPreference === 'ASAP'
                    ? 'border-brand-navy bg-brand-navy/5 ring-2 ring-brand-navy'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sm text-slate-900">Collect ASAP</span>
                  <input
                    type="radio"
                    name="pickupPreference"
                    value="ASAP"
                    checked={pickupPreference === 'ASAP'}
                    onChange={() => setPickupPreference('ASAP')}
                    className="accent-brand-navy"
                  />
                </div>
                <p className="text-xs text-slate-500">Prepared immediately upon queue prioritization (~10-15 mins).</p>
              </label>

              <label
                className={`p-4 rounded-xl border cursor-pointer transition-all flex flex-col justify-between ${
                  pickupPreference === 'SCHEDULED'
                    ? 'border-brand-navy bg-brand-navy/5 ring-2 ring-brand-navy'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sm text-slate-900">Reserve Pickup Slot</span>
                  <input
                    type="radio"
                    name="pickupPreference"
                    value="SCHEDULED"
                    checked={pickupPreference === 'SCHEDULED'}
                    onChange={() => setPickupPreference('SCHEDULED')}
                    className="accent-brand-navy"
                  />
                </div>
                <p className="text-xs text-slate-500">Select an available 15-minute slot based on kitchen capacity.</p>
              </label>
            </div>

            {/* Pickup Slots Selector */}
            {pickupPreference === 'SCHEDULED' && (
              <div className="mt-4 pt-4 border-t border-slate-100">
                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Available Slots Today
                </h3>
                {loadingSlots ? (
                  <p className="text-xs text-slate-500">Loading capacity slots...</p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto p-1">
                    {pickupSlots.map((slot) => {
                      const isFull = slot.status === 'FULL';
                      const isSelected = selectedSlotId === slot._id;

                      return (
                        <button
                          key={slot._id}
                          disabled={isFull}
                          onClick={() => setSelectedSlotId(slot._id)}
                          className={`p-2.5 rounded-lg border text-left transition-all ${
                            isFull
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
                                : slot.status === 'LIMITED'
                                ? 'text-amber-600'
                                : isFull
                                ? 'text-red-500'
                                : 'text-emerald-600'
                            }`}
                          >
                            {slot.status === 'FULL'
                              ? 'Full'
                              : slot.status === 'LIMITED'
                              ? `Limited (${slot.maxCapacity - slot.reservedCount} left)`
                              : 'Available'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Pricing Summary & Checkout Button */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-2xl border border-slate-100 p-6 shadow-sm sticky top-24">
            <h2 className="text-base font-bold text-slate-900 mb-4">Payment Summary</h2>

            <div className="space-y-2.5 text-sm mb-6">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>₹{subtotal}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Dining GST (5%)</span>
                <span>₹{tax}</span>
              </div>
              <div className="border-t border-slate-100 pt-3 flex justify-between font-extrabold text-base text-brand-navy">
                <span>Total Amount</span>
                <span>₹{total}</span>
              </div>
            </div>

            <button
              onClick={handleCheckout}
              disabled={orderProcessing}
              className="w-full py-3.5 px-4 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white font-bold text-sm transition-all flex items-center justify-center gap-2 shadow-md active:scale-98 disabled:opacity-50"
            >
              {orderProcessing ? (
                'Processing Order...'
              ) : (
                <>
                  Proceed to Payment <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <div className="mt-4 pt-4 border-t border-slate-100 text-center">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 font-medium">
                <ShieldCheck className="w-4 h-4 text-brand-emerald" />
                Razorpay Test / Verified Dev Simulator
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
