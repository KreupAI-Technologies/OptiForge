'use client';

import React from 'react';
import { Activity, AlertTriangle, CheckCircle2, PlugZap, Server, WifiOff } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

/**
 * Health of the connected shop-floor systems, from the health metrics and
 * logs stored on each MES integration (/production/mes-integrations).
 * "Test connection" opens a real TCP handshake on the backend.
 */

export type HealthStatus = 'healthy' | 'degraded' | 'critical' | 'offline' | 'unknown';

export interface IntegrationHealthMonitorProps {
  /** Rows of /production/mes-integrations. */
  integrations: any[];
  loading?: boolean;
  busyId?: string | null;
  onTestConnection?: (integration: any) => void;
}

const num = (v: unknown): number | null => {
  if (v == null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** Health band of one integration from its status and recorded metrics. */
export function integrationHealth(row: any): HealthStatus {
  if (row.status === 'inactive') return 'offline';
  if (row.status === 'error') return 'critical';
  const m = row.healthMetrics;
  if (!m) return row.status === 'active' ? 'unknown' : 'offline';
  const errorRate = num(m.errorRate) ?? 0;
  const uptime = num(m.uptime);
  if (errorRate >= 10 || (uptime != null && uptime < 90)) return 'critical';
  if (errorRate >= 2 || (uptime != null && uptime < 99) || row.status === 'maintenance') return 'degraded';
  return 'healthy';
}

const STYLE: Record<HealthStatus, { label: string; cls: string; icon: React.ElementType }> = {
  healthy: { label: 'Healthy', cls: 'text-green-700 bg-green-50 border-green-200', icon: CheckCircle2 },
  degraded: { label: 'Degraded', cls: 'text-yellow-700 bg-yellow-50 border-yellow-200', icon: AlertTriangle },
  critical: { label: 'Critical', cls: 'text-red-700 bg-red-50 border-red-200', icon: AlertTriangle },
  offline: { label: 'Offline', cls: 'text-gray-600 bg-gray-50 border-gray-200', icon: WifiOff },
  unknown: { label: 'No health data', cls: 'text-gray-600 bg-gray-50 border-gray-200', icon: Activity },
};

const when = (v: unknown) => {
  if (!v) return '—';
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
};

export function IntegrationHealthMonitor({ integrations, loading = false, busyId = null, onTestConnection }: IntegrationHealthMonitorProps) {
  const bands = integrations.map(integrationHealth);
  const count = (b: HealthStatus) => bands.filter((x) => x === b).length;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Server className="w-5 h-5 text-emerald-600" />
          Integration Health
        </CardTitle>
        <p className="text-xs text-gray-500">
          {integrations.length} system{integrations.length === 1 ? '' : 's'} · {count('healthy')} healthy · {count('degraded')} degraded ·{' '}
          {count('critical')} critical · {count('offline')} offline
        </p>
      </CardHeader>
      <CardContent className="space-y-2">
        {integrations.length === 0 && (
          <p className="text-sm text-gray-500">{loading ? 'Loading integrations…' : 'No shop-floor systems connected yet.'}</p>
        )}
        {integrations.map((row, i) => {
          const band = bands[i];
          const style = STYLE[band];
          const Icon = style.icon;
          const m = row.healthMetrics ?? {};
          const problems: any[] = (Array.isArray(row.logs) ? row.logs : [])
            .filter((l: any) => ['error', 'warn', 'warning'].includes(String(l.level).toLowerCase()))
            .slice(-3)
            .reverse();
          return (
            <div key={row.id} className={`rounded-lg border p-3 ${style.cls}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium flex items-center gap-1.5">
                    <Icon className="w-4 h-4" /> {row.integrationName}
                  </p>
                  <p className="text-xs opacity-80">
                    {String(row.integrationType ?? '').toUpperCase()} · {row.systemName}
                    {row.systemVendor ? ` (${row.systemVendor})` : ''} · {row.protocol}
                    {row.connectionConfig?.host ? ` · ${row.connectionConfig.host}:${row.connectionConfig.port}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium">{style.label}</span>
                  <Button size="sm" variant="outline" disabled={busyId === row.id} onClick={() => onTestConnection?.(row)}>
                    <PlugZap className="w-3.5 h-3.5 mr-1" /> Test
                  </Button>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                <span>Uptime: {num(m.uptime) == null ? '—' : `${num(m.uptime)}%`}</span>
                <span>Latency: {num(m.averageLatency) == null ? '—' : `${num(m.averageLatency)} ms`}</span>
                <span>Error rate: {num(m.errorRate) == null ? '—' : `${num(m.errorRate)}%`}</span>
                <span>Health check: {when(m.lastHealthCheck)}</span>
                <span>Last sync: {when(row.lastSyncAt)}{row.lastSyncStatus ? ` (${row.lastSyncStatus})` : ''}</span>
                <span>Records synced: {Number(row.recordsSynced ?? 0).toLocaleString()}</span>
                <span>Sync errors: {Number(row.errorCount ?? 0)}</span>
              </div>
              {problems.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-xs">
                  {problems.map((l, j) => (
                    <li key={j}>
                      {when(l.timestamp)} · {l.level}: {l.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

export default IntegrationHealthMonitor;
