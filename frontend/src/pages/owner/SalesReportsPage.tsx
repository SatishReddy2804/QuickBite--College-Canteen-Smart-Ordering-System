import React, { useState, useEffect } from 'react';
import { Download, BarChart3, Calendar } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api } from '../../services/api.js';

export const SalesReportsPage: React.FC = () => {
  const [report, setReport] = useState<any>(null);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchReport = async () => {
    try {
      setLoading(true);
      const params: Record<string, string> = {};
      if (startDate) params.startDate = startDate;
      if (endDate) params.endDate = endDate;
      const res = await api.getSalesReports(params);
      if (res.success) setReport(res);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [startDate, endDate]);

  const handleExportCsv = async () => {
    try {
      const csvText = await api.downloadSalesCsv(startDate || undefined, endDate || undefined);
      const blob = new Blob([csvText], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `quickbite-sales-report-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('CSV export failed', err);
    }
  };

  const trend = report?.dailyTrend || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">Sales Reports &amp; CSV Export</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Verifiable financial ledger separating live receipts and dev-simulated entries
          </p>
        </div>

        <button
          onClick={handleExportCsv}
          className="px-4 py-2 rounded-xl bg-brand-emerald hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 shadow-sm"
        >
          <Download className="w-4 h-4" /> Export CSV Report
        </button>
      </div>

      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 flex flex-wrap items-center gap-4 text-xs">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-slate-400" />
          <span className="font-bold text-slate-700">From:</span>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="font-bold text-slate-700">To:</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="px-3 py-1.5 rounded-xl border border-slate-200"
          />
        </div>
        <div className="ml-auto font-bold text-brand-navy">
          Total Revenue: ₹{report?.totalRevenue ?? 0} ({report?.paidOrders ?? 0} paid /{' '}
          {report?.totalOrders ?? 0} total orders)
        </div>
      </div>

      <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs">
        <h3 className="font-bold text-sm text-slate-900 mb-4 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-brand-emerald" /> Daily Revenue Breakdown
        </h3>

        {loading ? (
          <div className="h-64 flex items-center justify-center text-xs text-slate-400">
            Loading sales data...
          </div>
        ) : trend.length === 0 ? (
          <div className="h-64 flex items-center justify-center text-xs text-slate-400">
            No non-cancelled orders in selected date range yet.
          </div>
        ) : (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="revenue" name="Total Paid (₹)" fill="#0B132B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 overflow-hidden shadow-xs">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase text-[11px]">
              <th className="py-3 px-4">Date</th>
              <th className="py-3 px-4">Total Orders</th>
              <th className="py-3 px-4">Paid Orders</th>
              <th className="py-3 px-4">Revenue (₹)</th>
              <th className="py-3 px-4">Simulated Portion (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {trend.map((row: any) => (
              <tr key={row.date}>
                <td className="py-3 px-4 font-bold text-slate-800">{row.date}</td>
                <td className="py-3 px-4">{row.orderCount}</td>
                <td className="py-3 px-4">{row.paidCount}</td>
                <td className="py-3 px-4 font-bold text-brand-navy">₹{row.revenue}</td>
                <td className="py-3 px-4 text-slate-500">₹{row.simulatedRevenue}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
