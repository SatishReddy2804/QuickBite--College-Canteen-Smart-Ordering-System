import React, { useState, useEffect } from 'react';
import {
  CreditCard,
  Search,
  RefreshCw,
  CheckCircle2,
  Clock,
  XCircle,
  FlaskConical,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../../services/api.js';
import { PaymentRecord } from '../../types/index.js';

export const PaymentsPage: React.FC = () => {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [gatewayFilter, setGatewayFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const fetchPayments = async () => {
    try {
      setLoading(true);
      const params: Record<string, string> = {};
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (gatewayFilter !== 'ALL') params.gateway = gatewayFilter;
      if (search) params.search = search;
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;

      const res = await api.getOwnerPayments(params);
      if (res.success) {
        setPayments(res.payments || []);
        setSummary(res.summary || null);
      }
    } catch (err) {
      console.error('Failed to fetch payments', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayments();
  }, [statusFilter, gatewayFilter, search, startDate, endDate]);

  const handleRefund = async (payment: PaymentRecord) => {
    const reason = window.prompt(
      `Initiate refund of ₹${payment.amount} for order ${payment.orderNumber}?\nEnter refund reason:`,
      'Customer cancellation / unavailable item'
    );
    if (!reason) return;

    const res = await api.initiateRefund(payment._id, reason);
    if (res.success) {
      setNotice(res.message || 'Refund processed');
      fetchPayments();
    } else {
      setNotice(`Error: ${res.error || 'Refund failed'}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">Payment Management &amp; Reconciliation</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Razorpay transactions, simulated test entries, pay-at-counter logs, and refund tracking
          </p>
        </div>
        <button
          onClick={fetchPayments}
          className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh Ledger
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-800 text-xs font-semibold flex items-center justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span className="font-bold uppercase tracking-wider text-[10px]">Total Collected</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-xl font-black text-brand-navy">₹{summary?.totalCollected ?? 0}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Includes verified &amp; simulated</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span className="font-bold uppercase tracking-wider text-[10px]">Pending</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-xl font-black text-amber-600">{summary?.pendingCount ?? 0}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">₹{summary?.pendingAmount ?? 0} awaiting</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span className="font-bold uppercase tracking-wider text-[10px]">Failed</span>
            <XCircle className="w-4 h-4 text-red-600" />
          </div>
          <div className="text-xl font-black text-red-600">{summary?.failedCount ?? 0}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">Declined / aborted</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span className="font-bold uppercase tracking-wider text-[10px]">Simulated (Dev)</span>
            <FlaskConical className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="text-xl font-black text-indigo-600">{summary?.simulatedCount ?? 0}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">₹{summary?.simulatedAmount ?? 0} test mode</p>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
            <span className="font-bold uppercase tracking-wider text-[10px]">Refunds</span>
            <RotateCcw className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-black text-purple-700">₹{summary?.refundedAmount ?? 0}</div>
          <p className="text-[10px] text-slate-400 mt-0.5">
            {summary?.refundedCount ?? 0} done · {summary?.refundPendingCount ?? 0} pending
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs grid grid-cols-1 md:grid-cols-5 gap-3">
        <div className="relative md:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search order #, Razorpay order ID or payment ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="SUCCESS">Success / Paid</option>
          <option value="PENDING">Pending</option>
          <option value="FAILED">Failed</option>
          <option value="REFUND_PENDING">Refund Pending</option>
          <option value="REFUNDED">Refunded</option>
        </select>

        <select
          value={gatewayFilter}
          onChange={(e) => setGatewayFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white"
        >
          <option value="ALL">All Gateways</option>
          <option value="RAZORPAY">Razorpay Only</option>
          <option value="PAY_AT_COUNTER">Pay at Counter</option>
          <option value="SIMULATED">Simulated (Dev)</option>
        </select>

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full px-2 py-2 rounded-xl border border-slate-200 text-xs"
            title="Start Date"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full px-2 py-2 rounded-xl border border-slate-200 text-xs"
            title="End Date"
          />
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Order Ref &amp; Date</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Gateway &amp; IDs</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Status &amp; Recon</th>
                <th className="py-3 px-4 text-right">Refund Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-400">
                    Loading payment ledger...
                  </td>
                </tr>
              ) : payments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-12 text-slate-400">
                    No matching payment records found.
                  </td>
                </tr>
              ) : (
                payments.map((p) => {
                  const cust = typeof p.customerId === 'object' ? p.customerId : null;
                  return (
                    <tr key={p._id} className="hover:bg-slate-50/80">
                      <td className="py-3.5 px-4">
                        <div className="font-mono font-bold text-brand-navy">{p.orderNumber}</div>
                        <span className="text-[10px] text-slate-400">
                          {new Date(p.createdAt).toLocaleString()}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">{cust?.name || 'Customer'}</div>
                        <div className="text-[10px] text-slate-500">
                          {cust?.studentId || cust?.email || ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[10px] text-slate-600 space-y-0.5">
                        <div className="font-bold text-slate-800 flex items-center gap-1">
                          <CreditCard className="w-3 h-3" /> {p.gateway}
                          {p.isSimulated && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-sans">
                              SIMULATED
                            </span>
                          )}
                        </div>
                        {p.gatewayOrderId && <div>Ord: {p.gatewayOrderId}</div>}
                        {p.gatewayPaymentId && <div>Pay: {p.gatewayPaymentId}</div>}
                      </td>
                      <td className="py-3.5 px-4 font-black text-brand-navy">₹{p.amount}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            p.status === 'SUCCESS'
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.status === 'FAILED'
                              ? 'bg-red-100 text-red-700'
                              : p.status === 'REFUNDED' || p.status === 'REFUND_PENDING'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {p.status}
                        </span>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {p.reconciliationStatus}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {p.status === 'SUCCESS' ? (
                          <button
                            onClick={() => handleRefund(p)}
                            className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-bold text-[11px]"
                          >
                            Initiate Refund
                          </button>
                        ) : p.refundId ? (
                          <span className="text-[10px] font-mono text-purple-700">
                            Ref: {p.refundId}
                          </span>
                        ) : (
                          <span className="text-[10px] text-slate-400">—</span>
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
    </div>
  );
};
