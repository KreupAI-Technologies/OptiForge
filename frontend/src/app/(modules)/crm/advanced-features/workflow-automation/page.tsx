'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { WorkflowBuilder } from '@/components/crm';
import type { Workflow } from '@/components/crm/WorkflowBuilder';
import { Shell } from '@/components/sales/DialogShell';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { crmService, asArray } from '@/services/crm.service';

const LEAD_FIELDS = [
  { name: 'status', label: 'Lead Status', type: 'string' },
  { name: 'rating', label: 'Rating', type: 'string' },
  { name: 'leadScore', label: 'Lead Score', type: 'number' },
  { name: 'estimatedValue', label: 'Deal Value', type: 'number' },
  { name: 'leadSource', label: 'Lead Source', type: 'string' },
  { name: 'industry', label: 'Industry', type: 'string' },
  { name: 'country', label: 'Country', type: 'string' },
  { name: 'assignedTo', label: 'Owner', type: 'string' },
  { name: 'campaign', label: 'Campaign', type: 'string' },
  { name: 'teamAssignment', label: 'Team', type: 'string' },
  { name: 'probability', label: 'Probability', type: 'number' },
];

const SAMPLE_LEAD = {
  firstName: 'Asha',
  lastName: 'Menon',
  email: 'asha@example.com',
  company: 'Example Foods',
  status: 'new',
  rating: 'warm',
  leadScore: 55,
  estimatedValue: 250000,
  leadSource: 'Website',
  industry: 'Hospitality',
  country: 'India',
};

function toWorkflow(r: any): Workflow {
  return {
    id: String(r.id),
    name: r.name ?? 'Workflow',
    description: r.description ?? '',
    trigger: r.trigger ?? { type: 'record_created' },
    conditions: Array.isArray(r.conditions) ? r.conditions : [],
    actions: Array.isArray(r.actions) ? r.actions : [],
    status: r.status ?? 'draft',
    createdAt: r.createdAt ?? '',
    lastRun: r.lastRun ?? undefined,
    runCount: Number(r.runCount ?? 0),
  };
}

export default function WorkflowAutomationPage() {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-gray-500">Loading…</div>}>
      <WorkflowAutomation />
    </Suspense>
  );
}

function WorkflowAutomation() {
  const router = useRouter();
  const params = useSearchParams();
  const [rules, setRules] = useState<any[]>([]);
  const [selected, setSelected] = useState<Workflow | null>(null);
  const [users, setUsers] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [testing, setTesting] = useState<Workflow | null>(null);

  const load = useCallback(async (selectId?: string) => {
    setLoading(true);
    try {
      const rows = asArray<any>(await crmService.workflowRules.getAll());
      setRules(rows);
      const wanted = selectId ?? params.get('id');
      const pick = wanted ? rows.find((r) => String(r.id) === wanted) : undefined;
      if (params.get('new')) setSelected(null);
      else if (pick) setSelected(toWorkflow(pick));
      else setSelected((cur) => cur ?? (rows[0] ? toWorkflow(rows[0]) : null));
    } catch (e: any) {
      setError(e?.message ?? 'Failed to load workflows');
    } finally {
      setLoading(false);
    }
  }, [params]);

  useEffect(() => {
    load();
    // Owners to assign leads to: the company's sales team members.
    crmService.teamMembers
      .getAll()
      .then((rows) => setUsers(asArray<any>(rows).map((m) => ({ id: m.email || m.name, name: m.name }))))
      .catch(() => setUsers([]));
  }, [load]);

  const handleSaveWorkflow = async (workflow: Workflow) => {
    setError(null);
    setNotice(null);
    const payload = {
      name: workflow.name,
      description: workflow.description ?? null,
      trigger: workflow.trigger,
      conditions: workflow.conditions,
      actions: workflow.actions,
      status: workflow.status,
    };
    try {
      if (workflow.id) {
        await crmService.workflowRules.update(workflow.id, payload);
        await load(workflow.id);
      } else {
        const created = await crmService.workflowRules.create(payload);
        await load(String(created.id));
        setSelected(toWorkflow(created));
      }
      setNotice(`Saved "${workflow.name}".`);
    } catch (e: any) {
      setError(e?.message ?? 'Could not save the workflow');
    }
  };

  const handleTestWorkflow = (workflow: Workflow) => {
    if (!workflow.id) {
      setError('Save the workflow before testing it.');
      return;
    }
    setTesting(workflow);
  };

  const deleteRule = async (id: string, name: string) => {
    if (!window.confirm(`Delete workflow "${name}"?`)) return;
    try {
      await crmService.workflowRules.delete(id);
      setSelected(null);
      await load();
    } catch (e: any) {
      setError(e?.message ?? 'Delete failed');
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-gray-50">
      <div className="flex-1 px-3 py-2 overflow-auto">
        <button
          onClick={() => router.push('/crm/advanced-features')}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-3"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Advanced Features
        </button>

        {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {notice && <div className="mb-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>}

        <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-3">
          <div className="bg-white rounded-lg border border-gray-200 p-3 h-fit">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-gray-900">Lead workflows</h3>
              <button onClick={() => setSelected(null)} className="inline-flex items-center gap-1 text-sm text-blue-600">
                <Plus className="h-4 w-4" /> New
              </button>
            </div>
            {loading && <p className="text-sm text-gray-500">Loading…</p>}
            {!loading && rules.length === 0 && <p className="text-sm text-gray-500">No workflows yet.</p>}
            <ul className="space-y-1">
              {rules.map((r) => (
                <li key={r.id} className={`flex items-center justify-between rounded px-2 py-1.5 text-sm ${selected?.id === String(r.id) ? 'bg-blue-50' : 'hover:bg-gray-50'}`}>
                  <button onClick={() => setSelected(toWorkflow(r))} className="text-left flex-1">
                    <div className="font-medium text-gray-900">{r.name}</div>
                    <div className="text-xs text-gray-500">
                      {r.status} · ran {r.runCount ?? 0}×{r.failureCount ? ` · ${r.failureCount} with errors` : ''}
                    </div>
                    {r.lastError && <div className="text-xs text-red-600 truncate" title={r.lastError}>{r.lastError}</div>}
                  </button>
                  <button onClick={() => deleteRule(String(r.id), r.name)} aria-label={`Delete ${r.name}`} className="p-1 text-red-600">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-xl font-bold text-gray-900 mb-2">Workflow Automation Builder</h2>
            <p className="text-gray-600 mb-2">
              Active workflows run when a lead is created or updated: conditions are checked against the lead and the actions are carried out.
            </p>
            <WorkflowBuilder
              key={selected?.id ?? 'new'}
              workflow={selected ?? undefined}
              availableFields={LEAD_FIELDS}
              availableUsers={users}
              onSave={handleSaveWorkflow}
              onTest={handleTestWorkflow}
            />
          </div>
        </div>
      </div>

      {testing && <WorkflowTestDialog workflow={testing} onClose={() => setTesting(null)} />}
    </div>
  );
}

/** Dry-runs a saved workflow against a sample lead, or runs it for real against a lead id. */
function WorkflowTestDialog({ workflow, onClose }: { workflow: Workflow; onClose: () => void }) {
  const [record, setRecord] = useState(JSON.stringify(SAMPLE_LEAD, null, 2));
  const [leadId, setLeadId] = useState('');
  const [result, setResult] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dryRun = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult({ kind: 'test', ...(await crmService.workflowRules.test(workflow.id, JSON.parse(record))) });
    } catch (e: any) {
      setError(e instanceof SyntaxError ? 'The sample lead is not valid JSON' : e?.message ?? 'Test failed');
    } finally {
      setBusy(false);
    }
  };

  const runOnLead = async () => {
    if (!leadId.trim()) return setError('Enter a lead id');
    if (!window.confirm('Run this workflow for real on that lead? Its actions will be carried out.')) return;
    setBusy(true);
    setError(null);
    try {
      setResult({ kind: 'run', ...(await crmService.workflowRules.run(workflow.id, leadId.trim())) });
    } catch (e: any) {
      setError(e?.message ?? 'Run failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title={`Test "${workflow.name}"`} subtitle="A dry run changes nothing" onClose={onClose} onSubmit={dryRun} submitLabel="Dry run" busy={busy} error={error} wide>
      <label className="block text-sm">
        Sample lead (JSON)
        <textarea rows={8} className="w-full border border-gray-300 rounded-lg px-3 py-2 font-mono text-xs" value={record} onChange={(e) => setRecord(e.target.value)} />
      </label>
      <div className="flex gap-2 items-end">
        <label className="flex-1 text-sm">
          Or run on a real lead (id)
          <input className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" value={leadId} onChange={(e) => setLeadId(e.target.value)} />
        </label>
        <button type="button" onClick={runOnLead} disabled={busy} className="px-3 py-2 text-sm rounded-lg border border-orange-300 text-orange-700 disabled:opacity-50">
          Run now
        </button>
      </div>
      {result && (
        <div className="rounded-lg border border-gray-200 p-3 text-sm space-y-2">
          <p className={result.conditionsPassed ?? result.ran ? 'text-green-700 font-medium' : 'text-amber-700 font-medium'}>
            {result.kind === 'test'
              ? result.conditionsPassed ? 'Conditions hold — the actions would run.' : 'Conditions do not hold — nothing would run.'
              : result.ran ? 'Workflow ran.' : 'Conditions did not hold — nothing ran.'}
          </p>
          {(result.conditions ?? []).map((c: any, i: number) => (
            <div key={i} className={c.passed ? 'text-green-700' : 'text-red-700'}>
              {c.passed ? '✓' : '✗'} {c.field} {c.operator} {c.value ?? ''} (is {JSON.stringify(c.actual ?? null)})
            </div>
          ))}
          {(result.actions ?? []).map((a: any, i: number) => (
            <div key={i} className="text-gray-800">→ {a.wouldDo}</div>
          ))}
          {(result.outcomes ?? []).map((o: any, i: number) => (
            <div key={i} className={o.status === 'success' ? 'text-green-700' : 'text-red-700'}>
              {o.status === 'success' ? '✓' : '✗'} {o.message}
            </div>
          ))}
        </div>
      )}
    </Shell>
  );
}
