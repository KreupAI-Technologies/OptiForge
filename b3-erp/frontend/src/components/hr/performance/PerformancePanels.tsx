'use client';

import React, { useEffect, useState } from 'react';
import { Award, CheckCircle, Plus, Search, Send, Star, ThumbsUp, X } from 'lucide-react';
import apiClient from '@/lib/api-client';
import {
  FeedbackItem,
  FeedbackType,
  GoalRecord,
  HrPerformanceService,
  KpiRow,
  num,
  PipRow,
  RecognitionRow,
  ReviewCycleRow,
  ReviewRow,
} from '@/services/hr-performance.service';

const input = 'w-full bg-gray-700 text-white rounded-lg px-3 py-2 border border-gray-600 text-sm';
const label = 'block text-sm text-gray-400 mb-1';
const today = () => new Date().toISOString().slice(0, 10);
const errText = (e: unknown, f: string) => (e instanceof Error ? e.message : f);
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

export function Dialog({
  title,
  subtitle,
  onClose,
  onSubmit,
  submitLabel,
  busy,
  error,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  onSubmit?: () => void;
  submitLabel?: string;
  busy?: boolean;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit?.();
        }}
        className="bg-gray-800 rounded-lg border border-gray-700 shadow-xl max-w-lg w-full max-h-[85vh] flex flex-col"
      >
        <div className="flex items-start justify-between px-5 pt-4">
          <div>
            <h2 className="text-lg font-semibold text-white">{title}</h2>
            {subtitle && <p className="text-sm text-gray-400">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="px-5 py-3 space-y-3 overflow-y-auto">{children}</div>
        <div className="px-5 pb-4 space-y-2">
          {error && <div className="rounded-lg border border-red-900 bg-red-900/30 px-4 py-2 text-sm text-red-300">{error}</div>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-600 text-gray-300 rounded-lg hover:bg-gray-700 text-sm">Close</button>
            {onSubmit && (
              <button type="submit" disabled={busy} className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm disabled:opacity-50">
                {busy ? 'Saving…' : submitLabel}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}

function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>, fallback = 'The action failed') => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(errText(e, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

const tone = (s?: string | null) => {
  const v = String(s ?? '').toLowerCase();
  if (['completed', 'active', 'passed', 'achieved'].includes(v)) return 'bg-green-900 text-green-300';
  if (['in_progress', 'self assessment', 'manager review', 'hr review', 'extended', 'draft'].includes(v)) return 'bg-yellow-900 text-yellow-300';
  if (['failed', 'terminated', 'cancelled'].includes(v)) return 'bg-red-900 text-red-300';
  return 'bg-gray-700 text-gray-300';
};

export function Pill({ status }: { status?: string | null }) {
  return <span className={`px-2 py-0.5 rounded text-xs ${tone(status)}`}>{String(status ?? '-').replace('_', ' ')}</span>;
}

function Empty({ text }: { text: string }) {
  return <div className="bg-gray-800 rounded-lg p-8 border border-gray-700 text-center text-gray-400 text-sm">{text}</div>;
}

function Banner({ error }: { error: string | null }) {
  return error ? <div className="rounded-lg border border-red-900 bg-red-900/30 px-4 py-2 text-sm text-red-300">{error}</div> : null;
}

interface EmployeeOption {
  id: string;
  name: string;
  code?: string;
  department?: string;
}

export function useEmployees(): EmployeeOption[] {
  const [rows, setRows] = useState<EmployeeOption[]>([]);
  useEffect(() => {
    apiClient
      .get('/hr/employees')
      .then((r: any) => {
        const data = Array.isArray(r?.data) ? r.data : Array.isArray(r?.data?.data) ? r.data.data : [];
        setRows(
          data.map((e: any) => ({
            id: e.id,
            code: e.employeeCode,
            name: e.fullName || [e.firstName, e.lastName].filter(Boolean).join(' '),
            department: typeof e.department === 'object' ? e.department?.name : e.department,
          })),
        );
      })
      .catch(() => setRows([]));
  }, []);
  return rows;
}

function EmployeeSelect({ value, onChange, employees, required }: { value: string; onChange: (id: string) => void; employees: EmployeeOption[]; required?: boolean }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={input} required={required}>
      <option value="">Select an employee…</option>
      {employees.map((e) => (
        <option key={e.id} value={e.id}>
          {e.name} {e.code ? `(${e.code})` : ''}
        </option>
      ))}
    </select>
  );
}

const RatingPicker = ({ value, onChange }: { value: number; onChange: (n: number) => void }) => (
  <div className="flex gap-1" role="radiogroup" aria-label="Rating">
    {[1, 2, 3, 4, 5].map((n) => (
      <button key={n} type="button" onClick={() => onChange(n)} aria-label={`${n} of 5`} className={n <= value ? 'text-yellow-400' : 'text-gray-600'}>
        <Star className="h-6 w-6" fill={n <= value ? 'currentColor' : 'none'} />
      </button>
    ))}
  </div>
);

// ---------------------------------------------------------------------------
// Goals
// ---------------------------------------------------------------------------

const GOAL_TYPES: Record<string, string> = { 'my-goal': 'Individual', 'team-goal': 'Team', 'department-goal': 'Department', 'set-goal': 'Individual' };
export const isGoal = (g: GoalRecord) => Object.keys(GOAL_TYPES).includes(g.recordType);

export function GoalForm({ onSaved }: { onSaved: () => void }) {
  const employees = useEmployees();
  const blank = { title: '', description: '', recordType: 'my-goal', ownerId: '', dueDate: '', weight: '20', target: '', priority: 'medium' };
  const [f, setF] = useState(blank);
  const [msg, setMsg] = useState<string | null>(null);
  const act = useAction();
  const save = (status: 'draft' | 'not_started') =>
    act
      .run(async () => {
        if (!f.title.trim()) throw new Error('Name the goal');
        if (status !== 'draft' && !f.dueDate) throw new Error('Set a due date before submitting');
        if (f.dueDate && f.dueDate < today()) throw new Error('The due date is in the past');
        const w = Number(f.weight);
        if (!(w > 0 && w <= 100)) throw new Error('Weight must be between 1 and 100');
        const owner = employees.find((e) => e.id === f.ownerId);
        await HrPerformanceService.createRecord({
          recordType: f.recordType,
          title: f.title.trim(),
          status,
          data: {
            description: f.description,
            owner: owner?.name,
            employeeId: owner?.id,
            employeeCode: owner?.code,
            department: owner?.department,
            dueDate: f.dueDate || null,
            weight: w,
            target: f.target,
            priority: f.priority,
            progress: 0,
          },
        });
        setMsg(status === 'draft' ? 'Goal saved as a draft.' : 'Goal submitted.');
      })
      .then((ok) => {
        if (ok) {
          setF(blank);
          onSaved();
        }
      });
  return (
    <div className="bg-gray-800 rounded-lg p-6 border border-gray-700 space-y-4">
      <h3 className="text-lg font-semibold text-white">Set Goal</h3>
      {msg && <div className="rounded-lg border border-green-900 bg-green-900/30 px-4 py-2 text-sm text-green-300">{msg}</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="md:col-span-2"><label className={label}>Goal</label><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={input} placeholder="e.g. Cut scrap on line 2 by 10%" /></div>
        <div className="md:col-span-2"><label className={label}>Description</label><textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={`${input} h-20`} /></div>
        <div>
          <label className={label}>Level</label>
          <select value={f.recordType} onChange={(e) => setF({ ...f, recordType: e.target.value })} className={input}>
            <option value="my-goal">Individual</option>
            <option value="team-goal">Team</option>
            <option value="department-goal">Department</option>
          </select>
        </div>
        <div><label className={label}>Owner</label><EmployeeSelect value={f.ownerId} onChange={(ownerId) => setF({ ...f, ownerId })} employees={employees} /></div>
        <div><label className={label}>Measure / target</label><input value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} className={input} placeholder="e.g. scrap < 2%" /></div>
        <div><label className={label}>Due date</label><input type="date" min={today()} value={f.dueDate} onChange={(e) => setF({ ...f, dueDate: e.target.value })} className={input} /></div>
        <div><label className={label}>Weight (%)</label><input type="number" min={1} max={100} value={f.weight} onChange={(e) => setF({ ...f, weight: e.target.value })} className={input} /></div>
        <div>
          <label className={label}>Priority</label>
          <select value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })} className={input}>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>
      <Banner error={act.error} />
      <div className="flex gap-2">
        <button disabled={act.busy} onClick={() => save('draft')} className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600 disabled:opacity-50">Save as Draft</button>
        <button disabled={act.busy} onClick={() => save('not_started')} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">Submit Goal</button>
      </div>
    </div>
  );
}

export function GoalsList({ goals, title, onChanged, onAdd }: { goals: GoalRecord[]; title: string; onChanged: () => void; onAdd: () => void }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState<{ kind: 'view' | 'progress'; g: GoalRecord } | null>(null);
  const [p, setP] = useState({ progress: '0', note: '' });
  const act = useAction();
  const shown = goals.filter((g) => (!status || g.status === status) && (!q || `${g.title} ${g.data?.owner ?? ''}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold text-white">{title}</h3>
        <div className="flex gap-2">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search goals or owners…" className="pl-9 pr-3 py-2 bg-gray-700 text-white rounded-lg border border-gray-600 text-sm" />
          </div>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="bg-gray-700 text-gray-200 rounded-lg px-3 py-2 border border-gray-600 text-sm">
            <option value="">All statuses</option>
            <option value="draft">Draft</option>
            <option value="not_started">Not started</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
          </select>
          <button onClick={onAdd} className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"><Plus className="h-4 w-4" />Add Goal</button>
        </div>
      </div>
      {shown.length === 0 ? (
        <Empty text={goals.length ? 'No goal matches.' : 'No goals yet.'} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {shown.map((g) => {
            const pct = num(g.data?.progress);
            const done = ['completed', 'cancelled'].includes(String(g.status));
            return (
              <div key={g.id} className="bg-gray-800 rounded-lg p-4 border border-gray-700">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h4 className="text-white font-medium">{g.title}</h4>
                    <p className="text-xs text-gray-400">{GOAL_TYPES[g.recordType] ?? g.recordType} · {g.data?.owner || 'Unassigned'} · due {g.data?.dueDate || '-'}</p>
                  </div>
                  <Pill status={g.status} />
                </div>
                <div className="h-2 bg-gray-700 rounded-full overflow-hidden mb-1"><div className="h-full bg-blue-500" style={{ width: `${pct}%` }} /></div>
                <p className="text-xs text-gray-400 mb-3">{pct}% · weight {g.data?.weight ?? '-'}%</p>
                <div className="flex gap-3 text-sm">
                  <button onClick={() => setOpen({ kind: 'view', g })} className="text-blue-400 hover:text-blue-300">View Details</button>
                  {!done && (
                    <button onClick={() => { act.setError(null); setP({ progress: String(pct), note: '' }); setOpen({ kind: 'progress', g }); }} className="text-green-400 hover:text-green-300">Update Progress</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {open?.kind === 'view' && (
        <Dialog title={open.g.title ?? 'Goal'} subtitle={`${GOAL_TYPES[open.g.recordType] ?? ''} goal · ${open.g.data?.owner ?? 'Unassigned'}`} onClose={() => setOpen(null)}>
          <p className="text-sm text-gray-300 whitespace-pre-line">{open.g.data?.description || 'No description.'}</p>
          <p className="text-sm text-gray-400">Target: {open.g.data?.target || '-'} · Due {open.g.data?.dueDate || '-'} · Priority {open.g.data?.priority || '-'}</p>
          <div>
            <p className="text-xs text-gray-500 mb-1">Progress history</p>
            {Array.isArray(open.g.data?.updates) && open.g.data!.updates.length ? (
              <ul className="text-sm text-gray-300 space-y-1">
                {open.g.data!.updates.map((u: any, i: number) => (
                  <li key={i}>{String(u.at).slice(0, 10)} · {u.by}: {u.from}% → {u.to}%{u.note ? ` (${u.note})` : ''}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-400">No update recorded.</p>
            )}
          </div>
        </Dialog>
      )}
      {open?.kind === 'progress' && (
        <Dialog
          title="Update progress"
          subtitle={open.g.title ?? undefined}
          onClose={() => setOpen(null)}
          onSubmit={() => act.run(() => HrPerformanceService.goalProgress(open.g.id, { progress: Number(p.progress), note: p.note || undefined })).then((ok) => { if (ok) { setOpen(null); onChanged(); } })}
          submitLabel="Save"
          busy={act.busy}
          error={act.error}
        >
          <div><label className={label}>Progress: {p.progress}%</label><input type="range" min={0} max={100} step={5} value={p.progress} onChange={(e) => setP({ ...p, progress: e.target.value })} className="w-full" /></div>
          <div><label className={label}>Note (required when progress goes down)</label><input value={p.note} onChange={(e) => setP({ ...p, note: e.target.value })} className={input} /></div>
        </Dialog>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Review cycles and reviews
// ---------------------------------------------------------------------------

export function CyclesPanel({ cycles, reviews, onChanged }: { cycles: ReviewCycleRow[]; reviews: ReviewRow[]; onChanged: () => void }) {
  const year = new Date().getFullYear();
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ cycleName: '', cycleType: 'annual', fiscalYear: `${year}-${year + 1}`, startDate: `${year}-04-01`, endDate: `${year + 1}-03-31`, selfAppraisalEnd: '', selfW: '20', mgrW: '60' });
  const [msg, setMsg] = useState<string | null>(null);
  const act = useAction();
  const quick = useAction();
  const count = (id: string, done?: boolean) => reviews.filter((r) => r.reviewCycleId === id && (!done || ['Completed', 'Cancelled'].includes(r.status))).length;
  const create = () =>
    act
      .run(async () => {
        if (!f.cycleName.trim()) throw new Error('Name the cycle');
        if (f.endDate < f.startDate) throw new Error('The cycle ends before it starts');
        await HrPerformanceService.createCycle({
          cycleName: f.cycleName.trim(),
          cycleType: f.cycleType,
          fiscalYear: f.fiscalYear,
          startDate: f.startDate,
          endDate: f.endDate,
          selfAppraisalEnd: f.selfAppraisalEnd || undefined,
          selfAppraisalWeightage: Number(f.selfW),
          managerReviewWeightage: Number(f.mgrW),
          status: 'draft',
        });
      })
      .then((ok) => {
        if (ok) {
          setAdding(false);
          onChanged();
        }
      });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white">Review Cycles</h3>
        <button onClick={() => { act.setError(null); setAdding(true); }} className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"><Plus className="h-4 w-4" />Create Cycle</button>
      </div>
      {msg && <div className="rounded-lg border border-green-900 bg-green-900/30 px-4 py-2 text-sm text-green-300">{msg}</div>}
      <Banner error={quick.error} />
      {cycles.length === 0 ? (
        <Empty text="No review cycle yet." />
      ) : (
        <div className="space-y-3">
          {cycles.map((c) => (
            <div key={c.id} className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="text-white font-medium">{c.cycleName}</h4>
                  <p className="text-sm text-gray-400">{c.cycleCode} · {c.cycleType} · FY {c.fiscalYear} · {String(c.startDate).slice(0, 10)} – {String(c.endDate).slice(0, 10)}</p>
                  <p className="text-xs text-gray-500 mt-1">{count(c.id)} reviews, {count(c.id, true)} closed · weights self {num(c.selfAppraisalWeightage)} / manager {num(c.managerReviewWeightage)}</p>
                </div>
                <Pill status={c.status} />
              </div>
              <div className="flex gap-3 mt-3 text-sm">
                {['draft', 'active'].includes(c.status) && (
                  <button disabled={quick.busy} onClick={() => quick.run(async () => { const r = await HrPerformanceService.launchCycle(c.id); setMsg(`${c.cycleName}: ${r.created} review(s) opened${r.skipped ? `, ${r.skipped} already had one` : ''}.`); }).then((ok) => ok && onChanged())} className="text-green-400 hover:text-green-300 disabled:opacity-50">
                    {c.status === 'draft' ? 'Launch for all employees' : 'Add new joiners'}
                  </button>
                )}
                {c.status === 'active' && (
                  <button disabled={quick.busy} onClick={() => quick.run(() => HrPerformanceService.closeCycle(c.id)).then((ok) => ok && onChanged())} className="text-gray-300 hover:text-white disabled:opacity-50">Close cycle</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      {adding && (
        <Dialog title="Create review cycle" onClose={() => setAdding(false)} onSubmit={create} submitLabel="Create" busy={act.busy} error={act.error}>
          <div><label className={label}>Name</label><input value={f.cycleName} onChange={(e) => setF({ ...f, cycleName: e.target.value })} className={input} required /></div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={label}>Type</label>
              <select value={f.cycleType} onChange={(e) => setF({ ...f, cycleType: e.target.value })} className={input}>
                <option value="annual">Annual</option>
                <option value="half_yearly">Half-yearly</option>
                <option value="quarterly">Quarterly</option>
              </select>
            </div>
            <div><label className={label}>Fiscal year</label><input value={f.fiscalYear} onChange={(e) => setF({ ...f, fiscalYear: e.target.value })} className={input} /></div>
            <div><label className={label}>Period from</label><input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} className={input} /></div>
            <div><label className={label}>Period to</label><input type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} className={input} /></div>
            <div><label className={label}>Self weight (%)</label><input type="number" min={0} max={100} value={f.selfW} onChange={(e) => setF({ ...f, selfW: e.target.value })} className={input} /></div>
            <div><label className={label}>Manager weight (%)</label><input type="number" min={0} max={100} value={f.mgrW} onChange={(e) => setF({ ...f, mgrW: e.target.value })} className={input} /></div>
          </div>
          <div><label className={label}>Self-appraisal due</label><input type="date" value={f.selfAppraisalEnd} onChange={(e) => setF({ ...f, selfAppraisalEnd: e.target.value })} className={input} /></div>
        </Dialog>
      )}
    </div>
  );
}

type Stage = 'Self Assessment' | 'Manager Review' | 'HR Review' | 'Completed' | 'all';

export function ReviewsPanel({ reviews, cycles, stage, title, onChanged }: { reviews: ReviewRow[]; cycles: ReviewCycleRow[]; stage: Stage; title: string; onChanged: () => void }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<{ kind: 'self' | 'manager' | 'final' | 'ack' | 'cancel' | 'view'; r: ReviewRow } | null>(null);
  const [f, setF] = useState({ rating: 3, comments: '', achievements: '', strengths: '', areas: '', promotion: false, calibrated: '', notes: '' });
  const act = useAction();
  const cycleName = (id?: string | null) => cycles.find((c) => c.id === id)?.cycleName ?? '-';
  // Scheduled reviews (created directly) start with the self-assessment too.
  const atStage = (r: ReviewRow) => r.status === stage || (stage === 'Self Assessment' && r.status === 'Scheduled');
  const shown = reviews.filter((r) => (stage === 'all' || atStage(r)) && (!q || `${r.employeeName} ${r.employeeCode} ${r.department}`.toLowerCase().includes(q.toLowerCase())));
  const show = (kind: NonNullable<typeof open>['kind'], r: ReviewRow) => {
    act.setError(null);
    setF({ rating: 3, comments: '', achievements: '', strengths: '', areas: '', promotion: false, calibrated: '', notes: '' });
    setOpen({ kind, r });
  };
  const submit = () => {
    if (!open) return;
    const { kind, r } = open;
    act
      .run(async () => {
        if (kind === 'self') await HrPerformanceService.selfAssessment(r.id, { rating: f.rating, comments: f.comments, achievements: f.achievements || undefined });
        if (kind === 'manager') await HrPerformanceService.managerReview(r.id, { rating: f.rating, comments: f.comments, strengths: lines(f.strengths), areasOfImprovement: lines(f.areas), promotionRecommended: f.promotion });
        if (kind === 'final') await HrPerformanceService.finalize(r.id, { calibratedRating: f.calibrated ? Number(f.calibrated) : undefined, notes: f.notes || undefined });
        if (kind === 'ack') await HrPerformanceService.acknowledge(r.id, f.comments || undefined);
        if (kind === 'cancel') await HrPerformanceService.cancelReview(r.id, f.comments);
      })
      .then((ok) => {
        if (ok) {
          setOpen(null);
          onChanged();
        }
      });
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold text-white">{title}</h3>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search employee or department…" className="px-3 py-2 bg-gray-700 text-white rounded-lg border border-gray-600 text-sm" />
      </div>
      {shown.length === 0 ? (
        <Empty text={stage === 'all' ? 'No reviews. Launch a review cycle to open them.' : `Nothing waiting at "${stage}".`} />
      ) : (
        <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-900">
              <tr>{['Employee', 'Cycle', 'Stage', 'Self', 'Manager', 'Final', 'Actions'].map((h) => <th key={h} className="px-4 py-3 text-left text-xs text-gray-400 uppercase">{h}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-gray-700">
              {shown.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3"><p className="text-white">{r.employeeName ?? r.employeeId}</p><p className="text-xs text-gray-500">{r.reviewNumber} · {r.department ?? ''}</p></td>
                  <td className="px-4 py-3 text-gray-300">{cycleName(r.reviewCycleId)}</td>
                  <td className="px-4 py-3"><Pill status={r.status} /></td>
                  <td className="px-4 py-3 text-gray-300">{r.selfRating != null ? num(r.selfRating) : '-'}</td>
                  <td className="px-4 py-3 text-gray-300">{r.managerRating != null ? num(r.managerRating) : '-'}</td>
                  <td className="px-4 py-3 text-white">{r.finalRating != null ? `${num(r.finalRating)} · ${r.overallRating ?? ''}` : '-'}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      {(r.status === 'Self Assessment' || r.status === 'Scheduled') && <button onClick={() => show('self', r)} className="text-blue-400 hover:text-blue-300">Self-assess</button>}
                      {r.status === 'Manager Review' && <button onClick={() => show('manager', r)} className="text-blue-400 hover:text-blue-300">Review</button>}
                      {r.status === 'HR Review' && <button onClick={() => show('final', r)} className="text-green-400 hover:text-green-300">Finalise</button>}
                      {r.status === 'Completed' && !r.isEmployeeAcknowledged && <button onClick={() => show('ack', r)} className="text-green-400 hover:text-green-300">Acknowledge</button>}
                      {!['Completed', 'Cancelled'].includes(r.status) && <button onClick={() => show('cancel', r)} className="text-gray-400 hover:text-gray-300">Cancel</button>}
                      <button onClick={() => show('view', r)} className="text-blue-400 hover:text-blue-300">View</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && open.kind !== 'view' && (
        <Dialog
          title={{ self: 'Self-assessment', manager: 'Manager review', final: 'Finalise rating', ack: 'Acknowledge review', cancel: 'Cancel review' }[open.kind]}
          subtitle={`${open.r.employeeName ?? ''} · ${cycleName(open.r.reviewCycleId)}`}
          onClose={() => setOpen(null)}
          onSubmit={submit}
          submitLabel={{ self: 'Submit Self-Assessment', manager: 'Complete Manager Review', final: 'Finalise', ack: 'Acknowledge', cancel: 'Cancel review' }[open.kind]}
          busy={act.busy}
          error={act.error}
        >
          {(open.kind === 'self' || open.kind === 'manager') && (
            <>
              {open.kind === 'manager' && <p className="text-sm text-gray-400">Self rating {num(open.r.selfRating)}: {open.r.selfComments}</p>}
              <div><label className={label}>Rating</label><RatingPicker value={f.rating} onChange={(rating) => setF({ ...f, rating })} /></div>
              <div><label className={label}>Comments</label><textarea value={f.comments} onChange={(e) => setF({ ...f, comments: e.target.value })} className={`${input} h-24`} required /></div>
            </>
          )}
          {open.kind === 'self' && <div><label className={label}>Key achievements</label><textarea value={f.achievements} onChange={(e) => setF({ ...f, achievements: e.target.value })} className={`${input} h-20`} /></div>}
          {open.kind === 'manager' && (
            <>
              <div><label className={label}>Strengths (one per line)</label><textarea value={f.strengths} onChange={(e) => setF({ ...f, strengths: e.target.value })} className={`${input} h-16`} /></div>
              <div><label className={label}>Areas to improve (one per line)</label><textarea value={f.areas} onChange={(e) => setF({ ...f, areas: e.target.value })} className={`${input} h-16`} /></div>
              <label className="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" checked={f.promotion} onChange={(e) => setF({ ...f, promotion: e.target.checked })} />Recommend for promotion</label>
            </>
          )}
          {open.kind === 'final' && (
            <>
              <p className="text-sm text-gray-400">Self {num(open.r.selfRating)} · Manager {num(open.r.managerRating)}. Leave calibration empty to use the cycle-weighted rating.</p>
              <div><label className={label}>Calibrated rating (1–5, optional)</label><input type="number" min={1} max={5} step={0.1} value={f.calibrated} onChange={(e) => setF({ ...f, calibrated: e.target.value })} className={input} /></div>
              <div><label className={label}>Calibration notes</label><textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className={`${input} h-16`} /></div>
            </>
          )}
          {(open.kind === 'ack' || open.kind === 'cancel') && (
            <div><label className={label}>{open.kind === 'ack' ? 'Remarks (optional)' : 'Reason'}</label><textarea value={f.comments} onChange={(e) => setF({ ...f, comments: e.target.value })} className={`${input} h-20`} required={open.kind === 'cancel'} /></div>
          )}
        </Dialog>
      )}
      {open?.kind === 'view' && (
        <Dialog title={open.r.employeeName ?? 'Review'} subtitle={`${open.r.reviewNumber ?? ''} · ${open.r.status}`} onClose={() => setOpen(null)}>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {[
              ['Cycle', cycleName(open.r.reviewCycleId)],
              ['Reviewer', open.r.reviewerName],
              ['Self rating', open.r.selfRating != null ? String(num(open.r.selfRating)) : null],
              ['Manager rating', open.r.managerRating != null ? String(num(open.r.managerRating)) : null],
              ['Final', open.r.finalRating != null ? `${num(open.r.finalRating)} (${open.r.overallRating})` : null],
              ['Acknowledged', open.r.isEmployeeAcknowledged ? 'Yes' : 'No'],
            ].map(([k, v]) => <div key={k as string}><dt className="text-xs text-gray-500">{k}</dt><dd className="text-white">{v || '-'}</dd></div>)}
          </dl>
          {open.r.selfComments && <p className="text-sm text-gray-300"><span className="text-gray-500">Self: </span>{open.r.selfComments}</p>}
          {open.r.managerComments && <p className="text-sm text-gray-300"><span className="text-gray-500">Manager: </span>{open.r.managerComments}</p>}
          {open.r.calibrationNotes && <p className="text-sm text-gray-300"><span className="text-gray-500">Calibration: </span>{open.r.calibrationNotes}</p>}
          {open.r.employeeRemarks && <p className="text-sm text-gray-300"><span className="text-gray-500">Employee: </span>{open.r.employeeRemarks}</p>}
        </Dialog>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Feedback and recognition
// ---------------------------------------------------------------------------

export function FeedbackForm({ onSent }: { onSent: () => void }) {
  const employees = useEmployees();
  const [f, setF] = useState({ to: '', type: 'praise', message: '', anonymous: false });
  const [msg, setMsg] = useState<string | null>(null);
  const act = useAction();
  const send = () =>
    act
      .run(async () => {
        const to = employees.find((e) => e.id === f.to);
        if (!to) throw new Error('Choose who the feedback is for');
        if (f.message.trim().length < 10) throw new Error('Write at least a sentence');
        await HrPerformanceService.giveFeedback({ toEmployeeId: to.id, type: f.type as FeedbackType, message: f.message.trim(), anonymous: f.anonymous });
        setMsg(`Feedback sent to ${to.name}.`);
      })
      .then((ok) => {
        if (ok) {
          setF({ to: '', type: 'praise', message: '', anonymous: false });
          onSent();
        }
      });
  return (
    <div className="bg-gray-800 rounded-lg p-6 border border-gray-700 space-y-4">
      <h3 className="text-lg font-semibold text-white">Give Feedback</h3>
      {msg && <div className="rounded-lg border border-green-900 bg-green-900/30 px-4 py-2 text-sm text-green-300">{msg}</div>}
      <div><label className={label}>To</label><EmployeeSelect value={f.to} onChange={(to) => setF({ ...f, to })} employees={employees} /></div>
      <div className="flex gap-2">
        {[['praise', 'Praise'], ['constructive', 'Constructive'], ['suggestion', 'Suggestion']].map(([k, v]) => (
          <button key={k} type="button" onClick={() => setF({ ...f, type: k })} className={`px-3 py-2 rounded-lg text-sm ${f.type === k ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}>{v}</button>
        ))}
      </div>
      <div><label className={label}>Feedback</label><textarea value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} className={`${input} h-24`} /></div>
      <label className="flex items-center gap-2 text-sm text-gray-300"><input type="checkbox" checked={f.anonymous} onChange={(e) => setF({ ...f, anonymous: e.target.checked })} />Send anonymously</label>
      <Banner error={act.error} />
      <button disabled={act.busy} onClick={send} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"><Send className="h-4 w-4" />Send Feedback</button>
    </div>
  );
}

/** The signed-in employee's feedback log: received and given (anonymous senders hidden). */
export function FeedbackList({ search = '' }: { search?: string }) {
  const [received, setReceived] = useState<FeedbackItem[]>([]);
  const [given, setGiven] = useState<FeedbackItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    Promise.all([HrPerformanceService.feedbackReceived(), HrPerformanceService.feedbackGiven()])
      .then(([r, g]) => {
        setReceived(r);
        setGiven(g);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load feedback'));
  }, []);
  const q = search.trim().toLowerCase();
  const hit = (f: FeedbackItem) => !q || [f.fromName, f.toName, f.message].join(' ').toLowerCase().includes(q);
  const block = (title: string, items: FeedbackItem[], who: (f: FeedbackItem) => string) => (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold text-white">{title}</h3>
      {!items.length && <Empty text="None yet." />}
      {items.map((f) => (
        <div key={f.id} className="bg-gray-800 rounded-lg p-4 border border-gray-700">
          <div className="flex justify-between mb-1">
            <p className="text-white font-medium">{who(f)}</p>
            <span className="text-xs text-gray-500">{f.date}</span>
          </div>
          <Pill status={f.type} />
          <p className="text-sm text-gray-300 mt-2">{f.message}</p>
        </div>
      ))}
    </div>
  );
  return (
    <div className="space-y-6">
      <Banner error={error} />
      {block('Received', received.filter(hit), (f) => (f.anonymous ? 'Anonymous colleague' : f.fromName ?? 'Colleague'))}
      {block('Given', given.filter(hit), (f) => `To ${f.toName ?? ''}${f.anonymous ? ' (sent anonymously)' : ''}`)}
    </div>
  );
}

export function RecognitionPanel({ recognitions, onChanged }: { recognitions: RecognitionRow[]; onChanged: () => void }) {
  const employees = useEmployees();
  const [giving, setGiving] = useState(false);
  const [f, setF] = useState({ from: '', to: '', category: 'teamwork', title: '', message: '' });
  const act = useAction();
  const quick = useAction();
  const give = () =>
    act
      .run(async () => {
        const from = employees.find((e) => e.id === f.from);
        const to = employees.find((e) => e.id === f.to);
        if (!to) throw new Error('Choose who you are recognising');
        if (from && from.id === to.id) throw new Error('You cannot recognise yourself');
        if (!f.title.trim() || !f.message.trim()) throw new Error('Add a title and a message');
        await HrPerformanceService.createRecognition({
          fromEmployeeName: from?.name,
          toEmployeeName: to.name,
          recognitionType: 'kudos',
          category: f.category,
          title: f.title.trim(),
          message: f.message.trim(),
          ...( { fromEmployeeId: from?.id, toEmployeeId: to.id, visibility: 'public' } as any),
        });
      })
      .then((ok) => {
        if (ok) {
          setGiving(false);
          onChanged();
        }
      });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white">Recognition Wall</h3>
        <button onClick={() => { act.setError(null); setGiving(true); }} className="flex items-center gap-2 px-3 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 text-sm"><Award className="h-4 w-4" />Give Recognition</button>
      </div>
      <Banner error={quick.error} />
      {recognitions.length === 0 ? (
        <Empty text="No recognition yet." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {recognitions.map((r) => (
            <div key={r.id} className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <div className="flex justify-between">
                <p className="text-white font-medium">{r.title}</p>
                <span className="text-xs text-gray-500">{String(r.createdAt ?? '').slice(0, 10)}</span>
              </div>
              <p className="text-xs text-gray-400">{r.fromEmployeeName ?? 'Someone'} → {r.toEmployeeName} · {r.category}</p>
              <p className="text-sm text-gray-300 mt-2">{r.message}</p>
              <button disabled={quick.busy} onClick={() => quick.run(() => HrPerformanceService.likeRecognition(r.id, 'me')).then((ok) => ok && onChanged())} className="mt-2 flex items-center gap-1 text-sm text-gray-400 hover:text-blue-400">
                <ThumbsUp className="h-4 w-4" />{r.likes ?? 0}
              </button>
            </div>
          ))}
        </div>
      )}
      {giving && (
        <Dialog title="Give recognition" onClose={() => setGiving(false)} onSubmit={give} submitLabel="Recognise" busy={act.busy} error={act.error}>
          <div><label className={label}>From</label><EmployeeSelect value={f.from} onChange={(from) => setF({ ...f, from })} employees={employees} /></div>
          <div><label className={label}>To</label><EmployeeSelect value={f.to} onChange={(to) => setF({ ...f, to })} employees={employees} required /></div>
          <div>
            <label className={label}>For</label>
            <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={input}>
              <option value="teamwork">Teamwork</option>
              <option value="innovation">Innovation</option>
              <option value="customer">Customer focus</option>
              <option value="safety">Safety</option>
              <option value="quality">Quality</option>
            </select>
          </div>
          <div><label className={label}>Title</label><input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={input} required /></div>
          <div><label className={label}>Message</label><textarea value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} className={`${input} h-20`} required /></div>
        </Dialog>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// KPIs
// ---------------------------------------------------------------------------

export function KpiPanel({ kpis, onChanged }: { kpis: KpiRow[]; onChanged: () => void }) {
  const [adding, setAdding] = useState(false);
  const [f, setF] = useState({ kpiName: '', category: 'productivity', kpiType: 'quantitative', measurementUnit: '%', measurementFrequency: 'monthly', defaultTarget: '', description: '' });
  const act = useAction();
  const save = () =>
    act
      .run(async () => {
        if (!f.kpiName.trim()) throw new Error('Name the KPI');
        const dup = kpis.find((k) => k.kpiName.trim().toLowerCase() === f.kpiName.trim().toLowerCase());
        if (dup) throw new Error(`${dup.kpiCode ?? dup.kpiName} already measures this`);
        await HrPerformanceService.createKpi({
          kpiName: f.kpiName.trim(),
          category: f.category,
          kpiType: f.kpiType,
          measurementUnit: f.measurementUnit,
          measurementFrequency: f.measurementFrequency,
          defaultTarget: f.defaultTarget ? Number(f.defaultTarget) : undefined,
          description: f.description || undefined,
        });
      })
      .then((ok) => {
        if (ok) {
          setAdding(false);
          onChanged();
        }
      });
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white">KPI Master</h3>
        <button onClick={() => { act.setError(null); setAdding(true); }} className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"><Plus className="h-4 w-4" />Create KPI</button>
      </div>
      {kpis.length === 0 ? (
        <Empty text="No KPI defined." />
      ) : (
        <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-900"><tr>{['Code', 'KPI', 'Category', 'Type', 'Target', 'Frequency'].map((h) => <th key={h} className="px-4 py-3 text-left text-xs text-gray-400 uppercase">{h}</th>)}</tr></thead>
            <tbody className="divide-y divide-gray-700">
              {kpis.map((k) => (
                <tr key={k.id}>
                  <td className="px-4 py-3 text-gray-400">{k.kpiCode}</td>
                  <td className="px-4 py-3 text-white">{k.kpiName}</td>
                  <td className="px-4 py-3 text-gray-300">{k.category}</td>
                  <td className="px-4 py-3 text-gray-300">{k.kpiType}</td>
                  <td className="px-4 py-3 text-gray-300">{k.defaultTarget != null ? `${num(k.defaultTarget)} ${k.measurementUnit ?? ''}` : '-'}</td>
                  <td className="px-4 py-3 text-gray-300">{k.measurementFrequency ?? '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {adding && (
        <Dialog title="Create KPI" onClose={() => setAdding(false)} onSubmit={save} submitLabel="Create" busy={act.busy} error={act.error}>
          <div><label className={label}>Name</label><input value={f.kpiName} onChange={(e) => setF({ ...f, kpiName: e.target.value })} className={input} required /></div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={label}>Category</label>
              <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={input}>
                {['productivity', 'quality', 'safety', 'delivery', 'cost', 'customer', 'people'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className={label}>Type</label>
              <select value={f.kpiType} onChange={(e) => setF({ ...f, kpiType: e.target.value })} className={input}>
                <option value="quantitative">Quantitative</option>
                <option value="qualitative">Qualitative</option>
              </select>
            </div>
            <div><label className={label}>Target</label><input type="number" value={f.defaultTarget} onChange={(e) => setF({ ...f, defaultTarget: e.target.value })} className={input} /></div>
            <div><label className={label}>Unit</label><input value={f.measurementUnit} onChange={(e) => setF({ ...f, measurementUnit: e.target.value })} className={input} /></div>
          </div>
          <div>
            <label className={label}>Measured</label>
            <select value={f.measurementFrequency} onChange={(e) => setF({ ...f, measurementFrequency: e.target.value })} className={input}>
              {['daily', 'weekly', 'monthly', 'quarterly', 'annually'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div><label className={label}>Description</label><textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={`${input} h-16`} /></div>
        </Dialog>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Performance improvement plans
// ---------------------------------------------------------------------------

export function PipForm({ onSaved }: { onSaved: () => void }) {
  const employees = useEmployees();
  const blank = { employeeId: '', managerId: '', reason: '', goals: '', startDate: today(), endDate: '' };
  const [f, setF] = useState(blank);
  const [msg, setMsg] = useState<string | null>(null);
  const act = useAction();
  const save = (status: 'draft' | 'active') =>
    act
      .run(async () => {
        const emp = employees.find((e) => e.id === f.employeeId);
        const mgr = employees.find((e) => e.id === f.managerId);
        if (!emp) throw new Error('Choose the employee');
        if (mgr && mgr.id === emp.id) throw new Error('The manager cannot be the employee');
        if (!f.reason.trim()) throw new Error('State the performance concern');
        if (status === 'active') {
          if (!f.goals.trim()) throw new Error('List the improvement goals before initiating');
          if (!f.endDate) throw new Error('Set the review date');
        }
        if (f.endDate && f.endDate <= f.startDate) throw new Error('The review date must be after the start');
        await HrPerformanceService.createPip({
          employeeName: emp.name,
          role: emp.department,
          managerName: mgr?.name,
          reason: f.reason.trim(),
          goals: f.goals.trim(),
          startDate: f.startDate,
          endDate: f.endDate || undefined,
          status,
          ...({ employeeId: emp.id, managerId: mgr?.id, actionItems: lines(f.goals).map((t) => ({ title: t, done: false })) } as any),
        });
        setMsg(status === 'draft' ? 'PIP saved as a draft.' : `PIP initiated for ${emp.name}.`);
      })
      .then((ok) => {
        if (ok) {
          setF(blank);
          onSaved();
        }
      });
  return (
    <div className="bg-gray-800 rounded-lg p-6 border border-gray-700 space-y-4">
      <h3 className="text-lg font-semibold text-white">Create Performance Improvement Plan</h3>
      {msg && <div className="rounded-lg border border-green-900 bg-green-900/30 px-4 py-2 text-sm text-green-300">{msg}</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div><label className={label}>Employee</label><EmployeeSelect value={f.employeeId} onChange={(employeeId) => setF({ ...f, employeeId })} employees={employees} /></div>
        <div><label className={label}>Manager</label><EmployeeSelect value={f.managerId} onChange={(managerId) => setF({ ...f, managerId })} employees={employees} /></div>
        <div><label className={label}>Start</label><input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} className={input} /></div>
        <div><label className={label}>Review date</label><input type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} className={input} /></div>
        <div className="md:col-span-2"><label className={label}>Performance concern</label><textarea value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} className={`${input} h-20`} /></div>
        <div className="md:col-span-2"><label className={label}>Improvement goals (one per line)</label><textarea value={f.goals} onChange={(e) => setF({ ...f, goals: e.target.value })} className={`${input} h-24`} /></div>
      </div>
      <Banner error={act.error} />
      <div className="flex gap-2">
        <button disabled={act.busy} onClick={() => save('draft')} className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600 disabled:opacity-50">Save Draft</button>
        <button disabled={act.busy} onClick={() => save('active')} className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50">Initiate PIP</button>
      </div>
    </div>
  );
}

const PIP_NEXT: Record<string, string[]> = {
  draft: ['active', 'terminated'],
  active: ['extended', 'passed', 'failed', 'terminated'],
  extended: ['extended', 'passed', 'failed', 'terminated'],
};

export function PipList({ pips, onChanged }: { pips: PipRow[]; onChanged: () => void }) {
  const [open, setOpen] = useState<{ kind: 'view' | 'review'; p: PipRow } | null>(null);
  const [f, setF] = useState({ status: '', notes: '' });
  const act = useAction();
  if (!pips.length) return <Empty text="No improvement plan on record." />;
  return (
    <div className="space-y-3">
      {pips.map((p) => {
        const left = p.endDate ? Math.ceil((new Date(p.endDate).getTime() - Date.now()) / 86_400_000) : null;
        return (
          <div key={p.id} className="bg-gray-800 rounded-lg p-4 border border-gray-700">
            <div className="flex items-start justify-between">
              <div>
                <h4 className="text-white font-medium">{p.employeeName}</h4>
                <p className="text-sm text-gray-400">{p.role ?? ''} · manager {p.managerName ?? '-'} · {p.startDate ?? '?'} → {p.endDate ?? '?'}{left != null && ['active', 'extended'].includes(p.status) ? ` · ${left >= 0 ? `${left} days left` : `review overdue by ${-left} days`}` : ''}</p>
              </div>
              <Pill status={p.status} />
            </div>
            <p className="text-sm text-gray-300 mt-2 line-clamp-2">{p.reason}</p>
            <div className="flex gap-3 mt-3 text-sm">
              <button onClick={() => setOpen({ kind: 'view', p })} className="text-blue-400 hover:text-blue-300">View Details</button>
              {PIP_NEXT[p.status] && (
                <button onClick={() => { act.setError(null); setF({ status: PIP_NEXT[p.status][0], notes: '' }); setOpen({ kind: 'review', p }); }} className="text-green-400 hover:text-green-300">Add Review</button>
              )}
            </div>
          </div>
        );
      })}
      {open?.kind === 'view' && (
        <Dialog title={`PIP · ${open.p.employeeName}`} subtitle={open.p.status} onClose={() => setOpen(null)}>
          <p className="text-sm text-gray-300"><span className="text-gray-500">Concern: </span>{open.p.reason || '-'}</p>
          <p className="text-sm text-gray-300 whitespace-pre-line"><span className="text-gray-500">Goals: </span>{open.p.goals || '-'}</p>
          <p className="text-sm text-gray-300"><span className="text-gray-500">Latest review: </span>{open.p.reviewNotes || '-'}</p>
          {open.p.outcome && <p className="text-sm text-gray-300"><span className="text-gray-500">Outcome: </span>{open.p.outcome}</p>}
        </Dialog>
      )}
      {open?.kind === 'review' && (
        <Dialog
          title="PIP review"
          subtitle={open.p.employeeName ?? undefined}
          onClose={() => setOpen(null)}
          onSubmit={() => act.run(() => HrPerformanceService.transitionPip(open.p.id, f.status, f.notes || undefined)).then((ok) => { if (ok) { setOpen(null); onChanged(); } })}
          submitLabel="Record review"
          busy={act.busy}
          error={act.error}
        >
          <div>
            <label className={label}>Decision</label>
            <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className={input}>
              {(PIP_NEXT[open.p.status] ?? []).map((s) => <option key={s} value={s}>{{ active: 'Start the plan', extended: 'Extend', passed: 'Passed', failed: 'Not met', terminated: 'Terminate' }[s] ?? s}</option>)}
            </select>
          </div>
          <div><label className={label}>Review notes</label><textarea value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className={`${input} h-24`} /></div>
          <p className="text-xs text-gray-500"><CheckCircle className="h-3 w-3 inline mr-1" />Outcomes and extensions need notes.</p>
        </Dialog>
      )}
    </div>
  );
}
