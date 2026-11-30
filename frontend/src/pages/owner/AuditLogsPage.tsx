import React, { useState, useEffect } from 'react';
import { ShieldCheck, RefreshCw, Filter } from 'lucide-react';
import { api } from '../../services/api.js';
import { AuditLogEntry } from '../../types/index.js';

export const AuditLogsPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [entityFilter, setEntityFilter] = useState('ALL');

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const res = await api.getAuditLogs(entityFilter !== 'ALL' ? { entity: entityFilter } : undefined);
      if (res.success && res.logs) {
        setLogs(res.logs);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [entityFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-brand-navy">Security &amp; Operations Audit History</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Immutable trail of authentication, menu pricing, inventory mutations, payments, and overrides
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-xl border border-slate-200 text-xs">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="bg-transparent font-semibold text-slate-700 focus:outline-none"
            >
              <option value="ALL">All Entities</option>
              <option value="User">Auth &amp; Users</option>
              <option value="Order">Orders &amp; Queue</option>
              <option value="Payment">Payments &amp; Refunds</option>
              <option value="MenuItem">Menu &amp; Pricing</option>
              <option value="Inventory">Inventory</option>
              <option value="Recipe">Recipes</option>
              <option value="CanteenSettings">Canteen Status</option>
            </select>
          </div>
          <button
            onClick={fetchLogs}
            className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor &amp; Role</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Entity</th>
                <th className="py-3 px-4">Contextual Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-12 text-slate-400">
                    Loading audit log...
                  </td>
                </tr>
              ) : logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-12 text-slate-400">
                    No audit records found.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const actor = typeof log.actorId === 'object' ? log.actorId : null;
                  return (
                    <tr key={log._id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-[11px] text-slate-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-slate-800 block">
                          {actor?.name || log.actorRole}
                        </span>
                        <span className="text-[10px] font-bold uppercase text-brand-emerald">
                          {log.actorRole}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex items-center gap-1 font-mono font-bold text-[11px] bg-slate-100 text-brand-navy px-2 py-0.5 rounded">
                          <ShieldCheck className="w-3 h-3 text-brand-emerald" />
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700 font-semibold">{log.entity}</td>
                      <td className="py-3 px-4 font-mono text-[10px] text-slate-600 max-w-md break-all">
                        {JSON.stringify(log.details)}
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
