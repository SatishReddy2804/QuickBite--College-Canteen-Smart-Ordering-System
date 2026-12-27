import React, { useState, useEffect } from 'react';
import {
  Search,
  CheckCircle2,
  ChefHat,
  PackageCheck,
  AlertCircle,
  Eye,
  QrCode,
  X,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { api } from '../../services/api.js';
import { useSocket } from '../../contexts/SocketContext.js';
import { Order } from '../../types/index.js';

export const LiveOrdersPage: React.FC = () => {
  const { socket } = useSocket();

  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);

  // Selected Order for drawer
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  // QR verification modal
  const [verifyModalOpen, setVerifyModalOpen] = useState<boolean>(false);
  const [verifyInput, setVerifyInput] = useState<string>('');
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);

  const fetchOrders = async () => {
    try {
      setLoading(true);
      const params: Record<string, string> = {};
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (paymentFilter !== 'ALL') params.paymentStatus = paymentFilter;
      if (search) params.search = search;

      const res = await api.getOwnerOrders(params);
      if (res.success && res.orders) {
        setOrders(res.orders);
      }
    } catch (err) {
      console.error('Failed to fetch orders', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, [statusFilter, paymentFilter, search]);

  // Real-time socket updates
  useEffect(() => {
    if (!socket) return;

    socket.on('order:created', (newOrder: Order) => {
      setOrders((prev) => [newOrder, ...prev]);
    });

    socket.on('order:status_updated', (updated: Order) => {
      setOrders((prev) =>
        prev.map((o) => (o._id === updated._id ? updated : o))
      );
      if (selectedOrder?._id === updated._id) {
        setSelectedOrder(updated);
      }
    });

    return () => {
      socket.off('order:created');
      socket.off('order:status_updated');
    };
  }, [socket, selectedOrder]);

  const handleUpdateStatus = async (orderId: string, nextStatus: string) => {
    try {
      const res = await api.updateOrderStatus(orderId, nextStatus);
      if (res.success && res.order) {
        setOrders((prev) =>
          prev.map((o) => (o._id === orderId ? res.order : o))
        );
        if (selectedOrder?._id === orderId) {
          setSelectedOrder(res.order);
        }
      }
    } catch (err) {
      console.error('Failed to update status', err);
    }
  };

  const handleVerifyPickup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyInput) return;

    try {
      const isQrFormat = verifyInput.startsWith('QB-VERIFY:');
      const res = await api.verifyPickupQR(
        isQrFormat ? { qrToken: verifyInput } : { token: verifyInput }
      );

      if (res.success && res.order) {
        setVerifyNotice(`Verified & Handed Over: Order #${res.order.orderNumber} (Token: ${res.order.token})`);
        setVerifyInput('');
        setTimeout(() => {
          setVerifyModalOpen(false);
          setVerifyNotice(null);
        }, 2000);
      } else {
        setVerifyNotice(`Error: ${res.error || 'Verification failed'}`);
      }
    } catch (err: any) {
      setVerifyNotice(`Error: ${err.message || 'Verification failed'}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & QR Action */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">Live Orders Command</h1>
          <p className="text-xs text-slate-500 mt-0.5">Real-time status transitions, customer identities, and counter verification</p>
        </div>

        <button
          onClick={() => setVerifyModalOpen(true)}
          className="px-4 py-2 rounded-xl bg-brand-emerald hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-colors"
        >
          <QrCode className="w-4 h-4" /> Verify QR Pickup
        </button>
      </div>

      {/* Filters Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by order #, token, student name or ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Filters */}
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold">
            {['ALL', 'CONFIRMED', 'PREPARING', 'READY', 'COMPLETED'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 rounded-lg transition-colors ${
                  statusFilter === st
                    ? 'bg-white text-brand-navy shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {st === 'ALL' ? 'All Stages' : st}
              </button>
            ))}
          </div>

          {/* Payment Filter */}
          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-700"
          >
            <option value="ALL">All Payments</option>
            <option value="PAID">Paid Only</option>
            <option value="UNPAID">Unpaid Only</option>
          </select>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Token & ID</th>
                <th className="py-3 px-4">Customer Details</th>
                <th className="py-3 px-4">Food Items</th>
                <th className="py-3 px-4">Amount & Payment</th>
                <th className="py-3 px-4">Stage</th>
                <th className="py-3 px-4 text-right">Kitchen Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-400">
                    Loading live orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-400">
                    No matching orders in queue.
                  </td>
                </tr>
              ) : (
                orders.map((ord) => {
                  const isPaid = ord.paymentStatus === 'PAID';

                  return (
                    <tr
                      key={ord._id}
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      onClick={() => setSelectedOrder(ord)}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="w-10 h-8 rounded-lg bg-brand-navy text-white font-black flex items-center justify-center text-sm shadow-xs">
                            {ord.token}
                          </span>
                          <div>
                            <span className="font-mono font-bold text-slate-800">{ord.orderNumber}</span>
                            <span className="text-[10px] text-slate-400 block">
                              {new Date(ord.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{ord.customer.name}</div>
                        <span className="text-[10px] text-slate-500 font-mono">
                          ID: {ord.customer.studentId || 'Guest / Faculty'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 max-w-xs">
                        <div className="line-clamp-2 text-slate-700 font-medium">
                          {ord.items.map((it) => `${it.quantity}x ${it.name}`).join(', ')}
                        </div>
                        {ord.items.some((it) => it.customization) && (
                          <span className="text-[10px] text-amber-600 font-semibold block mt-0.5">
                            * Has Custom Notes
                          </span>
                        )}
                        {ord.specialInstructions && (
                          <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded block mt-0.5 line-clamp-1">
                            Note: {ord.specialInstructions}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-extrabold text-brand-navy">₹{ord.totalAmount}</div>
                        <span
                          className={`inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            isPaid ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'
                          }`}
                        >
                          <ShieldCheck className="w-2.5 h-2.5" /> {ord.paymentStatus}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            ord.status === 'READY'
                              ? 'bg-emerald-100 text-emerald-800 animate-pulse'
                              : ord.status === 'PREPARING'
                              ? 'bg-amber-100 text-amber-800'
                              : ord.status === 'COMPLETED'
                              ? 'bg-slate-100 text-slate-600'
                              : 'bg-blue-100 text-blue-800'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                        {ord.status === 'PLACED' && (
                          <button
                            onClick={() => handleUpdateStatus(ord._id, 'CONFIRMED')}
                            className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px]"
                          >
                            Confirm
                          </button>
                        )}
                        {ord.status === 'CONFIRMED' && (
                          <button
                            onClick={() => handleUpdateStatus(ord._id, 'PREPARING')}
                            className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px]"
                          >
                            Start Prep
                          </button>
                        )}
                        {ord.status === 'PREPARING' && (
                          <button
                            onClick={() => handleUpdateStatus(ord._id, 'READY')}
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]"
                          >
                            Mark Ready
                          </button>
                        )}
                        {ord.status === 'READY' && (
                          <button
                            onClick={() => handleUpdateStatus(ord._id, 'COMPLETED')}
                            className="px-2.5 py-1 rounded-lg bg-brand-navy hover:bg-brand-midnight text-white font-bold text-[11px]"
                          >
                            Complete
                          </button>
                        )}
                        {ord.status === 'COMPLETED' && (
                          <span className="text-[11px] font-semibold text-slate-400">Handed Over</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Details Drawer */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex justify-end">
          <div className="w-full max-w-md bg-white h-full shadow-2xl p-6 overflow-y-auto flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-6">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Order Details
                  </span>
                  <h3 className="text-lg font-extrabold text-brand-navy">{selectedOrder.orderNumber}</h3>
                </div>
                <button
                  onClick={() => setSelectedOrder(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Customer Card */}
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 mb-6 text-xs space-y-1">
                <span className="font-bold text-slate-800 text-sm block">{selectedOrder.customer.name}</span>
                <p className="text-slate-500">Student ID: {selectedOrder.customer.studentId || 'N/A'}</p>
                <p className="text-slate-500">Email: {selectedOrder.customer.email}</p>
                <p className="text-slate-500">Phone: {selectedOrder.customer.phone || 'N/A'}</p>
              </div>

              {/* Items */}
              <div className="mb-6">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                  Food Ticket Items
                </h4>
                <div className="divide-y divide-slate-100 text-xs">
                  {selectedOrder.items.map((it, idx) => (
                    <div key={idx} className="py-2.5 flex justify-between items-start">
                      <div>
                        <span className="font-bold text-slate-800">{it.quantity}x {it.name}</span>
                        {it.customization && (
                          <p className="text-[11px] text-amber-600 italic">"{it.customization}"</p>
                        )}
                      </div>
                      <span className="font-bold text-slate-900">₹{it.itemSubtotal}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment & Pickup Info */}
              <div className="space-y-2 text-xs pt-4 border-t border-slate-100">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>₹{selectedOrder.subtotal}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Tax</span>
                  <span>₹{selectedOrder.tax}</span>
                </div>
                <div className="flex justify-between font-bold text-sm text-brand-navy pt-2 border-t border-slate-100">
                  <span>Total Payable</span>
                  <span>₹{selectedOrder.totalAmount}</span>
                </div>
                <div className="flex justify-between text-slate-600 pt-2">
                  <span>Payment Status</span>
                  <span className="font-bold text-emerald-600">{selectedOrder.paymentStatus}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Pickup Preference</span>
                  <span className="font-semibold">{selectedOrder.pickupPreference}</span>
                </div>
                {selectedOrder.specialInstructions && (
                  <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                    <span className="font-bold block text-[11px] uppercase mb-0.5">
                      Customer Order Instructions
                    </span>
                    <span className="text-xs">{selectedOrder.specialInstructions}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Stage Advance Buttons in Drawer */}
            <div className="pt-6 border-t border-slate-100">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                Advance Order Lifecycle
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => handleUpdateStatus(selectedOrder._id, 'PREPARING')}
                  className="py-2 px-3 rounded-xl bg-amber-600 text-white font-bold text-xs hover:bg-amber-700"
                >
                  Start Cooking
                </button>
                <button
                  onClick={() => handleUpdateStatus(selectedOrder._id, 'READY')}
                  className="py-2 px-3 rounded-xl bg-emerald-600 text-white font-bold text-xs hover:bg-emerald-700"
                >
                  Mark Ready
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* QR Pickup Modal */}
      {verifyModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 max-w-sm w-full shadow-2xl border border-slate-100">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-base text-brand-navy flex items-center gap-2">
                <QrCode className="w-5 h-5 text-brand-emerald" /> Verify Pickup Handover
              </h3>
              <button onClick={() => setVerifyModalOpen(false)}>
                <X className="w-5 h-5 text-slate-400" />
              </button>
            </div>

            {verifyNotice && (
              <div className="mb-4 p-3 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold">
                {verifyNotice}
              </div>
            )}

            <form onSubmit={handleVerifyPickup} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Scan QR Token or Enter Token Number (e.g. T-01)
                </label>
                <input
                  type="text"
                  required
                  placeholder="Paste QB-VERIFY:... or enter T-01"
                  value={verifyInput}
                  onChange={(e) => setVerifyInput(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-emerald font-mono"
                  autoFocus
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-brand-emerald hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
              >
                Verify & Handover Order
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
