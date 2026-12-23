'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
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
    <div className="space-y-2">
      <div className="rounded-lg p-3 bg-white border border-gray-200 text-gray-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Calendar className="h-5 w-5" />
            <div>
              <h2 className="text-base font-semibold">Finite Capacity Scheduling</h2>
              <p className="text-gray-600">Work orders against work-centre capacity</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={handleReoptimize} disabled={busy === 'optimize'}>
              <Zap /> Re-optimise
            </Button>
            <Button variant="ghost" onClick={() => router.push('/production/scheduling/gantt')}>
              <BarChart3 /> Gantt
            </Button>
            <Button variant="ghost" onClick={handleExportSchedule}>
              <Download /> Export
            </Button>
            <Button variant="ghost" onClick={() => router.push('/production/settings/work-centers')} aria-label="Work centre settings">
              <Settings />
            </Button>
            <Button variant="ghost" onClick={() => { orders.reload(); centers.reload(); }} aria-label="Refresh">
              <RefreshCw />
            </Button>
          </div>
        </div>
      </div>

      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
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
                  <Button size="sm" onClick={() => handleStartJob(w)} disabled={busy === w.id}>
                    Resume
                  </Button>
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
            <DataGrid emptyText={null}>
              <thead>
                <tr className="text-gray-500">
                  <th className="pr-3">Work order</th>
                  <th className="pr-3">Product</th>
                  <th className="pr-3">Work centre</th>
                  <th className="pr-3">Window</th>
                  <th className="pr-3">Progress</th>
                  <th className="pr-3">Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {openOrders.map((w: any) => (
                  <tr key={w.id}>
                    <td className="pr-3 font-medium">{w.workOrderNumber}</td>
                    <td className="pr-3">{w.itemName}</td>
                    <td className="pr-3">{w.workCenterName ?? '—'}</td>
                    <td className="pr-3">{fmtDate(w.plannedStartDate)} – {fmtDate(w.plannedEndDate)}</td>
                    <td className="pr-3">{fmtNum(w.producedQuantity)} / {fmtNum(w.plannedQuantity)}</td>
                    <td className="pr-3"><StatusBadge status={w.status} /></td>
                    <td className="text-right">
                      {['Submitted', 'Released', 'On Hold'].includes(w.status) && (
                        <Button size="sm" onClick={() => handleStartJob(w)} disabled={busy === w.id}>
                          <Play /> {w.status === 'On Hold' ? 'Resume' : 'Start'}
                        </Button>
                      )}
                      {w.status === 'In Progress' && (
                        <Button size="sm" onClick={() => handlePauseJob(w)} disabled={busy === w.id}>
                          <Pause /> Pause
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        )}
      </div>
    </div>
  );
}
