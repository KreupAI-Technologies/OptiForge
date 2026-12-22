'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CheckCircle, Clock, Target, TrendingUp, X } from 'lucide-react';
import { GoalScope, GoalView, HrPerformanceService } from '@/services/hr-performance.service';
import { useEmployees } from './PerformancePanels';

export const HEALTH_LABEL: Record<GoalView['health'], string> = {
  on_track: 'On track',
  at_risk: 'At risk',
  overdue: 'Overdue',
  completed: 'Completed',
  draft: 'Draft',
  cancelled: 'Cancelled',
};

export const HEALTH_TONE: Record<GoalView['health'], string> = {
  on_track: 'bg-green-100 text-green-800',
  at_risk: 'bg-yellow-100 text-yellow-800',
  overdue: 'bg-red-100 text-red-800',
  completed: 'bg-blue-100 text-blue-800',
  draft: 'bg-gray-100 text-gray-700',
  cancelled: 'bg-gray-100 text-gray-500',
};

const LEVEL_LABEL: Record<GoalView['level'], string> = { individual: 'Individual', team: 'Team', department: 'Department' };
const PRIORITY_TONE: Record<string, string> = {
  high: 'bg-red-100 text-red-800',
  medium: 'bg-yellow-100 text-yellow-800',
  low: 'bg-green-100 text-green-800',
};

const errText = (e: unknown, f: string) => (e instanceof Error ? e.message : f);
const barTone = (p: number) => (p >= 80 ? 'bg-green-500' : p >= 50 ? 'bg-yellow-500' : 'bg-red-500');

export function useGoals(scope: GoalScope) {
  const [goals, setGoals] = useState<GoalView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    HrPerformanceService.goals(scope)
      .then(setGoals)
      .catch((e) => {
        setGoals([]);
        setError(errText(e, 'Failed to load goals'));
      })
      .finally(() => setLoading(false));
  }, [scope]);
  useEffect(() => reload(), [reload]);
  return { goals, loading, error, reload };
}

function ProgressDialog({ goal, onClose, onSaved }: { goal: GoalView; onClose: () => void; onSaved: () => void }) {
  const [progress, setProgress] = useState(String(goal.progress));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    const p = Number(progress);
    if (!Number.isInteger(p) || p < 0 || p > 100) {
      setError('Progress is a whole number from 0 to 100');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await HrPerformanceService.goalProgress(goal.id, { progress: p, note: note.trim() || undefined });
      onSaved();
    } catch (e) {
      setError(errText(e, 'Failed to update progress'));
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
        className="w-full max-w-md rounded-lg bg-white shadow-xl"
      >
        <div className="flex items-start justify-between border-b px-5 py-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">Update progress</h2>
            <p className="text-sm text-gray-600">{goal.title}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-700">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="space-y-3 px-5 py-4">
          {error && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <label className="block text-sm font-medium text-gray-700">
            Progress (%)
            <input type="number" min={0} max={100} step={1} value={progress} onChange={(e) => setProgress(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Note {Number(progress) < goal.progress && <span className="text-red-600">(required when progress goes down)</span>}
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
          </label>
          <p className="text-xs text-gray-500">{goal.updates} earlier update{goal.updates === 1 ? '' : 's'}. 100% marks the goal completed.</p>
        </div>
        <div className="flex justify-end gap-2 border-t px-5 py-3">
          <button type="button" onClick={onClose} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
            Cancel
          </button>
          <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}

/**
 * Goals in one scope (mine / team / department / all) with derived health and
 * a progress update action. Health rules live in the backend (goal-view.ts).
 */
export function GoalsBoard({ scope, title, subtitle, emptyText, hideSetLink }: { scope: GoalScope; title: string; subtitle: string; emptyText: string; hideSetLink?: boolean }) {
  const { goals, loading, error, reload } = useGoals(scope);
  const [health, setHealth] = useState<'all' | GoalView['health']>('all');
  const [editing, setEditing] = useState<GoalView | null>(null);

  const shown = useMemo(() => (health === 'all' ? goals : goals.filter((g) => g.health === health)), [goals, health]);
  const count = (h: GoalView['health']) => goals.filter((g) => g.health === h).length;
  const live = goals.filter((g) => g.health !== 'cancelled' && g.health !== 'draft');
  const avgProgress = live.length ? Math.round(live.reduce((s, g) => s + (Number(g.progress) || 0), 0) / (live.length || 1)) : 0;
  const showOwner = scope !== 'mine';

  return (
    <div className="w-full space-y-4 px-3 py-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          <p className="mt-1 text-sm text-gray-600">{subtitle}</p>
        </div>
        {!hideSetLink && (
          <Link href="/hr/performance/goals/set" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700">
            Set a goal
          </Link>
        )}
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {[
          { label: 'Goals', value: goals.length, icon: Target, tone: 'text-blue-600' },
          { label: 'On track', value: count('on_track'), icon: TrendingUp, tone: 'text-green-600' },
          { label: 'At risk / overdue', value: count('at_risk') + count('overdue'), icon: AlertTriangle, tone: 'text-yellow-600' },
          { label: 'Completed', value: count('completed'), icon: CheckCircle, tone: 'text-blue-600' },
          { label: 'Avg. progress', value: `${avgProgress}%`, icon: Clock, tone: 'text-purple-600' },
        ].map((c) => (
          <div key={c.label} className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">{c.label}</p>
                <p className="text-2xl font-bold text-gray-900">{c.value}</p>
              </div>
              <c.icon className={`h-8 w-8 ${c.tone}`} />
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {(['all', 'on_track', 'at_risk', 'overdue', 'completed', 'draft'] as const).map((h) => (
          <button
            key={h}
            type="button"
            onClick={() => setHealth(h)}
            className={`rounded-full px-3 py-1 text-sm ${health === h ? 'bg-blue-600 text-white' : 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`}
          >
            {h === 'all' ? 'All' : HEALTH_LABEL[h]}
          </button>
        ))}
        <span className="text-xs text-gray-500">At risk = progress trails the time elapsed by more than 25 points.</span>
      </div>

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-700">
            <tr>
              <th className="px-4 py-3">Goal</th>
              {showOwner && <th className="px-4 py-3">Owner</th>}
              <th className="px-4 py-3">Level</th>
              <th className="px-4 py-3">Priority</th>
              <th className="px-4 py-3">Due</th>
              <th className="px-4 py-3">Weight</th>
              <th className="px-4 py-3">Progress</th>
              <th className="px-4 py-3">Health</th>
              <th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-center text-gray-500">Loading…</td>
              </tr>
            )}
            {!loading && shown.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-6 text-center text-gray-500">{goals.length ? 'No goals match this filter.' : emptyText}</td>
              </tr>
            )}
            {!loading &&
              shown.map((g) => (
                <tr key={g.id} className="border-t border-gray-100 align-top hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-gray-900">{g.title}</div>
                    {g.description && <div className="text-xs text-gray-500">{g.description}</div>}
                    {g.target && <div className="text-xs text-gray-500">Target: {g.target}</div>}
                  </td>
                  {showOwner && (
                    <td className="px-4 py-3 text-gray-700">
                      {g.owner ?? 'Unassigned'}
                      {g.department && <div className="text-xs text-gray-500">{g.department}</div>}
                    </td>
                  )}
                  <td className="px-4 py-3 text-gray-700">{LEVEL_LABEL[g.level]}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-1 text-xs font-semibold ${PRIORITY_TONE[g.priority] ?? 'bg-gray-100 text-gray-700'}`}>{g.priority}</span>
                  </td>
                  <td className="px-4 py-3 text-gray-700">{g.dueDate ?? '—'}</td>
                  <td className="px-4 py-3 text-gray-700">{g.weight !== null ? `${g.weight}%` : '—'}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 rounded-full bg-gray-200">
                        <div className={`h-2 rounded-full ${barTone(g.progress)}`} style={{ width: `${g.progress}%` }} />
                      </div>
                      <span className="text-gray-700">{g.progress}%</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-1 text-xs font-semibold ${HEALTH_TONE[g.health]}`}>{HEALTH_LABEL[g.health]}</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {g.health !== 'completed' && g.health !== 'cancelled' && (
                      <button type="button" onClick={() => setEditing(g)} className="text-sm font-medium text-blue-600 hover:text-blue-800">
                        Update progress
                      </button>
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <ProgressDialog
          goal={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            reload();
          }}
        />
      )}
    </div>
  );
}

const field = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';
const todayIso = () => new Date().toISOString().slice(0, 10);

/** Sets a goal in the shape the performance module reads (owner, level, due date, weight, target). */
export function GoalSetForm({ onSaved }: { onSaved: () => void }) {
  const employees = useEmployees();
  const { goals: existing } = useGoals('all');
  const blank = { title: '', description: '', recordType: 'my-goal', ownerId: '', parentGoalId: '', startDate: todayIso(), dueDate: '', weight: '20', target: '', priority: 'medium' };
  const [f, setF] = useState(blank);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const save = async (status: 'draft' | 'not_started') => {
    setError(null);
    setSaved(null);
    if (!f.title.trim()) return setError('Name the goal');
    if (!f.ownerId) return setError('Choose who owns the goal');
    if (status !== 'draft' && !f.dueDate) return setError('Set a due date before submitting');
    if (f.dueDate && f.dueDate < f.startDate) return setError('The due date is before the start date');
    const w = Number(f.weight);
    if (!(w > 0 && w <= 100)) return setError('Weight must be between 1 and 100');
    const owner = employees.find((e) => e.id === f.ownerId);
    setBusy(true);
    try {
      await HrPerformanceService.createRecord({
        recordType: f.recordType,
        title: (f.title ?? '').trim(),
        status,
        data: {
          description: (f.description ?? '').trim(),
          owner: owner?.name,
          employeeId: owner?.id,
          employeeCode: owner?.code,
          department: owner?.department,
          startDate: f.startDate,
          dueDate: f.dueDate || null,
          weight: w,
          target: (f.target ?? '').trim(),
          priority: f.priority,
          parentGoalId: f.parentGoalId || null,
          progress: 0,
        },
      });
      setSaved(status === 'draft' ? 'Goal saved as a draft.' : 'Goal set.');
      setF(blank);
      onSaved();
    } catch (e) {
      setError(errText(e, 'Failed to save the goal'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save('not_started');
      }}
      className="space-y-3 rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
    >
      <h2 className="text-lg font-semibold text-gray-900">New goal</h2>
      {error && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {saved && <div className="rounded border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{saved}</div>}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <label className="block text-sm font-medium text-gray-700 md:col-span-2">
          Goal
          <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={field} placeholder="e.g. Cut scrap on line 2 by 10%" />
        </label>
        <label className="block text-sm font-medium text-gray-700 md:col-span-2">
          Description
          <textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} rows={2} className={field} />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Level
          <select value={f.recordType} onChange={(e) => setF({ ...f, recordType: e.target.value })} className={field}>
            <option value="my-goal">Individual</option>
            <option value="team-goal">Team</option>
            <option value="department-goal">Department</option>
          </select>
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Owner
          <select value={f.ownerId} onChange={(e) => setF({ ...f, ownerId: e.target.value })} className={field}>
            <option value="">Select an employee…</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name} {e.code ? `(${e.code})` : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-gray-700 md:col-span-2">
          Supports (parent goal, optional)
          <select value={f.parentGoalId} onChange={(e) => setF({ ...f, parentGoalId: e.target.value })} className={field}>
            <option value="">None</option>
            {existing
              .filter((g) => g.health !== 'cancelled')
              .map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title} ({LEVEL_LABEL[g.level]}{g.owner ? `, ${g.owner}` : ''})
                </option>
              ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Start date
          <input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} className={field} />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Due date
          <input type="date" min={f.startDate} value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} className={field} />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Measure / target
          <input value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} className={field} placeholder="e.g. scrap < 2%" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-medium text-gray-700">
            Weight (%)
            <input type="number" min={1} max={100} value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} className={field} />
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Priority
            <select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })} className={field}>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </label>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" disabled={busy} onClick={() => void save('draft')} className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">
          Save draft
        </button>
        <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">
          {busy ? 'Saving…' : 'Set goal'}
        </button>
      </div>
    </form>
  );
}
