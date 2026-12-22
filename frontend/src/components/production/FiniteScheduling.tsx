'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Calendar, Download, RefreshCw, BarChart3, Settings, Play, Pause, Zap, AlertCircle } from 'lucide-react';
import { ProductionAdvancedService as api } from '@/services/production/production-advanced.service';
import { exportToCsv } from '@/lib/export';
import {
  LoadState,
  NoticeBar,
  StatCard,
  StatusBadge,
  fmtDate,
  fmtNum,
  useActionRunner,
  useApiList,
} from './advanced/shared';

/**
 * Finite scheduling: work orders against work-centre capacity, loaded from
 * /production/work-order and /production/work-center. Start, pause (hold),
 * resume and re-optimise call the backend. GAP-23.
 */
export default function FiniteScheduling() {
  const router = useRouter();
  const orders = useApiList(() => api.getWorkOrders());
  const centers = useApiList(() => api.getWorkCenters());
  const schedules = useApiList(() => api.getProductionSchedules());
  const [selectedCenter, setSelectedCenter] = useState<string>('all');
  const { notice, setNotice, busy, run } = useActionRunner(orders.reload);

  const openOrders = useMemo(
    () =>
      orders.items
        .filter((w: any) => !['Closed', 'Cancelled'].includes(w.status))
        .filter((w: any) => selectedCenter === 'all' || w.workCenterId === selectedCenter)
        .sort((a: any, b: any) => String(a.plannedStartDate ?? '').localeCompare(String(b.plannedStartDate ?? ''))),
    [orders.items, selectedCenter],
  );

  const now = Date.now();
  const constraints = useMemo(
    () =>
      openOrders.filter(
        (w: any) =>
          w.status === 'On Hold' ||
          (w.status !== 'Completed' && w.plannedEndDate && new Date(w.plannedEndDate).getTime() < now),
      ),
    [openOrders, now],
  );

  const latestSchedule = schedules.items[0];

  const handleReoptimize = () => {
    if (!latestSchedule) {
      setNotice({ kind: 'error', text: 'No production schedule exists yet. Create one under Scheduling first.' });
      return;
    }
    run(
      'optimize',
      () => api.optimizeProductionSchedule(latestSchedule.id),
      `Schedule ${latestSchedule.scheduleNumber ?? latestSchedule.scheduleName ?? ''} re-optimised.`,
    );
  };

  const handleExportSchedule = () =>
    exportToCsv(`finite-schedule-${new Date().toISOString().slice(0, 10)}`, openOrders, [
      { key: 'workOrderNumber', label: 'Work order' },
      { key: 'itemName', label: 'Product' },
      { key: 'workCenterName', label: 'Work centre' },
      { key: 'status', label: 'Status' },
      { key: 'priority', label: 'Priority' },
      { key: 'plannedQuantity', label: 'Planned qty' },
      { key: 'producedQuantity', label: 'Produced qty' },
      { key: 'plannedStartDate', label: 'Planned start' },
      { key: 'plannedEndDate', label: 'Planned end' },
    ]);

  const handleStartJob = (wo: any) => {
    if (wo.status === 'On Hold') {
      run(wo.id, () => api.resumeWorkOrder(wo.id), `${wo.workOrderNumber} resumed.`);
    } else if (wo.status === 'Submitted') {
      run(
        wo.id,
        async () => {
          await api.releaseWorkOrder(wo.id);
          await api.startWorkOrder(wo.id);
        },
        `${wo.workOrderNumber} released and started.`,
      );
    } else {
      run(wo.id, () => api.startWorkOrder(wo.id), `${wo.workOrderNumber} started.`);
    }
  };

  const handlePauseJob = (wo: any) => {
    const reason = window.prompt(`Reason for putting ${wo.workOrderNumber} on hold?`, '');
    if (reason === null) return;
    run(wo.id, () => api.holdWorkOrder(wo.id, reason), `${wo.workOrderNumber} put on hold.`);
  };

  return (
    <div className="space-y-3">
      <div className="rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 p-3 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Calendar className="h-8 w-8" />
            <div>
              <h2 className="text-2xl font-bold">Finite Capacity Scheduling</h2>
              <p className="text-blue-100">Work orders against work-centre capacity</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={handleReoptimize} disabled={busy === 'optimize'} className="flex items-center gap-1 rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30 disabled:opacity-50">
              <Zap className="h-4 w-4" /> Re-optimise
            </button>
            <button onClick={() => router.push('/production/scheduling/gantt')} className="flex items-center gap-1 rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30">
              <BarChart3 className="h-4 w-4" /> Gantt
            </button>
            <button onClick={handleExportSchedule} className="flex items-center gap-1 rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30">
              <Download className="h-4 w-4" /> Export
            </button>
            <button onClick={() => router.push('/production/settings/work-centers')} className="rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30" aria-label="Work centre settings">
              <Settings className="h-4 w-4" />
            </button>
            <button onClick={() => { orders.reload(); centers.reload(); }} className="rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30" aria-label="Refresh">
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Open work orders" value={openOrders.length} />
        <StatCard label="In progress" value={openOrders.filter((w: any) => w.status === 'In Progress').length} />
        <StatCard label="On hold / late" value={constraints.length} />
        <StatCard label="Work centres" value={(centers.items ?? []).length} />
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-3">
        <h3 className="mb-2 font-semibold text-gray-900">Work-centre capacity</h3>
        <LoadState loading={centers.loading} error={centers.error} empty={!centers.items.length} emptyText="No work centres set up." />
        <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
          {(centers.items ?? []).map((c: any) => {
            const util = Number(c.capacityUtilizationPercentage ?? 0);
            const active = selectedCenter === c.id;
            return (
              <button
                key={c.id}
                onClick={() => setSelectedCenter(active ? 'all' : c.id)}
                className={`rounded-lg border p-3 text-left ${active ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:bg-gray-50'}`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-medium text-gray-900">{c.workCenterName ?? c.workCenterCode}</span>
                  <StatusBadge status={c.status} />
                </div>
                <div className="mt-2 h-2 rounded-full bg-gray-200">
                  <div className={`h-2 rounded-full ${util > 90 ? 'bg-red-500' : util > 75 ? 'bg-amber-500' : 'bg-green-500'}`} style={{ width: `${Math.min(100, util)}%` }} />
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  {fmtNum(util, 1)}% utilised · {fmtNum(c.availableCapacityHoursPerDay, 1)} h/day available
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {constraints.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
          <h3 className="mb-2 flex items-center gap-2 font-semibold text-amber-900">
            <AlertCircle className="h-4 w-4" /> Constraints
          </h3>
          <ul className="space-y-1 text-sm text-amber-900">
            {constraints.map((w: any) => (
              <li key={w.id} className="flex items-center justify-between">
                <span>
                  {w.workOrderNumber}: {w.status === 'On Hold' ? 'on hold' : `late (planned end ${fmtDate(w.plannedEndDate)})`}
                </span>
                {w.status === 'On Hold' && (
                  <button onClick={() => handleStartJob(w)} disabled={busy === w.id} className="rounded bg-amber-600 px-2 py-1 text-xs text-white disabled:opacity-50">
                    Resume
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="rounded-lg border border-gray-200 bg-white p-3">
        <h3 className="mb-2 font-semibold text-gray-900">
          Scheduled jobs {selectedCenter !== 'all' && <span className="text-sm font-normal text-gray-500">(filtered by work centre)</span>}
        </h3>
        <LoadState loading={orders.loading} error={orders.error} empty={!openOrders.length} emptyText="No open work orders." />
        {!orders.loading && openOrders.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left text-xs uppercase text-gray-500">
                  <th className="py-2 pr-3">Work order</th>
                  <th className="py-2 pr-3">Product</th>
                  <th className="py-2 pr-3">Work centre</th>
                  <th className="py-2 pr-3">Window</th>
                  <th className="py-2 pr-3">Progress</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {openOrders.map((w: any) => (
                  <tr key={w.id} className="border-b border-gray-100">
                    <td className="py-2 pr-3 font-medium">{w.workOrderNumber}</td>
                    <td className="py-2 pr-3">{w.itemName}</td>
                    <td className="py-2 pr-3">{w.workCenterName ?? '—'}</td>
                    <td className="py-2 pr-3 text-xs">{fmtDate(w.plannedStartDate)} – {fmtDate(w.plannedEndDate)}</td>
                    <td className="py-2 pr-3">{fmtNum(w.producedQuantity)} / {fmtNum(w.plannedQuantity)}</td>
                    <td className="py-2 pr-3"><StatusBadge status={w.status} /></td>
                    <td className="py-2 text-right">
                      {['Submitted', 'Released', 'On Hold'].includes(w.status) && (
                        <button onClick={() => handleStartJob(w)} disabled={busy === w.id} className="inline-flex items-center gap-1 rounded bg-green-600 px-2 py-1 text-xs text-white disabled:opacity-50">
                          <Play className="h-3 w-3" /> {w.status === 'On Hold' ? 'Resume' : 'Start'}
                        </button>
                      )}
                      {w.status === 'In Progress' && (
                        <button onClick={() => handlePauseJob(w)} disabled={busy === w.id} className="inline-flex items-center gap-1 rounded bg-amber-500 px-2 py-1 text-xs text-white disabled:opacity-50">
                          <Pause className="h-3 w-3" /> Pause
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
