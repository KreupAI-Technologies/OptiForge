'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Wrench, Download, RefreshCw, Plus, Play, CheckSquare } from 'lucide-react';
import { ProductionAdvancedService as api } from '@/services/production/production-advanced.service';
import { exportToCsv } from '@/lib/export';
import { LoadState, NoticeBar, StatCard, StatusBadge, fmtDate, useActionRunner, useApiList } from './advanced/shared';

/** Statuses are written both as in_progress and in-progress; compare one spelling. */
const normStatus = (s: unknown) => String(s ?? '').replace(/_/g, '-');

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Maintenance coordination from /production/maintenance-requests and
 * /production/preventive-maintenance. Start / complete update the records.
 * GAP-23.
 */
export default function MaintenanceCoordination() {
  const router = useRouter();
  const requests = useApiList(() => api.getMaintenanceRequests());
  const preventive = useApiList(() => api.getPreventiveMaintenance());
  const { notice, setNotice, busy, run } = useActionRunner(async () => {
    await Promise.all([requests.reload(), preventive.reload()]);
  });

  const openRequests = useMemo(
    () =>
      (requests.items as any[])
        .map((r) => ({ ...r, status: normStatus(r.status) }))
        .filter((r) => !['completed', 'rejected'].includes(r.status)),
    [requests.items],
  );
  const overduePm = useMemo(
    () => (preventive.items as any[]).filter((p) => p.nextDue && p.nextDue < today() && normStatus(p.status) !== 'completed'),
    [preventive.items],
  );

  const handleRefresh = () => {
    requests.reload();
    preventive.reload();
  };

  const handleExport = () =>
    exportToCsv('maintenance', [
      ...(requests.items as any[]).map((r) => ({ kind: 'Request', ref: r.requestNumber, equipment: r.equipmentName, type: r.requestType, priority: r.priority, status: r.status, date: r.requestDate, assignedTo: r.assignedTo })),
      ...(preventive.items as any[]).map((p) => ({ kind: 'Preventive', ref: p.taskType, equipment: p.equipmentName, type: p.frequency, priority: p.priority, status: p.status, date: p.nextDue, assignedTo: p.assignedTo })),
    ]);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 bg-white border border-gray-200 text-gray-900">
        <div className="flex items-center gap-3">
          <Wrench className="h-5 w-5" />
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Maintenance Coordination</h1>
            <p className="text-gray-600">Requests and preventive schedule</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => router.push('/production/maintenance/requests')}>
            <Plus /> New request
          </Button>
          <Button variant="ghost" onClick={handleRefresh} aria-label="Refresh">
            <RefreshCw />
          </Button>
          <Button variant="ghost" onClick={handleExport}>
            <Download /> Export
          </Button>
        </div>
      </div>

      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatCard label="Open requests" value={openRequests.length} />
        <StatCard label="In progress" value={openRequests.filter((r) => r.status === 'in-progress').length} />
        <StatCard label="Preventive tasks" value={(preventive.items ?? []).length} />
        <StatCard label="Preventive overdue" value={overduePm.length} />
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-3">
        <h3 className="mb-2 font-semibold">Maintenance requests</h3>
        <LoadState loading={requests.loading} error={requests.error} empty={!openRequests.length} emptyText="No open maintenance requests." />
        {openRequests.length > 0 && (
          <DataGrid emptyText={null}>
            <thead>
              <tr className="text-gray-500">
                <th className="pr-2">Request</th>
                <th className="pr-2">Equipment</th>
                <th className="pr-2">Type</th>
                <th className="pr-2">Priority</th>
                <th className="pr-2">Requested</th>
                <th className="pr-2">Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {openRequests.map((r: any) => (
                <tr key={r.id}>
                  <td className="pr-2 font-medium">{r.requestNumber ?? '—'}</td>
                  <td className="pr-2">{r.equipmentName ?? r.equipmentCode}</td>
                  <td className="pr-2">{r.requestType}</td>
                  <td className="pr-2"><StatusBadge status={r.priority} /></td>
                  <td className="pr-2">{fmtDate(r.requestDate)}</td>
                  <td className="pr-2"><StatusBadge status={r.status} /></td>
                  <td className="text-right">
                    {r.status !== 'in-progress' ? (
                      <Button size="sm" onClick={() => run(r.id, () => api.updateMaintenanceRequest(r.id, { status: 'in-progress' }), 'Maintenance started.')} disabled={busy === r.id}>
                        <Play /> Start
                      </Button>
                    ) : (
                      <Button size="sm" onClick={() => run(r.id, () => api.updateMaintenanceRequest(r.id, { status: 'completed', completionDate: today() }), 'Maintenance completed.')} disabled={busy === r.id}>
                        <CheckSquare /> Complete
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        )}
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-3">
        <h3 className="mb-2 font-semibold">Preventive schedule</h3>
        <LoadState loading={preventive.loading} error={preventive.error} empty={!preventive.items.length} emptyText="No preventive maintenance plans." />
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {(preventive.items as any[]).map((p) => (
            <div key={p.id} className={`rounded border p-2 text-sm ${overduePm.includes(p) ? 'border-red-300 bg-red-50' : 'border-gray-200'}`}>
              <div className="flex items-center justify-between">
                <span className="font-medium">{p.equipmentName ?? p.equipmentCode} · {p.taskType}</span>
                <StatusBadge status={overduePm.includes(p) ? 'overdue' : normStatus(p.status)} />
              </div>
              <p className="text-xs text-gray-500">Every {p.frequency} · next due {fmtDate(p.nextDue)} · last done {fmtDate(p.lastCompleted)}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => run(p.id, () => api.updatePreventiveMaintenance(p.id, { lastCompleted: today(), completedItems: p.checklistItems ?? 0 }), 'Preventive task marked done today.')}
                disabled={busy === p.id}
                className="mt-1"
              >
                Mark done today
              </Button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
