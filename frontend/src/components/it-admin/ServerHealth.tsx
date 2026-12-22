'use client';

import { dateTimeText } from '@/lib/date-text';
import { AlertOctagon, AlertTriangle, CheckCircle2, HelpCircle } from 'lucide-react';
import type { HealthStatus, ServerInstanceDto } from '@/services/it-admin.service';

const STATUS: Record<HealthStatus, { label: string; cls: string; Icon: typeof CheckCircle2 }> = {
  healthy: { label: 'Healthy', cls: 'bg-green-50 text-green-700 border-green-200', Icon: CheckCircle2 },
  warning: { label: 'Warning', cls: 'bg-yellow-50 text-yellow-800 border-yellow-200', Icon: AlertTriangle },
  critical: { label: 'Critical', cls: 'bg-red-50 text-red-700 border-red-200', Icon: AlertOctagon },
  unknown: { label: 'Unknown', cls: 'bg-gray-50 text-gray-600 border-gray-200', Icon: HelpCircle },
};

/** Status always shows icon + word, never colour alone. */
export function StatusBadge({ status }: { status: HealthStatus }) {
  const s = STATUS[status] ?? STATUS.unknown;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-medium ${s.cls}`}>
      <s.Icon className="w-3.5 h-3.5" />
      {s.label}
    </span>
  );
}

function fmt(v: number | null | undefined, unit: string): string {
  return v == null ? '-' : `${v}${unit}`;
}

export function InstancesTable({ instances }: { instances: ServerInstanceDto[] }) {
  if (!instances.length) {
    return (
      <p className="text-sm text-gray-500 py-4">
        No backend instance has reported yet. Instances report about a minute after they start
        (SERVER_TELEMETRY_INTERVAL_MS).
      </p>
    );
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs text-gray-500 border-b border-gray-200">
            <th className="py-2 pr-3">Instance</th>
            <th className="py-2 pr-3">Status</th>
            <th className="py-2 pr-3">Uptime</th>
            <th className="py-2 pr-3 text-right">CPU</th>
            <th className="py-2 pr-3 text-right">Host memory</th>
            <th className="py-2 pr-3 text-right">Disk</th>
            <th className="py-2 pr-3 text-right">Heap</th>
            <th className="py-2 pr-3 text-right">Event loop p99</th>
            <th className="py-2 pr-3 text-right">DB round trip</th>
            <th className="py-2 pr-3">Last report</th>
          </tr>
        </thead>
        <tbody>
          {instances.map((i) => (
            <tr key={i.instanceId} className="border-b border-gray-100">
              <td className="py-2 pr-3">
                <div className="font-medium text-gray-900">
                  {i.hostname} <span className="text-gray-500 font-normal">pid {i.pid}</span>
                  {i.current && <span className="ml-1 text-xs text-blue-700">(answering you)</span>}
                </div>
                <div className="text-xs text-gray-500">
                  Node {i.nodeVersion}, {i.cpuCount} cores{i.appVersion ? `, v${i.appVersion}` : ''}
                </div>
              </td>
              <td className="py-2 pr-3">{i.online ? <StatusBadge status={i.status} /> : <span className="text-xs text-gray-500">Offline</span>}</td>
              <td className="py-2 pr-3">{i.uptime}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{fmt(i.latest?.cpuPct, '%')}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{fmt(i.latest?.memPct, '%')}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{fmt(i.latest?.diskPct, '%')}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{fmt(i.latest?.heapUsedMb, ' MB')}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{fmt(i.latest?.eventLoopLagMs, ' ms')}</td>
              <td className="py-2 pr-3 text-right tabular-nums">{fmt(i.latest?.dbLatencyMs, ' ms')}</td>
              <td className="py-2 pr-3 text-xs text-gray-600">{dateTimeText(i.lastSeenAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
