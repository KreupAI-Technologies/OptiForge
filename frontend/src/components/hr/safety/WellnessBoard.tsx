'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { HeartPulse } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import { apiError, CHECKUP_TYPES, EXPOSURE_TYPES, FITNESS, PROGRAM_CATEGORIES, SafetyWellnessService, WellnessRecord } from '@/services/safety-health.service';
import { BoardHeader, btn, btnGood, btnPrimary, Field, inputCls, Notices, Pill, SearchBox, StatGrid, TableShell, today, useBoardAction } from './BoardKit';

export type WellnessView = 'checkups' | 'programs' | 'occupational' | 'ergonomics';

const RECORD_TYPE: Record<WellnessView, string> = { checkups: 'checkup', programs: 'program', occupational: 'occupational', ergonomics: 'ergonomics' };

type Dialog =
  | { kind: 'new' }
  | { kind: 'result'; row: WellnessRecord }
  | { kind: 'text'; action: 'cancel' | 'resolve' | 'enroll'; row: WellnessRecord };

/**
 * Occupational health and wellness. checkups: schedule and record fitness
 * results with the next due date; programs: wellness programmes with
 * enrolment and capacity; occupational: exposure measurements against limits,
 * exceedances closed with a control action; ergonomics: workstation
 * assessments with recommendations closed one by one.
 */
export default function WellnessBoard({ view, title, subtitle }: { view: WellnessView; title: string; subtitle: string }) {
  const [rows, setRows] = useState<WellnessRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await SafetyWellnessService.list(RECORD_TYPE[view]));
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
    () => (q ? rows.filter((r) => `${r.code} ${r.title} ${r.employeeName} ${r.department} ${r.category} ${r.exposureType} ${r.provider}`.toLowerCase().includes(q)) : rows),
    [rows, q],
  );

  const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const stats = {
    checkups: [
      ['Scheduled', rows.filter((r) => r.status === 'scheduled').length],
      ['Completed this year', rows.filter((r) => r.status === 'completed' && (r.completedDate ?? '').startsWith(String(new Date().getFullYear()))).length],
      ['Restricted / unfit', rows.filter((r) => r.status === 'completed' && r.result !== 'Fit').length],
      ['Next checkup due in 30 days', rows.filter((r) => r.status === 'completed' && (r.nextDue ?? '9') <= in30).length],
    ],
    programs: [
      ['Programmes', rows.length],
      ['Active', rows.filter((r) => r.status === 'active').length],
      ['Enrolments', rows.reduce((t, r) => t + (r.participants ?? 0), 0)],
      ['Full', rows.filter((r) => r.meta?.capacity && (r.participants ?? 0) >= r.meta.capacity).length],
    ],
    occupational: [
      ['Measurements', rows.length],
      ['Exceeding limit (open)', rows.filter((r) => r.status === 'exceeded').length],
      ['Near limit (80%+)', rows.filter((r) => r.status === 'within-limit' && r.riskLevel === 'Medium').length],
      ['Resolved', rows.filter((r) => r.status === 'resolved').length],
    ],
    ergonomics: [
      ['Assessments', rows.length],
      ['Scheduled', rows.filter((r) => r.status === 'scheduled').length],
      ['High risk', rows.filter((r) => r.riskLevel === 'High').length],
      ['Open recommendations', rows.reduce((t, r) => t + (r.meta?.recommendations ?? []).filter((x: any) => !x.done).length, 0)],
    ],
  }[view] as unknown as ReadonlyArray<readonly [string, number]>;

  const exportRows = () =>
    exportToCsv(
      `wellness-${view}`,
      shown.map((r) => ({
        code: r.code ?? '',
        title: r.title ?? '',
        employee: r.employeeName ?? '',
        department: r.department ?? '',
        type: r.category ?? r.exposureType ?? '',
        scheduled: r.scheduledDate ?? '',
        completed: r.completedDate ?? '',
        result: r.result ?? '',
        risk: r.riskLevel ?? '',
        score: r.score ?? '',
        nextDue: r.nextDue ?? '',
        participants: r.participants ?? '',
        status: r.status,
      })),
    );

  const remove = (r: WellnessRecord) => {
    if (!window.confirm(`Delete ${r.code}?`)) return;
    act.run(() => SafetyWellnessService.remove(r.id), `${r.code} deleted`);
  };

  const actionLabel = { checkups: 'Schedule checkup', programs: 'New programme', occupational: 'Record measurement', ergonomics: 'Schedule assessment' }[view];

  const head = {
    checkups: ['Employee', 'Checkup', 'Date / provider', 'Result', 'Next due', 'Status', 'Actions'],
    programs: ['Programme', 'Category', 'Runs', 'Enrolled', 'Status', 'Actions'],
    occupational: ['Where', 'Exposure', 'Measured', 'Reading', 'Status', 'Actions'],
    ergonomics: ['Employee / workstation', 'Date / assessor', 'Score', 'Recommendations', 'Status', 'Actions'],
  }[view];

  return (
    <div className="w-full h-full px-3 py-2 space-y-3">
      <BoardHeader icon={<HeartPulse className="h-6 w-6 text-orange-600" />} title={title} subtitle={subtitle} onRefresh={load} onExport={exportRows} actionLabel={actionLabel} onAction={() => setDialog({ kind: 'new' })} />
      <StatGrid stats={stats} />
      <SearchBox value={search} onChange={setSearch} />
      <Notices error={act.error} notice={act.notice} />

      <TableShell head={head} loading={loading} empty={!shown.length}>
        {shown.map((r) => (
          <tr key={r.id} className="border-t align-top">
            {view === 'checkups' && (
              <>
                <td className="px-3 py-2">
                  {r.employeeName}
                  <div className="text-xs text-gray-500">{r.department ?? ''}</div>
                </td>
                <td className="px-3 py-2">
                  {r.category}
                  <div className="text-xs text-gray-500">{r.code}</div>
                </td>
                <td className="px-3 py-2">
                  {r.completedDate ?? r.scheduledDate}
                  <div className="text-xs text-gray-500">{r.provider}</div>
                </td>
                <td className="px-3 py-2">
                  {r.result ? <Pill value={r.riskLevel} /> : '—'} {r.result}
                  {r.remarks && <div className="text-xs text-gray-500 max-w-xs">{r.remarks}</div>}
                </td>
                <td className={`px-3 py-2 ${(r.nextDue ?? '9') < today() ? 'text-red-600' : ''}`}>{r.nextDue ?? '—'}</td>
              </>
            )}
            {view === 'programs' && (
              <>
                <td className="px-3 py-2 max-w-sm">
                  <div className="font-medium">{r.title}</div>
                  <div className="text-xs text-gray-500">
                    {r.code}
                    {r.provider ? ` · ${r.provider}` : ''}
                  </div>
                  {r.description && <div className="text-xs text-gray-500">{r.description}</div>}
                </td>
                <td className="px-3 py-2">{r.category}</td>
                <td className="px-3 py-2">
                  {r.scheduledDate} → {r.nextDue}
                </td>
                <td className="px-3 py-2">
                  {r.participants ?? 0}
                  {r.meta?.capacity ? ` / ${r.meta.capacity}` : ''}
                  <div className="text-xs text-gray-500 max-w-xs">{(r.meta?.enrolled ?? []).map((e: any) => e.name).join(', ')}</div>
                </td>
              </>
            )}
            {view === 'occupational' && (
              <>
                <td className="px-3 py-2">
                  {r.title}
                  <div className="text-xs text-gray-500">
                    {r.code}
                    {r.department ? ` · ${r.department}` : ''}
                  </div>
                </td>
                <td className="px-3 py-2">{r.exposureType}</td>
                <td className="px-3 py-2">
                  {r.completedDate}
                  {r.provider && <div className="text-xs text-gray-500">{r.provider}</div>}
                </td>
                <td className="px-3 py-2">
                  {r.result}
                  <div className="text-xs">
                    <Pill value={r.riskLevel} /> {r.score}% of limit
                  </div>
                  {r.meta?.action && <div className="text-xs text-green-700 max-w-xs">Action: {r.meta.action}</div>}
                </td>
              </>
            )}
            {view === 'ergonomics' && (
              <>
                <td className="px-3 py-2">
                  {r.employeeName}
                  <div className="text-xs text-gray-500">
                    {r.title} · {r.code}
                  </div>
                </td>
                <td className="px-3 py-2">
                  {r.completedDate ?? r.scheduledDate}
                  <div className="text-xs text-gray-500">{r.provider}</div>
                </td>
                <td className="px-3 py-2">{r.score != null ? <><Pill value={r.riskLevel} /> {r.score}</> : '—'}</td>
                <td className="px-3 py-2 text-xs max-w-sm">
                  {(r.meta?.recommendations ?? []).map((x: any, i: number) => (
                    <div key={i} className="flex items-start gap-1 mb-1">
                      <span className={x.done ? 'line-through text-gray-400' : ''}>{x.text}</span>
                      {!x.done && r.status === 'action-required' && (
                        <button className={btn} disabled={act.busy} onClick={() => act.run(() => SafetyWellnessService.recommendationDone(r.id, i), 'Recommendation done')}>
                          Done
                        </button>
                      )}
                    </div>
                  ))}
                </td>
              </>
            )}
            <td className="px-3 py-2">
              <Pill value={r.status} />
            </td>
            <td className="px-3 py-2">
              <div className="flex flex-wrap gap-1">
                {r.status === 'scheduled' && (
                  <>
                    <button className={btnGood} onClick={() => setDialog({ kind: 'result', row: r })}>
                      Record result
                    </button>
                    <button className={btn} onClick={() => setDialog({ kind: 'text', action: 'cancel', row: r })}>
                      Cancel
                    </button>
                  </>
                )}
                {view === 'programs' && r.status === 'active' && (
                  <>
                    <button className={btnPrimary} disabled={act.busy} onClick={() => act.run(() => SafetyWellnessService.enroll(r.id), `You joined ${r.title}`)}>
                      Join
                    </button>
                    <button className={btn} onClick={() => setDialog({ kind: 'text', action: 'enroll', row: r })}>
                      Enrol employee
                    </button>
                    <button className={btn} disabled={act.busy} onClick={() => act.run(() => SafetyWellnessService.withdraw(r.id), `You left ${r.title}`)}>
                      Leave
                    </button>
                    <button className={btn} disabled={act.busy} onClick={() => act.run(() => SafetyWellnessService.closeProgram(r.id), `${r.title} closed`)}>
                      Close
                    </button>
                  </>
                )}
                {view === 'occupational' && r.status === 'exceeded' && (
                  <button className={btnGood} onClick={() => setDialog({ kind: 'text', action: 'resolve', row: r })}>
                    Mark as resolved
                  </button>
                )}
                {(['scheduled', 'cancelled'].includes(r.status) || (view === 'programs' && !r.participants)) && (
                  <button className={`${btn} text-red-700`} onClick={() => remove(r)}>
                    Delete
                  </button>
                )}
              </div>
            </td>
          </tr>
        ))}
      </TableShell>

      {dialog?.kind === 'new' && view === 'checkups' && (
        <CheckupDialog busy={act.busy} error={act.error} onClose={() => setDialog(null)} onSave={(b) => act.run(() => SafetyWellnessService.scheduleCheckup(b), `Checkup scheduled for ${b.employeeName}`, () => setDialog(null))} />
      )}
      {dialog?.kind === 'new' && view === 'programs' && (
        <ProgramDialog busy={act.busy} error={act.error} onClose={() => setDialog(null)} onSave={(b) => act.run(() => SafetyWellnessService.createProgram(b), `${b.title} created`, () => setDialog(null))} />
      )}
      {dialog?.kind === 'new' && view === 'occupational' && (
        <ExposureDialog busy={act.busy} error={act.error} onClose={() => setDialog(null)} onSave={(b) => act.run(() => SafetyWellnessService.recordExposure(b), 'Measurement recorded', () => setDialog(null))} />
      )}
      {dialog?.kind === 'new' && view === 'ergonomics' && (
        <ErgoDialog busy={act.busy} error={act.error} onClose={() => setDialog(null)} onSave={(b) => act.run(() => SafetyWellnessService.scheduleErgo(b), `Assessment scheduled for ${b.employeeName}`, () => setDialog(null))} />
      )}
      {dialog?.kind === 'result' && view === 'checkups' && (
        <CheckupResultDialog row={dialog.row} busy={act.busy} error={act.error} onClose={() => setDialog(null)} onSave={(b) => act.run(() => SafetyWellnessService.recordCheckup(dialog.row.id, b), `${dialog.row.code} recorded`, () => setDialog(null))} />
      )}
      {dialog?.kind === 'result' && view === 'ergonomics' && (
        <ErgoResultDialog row={dialog.row} busy={act.busy} error={act.error} onClose={() => setDialog(null)} onSave={(b) => act.run(() => SafetyWellnessService.recordErgo(dialog.row.id, b), `${dialog.row.code} recorded`, () => setDialog(null))} />
      )}
      {dialog?.kind === 'text' && (
        <TextDialog
          title={{ cancel: `Cancel ${dialog.row.code}`, resolve: `Resolve ${dialog.row.code}`, enroll: `Enrol in ${dialog.row.title}` }[dialog.action]}
          label={{ cancel: 'Reason', resolve: 'Control action taken', enroll: 'Employee name' }[dialog.action]}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(text) =>
            act.run(
              () =>
                dialog.action === 'cancel'
                  ? SafetyWellnessService.cancel(dialog.row.id, text)
                  : dialog.action === 'resolve'
                    ? SafetyWellnessService.resolveExposure(dialog.row.id, text)
                    : SafetyWellnessService.enroll(dialog.row.id, text),
              dialog.action === 'enroll' ? `${text} enrolled` : `${dialog.row.code} updated`,
              () => setDialog(null),
            )
          }
        />
      )}
    </div>
  );
}

type P<T> = { busy: boolean; error: string | null; onClose: () => void; onSave: (b: T) => void };
type Change = React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>;

function TextDialog({ title, label, ...p }: { title: string; label: string } & P<string>) {
  const [text, setText] = useState('');
  return (
    <Shell title={title} onClose={p.onClose} busy={p.busy} error={p.error} submitLabel="Save" onSubmit={() => p.onSave(text.trim())}>
      <Field label={label}>
        <input className={inputCls} required value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
    </Shell>
  );
}

function CheckupDialog(p: P<Parameters<typeof SafetyWellnessService.scheduleCheckup>[0]>) {
  const [f, setF] = useState({ employeeName: '', employeeId: '', department: '', category: CHECKUP_TYPES[1], scheduledDate: today(), provider: '' });
  const set = (k: keyof typeof f) => (e: Change) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title="Schedule health checkup"
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Schedule"
      onSubmit={() => p.onSave({ employeeName: (f.employeeName ?? '').trim(), employeeId: (f.employeeId ?? '').trim() || undefined, department: (f.department ?? '').trim() || undefined, category: f.category, scheduledDate: f.scheduledDate, provider: (f.provider ?? '').trim() })}
    >
      <div className="grid grid-cols-2 gap-2">
        <Field label="Employee">
          <input className={inputCls} required value={f.employeeName} onChange={set('employeeName')} />
        </Field>
        <Field label="Employee code">
          <input className={inputCls} value={f.employeeId} onChange={set('employeeId')} />
        </Field>
        <Field label="Department">
          <input className={inputCls} value={f.department} onChange={set('department')} />
        </Field>
        <Field label="Checkup">
          <select className={inputCls} value={f.category} onChange={set('category')}>
            {CHECKUP_TYPES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Date">
          <input className={inputCls} type="date" min={today()} required value={f.scheduledDate} onChange={set('scheduledDate')} />
        </Field>
        <Field label="Clinic / doctor">
          <input className={inputCls} required value={f.provider} onChange={set('provider')} />
        </Field>
      </div>
    </Shell>
  );
}

function CheckupResultDialog({ row, ...p }: { row: WellnessRecord } & P<{ completedDate?: string; result: string; restrictions?: string; nextDueMonths: number }>) {
  const [f, setF] = useState({ completedDate: today(), result: FITNESS[0], restrictions: '', nextDueMonths: '12' });
  const set = (k: keyof typeof f) => (e: Change) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title={`Result: ${row.code}`}
      subtitle={`${row.category} for ${row.employeeName}`}
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Record result"
      onSubmit={() => p.onSave({ completedDate: f.completedDate, result: f.result, restrictions: (f.restrictions ?? '').trim() || undefined, nextDueMonths: Number(f.nextDueMonths) || 12 })}
    >
      <div className="grid grid-cols-3 gap-2">
        <Field label="Checked on">
          <input className={inputCls} type="date" max={today()} value={f.completedDate} onChange={set('completedDate')} />
        </Field>
        <Field label="Fitness">
          <select className={inputCls} value={f.result} onChange={set('result')}>
            {FITNESS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Next checkup in (months)">
          <input className={inputCls} type="number" min={1} max={60} value={f.nextDueMonths} onChange={set('nextDueMonths')} />
        </Field>
      </div>
      <Field label="Restrictions / advice">
        <textarea className={inputCls} rows={2} required={f.result === 'Fit with restrictions'} value={f.restrictions} onChange={set('restrictions')} />
      </Field>
    </Shell>
  );
}

function ProgramDialog(p: P<Parameters<typeof SafetyWellnessService.createProgram>[0]>) {
  const [f, setF] = useState({ title: '', category: PROGRAM_CATEGORIES[0], scheduledDate: today(), endDate: '', provider: '', capacity: '', description: '' });
  const set = (k: keyof typeof f) => (e: Change) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title="New wellness programme"
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Create"
      onSubmit={() =>
        p.onSave({
          title: (f.title ?? '').trim(),
          category: f.category,
          scheduledDate: f.scheduledDate,
          endDate: f.endDate,
          provider: (f.provider ?? '').trim() || undefined,
          capacity: f.capacity ? Number(f.capacity) : undefined,
          description: (f.description ?? '').trim() || undefined,
        })
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <Field label="Programme">
          <input className={inputCls} required value={f.title} onChange={set('title')} />
        </Field>
        <Field label="Category">
          <select className={inputCls} value={f.category} onChange={set('category')}>
            {PROGRAM_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Starts">
          <input className={inputCls} type="date" required value={f.scheduledDate} onChange={set('scheduledDate')} />
        </Field>
        <Field label="Ends">
          <input className={inputCls} type="date" min={f.scheduledDate} required value={f.endDate} onChange={set('endDate')} />
        </Field>
        <Field label="Provider">
          <input className={inputCls} value={f.provider} onChange={set('provider')} />
        </Field>
        <Field label="Capacity">
          <input className={inputCls} type="number" min={1} value={f.capacity} onChange={set('capacity')} />
        </Field>
      </div>
      <Field label="Description">
        <textarea className={inputCls} rows={2} value={f.description} onChange={set('description')} />
      </Field>
    </Shell>
  );
}

function ExposureDialog(p: P<Parameters<typeof SafetyWellnessService.recordExposure>[0]>) {
  const [f, setF] = useState({ exposureType: EXPOSURE_TYPES[0], title: '', department: '', value: '', limit: '', unit: 'dB(A)', measuredOn: today(), provider: '' });
  const set = (k: keyof typeof f) => (e: Change) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title="Record exposure measurement"
      subtitle="Readings above the limit stay open until a control action is recorded"
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Record"
      onSubmit={() =>
        p.onSave({
          exposureType: f.exposureType,
          title: (f.title ?? '').trim(),
          department: (f.department ?? '').trim() || undefined,
          value: Number(f.value),
          limit: Number(f.limit),
          unit: (f.unit ?? '').trim(),
          measuredOn: f.measuredOn,
          provider: (f.provider ?? '').trim() || undefined,
        })
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <Field label="Exposure">
          <select className={inputCls} value={f.exposureType} onChange={set('exposureType')}>
            {EXPOSURE_TYPES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Location / process">
          <input className={inputCls} required value={f.title} onChange={set('title')} />
        </Field>
        <Field label="Department">
          <input className={inputCls} value={f.department} onChange={set('department')} />
        </Field>
        <Field label="Measured on">
          <input className={inputCls} type="date" max={today()} value={f.measuredOn} onChange={set('measuredOn')} />
        </Field>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Reading">
          <input className={inputCls} type="number" min={0} step="any" required value={f.value} onChange={set('value')} />
        </Field>
        <Field label="Limit">
          <input className={inputCls} type="number" min={0} step="any" required value={f.limit} onChange={set('limit')} />
        </Field>
        <Field label="Unit">
          <input className={inputCls} required value={f.unit} onChange={set('unit')} />
        </Field>
      </div>
      <Field label="Measured by">
        <input className={inputCls} value={f.provider} onChange={set('provider')} />
      </Field>
    </Shell>
  );
}

function ErgoDialog(p: P<Parameters<typeof SafetyWellnessService.scheduleErgo>[0]>) {
  const [f, setF] = useState({ employeeName: '', department: '', title: '', scheduledDate: today(), provider: '' });
  const set = (k: keyof typeof f) => (e: Change) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title="Schedule ergonomic assessment"
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Schedule"
      onSubmit={() => p.onSave({ employeeName: (f.employeeName ?? '').trim(), department: (f.department ?? '').trim() || undefined, title: (f.title ?? '').trim(), scheduledDate: f.scheduledDate, provider: (f.provider ?? '').trim() })}
    >
      <div className="grid grid-cols-2 gap-2">
        <Field label="Employee">
          <input className={inputCls} required value={f.employeeName} onChange={set('employeeName')} />
        </Field>
        <Field label="Department">
          <input className={inputCls} value={f.department} onChange={set('department')} />
        </Field>
        <Field label="Workstation">
          <input className={inputCls} required value={f.title} onChange={set('title')} />
        </Field>
        <Field label="Date">
          <input className={inputCls} type="date" min={today()} required value={f.scheduledDate} onChange={set('scheduledDate')} />
        </Field>
        <Field label="Assessor">
          <input className={inputCls} required value={f.provider} onChange={set('provider')} />
        </Field>
      </div>
    </Shell>
  );
}

function ErgoResultDialog({ row, ...p }: { row: WellnessRecord } & P<{ score: number; recommendations: string[] }>) {
  const [score, setScore] = useState('');
  const [recs, setRecs] = useState('');
  const n = Number(score);
  const level = score === '' ? '' : n >= 60 ? 'High' : n >= 30 ? 'Medium' : 'Low';
  return (
    <Shell
      title={`Result: ${row.code}`}
      subtitle={`${row.title} for ${row.employeeName}`}
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Record result"
      onSubmit={() => p.onSave({ score: n, recommendations: recs.split('\n').map((s) => s.trim()).filter(Boolean) })}
    >
      <Field label="Risk score (0-100, higher is worse)">
        <input className={inputCls} type="number" min={0} max={100} required value={score} onChange={(e) => setScore(e.target.value)} />
      </Field>
      {level && (
        <div className="text-sm">
          Risk <Pill value={level} />
        </div>
      )}
      <Field label="Recommendations (one per line; required for medium and high risk)">
        <textarea className={inputCls} rows={4} value={recs} onChange={(e) => setRecs(e.target.value)} />
      </Field>
    </Shell>
  );
}
