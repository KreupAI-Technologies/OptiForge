'use client';

import { useCallback, useEffect, useState } from 'react';
import { Network, Plus, Edit2, Trash2, AlertCircle, X } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import {
  amountOrNull,
  ExpenseApprovalRule,
  ExpenseApprovalRuleInput,
  ExpenseCategory,
  ExpenseSettingsService,
} from '@/services/expense-settings.service';

const EMPTY: ExpenseApprovalRuleInput = {
  name: '',
  category: null,
  minAmount: 0,
  maxAmount: null,
  levels: [{ level: 1, role: '' }],
  requireJustification: false,
  isActive: true,
};

const money = (v: unknown) => {
  const n = amountOrNull(v);
  return n === null ? '' : `₹${n.toLocaleString('en-IN')}`;
};
const band = (r: ExpenseApprovalRule) =>
  amountOrNull(r.maxAmount) === null ? `${money(r.minAmount)} and above` : `${money(r.minAmount)} – ${money(r.maxAmount)}`;
const errText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

/**
 * Approval matrix for expense claims: a claim in a rule's category and
 * amount band is approved level by level, each by a holder of that level's
 * role. Claims no rule matches need one approval by anyone but the claimant.
 */
export default function ApprovalMatrixPage() {
  const [rules, setRules] = useState<ExpenseApprovalRule[]>([]);
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [roles, setRoles] = useState<{ code: string; name: string }[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState('all');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseApprovalRule | null>(null);
  const [form, setForm] = useState<ExpenseApprovalRuleInput>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<ExpenseApprovalRule | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [r, c, ro] = await Promise.all([
        ExpenseSettingsService.rules(),
        ExpenseSettingsService.categories(),
        ExpenseSettingsService.roles().catch(() => []),
      ]);
      setRules(r);
      setCategories(c);
      setRoles(ro);
    } catch (err) {
      setLoadError(errText(err, 'Failed to load the approval matrix'));
      setRules([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const shown = rules.filter((r) =>
    filterCategory === 'all' ? true : filterCategory === '' ? !r.category : r.category === filterCategory,
  );

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (r: ExpenseApprovalRule) => {
    setEditing(r);
    setForm({
      name: r.name,
      category: r.category,
      minAmount: amountOrNull(r.minAmount) ?? 0,
      maxAmount: amountOrNull(r.maxAmount),
      levels: (r.levels ?? []).length ? (r.levels ?? []).map((l) => ({ ...l })) : [{ level: 1, role: '' }],
      requireJustification: r.requireJustification,
      isActive: r.isActive,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const setLevelRole = (i: number, role: string) =>
    setForm({ ...form, levels: (form.levels ?? []).map((l, j) => (j === i ? { ...l, role } : l)) });
  const addLevel = () =>
    setForm({ ...form, levels: [...(form.levels ?? []), { level: (form.levels?.length ?? 0) + 1, role: '' }] });
  const removeLevel = (i: number) =>
    setForm({ ...form, levels: (form.levels ?? []).filter((_, j) => j !== i).map((l, j) => ({ ...l, level: j + 1 })) });

  const save = async () => {
    setSaving(true);
    setFormError(null);
    try {
      if (editing) await ExpenseSettingsService.updateRule(editing.id, form);
      else await ExpenseSettingsService.createRule(form);
      setFormOpen(false);
      toast({ title: editing ? 'Rule updated' : 'Rule added', description: form.name });
      await load();
    } catch (err) {
      setFormError(errText(err, 'Could not save the rule'));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (r: ExpenseApprovalRule) => {
    try {
      await ExpenseSettingsService.updateRule(r.id, { isActive: !r.isActive });
      await load();
    } catch (err) {
      toast({ title: 'Could not change the rule', description: errText(err, ''), variant: 'destructive' });
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await ExpenseSettingsService.deleteRule(deleting.id);
      toast({ title: 'Rule deleted', description: deleting.name });
      await load();
    } catch (err) {
      toast({ title: 'Could not delete', description: errText(err, ''), variant: 'destructive' });
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Network className="h-6 w-6 text-purple-600" />
            Approval Matrix
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Each level is approved in order by someone holding its role, and nobody approves two levels or their own claim.
            The category rule wins over an any-category rule, then the narrowest amount band.
          </p>
        </div>
        <button onClick={openAdd} className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700">
          <Plus className="h-4 w-4" />
          Add Rule
        </button>
      </div>

      {loadError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="flex items-center gap-2">
        <label className="text-sm text-gray-700">Category</label>
        <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          <option value="all">All rules</option>
          <option value="">Any category</option>
          {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              {['Rule', 'Category', 'Amount band', 'Approval levels', 'Justification', 'Status', 'Actions'].map((h) => (
                <th key={h} className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {isLoading && <tr><td colSpan={7} className="px-3 py-6 text-center text-sm text-gray-500">Loading…</td></tr>}
            {!isLoading && !loadError && shown.length === 0 && (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-sm text-gray-500">No rules. Claims then need one approval by anyone other than the claimant.</td></tr>
            )}
            {shown.map((r) => (
              <tr key={r.id} className="hover:bg-gray-50">
                <td className="px-3 py-2 text-sm font-medium text-gray-900">{r.name}</td>
                <td className="px-3 py-2 text-sm text-gray-700">{r.category ?? 'Any'}</td>
                <td className="px-3 py-2 text-sm text-gray-700">{band(r)}</td>
                <td className="px-3 py-2 text-sm text-gray-700">
                  {(r.levels ?? []).map((l) => `${l.level}. ${l.role}`).join(' → ')}
                </td>
                <td className="px-3 py-2 text-sm text-gray-700">{r.requireJustification ? 'Required' : '—'}</td>
                <td className="px-3 py-2">
                  <button
                    onClick={() => toggleActive(r)}
                    className={`px-2 py-1 text-xs font-semibold rounded ${r.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}
                  >
                    {r.isActive ? 'Active' : 'Inactive'}
                  </button>
                </td>
                <td className="px-3 py-2">
                  <div className="flex gap-2">
                    <button onClick={() => openEdit(r)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg" title="Edit"><Edit2 className="h-4 w-4" /></button>
                    <button onClick={() => setDeleting(r)} className="p-2 text-red-600 hover:bg-red-50 rounded-lg" title="Delete"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {formOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <h2 className="text-lg font-semibold">{editing ? 'Edit Rule' : 'Add Rule'}</h2>
              <button onClick={() => setFormOpen(false)} className="p-1 hover:bg-gray-100 rounded"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-4 space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Rule name *</label>
                <input
                  value={form.name ?? ''}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  placeholder="Travel above ₹25,000"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <select
                  value={form.category ?? ''}
                  onChange={(e) => setForm({ ...form, category: e.target.value || null })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                >
                  <option value="">Any category</option>
                  {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">From (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.minAmount ?? 0}
                    onChange={(e) => setForm({ ...form, minAmount: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Up to (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={form.maxAmount ?? ''}
                    onChange={(e) => setForm({ ...form, maxAmount: e.target.value === '' ? null : Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                    placeholder="No upper limit"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Approval levels *</label>
                <div className="space-y-2">
                  {(form.levels ?? []).map((l, i) => (
                    <div key={i} className="flex items-center gap-2">
                      <span className="w-14 text-sm text-gray-600">Level {i + 1}</span>
                      {roles.length ? (
                        <select value={l.role} onChange={(e) => setLevelRole(i, e.target.value)} className="flex-1 px-3 py-2 border border-gray-300 rounded-lg">
                          <option value="">Choose a role</option>
                          {roles.map((r) => <option key={r.code} value={r.code}>{r.name} ({r.code})</option>)}
                        </select>
                      ) : (
                        <input value={l.role} onChange={(e) => setLevelRole(i, e.target.value)} className="flex-1 px-3 py-2 border border-gray-300 rounded-lg" placeholder="Role code" />
                      )}
                      {(form.levels?.length ?? 0) > 1 && (
                        <button onClick={() => removeLevel(i)} className="p-1 text-red-600 hover:bg-red-50 rounded" title="Remove level"><X className="h-4 w-4" /></button>
                      )}
                    </div>
                  ))}
                  <button onClick={addLevel} className="text-sm text-purple-700 hover:underline">+ Add level</button>
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!!form.requireJustification} onChange={(e) => setForm({ ...form, requireJustification: e.target.checked })} />
                Claim description must explain the expense
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!!form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                Active
              </label>
              {formError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div>}
            </div>
            <div className="flex justify-end gap-2 px-4 py-3 border-t">
              <button onClick={() => setFormOpen(false)} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={save} disabled={saving} className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50">
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleting && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-4 space-y-3">
            <h2 className="text-lg font-semibold">Delete {deleting.name}?</h2>
            <p className="text-sm text-gray-600">Claims already approved keep their approvals. Pending claims follow whichever rule matches next.</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDeleting(null)} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Cancel</button>
              <button onClick={confirmDelete} className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
