'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DataGrid } from '@/components/data-grid';
import { dateText } from '@/lib/date-text';
import { slackDays } from '@/lib/schedule-path';

export interface ScheduleTask {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  progress: number;
  assignee: string;
  dependencies: string[];
  phase: string;
  status: 'Completed' | 'In Progress' | 'Not Started' | 'Delayed';
  description?: string;
  milestoneCategory?: string;
  isCritical?: boolean;
  dependencyType?: string;
  lagDays?: number;
}

const field = 'h-8 w-full rounded border border-gray-300 px-2 text-sm';

export const LINK_TYPES = [
  { value: 'finish-to-start', label: 'Starts when the other finishes' },
  { value: 'start-to-start', label: 'Starts when the other starts' },
  { value: 'finish-to-finish', label: 'Finishes when the other finishes' },
  { value: 'start-to-finish', label: 'Finishes when the other starts' },
];

function Shell(props: { title: string; onClose: () => void; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
      <div role="dialog" aria-label={props.title} className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg bg-white">
        <div className="flex items-center justify-between border-b border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900">{props.title}</h2>
          <Button variant="ghost" size="icon" aria-label="Close" onClick={props.onClose}>
            <X />
          </Button>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto p-3">{props.children}</div>
        <div className="flex justify-end gap-2 border-t border-gray-200 bg-gray-50 px-3 py-2">
          <Button variant="outline" onClick={props.onClose}>{props.action ? 'Cancel' : 'Close'}</Button>
          {props.action}
        </div>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm font-medium text-gray-700">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

const toggled = (list: string[], value: string) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

function Checks({ options, chosen, onChange }: { options: { value: string; label: string }[]; chosen: string[]; onChange: (next: string[]) => void }) {
  if (!options.length) return <p className="text-sm text-gray-500">Nothing to choose from.</p>;
  return (
    <div className="max-h-56 space-y-1 overflow-y-auto rounded border border-gray-200 p-2">
      {options.map((o) => (
        <label key={o.value} className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={chosen.includes(o.value)} onChange={() => onChange(toggled(chosen, o.value))} />
          {o.label}
        </label>
      ))}
    </div>
  );
}

const asOptions = (tasks: ScheduleTask[]) => tasks.map((t) => ({ value: t.id, label: t.name }));

export interface MilestoneInput {
  name: string;
  date: string;
  description: string;
  category: string;
  dependencies: string[];
  critical: boolean;
}

const MILESTONE_KINDS = ['Major Milestone', 'Phase Completion', 'Delivery', 'Review/Approval', 'Payment'];

export function AddMilestoneDialog({ tasks, onClose, onAdd }: { tasks: ScheduleTask[]; onClose: () => void; onAdd: (m: MilestoneInput) => void }) {
  const [m, setM] = useState<MilestoneInput>({ name: '', date: '', description: '', category: MILESTONE_KINDS[0], dependencies: [], critical: false });
  return (
    <Shell title="Add Milestone" onClose={onClose} action={<Button disabled={!m.name.trim() || !m.date} onClick={() => onAdd(m)}>Add Milestone</Button>}>
      <Field label="Name *">
        <input className={field} value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} />
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Date *">
          <input type="date" className={field} value={m.date} onChange={(e) => setM({ ...m, date: e.target.value })} />
        </Field>
        <Field label="Kind">
          <select className={field} value={m.category} onChange={(e) => setM({ ...m, category: e.target.value })}>
            {MILESTONE_KINDS.map((k) => <option key={k}>{k}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Description">
        <textarea rows={3} className="w-full rounded border border-gray-300 p-2 text-sm" value={m.description} onChange={(e) => setM({ ...m, description: e.target.value })} />
      </Field>
      <div>
        <p className="mb-1 text-sm font-medium text-gray-700">Tasks that must be finished first</p>
        <Checks options={asOptions(tasks)} chosen={m.dependencies} onChange={(dependencies) => setM({ ...m, dependencies })} />
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={m.critical} onChange={(e) => setM({ ...m, critical: e.target.checked })} />
        The project cannot finish without it
      </label>
    </Shell>
  );
}

export interface DependencyInput {
  dependencies: string[];
  dependencyType: string;
  lagDays: number;
}

export function EditDependenciesDialog({ task, tasks, onClose, onSave }: { task: ScheduleTask; tasks: ScheduleTask[]; onClose: () => void; onSave: (d: DependencyInput) => void }) {
  const [dependencies, setDependencies] = useState<string[]>(task.dependencies ?? []);
  const [dependencyType, setDependencyType] = useState(task.dependencyType ?? LINK_TYPES[0].value);
  const [lagDays, setLagDays] = useState(String(task.lagDays ?? 0));
  return (
    <Shell title={`Dependencies of ${task.name}`} onClose={onClose} action={<Button onClick={() => onSave({ dependencies, dependencyType, lagDays: Number(lagDays) || 0 })}>Save</Button>}>
      <div>
        <p className="mb-1 text-sm font-medium text-gray-700">Comes after</p>
        <Checks options={asOptions(tasks.filter((t) => t.id !== task.id))} chosen={dependencies} onChange={setDependencies} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Kind of link">
          <select className={field} value={dependencyType} onChange={(e) => setDependencyType(e.target.value)}>
            {LINK_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </Field>
        <Field label="Days between">
          <input type="number" className={field} value={lagDays} onChange={(e) => setLagDays(e.target.value)} />
        </Field>
      </div>
    </Shell>
  );
}

export interface ScheduleFilter {
  from: string;
  to: string;
  statuses: string[];
  phases: string[];
  criticalOnly: boolean;
  showMilestones: boolean;
}

export const NO_FILTER: ScheduleFilter = { from: '', to: '', statuses: [], phases: [], criticalOnly: false, showMilestones: true };

export function ScheduleFilterDialog({ filter, phases, onClose, onApply }: { filter: ScheduleFilter; phases: string[]; onClose: () => void; onApply: (f: ScheduleFilter) => void }) {
  const [f, setF] = useState(filter);
  const text = (values: string[]) => values.map((v) => ({ value: v, label: v }));
  return (
    <Shell
      title="Filter Schedule"
      onClose={onClose}
      action={
        <>
          <Button variant="outline" onClick={() => onApply(NO_FILTER)}>Clear</Button>
          <Button onClick={() => onApply(f)}>Apply</Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <Field label="Running from">
          <input type="date" className={field} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} />
        </Field>
        <Field label="Until">
          <input type="date" className={field} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} />
        </Field>
        <div>
          <p className="mb-1 text-sm font-medium text-gray-700">Status</p>
          <Checks options={text(['Completed', 'In Progress', 'Delayed', 'Not Started'])} chosen={f.statuses} onChange={(statuses) => setF({ ...f, statuses })} />
        </div>
        <div>
          <p className="mb-1 text-sm font-medium text-gray-700">Phase</p>
          <Checks options={text(phases)} chosen={f.phases} onChange={(next) => setF({ ...f, phases: next })} />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={f.criticalOnly} onChange={(e) => setF({ ...f, criticalOnly: e.target.checked })} />
        Only tasks without slack (critical path)
      </label>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={f.showMilestones} onChange={(e) => setF({ ...f, showMilestones: e.target.checked })} />
        Show milestones
      </label>
    </Shell>
  );
}

/** Every task with the days it can slip; the ones with none decide the end date. */
export function CriticalPathDialog({ tasks, onClose }: { tasks: ScheduleTask[]; onClose: () => void }) {
  const slack = slackDays(tasks);
  const rows = tasks.filter((t) => slack.has(t.id)).sort((a, b) => slack.get(a.id)! - slack.get(b.id)! || a.startDate.localeCompare(b.startDate));
  const linked = tasks.some((t) => (t.dependencies ?? []).length > 0);
  return (
    <Shell title="Critical Path" onClose={onClose}>
      <p className="text-sm text-gray-600">
        {linked
          ? 'A task with no slack moves the end of the schedule when it is late.'
          : 'No tasks are linked yet, so only the last task decides the end date. Link tasks to see the whole path.'}
      </p>
      <DataGrid>
        <thead>
          <tr>
            <th>Task</th>
            <th>Start</th>
            <th>End</th>
            <th className="text-right">Slack (days)</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.id}>
              <td className={slack.get(t.id) === 0 ? 'font-semibold text-red-700' : ''}>{t.name}</td>
              <td>{dateText(t.startDate)}</td>
              <td>{dateText(t.endDate)}</td>
              <td className="text-right">{slack.get(t.id)}</td>
            </tr>
          ))}
        </tbody>
      </DataGrid>
    </Shell>
  );
}

const DAY = 86_400_000;
const daysBetween = (start: string, end: string) => Math.round((Date.parse(end) - Date.parse(start)) / DAY) + 1;

/** Start, end and length follow each other: changing the length moves the end. */
export function EditDatesDialog({ task, onClose, onSave }: { task: ScheduleTask; onClose: () => void; onSave: (d: { startDate: string; endDate: string }) => void }) {
  const [startDate, setStart] = useState(task.startDate ?? '');
  const [endDate, setEnd] = useState(task.endDate ?? '');
  const length = startDate && endDate ? daysBetween(startDate, endDate) : 0;
  const setLength = (days: number) => {
    if (startDate && days > 0) setEnd(new Date(Date.parse(startDate) + (days - 1) * DAY).toISOString().slice(0, 10));
  };
  return (
    <Shell title={`Dates of ${task.name}`} onClose={onClose} action={<Button disabled={length < 1} onClick={() => onSave({ startDate, endDate })}>Save</Button>}>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Start">
          <input type="date" className={field} value={startDate} onChange={(e) => setStart(e.target.value)} />
        </Field>
        <Field label="End">
          <input type="date" className={field} value={endDate} onChange={(e) => setEnd(e.target.value)} />
        </Field>
        <Field label="Days">
          <input type="number" min={1} className={field} value={length || ''} onChange={(e) => setLength(Number(e.target.value))} />
        </Field>
      </div>
      {length < 1 && <p className="text-sm text-red-600">The end must not be before the start.</p>}
    </Shell>
  );
}

export interface RescheduleInput {
  from: string;
  days: number;
  includeFollowers: boolean;
}

export function RescheduleDialog({ onClose, onSave }: { onClose: () => void; onSave: (r: RescheduleInput) => void }) {
  const [from, setFrom] = useState('');
  const [days, setDays] = useState('');
  const [includeFollowers, setIncludeFollowers] = useState(true);
  return (
    <Shell title="Reschedule Tasks" onClose={onClose} action={<Button disabled={!from || !Number(days)} onClick={() => onSave({ from, days: Number(days), includeFollowers })}>Reschedule</Button>}>
      <p className="text-sm text-gray-600">Moves the unfinished tasks that start on or after the date. A negative number moves them earlier.</p>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Starting on or after">
          <input type="date" className={field} value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Move by (days)">
          <input type="number" className={field} value={days} onChange={(e) => setDays(e.target.value)} />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm text-gray-700">
        <input type="checkbox" checked={includeFollowers} onChange={(e) => setIncludeFollowers(e.target.checked)} />
        Also move the tasks that depend on them
      </label>
    </Shell>
  );
}
