import React, { useState, useEffect } from 'react';
import {
  ChefHat,
  Utensils,
  PackageCheck,
  Clock,
  CheckCircle2,
  AlertCircle,
  Layers,
  Flame,
} from 'lucide-react';
import { api } from '../../services/api.js';
import { useSocket } from '../../contexts/SocketContext.js';

export const KdsPage: React.FC = () => {
  const { socket } = useSocket();

  const [activeTab, setActiveTab] = useState<'TICKETS' | 'BATCHES' | 'PICKUP'>('TICKETS');
  const [kdsData, setKdsData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const fetchKds = async () => {
    try {
      setLoading(true);
      const res = await api.getKdsFeed();
      if (res.success) {
        setKdsData(res);
      }
    } catch (err) {
      console.error('Failed to load KDS feed', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchKds();
  }, []);

  // Real-time synchronization
  useEffect(() => {
    if (!socket) return;

    socket.on('order:created', () => {
      fetchKds();
    });

    socket.on('order:status_updated', () => {
      fetchKds();
    });

    return () => {
      socket.off('order:created');
      socket.off('order:status_updated');
    };
  }, [socket]);

  const handleAdvanceStatus = async (orderId: string, nextStatus: string) => {
    try {
      await api.updateOrderStatus(orderId, nextStatus);
      fetchKds();
    } catch (err) {
      console.error('Failed to bump stage', err);
    }
  };

  const tickets = kdsData?.views?.customerOrders || [];
  const batches = kdsData?.views?.preparationBatches || [];
  const readyOrders = kdsData?.views?.pickupHandover || [];

  return (
    <div className="space-y-6">
      {/* KDS Header & View Switcher */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-brand-navy p-4 rounded-3xl text-white shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-brand-lime flex items-center justify-center text-brand-navy">
            <ChefHat className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight">Kitchen Display System (KDS)</h1>
            <p className="text-xs text-slate-300">Touch-optimized order prep and queue coordination</p>
          </div>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex items-center gap-1.5 bg-brand-midnight p-1 rounded-2xl text-xs font-bold">
          <button
            onClick={() => setActiveTab('TICKETS')}
            className={`px-4 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
              activeTab === 'TICKETS' ? 'bg-brand-lime text-brand-navy font-black shadow-sm' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Utensils className="w-3.5 h-3.5" /> Order Tickets ({tickets.length})
          </button>
          <button
            onClick={() => setActiveTab('BATCHES')}
            className={`px-4 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
              activeTab === 'BATCHES' ? 'bg-brand-lime text-brand-navy font-black shadow-sm' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Prep Batches ({batches.length})
          </button>
          <button
            onClick={() => setActiveTab('PICKUP')}
            className={`px-4 py-2 rounded-xl flex items-center gap-1.5 transition-all ${
              activeTab === 'PICKUP' ? 'bg-brand-lime text-brand-navy font-black shadow-sm' : 'text-slate-300 hover:text-white'
            }`}
          >
            <PackageCheck className="w-3.5 h-3.5" /> Pickup Handover ({readyOrders.length})
          </button>
        </div>
      </div>

      {/* VIEW A: CUSTOMER ORDER TICKETS */}
      {activeTab === 'TICKETS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {tickets.length === 0 ? (
            <div className="col-span-full py-16 text-center bg-white rounded-3xl border border-slate-200">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-2" />
              <h3 className="font-bold text-base text-slate-800">Kitchen Queue Clear!</h3>
              <p className="text-xs text-slate-500">All student dining tickets have been completed.</p>
            </div>
          ) : (
            tickets.map((ticket: any) => {
              const isPreparing = ticket.status === 'PREPARING';

              return (
                <div
                  key={ticket._id}
                  className={`bg-white rounded-2xl border-2 overflow-hidden flex flex-col justify-between shadow-xs transition-all ${
                    isPreparing ? 'border-amber-500 ring-2 ring-amber-100' : 'border-slate-200'
                  }`}
                >
                  {/* Ticket Header */}
                  <div className={`p-4 flex items-center justify-between text-white ${
                    isPreparing ? 'bg-amber-600' : 'bg-brand-navy'
                  }`}>
                    <div>
                      <span className="text-2xl font-black">{ticket.token}</span>
                      <span className="text-[10px] text-slate-200 block font-mono">
                        #{ticket.orderNumber}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-xs font-bold block">{ticket.customer.name}</span>
                      <span className="text-[10px] font-semibold text-slate-200 uppercase">
                        {ticket.pickupPreference}
                      </span>
                    </div>
                  </div>

                  {/* Items list */}
                  <div className="p-4 space-y-2.5 flex-1">
                    {ticket.specialInstructions && (
                      <div className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                        Order Note: {ticket.specialInstructions}
                      </div>
                    )}
                    {ticket.items.map((it: any, idx: number) => (
                      <div key={idx} className="flex items-start justify-between text-xs pb-2 border-b border-slate-100 last:border-0">
                        <div>
                          <span className="font-bold text-slate-900 text-sm">{it.quantity}x {it.name}</span>
                          {it.customization && (
                            <p className="text-[11px] font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded mt-1">
                              * {it.customization}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Bump Stage Footer Action */}
                  <div className="p-3 bg-slate-50 border-t border-slate-100">
                    {ticket.status === 'CONFIRMED' || ticket.status === 'PLACED' ? (
                      <button
                        onClick={() => handleAdvanceStatus(ticket._id, 'PREPARING')}
                        className="w-full py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs active:scale-98 transition-all flex items-center justify-center gap-1.5"
                      >
                        <ChefHat className="w-4 h-4" /> Start Preparation
                      </button>
                    ) : (
                      <button
                        onClick={() => handleAdvanceStatus(ticket._id, 'READY')}
                        className="w-full py-2.5 rounded-xl bg-brand-emerald hover:bg-emerald-700 text-white font-bold text-xs shadow-xs active:scale-98 transition-all flex items-center justify-center gap-1.5"
                      >
                        <PackageCheck className="w-4 h-4" /> Ready for Pickup
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* VIEW B: BATCH PREPARATION VIEW */}
      {activeTab === 'BATCHES' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {batches.length === 0 ? (
            <div className="col-span-full py-16 text-center bg-white rounded-3xl border border-slate-200">
              <Layers className="w-12 h-12 text-slate-300 mx-auto mb-2" />
              <h3 className="font-bold text-base text-slate-800">No active batches</h3>
              <p className="text-xs text-slate-500">Item requirements will aggregate here automatically as orders arrive.</p>
            </div>
          ) : (
            batches.map((batch: any, idx: number) => (
              <div key={idx} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="w-10 h-10 rounded-xl bg-amber-500 text-white font-black text-lg flex items-center justify-center shadow-xs">
                      {batch.quantity}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      Batch Requirement
                    </span>
                  </div>

                  <h3 className="font-extrabold text-base text-slate-900 mb-2">{batch.name}</h3>

                  <div className="mb-3">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">
                      Associated Tokens:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {batch.orderTokens.map((tok: string) => (
                        <span key={tok} className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-xs font-bold">
                          {tok}
                        </span>
                      ))}
                    </div>
                  </div>

                  {batch.specialNotes.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200/60 text-[11px] text-amber-900 font-medium">
                      <strong>Special Customizations:</strong>
                      <ul className="list-disc list-inside mt-0.5 space-y-0.5">
                        {batch.specialNotes.map((note: string, nIdx: number) => (
                          <li key={nIdx}>{note}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* VIEW C: PICKUP HANDOVER VIEW */}
      {activeTab === 'PICKUP' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {readyOrders.length === 0 ? (
            <div className="col-span-full py-16 text-center bg-white rounded-3xl border border-slate-200">
              <PackageCheck className="w-12 h-12 text-slate-300 mx-auto mb-2" />
              <h3 className="font-bold text-base text-slate-800">No orders waiting for pickup</h3>
              <p className="text-xs text-slate-500">Orders marked ready will appear here for student collection.</p>
            </div>
          ) : (
            readyOrders.map((ord: any) => (
              <div key={ord._id} className="bg-white p-5 rounded-2xl border-2 border-emerald-500 shadow-xs flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="w-12 h-10 rounded-xl bg-emerald-600 text-white font-black text-xl flex items-center justify-center shadow-xs">
                      {ord.token}
                    </span>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full uppercase tracking-wider">
                      Ready at Counter
                    </span>
                  </div>

                  <h3 className="font-bold text-sm text-slate-900 mb-0.5">{ord.customer.name}</h3>
                  <p className="text-[11px] text-slate-500 font-mono mb-3">Order #{ord.orderNumber}</p>

                  <div className="divide-y divide-slate-100 text-xs mb-4">
                    {ord.items.map((it: any, idx: number) => (
                      <div key={idx} className="py-1.5 flex justify-between">
                        <span className="font-medium text-slate-800">{it.quantity}x {it.name}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  onClick={() => handleAdvanceStatus(ord._id, 'COMPLETED')}
                  className="w-full py-2.5 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white font-bold text-xs transition-colors flex items-center justify-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4 text-brand-lime" /> Handover Complete
                </button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
