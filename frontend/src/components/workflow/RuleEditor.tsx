'use client';

import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import {
  apiError,
  type Branch,
  type BranchRule,
  type ConditionOperator,
  type FieldType,
  type LogicOperator,
} from '@/services/workflow-logic.service';

const OPERATORS: ConditionOperator[] = [
  'equals', 'not_equals', 'greater_than', 'less_than', 'contains',
  'not_contains', 'starts_with', 'ends_with', 'is_empty', 'is_not_empty',
];
const TYPES: FieldType[] = ['string', 'number', 'boolean', 'date'];

const blankBranch = (priority: number): Branch => ({
  name: '',
  priority,
  groupLogicOperator: 'AND',
  conditionGroups: [{ logicOperator: 'AND', conditions: [{ field: '', fieldType: 'string', operator: 'equals', value: '' }] }],
  thenActions: [],
  elseActions: [],
});

const list = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

/**
 * Create / edit a branch rule: branches in priority order, each with AND/OR
 * condition groups and THEN / ELSE actions. The server validates and saves.
 */
export function RuleEditor({
  rule,
  onSave,
  onClose,
}: {
  rule?: BranchRule;
  onSave: (body: { name: string; description?: string; branches: Branch[]; defaultAction?: string }) => Promise<unknown>;
  onClose: () => void;
}) {
  const [name, setName] = useState(rule?.name ?? '');
  const [description, setDescription] = useState(rule?.description ?? '');
  const [defaultAction, setDefaultAction] = useState(rule?.defaultAction ?? '');
  const [branches, setBranches] = useState<Branch[]>(
    rule?.branches?.length ? JSON.parse(JSON.stringify(rule.branches)) : [blankBranch(1)],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const edit = (bi: number, fn: (b: Branch) => void) =>
    setBranches((all) => all.map((b, i) => {
      if (i !== bi) return b;
      const copy: Branch = JSON.parse(JSON.stringify(b));
      fn(copy);
      return copy;
    }));

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        // On an edit a cleared field goes as '' (the API leaves omitted fields unchanged).
        description: description.trim() || (rule ? '' : undefined),
        defaultAction: defaultAction.trim() || (rule ? '' : undefined),
        branches,
      });
      onClose();
    } catch (e) {
      setError(apiError(e));
    } finally {
      setBusy(false);
    }
  };

  const input = 'rounded border border-gray-300 px-2 py-1 text-sm';
  return (
    <Shell
      title={rule ? `Edit ${rule.name}` : 'New branching rule'}
      subtitle="Branches are tried in priority order; the first whose conditions hold decides the actions."
      onClose={onClose}
      onSubmit={submit}
      submitLabel={rule ? 'Save rule' : 'Create rule'}
      busy={busy}
      error={error}
      wide
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
        <label>
          <span className="block text-gray-700 mb-1">Name *</span>
          <input value={name} onChange={(e) => setName(e.target.value)} className={`${input} w-full`} required />
        </label>
        <label>
          <span className="block text-gray-700 mb-1">Default action (no branch matches)</span>
          <input value={defaultAction} onChange={(e) => setDefaultAction(e.target.value)} className={`${input} w-full`} placeholder="auto_approve" />
        </label>
        <label className="md:col-span-2">
          <span className="block text-gray-700 mb-1">Description</span>
          <input value={description} onChange={(e) => setDescription(e.target.value)} className={`${input} w-full`} />
        </label>
      </div>

      {branches.map((b, bi) => (
        <div key={bi} className="border-2 border-purple-200 rounded-lg p-3 space-y-2">
          <div className="flex flex-wrap gap-2 items-center text-sm">
            <input value={b.name} onChange={(e) => edit(bi, (x) => { x.name = e.target.value; })} placeholder="Branch name" className={`${input} flex-1`} />
            <label className="flex items-center gap-1">
              Priority
              <input type="number" min={1} value={b.priority} onChange={(e) => edit(bi, (x) => { x.priority = Number(e.target.value); })} className={`${input} w-16`} />
            </label>
            <label className="flex items-center gap-1">
              Groups joined by
              <select value={b.groupLogicOperator} onChange={(e) => edit(bi, (x) => { x.groupLogicOperator = e.target.value as LogicOperator; })} className={input}>
                <option>AND</option>
                <option>OR</option>
              </select>
            </label>
            {branches.length > 1 && (
              <button type="button" onClick={() => setBranches((all) => all.filter((_, i) => i !== bi))} className="text-red-600 p-1" title="Remove branch">
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>

          {(b.conditionGroups ?? []).map((g, gi) => (
            <div key={gi} className="bg-purple-50 rounded p-2 space-y-1">
              <div className="flex items-center gap-2 text-xs text-purple-800">
                Group {gi + 1}: conditions joined by
                <select value={g.logicOperator} onChange={(e) => edit(bi, (x) => { x.conditionGroups[gi].logicOperator = e.target.value as LogicOperator; })} className={input}>
                  <option>AND</option>
                  <option>OR</option>
                </select>
                {(b.conditionGroups ?? []).length > 1 && (
                  <button type="button" onClick={() => edit(bi, (x) => { x.conditionGroups.splice(gi, 1); })} className="text-red-600">remove group</button>
                )}
              </div>
              {(g.conditions ?? []).map((c, ci) => (
                <div key={ci} className="flex flex-wrap gap-1 items-center">
                  <input value={c.field} onChange={(e) => edit(bi, (x) => { x.conditionGroups[gi].conditions[ci].field = e.target.value; })} placeholder="field (e.g. amount)" className={`${input} w-36`} />
                  <select value={c.fieldType} onChange={(e) => edit(bi, (x) => { x.conditionGroups[gi].conditions[ci].fieldType = e.target.value as FieldType; })} className={input}>
                    {TYPES.map((t) => <option key={t}>{t}</option>)}
                  </select>
                  <select value={c.operator} onChange={(e) => edit(bi, (x) => { x.conditionGroups[gi].conditions[ci].operator = e.target.value as ConditionOperator; })} className={input}>
                    {OPERATORS.map((o) => <option key={o} value={o}>{o.replace(/_/g, ' ')}</option>)}
                  </select>
                  {!['is_empty', 'is_not_empty'].includes(c.operator) && (
                    <input value={String(c.value ?? '')} onChange={(e) => edit(bi, (x) => { x.conditionGroups[gi].conditions[ci].value = e.target.value; })} placeholder="value" className={`${input} w-32`} />
                  )}
                  {(g.conditions ?? []).length > 1 && (
                    <button type="button" onClick={() => edit(bi, (x) => { x.conditionGroups[gi].conditions.splice(ci, 1); })} className="text-red-600 p-1" title="Remove condition">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              ))}
              <button type="button" onClick={() => edit(bi, (x) => { x.conditionGroups[gi].conditions.push({ field: '', fieldType: 'string', operator: 'equals', value: '' }); })} className="text-xs text-purple-700 flex items-center gap-1">
                <Plus className="h-3 w-3" /> condition
              </button>
            </div>
          ))}
          <button type="button" onClick={() => edit(bi, (x) => { x.conditionGroups.push({ logicOperator: 'AND', conditions: [{ field: '', fieldType: 'string', operator: 'equals', value: '' }] }); })} className="text-xs text-purple-700 flex items-center gap-1">
            <Plus className="h-3 w-3" /> condition group
          </button>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
            <label>
              <span className="block text-green-700 mb-1">THEN actions (comma separated) *</span>
              <input defaultValue={(b.thenActions ?? []).join(', ')} onBlur={(e) => edit(bi, (x) => { x.thenActions = list(e.target.value); })} className={`${input} w-full`} />
            </label>
            <label>
              <span className="block text-red-700 mb-1">ELSE actions</span>
              <input defaultValue={(b.elseActions ?? []).join(', ')} onBlur={(e) => edit(bi, (x) => { x.elseActions = list(e.target.value); })} className={`${input} w-full`} />
            </label>
          </div>
        </div>
      ))}
      <button type="button" onClick={() => setBranches((all) => [...all, blankBranch(Math.max(0, ...all.map((b) => b.priority)) + 1)])} className="text-sm text-purple-700 flex items-center gap-1">
        <Plus className="h-4 w-4" /> Add branch
      </button>
    </Shell>
  );
}
