'use client';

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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gradient-to-r from-orange-600 to-red-600 p-3 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <Wrench className="h-8 w-8" />
          <div>
            <h2 className="text-2xl font-bold">Maintenance Coordination</h2>
            <p className="text-orange-100">Requests and preventive schedule</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => router.push('/production/maintenance/requests')} className="flex items-center gap-1 rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30">
            <Plus className="h-4 w-4" /> New request
          </button>
          <button onClick={handleRefresh} className="rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30" aria-label="Refresh">
            <RefreshCw className="h-4 w-4" />
          </button>
          <button onClick={handleExport} className="flex items-center gap-1 rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30">
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>

      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Open requests" value={openRequests.length} />
        <StatCard label="In progress" value={openRequests.filter((r) => r.status === 'in-progress').length} />
        <StatCard label="Preventive tasks" value={(preventive.items ?? []).length} />
        <StatCard label="Preventive overdue" value={overduePm.length} />
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-3">
        <h3 className="mb-2 font-semibold">Maintenance requests</h3>
        <LoadState loading={requests.loading} error={requests.error} empty={!openRequests.length} emptyText="No open maintenance requests." />
        {openRequests.length > 0 && (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-left text-xs uppercase text-gray-500">
                <th className="py-2 pr-2">Request</th>
                <th className="py-2 pr-2">Equipment</th>
                <th className="py-2 pr-2">Type</th>
                <th className="py-2 pr-2">Priority</th>
                <th className="py-2 pr-2">Requested</th>
                <th className="py-2 pr-2">Status</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {openRequests.map((r: any) => (
                <tr key={r.id} className="border-b border-gray-100">
                  <td className="py-2 pr-2 font-medium">{r.requestNumber ?? '—'}</td>
                  <td className="py-2 pr-2">{r.equipmentName ?? r.equipmentCode}</td>
                  <td className="py-2 pr-2">{r.requestType}</td>
                  <td className="py-2 pr-2"><StatusBadge status={r.priority} /></td>
                  <td className="py-2 pr-2">{fmtDate(r.requestDate)}</td>
                  <td className="py-2 pr-2"><StatusBadge status={r.status} /></td>
                  <td className="py-2 text-right">
                    {r.status !== 'in-progress' ? (
                      <button onClick={() => run(r.id, () => api.updateMaintenanceRequest(r.id, { status: 'in-progress' }), 'Maintenance started.')} disabled={busy === r.id} className="inline-flex items-center gap-1 rounded bg-blue-600 px-2 py-1 text-xs text-white disabled:opacity-50">
                        <Play className="h-3 w-3" /> Start
                      </button>
                    ) : (
                      <button onClick={() => run(r.id, () => api.updateMaintenanceRequest(r.id, { status: 'completed', completionDate: today() }), 'Maintenance completed.')} disabled={busy === r.id} className="inline-flex items-center gap-1 rounded bg-green-600 px-2 py-1 text-xs text-white disabled:opacity-50">
                        <CheckSquare className="h-3 w-3" /> Complete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
              <button
                onClick={() => run(p.id, () => api.updatePreventiveMaintenance(p.id, { lastCompleted: today(), completedItems: p.checklistItems ?? 0 }), 'Preventive task marked done today.')}
                disabled={busy === p.id}
                className="mt-1 rounded border px-2 py-0.5 text-xs hover:bg-gray-50 disabled:opacity-50"
              >
                Mark done today
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
