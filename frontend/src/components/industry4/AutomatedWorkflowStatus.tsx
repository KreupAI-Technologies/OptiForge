'use client';

import { percentOf } from '@/lib/date-text';
import React, { useState } from 'react';
import { CheckCircle2, Clock, Pause, Play, Power, Workflow, XCircle } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

/**
 * Production automation workflows from /production/automation-workflows:
 * status, trigger, steps, run counters and execution history as recorded.
 * Actions call the backend; a run is only recorded when the backend runs it.
 */

export interface AutomatedWorkflowStatusProps {
  /** Rows of /production/automation-workflows. */
  workflows: any[];
  loading?: boolean;
  /** Id of the workflow whose action is in flight. */
  busyId?: string | null;
  onStartWorkflow?: (workflowId: string) => void;
  onActivateWorkflow?: (workflowId: string) => void;
  onPauseWorkflow?: (workflowId: string) => void;
  onStopWorkflow?: (workflowId: string) => void;
}

const STATUS_STYLE: Record<string, string> = {
  active: 'bg-green-100 text-green-800',
  paused: 'bg-yellow-100 text-yellow-800',
  disabled: 'bg-gray-100 text-gray-700',
  draft: 'bg-blue-100 text-blue-800',
  error: 'bg-red-100 text-red-800',
};

const TRIGGER_LABEL: Record<string, string> = {
  schedule: 'Scheduled',
  event: 'On event',
  condition: 'On condition',
  manual: 'Manual',
  api: 'API call',
};

const when = (v: unknown) => {
  if (!v) return '—';
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString();
};

function triggerDetail(w: any): string {
  const c = w.triggerConfig ?? {};
  if (w.triggerType === 'schedule' && c.schedule) return c.schedule;
  if (w.triggerType === 'event' && c.eventType) return `${c.eventType}${c.eventSource ? ` from ${c.eventSource}` : ''}`;
  if (w.triggerType === 'condition' && Array.isArray(c.conditions) && (c.conditions ?? []).length)
    return (c.conditions ?? []).map((x: any) => `${x.field} ${x.operator} ${JSON.stringify(x.value)}`).join(' and ');
  return '';
}

export function AutomatedWorkflowStatus({
  workflows,
  loading = false,
  busyId = null,
  onStartWorkflow,
  onActivateWorkflow,
  onPauseWorkflow,
  onStopWorkflow,
}: AutomatedWorkflowStatusProps) {
  const [open, setOpen] = useState<string | null>(null);
  const runs = workflows.reduce((n, w) => n + Number(w.executionCount ?? 0), 0);
  const ok = workflows.reduce((n, w) => n + Number(w.successCount ?? 0), 0);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Workflow className="w-5 h-5 text-blue-600" />
          Automated Workflows
        </CardTitle>
        <p className="text-xs text-gray-500">
          {workflows.length} defined · {workflows.filter((w) => w.status === 'active').length} active · {runs} recorded run{runs === 1 ? '' : 's'}
          {runs > 0 ? ` (${percentOf(ok, runs)}% succeeded)` : ''}
        </p>
      </CardHeader>
      <CardContent className="space-y-2">
        {workflows.length === 0 && (
          <p className="text-sm text-gray-500">{loading ? 'Loading workflows…' : 'No automation workflows defined yet.'}</p>
        )}
        {workflows.map((w) => {
          const steps: any[] = Array.isArray(w.steps) ? [...w.steps].sort((a, b) => Number(a.stepNumber) - Number(b.stepNumber)) : [];
          const history: any[] = Array.isArray(w.executionHistory) ? w.executionHistory.slice(-5).reverse() : [];
          const busy = busyId === w.id;
          const detail = triggerDetail(w);
          return (
            <div key={w.id} className="rounded-lg border border-gray-200 dark:border-gray-700 p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <button type="button" className="text-left" onClick={() => setOpen(open === w.id ? null : w.id)}>
                  <p className="font-medium text-gray-900 dark:text-white">
                    {w.workflowName} <span className="text-xs text-gray-500">{w.workflowCode}</span>
                  </p>
                  <p className="text-xs text-gray-500">
                    {w.workflowType} · {TRIGGER_LABEL[w.triggerType] ?? w.triggerType}
                    {detail ? `: ${detail}` : ''} · {steps.length} step{steps.length === 1 ? '' : 's'}
                  </p>
                </button>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_STYLE[w.status] ?? STATUS_STYLE.draft}`}>{w.status}</span>
                  {w.status === 'active' ? (
                    <>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => onStartWorkflow?.(w.id)} aria-label={`Run ${w.workflowName}`}>
                        <Play className="w-3.5 h-3.5" />
                      </Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => onPauseWorkflow?.(w.id)} aria-label={`Pause ${w.workflowName}`}>
                        <Pause className="w-3.5 h-3.5" />
                      </Button>
                    </>
                  ) : (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => onActivateWorkflow?.(w.id)}>
                      Activate
                    </Button>
                  )}
                  {w.status !== 'disabled' && (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => onStopWorkflow?.(w.id)} aria-label={`Disable ${w.workflowName}`}>
                      <Power className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
              <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-2 text-xs text-gray-600 dark:text-gray-300">
                <span>Runs: {Number(w.executionCount ?? 0)}</span>
                <span>Failed: {Number(w.failureCount ?? 0)}</span>
                <span>Last run: {when(w.lastExecutionAt)}{w.lastExecutionStatus ? ` (${w.lastExecutionStatus})` : ''}</span>
                <span>Next run: {when(w.nextScheduledRun)}</span>
              </div>
              {open === w.id && (
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className="font-medium text-gray-700 dark:text-gray-200 mb-1">Steps</p>
                    {steps.length === 0 ? (
                      <p className="text-gray-500">No steps defined.</p>
                    ) : (
                      <ol className="space-y-1">
                        {steps.map((s) => (
                          <li key={s.stepNumber} className="flex gap-2">
                            <span className="text-gray-400">{s.stepNumber}.</span>
                            <span>
                              {s.stepName} <span className="text-gray-500">({s.stepType}: {s.action})</span>
                            </span>
                          </li>
                        ))}
                      </ol>
                    )}
                  </div>
                  <div>
                    <p className="font-medium text-gray-700 dark:text-gray-200 mb-1">Recent runs</p>
                    {history.length === 0 ? (
                      <p className="text-gray-500">No runs recorded.</p>
                    ) : (
                      <ul className="space-y-1">
                        {history.map((h) => (
                          <li key={h.executionId} className="flex items-center gap-2">
                            {h.status === 'success' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-green-600" />
                            ) : h.status === 'failed' ? (
                              <XCircle className="w-3.5 h-3.5 text-red-600" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 text-gray-400" />
                            )}
                            <span>{when(h.startTime)}</span>
                            <span className="text-gray-500">
                              {h.stepsCompleted} step{h.stepsCompleted === 1 ? '' : 's'}
                              {h.error ? ` · ${h.error}` : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

export default AutomatedWorkflowStatus;
