'use client';

import { DataGrid } from '@/components/data-grid';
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
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatCard label="Scheduled" value={rows.filter((r) => r.status === 'scheduled').length} />
        <StatCard label="In progress" value={rows.filter((r) => r.status === 'in-progress').length} tone="text-blue-600" />
        <StatCard label="Finished" value={done.length} tone="text-green-600" />
        <StatCard label="Average accuracy" value={done.length ? `${accuracy}%` : '—'} tone="text-purple-600" />
      </div>
      <div className="overflow-x-auto rounded-lg bg-white">
        <DataGrid>
          <thead className="text-gray-500">
            <tr>
              <th>Count</th>
              <th>Warehouse</th>
              <th>Type</th>
              <th>Scheduled</th>
              <th className="text-right">Counted</th>
              <th className="text-right">Variances</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="font-medium">{r.countNumber}</td>
                <td>{r.warehouse}{r.zone ? ` · ${r.zone}` : ''}</td>
                <td>{r.countType}</td>
                <td>{r.scheduledDate?.slice(0, 10) || '—'}</td>
                <td className="text-right">{r.itemsCounted}/{r.itemsToCount}</td>
                <td className={`px-3 py-2 text-right ${r.variancesFound ? 'text-red-600' : ''}`}>{r.variancesFound}</td>
                <td className="capitalize">{(r.status ?? '').replace('-', ' ')}</td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      </div>
    </LiveTabShell>
  );
}
