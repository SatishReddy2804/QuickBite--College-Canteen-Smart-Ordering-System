import React, { useState, useEffect } from 'react';
import { Store, Save, CheckCircle2, Clock } from 'lucide-react';
import { api } from '../../services/api.js';

export const SettingsPage: React.FC = () => {
  const [canteenName, setCanteenName] = useState('QuickBite Campus Canteen');
  const [isOpen, setIsOpen] = useState(true);
  const [closureMessage, setClosureMessage] = useState('');
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [openTime, setOpenTime] = useState('08:00');
  const [closeTime, setCloseTime] = useState('20:30');
  const [allowScheduledWhenClosed, setAllowScheduledWhenClosed] = useState(true);
  const [kitchenCapacity, setKitchenCapacity] = useState(4);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    api.getCanteenStatus().then((res) => {
      if (res.success && res.settings) {
        const s = res.settings;
        setCanteenName(s.canteenName);
        setIsOpen(s.isOpen);
        setClosureMessage(s.closureMessage || '');
        setScheduleEnabled(Boolean(s.scheduleEnabled));
        setOpenTime(s.openTime || '08:00');
        setCloseTime(s.closeTime || '20:30');
        setAllowScheduledWhenClosed(Boolean(s.allowScheduledWhenClosed));
        setKitchenCapacity(s.kitchenCapacity || 4);
      }
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      setSavedMsg(null);
      const res = await api.updateCanteenStatus({
        canteenName,
        isOpen,
        closureMessage,
        scheduleEnabled,
        openTime,
        closeTime,
        allowScheduledWhenClosed,
        kitchenCapacity: Number(kitchenCapacity),
      });
      if (res.success) {
        setSavedMsg('Canteen operating settings saved & broadcasted to all sessions!');
      } else {
        setSavedMsg(`Error: ${res.error || 'Failed to update settings'}`);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-brand-navy">Canteen Operating Settings</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Persistent store open/close control, operating hours, kitchen capacity, and customer notices
        </p>
      </div>

      {savedMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{savedMsg}</span>
        </div>
      )}

      <form
        onSubmit={handleSave}
        className="bg-white rounded-3xl border border-slate-200/80 p-6 shadow-xs space-y-5 text-xs"
      >
        <div>
          <label className="block font-bold text-slate-700 uppercase mb-1">Canteen Display Name</label>
          <input
            type="text"
            required
            value={canteenName}
            onChange={(e) => setCanteenName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 font-semibold"
          />
        </div>

        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between">
          <div>
            <span className="font-extrabold text-sm text-brand-navy flex items-center gap-1.5">
              <Store className="w-4 h-4 text-brand-emerald" /> Kitchen Accepting Immediate Orders
            </span>
            <p className="text-slate-500 mt-0.5">
              Persists in MongoDB and synchronizes instantly across every customer portal session.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isOpen}
              onChange={(e) => setIsOpen(e.target.checked)}
              className="w-5 h-5 accent-brand-emerald"
            />
            <span className={`font-black ${isOpen ? 'text-emerald-700' : 'text-red-600'}`}>
              {isOpen ? 'OPEN' : 'CLOSED'}
            </span>
          </label>
        </div>

        <div>
          <label className="block font-bold text-slate-700 uppercase mb-1">
            Temporary Closure Banner Message
          </label>
          <textarea
            rows={2}
            value={closureMessage}
            onChange={(e) => setClosureMessage(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200"
          />
        </div>

        <div className="p-4 rounded-2xl border border-slate-200 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-800 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-brand-navy" /> Enforce Daily Operating Schedule
            </span>
            <input
              type="checkbox"
              checked={scheduleEnabled}
              onChange={(e) => setScheduleEnabled(e.target.checked)}
              className="w-4 h-4 accent-brand-navy"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Open Time (24h)</label>
              <input
                type="time"
                value={openTime}
                onChange={(e) => setOpenTime(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Close Time (24h)</label>
              <input
                type="time"
                value={closeTime}
                onChange={(e) => setCloseTime(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-2xl border border-slate-200 flex items-center justify-between">
            <div>
              <span className="font-bold text-slate-800 block">Allow Scheduled Slots When Closed</span>
              <span className="text-[11px] text-slate-500">
                Students can pre-book upcoming pickup slots off-hours.
              </span>
            </div>
            <input
              type="checkbox"
              checked={allowScheduledWhenClosed}
              onChange={(e) => setAllowScheduledWhenClosed(e.target.checked)}
              className="w-4 h-4 accent-brand-navy"
            />
          </div>

          <div className="p-4 rounded-2xl border border-slate-200">
            <label className="block font-bold text-slate-800 mb-1">
              Active Kitchen Workstations
            </label>
            <input
              type="number"
              min={1}
              max={20}
              value={kitchenCapacity}
              onChange={(e) => setKitchenCapacity(Number(e.target.value))}
              className="w-full px-3 py-1.5 rounded-xl border border-slate-200 font-bold"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-3 rounded-xl bg-brand-navy hover:bg-brand-midnight text-white font-bold flex items-center gap-2"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving Settings...' : 'Save Operating Settings'}
        </button>
      </form>
    </div>
  );
};
