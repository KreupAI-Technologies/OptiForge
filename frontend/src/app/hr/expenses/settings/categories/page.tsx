'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useCallback, useEffect, useState } from 'react';
import { Plus, Edit2, Trash2, X, AlertCircle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import {
  amountOrNull,
  ExpenseCategory,
  ExpenseCategoryInput,
  ExpenseSettingsService,
} from '@/services/expense-settings.service';
import { currencySign } from '@/lib/currency';

const EMPTY: ExpenseCategoryInput = {
  name: '',
  description: '',
  maxAmount: null,
  requiresReceipt: true,
  receiptThreshold: null,
  submissionWindowDays: null,
  isActive: true,
};

const money = (v: unknown) => {
  const n = amountOrNull(v);
  return n === null ? 'No limit' : `${currencySign()}${n.toLocaleString('en-IN')}`;
};

const errText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

export default function ExpenseCategoriesPage() {
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<ExpenseCategory | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ExpenseCategoryInput>(EMPTY);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<ExpenseCategory | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      setCategories(await ExpenseSettingsService.categories());
    } catch (err) {
      setLoadError(errText(err, 'Failed to load expense categories'));
      setCategories([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (c: ExpenseCategory) => {
    setEditing(c);
    setForm({
      name: c.name,
      description: c.description ?? '',
      maxAmount: amountOrNull(c.maxAmount),
      requiresReceipt: c.requiresReceipt,
      receiptThreshold: amountOrNull(c.receiptThreshold),
      submissionWindowDays: c.submissionWindowDays,
      isActive: c.isActive,
    });
    setFormError(null);
    setFormOpen(true);
  };

  const save = async () => {
    if (!form.name?.trim()) {
      setFormError('Enter a category name');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editing) await ExpenseSettingsService.updateCategory(editing.id, form);
      else await ExpenseSettingsService.createCategory(form);
      setFormOpen(false);
      toast({ title: editing ? 'Category updated' : 'Category added', description: form.name });
      await load();
    } catch (err) {
      setFormError(errText(err, 'Could not save the category'));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: ExpenseCategory) => {
    try {
      await ExpenseSettingsService.updateCategory(c.id, { isActive: !c.isActive });
      await load();
    } catch (err) {
      toast({ title: 'Could not change the category', description: errText(err, ''), variant: 'destructive' });
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    try {
      await ExpenseSettingsService.deleteCategory(deleting.id);
      toast({ title: 'Category deleted', description: deleting.name });
      setDeleting(null);
      await load();
    } catch (err) {
      toast({ title: 'Could not delete', description: errText(err, ''), variant: 'destructive' });
      setDeleting(null);
    }
  };

  const numberInput = (key: 'maxAmount' | 'receiptThreshold' | 'submissionWindowDays', label: string, hint: string) => (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <input
        type="number"
        min={0}
        value={form[key] ?? ''}
        onChange={(e) => setForm({ ...form, [key]: e.target.value === '' ? null : Number(e.target.value) })}
        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
        placeholder={hint}
      />
    </div>
  );

  return (
    <div className="p-3 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            Expense Categories
          </h1>
          <p className="text-sm text-gray-600 mt-1">
            Claims pick one of these categories. Submitting a claim checks its cap, receipt rule and submission window.
          </p>
        </div>
        <Button onClick={openAdd}>
          <Plus />
          Add Category
        </Button>
      </div>

      {loadError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
        <DataGrid>
          <thead>
            <tr>
              {['Category', 'Description', 'Cap per claim', 'Receipt', 'Submit within', 'Claims', 'Status', 'Actions'].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr><td colSpan={8} className="text-center text-gray-500">Loading…</td></tr>
            )}
            {!isLoading && categories.length === 0 && !loadError && (
              <tr><td colSpan={8} className="text-center text-gray-500">No categories yet. Claims without a configured category are not policy-checked.</td></tr>
            )}
            {categories.map((c) => (
              <tr key={c.id}>
                <td className="font-medium text-gray-900">{c.name}</td>
                <td className="text-gray-700 max-w-xs truncate">{c.description}</td>
                <td className="text-gray-900">{money(c.maxAmount)}</td>
                <td className="text-gray-700">
                  {!c.requiresReceipt ? 'Not needed' : amountOrNull(c.receiptThreshold) === null ? 'Always' : `Above ${money(c.receiptThreshold)}`}
                </td>
                <td className="text-gray-700">{c.submissionWindowDays == null ? 'No limit' : `${c.submissionWindowDays} days`}</td>
                <td className="text-gray-700">{c.usageCount ?? 0}</td>
                <td>
                  <button
                    onClick={() => toggleActive(c)}
                    className={`px-2 py-1 text-xs font-semibold rounded ${c.isActive ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}
                  >
                    {c.isActive ? 'Active' : 'Inactive'}
                  </button>
                </td>
                <td>
                  <div className="flex gap-2">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(c)} className="h-7 w-7" title="Edit">
                      <Edit2 />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => setDeleting(c)} className="text-red-700 h-7 w-7" title="Delete">
                      <Trash2 />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      </div>

      {formOpen && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-lg">
            <div className="flex items-center justify-between px-3 py-2 border-b">
              <h2 className="text-base font-semibold">{editing ? 'Edit Category' : 'Add Category'}</h2>
              <Button variant="ghost" size="icon" onClick={() => setFormOpen(false)}><X /></Button>
            </div>
            <div className="p-3 space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name *</label>
                <input
                  value={form.name ?? ''}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Travel"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={form.description ?? ''}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={2}
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {numberInput('maxAmount', `Cap per claim (${currencySign()})`, 'No limit')}
                {numberInput('submissionWindowDays', 'Submit within (days of bill)', 'No limit')}
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!form.requiresReceipt}
                  onChange={(e) => setForm({ ...form, requiresReceipt: e.target.checked })}
                />
                Receipt required
              </label>
              {form.requiresReceipt && numberInput('receiptThreshold', `Only above (${currencySign()})`, 'Every claim')}
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={!!form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                Active
              </label>
              {formError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{formError}</div>}
            </div>
            <div className="flex justify-end gap-2 px-3 py-2 border-t">
              <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button onClick={save} disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {deleting && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-md p-3 space-y-2">
            <h2 className="text-base font-semibold">Delete {deleting.name}?</h2>
            <p className="text-sm text-gray-600">
              A category that claims already use can't be deleted; deactivate it instead.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
              <Button variant="destructive" onClick={confirmDelete}>Delete</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
