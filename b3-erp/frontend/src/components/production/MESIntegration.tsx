'use client';

import React from 'react';
import { Cpu, Download, RefreshCw, Plug, PlugZap, Power, AlertTriangle } from 'lucide-react';
import { ProductionAdvancedService as api } from '@/services/production/production-advanced.service';
import { exportToCsv } from '@/lib/export';
import { LoadState, NoticeBar, StatCard, StatusBadge, fmtDate, fmtNum, useActionRunner, useApiList } from './advanced/shared';

/**
 * MES / SCADA / PLC integrations from /production/mes-integrations. Test
 * connection opens a real TCP handshake on the backend; sync reports the
 * backend's answer (it refuses honestly when no connector is installed).
 * GAP-23.
 */
export default function MESIntegration() {
  const integrations = useApiList(() => api.getMesIntegrations());
  const { notice, setNotice, busy, run } = useActionRunner(integrations.reload);

  const handleExportData = () =>
    exportToCsv('mes-integrations', integrations.items, [
      { key: 'integrationCode', label: 'Code' },
      { key: 'integrationName', label: 'Name' },
      { key: 'integrationType', label: 'Type' },
      { key: 'protocol', label: 'Protocol' },
      { key: 'systemName', label: 'System' },
      { key: 'status', label: 'Status' },
      { key: 'lastSyncAt', label: 'Last sync' },
      { key: 'recordsSynced', label: 'Records synced' },
      { key: 'errorCount', label: 'Errors' },
    ]);

  const handleTestConnection = (row: any) =>
    run(
      row.id,
      async () => {
        const r = await api.testMesConnection(row.id);
        if (r?.connectionStatus !== 'reachable') throw new Error(`${row.integrationName}: unreachable (${r?.error ?? 'no answer'})`);
        setNotice({ kind: 'success', text: `${row.integrationName}: reachable in ${r.latencyMs} ms` });
      },
      `${row.integrationName}: reachable`,
    );

  const handleReportIssue = (row: any) => {
    const description = window.prompt(`Describe the issue with ${row.integrationName}`, '');
    if (!description) return;
    run(
      row.id,
      () =>
        api.createMaintenanceRequest({
          equipmentCode: row.integrationCode,
          equipmentName: row.integrationName,
          requestType: 'corrective',
          priority: 'high',
          status: 'pending',
          requestDate: new Date().toISOString().slice(0, 10),
          description,
        }),
      `Maintenance request raised for ${row.integrationName}.`,
    );
  };

  const items = integrations.items;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 p-3 text-white shadow-lg">
        <div className="flex items-center gap-3">
          <Cpu className="h-8 w-8" />
          <div>
            <h2 className="text-2xl font-bold">MES Integration</h2>
            <p className="text-cyan-100">Connected shop-floor systems</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={integrations.reload} className="flex items-center gap-1 rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button onClick={handleExportData} className="flex items-center gap-1 rounded-lg bg-white/20 px-3 py-2 text-sm hover:bg-white/30">
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>

      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Integrations" value={items.length} />
        <StatCard label="Active" value={items.filter((i: any) => i.status === 'active').length} />
        <StatCard label="In error" value={items.filter((i: any) => i.status === 'error').length} />
        <StatCard label="Records synced" value={fmtNum(items.reduce((s: number, i: any) => s + Number(i.recordsSynced ?? 0), 0))} />
      </div>

      <LoadState loading={integrations.loading} error={integrations.error} empty={!items.length} emptyText="No MES integrations configured." />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {items.map((row: any) => (
          <div key={row.id} className="rounded-lg border border-gray-200 bg-white p-3">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-semibold text-gray-900">{row.integrationName}</p>
                <p className="text-xs text-gray-500">
                  {row.integrationCode} · {String(row.integrationType ?? '').toUpperCase()} · {row.protocol} · {row.systemName}
                </p>
              </div>
              <StatusBadge status={row.status} />
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-gray-600">
              <span>Last sync: {fmtDate(row.lastSyncAt)}</span>
              <span>Synced: {fmtNum(row.recordsSynced)}</span>
              <span>Errors: {fmtNum(row.errorCount)}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => handleTestConnection(row)} disabled={busy === row.id} className="flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-gray-50 disabled:opacity-50">
                <Plug className="h-3 w-3" /> Test connection
              </button>
              <button
                onClick={() => run(row.id, () => api.syncMesIntegration(row.id), `${row.integrationName} synced.`)}
                disabled={busy === row.id}
                className="flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-gray-50 disabled:opacity-50"
              >
                <PlugZap className="h-3 w-3" /> Sync now
              </button>
              <button
                onClick={() =>
                  run(
                    row.id,
                    () => (row.status === 'active' ? api.deactivateMesIntegration(row.id) : api.activateMesIntegration(row.id)),
                    `${row.integrationName} ${row.status === 'active' ? 'deactivated' : 'activated'}.`,
                  )
                }
                disabled={busy === row.id}
                className="flex items-center gap-1 rounded border px-2 py-1 text-xs hover:bg-gray-50 disabled:opacity-50"
              >
                <Power className="h-3 w-3" /> {row.status === 'active' ? 'Deactivate' : 'Activate'}
              </button>
              <button onClick={() => handleReportIssue(row)} disabled={busy === row.id} className="flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-xs text-red-700 hover:bg-red-50 disabled:opacity-50">
                <AlertTriangle className="h-3 w-3" /> Report issue
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
