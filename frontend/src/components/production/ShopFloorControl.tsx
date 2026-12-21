'use client';

import React, { useMemo } from 'react';
import { Monitor, Download, RefreshCw, Play, Pause, CheckCircle } from 'lucide-react';
import { ProductionAdvancedService as api } from '@/services/production/production-advanced.service';
import { exportToCsv } from '@/lib/export';
import { LoadState, NoticeBar, StatCard, StatusBadge, fmtNum, useActionRunner, useApiList } from './advanced/shared';

/**
 * Shop-floor operations from /production/shop-floor-control: start, report
 * downtime (pause) and complete call the backend. GAP-23.
 */
export default function ShopFloorControl() {
  const entries = useApiList(() => api.getShopFloorEntries());
  const { notice, setNotice, busy, run } = useActionRunner(entries.reload);

  const live = useMemo(
    () => (entries.items as any[]).filter((e) => !['Completed', 'Cancelled'].includes(e.status)),
    [entries.items],
  );

  const handleRefresh = () => entries.reload();

  const handleExport = () =>
    exportToCsv('shop-floor-operations', entries.items, [
      { key: 'entryNumber', label: 'Entry' },
      { key: 'workOrderNumber', label: 'Work order' },
      { key: 'operationName', label: 'Operation' },
      { key: 'workCenterName', label: 'Work centre' },
      { key: 'operatorName', label: 'Operator' },
      { key: 'status', label: 'Status' },
      { key: 'targetQuantity', label: 'Target' },
      { key: 'completedQuantity', label: 'Completed' },
      { key: 'downtimeMinutes', label: 'Downtime (min)' },
    ]);

  const handleStart = (e: any) => run(e.id, () => api.startOperation(e.id), `${e.operationName ?? e.entryNumber} started.`);

  const handlePause = (e: any) => {
    const reason = window.prompt('Downtime reason?', '');
    if (!reason) return;
    const minutes = Number(window.prompt('Expected downtime in minutes?', '15') ?? 0);
    run(
      e.id,
      () => api.reportShopFloorDowntime(e.id, { category: 'Other', minutes: Number.isFinite(minutes) ? minutes : 0, reason }),
      `Downtime recorded on ${e.operationName ?? e.entryNumber}.`,
    );
  };

  const handleComplete = (e: any) => {
    const qty = window.prompt('Completed quantity?', String(e.targetQuantity ?? ''));
    if (qty === null) return;
    run(e.id, () => api.completeOperation(e.id, { completedQuantity: Number(qty) }), `${e.operationName ?? e.entryNumber} completed.`);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gradient-to-r from-teal-600 to-cyan-600 p-3 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <Monitor className="h-8 w-8" />
          <div>
            <h2 className="text-2xl font-bold">Shop Floor Control</h2>
            <p className="text-teal-100">Live operations by work centre</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={handleRefresh} className="flex items-center gap-1 rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button onClick={handleExport} className="flex items-center gap-1 rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30">
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>

      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Open operations" value={live.length} />
        <StatCard label="Running" value={live.filter((e) => e.status === 'In Progress').length} />
        <StatCard label="With downtime" value={live.filter((e) => e.hasDowntime).length} />
        <StatCard label="Completed qty" value={fmtNum((entries.items as any[]).reduce((s, e) => s + Number(e.completedQuantity ?? 0), 0))} />
      </div>

      <LoadState loading={entries.loading} error={entries.error} empty={!live.length} emptyText="No open shop-floor operations." />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {live.map((e: any) => {
          const target = Number(e.targetQuantity ?? 0);
          const done = Number(e.completedQuantity ?? 0);
          const progress = target > 0 ? Math.min(100, (done / target) * 100) : 0;
          return (
            <div key={e.id} className="rounded-lg border border-gray-200 bg-white p-3">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-semibold">{e.workCenterName ?? e.workCenterCode ?? 'Work centre'}</p>
                  <p className="text-xs text-gray-500">{e.workOrderNumber} · {e.operationName ?? e.activityType}</p>
                </div>
                <StatusBadge status={e.status} />
              </div>
              <p className="mt-2 text-xs text-gray-600">Operator: {e.operatorName ?? '—'} · Shift {e.shift ?? '—'}</p>
              <div className="mt-2 h-2 rounded-full bg-gray-200">
                <div className="h-2 rounded-full bg-teal-500" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-1 text-xs text-gray-500">{fmtNum(done)} / {fmtNum(target)} {e.uom ?? ''}</p>
              {e.hasDowntime && <p className="mt-1 text-xs text-red-600">Downtime: {e.downtimeReason} ({fmtNum(e.downtimeMinutes)} min)</p>}
              <div className="mt-3 flex gap-2">
                {e.status !== 'In Progress' && (
                  <button onClick={() => handleStart(e)} disabled={busy === e.id} className="flex flex-1 items-center justify-center gap-1 rounded bg-green-600 px-2 py-1 text-xs text-white disabled:opacity-50">
                    <Play className="h-3 w-3" /> Start
                  </button>
                )}
                {e.status === 'In Progress' && (
                  <>
                    <button onClick={() => handlePause(e)} disabled={busy === e.id} className="flex flex-1 items-center justify-center gap-1 rounded bg-amber-500 px-2 py-1 text-xs text-white disabled:opacity-50">
                      <Pause className="h-3 w-3" /> Downtime
                    </button>
                    <button onClick={() => handleComplete(e)} disabled={busy === e.id} className="flex flex-1 items-center justify-center gap-1 rounded bg-blue-600 px-2 py-1 text-xs text-white disabled:opacity-50">
                      <CheckCircle className="h-3 w-3" /> Complete
                    </button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
