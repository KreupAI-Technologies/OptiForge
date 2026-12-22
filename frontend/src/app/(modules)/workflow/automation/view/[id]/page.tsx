'use client';

import { dateTimeText } from '@/lib/date-text';
import { use, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, Bell, CheckCircle2, Circle, Edit, Mail, Play, XCircle } from 'lucide-react';
import {
  automationError,
  workflowAutomationService,
  type AutomationCatalogueDTO,
  type AutomationRuleDTO,
  type AutomationRunDTO,
} from '@/services/workflow-automation.service';

const RUN_STATE: Record<AutomationRunDTO['status'], { label: string; cls: string; Icon: typeof CheckCircle2 }> = {
  completed: { label: 'Sent', cls: 'bg-green-50 text-green-700 border-green-200', Icon: CheckCircle2 },
  no_recipients: { label: 'Nobody to send to', cls: 'bg-yellow-50 text-yellow-800 border-yellow-200', Icon: AlertTriangle },
  failed: { label: 'Failed', cls: 'bg-red-50 text-red-700 border-red-200', Icon: XCircle },
};

function RunBadge({ status }: { status: AutomationRunDTO['status'] }) {
  const s = RUN_STATE[status] ?? { label: status, cls: 'bg-gray-50 text-gray-600 border-gray-200', Icon: Circle };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-xs font-medium ${s.cls}`}>
      <s.Icon className="w-3.5 h-3.5" />
      {s.label}
    </span>
  );
}

const OPERATOR_WORDS: Record<string, string> = {
  equals: 'equals',
  not_equals: 'does not equal',
  greater_than: 'is more than',
  less_than: 'is less than',
  contains: 'contains',
};

export default function WorkflowAutomationViewPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const { id } = use(paramsPromise);
  const router = useRouter();
  const [rule, setRule] = useState<AutomationRuleDTO | null>(null);
  const [runs, setRuns] = useState<AutomationRunDTO[]>([]);
  const [catalogue, setCatalogue] = useState<AutomationCatalogueDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const load = useCallback(async () => {
    try {
      const [r, history] = await Promise.all([workflowAutomationService.findOne('', id), workflowAutomationService.runs(id)]);
      setRule(r);
      setRuns(history);
    } catch (e) {
      setError(automationError(e));
    }
  }, [id]);

  useEffect(() => {
    void load();
    workflowAutomationService.catalogue().then(setCatalogue).catch(() => setCatalogue(null));
  }, [load]);

  const runNow = async () => {
    setRunning(true);
    setError(null);
    setNotice(null);
    try {
      const { run } = await workflowAutomationService.run('', id);
      setNotice(`${RUN_STATE[run.status]?.label ?? run.status}${run.detail ? `: ${run.detail}` : ''}`);
      await load();
    } catch (e) {
      setError(automationError(e));
    } finally {
      setRunning(false);
    }
  };

  const eventLabel = (type?: string) => catalogue?.events.find((e) => e.type === type)?.label ?? type ?? '—';

  return (
    <div className="w-full px-3 py-2 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push('/workflow/automation')} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back">
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{rule?.name ?? 'Automation'}</h1>
            {rule?.description && <p className="text-sm text-gray-600">{rule.description}</p>}
          </div>
        </div>
        {rule && (
          <div className="flex gap-2">
            <button
              onClick={() => void runNow()}
              disabled={running}
              title="Send this rule's notifications now, without an event"
              className="inline-flex items-center gap-1 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
            >
              <Play className="w-4 h-4" /> Run now
            </button>
            <button
              onClick={() => router.push(`/workflow/automation/edit/${id}`)}
              className="inline-flex items-center gap-1 px-3 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              <Edit className="w-4 h-4" /> Edit
            </button>
          </div>
        )}
      </div>

      {error && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700">{error}</div>}
      {notice && <div className="p-3 rounded-lg border border-green-200 bg-green-50 text-sm text-green-700">{notice}</div>}
      {!rule && !error && <div className="text-sm text-gray-500">Loading…</div>}

      {rule && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-white border border-gray-200 rounded-lg p-3">
              <div className="text-xs text-gray-500">Status</div>
              <div className="text-lg font-semibold text-gray-900 capitalize">{rule.status}</div>
            </div>
            <div className="bg-white border border-gray-200 rounded-lg p-3">
              <div className="text-xs text-gray-500">Runs</div>
              <div className="text-lg font-semibold text-gray-900">{rule.executionCount ?? 0}</div>
            </div>
            <div className="bg-white border border-gray-200 rounded-lg p-3">
              <div className="text-xs text-gray-500">Sent successfully</div>
              <div className="text-lg font-semibold text-gray-900">{Number(rule.successRate ?? 0)}%</div>
            </div>
            <div className="bg-white border border-gray-200 rounded-lg p-3">
              <div className="text-xs text-gray-500">Last run</div>
              <div className="text-lg font-semibold text-gray-900">{rule.lastRun ? dateTimeText(rule.lastRun) : 'Never'}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-2">
              <h2 className="font-semibold text-gray-900">When</h2>
              <p className="text-sm text-gray-800">
                {rule.trigger === 'event' ? eventLabel(rule.triggerDetails) : 'Only when someone presses Run'}
              </p>
              {(rule.conditions ?? []).length > 0 && (
                <ul className="text-sm text-gray-700 list-disc ml-5">
                  {(rule.conditions ?? []).map((c, i) => (
                    <li key={i}>
                      {c.field} {OPERATOR_WORDS[c.operator] ?? c.operator} {c.value}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="bg-white border border-gray-200 rounded-lg p-4 space-y-2">
              <h2 className="font-semibold text-gray-900">Then</h2>
              {(rule.actions ?? []).length === 0 && <p className="text-sm text-gray-500">No actions: edit the rule to add one.</p>}
              {(rule.actions ?? []).map((a, i) => (
                <div key={i} className="text-sm text-gray-800 flex items-start gap-2">
                  {a.type === 'email' ? <Mail className="w-4 h-4 mt-0.5" /> : <Bell className="w-4 h-4 mt-0.5" />}
                  <div>
                    <div>
                      {a.type === 'email' ? 'Email' : 'Notify'} {(a.roles ?? []).join(', ') || 'chosen users'}: <strong>{a.title}</strong>
                    </div>
                    <div className="text-gray-600 whitespace-pre-line">{a.message}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg">
            <h2 className="font-semibold text-gray-900 p-4 border-b border-gray-200">Run history</h2>
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600">
                <tr>
                  <th className="text-left px-4 py-2 font-medium">When</th>
                  <th className="text-left px-4 py-2 font-medium">Started by</th>
                  <th className="text-left px-4 py-2 font-medium">Result</th>
                  <th className="text-left px-4 py-2 font-medium">Sent</th>
                  <th className="text-left px-4 py-2 font-medium">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2">{dateTimeText(r.createdAt)}</td>
                    <td className="px-4 py-2">{r.trigger === 'manual' ? 'Run now' : eventLabel(r.eventType ?? undefined)}</td>
                    <td className="px-4 py-2">
                      <RunBadge status={r.status} />
                    </td>
                    <td className="px-4 py-2">{r.delivered}</td>
                    <td className="px-4 py-2 text-gray-600">{r.detail ?? ''}</td>
                  </tr>
                ))}
                {runs.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                      Not run yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
