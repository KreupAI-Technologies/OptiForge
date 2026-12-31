'use client';

import { Activity, AlertCircle, Calendar, CheckCircle, Download, Edit, Eye, Plus, RefreshCw, Search, Trash2, TrendingUp, UserCheck, Users } from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { ProjectOptions } from '@/components/ui/MasterOptions';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { companyCurrency } from '@/lib/currency';
import { dateText } from '@/lib/date-text';
import { exportToCsv } from '@/lib/export';
import { loads, type Booking, type Person, type PersonLoad } from '@/lib/booking-load';

export type BookingInput = Partial<Omit<Booking, 'id'>>;

/** Where the board reads and keeps its bookings. */
export interface BookingStore {
  load: () => Promise<{ people: Person[]; bookings: Booking[] }>;
  create: (data: BookingInput) => Promise<unknown>;
  update: (id: string, data: BookingInput) => Promise<unknown>;
  remove: (id: string) => Promise<unknown>;
  /** The bookings also name a phase of the project. */
  hasPhase?: boolean;
}

type Open =
  | { kind: 'allocate'; personId: string }
  | { kind: 'edit' | 'reassign' | 'details' | 'delete'; booking: Booking }
  | { kind: 'workload'; person: PersonLoad }
  | null;

const field = 'h-8 w-full rounded border border-gray-300 px-2 text-sm';
const money = (n: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: companyCurrency(), maximumFractionDigits: 0 }).format(n);
const date = (d: string) => (d ? dateText(d, 'en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const period = (b: Booking) => (b.startDate || b.endDate ? `${date(b.startDate)} - ${date(b.endDate)}` : 'No dates');
const cost = (b: Booking) => (b.hourlyRate ? money(b.hours * b.hourlyRate) : '—');

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm font-medium text-gray-700">
      <span className="mb-1 block">{label}</span>
      {children}
    </label>
  );
}

/** The boxes shared by a new booking and a change of one. */
function BookingFields({ form, set, hasPhase }: { form: BookingInput; set: (v: BookingInput) => void; hasPhase?: boolean }) {
  const number = (v: string) => (v === '' ? undefined : Number(v));
  return (
    <>
      {hasPhase && (
        <Field label="Phase">
          <input className={field} value={form.phase ?? ''} onChange={(e) => set({ ...form, phase: e.target.value })} />
        </Field>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Field label="Start date">
          <input type="date" className={field} value={form.startDate ?? ''} onChange={(e) => set({ ...form, startDate: e.target.value })} />
        </Field>
        <Field label="End date">
          <input type="date" className={field} value={form.endDate ?? ''} onChange={(e) => set({ ...form, endDate: e.target.value })} />
        </Field>
        <Field label="Share of time (%)">
          <input type="number" min={0} max={100} className={field} value={form.percent ?? ''} onChange={(e) => set({ ...form, percent: number(e.target.value) })} />
        </Field>
        <Field label="Hours">
          <input type="number" min={0} className={field} value={form.hours ?? ''} onChange={(e) => set({ ...form, hours: number(e.target.value) })} />
        </Field>
        <Field label={`Cost per hour (${companyCurrency()})`}>
          <input type="number" min={0} className={field} value={form.hourlyRate ?? ''} onChange={(e) => set({ ...form, hourlyRate: number(e.target.value) })} />
        </Field>
      </div>
    </>
  );
}

const problem = (f: BookingInput) => {
  if (f.percent !== undefined && (f.percent < 0 || f.percent > 100)) return 'The share of time must be between 0 and 100';
  if (f.startDate && f.endDate && f.endDate < f.startDate) return 'The end date is before the start date';
  return null;
};

function Dialog({ title, busy, error, action, danger, onClose, onAction, children }: {
  title: string; busy?: boolean; error?: string | null; action?: string; danger?: boolean; onClose: () => void; onAction?: () => void; children: React.ReactNode;
}) {
  return (
    <ModalWrapper
      isOpen
      onClose={onClose}
      title={title}
      size="md"
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="outline" onClick={onClose}>{action ? 'Cancel' : 'Close'}</Button>
          {action && <Button variant={danger ? 'destructive' : undefined} onClick={onAction} disabled={busy}>{busy ? 'Saving…' : action}</Button>}
        </div>
      }
    >
      <div className="space-y-2">
        {error && <p role="alert" className="rounded border border-red-200 bg-red-50 px-2 py-1 text-sm text-red-700">{error}</p>}
        {children}
      </div>
    </ModalWrapper>
  );
}

export function ResourceAllocationBoard({ title, subtitle, store }: { title: string; subtitle: string; store: BookingStore }) {
  const [people, setPeople] = useState<PersonLoad[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<Open>(null);
  const [form, setForm] = useState<BookingInput>({});
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const data = await store.load();
    setBookings(data.bookings);
    setPeople(loads(data.people, data.bookings, new Date().toLocaleDateString('en-CA')));
  }, [store]);

  useEffect(() => {
    let live = true;
    refresh()
      .catch((e) => live && setLoadError(e instanceof Error ? e.message : 'Could not load the allocations'))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [refresh]);

  const show = (next: Open) => {
    setError(null);
    setDone(null);
    setOpen(next);
    setForm(next?.kind === 'edit' ? { ...next.booking } : { percent: 100 });
    setChosen(next?.kind === 'allocate' && next.personId ? [next.personId] : []);
  };

  const run = async (work: () => Promise<unknown>, message: string, invalid?: string | null) => {
    if (invalid) return setError(invalid);
    setBusy(true);
    setError(null);
    try {
      await work();
      await refresh();
      setDone(message);
      setOpen(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  };

  const allocate = () =>
    run(
      async () => {
        for (const id of chosen) {
          const who = people.find((p) => p.id === id);
          await store.create({ ...form, personId: id, personName: who?.name, role: who?.role || undefined });
        }
      },
      chosen.length > 1 ? `${chosen.length} people allocated` : 'Person allocated',
      !chosen.length || !form.projectId ? 'Choose at least one person and a project' : problem(form),
    );

  const text = search.trim().toLowerCase();
  const matches = (...values: string[]) => !text || values.some((v) => (v ?? '').toLowerCase().includes(text));
  const shownPeople = people.filter((p) => matches(p.name, p.role));
  const shownBookings = bookings.filter((b) => matches(b.personName, b.role, b.projectName, b.phase));
  const totalCost = bookings.reduce((sum, b) => sum + b.hours * b.hourlyRate, 0);
  const close = () => setOpen(null);

  const tiles = [
    { label: 'People', value: people.length, note: `${bookings.length} allocations`, icon: Users, tone: 'text-blue-600' },
    { label: 'Fully booked today', value: people.filter((p) => p.available === 0).length, note: 'No time left', icon: AlertCircle, tone: 'text-red-600' },
    { label: 'Free today', value: people.filter((p) => p.available >= 50).length, note: 'Half their time or more', icon: CheckCircle, tone: 'text-green-600' },
    { label: 'Planned cost', value: money(totalCost), note: 'Hours times the cost per hour', icon: TrendingUp, tone: 'text-purple-600' },
  ];

  return (
    <div className="w-full space-y-2 px-3 py-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
          <p className="text-sm text-gray-600">{subtitle}</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => exportToCsv('resource-allocation', shownBookings, [
              { key: 'personName', label: 'Person' }, { key: 'role', label: 'Role' }, { key: 'projectName', label: 'Project' },
              ...(store.hasPhase ? [{ key: 'phase', label: 'Phase' }] : []),
              { key: 'startDate', label: 'Start' }, { key: 'endDate', label: 'End' }, { key: 'percent', label: 'Share of time (%)' },
              { key: 'hours', label: 'Hours' }, { key: 'hourlyRate', label: 'Cost per hour' },
            ])}
          >
            <Download />
            Export
          </Button>
          <Button onClick={() => show({ kind: 'allocate', personId: '' })}>
            <Plus />
            Allocate People
          </Button>
        </div>
      </div>

      {loading && <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading allocations…</p>}
      {loadError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</p>}
      {done && <p role="status" className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{done}</p>}

      <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-lg border border-gray-200 bg-white p-3">
            <div className="mb-2 flex items-center justify-between">
              <p className="text-sm text-gray-600">{t.label}</p>
              <t.icon className={`h-4 w-4 ${t.tone}`} />
            </div>
            <p className="text-xl font-semibold text-gray-900">{t.value}</p>
            <p className="mt-1 text-sm text-gray-500">{t.note}</p>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-gray-200 bg-white">
        <div className="flex items-center justify-between border-b border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900">People</h2>
          <div className="relative w-64">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              placeholder="Search people and projects..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 pl-8 text-sm"
            />
          </div>
        </div>
        <DataGrid search={false} emptyText="No people found">
          <thead>
            <tr>
              <th>Person</th>
              <th>Role</th>
              <th>Booked today</th>
              <th>Free</th>
              <th>Allocations</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {shownPeople.map((p) => (
              <tr key={p.id}>
                <td>
                  <p className="font-medium text-gray-900">{p.name}</p>
                </td>
                <td>{p.role || '—'}</td>
                <td>
                  <div className="flex items-center gap-2">
                    <div className="h-2 w-24 rounded-full bg-gray-200">
                      <div
                        className={`h-2 rounded-full ${p.allocated >= 100 ? 'bg-red-500' : p.allocated >= 70 ? 'bg-yellow-500' : 'bg-green-500'}`}
                        style={{ width: `${Math.min(p.allocated, 100)}%` }}
                      />
                    </div>
                    <span className="font-medium text-gray-900">{p.allocated}%</span>
                  </div>
                </td>
                <td className={p.available >= 50 ? 'text-green-600' : p.available >= 20 ? 'text-yellow-600' : 'text-red-600'}>{p.available}%</td>
                <td>{p.bookings.length}</td>
                <td>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => show({ kind: 'workload', person: p })}>
                      <Activity />
                      Workload
                    </Button>
                    <Button size="sm" onClick={() => show({ kind: 'allocate', personId: p.id })}>
                      <UserCheck />
                      Allocate
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white">
        <h2 className="border-b border-gray-200 p-3 text-base font-semibold text-gray-900">Allocations</h2>
        <div className="divide-y divide-gray-200">
          {!loading && shownBookings.length === 0 && <p className="p-3 text-sm text-gray-600">No allocations found.</p>}
          {shownBookings.map((b) => (
            <div key={b.id} className="flex items-start justify-between p-3">
              <div className="flex-1">
                <div className="mb-2 flex items-center gap-3">
                  <h3 className="text-sm font-semibold text-gray-900">{b.personName}</h3>
                  {b.role && <span className="rounded bg-gray-200 px-2 py-1 text-xs text-gray-700">{b.role}</span>}
                  <span className="rounded bg-blue-100 px-2 py-1 text-xs text-blue-700">{b.percent}% of their time</span>
                </div>
                <div className="grid grid-cols-4 gap-2 text-sm font-medium text-gray-900">
                  <div>
                    <p className="text-xs font-normal text-gray-500">Project</p>
                    {[b.projectName, b.phase].filter(Boolean).join(', ') || '—'}
                  </div>
                  <div>
                    <p className="text-xs font-normal text-gray-500">Period</p>
                    <span className="inline-flex items-center gap-1"><Calendar className="h-3 w-3 text-gray-400" />{period(b)}</span>
                  </div>
                  <div>
                    <p className="text-xs font-normal text-gray-500">Hours</p>
                    {b.hours ? `${b.hours} hours` : '—'}
                  </div>
                  <div>
                    <p className="text-xs font-normal text-gray-500">Planned cost</p>
                    {cost(b)}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => show({ kind: 'edit', booking: b })}><Edit />Edit</Button>
                <Button size="sm" variant="outline" onClick={() => show({ kind: 'reassign', booking: b })}><RefreshCw />Reassign</Button>
                <Button size="sm" variant="outline" onClick={() => show({ kind: 'details', booking: b })}><Eye />Details</Button>
                <Button size="sm" variant="destructive" onClick={() => show({ kind: 'delete', booking: b })}><Trash2 />Delete</Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {open?.kind === 'allocate' && (
        <Dialog title="Allocate People" action="Save Allocation" busy={busy} error={error} onClose={close} onAction={allocate}>
          <Field label="People (Ctrl or Cmd for more than one)">
            <select multiple size={6} className="w-full rounded border border-gray-300 px-2 py-1 text-sm" value={chosen} onChange={(e) => setChosen(Array.from(e.target.selectedOptions, (o) => o.value))}>
              {people.map((p) => <option key={p.id} value={p.id}>{[p.name, p.role].filter(Boolean).join(' - ')} ({p.available}% free)</option>)}
            </select>
          </Field>
          <Field label="Project">
            <select
              className={field}
              value={form.projectId ?? ''}
              onChange={(e) => setForm({ ...form, projectId: e.target.value, projectName: e.target.value ? e.target.selectedOptions[0].text : '' })}
            >
              <option value="">Select a project</option>
              <ProjectOptions />
            </select>
          </Field>
          <BookingFields form={form} set={setForm} hasPhase={store.hasPhase} />
        </Dialog>
      )}

      {open?.kind === 'edit' && (
        <Dialog
          title={`Edit Allocation - ${open.booking.personName}`}
          action="Save Changes"
          busy={busy}
          error={error}
          onClose={close}
          onAction={() => run(
            () => store.update(open.booking.id, { phase: form.phase, startDate: form.startDate, endDate: form.endDate, percent: form.percent, hours: form.hours, hourlyRate: form.hourlyRate }),
            'Allocation updated',
            problem(form),
          )}
        >
          <BookingFields form={form} set={setForm} hasPhase={store.hasPhase} />
        </Dialog>
      )}

      {open?.kind === 'reassign' && (
        <Dialog
          title={`Reassign - ${open.booking.personName}`}
          action="Reassign"
          busy={busy}
          error={error}
          onClose={close}
          onAction={() => {
            const who = people.find((p) => p.id === chosen[0]);
            run(
              () => store.update(open.booking.id, { personId: who!.id, personName: who!.name, role: who!.role || open.booking.role || undefined }),
              'Allocation reassigned',
              who ? null : 'Choose who takes over',
            );
          }}
        >
          <Field label="Who takes over">
            <select className={field} value={chosen[0] ?? ''} onChange={(e) => setChosen([e.target.value])}>
              <option value="">Select a person</option>
              {people.filter((p) => p.id !== open.booking.personId).map((p) => <option key={p.id} value={p.id}>{[p.name, p.role].filter(Boolean).join(' - ')} ({p.available}% free)</option>)}
            </select>
          </Field>
        </Dialog>
      )}

      {open?.kind === 'details' && (
        <Dialog title="Allocation Details" onClose={close}>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            {[
              ['Person', open.booking.personName], ['Role', open.booking.role || '—'],
              ['Project', open.booking.projectName || '—'], ...(store.hasPhase ? [['Phase', open.booking.phase || '—']] : []),
              ['Period', period(open.booking)], ['Share of time', `${open.booking.percent}%`],
              ['Hours', open.booking.hours ? String(open.booking.hours) : '—'],
              ['Cost per hour', open.booking.hourlyRate ? money(open.booking.hourlyRate) : '—'], ['Planned cost', cost(open.booking)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs text-gray-500">{k}</dt>
                <dd className="font-medium text-gray-900">{v}</dd>
              </div>
            ))}
          </dl>
        </Dialog>
      )}

      {open?.kind === 'workload' && (
        <Dialog title={`Workload - ${open.person.name}`} onClose={close}>
          <p className="text-sm text-gray-700">{open.person.allocated}% booked today, {open.person.available}% free.</p>
          {open.person.bookings.length === 0 ? (
            <p className="text-sm text-gray-600">Not booked on any project.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-gray-500"><tr><th>Project</th><th>Period</th><th>Share</th><th>Hours</th></tr></thead>
              <tbody>
                {open.person.bookings.map((b) => (
                  <tr key={b.id} className="border-t border-gray-100">
                    <td className="py-1">{[b.projectName, b.phase].filter(Boolean).join(', ') || '—'}</td>
                    <td>{period(b)}</td>
                    <td>{b.percent}%</td>
                    <td>{b.hours || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Dialog>
      )}

      {open?.kind === 'delete' && (
        <Dialog title="Delete Allocation" action="Delete" danger busy={busy} error={error} onClose={close} onAction={() => run(() => store.remove(open.booking.id), 'Allocation deleted')}>
          <p className="text-sm text-gray-700">Remove {open.booking.personName} from {open.booking.projectName || 'this project'}? This cannot be undone.</p>
        </Dialog>
      )}
    </div>
  );
}
