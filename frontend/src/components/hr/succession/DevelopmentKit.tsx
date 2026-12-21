'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  HrDevelopmentService,
  type ActivityStatus,
  type ActivityType,
  type DevelopmentPlan,
  type DevelopmentSummary,
} from '@/services/hr-development.service';
import { HrTalentService, type SuccessionPosition } from '@/services/hr-talent.service';
import { useEmployees } from '@/components/hr/performance/PerformancePanels';

export const PLAN_STATUS_LABEL: Record<DevelopmentPlan['status'], string> = {
  not_started: 'Not started',
  on_track: 'On track',
  at_risk: 'At risk',
  completed: 'Completed',
  cancelled: 'Cancelled',
};
export const PLAN_STATUS_TONE: Record<DevelopmentPlan['status'], string> = {
  not_started: 'bg-gray-100 text-gray-700',
  on_track: 'bg-green-100 text-green-800',
  at_risk: 'bg-red-100 text-red-800',
  completed: 'bg-blue-100 text-blue-800',
  cancelled: 'bg-gray-100 text-gray-500',
};
export const ACTIVITY_TYPE_LABEL: Record<ActivityType, string> = {
  training: 'Training',
  course: 'Course',
  mentoring: 'Mentoring',
  project: 'Stretch project',
  certification: 'Certification',
  job_rotation: 'Job rotation',
  workshop: 'Workshop',
  leadership_program: 'Leadership program',
};
export const ACTIVITY_STATUS_LABEL: Record<ActivityStatus, string> = {
  planned: 'Planned',
  in_progress: 'In progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};
export const STATUS_RULE =
  'Progress = completed activities out of all activities not cancelled. At risk = an open activity is past its end date, or the target date passed with work open.';

export const money = (n: number) => (n ? n.toLocaleString(undefined, { maximumFractionDigits: 0 }) : '0');
export const fmtDay = (d: string | null | undefined) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString() : '—');

const EMPTY_SUMMARY: DevelopmentSummary = { total: 0, active: 0, onTrack: 0, atRisk: 0, notStarted: 0, completed: 0, avgProgress: 0, budget: 0, spent: 0 };

export function useDevelopmentPlans() {
  const [plans, setPlans] = useState<DevelopmentPlan[]>([]);
  const [summary, setSummary] = useState<DevelopmentSummary>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => {
    setLoading(true);
    setError(null);
    HrDevelopmentService.list()
      .then((r) => {
        setPlans(Array.isArray(r?.plans) ? r.plans : []);
        setSummary(r?.summary ?? EMPTY_SUMMARY);
      })
      .catch((e) => {
        setPlans([]);
        setError(e instanceof Error ? e.message : 'Failed to load development plans');
      })
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => reload(), [reload]);
  return { plans, summary, loading, error, reload };
}

const field = 'mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm';
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

export function Shell({
  title,
  subtitle,
  onClose,
  onSubmit,
  busy,
  error,
  submitLabel = 'Save',
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  onSubmit: () => void;
  busy: boolean;
  error: string | null;
  submitLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-lg bg-white shadow-xl"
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
            {busy ? 'Saving…' : submitLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

function useRun() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>, done: () => void) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      done();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The action failed');
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

const gapsToText = (p?: DevelopmentPlan | null) => (p?.skillGaps ?? []).map((g) => `${g.skill} | ${g.currentLevel} | ${g.requiredLevel}`).join('\n');
function parseGaps(s: string): Array<{ skill: string; currentLevel: number; requiredLevel: number }> {
  return lines(s).map((l) => {
    const [skill, cur, req] = l.split('|').map((x) => x.trim());
    const currentLevel = Number(cur);
    const requiredLevel = Number(req);
    if (!skill || !Number.isInteger(currentLevel) || !Number.isInteger(requiredLevel) || currentLevel < 0 || requiredLevel < 1 || currentLevel > 5 || requiredLevel > 5)
      throw new Error(`Skill gap "${l}": use "Skill | current 0-5 | required 1-5"`);
    return { skill, currentLevel, requiredLevel };
  });
}

/** Create a plan for an employee, or edit an open plan's header. */
export function PlanDialog({
  existing,
  presetEmployeeCode,
  presetSuccessionPlanId,
  onClose,
  onSaved,
}: {
  existing?: DevelopmentPlan | null;
  presetEmployeeCode?: string;
  presetSuccessionPlanId?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const employees = useEmployees();
  const [positions, setPositions] = useState<SuccessionPosition[]>([]);
  useEffect(() => {
    HrTalentService.getSuccessionPositions()
      .then((r) => setPositions(Array.isArray(r) ? r : []))
      .catch(() => setPositions([]));
  }, []);
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({
    employeeId: existing?.employeeId ?? '',
    successionPlanId: existing?.successionPlanId ?? presetSuccessionPlanId ?? '',
    targetRole: existing?.targetRole ?? '',
    startDate: existing?.startDate ?? today,
    targetDate: existing?.targetDate ?? '',
    mentorEmployeeId: existing?.mentorEmployeeId ?? '',
    budget: existing ? String(existing.budget || '') : '',
    objectives: (existing?.objectives ?? []).join('\n'),
    skillGaps: gapsToText(existing),
  });
  useEffect(() => {
    if (!existing && presetEmployeeCode && !f.employeeId) {
      const match = employees.find((e) => e.code === presetEmployeeCode);
      if (match) setF((prev) => ({ ...prev, employeeId: match.id }));
    }
  }, [employees, existing, presetEmployeeCode, f.employeeId]);
  const { busy, error, setError, run } = useRun();
  const save = () => {
    if (!existing && !f.employeeId) return setError('Choose an employee');
    if (!f.startDate || !f.targetDate) return setError('Start and target dates are required');
    let skillGaps;
    try {
      skillGaps = parseGaps(f.skillGaps);
    } catch (e) {
      return setError(e instanceof Error ? e.message : 'Invalid skill gaps');
    }
    const body = {
      targetRole: f.targetRole || undefined,
      successionPlanId: f.successionPlanId || undefined,
      startDate: f.startDate,
      targetDate: f.targetDate,
      mentorEmployeeId: f.mentorEmployeeId || undefined,
      budget: f.budget ? Number(f.budget) : 0,
      objectives: lines(f.objectives),
      skillGaps,
    };
    void run(() => (existing ? HrDevelopmentService.update(existing.id, body) : HrDevelopmentService.create({ ...body, employeeId: f.employeeId })), onSaved);
  };
  return (
    <Shell
      title={existing ? `Edit plan: ${existing.employeeName}` : 'New development plan'}
      subtitle="One active plan per employee. Add activities after creating it."
      onClose={onClose}
      onSubmit={save}
      busy={busy}
      error={error}
    >
      <label className="block text-sm font-medium text-gray-700">
        Employee
        <select value={f.employeeId} disabled={Boolean(existing)} onChange={(e) => setF({ ...f, employeeId: e.target.value })} className={field}>
          <option value="">Select an employee…</option>
          {existing && <option value={existing.employeeId}>{existing.employeeName}</option>}
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name} {e.code ? `(${e.code})` : ''}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium text-gray-700">
        Succession plan (optional)
        <select value={f.successionPlanId} onChange={(e) => setF({ ...f, successionPlanId: e.target.value })} className={field}>
          <option value="">Not linked</option>
          {positions.map((p) => (
            <option key={p.id} value={p.id}>
              {p.positionTitle} {p.department ? `· ${p.department}` : ''}
            </option>
          ))}
        </select>
      </label>
      <label className="block text-sm font-medium text-gray-700">
        Target role {f.successionPlanId ? '(taken from the succession plan when blank)' : ''}
        <input value={f.targetRole} onChange={(e) => setF({ ...f, targetRole: e.target.value })} className={field} />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium text-gray-700">
          Start date
          <input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} className={field} />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Target date
          <input type="date" value={f.targetDate} onChange={(e) => setF({ ...f, targetDate: e.target.value })} className={field} />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-medium text-gray-700">
          Mentor
          <select value={f.mentorEmployeeId} onChange={(e) => setF({ ...f, mentorEmployeeId: e.target.value })} className={field}>
            <option value="">None</option>
            {employees
              .filter((e) => e.id !== f.employeeId)
              .map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
          </select>
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Budget
          <input type="number" min={0} value={f.budget} onChange={(e) => setF({ ...f, budget: e.target.value })} className={field} />
        </label>
      </div>
      <label className="block text-sm font-medium text-gray-700">
        Objectives
        <textarea rows={2} value={f.objectives} onChange={(e) => setF({ ...f, objectives: e.target.value })} className={field} placeholder="One per line" />
      </label>
      <label className="block text-sm font-medium text-gray-700">
        Skill gaps
        <textarea
          rows={3}
          value={f.skillGaps}
          onChange={(e) => setF({ ...f, skillGaps: e.target.value })}
          className={`${field} font-mono`}
          placeholder={'Skill | current level 0-5 | required level 1-5\nBudgeting | 2 | 4'}
        />
      </label>
    </Shell>
  );
}

export const HOST_LABEL: Partial<Record<ActivityType, string>> = {
  mentoring: 'Mentor',
  job_rotation: 'Host department / role',
  leadership_program: 'Provider',
  training: 'Provider',
  course: 'Provider',
  certification: 'Certifying body',
  workshop: 'Provider',
  project: 'Project sponsor',
};

/**
 * Add an activity. With `plan` it goes on that plan; otherwise the user picks
 * one of the active plans. With `fixedType` the type is not offered.
 */
export function ActivityDialog({
  plan,
  plans,
  fixedType,
  onClose,
  onSaved,
}: {
  plan?: DevelopmentPlan;
  plans?: DevelopmentPlan[];
  fixedType?: ActivityType;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [planId, setPlanId] = useState(plan?.id ?? '');
  const target = plan ?? plans?.find((p) => p.id === planId) ?? null;
  const [f, setF] = useState({ title: '', type: (fixedType ?? 'training') as ActivityType, host: '', startDate: '', endDate: '', cost: '', notes: '' });
  const { busy, error, setError, run } = useRun();
  const save = () => {
    if (!target) return setError('Choose an employee with an active development plan');
    if (!f.title.trim()) return setError('Give the activity a title');
    void run(
      () =>
        HrDevelopmentService.addActivity(target.id, {
          title: f.title,
          type: f.type,
          host: f.host || undefined,
          startDate: f.startDate || undefined,
          endDate: f.endDate || undefined,
          cost: f.cost ? Number(f.cost) : 0,
          notes: f.notes || undefined,
        }),
      onSaved,
    );
  };
  const open = (plans ?? []).filter((p) => p.state === 'active');
  return (
    <Shell
      title={fixedType ? `Add ${ACTIVITY_TYPE_LABEL[fixedType].toLowerCase()}` : 'Add activity'}
      subtitle={plan ? plan.employeeName : 'Recorded as an activity on the employee\'s development plan.'}
      onClose={onClose}
      onSubmit={save}
      busy={busy}
      error={error}
      submitLabel="Add"
    >
      {!plan && (
        <label className="block text-sm font-medium text-gray-700">
          Employee
          <select value={planId} onChange={(e) => setPlanId(e.target.value)} className={field}>
            <option value="">Select an employee…</option>
            {open.map((p) => (
              <option key={p.id} value={p.id}>
                {p.employeeName} {p.employeeCode ? `(${p.employeeCode})` : ''}
              </option>
            ))}
          </select>
          {open.length === 0 && <span className="mt-1 block text-xs text-amber-700">No active development plans: create one under Talent → Development first.</span>}
        </label>
      )}
      <label className="block text-sm font-medium text-gray-700">
        Title
        <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={field} />
      </label>
      {!fixedType && (
        <label className="block text-sm font-medium text-gray-700">
          Type
          <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as ActivityType })} className={field}>
            {Object.entries(ACTIVITY_TYPE_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="block text-sm font-medium text-gray-700">
        {HOST_LABEL[f.type] ?? 'Provider'}
        <input
          value={f.host}
          onChange={(e) => setF({ ...f, host: e.target.value })}
          className={field}
          placeholder={f.type === 'mentoring' && target?.mentorName ? `Blank = plan mentor (${target.mentorName})` : ''}
        />
      </label>
      <div className="grid grid-cols-3 gap-3">
        <label className="block text-sm font-medium text-gray-700">
          Start
          <input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} className={field} />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          End
          <input type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} className={field} />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Cost
          <input type="number" min={0} value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} className={field} />
        </label>
      </div>
      <label className="block text-sm font-medium text-gray-700">
        Notes
        <textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className={field} />
      </label>
    </Shell>
  );
}

/** Complete or cancel a plan. */
export function ClosePlanDialog({ plan, onClose, onSaved }: { plan: DevelopmentPlan; onClose: () => void; onSaved: () => void }) {
  const [outcome, setOutcome] = useState<'completed' | 'cancelled'>('completed');
  const [note, setNote] = useState('');
  const { busy, error, run } = useRun();
  return (
    <Shell
      title="Close plan"
      subtitle={`${plan.employeeName}: ${plan.completedActivities} of ${plan.totalActivities} activities done`}
      onClose={onClose}
      onSubmit={() => void run(() => HrDevelopmentService.close(plan.id, outcome, note || undefined), onSaved)}
      busy={busy}
      error={error}
      submitLabel="Close plan"
    >
      <label className="block text-sm font-medium text-gray-700">
        Outcome
        <select value={outcome} onChange={(e) => setOutcome(e.target.value as 'completed' | 'cancelled')} className={field}>
          <option value="completed">Completed (all activities must be completed or cancelled)</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </label>
      <label className="block text-sm font-medium text-gray-700">
        Note
        <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={field} />
      </label>
    </Shell>
  );
}

/** Inline status change for one activity. */
export function ActivityStatusSelect({ planId, disabled, activityId, status, onChanged }: { planId: string; disabled?: boolean; activityId: string; status: ActivityStatus; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const change = async (next: ActivityStatus) => {
    setBusy(true);
    setError(null);
    try {
      await HrDevelopmentService.updateActivity(planId, activityId, { status: next });
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex items-center gap-2">
      <select
        value={status}
        disabled={busy || disabled}
        onChange={(e) => void change(e.target.value as ActivityStatus)}
        className="rounded border border-gray-300 px-2 py-1 text-xs"
        aria-label="Activity status"
      >
        {Object.entries(ACTIVITY_STATUS_LABEL).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      {error && <span className="text-xs text-red-600">{error}</span>}
    </span>
  );
}
