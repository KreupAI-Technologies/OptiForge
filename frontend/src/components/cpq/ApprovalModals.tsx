'use client';

import { Button } from '@/components/ui/button';
import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { ApprovalThreshold, CONDITION_LABEL, OPERATOR_LABEL } from './ApprovalMatrix';
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';

export interface RoleOption {
  code: string;
  name: string;
}

interface ThresholdModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (threshold: ApprovalThreshold) => Promise<void> | void;
  threshold?: ApprovalThreshold | null;
  roles: RoleOption[];
}

const blank = (roles: RoleOption[]): ApprovalThreshold => ({
  id: '',
  name: '',
  description: '',
  condition: { type: 'discount_percent', operator: 'greater_than', value: 10 },
  requiredApprovers: [{ role: roles[0]?.code ?? '', count: 1 }],
  priority: listStart('priority'),
  isActive: true,
});

/** Create or edit one approval-matrix rule. The server validates it too. */
export const ThresholdModal: React.FC<ThresholdModalProps> = ({ isOpen, onClose, onSave, threshold, roles }) => {
  const [form, setForm] = useState<ApprovalThreshold>(() => threshold ?? blank(roles));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setForm(threshold ?? blank(roles));
      setError(null);
    }
  }, [isOpen, threshold, roles]);

  if (!isOpen) return null;

  const c = form.condition;
  const lower = Array.isArray(c.value) ? c.value[0] : c.value;
  const upper = Array.isArray(c.value) ? c.value[1] : c.value;
  const setCondition = (patch: Partial<ApprovalThreshold['condition']>) =>
    setForm((f) => ({ ...f, condition: { ...f.condition, ...patch } }));
  const setApprover = (i: number, patch: Partial<{ role: string; count: number }>) =>
    setForm((f) => ({
      ...f,
      requiredApprovers: (f.requiredApprovers ?? []).map((a, j) => (j === i ? { ...a, ...patch } : a)),
    }));

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      await onSave(form);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the rule');
    } finally {
      setSaving(false);
    }
  };

  const input = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg bg-white">
        <div className="flex items-center justify-between border-b border-gray-200 px-3 py-2">
          <h2 className="text-base font-semibold text-gray-900">{threshold ? 'Edit approval rule' : 'Add approval rule'}</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>
        <div className="space-y-3 px-3 py-3">
          {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-gray-700">Name</span>
            <input className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-gray-700">Description</span>
            <textarea className={input} rows={2} value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </label>
          <div>
            <span className="mb-1 block text-sm font-medium text-gray-700">When</span>
            <div className="flex flex-wrap items-center gap-2">
              <select className="h-8 rounded border border-gray-300 px-2 text-sm" value={c.type}
                onChange={(e) => setCondition({ type: e.target.value as ApprovalThreshold['condition']['type'] })}>
                {Object.entries(CONDITION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <select className="h-8 rounded border border-gray-300 px-2 text-sm" value={c.operator}
                onChange={(e) => {
                  const operator = e.target.value as ApprovalThreshold['condition']['operator'];
                  setCondition({ operator, value: operator === 'between' ? [Number(lower) || 0, Number(upper) || 0] : Number(lower) || 0 });
                }}>
                {Object.entries(OPERATOR_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <input type="number" className="h-8 w-28 rounded border border-gray-300 px-2 text-sm" value={lower}
                aria-label={c.operator === 'between' ? 'From' : 'Value'}
                onChange={(e) => setCondition({ value: c.operator === 'between' ? [Number(e.target.value), Number(upper)] : Number(e.target.value) })} />
              {c.operator === 'between' && (
                <>
                  <span className="text-sm text-gray-600">and</span>
                  <input type="number" className="h-8 w-28 rounded border border-gray-300 px-2 text-sm" value={upper}
                    aria-label="To" onChange={(e) => setCondition({ value: [Number(lower), Number(e.target.value)] })} />
                </>
              )}
            </div>
          </div>
          <div>
            <span className="mb-1 block text-sm font-medium text-gray-700">Sign-off needed from</span>
            {roles.length === 0 && (
              <p className="mb-2 text-xs text-amber-700">No roles found. Create roles under IT admin first.</p>
            )}
            <div className="space-y-2">
              {(form.requiredApprovers ?? []).map((a, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input type="number" min={1} className="h-8 w-20 rounded border border-gray-300 px-2 text-sm" value={a.count}
                    aria-label="How many people" onChange={(e) => setApprover(i, { count: Number(e.target.value) })} />
                  <span className="text-sm text-gray-600">×</span>
                  <select className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm" value={a.role}
                    aria-label="Role" onChange={(e) => setApprover(i, { role: e.target.value })}>
                    {!roles.some((r) => r.code === a.role) && <option value={a.role}>{a.role || 'Pick a role'}</option>}
                    {roles.map((r) => <option key={r.code} value={r.code}>{r.name} ({r.code})</option>)}
                  </select>
                  <Button variant="ghost" size="icon" type="button" className="text-red-700" aria-label="Remove approver"
                    disabled={(form.requiredApprovers ?? []).length === 1}
                    onClick={() => setForm((f) => ({ ...f, requiredApprovers: (f.requiredApprovers ?? []).filter((_, j) => j !== i) }))}>
                    <Trash2 />
                  </Button>
                </div>
              ))}
            </div>
            <button type="button" className="mt-2 inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"
              onClick={() => setForm((f) => ({
                ...f,
                requiredApprovers: [
                  ...f.requiredApprovers,
                  { role: roles.find((r) => !f.requiredApprovers.some((a) => a.role === r.code))?.code ?? '', count: 1 },
                ],
              }))}>
              <Plus className="h-4 w-4" /> Add a role
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="text-sm">
              <span className="mr-2 font-medium text-gray-700">Priority</span>
              <ListSelect list="priority" className="h-8 rounded border border-gray-300 px-2 text-sm" value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as ApprovalThreshold['priority'] })} />
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              Active
            </label>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-200 px-3 py-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={saving}>
            {saving ? 'Saving…' : 'Save rule'}
          </Button>
        </div>
      </div>
    </div>
  );
};
