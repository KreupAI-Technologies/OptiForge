'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, Calendar, CheckCircle, Target, TrendingUp } from 'lucide-react';
import { HrPagesService, type KpiStatus, type KpiTrackingRow } from '@/services/hr-pages.service';

const STATUS: Record<KpiStatus, { label: string; colour: string }> = {
  'not-started': { label: 'Not started', colour: 'text-gray-600 bg-gray-50 border-gray-200' },
  'on-track': { label: 'On track', colour: 'text-green-600 bg-green-50 border-green-200' },
  'at-risk': { label: 'At risk', colour: 'text-red-600 bg-red-50 border-red-200' },
  completed: { label: 'Completed', colour: 'text-blue-600 bg-blue-50 border-blue-200' },
  missed: { label: 'Missed', colour: 'text-orange-700 bg-orange-50 border-orange-200' },
};

/** Assigned KPIs with their measured value; recording a value recalculates achievement and status on the server. */
export default function KPITrackingPage() {
  const [kpis, setKpis] = useState<KpiTrackingRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<KpiTrackingRow | null>(null);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    HrPagesService.kpiTracking()
      .then((rows) => {
        if (!cancelled) {
          setKpis(Array.isArray(rows) ? rows : []);
          setLoadError(null);
        }
      })
      .catch((e) => !cancelled && setLoadError(e instanceof Error ? e.message : 'Failed to load KPIs'))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    setSaveError(null);
    try {
      await HrPagesService.recordKpiProgress(selected.id, Number(value));
      setSelected(null);
      setValue('');
      setReloadKey((k) => k + 1);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to record the value');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-6 space-y-3">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <TrendingUp className="h-8 w-8 text-purple-600" />
          KPI Tracking
        </h1>
        <p className="text-gray-500 mt-1">
          Record each KPI&apos;s measured value. KPIs come from <Link href="/hr/performance/kpi/assignment" className="text-purple-600 underline">KPI assignment</Link>.
        </p>
      </div>

      {loadError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {loadError}
        </div>
      )}
      {isLoading && <p className="text-sm text-gray-500">Loading…</p>}
      {!isLoading && !loadError && kpis.length === 0 && <p className="text-sm text-gray-500">No KPIs assigned yet.</p>}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {kpis.map((kpi) => {
          const st = STATUS[kpi.status] ?? STATUS['not-started'];
          const pct = kpi.progressPercent == null ? 0 : Math.min(Number(kpi.progressPercent), 100);
          return (
            <div key={kpi.id} className="bg-white rounded-xl shadow-sm border border-gray-200 p-3 flex flex-col">
              <div className="flex justify-between items-start mb-2 gap-2">
                <div>
                  <h3 className="font-semibold text-gray-900">{kpi.title}</h3>
                  <p className="text-xs text-gray-500">{[kpi.employeeName, kpi.period].filter(Boolean).join(' · ')}</p>
                </div>
                <span className={`px-2 py-1 rounded-full text-xs font-medium border ${st.colour}`}>{st.label}</span>
              </div>
              {kpi.description && <p className="text-sm text-gray-500 mb-2">{kpi.description}</p>}
              <div className="space-y-1 mt-auto">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Achievement</span>
                  <span className="text-gray-900">
                    {kpi.progressPercent == null ? '—' : `${kpi.progressPercent}%`} ({kpi.actualValue ?? '—'} / {kpi.targetValue ?? kpi.target ?? '—'} {kpi.unit})
                  </span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2">
                  <div className={`h-2 rounded-full ${kpi.status === 'completed' ? 'bg-blue-500' : kpi.status === 'on-track' ? 'bg-green-500' : 'bg-red-500'}`} style={{ width: `${pct}%` }} />
                </div>
                <div className="flex justify-between text-xs text-gray-500 pt-1">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3 w-3" /> {kpi.dueDate ? `Due ${kpi.dueDate}` : 'No due date'}
                  </span>
                  <span className="flex items-center gap-1">
                    <Target className="h-3 w-3" /> Weight {kpi.weightage ?? '—'}
                    {kpi.targetType === 'lower_better' ? ' · lower is better' : ''}
                  </span>
                </div>
                <button
                  onClick={() => {
                    setSelected(kpi);
                    setValue(kpi.actualValue == null ? '' : String(kpi.actualValue));
                    setSaveError(null);
                  }}
                  className="mt-2 w-full px-3 py-2 border border-purple-200 text-purple-700 rounded-lg text-sm hover:bg-purple-50"
                >
                  Record value
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {selected && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
          <form onSubmit={save} className="bg-white rounded-xl shadow-xl w-full max-w-md p-4 space-y-3">
            <h3 className="text-lg font-bold text-gray-900">Record value: {selected.title}</h3>
            <p className="text-sm text-gray-500">
              Target {selected.targetValue ?? selected.target ?? '—'} {selected.unit}
              {selected.targetType === 'lower_better' ? ' (lower is better)' : ''}.
            </p>
            {saveError && <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded text-sm">{saveError}</div>}
            <input
              type="number"
              step="any"
              required
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-full border border-gray-300 rounded-lg px-3 py-2"
              placeholder="Measured value"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setSelected(null)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
                Cancel
              </button>
              <button type="submit" disabled={saving || value === ''} className="px-3 py-2 bg-purple-600 text-white rounded-lg text-sm disabled:opacity-50 flex items-center gap-1">
                <CheckCircle className="h-4 w-4" /> {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
