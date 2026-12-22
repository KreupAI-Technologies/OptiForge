'use client';

import { dateText, percentText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import {
  apiError,
  EmployeeSalary,
  REVISION_TYPES,
  SalaryRevision,
  SalaryRevisionService,
} from '@/services/payroll-revisions.service';
import {
  BoardHeader,
  btn,
  btnGood,
  btnPrimary,
  Field,
  inputCls,
  Notices,
  SearchBox,
  StatGrid,
  TableShell,
  today,
  useBoardAction,
} from '@/components/hr/safety/BoardKit';

/**
 * Salary revisions and increments, one record per change of gross salary.
 *   revisions:   every revision; approve (not by the proposer), cancel, implement
 *   annual:      the annual increment cycle: propose one % for many employees
 *   letters:     increment letters for implemented revisions: print, download, e-mail
 *   assignments: each employee's current salary, with revise and history
 * Implementing writes the new gross/basic/CTC onto the employee, so the next
 * payroll run picks it up.
 */
export type RevisionView = 'revisions' | 'annual' | 'letters' | 'assignments';

const TONE: Record<string, string> = {
  proposed: 'bg-amber-100 text-amber-800',
  approved: 'bg-blue-100 text-blue-800',
  implemented: 'bg-green-100 text-green-800',
  cancelled: 'bg-gray-100 text-gray-600',
};
const Status = ({ s }: { s: string }) => (
  <span className={`px-2 py-0.5 rounded-full text-xs whitespace-nowrap ${TONE[s] ?? 'bg-gray-100 text-gray-700'}`}>{s}</span>
);

const inr = (v: unknown) => `₹${(Number(v) || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const empName = (e: EmployeeSalary) => e.fullName || `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim() || e.employeeCode;
const fmtDate = (d?: string | null) => (d ? dateText(d, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

type Dialog =
  | { kind: 'propose'; employee?: EmployeeSalary }
  | { kind: 'bulk'; ids: string[] }
  | { kind: 'cancel'; row: SalaryRevision }
  | { kind: 'letter'; row: SalaryRevision }
  | { kind: 'history'; employee: EmployeeSalary }
  | { kind: 'details'; row: SalaryRevision };

function letterHtml(r: SalaryRevision): string {
  const d = r.details ?? {};
  const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const row = (l: string, a: unknown, b: unknown) => `<tr><td>${l}</td><td style="text-align:right">${inr(a)}</td><td style="text-align:right">${inr(b)}</td></tr>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(d.letterNumber)}</title>
<style>body{font-family:Arial,sans-serif;max-width:720px;margin:32px auto;color:#111}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px}</style></head><body>
<p><strong>Ref:</strong> ${esc(d.letterNumber)}<br><strong>Date:</strong> ${fmtDate(String(d.implementedAt ?? ''))}</p>
<p>To,<br>${esc(r.employeeName)} (${esc(r.employeeCode)})<br>${esc(d.newDesignation || r.designation || '')}${r.department ? `, ${esc(r.department)}` : ''}</p>
<p><strong>Subject: Revision of salary</strong></p>
<p>Dear ${esc(r.employeeName)},</p>
<p>We are pleased to inform you that your salary has been revised by ${Number(r.incrementPercent).toFixed(2)}% with effect from ${fmtDate(r.effectiveDate)}${
    d.newDesignation ? `, together with your new designation of ${esc(d.newDesignation)}` : ''
  }.</p>
<table><tr><th></th><th>Before</th><th>Revised</th></tr>
${row('Basic (monthly)', d.currentBasic, d.revisedBasic)}
${row('Gross (monthly)', r.currentSalary, r.revisedSalary)}
${row('CTC (annual)', d.currentCtc, d.revisedCtc)}</table>
<p>All other terms of your employment remain unchanged. This letter is confidential.</p>
<p>For Human Resources</p>
<hr><p><strong>Employee acknowledgement</strong><br>I acknowledge receipt of this letter and accept the revised salary.</p>
<p>Signature: ____________________ &nbsp; Date: ____________</p></body></html>`;
}

export default function SalaryRevisionBoard({ view, title, subtitle }: { view: RevisionView; title: string; subtitle: string }) {
  const [rows, setRows] = useState<SalaryRevision[]>([]);
  const [employees, setEmployees] = useState<EmployeeSalary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, e] = await Promise.all([SalaryRevisionService.list(), SalaryRevisionService.employees()]);
      setRows(r);
      setEmployees(e);
    } catch (err) {
      act.setError(apiError(err, 'Could not load salary revisions'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const act = useBoardAction(load, apiError);
  useEffect(() => {
    load();
  }, [load]);

  const q = search.trim().toLowerCase();
  const openByEmployee = useMemo(() => {
    const m = new Map<string, SalaryRevision>();
    rows.filter((r) => r.status === 'proposed' || r.status === 'approved').forEach((r) => m.set(r.employeeId, r));
    return m;
  }, [rows]);

  const shown = useMemo(() => {
    let list = rows;
    if (view === 'annual') list = list.filter((r) => r.details?.revisionType === 'annual');
    if (view === 'letters') list = list.filter((r) => r.status === 'implemented');
    if (status !== 'all') list = list.filter((r) => (view === 'letters' ? (status === 'sent') === !!r.details?.letterSentAt : r.status === status));
    if (q) list = list.filter((r) => `${r.employeeName} ${r.employeeCode} ${r.department} ${r.details?.letterNumber ?? ''}`.toLowerCase().includes(q));
    return list;
  }, [rows, view, status, q]);

  const shownEmployees = useMemo(
    () =>
      employees
        .filter((e) => (e.status ?? 'active').toLowerCase() !== 'terminated')
        .filter((e) => !q || `${empName(e)} ${e.employeeCode} ${e.department?.name ?? ''}`.toLowerCase().includes(q)),
    [employees, q],
  );

  const stats =
    view === 'assignments'
      ? ([
          ['Employees', shownEmployees.length],
          ['Without a salary', employees.filter((e) => !(Number(e.grossSalary) > 0)).length],
          ['Monthly gross', inr(employees.reduce((t, e) => t + (Number(e.grossSalary) || 0), 0))],
          ['Open revisions', openByEmployee.size],
        ] as const)
      : view === 'letters'
        ? ([
            ['Letters', shown.length],
            ['Not yet sent', rows.filter((r) => r.status === 'implemented' && !r.details?.letterSentAt).length],
            ['Sent', rows.filter((r) => r.status === 'implemented' && r.details?.letterSentAt).length],
            ['Avg increase', `${avg(rows.filter((r) => r.status === 'implemented'))}%`],
          ] as const)
        : ([
            ['Proposed', shown.filter((r) => r.status === 'proposed').length],
            ['Approved, to implement', shown.filter((r) => r.status === 'approved').length],
            ['Implemented', shown.filter((r) => r.status === 'implemented').length],
            ['Monthly cost of open ones', inr(shown.filter((r) => r.status !== 'implemented' && r.status !== 'cancelled').reduce((t, r) => t + Number(r.revisedSalary) - Number(r.currentSalary), 0))],
          ] as const);

  const exportRows = () =>
    view === 'assignments'
      ? exportToCsv(
          'salary-assignments',
          shownEmployees.map((e) => ({
            code: e.employeeCode,
            name: empName(e),
            department: e.department?.name ?? '',
            basic: Number(e.basicSalary) || 0,
            gross: Number(e.grossSalary) || 0,
            ctc: Number(e.ctc) || 0,
          })),
        )
      : exportToCsv(
          `salary-${view}`,
          shown.map((r) => ({
            employee: r.employeeName,
            code: r.employeeCode,
            type: r.details?.revisionType ?? '',
            effective: r.effectiveDate,
            current: Number(r.currentSalary),
            revised: Number(r.revisedSalary),
            percent: Number(r.incrementPercent),
            status: r.status,
            letter: r.details?.letterNumber ?? '',
            letterSent: r.details?.letterSentAt ?? '',
          })),
        );

  const openLetter = (r: SalaryRevision, mode: 'print' | 'download') => {
    const html = letterHtml(r);
    if (mode === 'download') {
      const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${String(r.details?.letterNumber ?? r.id).replace(/\//g, '-')}.html`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    const w = window.open('', '_blank');
    if (!w) return act.setError('Allow pop-ups to print the letter');
    w.document.write(html);
    w.document.close();
    w.focus();
    w.print();
  };

  const emailLetter = async (r: SalaryRevision) => {
    const to = r.details?.email ?? '';
    const subject = `Salary revision ${r.details?.letterNumber ?? ''}`;
    const body = `Dear ${r.employeeName},\n\nYour monthly gross salary is revised from ${inr(r.currentSalary)} to ${inr(r.revisedSalary)} (${Number(
      r.incrementPercent,
    ).toFixed(2)}%) with effect from ${fmtDate(r.effectiveDate)}. The letter ${r.details?.letterNumber ?? ''} is attached.\n\nHuman Resources`;
    window.location.href = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    if (!r.details?.letterSentAt) await act.run(() => SalaryRevisionService.letterSent(r.id), `Letter ${r.details?.letterNumber} marked as sent`);
  };

  const actions = (r: SalaryRevision) => (
    <div className="flex flex-wrap gap-1">
      {r.status === 'proposed' && (
        <button className={btnGood} disabled={act.busy} onClick={() => act.run(() => SalaryRevisionService.approve(r.id), `Approved ${r.employeeName}'s revision`)}>
          Approve
        </button>
      )}
      {r.status === 'approved' && (
        <button
          className={btnPrimary}
          disabled={act.busy || r.effectiveDate > today()}
          title={r.effectiveDate > today() ? `Can be implemented from ${r.effectiveDate}` : 'Write the new salary onto the employee'}
          onClick={() => act.run(() => SalaryRevisionService.implement(r.id), `Implemented; ${r.employeeName}'s salary is now ${inr(r.revisedSalary)}`)}
        >
          Implement
        </button>
      )}
      {(r.status === 'proposed' || r.status === 'approved') && (
        <button className={btn} disabled={act.busy} onClick={() => setDialog({ kind: 'cancel', row: r })}>
          Cancel
        </button>
      )}
      {r.status === 'implemented' && (
        <button className={btn} onClick={() => setDialog({ kind: 'letter', row: r })}>
          Letter
        </button>
      )}
      <button className={btn} onClick={() => setDialog({ kind: 'details', row: r })}>
        Details
      </button>
    </div>
  );

  const togglePick = (id: string) =>
    setPicked((p) => {
      const n = new Set(p);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div className="w-full h-full px-3 py-2 space-y-3">
      <BoardHeader
        icon={<TrendingUp className="h-6 w-6 text-green-600" />}
        title={title}
        subtitle={subtitle}
        onRefresh={load}
        onExport={exportRows}
        actionLabel={view === 'letters' ? undefined : view === 'annual' ? 'Annual increment cycle' : 'Propose revision'}
        onAction={() => (view === 'annual' ? setDialog({ kind: 'bulk', ids: [] }) : setDialog({ kind: 'propose' }))}
      />
      <StatGrid stats={stats} />
      <Notices error={dialog ? null : act.error} notice={act.notice} />
      <div className="flex flex-wrap gap-2 items-center">
        <SearchBox value={search} onChange={setSearch} />
        {view !== 'assignments' && (
          <select className="border rounded-lg px-2 py-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
            {(view === 'letters' ? ['all', 'pending', 'sent'] : ['all', 'proposed', 'approved', 'implemented', 'cancelled']).map((s) => (
              <option key={s} value={s}>
                {s === 'all' ? 'All' : s === 'pending' ? 'Not sent' : s}
              </option>
            ))}
          </select>
        )}
        {view === 'assignments' && (
          <button className={btnPrimary} disabled={!picked.size} onClick={() => setDialog({ kind: 'bulk', ids: [...picked] })}>
            Bulk increment ({picked.size})
          </button>
        )}
      </div>

      {view === 'assignments' ? (
        <TableShell head={['', 'Employee', 'Department', 'Basic', 'Gross / month', 'CTC / year', 'Open revision', '']} loading={loading} empty={!shownEmployees.length}>
          {shownEmployees.map((e) => {
            const open = openByEmployee.get(e.id);
            return (
              <tr key={e.id} className="border-t">
                <td className="px-3 py-2">
                  <input type="checkbox" aria-label={`Select ${empName(e)}`} checked={picked.has(e.id)} onChange={() => togglePick(e.id)} />
                </td>
                <td className="px-3 py-2">
                  <div className="font-medium">{empName(e)}</div>
                  <div className="text-xs text-gray-500">
                    {e.employeeCode} · {e.designation?.title ?? e.designation?.name ?? ''}
                  </div>
                </td>
                <td className="px-3 py-2">{e.department?.name ?? '—'}</td>
                <td className="px-3 py-2">{inr(e.basicSalary)}</td>
                <td className="px-3 py-2">{Number(e.grossSalary) > 0 ? inr(e.grossSalary) : <span className="text-red-600">not set</span>}</td>
                <td className="px-3 py-2">{inr(e.ctc)}</td>
                <td className="px-3 py-2">{open ? <span>{inr(open.revisedSalary)} from {open.effectiveDate} <Status s={open.status} /></span> : '—'}</td>
                <td className="px-3 py-2">
                  <div className="flex gap-1">
                    <button className={btnPrimary} disabled={!!open || !(Number(e.grossSalary) > 0)} onClick={() => setDialog({ kind: 'propose', employee: e })}>
                      Revise
                    </button>
                    <button className={btn} onClick={() => setDialog({ kind: 'history', employee: e })}>
                      History
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </TableShell>
      ) : (
        <TableShell
          head={view === 'letters' ? ['Letter', 'Employee', 'Effective', 'Revised gross', 'Increase', 'Sent', ''] : ['Employee', 'Type', 'Effective', 'Current', 'Revised', 'Increase', 'Status', '']}
          loading={loading}
          empty={!shown.length}
        >
          {shown.map((r) =>
            view === 'letters' ? (
              <tr key={r.id} className="border-t">
                <td className="px-3 py-2 font-mono text-xs">{r.details?.letterNumber ?? '—'}</td>
                <td className="px-3 py-2">
                  <div className="font-medium">{r.employeeName}</div>
                  <div className="text-xs text-gray-500">{r.employeeCode}</div>
                </td>
                <td className="px-3 py-2">{r.effectiveDate}</td>
                <td className="px-3 py-2">{inr(r.revisedSalary)}</td>
                <td className="px-3 py-2">{Number(r.incrementPercent).toFixed(2)}%</td>
                <td className="px-3 py-2">{r.details?.letterSentAt ? fmtDate(r.details.letterSentAt) : <span className="text-amber-700">not sent</span>}</td>
                <td className="px-3 py-2">
                  <div className="flex flex-wrap gap-1">
                    <button className={btn} onClick={() => setDialog({ kind: 'letter', row: r })}>
                      Preview
                    </button>
                    <button className={btn} onClick={() => openLetter(r, 'download')}>
                      Download
                    </button>
                    <button className={btn} onClick={() => openLetter(r, 'print')}>
                      Print
                    </button>
                    <button className={btnGood} disabled={act.busy} onClick={() => emailLetter(r)}>
                      E-mail
                    </button>
                  </div>
                </td>
              </tr>
            ) : (
              <tr key={r.id} className="border-t">
                <td className="px-3 py-2">
                  <div className="font-medium">{r.employeeName}</div>
                  <div className="text-xs text-gray-500">
                    {r.employeeCode} · {r.department ?? ''}
                  </div>
                </td>
                <td className="px-3 py-2 capitalize">{r.details?.revisionType ?? '—'}</td>
                <td className="px-3 py-2">{r.effectiveDate}</td>
                <td className="px-3 py-2">{inr(r.currentSalary)}</td>
                <td className="px-3 py-2">{inr(r.revisedSalary)}</td>
                <td className="px-3 py-2">{Number(r.incrementPercent).toFixed(2)}%</td>
                <td className="px-3 py-2">
                  <Status s={r.status} />
                </td>
                <td className="px-3 py-2">{actions(r)}</td>
              </tr>
            ),
          )}
        </TableShell>
      )}

      {dialog?.kind === 'propose' && (
        <ProposeDialog
          employees={employees.filter((e) => Number(e.grossSalary) > 0 && !openByEmployee.has(e.id))}
          employee={dialog.employee}
          busy={act.busy}
          error={act.error}
          onClose={() => {
            setDialog(null);
            act.setError(null);
          }}
          onSubmit={(body) => act.run(() => SalaryRevisionService.propose(body), 'Revision proposed; it needs approval by someone else', () => setDialog(null))}
        />
      )}
      {dialog?.kind === 'bulk' && (
        <BulkDialog
          employees={employees.filter((e) => Number(e.grossSalary) > 0 && !openByEmployee.has(e.id))}
          initial={dialog.ids}
          busy={act.busy}
          error={act.error}
          onClose={() => {
            setDialog(null);
            act.setError(null);
          }}
          onSubmit={async (body) => {
            let msg = '';
            const ok = await act.run(
              async () => {
                const res = await SalaryRevisionService.proposeBulk(body);
                msg = `${(res.created ?? []).length} proposed${(res.skipped ?? []).length ? `; ${(res.skipped ?? []).length} skipped (${(res.skipped ?? []).map((s) => s.reason).slice(0, 3).join('; ')})` : ''}`;
              },
              'Increments proposed',
              () => {
                setDialog(null);
                setPicked(new Set());
              },
            );
            if (ok) act.setNotice(msg);
          }}
        />
      )}
      {dialog?.kind === 'cancel' && (
        <ReasonDialog
          title={`Cancel ${dialog.row.employeeName}'s revision`}
          busy={act.busy}
          error={act.error}
          onClose={() => {
            setDialog(null);
            act.setError(null);
          }}
          onSubmit={(reason) => act.run(() => SalaryRevisionService.cancel(dialog.row.id, reason), 'Revision cancelled', () => setDialog(null))}
        />
      )}
      {dialog?.kind === 'letter' && (
        <Shell
          title={`Increment letter ${dialog.row.details?.letterNumber ?? ''}`}
          onClose={() => setDialog(null)}
          onSubmit={() => openLetter(dialog.row, 'print')}
          submitLabel="Print"
          busy={false}
          error={null}
          wide
        >
          <iframe title="Letter preview" className="w-full h-[60vh] border rounded" srcDoc={letterHtml(dialog.row)} />
          <div className="flex gap-2 mt-2">
            <button type="button" className={btn} onClick={() => openLetter(dialog.row, 'download')}>
              Download
            </button>
            <button type="button" className={btnGood} onClick={() => emailLetter(dialog.row)}>
              E-mail to {dialog.row.details?.email || 'employee'}
            </button>
          </div>
        </Shell>
      )}
      {dialog?.kind === 'details' && (
        <Shell title={`${dialog.row.employeeName} — ${dialog.row.details?.revisionType ?? 'revision'}`} onClose={() => setDialog(null)} onSubmit={() => setDialog(null)} submitLabel="Close" busy={false} error={null}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
            {(
              [
                ['Status', dialog.row.status],
                ['Effective', dialog.row.effectiveDate],
                ['Gross', `${inr(dialog.row.currentSalary)} → ${inr(dialog.row.revisedSalary)}`],
                ['Basic', `${inr(dialog.row.details?.currentBasic)} → ${inr(dialog.row.details?.revisedBasic)}`],
                ['CTC', `${inr(dialog.row.details?.currentCtc)} → ${inr(dialog.row.details?.revisedCtc)}`],
                ['New designation', dialog.row.details?.newDesignation ?? '—'],
                ['Reason', dialog.row.details?.reason ?? '—'],
                ['Proposed by', dialog.row.details?.proposedBy ?? '—'],
                ['Approved by', dialog.row.details?.approvedBy ?? '—'],
                ['Implemented by', dialog.row.details?.implementedBy ?? '—'],
                ['Letter', dialog.row.details?.letterNumber ?? '—'],
                ['Cancel reason', dialog.row.details?.cancelReason ?? '—'],
              ] as const
            ).map(([k, v]) => (
              <React.Fragment key={k}>
                <dt className="text-gray-500">{k}</dt>
                <dd>{String(v)}</dd>
              </React.Fragment>
            ))}
          </dl>
        </Shell>
      )}
      {dialog?.kind === 'history' && (
        <Shell title={`Salary history — ${empName(dialog.employee)}`} onClose={() => setDialog(null)} onSubmit={() => setDialog(null)} submitLabel="Close" busy={false} error={null}>
          <ul className="text-sm divide-y">
            {rows
              .filter((r) => r.employeeId === dialog.employee.id)
              .map((r) => (
                <li key={r.id} className="py-1 flex justify-between gap-2">
                  <span>
                    {r.effectiveDate} · {r.details?.revisionType}
                  </span>
                  <span>
                    {inr(r.currentSalary)} → {inr(r.revisedSalary)} <Status s={r.status} />
                  </span>
                </li>
              ))}
            {!rows.some((r) => r.employeeId === dialog.employee.id) && <li className="py-2 text-gray-500">No revisions yet.</li>}
          </ul>
        </Shell>
      )}
    </div>
  );
}

function avg(rows: SalaryRevision[]): string {
  if (!rows.length) return '0';
  return (rows.reduce((t, r) => t + Number(r.incrementPercent), 0) / (rows.length || 1)).toFixed(1);
}

function ProposeDialog({
  employees,
  employee,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  employees: EmployeeSalary[];
  employee?: EmployeeSalary;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (b: Parameters<typeof SalaryRevisionService.propose>[0]) => void;
}) {
  const [employeeId, setEmployeeId] = useState(employee?.id ?? '');
  const [revisionType, setRevisionType] = useState<string>('annual');
  const [mode, setMode] = useState<'percent' | 'gross'>('percent');
  const [value, setValue] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(today());
  const [newDesignation, setNewDesignation] = useState('');
  const [reason, setReason] = useState('');
  const emp = employee ?? employees.find((e) => e.id === employeeId);
  const current = Number(emp?.grossSalary) || 0;
  const revised = mode === 'percent' ? current * (1 + (Number(value) || 0) / 100) : Number(value) || 0;
  const [localError, setLocalError] = useState<string | null>(null);
  return (
    <Shell
      title="Propose salary revision"
      subtitle="Someone other than you approves it; it takes effect on the employee when implemented"
      onClose={onClose}
      submitLabel="Propose"
      busy={busy}
      error={localError ?? error}
      onSubmit={() => {
        if (!emp) return setLocalError('Pick an employee');
        if (!(Number(value) !== 0 && value)) return setLocalError(mode === 'percent' ? 'Give the increment %' : 'Give the new gross');
        if (!reason.trim()) return setLocalError('Give a reason');
        setLocalError(null);
        onSubmit({
          employeeId: emp.id,
          revisionType,
          effectiveDate,
          ...(mode === 'percent' ? { incrementPercent: Number(value) } : { revisedGross: Number(value) }),
          ...(newDesignation.trim() ? { newDesignation: newDesignation.trim() } : {}),
          reason: reason.trim(),
        });
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        <Field label="Employee">
          {employee ? (
            <div className="mt-1 py-1.5">
              {empName(employee)} ({employee.employeeCode})
            </div>
          ) : (
            <select className={inputCls} value={employeeId} onChange={(e) => setEmployeeId(e.target.value)}>
              <option value="">Select…</option>
              {employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {empName(e)} ({e.employeeCode})
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Type">
          <select className={inputCls} value={revisionType} onChange={(e) => setRevisionType(e.target.value)}>
            {REVISION_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Change by">
          <select className={inputCls} value={mode} onChange={(e) => setMode(e.target.value as 'percent' | 'gross')}>
            <option value="percent">Percentage</option>
            <option value="gross">New monthly gross</option>
          </select>
        </Field>
        <Field label={mode === 'percent' ? 'Increment %' : 'New gross / month'}>
          <input className={inputCls} type="number" step="0.01" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Field label="Effective from">
          <input className={inputCls} type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
        </Field>
        {revisionType === 'promotion' && (
          <Field label="New designation">
            <input className={inputCls} value={newDesignation} onChange={(e) => setNewDesignation(e.target.value)} />
          </Field>
        )}
      </div>
      <Field label="Reason">
        <textarea className={inputCls} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
      {emp && (
        <p className="text-sm text-gray-700 mt-2">
          Gross {inr(current)} → <strong>{inr(revised)}</strong> ({current ? percentText(revised - current, current, 2) : '0'}%)
          {revised < current && revisionType !== 'correction' && <span className="text-red-600"> — only a correction can reduce salary</span>}
        </p>
      )}
    </Shell>
  );
}

function BulkDialog({
  employees,
  initial,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  employees: EmployeeSalary[];
  initial: string[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (b: { employeeIds: string[]; incrementPercent: number; effectiveDate: string; reason: string; revisionType: string }) => void;
}) {
  const [ids, setIds] = useState<Set<string>>(new Set(initial.length ? initial : employees.map((e) => e.id)));
  const [percent, setPercent] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(() => {
    const d = new Date();
    const y = d.getMonth() + 1 >= 4 ? d.getFullYear() + 1 : d.getFullYear();
    return `${y}-04-01`;
  });
  const [reason, setReason] = useState('Annual increment');
  const [localError, setLocalError] = useState<string | null>(null);
  const chosen = employees.filter((e) => ids.has(e.id));
  const cost = chosen.reduce((t, e) => t + (Number(e.grossSalary) || 0) * ((Number(percent) || 0) / 100), 0);
  return (
    <Shell
      title="Annual increment cycle"
      subtitle="Proposes the same % for each selected employee; each one is then approved and implemented"
      onClose={onClose}
      submitLabel={`Propose for ${chosen.length}`}
      busy={busy}
      error={localError ?? error}
      wide
      onSubmit={() => {
        if (!chosen.length) return setLocalError('Select at least one employee');
        if (!(Number(percent) > 0)) return setLocalError('Give the increment %');
        if (!reason.trim()) return setLocalError('Give a reason');
        setLocalError(null);
        onSubmit({ employeeIds: chosen.map((e) => e.id), incrementPercent: Number(percent), effectiveDate, reason: reason.trim(), revisionType: 'annual' });
      }}
    >
      <div className="grid grid-cols-3 gap-2">
        <Field label="Increment %">
          <input className={inputCls} type="number" step="0.1" value={percent} onChange={(e) => setPercent(e.target.value)} />
        </Field>
        <Field label="Effective from">
          <input className={inputCls} type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
        </Field>
        <Field label="Reason">
          <input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
      </div>
      <p className="text-sm text-gray-700 my-2">
        Added monthly cost: <strong>{inr(cost)}</strong> ({inr(cost * 12)} a year)
      </p>
      <div className="max-h-64 overflow-y-auto border rounded">
        <label className="flex items-center gap-2 px-2 py-1 border-b bg-gray-50 text-sm">
          <input type="checkbox" checked={ids.size === employees.length && employees.length > 0} onChange={(e) => setIds(new Set(e.target.checked ? employees.map((x) => x.id) : []))} />
          All employees without an open revision ({employees.length})
        </label>
        {employees.map((e) => (
          <label key={e.id} className="flex items-center gap-2 px-2 py-1 text-sm">
            <input
              type="checkbox"
              checked={ids.has(e.id)}
              onChange={() =>
                setIds((p) => {
                  const n = new Set(p);
                  if (n.has(e.id)) n.delete(e.id);
                  else n.add(e.id);
                  return n;
                })
              }
            />
            {empName(e)} ({e.employeeCode}) — {inr(e.grossSalary)}
          </label>
        ))}
      </div>
    </Shell>
  );
}

function ReasonDialog({ title, busy, error, onClose, onSubmit }: { title: string; busy: boolean; error: string | null; onClose: () => void; onSubmit: (r: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <Shell title={title} onClose={onClose} submitLabel="Confirm" busy={busy} error={error} onSubmit={() => reason.trim() && onSubmit(reason.trim())}>
      <Field label="Reason">
        <textarea className={inputCls} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Shell>
  );
}
