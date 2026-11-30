import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  IndianRupee,
  TrendingUp,
  Percent,
  Clock,
  PackageCheck,
  AlertTriangle,
  ArrowUpRight,
  ChevronRight,
  ChefHat,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api } from '../../services/api.js';

export const DashboardPage: React.FC = () => {
  const [overview, setOverview] = useState<any>(null);
  const [salesReport, setSalesReport] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const [ovRes, salesRes] = await Promise.all([
          api.getOverview(),
          api.getSalesReports(),
        ]);
        if (ovRes.success) setOverview(ovRes.kpis);
        if (salesRes.success) setSalesReport(salesRes);
      } catch (err) {
        console.error('Failed to load dashboard metrics', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const chartData = salesReport?.dailyTrend || [
    { date: 'Mon', revenue: 4200, orderCount: 42 },
    { date: 'Tue', revenue: 5100, orderCount: 55 },
    { date: 'Wed', revenue: 6400, orderCount: 68 },
    { date: 'Thu', revenue: 5900, orderCount: 61 },
    { date: 'Fri', revenue: 7800, orderCount: 82 },
    { date: 'Sat', revenue: 3800, orderCount: 36 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">Executive Operations Command</h1>
          <p className="text-xs text-slate-500 mt-0.5">Real-time revenue, kitchen workload, and dining analytics</p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/owner/kds"
            className="px-3.5 py-2 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <ChefHat className="w-3.5 h-3.5 text-brand-lime" /> Launch KDS
          </Link>
          <Link
            to="/owner/planner"
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Prep Planner
          </Link>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {/* Today's Revenue */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Today's Revenue</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <IndianRupee className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-black text-brand-navy">
            ₹{overview?.todayRevenue ?? '0.00'}
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Verified Gateway Receipts</p>
        </div>

        {/* Gross Contribution */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Contribution</span>
            <div className="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <TrendingUp className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-black text-brand-navy">
            ₹{overview?.grossContribution ?? '0.00'}
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Rev − Variable Costs</p>
        </div>

        {/* Margin % */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Gross Margin</span>
            <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center">
              <Percent className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-black text-brand-navy">
            {overview?.grossMarginPercent ?? '0'}%
          </div>
          <p className="text-[10px] text-emerald-600 font-semibold mt-1">Healthy Campus Target</p>
        </div>

        {/* Active In Kitchen */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Kitchen Queue</span>
            <div className="w-7 h-7 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-black text-brand-navy">
            {overview?.activeOrdersCount ?? '0'}
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Orders Cooking / Pending</p>
        </div>

        {/* Ready for Pickup */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Ready at Counter</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <PackageCheck className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-black text-brand-navy">
            {overview?.readyOrdersCount ?? '0'}
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Awaiting Student Pickup</p>
        </div>

        {/* Low Stock Alerts */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-[11px] font-bold uppercase tracking-wider">Low Stock</span>
            <div className="w-7 h-7 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
              <AlertTriangle className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-xl font-black text-red-600">
            {overview?.lowStockCount ?? '0'}
          </div>
          <p className="text-[10px] text-slate-400 mt-1">Ingredients Need Restock</p>
        </div>
      </div>

      {/* Revenue & Workload Chart */}
      <div className="bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="font-bold text-base text-slate-900">Weekly Revenue & Order Volume</h3>
            <p className="text-xs text-slate-500">Chronological transaction analytics across campus peak hours</p>
          </div>
          <span className="text-xs font-semibold text-slate-600 bg-slate-100 px-3 py-1 rounded-lg">
            7-Day Historical Trend
          </span>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0B132B',
                  borderRadius: '12px',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  border: 'none',
                }}
              />
              <Area
                type="monotone"
                dataKey="revenue"
                name="Revenue (₹)"
                stroke="#10B981"
                strokeWidth={3}
                fillOpacity={1}
                fill="url(#colorRevenue)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Quick Operational Navigation Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link
          to="/owner/orders"
          className="p-5 bg-white rounded-2xl border border-slate-200/80 hover:border-brand-navy shadow-xs transition-all group flex items-center justify-between"
        >
          <div>
            <h4 className="font-bold text-sm text-slate-900 mb-0.5">Manage Live Orders</h4>
            <p className="text-xs text-slate-500">Advance order stages and verify counter collections</p>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-brand-navy group-hover:translate-x-1 transition-all" />
        </Link>

        <Link
          to="/owner/queue"
          className="p-5 bg-white rounded-2xl border border-slate-200/80 hover:border-brand-navy shadow-xs transition-all group flex items-center justify-between"
        >
          <div>
            <h4 className="font-bold text-sm text-slate-900 mb-0.5">Intelligent Queue Scheduler</h4>
            <p className="text-xs text-slate-500">Starvation prevention & multi-factor prioritization</p>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-brand-navy group-hover:translate-x-1 transition-all" />
        </Link>

        <Link
          to="/owner/forecasting"
          className="p-5 bg-white rounded-2xl border border-slate-200/80 hover:border-brand-navy shadow-xs transition-all group flex items-center justify-between"
        >
          <div>
            <h4 className="font-bold text-sm text-slate-900 mb-0.5">Machine Learning Forecasting</h4>
            <p className="text-xs text-slate-500">MAE, RMSE and demand predictions for tomorrow</p>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-brand-navy group-hover:translate-x-1 transition-all" />
        </Link>
      </div>
    </div>
  );
};
