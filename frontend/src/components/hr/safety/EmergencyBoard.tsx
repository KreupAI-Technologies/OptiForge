'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Phone, ShieldAlert } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import {
  apiError,
  ContactInput,
  DRILL_RATINGS,
  DRILL_TYPES,
  EmergencyRecord,
  PlanInput,
  PRIORITIES,
  SafetyEmergencyService,
} from '@/services/safety-workflows.service';
import { BoardHeader, btn, btnGood, btnPrimary, Field, inputCls, Notices, Pill, SearchBox, StatGrid, TableShell, today, useBoardAction } from './BoardKit';

export type EmergencyView = 'drills' | 'plans' | 'contacts';

type Dialog =
  | { kind: 'drill' }
  | { kind: 'complete'; row: EmergencyRecord }
  | { kind: 'reason'; action: 'cancel' | 'retire'; row: EmergencyRecord }
  | { kind: 'review'; row: EmergencyRecord }
  | { kind: 'plan'; row?: EmergencyRecord }
  | { kind: 'contact'; row?: EmergencyRecord };

/**
 * Emergency preparedness. drills: schedule, record the result with
 * observations, close each observation; plans: draft, approve (not by the
 * author), review on a cycle, staff acknowledgement, retire; contacts: the
 * internal responder and external service registry.
 */
export default function EmergencyBoard({ view, title, subtitle }: { view: EmergencyView; title: string; subtitle: string }) {
  const [rows, setRows] = useState<EmergencyRecord[]>([]);
  const [plans, setPlans] = useState<EmergencyRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const recordType = view === 'drills' ? 'drill' : view === 'plans' ? 'plan' : 'contact';
      const [data, planRows] = await Promise.all([
        SafetyEmergencyService.list(recordType),
        view === 'drills' ? SafetyEmergencyService.list('plan', 'active') : Promise.resolve([] as EmergencyRecord[]),
      ]);
      setRows(data);
      setPlans(planRows);
    } catch (e) {
      act.setError(apiError(e, 'Could not load'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  const act = useBoardAction(load, apiError);

  useEffect(() => {
    load();
  }, [load]);

  const q = search.trim().toLowerCase();
  const shown = useMemo(
    () =>
      q
        ? rows.filter((r) => `${r.code} ${r.name} ${r.drillType} ${r.location} ${r.coordinator} ${r.contactName} ${r.role} ${r.department}`.toLowerCase().includes(q))
        : rows,
    [rows, q],
  );

  const stats = useMemo(() => {
    if (view === 'drills') {
      const done = rows.filter((r) => r.status === 'completed');
      const year = String(new Date().getFullYear());
      const avg = done.length ? Math.round((done.reduce((t, r) => t + Number(r.meta?.evacuationMinutes ?? 0), 0) / (done.length || 1)) * 10) / 10 : 0;
      const openObs = rows.reduce((t, r) => t + (r.meta?.observations ?? []).filter((o: any) => !o.done).length, 0);
      return [
        ['Drills this year', done.filter((r) => (r.conductedDate ?? '').startsWith(year)).length],
        ['Scheduled', rows.filter((r) => r.status === 'scheduled').length],
        ['Average evacuation (min)', avg],
        ['Open observations', openObs],
      ] as const;
    }
    if (view === 'plans') {
      const active = rows.filter((r) => r.status === 'active');
      return [
        ['Plans', rows.length],
        ['Active', active.length],
        ['Review overdue', active.filter((r) => (r.scheduledDate ?? '9') < today()).length],
        ['Awaiting approval', rows.filter((r) => r.status === 'draft').length],
      ] as const;
    }
    return [
      ['Contacts', rows.length],
      ['Internal responders', rows.filter((r) => !r.serviceType).length],
      ['External services', rows.filter((r) => !!r.serviceType).length],
      ['On duty now', rows.filter((r) => !r.serviceType && r.status === 'On duty').length],
    ] as const;
  }, [rows, view]);

  const exportRows = () =>
    exportToCsv(
      `emergency-${view}`,
      shown.map((r) =>
        view === 'contacts'
          ? { code: r.code ?? '', name: r.contactName ?? '', role: r.role ?? '', department: r.department ?? '', phone: r.phone ?? '', ext: r.meta?.ext ?? '', alt: r.meta?.altPhone ?? '', availability: r.status }
          : view === 'plans'
            ? { code: r.code ?? '', plan: r.name ?? '', scenario: r.drillType ?? '', priority: r.meta?.priority ?? '', coordinators: (r.meta?.coordinators ?? []).join('; '), lastReviewed: r.conductedDate ?? '', nextReview: r.scheduledDate ?? '', acknowledged: (r.meta?.acknowledgements ?? []).length, status: r.status }
            : { code: r.code ?? '', type: r.drillType ?? '', location: r.location ?? '', scheduled: r.scheduledDate ?? '', conducted: r.conductedDate ?? '', participants: r.participants ?? '', evacuation: r.duration ?? '', rating: r.effectiveness ?? '', status: r.status },
      ),
    );

  const remove = (r: EmergencyRecord) => {
    if (!window.confirm(`Delete ${r.code ?? r.name}?`)) return;
    act.run(() => SafetyEmergencyService.remove(r.id), `${r.code ?? r.name} deleted`);
  };

  const downloadPlan = (p: EmergencyRecord) => {
    const lines = [
      `${p.code} ${p.name}`,
      `Scenario: ${p.drillType}   Priority: ${p.meta?.priority ?? ''}   Status: ${p.status}`,
      `Assembly point: ${p.location ?? '—'}`,
      `Coordinators: ${(p.meta?.coordinators ?? []).join(', ')}`,
      `Last reviewed: ${p.conductedDate ?? '—'}   Next review: ${p.scheduledDate ?? '—'}`,
      '',
      'Response steps:',
      ...(p.meta?.steps ?? []).map((s: string, i: number) => `  ${i + 1}. ${s}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${p.code ?? 'plan'}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const icon = view === 'drills' ? <Bell className="h-6 w-6 text-orange-600" /> : view === 'plans' ? <ShieldAlert className="h-6 w-6 text-orange-600" /> : <Phone className="h-6 w-6 text-orange-600" />;
  const actionLabel = view === 'drills' ? 'Schedule drill' : view === 'plans' ? 'New plan' : 'Add contact';
  const plan = view === 'plans' ? rows.find((r) => r.id === selected) ?? rows[0] : undefined;

  return (
    <div className="w-full h-full px-3 py-2 space-y-3">
      <BoardHeader
        icon={icon}
        title={title}
        subtitle={subtitle}
        onRefresh={load}
        onExport={exportRows}
        actionLabel={actionLabel}
        onAction={() => setDialog(view === 'drills' ? { kind: 'drill' } : view === 'plans' ? { kind: 'plan' } : { kind: 'contact' })}
      />
      <StatGrid stats={stats} />
      <SearchBox value={search} onChange={setSearch} />
      <Notices error={act.error} notice={act.notice} />

      {view === 'drills' && (
        <TableShell head={['Drill', 'Where / who', 'Date', 'Result', 'Observations', 'Actions']} loading={loading} empty={!shown.length}>
          {shown.map((r) => {
            const obs: any[] = r.meta?.observations ?? [];
            return (
              <tr key={r.id} className="border-t align-top">
                <td className="px-3 py-2">
                  <div className="font-medium">{r.drillType}</div>
                  <div className="text-xs text-gray-500">
                    {r.code}
                    {r.meta?.planCode ? ` · plan ${r.meta.planCode}` : ''}
                  </div>
                </td>
                <td className="px-3 py-2">
                  {r.location}
                  <div className="text-xs text-gray-500">coordinator {r.coordinator}</div>
                </td>
                <td className="px-3 py-2">
                  {r.conductedDate ?? r.scheduledDate}
                  {r.meta?.startTime && r.status === 'scheduled' && <span className="text-xs text-gray-500"> {r.meta.startTime}</span>}
                  {r.status === 'scheduled' && (r.scheduledDate ?? '9') < today() && <div className="text-xs text-red-600">overdue</div>}
                </td>
                <td className="px-3 py-2">
                  <Pill value={r.status} />
                  {r.status === 'completed' && (
                    <div className="text-xs text-gray-600 mt-1">
                      {r.participants} people · {r.duration} · {r.effectiveness}
                    </div>
                  )}
                  {r.remarks && <div className="text-xs text-gray-500 max-w-xs">{r.remarks}</div>}
                </td>
                <td className="px-3 py-2 text-xs max-w-sm">
                  {obs.length === 0 && <span className="text-gray-400">—</span>}
                  {obs.map((o, i) => (
                    <div key={i} className="flex items-start gap-1 mb-1">
                      <span className={o.done ? 'line-through text-gray-400' : ''}>
                        [{o.priority}] {o.text} <span className="text-gray-500">({o.owner})</span>
                      </span>
                      {!o.done && (
                        <button
                          className={btn}
                          disabled={act.busy}
                          onClick={() => act.run(() => SafetyEmergencyService.closeObservation(r.id, i), 'Observation closed')}
                        >
                          Done
                        </button>
                      )}
                    </div>
                  ))}
                </td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    {r.status === 'scheduled' && (
                      <>
                        <button className={btnGood} onClick={() => setDialog({ kind: 'complete', row: r })}>
                          Record result
                        </button>
                        <button className={btn} onClick={() => setDialog({ kind: 'reason', action: 'cancel', row: r })}>
                          Cancel
                        </button>
                      </>
                    )}
                    {r.status !== 'completed' && (
                      <button className={`${btn} text-red-700`} onClick={() => remove(r)}>
                        Delete
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </TableShell>
      )}

      {view === 'contacts' && (
        <TableShell head={['Contact', 'Role / service', 'Phone', 'Availability', 'Actions']} loading={loading} empty={!shown.length}>
          {shown.map((r) => (
            <tr key={r.id} className="border-t align-top">
              <td className="px-3 py-2">
                <div className="font-medium">{r.contactName}</div>
                <div className="text-xs text-gray-500">
                  {r.code} · {r.serviceType ? 'External service' : 'Internal'}
                  {r.department ? ` · ${r.department}` : ''}
                </div>
              </td>
              <td className="px-3 py-2">{r.role}</td>
              <td className="px-3 py-2">
                <a className="text-blue-700 hover:underline" href={`tel:${(r.phone ?? '').replace(/\s/g, '')}`}>
                  {r.phone}
                </a>
                {r.meta?.ext && <span className="text-xs text-gray-500"> ext {r.meta.ext}</span>}
                {r.meta?.altPhone && <div className="text-xs text-gray-500">alt {r.meta.altPhone}</div>}
              </td>
              <td className="px-3 py-2">
                {r.meta?.available24x7 ? <Pill value="24x7" /> : <span className="text-sm">{r.status}</span>}
              </td>
              <td className="px-3 py-2">
                <div className="flex gap-1">
                  <button className={btn} onClick={() => setDialog({ kind: 'contact', row: r })}>
                    Edit
                  </button>
                  <button className={`${btn} text-red-700`} onClick={() => remove(r)}>
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </TableShell>
      )}

      {view === 'plans' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="space-y-2">
            {loading && <div className="text-sm text-gray-500">Loading…</div>}
            {!loading && !shown.length && <div className="text-sm text-gray-500">No emergency plans yet.</div>}
            {shown.map((r) => (
              <button
                key={r.id}
                onClick={() => setSelected(r.id)}
                className={`w-full text-left p-3 rounded-lg border bg-white ${plan?.id === r.id ? 'border-orange-400 ring-1 ring-orange-200' : ''}`}
              >
                <div className="flex justify-between gap-2">
                  <span className="font-medium">{r.name}</span>
                  <Pill value={r.status} />
                </div>
                <div className="text-xs text-gray-500">
                  {r.code} · {r.drillType} · {r.meta?.priority}
                  {r.status === 'active' && (r.scheduledDate ?? '9') < today() && <span className="text-red-600"> · review overdue</span>}
                </div>
              </button>
            ))}
          </div>
          {plan && (
            <div className="lg:col-span-2 bg-white border rounded-lg p-4 space-y-3 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold">{plan.name}</h2>
                  <div className="text-xs text-gray-500">
                    {plan.code} · {plan.drillType} · assembly point {plan.location ?? '—'}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1 items-start">
                  <button className={btn} onClick={() => downloadPlan(plan)}>
                    Download
                  </button>
                  {plan.status === 'draft' && (
                    <>
                      <button className={btn} onClick={() => setDialog({ kind: 'plan', row: plan })}>
                        Edit
                      </button>
                      <button className={btnGood} disabled={act.busy} onClick={() => act.run(() => SafetyEmergencyService.approvePlan(plan.id), `${plan.code} approved`)}>
                        Approve
                      </button>
                      <button className={`${btn} text-red-700`} onClick={() => remove(plan)}>
                        Delete
                      </button>
                    </>
                  )}
                  {plan.status === 'active' && (
                    <>
                      <button className={btnPrimary} onClick={() => setDialog({ kind: 'review', row: plan })}>
                        Record review
                      </button>
                      <button className={btn} disabled={act.busy} onClick={() => act.run(() => SafetyEmergencyService.acknowledgePlan(plan.id), 'Your acknowledgement is recorded')}>
                        Acknowledge training
                      </button>
                    </>
                  )}
                  {plan.status !== 'retired' && (
                    <button className={btn} onClick={() => setDialog({ kind: 'reason', action: 'retire', row: plan })}>
                      Retire
                    </button>
                  )}
                </div>
              </div>
              <div>
                <h3 className="font-medium text-gray-700 mb-1">Response steps</h3>
                <ol className="list-decimal ml-5 space-y-0.5">
                  {(plan.meta?.steps ?? []).map((s: string, i: number) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              </div>
              <div className="grid md:grid-cols-2 gap-3">
                <div>
                  <h3 className="font-medium text-gray-700 mb-1">Coordinators</h3>
                  {(plan.meta?.coordinators ?? []).join(', ') || '—'}
                </div>
                <div>
                  <h3 className="font-medium text-gray-700 mb-1">Checklist</h3>
                  {[
                    ['Approved', !!plan.meta?.approvedBy, plan.meta?.approvedBy ? `by ${plan.meta.approvedBy}` : ''],
                    ['Review in date', plan.status === 'active' && (plan.scheduledDate ?? '') >= today(), plan.scheduledDate ? `next ${plan.scheduledDate}` : ''],
                    ['Coordinators named', (plan.meta?.coordinators ?? []).length > 0, ''],
                    ['Staff acknowledged', (plan.meta?.acknowledgements ?? []).length > 0, `${(plan.meta?.acknowledgements ?? []).length} people`],
                  ].map(([label, ok, extra]) => (
                    <div key={String(label)} className={ok ? 'text-green-700' : 'text-gray-400'}>
                      {ok ? '✓' : '○'} {label} <span className="text-xs text-gray-500">{extra}</span>
                    </div>
                  ))}
                </div>
              </div>
              {(plan.meta?.reviews ?? []).length > 0 && (
                <div>
                  <h3 className="font-medium text-gray-700 mb-1">Reviews</h3>
                  {(plan.meta?.reviews ?? []).map((rv: any, i: number) => (
                    <div key={i} className="text-xs text-gray-600">
                      {rv.at?.slice(0, 10)} {rv.by}: {rv.note}
                    </div>
                  ))}
                </div>
              )}
              {plan.remarks && <div className="text-xs text-gray-500">{plan.remarks}</div>}
            </div>
          )}
        </div>
      )}

      {dialog?.kind === 'drill' && (
        <DrillDialog plans={plans} busy={act.busy} error={act.error} onClose={() => setDialog(null)} onSave={(b) => act.run(() => SafetyEmergencyService.scheduleDrill(b), `${b.drillType} drill scheduled`, () => setDialog(null))} />
      )}
      {dialog?.kind === 'complete' && (
        <CompleteDrillDialog
          row={dialog.row}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(b) => act.run(() => SafetyEmergencyService.completeDrill(dialog.row.id, b), `${dialog.row.code} recorded`, () => setDialog(null))}
        />
      )}
      {dialog?.kind === 'reason' && (
        <TextDialog
          title={dialog.action === 'cancel' ? `Cancel ${dialog.row.code}` : `Retire ${dialog.row.code}`}
          label="Reason"
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(text) =>
            act.run(
              () => (dialog.action === 'cancel' ? SafetyEmergencyService.cancelDrill(dialog.row.id, text) : SafetyEmergencyService.retirePlan(dialog.row.id, text)),
              `${dialog.row.code} ${dialog.action === 'cancel' ? 'cancelled' : 'retired'}`,
              () => setDialog(null),
            )
          }
        />
      )}
      {dialog?.kind === 'review' && (
        <TextDialog
          title={`Review ${dialog.row.code}`}
          label="What did the review find or change?"
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(text) => act.run(() => SafetyEmergencyService.reviewPlan(dialog.row.id, text), `${dialog.row.code} reviewed`, () => setDialog(null))}
        />
      )}
      {dialog?.kind === 'plan' && (
        <PlanDialog
          row={dialog.row}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(b) =>
            act.run(
              () => (dialog.row ? SafetyEmergencyService.updatePlan(dialog.row.id, b) : SafetyEmergencyService.createPlan(b)),
              dialog.row ? `${b.name} saved` : `${b.name} drafted; someone else approves it`,
              () => setDialog(null),
            )
          }
        />
      )}
      {dialog?.kind === 'contact' && (
        <ContactDialog
          row={dialog.row}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(b) =>
            act.run(
              () => (dialog.row ? SafetyEmergencyService.updateContact(dialog.row.id, b) : SafetyEmergencyService.addContact(b)),
              `${b.contactName} saved`,
              () => setDialog(null),
            )
          }
        />
      )}
    </div>
  );
}

type DialogProps<T> = { busy: boolean; error: string | null; onClose: () => void; onSave: (b: T) => void };

function TextDialog({ title, label, ...p }: { title: string; label: string } & DialogProps<string>) {
  const [text, setText] = useState('');
  return (
    <Shell title={title} onClose={p.onClose} busy={p.busy} error={p.error} submitLabel="Save" onSubmit={() => p.onSave(text.trim())}>
      <Field label={label}>
        <textarea className={inputCls} rows={3} required value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
    </Shell>
  );
}

function DrillDialog({ plans, ...p }: { plans: EmergencyRecord[] } & DialogProps<Parameters<typeof SafetyEmergencyService.scheduleDrill>[0]>) {
  const [f, setF] = useState({ drillType: DRILL_TYPES[0], location: '', department: '', scheduledDate: today(), startTime: '', coordinator: '', expectedParticipants: '', planId: '', description: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title="Schedule drill"
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Schedule"
      onSubmit={() =>
        p.onSave({
          drillType: f.drillType,
          location: (f.location ?? '').trim(),
          department: (f.department ?? '').trim() || undefined,
          scheduledDate: f.scheduledDate,
          startTime: f.startTime || undefined,
          coordinator: (f.coordinator ?? '').trim(),
          expectedParticipants: f.expectedParticipants ? Number(f.expectedParticipants) : undefined,
          planId: f.planId || undefined,
          description: (f.description ?? '').trim() || undefined,
        })
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <Field label="Drill type">
          <select className={inputCls} value={f.drillType} onChange={set('drillType')}>
            {DRILL_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Emergency plan">
          <select className={inputCls} value={f.planId} onChange={set('planId')}>
            <option value="">—</option>
            {plans.map((pl) => (
              <option key={pl.id} value={pl.id}>
                {pl.code} {pl.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Location">
          <input className={inputCls} required value={f.location} onChange={set('location')} />
        </Field>
        <Field label="Department">
          <input className={inputCls} value={f.department} onChange={set('department')} />
        </Field>
        <Field label="Date">
          <input className={inputCls} type="date" min={today()} required value={f.scheduledDate} onChange={set('scheduledDate')} />
        </Field>
        <Field label="Start time">
          <input className={inputCls} type="time" value={f.startTime} onChange={set('startTime')} />
        </Field>
        <Field label="Coordinator">
          <input className={inputCls} required value={f.coordinator} onChange={set('coordinator')} />
        </Field>
        <Field label="Expected participants">
          <input className={inputCls} type="number" min={1} value={f.expectedParticipants} onChange={set('expectedParticipants')} />
        </Field>
      </div>
      <Field label="Scenario / notes">
        <textarea className={inputCls} rows={2} value={f.description} onChange={set('description')} />
      </Field>
    </Shell>
  );
}

function CompleteDrillDialog({ row, ...p }: { row: EmergencyRecord } & DialogProps<Parameters<typeof SafetyEmergencyService.completeDrill>[1]>) {
  const [f, setF] = useState({ conductedDate: today(), participants: String(row.meta?.expectedParticipants ?? ''), evacuationMinutes: '', rating: DRILL_RATINGS[1], remarks: '' });
  const [obs, setObs] = useState<Array<{ text: string; priority: string; owner: string }>>([]);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title={`Record ${row.code}`}
      subtitle={`${row.drillType} at ${row.location}`}
      wide
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Record result"
      onSubmit={() =>
        p.onSave({
          conductedDate: f.conductedDate,
          participants: Number(f.participants) || 0,
          evacuationMinutes: Number(f.evacuationMinutes),
          rating: f.rating,
          remarks: (f.remarks ?? '').trim() || undefined,
          observations: obs.filter((o) => (o.text ?? '').trim()).map((o) => ({ ...o, owner: (o.owner ?? '').trim() || undefined })),
        })
      }
    >
      <div className="grid grid-cols-4 gap-2">
        <Field label="Conducted on">
          <input className={inputCls} type="date" max={today()} required value={f.conductedDate} onChange={set('conductedDate')} />
        </Field>
        <Field label="Participants">
          <input className={inputCls} type="number" min={0} required value={f.participants} onChange={set('participants')} />
        </Field>
        <Field label="Evacuation (min)">
          <input className={inputCls} type="number" min={1} required value={f.evacuationMinutes} onChange={set('evacuationMinutes')} />
        </Field>
        <Field label="Rating">
          <select className={inputCls} value={f.rating} onChange={set('rating')}>
            {DRILL_RATINGS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Remarks">
        <textarea className={inputCls} rows={2} value={f.remarks} onChange={set('remarks')} />
      </Field>
      <div className="space-y-1">
        <div className="flex justify-between items-center">
          <span className="text-sm text-gray-700">Observations (each gets an owner to close it)</span>
          <button type="button" className={btn} onClick={() => setObs([...obs, { text: '', priority: 'Medium', owner: '' }])}>
            Add observation
          </button>
        </div>
        {obs.map((o, i) => (
          <div key={i} className="grid grid-cols-6 gap-1">
            <input className={`${inputCls} col-span-3`} placeholder="What was seen" value={o.text} onChange={(e) => setObs(obs.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
            <select className={inputCls} value={o.priority} onChange={(e) => setObs(obs.map((x, j) => (j === i ? { ...x, priority: e.target.value } : x)))}>
              {PRIORITIES.map((pr) => (
                <option key={pr}>{pr}</option>
              ))}
            </select>
            <input className={inputCls} placeholder="Owner" value={o.owner} onChange={(e) => setObs(obs.map((x, j) => (j === i ? { ...x, owner: e.target.value } : x)))} />
            <button type="button" className={btn} onClick={() => setObs(obs.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
        ))}
      </div>
    </Shell>
  );
}

function PlanDialog({ row, ...p }: { row?: EmergencyRecord } & DialogProps<PlanInput>) {
  const [f, setF] = useState({
    name: row?.name ?? '',
    scenario: row?.drillType ?? DRILL_TYPES[0],
    priority: row?.meta?.priority ?? 'High',
    coordinators: (row?.meta?.coordinators ?? []).join(', '),
    steps: (row?.meta?.steps ?? []).join('\n'),
    reviewEveryMonths: String(row?.meta?.reviewEveryMonths ?? 12),
    assemblyPoint: row?.location ?? '',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title={row ? `Edit ${row.code}` : 'New emergency plan'}
      subtitle="A plan becomes active once someone other than its author approves it"
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel={row ? 'Save' : 'Create draft'}
      onSubmit={() =>
        p.onSave({
          name: (f.name ?? '').trim(),
          scenario: f.scenario,
          priority: f.priority,
          coordinators: (f.coordinators ?? '').split(',').map((s: string) => s.trim()).filter(Boolean),
          steps: (f.steps ?? '').split('\n').map((s: string) => s.trim()).filter(Boolean),
          reviewEveryMonths: Number(f.reviewEveryMonths) || 12,
          assemblyPoint: (f.assemblyPoint ?? '').trim() || undefined,
        })
      }
    >
      <Field label="Plan name">
        <input className={inputCls} required value={f.name} onChange={set('name')} />
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Scenario">
          <select className={inputCls} value={f.scenario} onChange={set('scenario')}>
            {DRILL_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Priority">
          <select className={inputCls} value={f.priority} onChange={set('priority')}>
            {PRIORITIES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
        <Field label="Review every (months)">
          <input className={inputCls} type="number" min={1} max={36} value={f.reviewEveryMonths} onChange={set('reviewEveryMonths')} />
        </Field>
      </div>
      <Field label="Coordinators (comma separated)">
        <input className={inputCls} required value={f.coordinators} onChange={set('coordinators')} />
      </Field>
      <Field label="Assembly point">
        <input className={inputCls} value={f.assemblyPoint} onChange={set('assemblyPoint')} />
      </Field>
      <Field label="Response steps (one per line)">
        <textarea className={inputCls} rows={5} required value={f.steps} onChange={set('steps')} />
      </Field>
    </Shell>
  );
}

function ContactDialog({ row, ...p }: { row?: EmergencyRecord } & DialogProps<ContactInput>) {
  const [f, setF] = useState({
    kind: (row ? (row.serviceType ? 'external' : 'internal') : 'internal') as 'internal' | 'external',
    contactName: row?.contactName ?? '',
    role: row?.role ?? '',
    department: row?.department ?? '',
    phone: row?.phone ?? '',
    altPhone: row?.meta?.altPhone ?? '',
    ext: row?.meta?.ext ?? '',
    available24x7: !!row?.meta?.available24x7,
    availability: row?.status ?? 'On duty',
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title={row ? `Edit ${row.code}` : 'Add emergency contact'}
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Save"
      onSubmit={() =>
        p.onSave({
          kind: f.kind,
          contactName: (f.contactName ?? '').trim(),
          role: (f.role ?? '').trim(),
          department: (f.department ?? '').trim() || undefined,
          phone: (f.phone ?? '').trim(),
          altPhone: (f.altPhone ?? '').trim() || undefined,
          ext: (f.ext ?? '').trim() || undefined,
          available24x7: f.available24x7,
          availability: f.availability,
        })
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <Field label="Type">
          <select className={inputCls} value={f.kind} onChange={set('kind')}>
            <option value="internal">Internal responder</option>
            <option value="external">External service</option>
          </select>
        </Field>
        <Field label="Name">
          <input className={inputCls} required value={f.contactName} onChange={set('contactName')} />
        </Field>
        <Field label={f.kind === 'external' ? 'Service (e.g. Fire brigade)' : 'Role (e.g. Fire warden)'}>
          <input className={inputCls} required value={f.role} onChange={set('role')} />
        </Field>
        <Field label="Department">
          <input className={inputCls} value={f.department} onChange={set('department')} />
        </Field>
        <Field label="Phone">
          <input className={inputCls} required value={f.phone} onChange={set('phone')} />
        </Field>
        <Field label="Alternate phone">
          <input className={inputCls} value={f.altPhone} onChange={set('altPhone')} />
        </Field>
        <Field label="Extension">
          <input className={inputCls} value={f.ext} onChange={set('ext')} />
        </Field>
        <Field label="Availability">
          <select className={inputCls} value={f.availability} onChange={set('availability')}>
            {['On duty', 'Off duty', 'On leave'].map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        </Field>
      </div>
      <label className="text-sm flex items-center gap-1">
        <input type="checkbox" checked={f.available24x7} onChange={(e) => setF({ ...f, available24x7: e.target.checked })} /> Reachable 24x7
      </label>
    </Shell>
  );
}
