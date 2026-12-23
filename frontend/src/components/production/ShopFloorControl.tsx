'use client';

import { Button } from '@/components/ui/button';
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
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 bg-white border border-gray-200 text-gray-900">
        <div className="flex items-center gap-3">
          <Monitor className="h-5 w-5" />
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Shop Floor Control</h1>
            <p className="text-gray-600">Live operations by work centre</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={handleRefresh}>
            <RefreshCw /> Refresh
          </Button>
          <Button variant="ghost" onClick={handleExport}>
            <Download /> Export
          </Button>
        </div>
      </div>

      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatCard label="Open operations" value={live.length} />
        <StatCard label="Running" value={live.filter((e) => e.status === 'In Progress').length} />
        <StatCard label="With downtime" value={live.filter((e) => e.hasDowntime).length} />
        <StatCard label="Completed qty" value={fmtNum((entries.items as any[]).reduce((s, e) => s + Number(e.completedQuantity ?? 0), 0))} />
      </div>

      <LoadState loading={entries.loading} error={entries.error} empty={!live.length} emptyText="No open shop-floor operations." />
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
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
                  <Button size="sm" onClick={() => handleStart(e)} disabled={busy === e.id} className="flex-1">
                    <Play /> Start
                  </Button>
                )}
                {e.status === 'In Progress' && (
                  <>
                    <Button size="sm" onClick={() => handlePause(e)} disabled={busy === e.id} className="flex-1">
                      <Pause /> Downtime
                    </Button>
                    <Button size="sm" onClick={() => handleComplete(e)} disabled={busy === e.id} className="flex-1">
                      <CheckCircle /> Complete
                    </Button>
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
