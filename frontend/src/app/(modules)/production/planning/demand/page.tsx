'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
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
    <div className="p-3 space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => router.back()} aria-label="Back">
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Demand Planning</h1>
            <p className="text-sm text-gray-600">Forecast item demand from posted issue history</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={exportPlans} disabled={!plans.length}>
            <Download /> Export
          </Button>
          <Button onClick={() => setEditing('new')}>
            <Plus /> New plan
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatCard label="Plans" value={all.length} />
        <StatCard label="Items covered" value={new Set(all.flatMap((p) => (p.demandItems ?? []).map((i) => i.itemId))).size} />
        <StatCard label="Plans forecast at least once" value={runs.length} />
        <StatCard label="Average error of last runs (MAPE)" value={runs.length ? `${Math.round((runs.reduce((s, x) => s + x, 0) / (runs.length || 1)) * 10) / 10}%` : '—'} />
      </div>

      <div className="flex items-center gap-2">
        <label className="text-sm text-gray-600" htmlFor="status">Status</label>
        <select id="status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
          <option value="all">All</option>
          <option value="draft">Draft</option>
          <option value="active">Active</option>
          <option value="approved">Approved</option>
          <option value="archived">Archived</option>
        </select>
      </div>

      {actionError && <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{actionError}</div>}
      {loading && !data && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error} <button onClick={retry} className="ml-2 font-semibold underline">Retry</button>
        </div>
      )}

      {data && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          {plans.length === 0 ? (
            <p className="p-3 text-sm text-gray-500">No demand plans yet. Create one, add items, then run its forecast.</p>
          ) : (
            <DataGrid emptyText={null}>
              <thead className="text-gray-500">
                <tr>
                  <th>Plan</th>
                  <th>Method</th>
                  <th>Starts</th>
                  <th className="text-right">Months</th>
                  <th className="text-right">Items</th>
                  <th className="text-right">Last run MAPE</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {plans.map((p) => {
                  const mape = lastMape(p);
                  return (
                    <tr key={p.id}>
                      <td>
                        <div className="font-medium text-gray-900">{p.name}</div>
                        <div className="font-mono text-xs text-gray-500">{p.planNumber}</div>
                      </td>
                      <td>{methodLabel(p.forecastMethod)}</td>
                      <td>{String(p.startDate).slice(0, 10)}</td>
                      <td className="text-right">{p.planningHorizonMonths}</td>
                      <td className="text-right">{itemCount(p)}</td>
                      <td className="text-right">{mape == null ? 'Not run' : `${mape}%`}</td>
                      <td>
                        <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${statusTone[p.status] ?? 'bg-gray-100 text-gray-700'}`}>{p.status}</span>
                      </td>
                      <td>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => setRunning(p)} disabled={!itemCount(p)} title="Run forecast">
                            <Play /> Forecast
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => setEditing(p)} className="h-7 w-7" title="Edit" aria-label={`Edit ${p.planNumber}`}>
                            <Edit />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => setDeleting(p)} disabled={busy === p.id} className="text-red-700 h-7 w-7" title="Delete" aria-label={`Delete ${p.planNumber}`}>
                            <Trash2 />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </DataGrid>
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
