'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { HrTalentService, type TalentRow } from '@/services/hr-talent.service';
import { useEmployees } from '@/components/hr/performance/PerformancePanels';

export const BOX_TONE: Record<string, string> = {
  Star: 'bg-green-600 text-white',
  'High potential': 'bg-green-100 text-green-900',
  'Rough diamond': 'bg-teal-100 text-teal-900',
  'High performer': 'bg-blue-100 text-blue-900',
  'Core player': 'bg-gray-100 text-gray-900',
  Inconsistent: 'bg-orange-100 text-orange-900',
  'Trusted professional': 'bg-indigo-100 text-indigo-900',
  Effective: 'bg-gray-100 text-gray-800',
  'Under-performer': 'bg-red-100 text-red-900',
  'Not reviewed': 'bg-gray-50 text-gray-600',
};

export const RULE_TEXT =
  'Performance = latest completed performance review (4+ high, 3+ medium, below 3 low); potential = HR assessment. Employees with no completed review are listed as not reviewed.';

export function useTalent() {
  const [rows, setRows] = useState<TalentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    HrTalentService.getTalent()
      .then((r) => setRows(Array.isArray(r) ? r : []))
      .catch((e) => {
        setRows([]);
        setError(e instanceof Error ? e.message : 'Failed to load the talent pool');
      })
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => reload(), [reload]);
  return { rows, loading, error, reload };
}

const field = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

/** Create or update an employee's potential assessment. */
export function AssessTalentDialog({ existing, onClose, onSaved }: { existing?: TalentRow | null; onClose: () => void; onSaved: () => void }) {
  const employees = useEmployees();
  const [f, setF] = useState({
    employeeId: existing?.employeeId ?? '',
    potential: existing?.potential ?? 'medium',
    strengths: (existing?.strengths ?? []).join('\n'),
    developmentAreas: (existing?.developmentAreas ?? []).join('\n'),
    careerAspirations: (existing?.careerAspirations ?? []).join('\n'),
    notes: existing?.notes ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    if (!f.employeeId) return setError('Choose an employee');
    setBusy(true);
    setError(null);
    try {
      await HrTalentService.assessTalent({
        employeeId: f.employeeId,
        potential: f.potential as 'low' | 'medium' | 'high',
        strengths: lines(f.strengths),
        developmentAreas: lines(f.developmentAreas),
        careerAspirations: lines(f.careerAspirations),
        notes: f.notes,
      });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-lg bg-white shadow-xl"
      >
        <div className="flex items-start justify-between border-b px-5 py-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">{existing ? 'Update assessment' : 'Assess potential'}</h2>
            <p className="text-sm text-gray-600">Performance comes from the employee&apos;s latest completed review.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-3 overflow-y-auto px-5 py-4">
          {error && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <label className="block text-sm font-medium text-gray-700">
            Employee
            <select value={f.employeeId} disabled={Boolean(existing)} onChange={(e) => setF({ ...f, employeeId: e.target.value })} className={field}>
              <option value="">Select an employee…</option>
              {existing && <option value={existing.employeeId}>{existing.name}</option>}
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} {e.code ? `(${e.code})` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Potential
            <select value={f.potential} onChange={(e) => setF({ ...f, potential: e.target.value as typeof f.potential })} className={field}>
              <option value="high">High: can move up two levels</option>
              <option value="medium">Medium: can move up one level</option>
              <option value="low">Low: best in the current role</option>
            </select>
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Strengths
            <textarea rows={2} value={f.strengths} onChange={(e) => setF({ ...f, strengths: e.target.value })} className={field} placeholder="One per line" />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Development areas
            <textarea rows={2} value={f.developmentAreas} onChange={(e) => setF({ ...f, developmentAreas: e.target.value })} className={field} placeholder="One per line" />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Career aspirations
            <textarea rows={2} value={f.careerAspirations} onChange={(e) => setF({ ...f, careerAspirations: e.target.value })} className={field} placeholder="One per line" />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Notes
            <textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className={field} />
          </label>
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

export function TalentState({ loading, error, empty, onAssess }: { loading: boolean; error: string | null; empty: boolean; onAssess: () => void }) {
  if (loading) return <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-700">Loading…</div>;
  if (error) return <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>;
  if (empty)
    return (
      <div className="mb-3 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-700">
        Nobody has been assessed yet.{' '}
        <button type="button" onClick={onAssess} className="font-medium text-teal-700 hover:underline">
          Assess an employee&apos;s potential
        </button>{' '}
        to build the talent pool.
      </div>
    );
  return null;
}
