import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, User as UserIcon, LogOut, Utensils, Shield, Menu as MenuIcon, X } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.js';
import { useCart } from '../../contexts/CartContext.js';

export const Navbar: React.FC = () => {
  const { user, isAuthenticated, isOwner, logout } = useAuth();
  const { itemCount } = useCart();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-100 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand Logo */}
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand-navy to-brand-midnight flex items-center justify-center text-white shadow-md shadow-brand-navy/10 group-hover:scale-105 transition-transform">
              <Utensils className="w-5 h-5 text-brand-lime" />
            </div>
            <div>
              <span className="font-extrabold text-xl tracking-tight text-brand-navy">
                Quick<span className="text-brand-emerald">Bite</span>
              </span>
              <span className="hidden sm:block text-[10px] tracking-wider text-slate-500 font-medium -mt-1 uppercase">
                Smart Dining
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <Link to="/" className="hover:text-brand-navy transition-colors">
              Menu & Discovery
            </Link>
            {isAuthenticated && (
              <>
                <Link to="/orders" className="hover:text-brand-navy transition-colors">
                  My Orders
                </Link>
                <Link to="/feedback" className="hover:text-brand-navy transition-colors">
                  My Feedback
                </Link>
              </>
            )}
            {isOwner && (
              <Link
                to="/owner/dashboard"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-navy text-white text-xs font-semibold hover:bg-brand-midnight transition-colors shadow-sm"
              >
                <Shield className="w-3.5 h-3.5 text-brand-lime" />
                Owner Portal
              </Link>
            )}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-3">
            {/* Cart Button */}
            <Link
              to="/cart"
              className="relative p-2.5 rounded-xl text-slate-700 hover:bg-slate-100 transition-colors"
              aria-label="View Cart"
            >
              <ShoppingBag className="w-5 h-5" />
              {itemCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-brand-lime text-brand-navy font-bold text-xs w-5 h-5 rounded-full flex items-center justify-center shadow">
                  {itemCount}
                </span>
              )}
            </Link>

            {/* Auth Button or User Menu */}
            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                <div className="hidden sm:flex flex-col text-right">
                  <span className="text-xs font-bold text-brand-navy">{user?.name}</span>
                  <span className="text-[10px] text-slate-500 capitalize">{user?.role.toLowerCase()}</span>
                </div>
                <button
                  onClick={handleLogout}
                  title="Sign out"
                  className="p-2 rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-4 py-2 text-sm font-semibold text-brand-navy hover:bg-slate-100 rounded-xl transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="hidden sm:inline-flex px-4 py-2 text-sm font-semibold text-white bg-brand-navy hover:bg-brand-midnight rounded-xl transition-colors shadow-sm"
                >
                  Register
                </Link>
              </div>
            )}

            {/* Mobile Menu Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-xl text-slate-700 hover:bg-slate-100"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-100 bg-white px-4 py-4 space-y-3">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className="block text-sm font-semibold text-slate-700 hover:text-brand-navy"
          >
            Menu & Discovery
          </Link>
          {isAuthenticated && (
            <>
              <Link
                to="/orders"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-sm font-semibold text-slate-700 hover:text-brand-navy"
              >
                My Orders
              </Link>
              <Link
                to="/feedback"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-sm font-semibold text-slate-700 hover:text-brand-navy"
              >
                My Feedback
              </Link>
            </>
          )}
          {isOwner && (
            <Link
              to="/owner/dashboard"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center gap-2 text-sm font-semibold text-brand-emerald"
            >
              <Shield className="w-4 h-4" />
              Owner Portal
            </Link>
          )}
        </div>
      )}
    </header>
  );
};
