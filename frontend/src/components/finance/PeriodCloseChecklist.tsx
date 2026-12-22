'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle, ChevronRight, Circle, Clock, X } from 'lucide-react';
import { FinanceService } from '@/services/finance.service';

interface Step {
  stepKey: string;
  stepName: string;
  description: string;
  status: string;
  completedBy?: string | null;
  completedAt?: string | null;
  notes?: string | null;
}
interface Evidence {
  figures: { label: string; value: string | number | null }[];
  warnings: string[];
  blocking: string[];
}

const LINKS: Record<string, { href: string; label: string }> = {
  inventory_valuation: { href: '/inventory/stock/valuation', label: 'Stock valuation' },
  accruals_provisions: { href: '/finance/accounting/journal-entries', label: 'Journal entries' },
  bank_reconciliation: { href: '/finance/bank-reconciliation', label: 'Bank reconciliation' },
  depreciation: { href: '/finance/assets/depreciation', label: 'Depreciation' },
  management_review: { href: '/finance/reports/profit-loss', label: 'Profit and loss' },
};

const fmt = (v: string | number | null) =>
  v === null || v === undefined ? '—' : typeof v === 'number' ? v.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : v;
const errText = (err: unknown, fallback: string) => (err instanceof Error ? err.message : fallback);

/**
 * Period-end close checklist of one financial period: each step shows what
 * the books say (figures, warnings, what blocks it) and is completed with an
 * optional note; the server refuses completion while something blocks it,
 * unless the note explains why. Closing the period needs every step done.
 */
export default function PeriodCloseChecklist({ periodId, periodName, isOpen }: { periodId: string; periodName: string; isOpen: boolean }) {
  const [steps, setSteps] = useState<Step[]>([]);
  const [evidence, setEvidence] = useState<Record<string, Evidence>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Step | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [c, e] = await Promise.all([
        FinanceService.getPeriodCloseChecklist(periodId),
        FinanceService.getPeriodCloseEvidence(periodId),
      ]);
      setSteps(Array.isArray(c?.steps) ? c.steps : []);
      setEvidence(e?.steps ?? {});
    } catch (err) {
      setError(errText(err, 'Could not load the close checklist'));
    } finally {
      setLoading(false);
    }
  }, [periodId]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (status: 'completed' | 'in-progress') => {
    if (!open) return;
    setSaving(true);
    setDialogError(null);
    try {
      await FinanceService.updatePeriodCloseStep(periodId, open.stepKey, { status, notes: note.trim() || undefined });
      setOpen(null);
      await load();
    } catch (err) {
      setDialogError(errText(err, 'Could not update the step'));
    } finally {
      setSaving(false);
    }
  };

  const done = steps.filter((s) => s.status === 'completed').length;
  const ev = open ? evidence[open.stepKey] : undefined;

  return (
    <div className="border-t border-gray-200 p-3 bg-gray-50">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
          <CheckCircle className="w-5 h-5 text-green-600" />
          Period End Closing Checklist · {periodName}
        </h3>
        <span className="text-sm text-gray-600">{done} of {steps.length} done</span>
      </div>
      {error && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}
      {loading && <div className="text-sm text-gray-500">Loading…</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
        {steps.map((s) => {
          const e = evidence[s.stepKey];
          const blocked = (e?.blocking?.length ?? 0) > 0;
          return (
            <button
              key={s.stepKey}
              type="button"
              onClick={() => {
                setOpen(s);
                setNote(s.notes ?? '');
                setDialogError(null);
              }}
              className="text-left bg-white border border-gray-200 rounded-lg p-3 hover:border-blue-400 hover:bg-blue-50 transition-all"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {s.status === 'completed' ? (
                    <CheckCircle className="w-5 h-5 text-green-600" />
                  ) : blocked ? (
                    <AlertTriangle className="w-5 h-5 text-orange-600" />
                  ) : s.status === 'in-progress' ? (
                    <Clock className="w-5 h-5 text-blue-600" />
                  ) : (
                    <Circle className="w-5 h-5 text-gray-400" />
                  )}
                  <span className="text-sm font-medium text-gray-900">{s.stepName}</span>
                </div>
                <ChevronRight className="w-4 h-4 text-gray-400" />
              </div>
              <p className="mt-1 text-xs text-gray-500">
                {s.status === 'completed'
                  ? `Done by ${s.completedBy ?? '—'}${s.completedAt ? ` on ${String(s.completedAt).slice(0, 10)}` : ''}`
                  : blocked
                    ? e!.blocking[0]
                    : s.description}
              </p>
            </button>
          );
        })}
      </div>

      {open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-4 py-3 border-b">
              <div>
                <h2 className="text-lg font-semibold">{open.stepName}</h2>
                <p className="text-sm text-gray-500">{periodName} · {open.description}</p>
              </div>
              <button type="button" onClick={() => setOpen(null)} className="p-1 hover:bg-gray-100 rounded"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-4 space-y-3">
              {ev && (
                <div className="grid grid-cols-2 gap-2">
                  {(ev.figures ?? []).map((f) => (
                    <div key={f.label} className="rounded-lg bg-gray-50 border border-gray-200 p-2">
                      <div className="text-xs text-gray-500">{f.label}</div>
                      <div className="text-lg font-semibold text-gray-900">{fmt(f.value)}</div>
                    </div>
                  ))}
                </div>
              )}
              {ev?.blocking.map((b) => (
                <div key={b} className="flex gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" /> {b}
                </div>
              ))}
              {ev?.warnings.map((w) => (
                <div key={w} className="flex gap-2 rounded-lg border border-orange-200 bg-orange-50 px-3 py-2 text-sm text-orange-800">
                  <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0" /> {w}
                </div>
              ))}
              {LINKS[open.stepKey] && (
                <a href={LINKS[open.stepKey].href} className="inline-block text-sm text-blue-700 hover:underline">
                  Open {LINKS[open.stepKey].label} →
                </a>
              )}
              <label className="block text-sm font-medium text-gray-700">
                Note {ev?.blocking.length ? '(required to complete while something above is open)' : '(optional)'}
                <textarea
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  disabled={!isOpen}
                  className="mt-1 w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                />
              </label>
              {open.status === 'completed' && (
                <p className="text-sm text-gray-600">Completed by {open.completedBy ?? '—'}{open.completedAt ? ` on ${String(open.completedAt).slice(0, 10)}` : ''}.</p>
              )}
              {!isOpen && <p className="text-sm text-gray-600">The period is not open, so its checklist can&apos;t change.</p>}
              {dialogError && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{dialogError}</div>}
            </div>
            <div className="flex justify-end gap-2 px-4 py-3 border-t">
              <button type="button" onClick={() => setOpen(null)} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Close</button>
              {isOpen && open.status === 'completed' && (
                <button type="button" disabled={saving} onClick={() => save('in-progress')} className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50">
                  Reopen step
                </button>
              )}
              {isOpen && open.status !== 'completed' && (
                <button type="button" disabled={saving} onClick={() => save('completed')} className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">
                  {saving ? 'Saving…' : 'Mark complete'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
