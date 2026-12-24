'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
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
import { currencySign } from '@/lib/currency';

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------

const input = 'w-full bg-gray-100 text-gray-900 rounded-lg px-3 py-2 border border-gray-300 text-sm';
const label = 'block text-sm text-gray-600 mb-1';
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" role="dialog" aria-modal="true">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit?.();
        }}
        className="bg-white rounded-lg border border-gray-200 max-w-lg w-full max-h-[85vh] flex flex-col"
      >
        <div className="flex items-start justify-between px-3 pt-3">
          <div>
            <h2 className="text-base font-semibold text-gray-900">{title}</h2>
            {subtitle && <p className="text-sm text-gray-600">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-600 hover:text-gray-900">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-3 py-2 space-y-2 overflow-y-auto">{children}</div>
        <div className="px-3 pb-3 space-y-2">
          {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" type="button" onClick={onClose}>
              Close
            </Button>
            {onSubmit && (
              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : submitLabel}
              </Button>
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
      return 'bg-green-50 text-green-700';
    case 'in_progress':
    case 'pending':
    case 'expiring':
    case 'notified':
      return 'bg-yellow-50 text-yellow-700';
    case 'scheduled':
    case 'waiting':
      return 'bg-blue-50 text-blue-700';
    case 'rejected':
    case 'failed':
    case 'expired':
    case 'cancelled':
      return 'bg-red-50 text-red-700';
    default:
      return 'bg-gray-100 text-gray-700';
  }
};

export function Pill({ status, text }: { status?: string | null; text?: string }) {
  return <span className={`px-2 py-0.5 rounded text-xs ${statusTone(status)}`}>{text ?? ENROLLMENT_STATUS_LABEL[String(status)] ?? status ?? '-'}</span>;
}

function Empty({ text }: { text: string }) {
  return <div className="bg-white rounded-lg p-3 border border-gray-200 text-center text-gray-600 text-sm">{text}</div>;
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-gray-900">Program Catalog</h3>
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search programs…" className="h-8 pl-9 rounded border border-gray-300 px-2 text-sm" />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category" className="h-8 text-gray-700 rounded border border-gray-300 px-2 text-sm">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="h-8 text-gray-700 rounded border border-gray-300 px-2 text-sm">
            <option value="">Any status</option>
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="completed">Closed</option>
          </select>
          <Button onClick={onAdd}>
            <Plus />
            Add Program
          </Button>
        </div>
      </div>
      {act.error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{act.error}</div>}
      {shown.length === 0 ? (
        <Empty text={programs.length ? 'No program matches the filters.' : 'No training programs yet. Add the first one.'} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {shown.map((p) => {
            const full = num(p.capacity) > 0 && num(p.enrolled) >= num(p.capacity);
            return (
              <div key={p.id} className="bg-white rounded-lg p-3 border border-gray-200 flex flex-col">
                <div className="flex items-start justify-between mb-2">
                  <span className="px-2 py-0.5 rounded text-xs bg-blue-50 text-blue-700">{p.category || 'General'}</span>
                  <Pill status={p.status} text={p.status === 'completed' ? 'closed' : p.status} />
                </div>
                <h4 className="text-gray-900 font-medium">{p.title}</h4>
                <p className="text-xs text-gray-500 mb-1">{p.code}</p>
                <p className="text-sm text-gray-600 mb-2 line-clamp-2">{p.description}</p>
                <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600 mb-2">
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{num(p.duration)}h</span>
                  <span className="flex items-center gap-1"><Users className="h-3 w-3" />{num(p.enrolled)}{num(p.capacity) > 0 ? `/${num(p.capacity)}` : ''} seats taken</span>
                  {p.certification && <span className="flex items-center gap-1 text-green-700"><Award className="h-3 w-3" />Certificate</span>}
                </div>
                <div className="mt-auto flex flex-wrap gap-2">
                  {p.status === 'active' && (
                    <Button onClick={() => onEnrol(p)} className="flex-1">
                      {full ? 'Join waitlist' : 'Enroll'}
                    </Button>
                  )}
                  {p.status === 'draft' && (
                    <Button disabled={act.busy} onClick={() => act.run(() => HrTrainingService.publishProgram(p.id)).then((ok) => ok && onChanged())} className="flex-1">
                      Publish
                    </Button>
                  )}
                  <Button variant="ghost" onClick={() => setDetails(p)}>
                    Details
                  </Button>
                  {p.status === 'active' && (
                    <Button variant="ghost" disabled={act.busy} onClick={() => act.run(() => HrTrainingService.closeProgram(p.id)).then((ok) => ok && onChanged())}>
                      Close
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      {details && (
        <DarkDialog title={details.title ?? 'Program'} subtitle={details.code ?? undefined} onClose={() => setDetails(null)}>
          <p className="text-sm text-gray-700 whitespace-pre-line">{details.description || 'No description.'}</p>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {[
              ['Category', details.category],
              ['Level', details.level],
              ['Mode', details.mode],
              ['Instructor', details.instructor],
              ['Duration', `${num(details.duration)} hours`],
              ['Seats', `${num(details.enrolled)} taken${num(details.capacity) ? ` of ${num(details.capacity)}` : ''}`],
              ['Cost / participant', details.cost != null ? `${currencySign()}${num(details.cost).toLocaleString('en-IN')}` : '-'],
              ['Certificate', details.certification ? 'Yes, on passing' : 'No'],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="text-xs text-gray-500">{k}</dt>
                <dd className="text-gray-900">{v || '-'}</dd>
              </div>
            ))}
          </dl>
          <div>
            <p className="text-xs text-gray-500 mb-1">Batches</p>
            {batches.filter((b) => b.programId === details.id).length === 0 ? (
              <p className="text-sm text-gray-600">No batch scheduled.</p>
            ) : (
              <ul className="text-sm text-gray-700 space-y-1">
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
    <div className="bg-white rounded-lg p-3 border border-gray-200">
      <h3 className="text-sm font-semibold text-gray-900 mb-2">Create Training Program</h3>
      {done && <div className="mb-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{done}</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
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
          <label className={label}>Cost per participant ({currencySign()})</label>
          <input type="number" min={0} value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} className={input} />
        </div>
        <div className="md:col-span-2">
          <label className={label}>Description and objectives</label>
          <textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={`${input} h-24`} placeholder="What participants will learn" />
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={f.certification} onChange={(e) => setF({ ...f, certification: e.target.checked })} className="rounded" />
          Certificate on passing (score {PASS_MARK}+ and {MIN_ATTENDANCE}% attendance)
        </label>
      </div>
      {act.error && <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{act.error}</div>}
      <div className="flex gap-2 mt-3">
        <Button disabled={act.busy} onClick={() => save(false)}>Save as Draft</Button>
        <Button disabled={act.busy} onClick={() => save(true)}>Publish</Button>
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
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900">Training Schedule</h3>
        <Button onClick={() => open('new')}>
          <Plus />
          Create Schedule
        </Button>
      </div>
      {batches.length === 0 ? (
        <Empty text="No batch scheduled yet." />
      ) : (
        <div className="space-y-2">
          {batches.map((b) => (
            <div key={b.id} className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h4 className="text-gray-900 font-medium">{b.title}</h4>
                  <p className="text-sm text-gray-600">{programName(b.programId)}</p>
                </div>
                <Pill status={b.status} text={b.status ?? 'scheduled'} />
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                <div><p className="text-xs text-gray-600">Dates</p><p className="text-gray-900">{b.startDate ?? '?'} – {b.endDate ?? '?'}</p></div>
                <div><p className="text-xs text-gray-600">Location</p><p className="text-gray-900">{b.location || 'TBD'}</p></div>
                <div><p className="text-xs text-gray-600">Trainer</p><p className="text-gray-900">{b.trainer || 'TBD'}</p></div>
                <div><p className="text-xs text-gray-600">Seats</p><p className="text-gray-900">{num(b.enrolled)}/{num(b.capacity) || '∞'}</p></div>
              </div>
              <div className="flex justify-end gap-3 mt-3 pt-3 border-t border-gray-200">
                <button onClick={() => setViewing(b)} className="text-blue-700 hover:text-blue-700 text-sm">View</button>
                <button onClick={() => open(b)} className="text-green-700 hover:text-green-700 text-sm">Manage</button>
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
            <p className="text-sm text-gray-600">Nobody is enrolled in this batch yet.</p>
          ) : (
            <DataGrid search={false} emptyText={null}>
              <thead><tr className="text-gray-500"><th>Participant</th><th>Status</th><th>Attendance</th></tr></thead>
              <tbody>
                {enrollments.filter((e) => e.scheduleId === viewing.id).map((e) => (
                  <tr key={e.id} className="border-t">
                    <td className="text-gray-900">{e.employeeName}</td>
                    <td><Pill status={e.status} /></td>
                    <td className="text-gray-700">{e.attendance ?? 0}%</td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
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
    <div className="bg-white rounded-lg p-3 border border-gray-200 space-y-3">
      <h3 className="text-sm font-semibold text-gray-900">Enroll in Training</h3>
      {message && <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{message}</div>}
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
        <div className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search participant or program…" className="h-8 rounded border border-gray-300 px-2 text-sm" />
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status" className="h-8 text-gray-700 rounded border border-gray-300 px-2 text-sm">
            <option value="">All statuses</option>
            {Object.entries(ENROLLMENT_STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </div>
      </div>
      {quick.error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{quick.error}</div>}
      {shown.length === 0 ? (
        <Empty text="No enrolments." />
      ) : (
        <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                {['Participant', 'Program', 'Dates', 'Status', 'Attendance', 'Score', 'Certificate', 'Actions'].map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((e) => (
                <tr key={e.id}>
                  <td><p className="text-gray-900">{e.employeeName}</p><p className="text-xs text-gray-500">{e.employeeCode ?? ''} {e.department ?? ''}</p></td>
                  <td className="text-gray-700">{e.programTitle}</td>
                  <td className="text-gray-700">{e.startDate ? `${e.startDate} – ${e.endDate ?? ''}` : '-'}</td>
                  <td><Pill status={e.status} /></td>
                  <td className="text-gray-700">{e.attendance ?? 0}%</td>
                  <td className="text-gray-900">{e.score != null ? num(e.score) : '-'}</td>
                  <td>{e.certificateId ? <span className="text-green-700 flex items-center gap-1"><Award className="h-4 w-4" />Issued</span> : <span className="text-gray-500">-</span>}</td>
                  <td>
                    <div className="flex flex-wrap gap-2">
                      {e.status === 'pending' && (
                        <>
                          <button disabled={quick.busy} onClick={() => one(() => HrTrainingService.approve(e.id))} className="text-green-700 hover:text-green-700 flex items-center gap-1"><CheckCircle className="h-4 w-4" />Approve</button>
                          <button onClick={() => show('reject', e)} className="text-red-700 hover:text-red-700 flex items-center gap-1"><XCircle className="h-4 w-4" />Reject</button>
                        </>
                      )}
                      {['approved', 'in_progress'].includes(e.status) && (
                        <>
                          <button onClick={() => show('attendance', e)} className="text-blue-700 hover:text-blue-700">Attendance</button>
                          <button onClick={() => show('complete', e)} className="text-green-700 hover:text-green-700">Complete</button>
                        </>
                      )}
                      {['pending', 'approved'].includes(e.status) && (
                        <button disabled={quick.busy} onClick={() => one(() => HrTrainingService.cancel(e.id))} className="text-gray-600 hover:text-gray-700">Cancel</button>
                      )}
                      <button onClick={() => show('view', e)} className="text-blue-700 hover:text-blue-700">View</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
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
          {marks.length > 0 && <p className="text-xs text-gray-600">Recorded: {marks.map((m) => `${m.date} ${m.status}`).join(', ')}</p>}
        </DarkDialog>
      )}
      {open?.kind === 'complete' && (
        <DarkDialog title="Complete training" subtitle={`${open.e.employeeName} · ${open.e.programTitle}`} onClose={() => setOpen(null)} onSubmit={submit} submitLabel="Record result" busy={act.busy} error={act.error}>
          <p className="text-xs text-gray-600">Passing needs a score of {PASS_MARK}+ and {MIN_ATTENDANCE}% attendance (now {open.e.attendance ?? 0}%). A pass on a certifying program issues a certificate.</p>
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
              <div key={k as string}><dt className="text-xs text-gray-500">{k}</dt><dd className="text-gray-900">{v || '-'}</dd></div>
            ))}
          </dl>
          <div>
            <p className="text-xs text-gray-500 mb-1">Attendance record</p>
            {marks.length === 0 ? <p className="text-sm text-gray-600">No session recorded.</p> : (
              <ul className="text-sm text-gray-700">{marks.map((m) => <li key={m.id}>{m.date}: {m.status}{m.note ? ` (${m.note})` : ''}</li>)}</ul>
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
    <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
      <DataGrid search={false} emptyText={null}>
        <thead><tr>{['#', 'Employee', 'Program', 'Status', 'Notified'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {entries.map((w) => (
            <tr key={w.id}>
              <td className="text-gray-700">{w.position}</td>
              <td className="text-gray-900">{w.employeeName}</td>
              <td className="text-gray-700">{name(w.programId)}</td>
              <td><Pill status={w.status} text={w.status === 'notified' ? 'seat free, notified' : w.status} /></td>
              <td className="text-gray-600">{w.notifiedAt ? String(w.notifiedAt).slice(0, 10) : '-'}</td>
            </tr>
          ))}
        </tbody>
      </DataGrid>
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
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900">Certification Tracking</h3>
        <Button
          onClick={() => {
            act.setError(null);
            setF({ name: '', issuer: '', issueDate: todayIso(), expiryDate: '', newExpiry: '', cost: '', remarks: '' });
            setWho({ employeeName: '', employeeCode: '', department: '' });
            setAdding(true);
          }}
        >
          <Plus />
          Add Certification
        </Button>
      </div>
      {certifications.length === 0 ? (
        <Empty text="No certification recorded. Passing a certifying program adds one automatically." />
      ) : (
        <div className="space-y-2">
          {certifications.map((c) => {
            const state = certState(c);
            return (
              <div key={c.id} className="bg-white rounded-lg p-3 border border-gray-200">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <div className="flex-shrink-0 text-gray-600"><Award className="h-4 w-4" /></div>
                    <div><h4 className="text-gray-900 font-medium">{c.name}</h4><p className="text-sm text-gray-600">{c.issuer}</p></div>
                  </div>
                  <Pill status={state} text={state === 'expiring' ? 'renewal due' : state} />
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                  <div><p className="text-xs text-gray-600">Employee</p><p className="text-gray-900">{c.employeeName}</p></div>
                  <div><p className="text-xs text-gray-600">Code</p><p className="text-gray-900">{c.employeeCode || '-'}</p></div>
                  <div><p className="text-xs text-gray-600">Issued</p><p className="text-gray-900">{c.issueDate || '-'}</p></div>
                  <div><p className="text-xs text-gray-600">Expires</p><p className={state === 'active' ? 'text-gray-900' : 'text-yellow-700'}>{c.expiryDate || 'No expiry'}</p></div>
                </div>
                {c.expiryDate && (
                  <div className="mt-3 pt-3 border-t border-gray-200">
                    <button
                      onClick={() => {
                        act.setError(null);
                        setF((x) => ({ ...x, newExpiry: '', cost: '', remarks: '' }));
                        setRenewing(c);
                      }}
                      className="text-blue-700 hover:text-blue-700 text-sm"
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
            <div><label className={label}>Renewal cost ({currencySign()})</label><input type="number" min={0} value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} className={input} /></div>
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
      <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
        <DataGrid search={false} emptyText={null}>
          <thead><tr>{['Learner', 'Course', 'Started', 'Lessons', 'Progress', 'Status'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {progress.map((p) => (
              <tr key={p.id}>
                <td className="text-gray-900">{p.employeeName ?? '-'}</td>
                <td className="text-gray-700">{title(p.courseId)}</td>
                <td className="text-gray-600">{p.enrollmentDate ?? '-'}</td>
                <td className="text-gray-700">{p.completedLessons ?? 0}/{p.totalLessons ?? 0}</td>
                <td className="text-gray-700">{Math.round(num(p.progressPct))}%</td>
                <td><Pill status={p.status} text={String(p.status ?? '').replace('_', ' ')} /></td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      </div>
    );
  }

  const shown = courses.filter((c) => (!category || c.category === category) && (!q || `${c.title} ${c.description}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-gray-900">Course Library</h3>
        <div className="flex gap-2">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search courses..." className="h-8 pl-9 rounded border border-gray-300 px-2 text-sm" />
          </div>
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category" className="h-8 text-gray-700 rounded border border-gray-300 px-2 text-sm">
            <option value="">All categories</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>
      {shown.length === 0 ? (
        <Empty text={courses.length ? 'No course matches.' : 'The course library is empty.'} />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {shown.map((c) => (
            <div key={c.id} className="bg-white rounded-lg overflow-hidden border border-gray-200">
              <div className="h-24 bg-primary-50 flex items-center justify-center"><Video className="h-4 w-4 text-gray-900 opacity-50" /></div>
              <div className="p-3">
                <span className="px-2 py-0.5 rounded text-xs bg-blue-50 text-blue-700">{c.category || 'General'}</span>
                <h4 className="text-gray-900 font-medium mt-2 mb-1">{c.title}</h4>
                <p className="text-sm text-gray-600 line-clamp-2 mb-2">{c.description}</p>
                <div className="flex items-center gap-3 text-xs text-gray-600 mb-2">
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" />{num(c.duration)}h</span>
                  <span className="flex items-center gap-1"><BookOpen className="h-3 w-3" />{c.modules ?? 0} modules</span>
                  <span className="flex items-center gap-1"><Users className="h-3 w-3" />{c.enrolled ?? 0}</span>
                </div>
                <Button
                  onClick={() => {
                    act.setError(null);
                    setStarting(c);
                  }}
                  className="w-full"
                >
                  <Play />
                  Start Course
                </Button>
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
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-900">Budget Allocation</h3>
        <Button onClick={() => { act.setError(null); setAdding(true); }}>
          <Plus />
          Create Budget
        </Button>
      </div>
      {budgets.length === 0 ? (
        <Empty text="No training budget allocated." />
      ) : (
        <div className="space-y-2">
          {budgets.map((b) => {
            const alloc = num(b.allocatedAmount);
            const used = num(b.utilizedAmount);
            const pct = alloc ? Math.min(100, (used / alloc) * 100) : 0;
            return (
              <div key={b.id} className="bg-white rounded-lg p-3 border border-gray-200">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h4 className="text-gray-900 font-medium">{b.departmentName || (b.budgetType === 'company' ? 'Company-wide' : b.budgetType)}</h4>
                    <p className="text-sm text-gray-600">{b.budgetCode} | FY {b.fiscalYear}</p>
                  </div>
                  <Pill status={b.status} text={b.status} />
                </div>
                <div className="grid grid-cols-3 gap-2 mb-2">
                  <div><p className="text-xs text-gray-600">Allocated</p><p className="text-base text-blue-700 font-semibold">{currencySign()}{alloc.toLocaleString('en-IN')}</p></div>
                  <div><p className="text-xs text-gray-600">Used</p><p className="text-base text-yellow-700 font-semibold">{currencySign()}{used.toLocaleString('en-IN')}</p></div>
                  <div><p className="text-xs text-gray-600">Remaining</p><p className="text-base text-green-700 font-semibold">{currencySign()}{num(b.remainingAmount).toLocaleString('en-IN')}</p></div>
                </div>
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden"><div className="h-full bg-blue-500" style={{ width: `${pct}%` }} /></div>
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
          <div><label className={label}>Amount ({currencySign()})</label><input type="number" min={0} value={f.allocatedAmount} onChange={(e) => setF({ ...f, allocatedAmount: e.target.value })} className={input} required /></div>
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
