'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Edit2, Save, X, AlertCircle } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { amountOrNull, ExpenseCategory, ExpenseSettingsService } from '@/services/expense-settings.service';
import { currencySign } from '@/lib/currency';

interface PolicyDraft {
  maxAmount: number | null;
  requiresReceipt: boolean;
  receiptThreshold: number | null;
  submissionWindowDays: number | null;
}

const draftOf = (c: ExpenseCategory): PolicyDraft => ({
  maxAmount: amountOrNull(c.maxAmount),
  requiresReceipt: c.requiresReceipt,
  receiptThreshold: amountOrNull(c.receiptThreshold),
  submissionWindowDays: c.submissionWindowDays,
});

const money = (v: number | null, none: string) => (v === null ? none : `${currencySign()}${v.toLocaleString('en-IN')}`);
const errText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

/**
 * Claim policy per expense category: the cap, receipt rule and submission
 * window that submitting a claim is checked against.
 */
export default function ExpensePoliciesPage() {
  const [categories, setCategories] = useState<ExpenseCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<PolicyDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [rowError, setRowError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      setCategories(await ExpenseSettingsService.categories());
    } catch (err) {
      setLoadError(errText(err, 'Failed to load expense policies'));
      setCategories([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const startEdit = (c: ExpenseCategory) => {
    setEditingId(c.id);
    setDraft(draftOf(c));
    setRowError(null);
  };

  const cancel = () => {
    setEditingId(null);
    setDraft(null);
    setRowError(null);
  };

  const save = async (c: ExpenseCategory) => {
    if (!draft) return;
    setSaving(true);
    setRowError(null);
    try {
      await ExpenseSettingsService.updateCategory(c.id, draft);
      toast({ title: 'Policy saved', description: c.name });
      cancel();
      await load();
    } catch (err) {
      setRowError(errText(err, 'Could not save the policy'));
    } finally {
      setSaving(false);
    }
  };

  const num = (key: keyof Omit<PolicyDraft, 'requiresReceipt'>, placeholder: string) => (
    <input
      type="number"
      min={0}
      value={draft?.[key] ?? ''}
      onChange={(e) => draft && setDraft({ ...draft, [key]: e.target.value === '' ? null : Number(e.target.value) })}
      className="h-8 w-28 rounded border border-gray-300 px-2 text-sm"
      placeholder={placeholder}
    />
  );

  return (
    <div className="p-3 space-y-3">
      <div>
        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
          Expense Policies
        </h1>
        <p className="text-sm text-gray-600 mt-1">
          A claim that breaks its category&apos;s policy can&apos;t be submitted. Add or rename categories under{' '}
          <Link href="/hr/expenses/settings/categories" className="text-purple-700 underline">Expense Categories</Link>; approval levels
          are set in the <Link href="/hr/expenses/settings/approval" className="text-purple-700 underline">Approval Matrix</Link>.
        </p>
      </div>

      {loadError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {rowError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{rowError}</div>}

      <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
        <DataGrid>
          <thead>
            <tr>
              {['Category', 'Cap per claim', 'Receipt required', 'Receipt only above', 'Submit within (days)', ''].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr><td colSpan={6} className="text-center text-gray-500">Loading…</td></tr>
            )}
            {!isLoading && !loadError && categories.length === 0 && (
              <tr><td colSpan={6} className="text-center text-gray-500">No expense categories yet.</td></tr>
            )}
            {categories.map((c) => {
              const editing = editingId === c.id && draft;
              const d = draftOf(c);
              return (
                <tr key={c.id} className={c.isActive ? '' : 'opacity-60'}>
                  <td className="font-medium text-gray-900">
                    {c.name}
                    {!c.isActive && <span className="ml-2 text-xs text-gray-500">(inactive)</span>}
                  </td>
                  <td>{editing ? num('maxAmount', 'No limit') : money(d.maxAmount, 'No limit')}</td>
                  <td>
                    {editing ? (
                      <input
                        type="checkbox"
                        checked={draft!.requiresReceipt}
                        onChange={(e) => setDraft({ ...draft!, requiresReceipt: e.target.checked })}
                      />
                    ) : d.requiresReceipt ? 'Yes' : 'No'}
                  </td>
                  <td>
                    {editing ? num('receiptThreshold', 'Every claim') : d.requiresReceipt ? money(d.receiptThreshold, 'Every claim') : '—'}
                  </td>
                  <td>
                    {editing ? num('submissionWindowDays', 'No limit') : d.submissionWindowDays ?? 'No limit'}
                  </td>
                  <td>
                    {editing ? (
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => save(c)} disabled={saving}>
                          <Save /> {saving ? 'Saving…' : 'Save'}
                        </Button>
                        <Button variant="ghost" size="icon" onClick={cancel} className="h-7 w-7" title="Cancel"><X /></Button>
                      </div>
                    ) : (
                      <Button variant="ghost" size="icon" onClick={() => startEdit(c)} className="h-7 w-7" title="Edit policy">
                        <Edit2 />
                      </Button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </DataGrid>
      </div>
    </div>
  );
}
