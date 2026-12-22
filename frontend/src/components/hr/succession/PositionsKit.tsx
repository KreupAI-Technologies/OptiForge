'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { X } from 'lucide-react';
import { HrTalentService, type SuccessionPosition, type SuccessorEntry } from '@/services/hr-talent.service';

export const READINESS_LABEL: Record<string, string> = {
  ready_now: 'Ready now',
  '1_year': '1 year',
  '2_3_years': '2-3 years',
  '3_5_years': '3-5 years',
};
export const READINESS_TONE: Record<string, string> = {
  ready_now: 'bg-green-100 text-green-800',
  '1_year': 'bg-teal-100 text-teal-800',
  '2_3_years': 'bg-yellow-100 text-yellow-800',
  '3_5_years': 'bg-gray-100 text-gray-700',
};
export const LEVEL_TONE: Record<string, string> = {
  critical: 'bg-red-100 text-red-800',
  high: 'bg-orange-100 text-orange-800',
  medium: 'bg-yellow-100 text-yellow-800',
  low: 'bg-green-100 text-green-800',
  unspecified: 'bg-gray-100 text-gray-600',
};
export const STATUS_LABEL: Record<SuccessionPosition['status'], string> = {
  no_successor: 'No successor',
  covered: 'Covered (ready now)',
  on_track: 'On track (within a year)',
  developing: 'Developing (2+ years)',
};
export const STATUS_TONE: Record<SuccessionPosition['status'], string> = {
  no_successor: 'bg-red-100 text-red-800',
  covered: 'bg-green-100 text-green-800',
  on_track: 'bg-teal-100 text-teal-800',
  developing: 'bg-yellow-100 text-yellow-800',
};

export const label = (s: string | null | undefined) => (s ? s.replace(/_/g, ' ') : '—');

export function usePositions() {
  const [rows, setRows] = useState<SuccessionPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    HrTalentService.getSuccessionPositions()
      .then((r) => setRows(Array.isArray(r) ? r : []))
      .catch((e) => {
        setRows([]);
        setError(e instanceof Error ? e.message : 'Failed to load succession plans');
      })
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => reload(), [reload]);
  return { rows, loading, error, reload };
}

export function PageState({ loading, error, empty }: { loading: boolean; error: string | null; empty: boolean }) {
  if (loading) return <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-700">Loading…</div>;
  if (error) return <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>;
  if (empty)
    return (
      <div className="mb-3 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700">
        No succession plans yet.{' '}
        <Link href="/hr/succession/plans/create" className="font-medium text-teal-700 hover:underline">
          Create a succession plan
        </Link>{' '}
        for each critical position.
      </div>
    );
  return null;
}

export type FieldSpec =
  | { key: string; label: string; kind: 'select'; options: Array<[string, string]> }
  | { key: string; label: string; kind: 'text' | 'date' | 'number' | 'list' };

function Shell({ title, subtitle, onClose, onSave, busy, error, children }: { title: string; subtitle?: string; onClose: () => void; onSave: () => void; busy: boolean; error: string | null; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-lg bg-white shadow-xl"
      >
        <div className="flex items-start justify-between border-b px-5 py-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
            {subtitle && <p className="text-sm text-gray-600">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-3 overflow-y-auto px-5 py-4">
          {error && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          {children}
        </div>
        <div className="flex justify-end gap-2 border-t px-5 py-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700 disabled:opacity-50">
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}

const field = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';

/** Edits plan fields through PATCH hr/succession-plans/:id/plan. Lists are one item per line. */
export function PlanFieldsDialog({
  title,
  position,
  fields,
  initial,
  onClose,
  onSaved,
}: {
  title: string;
  position: SuccessionPosition;
  fields: FieldSpec[];
  initial: Record<string, unknown>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.key, Array.isArray(initial[f.key]) ? (initial[f.key] as string[]).join('\n') : initial[f.key] == null ? '' : String(initial[f.key])])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    const patch: Record<string, unknown> = {};
    for (const f of fields) {
      const v = values[f.key];
      if (f.kind === 'list') patch[f.key] = v.split('\n').map((x) => x.trim()).filter(Boolean);
      else if (f.kind === 'number') patch[f.key] = v === '' ? null : Number(v);
      else patch[f.key] = v === '' ? null : v;
    }
    try {
      await HrTalentService.patchSuccessionPlan(position.id, patch);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={title} subtitle={`${position.positionTitle} · ${position.department}`} onClose={onClose} onSave={() => void save()} busy={busy} error={error}>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {fields.map((f) => (
          <label key={f.key} className={`block text-sm font-medium text-gray-700 ${f.kind === 'list' ? 'md:col-span-2' : ''}`}>
            {f.label}
            {f.kind === 'select' ? (
              <select value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} className={field}>
                <option value="">Not set</option>
                {(f.options ?? []).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            ) : f.kind === 'list' ? (
              <textarea value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} rows={3} className={field} placeholder="One per line" />
            ) : (
              <input type={f.kind === 'number' ? 'number' : f.kind === 'date' ? 'date' : 'text'} value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} className={field} />
            )}
          </label>
        ))}
      </div>
    </Shell>
  );
}

/** Edits a plan's successors (name, code, readiness, flight risk) and development needs. */
export function SuccessorsDialog({ position, onClose, onSaved }: { position: SuccessionPosition; onClose: () => void; onSaved: () => void }) {
  const [list, setList] = useState<SuccessorEntry[]>((position.successors ?? []).map((s) => ({ ...s })));
  const [needs, setNeeds] = useState((position.developmentNeeds ?? []).join('\n'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = (i: number, patch: Partial<SuccessorEntry>) => setList(list.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await HrTalentService.patchSuccessionPlan(position.id, {
        successors: list.map((s) => ({ employeeName: s.employeeName, employeeCode: s.employeeCode, readiness: s.readiness, risk: s.risk })),
        developmentNeeds: needs.split('\n').map((x) => x.trim()).filter(Boolean),
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title="Successors" subtitle={`${position.positionTitle} · held by ${position.currentHolder || '—'}`} onClose={onClose} onSave={() => void save()} busy={busy} error={error}>
      <p className="text-xs text-gray-500">Listed in priority order. Readiness drives the plan&apos;s status, coverage and risk.</p>
      {list.map((s, i) => (
        <div key={i} className="grid grid-cols-12 items-end gap-2">
          <label className="col-span-4 text-xs text-gray-600">
            Name
            <input value={s.employeeName} onChange={(e) => update(i, { employeeName: e.target.value })} className={field} required />
          </label>
          <label className="col-span-2 text-xs text-gray-600">
            Code
            <input value={s.employeeCode} onChange={(e) => update(i, { employeeCode: e.target.value })} className={field} />
          </label>
          <label className="col-span-3 text-xs text-gray-600">
            Readiness
            <select value={s.readiness} onChange={(e) => update(i, { readiness: e.target.value as SuccessorEntry['readiness'] })} className={field}>
              {Object.entries(READINESS_LABEL).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <label className="col-span-2 text-xs text-gray-600">
            Flight risk
            <select value={s.risk} onChange={(e) => update(i, { risk: e.target.value as SuccessorEntry['risk'] })} className={field}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          <button type="button" onClick={() => setList(list.filter((_, j) => j !== i))} className="col-span-1 pb-2 text-sm text-red-600 hover:text-red-800">
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setList([...list, { employeeName: '', employeeCode: '', readiness: '1_year', risk: 'low', priority: list.length + 1 }])}
        className="text-sm font-medium text-teal-700 hover:underline"
      >
        + Add successor
      </button>
      <label className="block text-sm font-medium text-gray-700">
        Development needs
        <textarea value={needs} onChange={(e) => setNeeds(e.target.value)} rows={3} className={field} placeholder="One per line" />
      </label>
    </Shell>
  );
}
