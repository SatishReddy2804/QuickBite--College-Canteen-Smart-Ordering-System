import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Utensils, Shield, User, ArrowRight, AlertCircle, Sparkles, Eye, EyeOff } from 'lucide-react';
import { api } from '../../services/api.js';
import { useAuth } from '../../contexts/AuthContext.js';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [activeTab, setActiveTab] = useState<'CUSTOMER' | 'OWNER'>('CUSTOMER');
  const [email, setEmail] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const showDemoHelper =
    import.meta.env.DEV || import.meta.env.VITE_ENABLE_DEV_PAYMENT_SIMULATOR === 'true';

  const redirectPath =
    new URLSearchParams(location.search).get('redirect') ||
    (activeTab === 'OWNER' ? '/owner/dashboard' : '/');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Please fill in both email and password');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await api.login({ email, password });
      if (res.success && res.token && res.user) {
        login(res.token, res.user, res.refreshToken);
        if (res.user.role === 'OWNER') {
          navigate('/owner/dashboard');
        } else {
          navigate(redirectPath);
        }
      } else {
        setError(res.error || 'Invalid credentials');
      }
    } catch (err: any) {
      if (err?.message === 'Failed to fetch') {
        setError('Unable to reach the backend server (port 5000). Please wait a moment for the server to start or check that it is running.');
      } else {
        setError(err.message || 'Login failed. Please check your credentials.');
      }
    } finally {
      setLoading(false);
    }
  };

  const fillDemoCredentials = (role: 'CUSTOMER' | 'OWNER') => {
    if (role === 'OWNER') {
      setActiveTab('OWNER');
      setEmail('owner@quickbite.com');
      setPassword('QuickBiteAdmin2026!');
    } else {
      setActiveTab('CUSTOMER');
      setEmail('rohit@campus.edu');
      setPassword('Student123!');
    }
    setError(null);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <Link to="/" className="flex items-center justify-center gap-2 mb-3">
          <div className="w-10 h-10 rounded-xl bg-brand-navy flex items-center justify-center text-white shadow-md">
            <Utensils className="w-5 h-5 text-brand-lime" />
          </div>
          <span className="font-extrabold text-2xl tracking-tight text-brand-navy">
            Quick<span className="text-brand-emerald">Bite</span>
          </span>
        </Link>
        <h2 className="text-center text-xl font-bold tracking-tight text-slate-800">
          Sign in to your QuickBite portal
        </h2>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md px-4">
        <div className="bg-white py-8 px-6 shadow-sm border border-slate-100 rounded-3xl sm:px-10">
          <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-2xl mb-6 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setActiveTab('CUSTOMER');
                setError(null);
              }}
              className={`py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
                activeTab === 'CUSTOMER'
                  ? 'bg-white text-brand-navy shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <User className="w-3.5 h-3.5" /> Customer Portal
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('OWNER');
                setError(null);
              }}
              className={`py-2 rounded-xl flex items-center justify-center gap-1.5 transition-all ${
                activeTab === 'OWNER'
                  ? 'bg-brand-navy text-white shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <Shield className="w-3.5 h-3.5 text-brand-lime" /> Owner Portal
            </button>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={activeTab === 'OWNER' ? 'owner@quickbite.com' : 'student@campus.edu'}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 pr-10 rounded-xl border border-slate-200 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-brand-navy/20 focus:border-brand-navy"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 focus:outline-none"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white text-sm font-bold transition-all shadow-md flex items-center justify-center gap-2 active:scale-98 disabled:opacity-50"
            >
              {loading ? (
                'Authenticating...'
              ) : (
                <>
                  Enter {activeTab === 'OWNER' ? 'Owner Portal' : 'Customer Portal'}{' '}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {showDemoHelper && (
            <div className="mt-6 pt-5 border-t border-slate-100">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2 text-center">
                Local Development Demo Credentials
              </span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => fillDemoCredentials('CUSTOMER')}
                  className="py-1.5 px-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold flex items-center justify-center gap-1"
                >
                  <Sparkles className="w-3 h-3 text-amber-500" /> Student Demo
                </button>
                <button
                  type="button"
                  onClick={() => fillDemoCredentials('OWNER')}
                  className="py-1.5 px-2 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold flex items-center justify-center gap-1"
                >
                  <Shield className="w-3 h-3 text-brand-lime" /> Owner Demo
                </button>
              </div>
            </div>
          )}

          <div className="mt-6 text-center text-xs text-slate-500">
            {activeTab === 'CUSTOMER' ? (
              <p>
                Don&apos;t have an account?{' '}
                <Link to="/register" className="font-bold text-brand-navy hover:underline">
                  Sign up
                </Link>
              </p>
            ) : (
              <p className="text-slate-400">
                Owner portal requires authorized administrative credentials.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
