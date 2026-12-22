'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Plus, Edit, Trash2, Play, Loader2 } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { StatCard, useLoader } from '@/components/ui/LiveTabShell';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { DemandPlanFormModal, ForecastRunModal } from '@/components/production/DemandPlanModals';
import { DEMAND_METHODS, demandPlanService, type DemandPlanRow } from '@/services/production/demand-plan.service';

const methodLabel = (m: string) => DEMAND_METHODS.find((x) => x.value === m)?.label ?? m;

/** Average MAPE of the last forecast run (one row per item), or null if never run. */
const lastMape = (p: DemandPlanRow) => {
  const rows = (p.forecastAccuracy ?? []).filter((a) => a.mape != null);
  return rows.length ? Math.round((rows.reduce((s, a) => s + Number(a.mape), 0) / (rows.length || 1)) * 10) / 10 : null;
};

const itemCount = (p: DemandPlanRow) => new Set((p.demandItems ?? []).map((i) => i.itemId)).size;

const statusTone: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  active: 'bg-blue-100 text-blue-700',
  approved: 'bg-green-100 text-green-700',
  archived: 'bg-yellow-100 text-yellow-800',
};

export default function DemandPlanningPage() {
  const router = useRouter();
  const [editing, setEditing] = useState<DemandPlanRow | 'new' | null>(null);
  const [running, setRunning] = useState<DemandPlanRow | null>(null);
  const [status, setStatus] = useState('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<DemandPlanRow | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { data, loading, error, retry } = useLoader(() => demandPlanService.list(), []);

  const plans = useMemo(() => (data ?? []).filter((p) => status === 'all' || p.status === status), [data, status]);
  const all = data ?? [];
  const runs = all.map(lastMape).filter((m): m is number => m != null);

  const remove = async (p: DemandPlanRow) => {
    if (busy) return;
    setBusy(p.id);
    setActionError(null);
    try {
      await demandPlanService.remove(p.id);
      setDeleting(null);
      retry();
    } catch (e: any) {
      setActionError(e?.response?.data?.message ?? e?.message ?? 'Delete failed');
    } finally {
      setBusy(null);
    }
  };

  const exportPlans = () =>
    exportToCsv(
      'demand-plans',
      plans.map((p) => ({
        planNumber: p.planNumber,
        name: p.name,
        status: p.status,
        method: methodLabel(p.forecastMethod),
        startDate: String(p.startDate).slice(0, 10),
        horizonMonths: p.planningHorizonMonths,
        items: itemCount(p),
        lastRunMapePercent: lastMape(p) ?? '',
      })),
    );

  return (
    <div className="min-h-screen space-y-4 bg-gray-50 px-3 py-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button onClick={() => router.back()} className="rounded-lg p-2 hover:bg-gray-100" aria-label="Back">
            <ArrowLeft className="h-5 w-5 text-gray-600" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Demand Planning</h1>
            <p className="text-sm text-gray-600">Forecast item demand from posted issue history</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={exportPlans} disabled={!plans.length} className="flex items-center gap-2 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50">
            <Download className="h-4 w-4" /> Export
          </button>
          <button onClick={() => setEditing('new')} className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700">
            <Plus className="h-4 w-4" /> New plan
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Plans" value={all.length} />
        <StatCard label="Items covered" value={new Set(all.flatMap((p) => (p.demandItems ?? []).map((i) => i.itemId))).size} />
        <StatCard label="Plans forecast at least once" value={runs.length} />
        <StatCard label="Average error of last runs (MAPE)" value={runs.length ? `${Math.round((runs.reduce((s, x) => s + x, 0) / (runs.length || 1)) * 10) / 10}%` : '—'} />
      </div>

      <div className="flex items-center gap-2">
        <label className="text-sm text-gray-600" htmlFor="status">Status</label>
        <select id="status" value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm">
          <option value="all">All</option>
          <option value="draft">Draft</option>
          <option value="active">Active</option>
          <option value="approved">Approved</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {actionError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{actionError}</div>}
      {loading && !data && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error} <button onClick={retry} className="ml-2 font-semibold underline">Retry</button>
        </div>
      )}

      {data && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          {plans.length === 0 ? (
            <p className="p-6 text-sm text-gray-500">No demand plans yet. Create one, add items, then run its forecast.</p>
          ) : (
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-2">Plan</th>
                  <th className="px-4 py-2">Method</th>
                  <th className="px-4 py-2">Starts</th>
                  <th className="px-4 py-2 text-right">Months</th>
                  <th className="px-4 py-2 text-right">Items</th>
                  <th className="px-4 py-2 text-right">Last run MAPE</th>
                  <th className="px-4 py-2">Status</th>
                  <th className="px-4 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {plans.map((p) => {
                  const mape = lastMape(p);
                  return (
                    <tr key={p.id}>
                      <td className="px-4 py-2">
                        <div className="font-medium text-gray-900">{p.name}</div>
                        <div className="font-mono text-xs text-gray-500">{p.planNumber}</div>
                      </td>
                      <td className="px-4 py-2">{methodLabel(p.forecastMethod)}</td>
                      <td className="px-4 py-2">{String(p.startDate).slice(0, 10)}</td>
                      <td className="px-4 py-2 text-right">{p.planningHorizonMonths}</td>
                      <td className="px-4 py-2 text-right">{itemCount(p)}</td>
                      <td className="px-4 py-2 text-right">{mape == null ? 'Not run' : `${mape}%`}</td>
                      <td className="px-4 py-2">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusTone[p.status] ?? 'bg-gray-100 text-gray-700'}`}>{p.status}</span>
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex justify-end gap-1">
                          <button onClick={() => setRunning(p)} disabled={!itemCount(p)} className="flex items-center gap-1 rounded px-2 py-1 text-blue-700 hover:bg-blue-50 disabled:opacity-40" title="Run forecast">
                            <Play className="h-4 w-4" /> Forecast
                          </button>
                          <button onClick={() => setEditing(p)} className="rounded p-1.5 text-gray-600 hover:bg-gray-100" title="Edit" aria-label={`Edit ${p.planNumber}`}>
                            <Edit className="h-4 w-4" />
                          </button>
                          <button onClick={() => setDeleting(p)} disabled={busy === p.id} className="rounded p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-40" title="Delete" aria-label={`Delete ${p.planNumber}`}>
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {editing && (
        <DemandPlanFormModal
          plan={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            retry();
          }}
        />
      )}
      <ConfirmDialog
        isOpen={!!deleting}
        onClose={() => setDeleting(null)}
        onConfirm={() => deleting && remove(deleting)}
        title="Delete demand plan"
        message={deleting ? `Delete ${deleting.planNumber} ${deleting.name}? Its saved forecast accuracy goes with it.` : ''}
        confirmLabel="Delete"
        variant="danger"
        loading={!!busy}
      />
      {running && <ForecastRunModal plan={running} onClose={() => setRunning(null)} onRan={retry} />}
    </div>
  );
}
