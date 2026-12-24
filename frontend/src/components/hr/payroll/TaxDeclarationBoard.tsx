'use client';

import { DataGrid } from '@/components/data-grid';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FileText } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import { EmployeeOption, HrLoansService } from '@/services/hr-loans.service';
import { apiError, cappedTotal, currentFinancialYear, TAX_SECTIONS, TaxDeclaration, TaxDeclarationService } from '@/services/payroll-revisions.service';
import { BoardHeader, btn, btnGood, btnPrimary, Field, inputCls, Notices, SearchBox, StatGrid, TableShell, useBoardAction } from '@/components/hr/safety/BoardKit';
import { currencySign } from '@/lib/currency';

const TONE: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  submitted: 'bg-amber-100 text-amber-800',
  verified: 'bg-blue-100 text-blue-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
};
// Indian income-tax declarations: rupees whatever the company currency is.
const inr = (v: unknown) => `${currencySign('INR')}${(Number(v) || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const empName = (e: EmployeeOption) => e.fullName || `${e.firstName ?? ''} ${e.lastName ?? ''}`.trim() || e.employeeCode;

type Dialog =
  | { kind: 'declare'; row?: TaxDeclaration }
  | { kind: 'proof'; row: TaxDeclaration }
  | { kind: 'verify'; row: TaxDeclaration }
  | { kind: 'reject'; row: TaxDeclaration }
  | { kind: 'details'; row: TaxDeclaration };

function fyOptions(): string[] {
  const cur = Number(currentFinancialYear().slice(0, 4));
  return [cur + 1, cur, cur - 1, cur - 2].map((y) => `${y}-${String((y + 1) % 100).padStart(2, '0')}`);
}

/**
 * Employee investment declarations (old tax regime). An employee's draft is
 * submitted with proofs, verified per section by payroll (never above the
 * declared or proven amount) and approved by someone other than the verifier.
 * Approved deductions reduce TDS in the payroll run for the financial year.
 */
export default function TaxDeclarationBoard() {
  const [fy, setFy] = useState(currentFinancialYear());
  const [rows, setRows] = useState<TaxDeclaration[]>([]);
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await TaxDeclarationService.list(fy));
    } catch (e) {
      act.setError(apiError(e, 'Could not load declarations'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fy]);
  const act = useBoardAction(load, apiError);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    HrLoansService.employees().then(setEmployees).catch(() => setEmployees([]));
  }, []);

  const q = search.trim().toLowerCase();
  const shown = useMemo(
    () => rows.filter((r) => (status === 'all' || r.status === status) && (!q || `${r.employeeName} ${r.employeeCode} ${r.department}`.toLowerCase().includes(q))),
    [rows, status, q],
  );
  const close = () => {
    setDialog(null);
    act.setError(null);
  };

  return (
    <div className="w-full h-full px-3 py-2 space-y-3">
      <BoardHeader
        icon={<FileText className="h-4 w-4 text-blue-600" />}
        title="Investment Declarations"
        subtitle="80C, 80D, HRA and other deductions under the old regime; approved amounts reduce TDS in payroll"
        onRefresh={load}
        onExport={() =>
          exportToCsv(
            `investment-declarations-${fy}`,
            shown.map((r) => ({
              code: r.employeeCode,
              employee: r.employeeName,
              department: r.department ?? '',
              regime: r.details?.regime ?? '',
              status: r.status,
              deductions: Number(r.amount),
              ...Object.fromEntries(TAX_SECTIONS.map((s) => [`declared_${s.key}`, r.details?.declared?.[s.key] ?? 0])),
              proofs: r.details?.proofs?.length ?? 0,
            })),
          )
        }
        actionLabel="New declaration"
        onAction={() => setDialog({ kind: 'declare' })}
      />
      <StatGrid
        stats={[
          ['Declarations', rows.length],
          ['Awaiting verification', rows.filter((r) => r.status === 'submitted').length],
          ['Awaiting approval', rows.filter((r) => r.status === 'verified').length],
          ['Approved deductions', inr(rows.filter((r) => r.status === 'approved').reduce((t, r) => t + Number(r.amount), 0))],
        ]}
      />
      <Notices error={dialog ? null : act.error} notice={act.notice} />
      <div className="flex flex-wrap gap-2 items-center">
        <SearchBox value={search} onChange={setSearch} />
        <select className="h-8 rounded border border-gray-300 px-2 text-sm" value={fy} onChange={(e) => setFy(e.target.value)} aria-label="Financial year">
          {fyOptions().map((y) => (
            <option key={y} value={y}>
              FY {y}
            </option>
          ))}
        </select>
        <select className="h-8 rounded border border-gray-300 px-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
          {['all', 'draft', 'submitted', 'verified', 'approved', 'rejected'].map((s) => (
            <option key={s} value={s}>
              {s === 'all' ? 'All statuses' : s}
            </option>
          ))}
        </select>
      </div>
      <TableShell head={['Employee', 'Regime', 'Declared (capped)', 'Proofs', 'Status', '']} loading={loading} empty={!shown.length}>
        {shown.map((r) => (
          <tr key={r.id} className="border-t">
            <td>
              <div className="font-medium">{r.employeeName}</div>
              <div className="text-xs text-gray-500">
                {r.employeeCode} · {r.department ?? ''}
              </div>
            </td>
            <td className="capitalize">{r.details?.regime ?? '—'}</td>
            <td>{inr(cappedTotal(r.details?.declared))}</td>
            <td>{r.details?.proofs?.length ?? 0}</td>
            <td>
              <span className={`px-1.5 py-0.5 rounded text-xs ${TONE[r.status] ?? ''}`}>{r.status}</span>
            </td>
            <td>
              <div className="flex flex-wrap gap-1">
                {(r.status === 'draft' || r.status === 'rejected') && (
                  <>
                    <button className={btn} onClick={() => setDialog({ kind: 'declare', row: r })}>
                      Edit
                    </button>
                    <button className={btn} onClick={() => setDialog({ kind: 'proof', row: r })}>
                      Add proof
                    </button>
                    <button className={btnPrimary} disabled={act.busy} onClick={() => act.run(() => TaxDeclarationService.submit(r.id), `${r.employeeName}'s declaration submitted`)}>
                      Submit
                    </button>
                  </>
                )}
                {r.status === 'submitted' && (
                  <>
                    <button className={btn} onClick={() => setDialog({ kind: 'proof', row: r })}>
                      Add proof
                    </button>
                    <button className={btnGood} onClick={() => setDialog({ kind: 'verify', row: r })}>
                      Verify
                    </button>
                  </>
                )}
                {r.status === 'verified' && (
                  <button className={btnGood} disabled={act.busy} onClick={() => act.run(() => TaxDeclarationService.approve(r.id), `Approved; ${r.employeeName}'s TDS uses these deductions from the next run`)}>
                    Approve
                  </button>
                )}
                {(r.status === 'submitted' || r.status === 'verified') && (
                  <button className={btn} onClick={() => setDialog({ kind: 'reject', row: r })}>
                    Reject
                  </button>
                )}
                <button className={btn} onClick={() => setDialog({ kind: 'details', row: r })}>
                  Details
                </button>
              </div>
            </td>
          </tr>
        ))}
      </TableShell>

      {dialog?.kind === 'declare' && (
        <DeclareDialog
          fy={fy}
          row={dialog.row}
          employees={employees}
          busy={act.busy}
          error={act.error}
          onClose={close}
          onSubmit={(b) => act.run(() => TaxDeclarationService.save(b), 'Declaration saved as draft', () => setDialog(null))}
        />
      )}
      {dialog?.kind === 'proof' && (
        <ProofDialog
          row={dialog.row}
          busy={act.busy}
          error={act.error}
          onClose={close}
          onSubmit={(b) => act.run(() => TaxDeclarationService.addProof(dialog.row.id, b), 'Proof recorded', () => setDialog(null))}
        />
      )}
      {dialog?.kind === 'verify' && (
        <VerifyDialog
          row={dialog.row}
          busy={act.busy}
          error={act.error}
          onClose={close}
          onSubmit={(v, note) => act.run(() => TaxDeclarationService.verify(dialog.row.id, v, note), 'Verified; awaiting approval', () => setDialog(null))}
        />
      )}
      {dialog?.kind === 'reject' && (
        <RejectDialog
          busy={act.busy}
          error={act.error}
          onClose={close}
          onSubmit={(reason) => act.run(() => TaxDeclarationService.reject(dialog.row.id, reason), 'Declaration sent back to the employee', () => setDialog(null))}
        />
      )}
      {dialog?.kind === 'details' && (
        <Shell title={`${dialog.row.employeeName} — FY ${dialog.row.financialYear}`} onClose={() => setDialog(null)} onSubmit={() => setDialog(null)} submitLabel="Close" busy={false} error={null} wide>
          <DataGrid>
            <thead className="text-gray-600">
              <tr>
                <th>Section</th>
                <th>Declared</th>
                <th>Proven</th>
                <th>Verified</th>
              </tr>
            </thead>
            <tbody>
              {TAX_SECTIONS.map((s) => {
                const proven = (dialog.row.details?.proofs ?? []).filter((p) => p.section === s.key).reduce((t, p) => t + Number(p.amount), 0);
                const declared = dialog.row.details?.declared?.[s.key] ?? 0;
                if (!declared && !proven) return null;
                return (
                  <tr key={s.key} className="border-t">
                    <td>{s.label}</td>
                    <td>{inr(declared)}</td>
                    <td>{inr(proven)}</td>
                    <td>{dialog.row.details?.verified ? inr(dialog.row.details.verified[s.key]) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </DataGrid>
          <h4 className="font-medium mt-3 text-sm">Proofs</h4>
          <ul className="text-sm">
            {(dialog.row.details?.proofs ?? []).map((p, i) => (
              <li key={i}>
                {p.section}: {p.reference} — {inr(p.amount)} ({p.by})
              </li>
            ))}
            {!dialog.row.details?.proofs?.length && <li className="text-gray-500">None yet.</li>}
          </ul>
          {dialog.row.details?.rejectReason && <p className="text-sm text-red-700 mt-2">Rejected: {dialog.row.details.rejectReason}</p>}
          {dialog.row.details?.verifyNote && <p className="text-sm mt-2">Verifier note: {dialog.row.details.verifyNote}</p>}
        </Shell>
      )}
    </div>
  );
}

function DeclareDialog({
  fy,
  row,
  employees,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  fy: string;
  row?: TaxDeclaration;
  employees: EmployeeOption[];
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (b: Parameters<typeof TaxDeclarationService.save>[0]) => void;
}) {
  const [employeeId, setEmployeeId] = useState(row?.employeeId ?? '');
  const [regime, setRegime] = useState<'old' | 'new'>((row?.details?.regime as 'old' | 'new') ?? 'old');
  const [amounts, setAmounts] = useState<Record<string, string>>(() =>
    Object.fromEntries(TAX_SECTIONS.map((s) => [s.key, row?.details?.declared?.[s.key] ? String(row.details.declared[s.key]) : ''])),
  );
  const [rentPaid, setRentPaid] = useState(row?.details?.rentPaid ? String(row.details.rentPaid) : '');
  const [landlordPan, setLandlordPan] = useState(row?.details?.landlordPan ?? '');
  const [localError, setLocalError] = useState<string | null>(null);
  const declared = Object.fromEntries(Object.entries(amounts).map(([k, v]) => [k, Number(v) || 0]));
  return (
    <Shell
      title={row ? `Edit declaration — ${row.employeeName}` : `New declaration — FY ${fy}`}
      onClose={onClose}
      submitLabel="Save draft"
      busy={busy}
      error={localError ?? error}
      wide
      onSubmit={() => {
        if (!employeeId) return setLocalError('Pick an employee');
        setLocalError(null);
        onSubmit({
          employeeId,
          financialYear: row?.financialYear ?? fy,
          regime,
          declared,
          ...(rentPaid ? { rentPaid: Number(rentPaid) } : {}),
          ...(landlordPan.trim() ? { landlordPan: landlordPan.trim() } : {}),
        });
      }}
    >
      <div className="grid grid-cols-2 gap-2">
        <Field label="Employee">
          {row ? (
            <div className="mt-1 py-1.5">{row.employeeName}</div>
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
        <Field label="Tax regime">
          <select className={inputCls} value={regime} onChange={(e) => setRegime(e.target.value as 'old' | 'new')}>
            <option value="old">Old (with deductions)</option>
            <option value="new">New (deductions not used)</option>
          </select>
        </Field>
        {TAX_SECTIONS.map((s) => (
          <Field key={s.key} label={`${s.label}${s.cap ? ` — max ${inr(s.cap)}` : ''}`}>
            <input className={inputCls} type="number" min={0} value={amounts[s.key]} onChange={(e) => setAmounts({ ...amounts, [s.key]: e.target.value })} />
          </Field>
        ))}
        {Number(amounts.HRA) > 0 && (
          <>
            <Field label="Annual rent paid">
              <input className={inputCls} type="number" min={0} value={rentPaid} onChange={(e) => setRentPaid(e.target.value)} />
            </Field>
            <Field label="Landlord PAN (rent above ₹1,00,000)">
              <input className={inputCls} value={landlordPan} maxLength={10} onChange={(e) => setLandlordPan(e.target.value)} />
            </Field>
          </>
        )}
      </div>
      <p className="text-sm mt-2">
        Deductions after section limits: <strong>{inr(cappedTotal(declared))}</strong>
        {regime === 'new' && <span className="text-amber-700"> — not applied under the new regime</span>}
      </p>
    </Shell>
  );
}

function ProofDialog({
  row,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  row: TaxDeclaration;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (b: { section: string; reference: string; amount: number }) => void;
}) {
  const sections = TAX_SECTIONS.filter((s) => (row.details?.declared?.[s.key] ?? 0) > 0);
  const [section, setSection] = useState(sections[0]?.key ?? '80C');
  const [reference, setReference] = useState('');
  const [amount, setAmount] = useState('');
  return (
    <Shell
      title={`Add proof — ${row.employeeName}`}
      subtitle="Receipt, policy or certificate number for a declared section"
      onClose={onClose}
      submitLabel="Add"
      busy={busy}
      error={error}
      onSubmit={() => reference.trim() && Number(amount) > 0 && onSubmit({ section, reference: reference.trim(), amount: Number(amount) })}
    >
      <Field label="Section">
        <select className={inputCls} value={section} onChange={(e) => setSection(e.target.value)}>
          {(sections.length ? sections : TAX_SECTIONS).map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Reference">
        <input className={inputCls} value={reference} onChange={(e) => setReference(e.target.value)} />
      </Field>
      <Field label="Amount">
        <input className={inputCls} type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
    </Shell>
  );
}

function VerifyDialog({
  row,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  row: TaxDeclaration;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (v: Record<string, number>, note?: string) => void;
}) {
  const proven = (k: string) => (row.details?.proofs ?? []).filter((p) => p.section === k).reduce((t, p) => t + Number(p.amount), 0);
  const sections = TAX_SECTIONS.filter((s) => (row.details?.declared?.[s.key] ?? 0) > 0);
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(sections.map((s) => [s.key, String(Math.min(row.details?.declared?.[s.key] ?? 0, proven(s.key)))])),
  );
  const [note, setNote] = useState('');
  return (
    <Shell
      title={`Verify — ${row.employeeName}`}
      subtitle="Accept up to the lower of declared and proven per section"
      onClose={onClose}
      submitLabel="Verify"
      busy={busy}
      error={error}
      onSubmit={() => onSubmit(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, Number(v) || 0])), note.trim() || undefined)}
    >
      <table className="of-table">
        <thead className="text-gray-600">
          <tr>
            <th>Section</th>
            <th>Declared</th>
            <th>Proven</th>
            <th>Accept</th>
          </tr>
        </thead>
        <tbody>
          {sections.map((s) => (
            <tr key={s.key} className="border-t">
              <td>{s.key}</td>
              <td>{inr(row.details?.declared?.[s.key])}</td>
              <td>{inr(proven(s.key))}</td>
              <td>
                <input className="h-8 w-28 rounded border border-gray-300 px-2 text-sm" type="number" min={0} value={values[s.key]} onChange={(e) => setValues({ ...values, [s.key]: e.target.value })} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <Field label="Note">
        <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Shell>
  );
}

function RejectDialog({ busy, error, onClose, onSubmit }: { busy: boolean; error: string | null; onClose: () => void; onSubmit: (r: string) => void }) {
  const [reason, setReason] = useState('');
  return (
    <Shell title="Send back to employee" onClose={onClose} submitLabel="Reject" busy={busy} error={error} onSubmit={() => reason.trim() && onSubmit(reason.trim())}>
      <Field label="Reason">
        <textarea className={inputCls} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Shell>
  );
}
