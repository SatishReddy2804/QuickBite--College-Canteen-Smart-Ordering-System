import React, { useState, useEffect } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  UtensilsCrossed,
  ChefHat,
  ListOrdered,
  BookOpen,
  Boxes,
  Sparkles,
  TrendingUp,
  DollarSign,
  Trash2,
  Bell,
  LogOut,
  Store,
  ChevronRight,
  ExternalLink,
  CreditCard,
  ShieldCheck,
  Settings,
  FileBarChart,
  MessageSquare,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.js';
import { useSocket } from '../../contexts/SocketContext.js';
import { api } from '../../services/api.js';

export const OwnerLayout: React.FC = () => {
  const { user, logout, isOwner } = useAuth();
  const { socket } = useSocket();
  const location = useLocation();
  const navigate = useNavigate();

  const [isOpen, setIsOpen] = useState(true);
  const [newOrderAlert, setNewOrderAlert] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date().toLocaleTimeString());

  // Clock tick
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Listen for real-time order creation alerts
  useEffect(() => {
    if (!socket) return;

    socket.on('order:created', (order: any) => {
      setNewOrderAlert(`New Order #${order.orderNumber} (Token: ${order.token})`);
      setTimeout(() => setNewOrderAlert(null), 5000);
    });

    return () => {
      socket.off('order:created');
    };
  }, [socket]);

  const navLinks = [
    { path: '/owner/dashboard', label: 'Executive Overview', icon: LayoutDashboard },
    { path: '/owner/orders', label: 'Live Orders Center', icon: UtensilsCrossed },
    { path: '/owner/kds', label: 'Kitchen Display (KDS)', icon: ChefHat },
    { path: '/owner/queue', label: 'Intelligent Queue', icon: ListOrdered },
    { path: '/owner/menu', label: 'Menu Management', icon: BookOpen },
    { path: '/owner/inventory', label: 'Inventory & Recipes', icon: Boxes },
    { path: '/owner/planner', label: 'AI Prep Planner', icon: Sparkles },
    { path: '/owner/forecasting', label: 'Demand Forecasting', icon: TrendingUp },
    { path: '/owner/profitability', label: 'Profit Intelligence', icon: DollarSign },
    { path: '/owner/waste', label: 'Food Waste Analytics', icon: Trash2 },
    { path: '/owner/payments', label: 'Payment Ledger', icon: CreditCard },
    { path: '/owner/sales-reports', label: 'Sales Reports', icon: FileBarChart },
    { path: '/owner/feedback', label: 'Customer Feedback', icon: MessageSquare },
    { path: '/owner/audit-logs', label: 'Audit Trail', icon: ShieldCheck },
    { path: '/owner/settings', label: 'Canteen Settings', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Top Bar */}
      <header className="bg-brand-navy text-white px-6 py-3 flex items-center justify-between border-b border-slate-800 sticky top-0 z-40">
        <div className="flex items-center gap-4">
          <Link to="/owner/dashboard" className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-brand-lime flex items-center justify-center text-brand-navy font-black text-sm">
              QB
            </div>
            <div>
              <span className="font-extrabold text-base tracking-tight text-white">
                QuickBite <span className="text-brand-lime font-normal text-xs uppercase px-1.5 py-0.5 bg-brand-midnight rounded">COMMAND CENTER</span>
              </span>
            </div>
          </Link>

          {/* Store Open/Close Toggle */}
          <button
            onClick={() => setIsOpen(!isOpen)}
            className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors ${
              isOpen ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40' : 'bg-red-500/20 text-red-400 border border-red-500/40'
            }`}
          >
            <span className={`w-2 h-2 rounded-full ${isOpen ? 'bg-emerald-400 animate-ping' : 'bg-red-400'}`} />
            {isOpen ? 'Canteen Open' : 'Canteen Closed'}
          </button>
        </div>

        {/* Center Live Alert Toast */}
        {newOrderAlert && (
          <div className="hidden md:flex items-center gap-2 px-4 py-1.5 rounded-xl bg-brand-lime text-brand-navy text-xs font-extrabold animate-bounce">
            <Bell className="w-4 h-4 fill-brand-navy" />
            {newOrderAlert}
          </div>
        )}

        {/* Right Info */}
        <div className="flex items-center gap-5 text-xs">
          <span className="font-mono text-slate-300 hidden sm:inline">{currentTime}</span>

          <Link
            to="/"
            target="_blank"
            className="flex items-center gap-1 text-slate-400 hover:text-white transition-colors"
          >
            Customer View <ExternalLink className="w-3.5 h-3.5" />
          </Link>

          <div className="flex items-center gap-3 pl-4 border-l border-slate-700">
            <span className="font-semibold text-slate-200">{user?.name}</span>
            <button
              onClick={() => {
                logout();
                navigate('/login');
              }}
              title="Sign Out"
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-slate-800 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 flex overflow-hidden">
        {/* Sidebar */}
        <aside className="w-64 bg-brand-midnight text-slate-300 p-4 border-r border-slate-800 flex flex-col justify-between hidden md:flex">
          <div className="space-y-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 px-3 mb-2 block">
              Operational Modules
            </span>
            {navLinks.map((link) => {
              const Icon = link.icon;
              const isActive = location.pathname === link.path;

              return (
                <Link
                  key={link.path}
                  to={link.path}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-brand-lime text-brand-navy shadow-sm font-bold'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" />
                    <span>{link.label}</span>
                  </div>
                  {isActive && <ChevronRight className="w-3.5 h-3.5" />}
                </Link>
              );
            })}
          </div>

          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 text-[11px] text-slate-400">
            <p className="font-bold text-slate-200 mb-0.5">QuickBite v1.0 Production</p>
            <p>Engineered for high-volume campus dining & machine learning intelligence.</p>
          </div>
        </aside>

        {/* Content Outlet */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
};
