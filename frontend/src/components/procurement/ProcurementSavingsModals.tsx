'use client';

import { percentText } from '@/lib/date-text';
import React, { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import {
  procurementSavingsService,
  type SavingsInitiative as ApiInitiative,
} from '@/services/procurement-savings.service';
import { exportToCsv } from '@/lib/export';
import type { SavingsInitiative } from './ProcurementSavings';

const money = (n: number) =>
  `$${(Number(n) || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

/** Edit baseline and current spend per initiative; saving recalculates savings. */
export function SavingsBaselinesModal({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [rows, setRows] = useState<ApiInitiative[]>([]);
  const [edits, setEdits] = useState<Record<string, { baselineCost: string; currentCost: string }>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setEdits({});
    procurementSavingsService
      .getInitiatives()
      .then(setRows)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load initiatives'));
  }, [open]);

  const value = (r: ApiInitiative, k: 'baselineCost' | 'currentCost') =>
    edits[r.id]?.[k] ?? String(Number(r[k] ?? 0));

  const setValue = (r: ApiInitiative, k: 'baselineCost' | 'currentCost', v: string) =>
    setEdits({
      ...edits,
      [r.id]: { baselineCost: value(r, 'baselineCost'), currentCost: value(r, 'currentCost'), [k]: v },
    });

  const save = async () => {
    const changed = Object.entries(edits);
    for (const [, e] of changed) {
      const b = Number(e.baselineCost);
      const c = Number(e.currentCost);
      if (!Number.isFinite(b) || b < 0 || !Number.isFinite(c) || c < 0) {
        setError('Baseline and current spend must be zero or more.');
        return;
      }
    }
    setBusy(true);
    setError(null);
    try {
      for (const [id, e] of changed) {
        await procurementSavingsService.setBaseline(id, {
          baselineCost: Number(e.baselineCost),
          currentCost: Number(e.currentCost),
        });
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save baselines');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalWrapper
      isOpen={open}
      onClose={onClose}
      title="Savings baselines"
      description="Baseline is the spend before the initiative, current is the spend now. Saving recalculates realized savings."
      size="xl"
      footer={
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-4 py-2 border rounded-lg">Cancel</button>
          <button
            onClick={save}
            disabled={busy || Object.keys(edits).length === 0}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
          >
            {busy ? 'Saving…' : 'Save and recalculate'}
          </button>
        </div>
      }
    >
      {error && <div className="mb-2 rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500">No savings initiatives yet.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500">
              <th>Initiative</th><th>Baseline spend</th><th>Current spend</th><th>Realized savings</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const realized = Math.max(Number(value(r, 'baselineCost')) - Number(value(r, 'currentCost')), 0);
              return (
                <tr key={r.id} className="border-t">
                  <td className="py-2">{r.title}</td>
                  <td className="py-2">
                    <input
                      type="number"
                      min={0}
                      value={value(r, 'baselineCost')}
                      onChange={(e) => setValue(r, 'baselineCost', e.target.value)}
                      className="w-32 border rounded px-2 py-1"
                      aria-label={`Baseline spend for ${r.title}`}
                    />
                  </td>
                  <td className="py-2">
                    <input
                      type="number"
                      min={0}
                      value={value(r, 'currentCost')}
                      onChange={(e) => setValue(r, 'currentCost', e.target.value)}
                      className="w-32 border rounded px-2 py-1"
                      aria-label={`Current spend for ${r.title}`}
                    />
                  </td>
                  <td className="py-2">{money(realized)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </ModalWrapper>
  );
}

/**
 * Period-over-period comparison of savings: initiatives are placed in the
 * period their end date (else start date) falls in.
 */
export function ComparePeriodsModal({
  open,
  initiatives,
  onClose,
}: {
  open: boolean;
  initiatives: SavingsInitiative[];
  onClose: () => void;
}) {
  const [mode, setMode] = useState<'year' | 'quarter'>('year');

  const { current, previous, rows } = useMemo(() => {
    const now = new Date();
    const y = now.getFullYear();
    const q = Math.floor(now.getMonth() / 3);
    const cur = mode === 'year' ? `${y}` : `${y} Q${q + 1}`;
    const prev = mode === 'year' ? `${y - 1}` : q === 0 ? `${y - 1} Q4` : `${y} Q${q}`;
    const periodOf = (i: SavingsInitiative) => {
      const d = i.endDate || i.startDate;
      if (!d) return null;
      const dt = new Date(d);
      if (Number.isNaN(dt.getTime())) return null;
      return mode === 'year' ? `${dt.getFullYear()}` : `${dt.getFullYear()} Q${Math.floor(dt.getMonth() / 3) + 1}`;
    };
    const groups = new Map<string, { type: string; cur: number; prev: number; curTarget: number; prevTarget: number; curCount: number; prevCount: number }>();
    for (const i of initiatives) {
      const p = periodOf(i);
      if (p !== cur && p !== prev) continue;
      const g = groups.get(i.type) ?? { type: i.type, cur: 0, prev: 0, curTarget: 0, prevTarget: 0, curCount: 0, prevCount: 0 };
      if (p === cur) {
        g.cur += i.actualSavings; g.curTarget += i.targetSavings; g.curCount++;
      } else {
        g.prev += i.actualSavings; g.prevTarget += i.targetSavings; g.prevCount++;
      }
      groups.set(i.type, g);
    }
    return { current: cur, previous: prev, rows: Array.from(groups.values()) };
  }, [initiatives, mode]);

  const tot = rows.reduce(
    (t, r) => ({ cur: t.cur + r.cur, prev: t.prev + r.prev, curCount: t.curCount + r.curCount, prevCount: t.prevCount + r.prevCount }),
    { cur: 0, prev: 0, curCount: 0, prevCount: 0 },
  );
  const change = (a: number, b: number) => (b ? `${percentText(a - b, b, 1)}%` : '—');

  const exportCsv = () =>
    exportToCsv(
      `savings-${current.replace(' ', '-')}-vs-${previous.replace(' ', '-')}.csv`,
      rows.map((r) => ({
        type: r.type,
        [`${current} savings`]: r.cur,
        [`${current} target`]: r.curTarget,
        [`${current} initiatives`]: r.curCount,
        [`${previous} savings`]: r.prev,
        [`${previous} target`]: r.prevTarget,
        [`${previous} initiatives`]: r.prevCount,
        change: change(r.cur, r.prev),
      })),
    );

  return (
    <ModalWrapper
      isOpen={open}
      onClose={onClose}
      title={`Compare savings: ${current} vs ${previous}`}
      size="xl"
      footer={
        <div className="flex justify-end gap-2">
          <button
            onClick={exportCsv}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-1 px-4 py-2 border rounded-lg disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Export
          </button>
          <button onClick={onClose} className="px-4 py-2 bg-gray-100 rounded-lg">Close</button>
        </div>
      }
    >
      <div className="mb-3 flex gap-2 text-sm">
        <button
          onClick={() => setMode('year')}
          className={`px-3 py-1 rounded ${mode === 'year' ? 'bg-blue-600 text-white' : 'bg-gray-100'}`}
        >
          Year over year
        </button>
        <button
          onClick={() => setMode('quarter')}
          className={`px-3 py-1 rounded ${mode === 'quarter' ? 'bg-blue-600 text-white' : 'bg-gray-100'}`}
        >
          Quarter over quarter
        </button>
      </div>
      {rows.length === 0 ? (
        <p className="text-sm text-gray-500">
          No initiatives end (or start) in {current} or {previous}.
        </p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500">
              <th>Type</th><th>{current}</th><th>{previous}</th><th>Change</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.type} className="border-t">
                <td className="py-1 capitalize">{(r.type ?? '').replace(/-/g, ' ')}</td>
                <td className="py-1">{money(r.cur)} <span className="text-gray-500">({r.curCount})</span></td>
                <td className="py-1">{money(r.prev)} <span className="text-gray-500">({r.prevCount})</span></td>
                <td className="py-1">{change(r.cur, r.prev)}</td>
              </tr>
            ))}
            <tr className="border-t font-semibold">
              <td className="py-1">Total</td>
              <td className="py-1">{money(tot.cur)} ({tot.curCount})</td>
              <td className="py-1">{money(tot.prev)} ({tot.prevCount})</td>
              <td className="py-1">{change(tot.cur, tot.prev)}</td>
            </tr>
          </tbody>
        </table>
      )}
    </ModalWrapper>
  );
}
