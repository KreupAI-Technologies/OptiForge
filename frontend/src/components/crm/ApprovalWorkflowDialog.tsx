'use client';

import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';

export interface WorkflowStageInput {
  id: string;
  name: string;
  order: number;
  approvers: Array<{ id: string; name: string; email: string; role: string }>;
  approvalType: 'any' | 'all' | 'majority';
  escalationHours?: number;
  escalateTo?: string;
}

export interface WorkflowConditionInput {
  field: string;
  operator: string;
  value: string | number;
}

export interface ApprovalWorkflowInput {
  name: string;
  description: string;
  type: 'discount' | 'deal' | 'contract' | 'custom';
  active: boolean;
  stages: WorkflowStageInput[];
  conditions: WorkflowConditionInput[];
}

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';
const OPERATORS = ['>', '>=', '<', '<=', '=', '!='];
let seq = 0;
const newId = () => `stage-${Date.now().toString(36)}-${(seq++).toString(36)}`;

/** Approver entries are typed as "Name <email>" or just an email/name, one per comma. */
function parseApprovers(text: string): WorkflowStageInput['approvers'] {
  return text
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t, i) => {
      const m = t.match(/^(.*)<([^>]+)>$/);
      const name = (m ? m[1] : t).trim();
      const email = (m ? m[2] : t.includes('@') ? t : '').trim();
      return { id: email || `${name}-${i}`, name: name || email, email, role: '' };
    });
}

function formatApprovers(approvers: WorkflowStageInput['approvers']): string {
  return approvers.map((a) => (a.email && a.email !== a.name ? `${a.name} <${a.email}>` : a.name || a.email)).join(', ');
}

/** Create or edit a CRM approval workflow: its stages, approvers and trigger conditions. */
export function ApprovalWorkflowDialog({
  initial,
  onClose,
  onSave,
}: {
  initial?: Partial<ApprovalWorkflowInput>;
  onClose: () => void;
  onSave: (data: ApprovalWorkflowInput) => Promise<unknown>;
}) {
  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [type, setType] = useState<ApprovalWorkflowInput['type']>(initial?.type ?? 'discount');
  const [active, setActive] = useState(initial?.active ?? true);
  const [stages, setStages] = useState(() =>
    (initial?.stages?.length ? initial.stages : [{ id: newId(), name: 'Manager approval', order: 1, approvers: [], approvalType: 'any' as const }]).map(
      (s) => ({ ...s, approversText: formatApprovers(s.approvers ?? []) }),
    ),
  );
  const [conditions, setConditions] = useState<WorkflowConditionInput[]>(initial?.conditions ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateStage = (i: number, patch: Partial<(typeof stages)[number]>) =>
    setStages((prev) => prev.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const updateCondition = (i: number, patch: Partial<WorkflowConditionInput>) =>
    setConditions((prev) => prev.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  const submit = async () => {
    if (name.trim().length < 3) return setError('Enter a workflow name');
    if (stages.length === 0) return setError('Add at least one approval stage');
    const built: WorkflowStageInput[] = stages.map((s, i) => ({
      id: s.id,
      name: (s.name ?? '').trim(),
      order: i + 1,
      approvers: parseApprovers(s.approversText),
      approvalType: s.approvalType,
      escalationHours: s.escalationHours ? Number(s.escalationHours) : undefined,
      escalateTo: s.escalateTo?.trim() || undefined,
    }));
    const bad = built.find((s) => !s.name || (s.approvers ?? []).length === 0);
    if (bad) return setError('Every stage needs a name and at least one approver');
    const conds = conditions
      .filter((c) => (c.field ?? '').trim())
      .map((c) => ({ ...c, field: (c.field ?? '').trim(), value: c.value !== '' && !Number.isNaN(Number(c.value)) ? Number(c.value) : c.value }));
    setBusy(true);
    setError(null);
    try {
      await onSave({ name: name.trim(), description: description.trim(), type, active, stages: built, conditions: conds });
    } catch (e: any) {
      setError(e?.message || 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title={initial?.name ? `Edit ${initial.name}` : 'Create approval workflow'}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={initial?.name ? 'Save' : 'Create Workflow'}
      busy={busy}
      error={error}
      wide
    >
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm col-span-2">
          Name
          <input className={input} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="text-sm">
          Applies to
          <select className={input} value={type} onChange={(e) => setType(e.target.value as ApprovalWorkflowInput['type'])}>
            <option value="discount">Discounts</option>
            <option value="deal">Deals</option>
            <option value="contract">Contracts</option>
            <option value="custom">Custom</option>
          </select>
        </label>
        <label className="text-sm flex items-center gap-2 pt-5">
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          Active
        </label>
        <label className="text-sm col-span-2">
          Description
          <textarea rows={2} className={input} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-gray-900">Trigger conditions</h3>
          <button type="button" onClick={() => setConditions((c) => [...c, { field: 'discount', operator: '>', value: '' }])} className="text-sm text-purple-600 inline-flex items-center gap-1">
            <Plus className="w-4 h-4" /> Condition
          </button>
        </div>
        {conditions.length === 0 && <p className="text-xs text-gray-500">No conditions: every record of this type goes through the workflow.</p>}
        {conditions.map((c, i) => (
          <div key={i} className="grid grid-cols-[1fr_90px_1fr_auto] gap-2 mb-2">
            <input className={input} placeholder="Field (e.g. discount)" value={c.field} onChange={(e) => updateCondition(i, { field: e.target.value })} />
            <select className={input} value={c.operator} onChange={(e) => updateCondition(i, { operator: e.target.value })}>
              {OPERATORS.map((o) => (
                <option key={o} value={o}>{o}</option>
              ))}
            </select>
            <input className={input} placeholder="Value" value={String(c.value)} onChange={(e) => updateCondition(i, { value: e.target.value })} />
            <button type="button" aria-label="Remove condition" onClick={() => setConditions((prev) => prev.filter((_, j) => j !== i))} className="p-2 text-red-600">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      <div>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-gray-900">Approval stages (in order)</h3>
          <button
            type="button"
            onClick={() => setStages((s) => [...s, { id: newId(), name: '', order: s.length + 1, approvers: [], approvalType: 'any', approversText: '' }])}
            className="text-sm text-purple-600 inline-flex items-center gap-1"
          >
            <Plus className="w-4 h-4" /> Stage
          </button>
        </div>
        {stages.map((s, i) => (
          <div key={s.id} className="border border-gray-200 rounded-lg p-3 mb-2 grid grid-cols-2 gap-2">
            <label className="text-xs">
              Stage {i + 1} name
              <input className={input} value={s.name} onChange={(e) => updateStage(i, { name: e.target.value })} />
            </label>
            <label className="text-xs">
              Approval rule
              <select className={input} value={s.approvalType} onChange={(e) => updateStage(i, { approvalType: e.target.value as WorkflowStageInput['approvalType'] })}>
                <option value="any">Any one approver</option>
                <option value="all">All approvers</option>
                <option value="majority">Majority</option>
              </select>
            </label>
            <label className="text-xs col-span-2">
              Approvers (comma separated, &quot;Name &lt;email&gt;&quot;)
              <input className={input} value={s.approversText} onChange={(e) => updateStage(i, { approversText: e.target.value })} />
            </label>
            <label className="text-xs">
              Escalate after (hours)
              <input type="number" min={0} className={input} value={s.escalationHours ?? ''} onChange={(e) => updateStage(i, { escalationHours: e.target.value ? Number(e.target.value) : undefined })} />
            </label>
            <div className="flex items-end gap-2">
              <label className="text-xs flex-1">
                Escalate to
                <input className={input} value={s.escalateTo ?? ''} onChange={(e) => updateStage(i, { escalateTo: e.target.value })} />
              </label>
              <button type="button" aria-label="Remove stage" disabled={stages.length === 1} onClick={() => setStages((prev) => prev.filter((_, j) => j !== i))} className="p-2 text-red-600 disabled:opacity-30">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

export default ApprovalWorkflowDialog;
