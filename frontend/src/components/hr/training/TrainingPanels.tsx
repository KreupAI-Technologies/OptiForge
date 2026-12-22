'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Award, BookOpen, CheckCircle, Clock, Play, Plus, Search, Users, Video, X, XCircle } from 'lucide-react';
import apiClient from '@/lib/api-client';
import {
  Certification,
  CourseProgress,
  ElearningCourse,
  ENROLLMENT_STATUS_LABEL,
  HrTrainingService,
  MIN_ATTENDANCE,
  num,
  PASS_MARK,
  TrainingBatch,
  TrainingBudget,
  TrainingEnrollment,
  TrainingProgram,
  WaitlistEntry,
  AttendanceMark,
} from '@/services/hr-training.service';

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------

const input = 'w-full bg-gray-700 text-white rounded-lg px-3 py-2 border border-gray-600 text-sm';
const label = 'block text-sm text-gray-400 mb-1';
const todayIso = () => new Date().toISOString().slice(0, 10);
const errText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

export function DarkDialog({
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
            <button type="button" onClick={onClose} className="px-4 py-2 border border-gray-600 text-gray-300 rounded-lg hover:bg-gray-700 text-sm">
              Close
            </button>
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

/** Runs an action with busy/error state; returns true on success. */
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

interface EmployeeOption {
  name: string;
  code?: string;
  id?: string;
  department?: string;
}

function useEmployees(): EmployeeOption[] {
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

/** Name box with suggestions from the employee directory; picking one fills code and department. */
function EmployeeFields({
  value,
  onChange,
}: {
  value: { employeeName: string; employeeCode: string; department: string };
  onChange: (v: { employeeName: string; employeeCode: string; department: string; employeeId?: string }) => void;
}) {
  const employees = useEmployees();
  return (
    <>
      <div>
        <label className={label}>Employee</label>
        <input
          list="training-employees"
          value={value.employeeName}
          onChange={(e) => {
            const hit = employees.find((x) => x.name === e.target.value);
            onChange(
              hit
                ? { employeeName: hit.name, employeeCode: hit.code ?? '', department: hit.department ?? '', employeeId: hit.id }
                : { ...value, employeeName: e.target.value },
            );
          }}
          className={input}
          placeholder="Start typing a name"
          required
        />
        <datalist id="training-employees">
          {employees.map((e) => (
            <option key={e.id ?? e.name} value={e.name}>
              {e.code}
            </option>
          ))}
        </datalist>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className={label}>Employee code</label>
          <input value={value.employeeCode} onChange={(e) => onChange({ ...value, employeeCode: e.target.value })} className={input} />
        </div>
        <div>
          <label className={label}>Department</label>
          <input value={value.department} onChange={(e) => onChange({ ...value, department: e.target.value })} className={input} />
        </div>
      </div>
    </>
  );
}

const statusTone = (s?: string | null) => {
  switch (String(s ?? '').toLowerCase()) {
    case 'active':
    case 'approved':
    case 'completed':
      return 'bg-green-900 text-green-300';
    case 'in_progress':
    case 'pending':
    case 'expiring':
    case 'notified':
      return 'bg-yellow-900 text-yellow-300';
    case 'scheduled':
    case 'waiting':
      return 'bg-blue-900 text-blue-300';
    case 'rejected':
    case 'failed':
    case 'expired':
    case 'cancelled':
      return 'bg-red-900 text-red-300';
    default:
      return 'bg-gray-700 text-gray-300';
  }
};

export function Pill({ status, text }: { status?: string | null; text?: string }) {
  return <span className={`px-2 py-0.5 rounded text-xs ${statusTone(status)}`}>{text ?? ENROLLMENT_STATUS_LABEL[String(status)] ?? status ?? '-'}</span>;
}

function Empty({ text }: { text: string }) {
  return <div className="bg-gray-800 rounded-lg p-8 border border-gray-700 text-center text-gray-400 text-sm">{text}</div>;
}

// ---------------------------------------------------------------------------
// Programs
// ---------------------------------------------------------------------------

export function ProgramCatalog({
  programs,
  batches,
  onChanged,
  onEnrol,
  onAdd,
}: {
  programs: TrainingProgram[];
  batches: TrainingBatch[];
  onChanged: () => void;
  onEnrol: (p: TrainingProgram) => void;
  onAdd: () => void;
}) {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [details, setDetails] = useState<TrainingProgram | null>(null);
  const act = useAction();
  const categories = useMemo(() => Array.from(new Set(programs.map((p) => p.category).filter(Boolean))) as string[], [programs]);
  const shown = programs.filter(
    (p) =>
      (!category || p.category === category) &&
      (!status || p.status === status) &&
      (!q || `${p.title} ${p.code} ${p.description}`.toLowerCase().includes(q.toLowerCase())),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold text-white">Program Catalog</h3>
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search programs…" className="pl-9 pr-3 py-2 bg-gray-700 text-white rounded-lg border border-gray-600 text-sm" />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category" className="bg-gray-700 text-gray-200 rounded-lg px-3 py-2 border border-gray-600 text-sm">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="bg-gray-700 text-gray-200 rounded-lg px-3 py-2 border border-gray-600 text-sm">
            <option value="">Any status</option>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="completed">Closed</option>
          </select>
          <button onClick={onAdd} className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm">
            <Plus className="h-4 w-4" />
            Add Program
          </button>
        </div>
      </div>
      {act.error && <div className="rounded-lg border border-red-900 bg-red-900/30 px-4 py-2 text-sm text-red-300">{act.error}</div>}
      {shown.length === 0 ? (
        <Empty text={programs.length ? 'No program matches the filters.' : 'No training programs yet. Add the first one.'} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {shown.map((p) => {
            const full = num(p.capacity) > 0 && num(p.enrolled) >= num(p.capacity);
            return (
              <div key={p.id} className="bg-gray-800 rounded-lg p-4 border border-gray-700 flex flex-col">
                <div className="flex items-start justify-between mb-2">
                  <span className="px-2 py-0.5 rounded text-xs bg-blue-900 text-blue-300">{p.category || 'General'}</span>
                  <Pill status={p.status} text={p.status === 'completed' ? 'closed' : p.status} />
                </div>
                <h4 className="text-white font-medium">{p.title}</h4>
                <p className="text-xs text-gray-500 mb-1">{p.code}</p>
                <p className="text-sm text-gray-400 mb-3 line-clamp-2">{p.description}</p>
                <div className="flex flex-wrap items-center gap-4 text-xs text-gray-400 mb-3">
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{num(p.duration)}h</span>
                  <span className="flex items-center gap-1"><Users className="h-3 w-3" />{num(p.enrolled)}{num(p.capacity) > 0 ? `/${num(p.capacity)}` : ''} seats taken</span>
                  {p.certification && <span className="flex items-center gap-1 text-green-400"><Award className="h-3 w-3" />Certificate</span>}
                </div>
                <div className="mt-auto flex flex-wrap gap-2">
                  {p.status === 'active' && (
                    <button onClick={() => onEnrol(p)} className="flex-1 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm">
                      {full ? 'Join waitlist' : 'Enroll'}
                    </button>
                  )}
                  {p.status === 'draft' && (
                    <button disabled={act.busy} onClick={() => act.run(() => HrTrainingService.publishProgram(p.id)).then((ok) => ok && onChanged())} className="flex-1 px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm disabled:opacity-50">
                      Publish
                    </button>
                  )}
                  <button onClick={() => setDetails(p)} className="px-3 py-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 text-sm">
                    Details
                  </button>
                  {p.status === 'active' && (
                    <button disabled={act.busy} onClick={() => act.run(() => HrTrainingService.closeProgram(p.id)).then((ok) => ok && onChanged())} className="px-3 py-2 bg-gray-700 text-gray-300 rounded-lg hover:bg-gray-600 text-sm disabled:opacity-50">
                      Close
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {details && (
        <DarkDialog title={details.title ?? 'Program'} subtitle={details.code ?? undefined} onClose={() => setDetails(null)}>
          <p className="text-sm text-gray-300 whitespace-pre-line">{details.description || 'No description.'}</p>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {[
              ['Category', details.category],
              ['Level', details.level],
              ['Mode', details.mode],
              ['Instructor', details.instructor],
              ['Duration', `${num(details.duration)} hours`],
              ['Seats', `${num(details.enrolled)} taken${num(details.capacity) ? ` of ${num(details.capacity)}` : ''}`],
              ['Cost / participant', details.cost != null ? `₹${num(details.cost).toLocaleString('en-IN')}` : '-'],
              ['Certificate', details.certification ? 'Yes, on passing' : 'No'],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-xs text-gray-500">{k}</dt>
                <dd className="text-white">{v || '-'}</dd>
              </div>
            ))}
          </dl>
          <div>
            <p className="text-xs text-gray-500 mb-1">Batches</p>
            {batches.filter((b) => b.programId === details.id).length === 0 ? (
              <p className="text-sm text-gray-400">No batch scheduled.</p>
            ) : (
              <ul className="text-sm text-gray-300 space-y-1">
                {batches.filter((b) => b.programId === details.id).map((b) => (
                  <li key={b.id}>
                    {b.title} · {b.startDate ?? '?'} – {b.endDate ?? '?'} · {num(b.enrolled)}/{num(b.capacity) || '∞'} · {b.status}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </DarkDialog>
      )}
    </div>
  );
}

export function ProgramForm({ onSaved }: { onSaved: () => void }) {
  const blank = { title: '', code: '', category: 'technical', mode: 'classroom', duration: '', capacity: '', instructor: '', cost: '', description: '', level: 'beginner', certification: false };
  const [f, setF] = useState(blank);
  const [done, setDone] = useState<string | null>(null);
  const act = useAction();
  const save = (publish: boolean) =>
    act
      .run(async () => {
        if (!f.title.trim()) throw new Error('Give the program a name');
        const p = await HrTrainingService.createProgram({
          title: (f.title ?? '').trim(),
          code: (f.code ?? '').trim() || undefined,
          category: f.category,
          mode: f.mode,
          level: f.level,
          duration: f.duration ? Number(f.duration) : undefined,
          capacity: f.capacity ? Number(f.capacity) : undefined,
          cost: f.cost ? Number(f.cost) : undefined,
          instructor: f.instructor || undefined,
          description: f.description || undefined,
          certification: f.certification,
          enrolled: 0,
          status: 'draft',
        });
        if (publish) await HrTrainingService.publishProgram(p.id);
        setDone(`${p.title} saved${publish ? ' and published' : ' as a draft'}.`);
      })
      .then((ok) => {
        if (ok) {
          setF(blank);
          onSaved();
        }
      });

  return (
    <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
      <h3 className="text-lg font-semibold text-white mb-4">Create Training Program</h3>
      {done && <div className="mb-3 rounded-lg border border-green-900 bg-green-900/30 px-4 py-2 text-sm text-green-300">{done}</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className={label}>Program Name</label>
          <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={input} placeholder="Enter program name" />
        </div>
        <div>
          <label className={label}>Code (optional)</label>
          <input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} className={input} placeholder="TRN-…" />
        </div>
        <div>
          <label className={label}>Category</label>
          <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} className={input}>
            <option value="technical">Technical</option>
            <option value="soft_skills">Soft Skills</option>
            <option value="leadership">Leadership</option>
            <option value="compliance">Compliance</option>
            <option value="safety">Safety</option>
          </select>
        </div>
        <div>
          <label className={label}>Training Type</label>
          <select value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })} className={input}>
            <option value="classroom">Classroom</option>
            <option value="virtual">Virtual</option>
            <option value="e_learning">E-Learning</option>
            <option value="workshop">Workshop</option>
            <option value="external">External</option>
          </select>
        </div>
        <div>
          <label className={label}>Duration (Hours)</label>
          <input type="number" min={0} value={f.duration} onChange={(e) => setF({ ...f, duration: e.target.value })} className={input} placeholder="8" />
        </div>
        <div>
          <label className={label}>Max Participants</label>
          <input type="number" min={0} value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} className={input} placeholder="20" />
        </div>
        <div>
          <label className={label}>Instructor</label>
          <input value={f.instructor} onChange={(e) => setF({ ...f, instructor: e.target.value })} className={input} placeholder="Instructor name" />
        </div>
        <div>
          <label className={label}>Cost per participant (₹)</label>
          <input type="number" min={0} value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} className={input} />
        </div>
        <div className="md:col-span-2">
          <label className={label}>Description and objectives</label>
          <textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={`${input} h-24`} placeholder="What participants will learn" />
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-300">
          <input type="checkbox" checked={f.certification} onChange={(e) => setF({ ...f, certification: e.target.checked })} className="rounded" />
          Certificate on passing (score {PASS_MARK}+ and {MIN_ATTENDANCE}% attendance)
        </label>
      </div>
      {act.error && <div className="mt-3 rounded-lg border border-red-900 bg-red-900/30 px-4 py-2 text-sm text-red-300">{act.error}</div>}
      <div className="flex gap-2 mt-4">
        <button disabled={act.busy} onClick={() => save(false)} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">Save as Draft</button>
        <button disabled={act.busy} onClick={() => save(true)} className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50">Publish</button>
      </div>
    </div>
  );
}

export function BatchList({
  programs,
  batches,
  enrollments,
  onChanged,
}: {
  programs: TrainingProgram[];
  batches: TrainingBatch[];
  enrollments: TrainingEnrollment[];
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState<TrainingBatch | 'new' | null>(null);
  const [viewing, setViewing] = useState<TrainingBatch | null>(null);
  const [f, setF] = useState({ programId: '', title: '', startDate: '', endDate: '', capacity: '', location: '', trainer: '', status: 'scheduled' });
  const act = useAction();
  const programName = (id?: string | null) => programs.find((p) => p.id === id)?.title ?? '-';

  const open = (b: TrainingBatch | 'new') => {
    act.setError(null);
    setEditing(b);
    setF(
      b === 'new'
        ? { programId: programs.find((p) => p.status === 'active')?.id ?? programs[0]?.id ?? '', title: '', startDate: '', endDate: '', capacity: '', location: '', trainer: '', status: 'scheduled' }
        : {
            programId: b.programId ?? '',
            title: b.title ?? '',
            startDate: b.startDate ?? '',
            endDate: b.endDate ?? '',
            capacity: b.capacity != null ? String(b.capacity) : '',
            location: b.location ?? '',
            trainer: b.trainer ?? '',
            status: b.status ?? 'scheduled',
          },
    );
  };

  const save = () =>
    act
      .run(async () => {
        if (!f.programId) throw new Error('Pick the program');
        if (!f.title.trim()) throw new Error('Name the batch');
        if (f.startDate && f.endDate && f.endDate < f.startDate) throw new Error('The batch ends before it starts');
        const body = {
          programId: f.programId,
          title: (f.title ?? '').trim(),
          startDate: f.startDate || undefined,
          endDate: f.endDate || undefined,
          capacity: f.capacity ? Number(f.capacity) : undefined,
          location: f.location || undefined,
          trainer: f.trainer || undefined,
          status: f.status,
        };
        if (editing === 'new') await HrTrainingService.createBatch({ ...body, enrolled: 0 });
        else if (editing) await HrTrainingService.updateBatch(editing.id, body);
      })
      .then((ok) => {
        if (ok) {
          setEditing(null);
          onChanged();
        }
      });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white">Training Schedule</h3>
        <button onClick={() => open('new')} className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm">
          <Plus className="h-4 w-4" />
          Create Schedule
        </button>
      </div>
      {batches.length === 0 ? (
        <Empty text="No batch scheduled yet." />
      ) : (
        <div className="space-y-3">
          {batches.map((b) => (
            <div key={b.id} className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h4 className="text-white font-medium">{b.title}</h4>
                  <p className="text-sm text-gray-400">{programName(b.programId)}</p>
                </div>
                <Pill status={b.status} text={b.status ?? 'scheduled'} />
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                <div><p className="text-xs text-gray-400">Dates</p><p className="text-white">{b.startDate ?? '?'} – {b.endDate ?? '?'}</p></div>
                <div><p className="text-xs text-gray-400">Location</p><p className="text-white">{b.location || 'TBD'}</p></div>
                <div><p className="text-xs text-gray-400">Trainer</p><p className="text-white">{b.trainer || 'TBD'}</p></div>
                <div><p className="text-xs text-gray-400">Seats</p><p className="text-white">{num(b.enrolled)}/{num(b.capacity) || '∞'}</p></div>
              </div>
              <div className="flex justify-end gap-3 mt-3 pt-3 border-t border-gray-700">
                <button onClick={() => setViewing(b)} className="text-blue-400 hover:text-blue-300 text-sm">View</button>
                <button onClick={() => open(b)} className="text-green-400 hover:text-green-300 text-sm">Manage</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {editing && (
        <DarkDialog title={editing === 'new' ? 'Create Schedule' : `Manage ${editing.title}`} onClose={() => setEditing(null)} onSubmit={save} submitLabel="Save" busy={act.busy} error={act.error}>
          <div>
            <label className={label}>Program</label>
            <select value={f.programId} onChange={(e) => setF({ ...f, programId: e.target.value })} className={input} disabled={editing !== 'new'}>
              <option value="">Select a program…</option>
              {programs.map((p) => (
                <option key={p.id} value={p.id}>{p.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label}>Batch name</label>
            <input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={input} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className={label}>Start date</label><input type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} className={input} /></div>
            <div><label className={label}>End date</label><input type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} className={input} /></div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className={label}>Seats</label><input type="number" min={0} value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} className={input} /></div>
            <div>
              <label className={label}>Status</label>
              <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} className={input}>
                <option value="scheduled">Scheduled</option>
                <option value="in_progress">In progress</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
          </div>
          <div><label className={label}>Location</label><input value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} className={input} /></div>
          <div><label className={label}>Trainer</label><input value={f.trainer} onChange={(e) => setF({ ...f, trainer: e.target.value })} className={input} /></div>
        </DarkDialog>
      )}
      {viewing && (
        <DarkDialog title={viewing.title ?? 'Batch'} subtitle={programName(viewing.programId)} onClose={() => setViewing(null)}>
          {enrollments.filter((e) => e.scheduleId === viewing.id).length === 0 ? (
            <p className="text-sm text-gray-400">Nobody is enrolled in this batch yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-gray-500"><th className="py-1">Participant</th><th>Status</th><th>Attendance</th></tr></thead>
              <tbody>
                {enrollments.filter((e) => e.scheduleId === viewing.id).map((e) => (
                  <tr key={e.id} className="border-t border-gray-700">
                    <td className="py-1 text-white">{e.employeeName}</td>
                    <td><Pill status={e.status} /></td>
                    <td className="text-gray-300">{e.attendance ?? 0}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </DarkDialog>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Enrolment
// ---------------------------------------------------------------------------

export function EnrolDialog({
  program,
  batches,
  onClose,
  onDone,
}: {
  program: TrainingProgram;
  batches: TrainingBatch[];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const own = batches.filter((b) => b.programId === program.id && !['completed', 'cancelled'].includes(String(b.status)));
  const [who, setWho] = useState<{ employeeName: string; employeeCode: string; department: string; employeeId?: string }>({ employeeName: '', employeeCode: '', department: '' });
  const [scheduleId, setScheduleId] = useState(own[0]?.id ?? '');
  const [justification, setJustification] = useState('');
  const act = useAction();
  const submit = () =>
    act
      .run(async () => {
        const res = await HrTrainingService.enrol(program.id, {
          employeeName: (who.employeeName ?? '').trim(),
          employeeCode: who.employeeCode || undefined,
          employeeId: who.employeeId,
          department: who.department || undefined,
          scheduleId: scheduleId || undefined,
          justification: justification || undefined,
        });
        onDone(
          res.outcome === 'waitlisted'
            ? `${who.employeeName} is on the waitlist at position ${res.waitlist.position}.`
            : `${who.employeeName}'s enrolment is awaiting approval.`,
        );
      }, 'Failed to enrol')
      .then((ok) => ok && onClose());

  return (
    <DarkDialog title="Enroll in Training" subtitle={program.title ?? undefined} onClose={onClose} onSubmit={submit} submitLabel="Submit Enrollment Request" busy={act.busy} error={act.error}>
      <EmployeeFields value={who} onChange={setWho} />
      <div>
        <label className={label}>Batch</label>
        <select value={scheduleId} onChange={(e) => setScheduleId(e.target.value)} className={input}>
          <option value="">No specific batch</option>
          {own.map((b) => (
            <option key={b.id} value={b.id}>
              {b.title} ({b.startDate ?? '?'}) · {num(b.enrolled)}/{num(b.capacity) || '∞'}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className={label}>Justification (optional)</label>
        <textarea value={justification} onChange={(e) => setJustification(e.target.value)} className={`${input} h-20`} placeholder="Why should they attend?" />
      </div>
    </DarkDialog>
  );
}

export function EnrolForm({ programs, batches, onDone }: { programs: TrainingProgram[]; batches: TrainingBatch[]; onDone: () => void }) {
  const active = programs.filter((p) => p.status === 'active');
  const [programId, setProgramId] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const program = active.find((p) => p.id === programId);
  return (
    <div className="bg-gray-800 rounded-lg p-6 border border-gray-700 space-y-4">
      <h3 className="text-lg font-semibold text-white">Enroll in Training</h3>
      {message && <div className="rounded-lg border border-green-900 bg-green-900/30 px-4 py-2 text-sm text-green-300">{message}</div>}
      <div>
        <label className={label}>Select Training Program</label>
        <select value={programId} onChange={(e) => setProgramId(e.target.value)} className={input}>
          <option value="">Select a program…</option>
          {active.map((p) => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </select>
        {active.length === 0 && <p className="text-xs text-gray-500 mt-1">No program is open for enrolment; publish one first.</p>}
      </div>
      {program && (
        <EnrolDialog
          program={program}
          batches={batches}
          onClose={() => setProgramId('')}
          onDone={(m) => {
            setMessage(m);
            onDone();
          }}
        />
      )}
    </div>
  );
}

type EnrolAction = 'reject' | 'attendance' | 'complete' | 'view';

export function EnrolmentTable({
  enrollments,
  title,
  onChanged,
}: {
  enrollments: TrainingEnrollment[];
  title: string;
  onChanged: () => void;
}) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState<{ kind: EnrolAction; e: TrainingEnrollment } | null>(null);
  const [form, setForm] = useState({ reason: '', date: todayIso(), mark: 'present', note: '', score: '', expiry: '' });
  const [marks, setMarks] = useState<AttendanceMark[]>([]);
  const act = useAction();
  const quick = useAction();

  const shown = enrollments.filter(
    (e) => (!status || e.status === status) && (!q || `${e.employeeName} ${e.employeeCode} ${e.programTitle}`.toLowerCase().includes(q.toLowerCase())),
  );

  const show = (kind: EnrolAction, e: TrainingEnrollment) => {
    act.setError(null);
    setForm({ reason: '', date: todayIso(), mark: 'present', note: '', score: '', expiry: '' });
    setOpen({ kind, e });
    if (kind === 'view' || kind === 'attendance') HrTrainingService.attendance(e.id).then(setMarks).catch(() => setMarks([]));
  };

  const submit = () => {
    if (!open) return;
    const { kind, e } = open;
    act
      .run(async () => {
        if (kind === 'reject') await HrTrainingService.reject(e.id, form.reason);
        if (kind === 'attendance') await HrTrainingService.markAttendance(e.id, { date: form.date, status: form.mark, note: form.note || undefined });
        if (kind === 'complete') {
          if (form.score === '') throw new Error('Enter the final score');
          await HrTrainingService.complete(e.id, { score: Number(form.score), certificateExpiry: form.expiry || undefined, note: form.note || undefined });
        }
      })
      .then((ok) => {
        if (ok) {
          setOpen(null);
          onChanged();
        }
      });
  };

  const one = (fn: () => Promise<unknown>) => quick.run(fn).then((ok) => ok && onChanged());

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold text-white">{title}</h3>
        <div className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search participant or program…" className="px-3 py-2 bg-gray-700 text-white rounded-lg border border-gray-600 text-sm" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="bg-gray-700 text-gray-200 rounded-lg px-3 py-2 border border-gray-600 text-sm">
            <option value="">All statuses</option>
            {Object.entries(ENROLLMENT_STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
      </div>
      {quick.error && <div className="rounded-lg border border-red-900 bg-red-900/30 px-4 py-2 text-sm text-red-300">{quick.error}</div>}
      {shown.length === 0 ? (
        <Empty text="No enrolments." />
      ) : (
        <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-900">
              <tr>
                {['Participant', 'Program', 'Dates', 'Status', 'Attendance', 'Score', 'Certificate', 'Actions'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700">
              {shown.map((e) => (
                <tr key={e.id}>
                  <td className="px-4 py-3"><p className="text-white">{e.employeeName}</p><p className="text-xs text-gray-500">{e.employeeCode ?? ''} {e.department ?? ''}</p></td>
                  <td className="px-4 py-3 text-gray-300">{e.programTitle}</td>
                  <td className="px-4 py-3 text-gray-300 text-sm">{e.startDate ? `${e.startDate} – ${e.endDate ?? ''}` : '-'}</td>
                  <td className="px-4 py-3"><Pill status={e.status} /></td>
                  <td className="px-4 py-3 text-gray-300">{e.attendance ?? 0}%</td>
                  <td className="px-4 py-3 text-white">{e.score != null ? num(e.score) : '-'}</td>
                  <td className="px-4 py-3">{e.certificateId ? <span className="text-green-400 flex items-center gap-1"><Award className="h-4 w-4" />Issued</span> : <span className="text-gray-500">-</span>}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2 text-sm">
                      {e.status === 'pending' && (
                        <>
                          <button disabled={quick.busy} onClick={() => one(() => HrTrainingService.approve(e.id))} className="text-green-400 hover:text-green-300 flex items-center gap-1"><CheckCircle className="h-4 w-4" />Approve</button>
                          <button onClick={() => show('reject', e)} className="text-red-400 hover:text-red-300 flex items-center gap-1"><XCircle className="h-4 w-4" />Reject</button>
                        </>
                      )}
                      {['approved', 'in_progress'].includes(e.status) && (
                        <>
                          <button onClick={() => show('attendance', e)} className="text-blue-400 hover:text-blue-300">Attendance</button>
                          <button onClick={() => show('complete', e)} className="text-green-400 hover:text-green-300">Complete</button>
                        </>
                      )}
                      {['pending', 'approved'].includes(e.status) && (
                        <button disabled={quick.busy} onClick={() => one(() => HrTrainingService.cancel(e.id))} className="text-gray-400 hover:text-gray-300">Cancel</button>
                      )}
                      <button onClick={() => show('view', e)} className="text-blue-400 hover:text-blue-300">View</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open?.kind === 'reject' && (
        <DarkDialog title="Reject enrolment" subtitle={`${open.e.employeeName} · ${open.e.programTitle}`} onClose={() => setOpen(null)} onSubmit={submit} submitLabel="Reject" busy={act.busy} error={act.error}>
          <div><label className={label}>Reason</label><textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} className={`${input} h-20`} required /></div>
        </DarkDialog>
      )}
      {open?.kind === 'attendance' && (
        <DarkDialog title="Record attendance" subtitle={`${open.e.employeeName} · ${open.e.programTitle} · now ${open.e.attendance ?? 0}%`} onClose={() => setOpen(null)} onSubmit={submit} submitLabel="Save attendance" busy={act.busy} error={act.error}>
          <div className="grid grid-cols-2 gap-2">
            <div><label className={label}>Session date</label><input type="date" max={todayIso()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={input} /></div>
            <div>
              <label className={label}>Mark</label>
              <select value={form.mark} onChange={(e) => setForm({ ...form, mark: e.target.value })} className={input}>
                <option value="present">Present</option>
                <option value="late">Late</option>
                <option value="absent">Absent</option>
                <option value="excused">Excused</option>
              </select>
            </div>
          </div>
          <div><label className={label}>Note</label><input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={input} /></div>
          {marks.length > 0 && <p className="text-xs text-gray-400">Recorded: {marks.map((m) => `${m.date} ${m.status}`).join(', ')}</p>}
        </DarkDialog>
      )}
      {open?.kind === 'complete' && (
        <DarkDialog title="Complete training" subtitle={`${open.e.employeeName} · ${open.e.programTitle}`} onClose={() => setOpen(null)} onSubmit={submit} submitLabel="Record result" busy={act.busy} error={act.error}>
          <p className="text-xs text-gray-400">Passing needs a score of {PASS_MARK}+ and {MIN_ATTENDANCE}% attendance (now {open.e.attendance ?? 0}%). A pass on a certifying program issues a certificate.</p>
          <div className="grid grid-cols-2 gap-2">
            <div><label className={label}>Final score (0–100)</label><input type="number" min={0} max={100} value={form.score} onChange={(e) => setForm({ ...form, score: e.target.value })} className={input} required /></div>
            <div><label className={label}>Certificate valid until (optional)</label><input type="date" min={todayIso()} value={form.expiry} onChange={(e) => setForm({ ...form, expiry: e.target.value })} className={input} /></div>
          </div>
          <div><label className={label}>Remarks</label><input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} className={input} /></div>
        </DarkDialog>
      )}
      {open?.kind === 'view' && (
        <DarkDialog title={open.e.programTitle ?? 'Enrolment'} subtitle={open.e.employeeName ?? undefined} onClose={() => setOpen(null)}>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {[
              ['Status', ENROLLMENT_STATUS_LABEL[open.e.status] ?? open.e.status],
              ['Requested', open.e.createdAt?.slice(0, 10)],
              ['Decided by', open.e.decidedBy],
              ['Note', open.e.decisionNote],
              ['Justification', open.e.justification],
              ['Attendance', `${open.e.attendance ?? 0}%`],
              ['Score', open.e.score != null ? String(num(open.e.score)) : '-'],
              ['Completed', open.e.completedAt?.slice(0, 10)],
            ].map(([k, v]) => (
              <div key={k as string}><dt className="text-xs text-gray-500">{k}</dt><dd className="text-white">{v || '-'}</dd></div>
            ))}
          </dl>
          <div>
            <p className="text-xs text-gray-500 mb-1">Attendance record</p>
            {marks.length === 0 ? <p className="text-sm text-gray-400">No session recorded.</p> : (
              <ul className="text-sm text-gray-300">{marks.map((m) => <li key={m.id}>{m.date}: {m.status}{m.note ? ` (${m.note})` : ''}</li>)}</ul>
            )}
          </div>
        </DarkDialog>
      )}
    </div>
  );
}

export function WaitlistTable({ entries, programs }: { entries: WaitlistEntry[]; programs: TrainingProgram[] }) {
  const name = (id?: string | null) => programs.find((p) => p.id === id)?.title ?? '-';
  if (!entries.length) return <Empty text="Nobody is waiting for a seat." />;
  return (
    <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="bg-gray-900"><tr>{['#', 'Employee', 'Program', 'Status', 'Notified'].map((h) => <th key={h} className="px-4 py-3 text-left text-xs text-gray-400 uppercase">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-gray-700">
          {entries.map((w) => (
            <tr key={w.id}>
              <td className="px-4 py-3 text-gray-300">{w.position}</td>
              <td className="px-4 py-3 text-white">{w.employeeName}</td>
              <td className="px-4 py-3 text-gray-300">{name(w.programId)}</td>
              <td className="px-4 py-3"><Pill status={w.status} text={w.status === 'notified' ? 'seat free, notified' : w.status} /></td>
              <td className="px-4 py-3 text-gray-400">{w.notifiedAt ? String(w.notifiedAt).slice(0, 10) : '-'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Certifications
// ---------------------------------------------------------------------------

export const certState = (c: Certification): string => {
  if (!c.expiryDate) return c.status;
  const days = (new Date(c.expiryDate).getTime() - Date.now()) / 86_400_000;
  if (days < 0) return 'expired';
  if (days <= 60) return 'expiring';
  return c.status;
};

export function CertificationsPanel({ certifications, onChanged }: { certifications: Certification[]; onChanged: () => void }) {
  const [adding, setAdding] = useState(false);
  const [renewing, setRenewing] = useState<Certification | null>(null);
  const [who, setWho] = useState<{ employeeName: string; employeeCode: string; department: string; employeeId?: string }>({ employeeName: '', employeeCode: '', department: '' });
  const [f, setF] = useState({ name: '', issuer: '', issueDate: todayIso(), expiryDate: '', newExpiry: '', cost: '', remarks: '' });
  const act = useAction();

  const add = () =>
    act
      .run(async () => {
        if (!f.name.trim() || !who.employeeName.trim()) throw new Error('Name the certification and the employee');
        if (f.expiryDate && f.expiryDate <= f.issueDate) throw new Error('The expiry must be after the issue date');
        await HrTrainingService.createCertification({
          name: (f.name ?? '').trim(),
          issuer: f.issuer || undefined,
          issueDate: f.issueDate,
          expiryDate: f.expiryDate || undefined,
          employeeName: (who.employeeName ?? '').trim(),
          employeeCode: who.employeeCode || undefined,
          employeeId: who.employeeId,
          status: 'active',
        });
      })
      .then((ok) => {
        if (ok) {
          setAdding(false);
          onChanged();
        }
      });

  const renew = () =>
    act
      .run(async () => {
        if (!renewing) return;
        if (!f.newExpiry || f.newExpiry <= todayIso()) throw new Error('The new expiry must be in the future');
        await HrTrainingService.renewCertification(renewing.id, { newExpiryDate: f.newExpiry, cost: f.cost ? Number(f.cost) : undefined, remarks: f.remarks || undefined });
      })
      .then((ok) => {
        if (ok) {
          setRenewing(null);
          onChanged();
        }
      });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-white">Certification Tracking</h3>
        <button
          onClick={() => {
            act.setError(null);
            setF({ name: '', issuer: '', issueDate: todayIso(), expiryDate: '', newExpiry: '', cost: '', remarks: '' });
            setWho({ employeeName: '', employeeCode: '', department: '' });
            setAdding(true);
          }}
          className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
        >
          <Plus className="h-4 w-4" />
          Add Certification
        </button>
      </div>
      {certifications.length === 0 ? (
        <Empty text="No certification recorded. Passing a certifying program adds one automatically." />
      ) : (
        <div className="space-y-3">
          {certifications.map((c) => {
            const state = certState(c);
            return (
              <div key={c.id} className="bg-gray-800 rounded-lg p-4 border border-gray-700">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-blue-900 rounded-full flex items-center justify-center"><Award className="h-5 w-5 text-blue-300" /></div>
                    <div><h4 className="text-white font-medium">{c.name}</h4><p className="text-sm text-gray-400">{c.issuer}</p></div>
                  </div>
                  <Pill status={state} text={state === 'expiring' ? 'renewal due' : state} />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                  <div><p className="text-xs text-gray-400">Employee</p><p className="text-white">{c.employeeName}</p></div>
                  <div><p className="text-xs text-gray-400">Code</p><p className="text-white">{c.employeeCode || '-'}</p></div>
                  <div><p className="text-xs text-gray-400">Issued</p><p className="text-white">{c.issueDate || '-'}</p></div>
                  <div><p className="text-xs text-gray-400">Expires</p><p className={state === 'active' ? 'text-white' : 'text-yellow-400'}>{c.expiryDate || 'No expiry'}</p></div>
                </div>
                {c.expiryDate && (
                  <div className="mt-3 pt-3 border-t border-gray-700">
                    <button
                      onClick={() => {
                        act.setError(null);
                        setF((x) => ({ ...x, newExpiry: '', cost: '', remarks: '' }));
                        setRenewing(c);
                      }}
                      className="text-blue-400 hover:text-blue-300 text-sm"
                    >
                      Renew Certification
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      {adding && (
        <DarkDialog title="Add certification" onClose={() => setAdding(false)} onSubmit={add} submitLabel="Add" busy={act.busy} error={act.error}>
          <EmployeeFields value={who} onChange={setWho} />
          <div><label className={label}>Certification</label><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={input} required /></div>
          <div><label className={label}>Issued by</label><input value={f.issuer} onChange={(e) => setF({ ...f, issuer: e.target.value })} className={input} /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className={label}>Issue date</label><input type="date" value={f.issueDate} onChange={(e) => setF({ ...f, issueDate: e.target.value })} className={input} /></div>
            <div><label className={label}>Expiry date</label><input type="date" value={f.expiryDate} onChange={(e) => setF({ ...f, expiryDate: e.target.value })} className={input} /></div>
          </div>
        </DarkDialog>
      )}
      {renewing && (
        <DarkDialog title="Renew certification" subtitle={`${renewing.name} · ${renewing.employeeName}`} onClose={() => setRenewing(null)} onSubmit={renew} submitLabel="Renew" busy={act.busy} error={act.error}>
          <div className="grid grid-cols-2 gap-2">
            <div><label className={label}>New expiry</label><input type="date" min={todayIso()} value={f.newExpiry} onChange={(e) => setF({ ...f, newExpiry: e.target.value })} className={input} required /></div>
            <div><label className={label}>Renewal cost (₹)</label><input type="number" min={0} value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} className={input} /></div>
          </div>
          <div><label className={label}>Remarks</label><input value={f.remarks} onChange={(e) => setF({ ...f, remarks: e.target.value })} className={input} /></div>
        </DarkDialog>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// E-learning
// ---------------------------------------------------------------------------

export function CoursesPanel({
  courses,
  progress,
  view,
  onChanged,
}: {
  courses: ElearningCourse[];
  progress: CourseProgress[];
  view: 'library' | 'progress';
  onChanged: () => void;
}) {
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [starting, setStarting] = useState<ElearningCourse | null>(null);
  const [who, setWho] = useState<{ employeeName: string; employeeCode: string; department: string; employeeId?: string }>({ employeeName: '', employeeCode: '', department: '' });
  const act = useAction();
  const categories = Array.from(new Set(courses.map((c) => c.category).filter(Boolean))) as string[];
  const title = (id?: string) => courses.find((c) => c.id === id)?.title ?? '-';

  if (view === 'progress') {
    return progress.length === 0 ? (
      <Empty text="Nobody has started a course yet." />
    ) : (
      <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-900"><tr>{['Learner', 'Course', 'Started', 'Lessons', 'Progress', 'Status'].map((h) => <th key={h} className="px-4 py-3 text-left text-xs text-gray-400 uppercase">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-gray-700">
            {progress.map((p) => (
              <tr key={p.id}>
                <td className="px-4 py-3 text-white">{p.employeeName ?? '-'}</td>
                <td className="px-4 py-3 text-gray-300">{title(p.courseId)}</td>
                <td className="px-4 py-3 text-gray-400">{p.enrollmentDate ?? '-'}</td>
                <td className="px-4 py-3 text-gray-300">{p.completedLessons ?? 0}/{p.totalLessons ?? 0}</td>
                <td className="px-4 py-3 text-gray-300">{Math.round(num(p.progressPct))}%</td>
                <td className="px-4 py-3"><Pill status={p.status} text={String(p.status ?? '').replace('_', ' ')} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  const shown = courses.filter((c) => (!category || c.category === category) && (!q || `${c.title} ${c.description}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold text-white">Course Library</h3>
        <div className="flex gap-2">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search courses..." className="pl-9 pr-4 py-2 bg-gray-700 text-white rounded-lg border border-gray-600 text-sm" />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category" className="bg-gray-700 text-gray-200 rounded-lg px-3 py-2 border border-gray-600 text-sm">
            <option value="">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>
      {shown.length === 0 ? (
        <Empty text={courses.length ? 'No course matches.' : 'The course library is empty.'} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {shown.map((c) => (
            <div key={c.id} className="bg-gray-800 rounded-lg overflow-hidden border border-gray-700">
              <div className="h-24 bg-gradient-to-br from-blue-900 to-purple-900 flex items-center justify-center"><Video className="h-10 w-10 text-white opacity-50" /></div>
              <div className="p-4">
                <span className="px-2 py-0.5 rounded text-xs bg-blue-900 text-blue-300">{c.category || 'General'}</span>
                <h4 className="text-white font-medium mt-2 mb-1">{c.title}</h4>
                <p className="text-sm text-gray-400 line-clamp-2 mb-3">{c.description}</p>
                <div className="flex items-center gap-4 text-xs text-gray-400 mb-3">
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{num(c.duration)}h</span>
                  <span className="flex items-center gap-1"><BookOpen className="h-3 w-3" />{c.modules ?? 0} modules</span>
                  <span className="flex items-center gap-1"><Users className="h-3 w-3" />{c.enrolled ?? 0}</span>
                </div>
                <button
                  onClick={() => {
                    act.setError(null);
                    setStarting(c);
                  }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
                >
                  <Play className="h-4 w-4" />
                  Start Course
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      {starting && (
        <DarkDialog
          title="Start course"
          subtitle={starting.title ?? undefined}
          onClose={() => setStarting(null)}
          onSubmit={() =>
            act
              .run(async () => {
                if (!who.employeeName.trim()) throw new Error('Who is taking the course?');
                const already = progress.find((p) => p.courseId === starting.id && (p.employeeName ?? '').toLowerCase() === (who.employeeName ?? '').trim().toLowerCase());
                if (already) throw new Error(`${who.employeeName} already started this course (${Math.round(num(already.progressPct))}% done)`);
                await HrTrainingService.startCourse(starting.id, { employeeName: (who.employeeName ?? '').trim(), employeeId: who.employeeId ?? (who.employeeCode || undefined) });
              })
              .then((ok) => {
                if (ok) {
                  setStarting(null);
                  onChanged();
                }
              })
          }
          submitLabel="Start"
          busy={act.busy}
          error={act.error}
        >
          <EmployeeFields value={who} onChange={setWho} />
        </DarkDialog>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Budget
// ---------------------------------------------------------------------------

export function BudgetPanel({ budgets, onChanged }: { budgets: TrainingBudget[]; onChanged: () => void }) {
  const [adding, setAdding] = useState(false);
  const year = new Date().getFullYear();
  const [f, setF] = useState({ fiscalYear: `${year}-${year + 1}`, budgetType: 'company', departmentName: '', allocatedAmount: '', periodStart: `${year}-04-01`, periodEnd: `${year + 1}-03-31`, notes: '' });
  const act = useAction();
  const save = () =>
    act
      .run(async () => {
        const amount = Number(f.allocatedAmount);
        if (!(amount > 0)) throw new Error('Enter the amount to allocate');
        if (f.periodEnd < f.periodStart) throw new Error('The period ends before it starts');
        if (f.budgetType === 'department' && !f.departmentName.trim()) throw new Error('Name the department');
        const clash = budgets.find((b) => b.fiscalYear === f.fiscalYear && b.budgetType === f.budgetType && (b.departmentName ?? '') === (f.departmentName ?? '').trim() && b.status !== 'closed');
        if (clash) throw new Error(`${clash.budgetCode} already covers ${f.fiscalYear}; edit that one instead`);
        await HrTrainingService.createBudget({
          fiscalYear: f.fiscalYear,
          budgetType: f.budgetType,
          departmentName: (f.departmentName ?? '').trim() || undefined,
          allocatedAmount: amount,
          periodStart: f.periodStart,
          periodEnd: f.periodEnd,
          notes: f.notes || undefined,
          status: 'active',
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
        <h3 className="text-lg font-semibold text-white">Budget Allocation</h3>
        <button onClick={() => { act.setError(null); setAdding(true); }} className="flex items-center gap-2 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm">
          <Plus className="h-4 w-4" />
          Create Budget
        </button>
      </div>
      {budgets.length === 0 ? (
        <Empty text="No training budget allocated." />
      ) : (
        <div className="space-y-4">
          {budgets.map((b) => {
            const alloc = num(b.allocatedAmount);
            const used = num(b.utilizedAmount);
            const pct = alloc ? Math.min(100, (used / alloc) * 100) : 0;
            return (
              <div key={b.id} className="bg-gray-800 rounded-lg p-4 border border-gray-700">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h4 className="text-white font-medium">{b.departmentName || (b.budgetType === 'company' ? 'Company-wide' : b.budgetType)}</h4>
                    <p className="text-sm text-gray-400">{b.budgetCode} | FY {b.fiscalYear}</p>
                  </div>
                  <Pill status={b.status} text={b.status} />
                </div>
                <div className="grid grid-cols-3 gap-4 mb-3">
                  <div><p className="text-xs text-gray-400">Allocated</p><p className="text-lg text-blue-400 font-semibold">₹{alloc.toLocaleString('en-IN')}</p></div>
                  <div><p className="text-xs text-gray-400">Used</p><p className="text-lg text-yellow-400 font-semibold">₹{used.toLocaleString('en-IN')}</p></div>
                  <div><p className="text-xs text-gray-400">Remaining</p><p className="text-lg text-green-400 font-semibold">₹{num(b.remainingAmount).toLocaleString('en-IN')}</p></div>
                </div>
                <div className="h-2 bg-gray-700 rounded-full overflow-hidden"><div className="h-full bg-blue-500" style={{ width: `${pct}%` }} /></div>
              </div>
            );
          })}
        </div>
      )}
      {adding && (
        <DarkDialog title="Create training budget" onClose={() => setAdding(false)} onSubmit={save} submitLabel="Create" busy={act.busy} error={act.error}>
          <div className="grid grid-cols-2 gap-2">
            <div><label className={label}>Fiscal year</label><input value={f.fiscalYear} onChange={(e) => setF({ ...f, fiscalYear: e.target.value })} className={input} /></div>
            <div>
              <label className={label}>Scope</label>
              <select value={f.budgetType} onChange={(e) => setF({ ...f, budgetType: e.target.value })} className={input}>
                <option value="company">Company</option>
                <option value="department">Department</option>
              </select>
            </div>
          </div>
          {f.budgetType === 'department' && <div><label className={label}>Department</label><input value={f.departmentName} onChange={(e) => setF({ ...f, departmentName: e.target.value })} className={input} /></div>}
          <div><label className={label}>Amount (₹)</label><input type="number" min={0} value={f.allocatedAmount} onChange={(e) => setF({ ...f, allocatedAmount: e.target.value })} className={input} required /></div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className={label}>From</label><input type="date" value={f.periodStart} onChange={(e) => setF({ ...f, periodStart: e.target.value })} className={input} /></div>
            <div><label className={label}>To</label><input type="date" value={f.periodEnd} onChange={(e) => setF({ ...f, periodEnd: e.target.value })} className={input} /></div>
          </div>
          <div><label className={label}>Notes</label><input value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} className={input} /></div>
        </DarkDialog>
      )}
    </div>
  );
}
