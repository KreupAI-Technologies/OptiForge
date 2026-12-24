'use client';

import { Button } from '@/components/ui/button';
import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Edit2, Plus, Trash2, X } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { ExpenseSettingsService } from '@/services/expense-settings.service';
import { EncashmentRule, LeaveEncashment, LeaveEncashmentService } from '@/services/leave-encashment.service';
import { currencySign } from '@/lib/currency';

type Draft = { name: string; description: string; minAmount: number; maxAmount: number | null; levels: { level: number; role: string }[]; isActive: boolean };
const EMPTY: Draft = { name: '', description: '', minAmount: 0, maxAmount: null, levels: [{ level: 1, role: '' }], isActive: true };
const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));
const inr = (v: unknown) => `${currencySign()}${Number(v ?? 0).toLocaleString('en-IN')}`;
const errText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);
const input = 'mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

/** Which rule a request of this amount falls under (same order as the server: narrowest band first). */
function ruleFor(rules: EncashmentRule[], amount: number) {
  return rules
    .filter((r) => r.isActive && amount >= (num(r.minAmount) ?? 0) && (num(r.maxAmount) === null || amount <= num(r.maxAmount)!))
    .sort((a, b) => (num(b.minAmount) ?? 0) - (num(a.minAmount) ?? 0))[0];
}

/**
 * Leave encashment approval workflow: amount bands with their approval
 * levels (RBAC roles), and how many requests each band handled.
 */
export default function EncashmentRules() {
  const [rules, setRules] = useState<EncashmentRule[]>([]);
  const [requests, setRequests] = useState<LeaveEncashment[]>([]);
  const [roles, setRoles] = useState<{ code: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<EncashmentRule | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<Draft>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [r, q, ro] = await Promise.all([
        LeaveEncashmentService.rules(),
        LeaveEncashmentService.list(),
        ExpenseSettingsService.roles().catch(() => []),
      ]);
      setRules(r);
      setRequests(q);
      setRoles(ro);
    } catch (err) {
      setLoadError(errText(err, 'Failed to load the encashment workflow'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const statsFor = (rule: EncashmentRule | null) => {
    const mine = requests.filter((q) => q.status !== 'draft' && (ruleFor(rules, Number(q.grossAmount ?? 0))?.id ?? null) === (rule?.id ?? null));
    return {
      total: mine.length,
      pending: mine.filter((q) => q.status === 'pending').length,
      approved: mine.filter((q) => ['approved', 'processed'].includes(q.status)).length,
      rejected: mine.filter((q) => q.status === 'rejected').length,
    };
  };

  const openForm = (r: EncashmentRule | null) => {
    setEditing(r);
    setForm(
      r
        ? { name: r.name, description: r.description ?? '', minAmount: num(r.minAmount) ?? 0, maxAmount: num(r.maxAmount), levels: (r.levels ?? []).map((l) => ({ ...l })), isActive: r.isActive }
        : EMPTY,
    );
    setFormError(null);
    setFormOpen(true);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    try {
      if (editing) await LeaveEncashmentService.updateRule(editing.id, form);
      else await LeaveEncashmentService.createRule(form);
      toast({ title: editing ? 'Workflow updated' : 'Workflow added', description: form.name });
      setFormOpen(false);
      await load();
    } catch (err) {
      setFormError(errText(err, 'Could not save'));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (r: EncashmentRule) => {
    try {
      await LeaveEncashmentService.updateRule(r.id, { isActive: !r.isActive });
      await load();
    } catch (err) {
      toast({ title: 'Not changed', description: errText(err, ''), variant: 'destructive' });
    }
  };

  const remove = async (r: EncashmentRule) => {
    if (!window.confirm(`Delete ${r.name}? Pending requests then follow whichever rule matches next.`)) return;
    try {
      await LeaveEncashmentService.removeRule(r.id);
      toast({ title: 'Workflow deleted', description: r.name });
      await load();
    } catch (err) {
      toast({ title: 'Not deleted', description: errText(err, ''), variant: 'destructive' });
    }
  };

  const setLevel = (i: number, role: string) => setForm({ ...form, levels: (form.levels ?? []).map((l, j) => (j === i ? { ...l, role } : l)) });
  const fallback = statsFor(null);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-600 max-w-3xl">
          A request is approved level by level under the narrowest active band its amount falls in; each level needs someone holding that
          role, and nobody approves two levels or their own request. Requests outside every band need one approval by anyone else.
        </p>
        <Button type="button" onClick={() => openForm(null)}>
          <Plus /> Add workflow
        </Button>
      </div>

      {loadError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {loadError}
        </div>
      )}
      {loading && <div className="text-sm text-gray-500">Loading…</div>}

      <div className="grid gap-2 md:grid-cols-2">
        {rules.map((r) => {
          const s = statsFor(r);
          return (
            <div key={r.id} className={`bg-white border rounded-lg p-3 ${r.isActive ? 'border-gray-200' : 'border-gray-200 opacity-60'}`}>
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-semibold text-gray-900">{r.name}</h3>
                  <p className="text-sm text-gray-600">
                    {inr(r.minAmount)} {num(r.maxAmount) === null ? 'and above' : `to ${inr(r.maxAmount)}`}
                  </p>
                  {r.description && <p className="text-xs text-gray-500 mt-1">{r.description}</p>}
                </div>
                <div className="flex gap-1">
                  <button type="button" onClick={() => toggle(r)} className={`px-2 py-1 text-xs rounded font-semibold ${r.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-700'}`}>
                    {r.isActive ? 'Active' : 'Inactive'}
                  </button>
                  <Button variant="ghost" size="icon" type="button" onClick={() => openForm(r)} title="Edit"><Edit2 /></Button>
                  <Button variant="ghost" size="icon" type="button" onClick={() => remove(r)} className="text-red-700" title="Delete"><Trash2 /></Button>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                {(r.levels ?? []).map((l, i) => (
                  <span key={i} className="px-2 py-1 bg-blue-50 text-blue-800 rounded">
                    {l.level}. {roles.find((x) => x.code === l.role)?.name ?? l.role}
                  </span>
                ))}
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
                {[['Requests', s.total], ['Pending', s.pending], ['Approved', s.approved], ['Rejected', s.rejected]].map(([k, v]) => (
                  <div key={k as string} className="bg-gray-50 rounded p-2"><div className="font-semibold text-gray-900">{v}</div><div className="text-gray-500">{k}</div></div>
                ))}
              </div>
            </div>
          );
        })}
        <div className="bg-white border border-dashed border-gray-300 rounded-lg p-3">
          <h3 className="font-semibold text-gray-900">Outside every band</h3>
          <p className="text-sm text-gray-600">One approval by anyone other than the requester.</p>
          <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
            {[['Requests', fallback.total], ['Pending', fallback.pending], ['Approved', fallback.approved], ['Rejected', fallback.rejected]].map(([k, v]) => (
              <div key={k as string} className="bg-gray-50 rounded p-2"><div className="font-semibold text-gray-900">{v}</div><div className="text-gray-500">{k}</div></div>
            ))}
          </div>
        </div>
      </div>

      {formOpen && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <form onSubmit={save} className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-3 py-2 border-b">
              <h2 className="text-base font-semibold">{editing ? 'Edit workflow' : 'Add workflow'}</h2>
              <Button variant="ghost" size="icon" type="button" onClick={() => setFormOpen(false)}><X /></Button>
            </div>
            <div className="p-3 space-y-3">
              <label className="block text-sm font-medium text-gray-700">Name<input required className={input} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
              <label className="block text-sm font-medium text-gray-700">Description<textarea className={input} rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm font-medium text-gray-700">From ({currencySign()})<input type="number" min={0} className={input} value={form.minAmount} onChange={(e) => setForm({ ...form, minAmount: Number(e.target.value) || 0 })} /></label>
                <label className="block text-sm font-medium text-gray-700">Up to ({currencySign()})<input type="number" min={0} className={input} value={form.maxAmount ?? ''} placeholder="No upper limit" onChange={(e) => setForm({ ...form, maxAmount: e.target.value === '' ? null : Number(e.target.value) })} /></label>
              </div>
              <div>
                <div className="text-sm font-medium text-gray-700">Approval levels</div>
                {(form.levels ?? []).map((l, i) => (
                  <div key={i} className="flex items-center gap-2 mt-2">
                    <span className="w-14 text-sm text-gray-600">Level {i + 1}</span>
                    {roles.length ? (
                      <select required className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm" value={l.role} onChange={(e) => setLevel(i, e.target.value)}>
                        <option value="">Choose a role</option>
                        {roles.map((r) => <option key={r.code} value={r.code}>{r.name} ({r.code})</option>)}
                      </select>
                    ) : (
                      <input required className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm" value={l.role} placeholder="Role code" onChange={(e) => setLevel(i, e.target.value)} />
                    )}
                    {(form.levels ?? []).length > 1 && (
                      <Button variant="ghost" size="icon" type="button" onClick={() => setForm({ ...form, levels: (form.levels ?? []).filter((_, j) => j !== i).map((x, j) => ({ ...x, level: j + 1 })) })} className="text-red-700"><X /></Button>
                    )}
                  </div>
                ))}
                <button type="button" onClick={() => setForm({ ...form, levels: [...form.levels, { level: (form.levels ?? []).length + 1, role: '' }] })} className="mt-2 text-sm text-blue-700 hover:underline">+ Add level</button>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} /> Active</label>
              {formError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div>}
            </div>
            <div className="flex justify-end gap-2 px-3 py-2 border-t">
              <Button variant="outline" type="button" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
