'use client';

import React, { useEffect, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { ApprovalThreshold, CONDITION_LABEL, OPERATOR_LABEL } from './ApprovalMatrix';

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
  priority: 'medium',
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-lg bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
          <h2 className="text-lg font-semibold text-gray-900">{threshold ? 'Edit approval rule' : 'Add approval rule'}</h2>
          <button onClick={onClose} className="rounded p-1 text-gray-500 hover:bg-gray-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-4 px-5 py-4">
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
              <select className="rounded-lg border border-gray-300 px-3 py-2 text-sm" value={c.type}
                onChange={(e) => setCondition({ type: e.target.value as ApprovalThreshold['condition']['type'] })}>
                {Object.entries(CONDITION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <select className="rounded-lg border border-gray-300 px-3 py-2 text-sm" value={c.operator}
                onChange={(e) => {
                  const operator = e.target.value as ApprovalThreshold['condition']['operator'];
                  setCondition({ operator, value: operator === 'between' ? [Number(lower) || 0, Number(upper) || 0] : Number(lower) || 0 });
                }}>
                {Object.entries(OPERATOR_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <input type="number" className="w-28 rounded-lg border border-gray-300 px-3 py-2 text-sm" value={lower}
                aria-label={c.operator === 'between' ? 'From' : 'Value'}
                onChange={(e) => setCondition({ value: c.operator === 'between' ? [Number(e.target.value), Number(upper)] : Number(e.target.value) })} />
              {c.operator === 'between' && (
                <>
                  <span className="text-sm text-gray-600">and</span>
                  <input type="number" className="w-28 rounded-lg border border-gray-300 px-3 py-2 text-sm" value={upper}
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
                  <input type="number" min={1} className="w-20 rounded-lg border border-gray-300 px-3 py-2 text-sm" value={a.count}
                    aria-label="How many people" onChange={(e) => setApprover(i, { count: Number(e.target.value) })} />
                  <span className="text-sm text-gray-600">×</span>
                  <select className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm" value={a.role}
                    aria-label="Role" onChange={(e) => setApprover(i, { role: e.target.value })}>
                    {!roles.some((r) => r.code === a.role) && <option value={a.role}>{a.role || 'Pick a role'}</option>}
                    {roles.map((r) => <option key={r.code} value={r.code}>{r.name} ({r.code})</option>)}
                  </select>
                  <button type="button" className="rounded p-2 text-red-600 hover:bg-red-50" aria-label="Remove approver"
                    disabled={(form.requiredApprovers ?? []).length === 1}
                    onClick={() => setForm((f) => ({ ...f, requiredApprovers: (f.requiredApprovers ?? []).filter((_, j) => j !== i) }))}>
                    <Trash2 className="h-4 w-4" />
                  </button>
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
          <div className="flex flex-wrap items-center gap-4">
            <label className="text-sm">
              <span className="mr-2 font-medium text-gray-700">Priority</span>
              <select className="rounded-lg border border-gray-300 px-3 py-2 text-sm" value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value as ApprovalThreshold['priority'] })}>
                {['low', 'medium', 'high', 'critical'].map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
              Active
            </label>
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-gray-200 px-5 py-3">
          <button onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
          <button onClick={submit} disabled={saving}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50">
            {saving ? 'Saving…' : 'Save rule'}
          </button>
        </div>
      </div>
    </div>
  );
};
