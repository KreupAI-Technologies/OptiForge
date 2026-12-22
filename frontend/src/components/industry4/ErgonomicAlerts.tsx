'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, HeartPulse, ShieldCheck } from 'lucide-react';

/**
 * Ergonomic alerts recorded for the shop floor (/production/ergonomic-alerts):
 * what triggered each one, the risk factors, the recommended actions and the
 * operator's workload at the time. Acknowledge, resolve and follow-up are
 * stored on the alert; who did it comes from the session.
 */

export type AlertSeverity = 'critical' | 'high' | 'medium' | 'low' | 'info';

export interface ErgonomicAlertsProps {
  /** Rows of /production/ergonomic-alerts. */
  alerts: any[];
  loading?: boolean;
  busyId?: string | null;
  onAcknowledge?: (alert: any) => void;
  onResolve?: (alert: any, resolutionAction: string) => void;
  onScheduleFollowUp?: (alert: any, date: string) => void;
  className?: string;
}

const SEVERITY_RANK: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
const SEVERITY_STYLE: Record<string, string> = {
  critical: 'border-red-300 bg-red-50 dark:bg-red-900/20',
  high: 'border-orange-300 bg-orange-50 dark:bg-orange-900/20',
  medium: 'border-yellow-300 bg-yellow-50 dark:bg-yellow-900/20',
  low: 'border-blue-200 bg-blue-50 dark:bg-blue-900/20',
  info: 'border-gray-200 bg-gray-50 dark:bg-gray-800',
};
const OPEN = new Set(['active', 'acknowledged']);

const when = (v: unknown) => {
  if (!v) return '—';
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
};

/** Open alerts first by severity then newest; counts by category and severity. */
export function ergonomicSummary(alerts: any[]) {
  const open = alerts
    .filter((a) => OPEN.has(a.status))
    .sort(
      (a, b) =>
        (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9) ||
        new Date(b.triggeredAt).getTime() - new Date(a.triggeredAt).getTime(),
    );
  const byCategory = new Map<string, number>();
  for (const a of open) byCategory.set(a.category, (byCategory.get(a.category) ?? 0) + 1);
  const today = new Date().toISOString().slice(0, 10);
  return {
    open,
    critical: open.filter((a) => a.severity === 'critical' || a.severity === 'high').length,
    unacknowledged: open.filter((a) => a.status === 'active').length,
    followUpsDue: alerts.filter((a) => a.followUpRequired && a.followUpDate && String(a.followUpDate).slice(0, 10) <= today && a.status !== 'resolved').length,
    resolved: alerts.filter((a) => a.status === 'resolved').length,
    byCategory: Array.from(byCategory.entries()).map(([category, count]) => ({ category, count })),
  };
}

export function ErgonomicAlerts({
  alerts,
  loading = false,
  busyId = null,
  onAcknowledge,
  onResolve,
  onScheduleFollowUp,
  className = '',
}: ErgonomicAlertsProps) {
  const summary = useMemo(() => ergonomicSummary(alerts), [alerts]);
  const [resolving, setResolving] = useState<{ id: string; text: string } | null>(null);
  const [followUp, setFollowUp] = useState<{ id: string; date: string } | null>(null);

  return (
    <div className={`space-y-3 ${className}`}>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {[
          { label: 'Open alerts', value: (summary.open ?? []).length, icon: AlertTriangle },
          { label: 'High or critical', value: summary.critical, icon: HeartPulse },
          { label: 'Follow-ups due', value: summary.followUpsDue, icon: CalendarClock },
          { label: 'Resolved', value: summary.resolved, icon: ShieldCheck },
        ].map((t) => (
          <div key={t.label} className="rounded-lg border border-gray-200 dark:border-gray-700 p-3 bg-white dark:bg-gray-800">
            <t.icon className="w-4 h-4 text-gray-500" />
            <p className="text-2xl font-bold text-gray-900 dark:text-white">{t.value}</p>
            <p className="text-xs text-gray-500">{t.label}</p>
          </div>
        ))}
      </div>

      {(summary.byCategory ?? []).length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {(summary.byCategory ?? []).map((c) => (
            <span key={c.category} className="px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-xs capitalize">
              {c.category}: {c.count}
            </span>
          ))}
        </div>
      )}

      {(summary.open ?? []).length === 0 && (
        <p className="text-sm text-gray-500 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-green-600" />
          {loading ? 'Loading ergonomic alerts…' : 'No open ergonomic alerts.'}
        </p>
      )}

      {(summary.open ?? []).map((a) => {
        const busy = busyId === a.id;
        const tc = a.triggerConditions;
        const wc = a.workloadContext;
        const risks: any[] = Array.isArray(a.riskFactors) ? a.riskFactors : [];
        const actions: any[] = Array.isArray(a.recommendedActions) ? [...a.recommendedActions].sort((x, y) => x.priority - y.priority) : [];
        return (
          <div key={a.id} className={`rounded-lg border p-3 ${SEVERITY_STYLE[a.severity] ?? SEVERITY_STYLE.info}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium text-gray-900 dark:text-white">
                  {a.title} <span className="text-xs text-gray-500">{a.alertNumber}</span>
                </p>
                <p className="text-xs text-gray-600 dark:text-gray-300">
                  <span className="capitalize">{a.severity}</span> · <span className="capitalize">{a.category}</span> ·{' '}
                  {a.employeeName ?? 'No employee'}
                  {a.workstationName ? ` at ${a.workstationName}` : ''} · {when(a.triggeredAt)} · {a.status}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {a.status === 'active' && (
                  <button type="button" disabled={busy} onClick={() => onAcknowledge?.(a)} className="px-2 py-1 text-xs rounded border bg-white dark:bg-gray-800 disabled:opacity-50">
                    Acknowledge
                  </button>
                )}
                <button type="button" disabled={busy} onClick={() => setFollowUp({ id: a.id, date: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10) })} className="px-2 py-1 text-xs rounded border bg-white dark:bg-gray-800 disabled:opacity-50">
                  Follow-up
                </button>
                <button type="button" disabled={busy} onClick={() => setResolving({ id: a.id, text: actions[0]?.action ?? '' })} className="px-2 py-1 text-xs rounded border bg-white dark:bg-gray-800 disabled:opacity-50">
                  Resolve
                </button>
              </div>
            </div>
            {a.description && <p className="mt-1 text-sm text-gray-700 dark:text-gray-200">{a.description}</p>}
            <div className="mt-2 grid grid-cols-1 md:grid-cols-3 gap-2 text-xs text-gray-700 dark:text-gray-300">
              {tc && (
                <div>
                  <p className="font-medium">Trigger</p>
                  <p>
                    {tc.metric}: {tc.actualValue} (threshold {tc.threshold}
                    {tc.duration ? `, ${tc.duration} min` : ''})
                  </p>
                </div>
              )}
              {wc && (
                <div>
                  <p className="font-medium">Workload at the time</p>
                  <p>
                    {wc.hoursWorked} h worked, {wc.breaksTaken} breaks, {wc.repetitiveMotions} repetitive motions, {wc.heavyLifts} heavy lifts
                  </p>
                </div>
              )}
              {risks.length > 0 && (
                <div>
                  <p className="font-medium">Risk factors</p>
                  <p>{risks.map((r) => `${r.factor} (${r.level})`).join(', ')}</p>
                </div>
              )}
            </div>
            {actions.length > 0 && (
              <ul className="mt-2 text-xs list-disc pl-4 text-gray-700 dark:text-gray-300">
                {actions.slice(0, 3).map((x, i) => (
                  <li key={i}>
                    {x.action}
                    {x.timeframe ? ` (${x.timeframe})` : ''}
                  </li>
                ))}
              </ul>
            )}
            {a.followUpRequired && a.followUpDate && <p className="mt-1 text-xs text-gray-600">Follow-up on {String(a.followUpDate).slice(0, 10)}</p>}

            {followUp?.id === a.id && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <input type="date" value={(followUp?.date ?? '')} onChange={(e) => setFollowUp({ id: a.id, date: e.target.value })} className="border rounded px-2 py-1" />
                <button
                  type="button"
                  disabled={!(followUp?.date ?? '') || busy}
                  onClick={() => {
                    onScheduleFollowUp?.(a, (followUp?.date ?? ''));
                    setFollowUp(null);
                  }}
                  className="px-2 py-1 rounded bg-blue-600 text-white disabled:opacity-50"
                >
                  Save follow-up
                </button>
                <button type="button" onClick={() => setFollowUp(null)} className="px-2 py-1 rounded border">
                  Cancel
                </button>
              </div>
            )}
            {resolving?.id === a.id && (
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <input
                  value={(resolving?.text ?? '')}
                  onChange={(e) => setResolving({ id: a.id, text: e.target.value })}
                  placeholder="What was done"
                  className="border rounded px-2 py-1 flex-1 min-w-[200px]"
                />
                <button
                  type="button"
                  disabled={!(resolving?.text ?? '').trim() || busy}
                  onClick={() => {
                    onResolve?.(a, (resolving?.text ?? '').trim());
                    setResolving(null);
                  }}
                  className="px-2 py-1 rounded bg-green-600 text-white disabled:opacity-50"
                >
                  Resolve
                </button>
                <button type="button" onClick={() => setResolving(null)} className="px-2 py-1 rounded border">
                  Cancel
                </button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export default ErgonomicAlerts;
