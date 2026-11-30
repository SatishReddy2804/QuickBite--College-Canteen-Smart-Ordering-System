import React from 'react';
import { Utensils, Heart, ShieldCheck, Zap } from 'lucide-react';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-brand-navy text-slate-300 mt-20 border-t border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand Info */}
          <div className="col-span-1 md:col-span-2">
            <div className="flex items-center gap-2 mb-3">
              <div className="w-8 h-8 rounded-lg bg-brand-lime/20 flex items-center justify-center text-brand-lime">
                <Utensils className="w-4 h-4" />
              </div>
              <span className="font-extrabold text-xl text-white tracking-tight">
                Quick<span className="text-brand-lime">Bite</span>
              </span>
            </div>
            <p className="text-sm text-slate-400 max-w-sm mb-4 leading-relaxed">
              Smart Ordering. Less Waiting. Better Dining. An elite campus canteen operating system empowering students with fast pickup and operators with machine learning intelligence.
            </p>
            <div className="flex items-center gap-4 text-xs text-slate-400">
              <span className="flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-brand-lime" /> Razorpay Test Secured
              </span>
              <span className="flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-brand-lime" /> Real-time Socket.IO Sync
              </span>
            </div>
          </div>

          {/* Quick Links */}
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">Campus Dining</h4>
            <ul className="space-y-2 text-sm text-slate-400">
              <li>Morning Breakfast Specials</li>
              <li>Value Thali Combos</li>
              <li>Smart Picks Recommendations</li>
              <li>Pickup Slot Reservations</li>
            </ul>
          </div>

          {/* Operating Info */}
          <div>
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-3">Canteen Timings</h4>
            <p className="text-sm text-slate-400 leading-relaxed mb-2">
              Monday – Saturday<br />
              <strong className="text-white">08:30 AM – 08:30 PM</strong>
            </p>
            <p className="text-xs text-slate-500">
              Central Campus Food Court, Block 3
            </p>
          </div>
        </div>

        <div className="border-t border-slate-800/80 mt-10 pt-6 flex flex-col sm:flex-row items-center justify-between text-xs text-slate-500">
          <p>© 2026 QuickBite Canteen Operating System. All rights reserved.</p>
          <p className="flex items-center gap-1 mt-2 sm:mt-0">
            Crafted with precision & algorithmic honesty <Heart className="w-3 h-3 text-red-500 fill-red-500" />
          </p>
        </div>
      </div>
    </footer>
  );
};
