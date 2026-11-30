import React, { useState, useEffect } from 'react';
import { ListOrdered, Clock, Flame, ShieldAlert, Sparkles, AlertCircle } from 'lucide-react';
import { api } from '../../services/api.js';

export const IntelligentQueuePage: React.FC = () => {
  const [queue, setQueue] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchQueue = async () => {
    try {
      setLoading(true);
      const res = await api.getIntelligentQueue();
      if (res.success && res.queue) {
        setQueue(res.queue);
      }
    } catch (err) {
      console.error('Failed to load queue', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueue();
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">Intelligent Queue Scheduler</h1>
          <p className="text-xs text-slate-500 mt-0.5">Algorithmic ticket sequencing based on deadline urgency, starvation prevention, and kitchen load</p>
        </div>
        <button
          onClick={fetchQueue}
          className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          Recalculate Priorities
        </button>
      </div>

      {/* Algorithmic Scheduling Policy Card */}
      <div className="bg-gradient-to-r from-brand-navy to-brand-midnight text-white p-6 rounded-3xl shadow-sm border border-slate-800">
        <div className="flex items-center gap-2 mb-2">
          <Sparkles className="w-5 h-5 text-brand-lime" />
          <h3 className="font-extrabold text-sm">Dynamic Scheduling Formula</h3>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
          QuickBite replaces simple FIFO (first-in-first-out) with multi-factor priority scoring. Factors include pickup deadline urgency, elapsed wait minutes (with automatic anti-starvation boost for tickets waiting &gt; 10 mins), item prep complexity, and kitchen station concurrency.
        </p>
      </div>

      {/* Prioritized Queue List */}
      <div className="space-y-3">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div key={n} className="bg-white rounded-2xl h-24 animate-pulse border border-slate-200" />
            ))}
          </div>
        ) : queue.length === 0 ? (
          <div className="text-center py-16 bg-white rounded-3xl border border-slate-200">
            <ListOrdered className="w-12 h-12 text-slate-300 mx-auto mb-2" />
            <h3 className="font-bold text-base text-slate-800">No active queue tickets</h3>
            <p className="text-xs text-slate-500">Orders placed by diners will be prioritized here in real-time.</p>
          </div>
        ) : (
          queue.map((item, index) => {
            const isHighPriority = item.priorityScore >= 75;

            return (
              <div
                key={item.id}
                className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4">
                  {/* Position number */}
                  <span className="w-8 h-8 rounded-full bg-slate-100 text-slate-600 font-extrabold text-sm flex items-center justify-center">
                    #{index + 1}
                  </span>

                  {/* Token */}
                  <span className="w-12 h-10 rounded-xl bg-brand-navy text-brand-lime font-black text-lg flex items-center justify-center shadow-xs">
                    {item.token}
                  </span>

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900">{item.customerName}</span>
                      <span className="text-xs font-mono text-slate-400">({item.orderNumber})</span>
                    </div>
                    <p className="text-xs text-slate-600 line-clamp-1 mt-0.5">
                      {item.items.map((it: any) => `${it.quantity}x ${it.name}`).join(', ')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-4 w-full md:w-auto justify-between md:justify-end pt-3 md:pt-0 border-t md:border-0 border-slate-100">
                  <div className="text-left md:text-right">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Elapsed Waiting
                    </span>
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {item.waitMinutes} mins
                    </span>
                  </div>

                  {/* Scheduling Reason Badge */}
                  <div className="text-left md:text-right">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Scheduling Reason
                    </span>
                    <span className="text-xs font-semibold text-slate-600">
                      {item.schedulingReason}
                    </span>
                  </div>

                  {/* Priority Score Badge */}
                  <div className="text-right">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Score
                    </span>
                    <span
                      className={`px-3 py-1 rounded-xl font-black text-sm ${
                        isHighPriority
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {item.priorityScore}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
