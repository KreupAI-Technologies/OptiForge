'use client';

import { Button } from '@/components/ui/button';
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
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg p-3 bg-white border border-gray-200 text-gray-900">
        <div className="flex items-center gap-3">
          <Cpu className="h-5 w-5" />
          <div>
            <h1 className="text-xl font-semibold text-gray-900">MES Integration</h1>
            <p className="text-gray-600">Connected shop-floor systems</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={integrations.reload}>
            <RefreshCw /> Refresh
          </Button>
          <Button variant="ghost" onClick={handleExportData}>
            <Download /> Export
          </Button>
        </div>
      </div>

      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatCard label="Integrations" value={items.length} />
        <StatCard label="Active" value={items.filter((i: any) => i.status === 'active').length} />
        <StatCard label="In error" value={items.filter((i: any) => i.status === 'error').length} />
        <StatCard label="Records synced" value={fmtNum(items.reduce((s: number, i: any) => s + Number(i.recordsSynced ?? 0), 0))} />
      </div>

      <LoadState loading={integrations.loading} error={integrations.error} empty={!items.length} emptyText="No MES integrations configured." />
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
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
              <Button variant="outline" size="sm" onClick={() => handleTestConnection(row)} disabled={busy === row.id}>
                <Plug /> Test connection
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => run(row.id, () => api.syncMesIntegration(row.id), `${row.integrationName} synced.`)}
                disabled={busy === row.id}
              >
                <PlugZap /> Sync now
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  run(
                    row.id,
                    () => (row.status === 'active' ? api.deactivateMesIntegration(row.id) : api.activateMesIntegration(row.id)),
                    `${row.integrationName} ${row.status === 'active' ? 'deactivated' : 'activated'}.`,
                  )
                }
                disabled={busy === row.id}
              >
                <Power /> {row.status === 'active' ? 'Deactivate' : 'Activate'}
              </Button>
              <Button variant="outline" size="sm" onClick={() => handleReportIssue(row)} disabled={busy === row.id} className="text-red-700">
                <AlertTriangle /> Report issue
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
