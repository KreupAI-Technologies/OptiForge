'use client';

/**
 * One CPQ integration screen (CRM, ERP, CAD, e-commerce): the connections of
 * that type stored in /cpq/settings/integrations, a server-side connection
 * test, and the sync log for the system. Secrets are write-only.
 */
import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, PlugZap, RefreshCw } from 'lucide-react';
import { PricingCrud, FieldDef, ColumnDef, PricingResource, opts } from './PricingCrud';
import { day } from './CpqUi';
import { exportToCsv } from '@/lib/export';
import { errorText } from '@/services/cpq/http';
import { cpqSettingsService, CPQIntegration } from '@/services/cpq/cpq-settings.service';
import { cpqIntegrationSyncLogService, CPQIntegrationSyncLog } from '@/services/cpq/cpq-orphans.service';

type IntegrationType = 'crm' | 'erp' | 'cad' | 'ecommerce';

type Row = {
  id: string;
  isActive: boolean;
  name: string;
  provider?: string;
  apiUrl?: string;
  webhookUrl?: string;
  clientId?: string;
  apiKey?: string;
  clientSecret?: string;
  fieldMappings?: CPQIntegration['fieldMappings'];
  secretsSet: string[];
  lastSyncAt?: string;
  lastSyncStatus?: string;
  createdBy?: string;
} & Record<string, any>;

export interface IntegrationConsoleProps {
  type: IntegrationType;
  title: string;
  subtitle: string;
  providers: Record<string, string>;
  /** Which records the connection is meant to exchange; stored as configuration.syncSettings. */
  syncOptions: { key: string; label: string }[];
  sourceLabel: string;
}

const toRow = (i: CPQIntegration, syncOptions: IntegrationConsoleProps['syncOptions']): Row => {
  const row: Row = {
    id: i.id,
    isActive: i.isActive,
    name: i.name,
    provider: i.provider,
    apiUrl: i.configuration?.apiUrl,
    webhookUrl: i.configuration?.webhookUrl,
    clientId: i.configuration?.clientId,
    apiKey: '',
    clientSecret: '',
    fieldMappings: i.fieldMappings ?? [],
    secretsSet: i.secretsSet ?? [],
    lastSyncAt: i.lastSyncAt,
    lastSyncStatus: i.lastSyncStatus,
    createdBy: i.createdBy,
  };
  syncOptions.forEach((o) => {
    row[`sync_${o.key}`] = !!i.configuration?.syncSettings?.[o.key];
  });
  return row;
};

function SyncLog({ system, refreshKey }: { system: string; refreshKey: number }) {
  const [rows, setRows] = useState<CPQIntegrationSyncLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await cpqIntegrationSyncLogService.findAll({ system }));
    } catch (err) {
      setError(errorText(err, 'Could not load the sync log'));
    } finally {
      setLoading(false);
    }
  }, [system]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  return (
    <div className="mx-3 mb-3 rounded-lg border border-gray-200 bg-white">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <h2 className="font-semibold text-gray-900">Sync log</h2>
        <div className="flex gap-2">
          <button type="button" onClick={load} className="flex items-center gap-1 rounded border px-2 py-1 text-sm text-gray-700 hover:bg-gray-50">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button
            type="button"
            onClick={() =>
              exportToCsv(
                `cpq-${system}-sync-log`,
                rows.map((r) => ({
                  When: r.createdAt,
                  Operation: r.operation ?? '',
                  Records: r.records,
                  Status: r.status,
                  Duration: r.duration ?? '',
                  Message: r.message ?? '',
                })),
              )
            }
            className="flex items-center gap-1 rounded border px-2 py-1 text-sm text-gray-700 hover:bg-gray-50"
          >
            <Download className="h-4 w-4" /> Export CSV
          </button>
        </div>
      </div>
      {error && <p className="px-3 py-2 text-sm text-red-700">{error}</p>}
      {loading ? (
        <p className="px-3 py-4 text-sm text-gray-500">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="px-3 py-4 text-sm text-gray-500">Nothing logged for this system yet. Connection tests are recorded here.</p>
      ) : (
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-600">
            <tr>
              <th className="px-3 py-2 font-medium">When</th>
              <th className="px-3 py-2 font-medium">Operation</th>
              <th className="px-3 py-2 font-medium">Records</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Duration</th>
              <th className="px-3 py-2 font-medium">Message</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t">
                <td className="px-3 py-2 whitespace-nowrap">{r.createdAt ? dateTimeText(r.createdAt) : ''}</td>
                <td className="px-3 py-2">{r.operation}</td>
                <td className="px-3 py-2">{r.records}</td>
                <td className="px-3 py-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                      r.status === 'success' ? 'bg-green-100 text-green-700' : r.status === 'warning' ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {r.status}
                  </span>
                </td>
                <td className="px-3 py-2">{r.duration}</td>
                <td className="px-3 py-2 text-gray-700">{r.message}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function IntegrationConsole({ type, title, subtitle, providers, syncOptions, sourceLabel }: IntegrationConsoleProps) {
  const [logKey, setLogKey] = useState(0);

  const resource: PricingResource<Row> = useMemo(
    () => ({
      list: async () => (await cpqSettingsService.findAllIntegrations({ integrationType: type })).map((i) => toRow(i, syncOptions)),
      create: async (data) => toRow(await cpqSettingsService.createIntegration(data as Partial<CPQIntegration>), syncOptions),
      update: async (id, data) => toRow(await cpqSettingsService.updateIntegration(id, data as Partial<CPQIntegration>), syncOptions),
      remove: (id) => cpqSettingsService.deleteIntegration(id),
    }),
    [type, syncOptions],
  );

  const fields: FieldDef[] = [
    { key: 'name', label: 'Connection name', type: 'text', required: true },
    { key: 'provider', label: 'System', type: 'select', options: opts(providers), required: true },
    { key: 'apiUrl', label: 'API URL', type: 'text', required: true, help: 'Called by "Test connection"' },
    { key: 'webhookUrl', label: 'Webhook URL', type: 'text' },
    { key: 'clientId', label: 'Client id', type: 'text' },
    { key: 'apiKey', label: 'API key', type: 'text', help: 'Write-only; leave blank to keep the stored key' },
    { key: 'clientSecret', label: 'Client secret', type: 'text', help: 'Write-only; leave blank to keep the stored secret' },
    ...syncOptions.map((o) => ({ key: `sync_${o.key}`, label: `Exchange ${o.label}`, type: 'checkbox' as const })),
    {
      key: 'fieldMappings',
      label: 'Field mappings',
      type: 'rows',
      columns: [
        { key: 'sourceField', label: `${sourceLabel} field` },
        { key: 'targetField', label: 'CPQ field' },
        { key: 'transformationType', label: 'Transformation' },
      ],
    },
    { key: 'isActive', label: 'Active', type: 'checkbox' },
  ];

  const columns: ColumnDef[] = [
    { label: 'Connection', render: (r) => r.name },
    { label: 'System', render: (r) => providers[r.provider ?? ''] ?? r.provider ?? '' },
    { label: 'API URL', render: (r) => r.apiUrl ?? '' },
    {
      label: 'Exchanges',
      render: (r) =>
        syncOptions
          .filter((o) => r[`sync_${o.key}`])
          .map((o) => o.label)
          .join(', ') || '—',
    },
    { label: 'Mappings', render: (r) => String(r.fieldMappings?.length ?? 0) },
    { label: 'Secrets stored', render: (r) => ((r.secretsSet ?? []).length ? (r.secretsSet ?? []).join(', ') : 'none') },
    { label: 'Added by', render: (r) => r.createdBy ?? '' },
  ];

  const beforeSave = (d: Record<string, any>) => {
    const syncSettings: Record<string, boolean> = {};
    syncOptions.forEach((o) => {
      syncSettings[o.key] = !!d[`sync_${o.key}`];
    });
    return {
      name: d.name,
      provider: d.provider,
      integrationType: type,
      isActive: !!d.isActive,
      fieldMappings: d.fieldMappings ?? [],
      configuration: {
        apiUrl: d.apiUrl ?? undefined,
        webhookUrl: d.webhookUrl ?? undefined,
        clientId: d.clientId ?? undefined,
        apiKey: d.apiKey || undefined,
        clientSecret: d.clientSecret || undefined,
        syncSettings,
      },
    };
  };

  return (
    <>
      <PricingCrud<Row>
        title={title}
        subtitle={subtitle}
        noun="Connection"
        resource={resource}
        fields={fields}
        columns={columns}
        defaults={{ isActive: false, fieldMappings: [] }}
        csvName={`cpq-${type}-integrations`}
        search={(r) => `${r.name} ${r.provider ?? ''} ${r.apiUrl ?? ''}`}
        rowLabel={(r) => r.name}
        tabs={[
          { label: 'All', filter: () => true },
          { label: 'Active', filter: (r) => r.isActive },
          { label: 'Inactive', filter: (r) => !r.isActive },
        ]}
        stats={[
          { label: 'Connections', value: (rows) => rows.length },
          { label: 'Active', value: (rows) => rows.filter((r) => r.isActive).length },
          { label: 'Last sync', value: (rows) => day(rows.map((r) => r.lastSyncAt).filter(Boolean).sort().pop()) || '—' },
        ]}
        beforeSave={beforeSave}
        rowActions={(r) => [
          {
            label: 'Test connection',
            icon: <PlugZap className="h-4 w-4" />,
            done: `${r.name}: endpoint reachable`,
            run: async () => {
              try {
                const result = await cpqSettingsService.testIntegration(r.id);
                if (!result.success) throw new Error(result.message);
              } finally {
                setLogKey((k) => k + 1);
              }
            },
          },
        ]}
      />
      <SyncLog system={type} refreshKey={logKey} />
    </>
  );
}
