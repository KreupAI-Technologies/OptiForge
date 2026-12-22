'use client';

import { inventoryService, type CycleCountSummary } from '@/services/InventoryService';
import { LiveTabShell, StatCard, useLoader } from '@/components/ui/LiveTabShell';

/** Cycle counts with progress, variances and accuracy (inventory/cycle-counts). */
export default function CycleCountManagement() {
  const { data, loading, error, retry } = useLoader<CycleCountSummary[]>(() => inventoryService.getCycleCounts());
  const rows = data ?? [];
  const done = rows.filter((r) => r.status === 'completed' || r.status === 'reconciled');
  const accuracy = done.length ? Math.round(done.reduce((s, r) => s + (Number(r.accuracy) || 0), 0) / (done.length || 1)) : 0;
  return (
    <LiveTabShell
      title="Cycle Counts"
      description="Scheduled and finished counts, with variances found and count accuracy."
      href="/inventory/cycle-count"
      hrefLabel="Manage cycle counts"
      loading={loading}
      error={error}
      empty={rows.length === 0}
      emptyText="No cycle counts yet."
      onRetry={retry}
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Scheduled" value={rows.filter((r) => r.status === 'scheduled').length} />
        <StatCard label="In progress" value={rows.filter((r) => r.status === 'in-progress').length} tone="text-blue-600" />
        <StatCard label="Finished" value={done.length} tone="text-green-600" />
        <StatCard label="Average accuracy" value={done.length ? `${accuracy}%` : '—'} tone="text-purple-600" />
      </div>
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">Count</th>
              <th className="px-3 py-2">Warehouse</th>
              <th className="px-3 py-2">Type</th>
              <th className="px-3 py-2">Scheduled</th>
              <th className="px-3 py-2 text-right">Counted</th>
              <th className="px-3 py-2 text-right">Variances</th>
              <th className="px-3 py-2">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2 font-medium">{r.countNumber}</td>
                <td className="px-3 py-2">{r.warehouse}{r.zone ? ` · ${r.zone}` : ''}</td>
                <td className="px-3 py-2">{r.countType}</td>
                <td className="px-3 py-2">{r.scheduledDate?.slice(0, 10) || '—'}</td>
                <td className="px-3 py-2 text-right">{r.itemsCounted}/{r.itemsToCount}</td>
                <td className={`px-3 py-2 text-right ${r.variancesFound ? 'text-red-600' : ''}`}>{r.variancesFound}</td>
                <td className="px-3 py-2 capitalize">{(r.status ?? '').replace('-', ' ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </LiveTabShell>
  );
}
