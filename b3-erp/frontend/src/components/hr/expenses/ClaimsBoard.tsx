'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import {
  CLAIM_CATEGORIES,
  CLAIM_STATUS_LABEL,
  Claim,
  ClaimStatus,
  Trip,
  expenseWorkflow as api,
} from '@/services/hr-expense-workflow.service';
import { Field, ReasonDialog, Shell, day, errText, input, money, useAction } from '@/components/hr/recruitment/ui';
import { StatusPill, Tiles, Toolbar, btn, matches, sum } from './common';

const ALL: ClaimStatus[] = ['draft', 'pending', 'approved', 'rejected', 'paid'];

/**
 * One board for expense, travel-expense and reimbursement claims. Each row
 * offers only the actions its status allows; the server refuses an approval
 * by the person who raised the claim.
 */
export default function ClaimsBoard({
  title,
  subtitle,
  kind,
  statuses = ALL,
  allowNew = true,
  openNew = false,
}: {
  title: string;
  subtitle?: string;
  kind?: 'expense' | 'travel' | 'reimbursement';
  statuses?: ClaimStatus[];
  allowNew?: boolean;
  openNew?: boolean;
}) {
  const [rows, setRows] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<Claim | 'new' | null>(openNew ? 'new' : null);
  const [rejecting, setRejecting] = useState<Claim | null>(null);
  const [paying, setPaying] = useState<Claim | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const all = await api.claims(kind ? { kind } : {});
      setRows(all.filter((c) => statuses.includes(c.status)));
    } catch (e) {
      setLoadError(errText(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, statuses.join(',')]);

  useEffect(() => {
    load();
  }, [load]);

  const { busy, error, setError, run } = useAction(load);

  const shown = useMemo(
    () =>
      rows.filter(
        (c) => (!status || c.status === status) && matches(search, c.claimNumber, c.employeeName, c.employeeCode, c.category, c.description, c.destination),
      ),
    [rows, status, search],
  );

  const exportRows = () =>
    exportToCsv(
      `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`,
      shown.map((c) => ({
        number: c.claimNumber,
        employee: c.employeeName,
        code: c.employeeCode ?? '',
        category: c.category ?? '',
        description: c.description ?? '',
        amount: Number(c.amount) || 0,
        status: CLAIM_STATUS_LABEL[c.status] ?? c.status,
        submitted: day(c.submittedDate),
        approver: c.approver ?? '',
        paid: day(c.paidDate),
        reference: c.paymentReference ?? '',
      })),
    );

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          {subtitle && <p className="text-sm text-gray-600">{subtitle}</p>}
        </div>
        <div className="flex gap-2">
          <button type="button" className={btn.outline} onClick={exportRows} disabled={!shown.length}>
            <Download className="h-4 w-4 inline mr-1" />
            Export
          </button>
          {allowNew && (
            <button type="button" className={btn.primary} onClick={() => setEditing('new')}>
              <Plus className="h-4 w-4 inline mr-1" />
              New claim
            </button>
          )}
        </div>
      </div>

      <Tiles
        items={[
          { label: 'Claims', value: shown.length },
          { label: 'Total claimed', value: money(sum(shown, 'amount')) },
          { label: 'Awaiting approval', value: money(sum(shown.filter((c) => c.status === 'pending'), 'amount')) },
          { label: 'Approved, to pay', value: money(sum(shown.filter((c) => c.status === 'approved'), 'amount')) },
        ]}
      />

      <Toolbar
        search={search}
        onSearch={setSearch}
        status={status}
        onStatus={setStatus}
        statuses={statuses.map((s) => ({ value: s, label: CLAIM_STATUS_LABEL[s] }))}
        onReload={load}
      />

      {(loadError || error) && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex justify-between">
          <span>{loadError || error}</span>
          {error && (
            <button type="button" className="text-xs underline" onClick={() => setError(null)}>
              Dismiss
            </button>
          )}
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">Claim</th>
              <th className="px-3 py-2">Employee</th>
              <th className="px-3 py-2">Category</th>
              <th className="px-3 py-2 text-right">Amount</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Dates</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-gray-500">
                  Loading...
                </td>
              </tr>
            )}
            {!loading && !shown.length && (
              <tr>
                <td colSpan={7} className="px-3 py-6 text-center text-gray-500">
                  No claims here.
                </td>
              </tr>
            )}
            {!loading &&
              shown.map((c) => {
                const k = (a: string) => `${a}:${c.id}`;
                return (
                  <tr key={c.id} className="border-t border-gray-100 align-top">
                    <td className="px-3 py-2">
                      <div className="font-medium text-gray-900">{c.claimNumber}</div>
                      <div className="text-xs text-gray-500 capitalize">{c.kind}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div>{c.employeeName}</div>
                      <div className="text-xs text-gray-500">{[c.employeeCode, c.department].filter(Boolean).join(' · ')}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div>{c.category ?? '—'}</div>
                      {c.description && <div className="text-xs text-gray-500 max-w-xs truncate">{c.description}</div>}
                    </td>
                    <td className="px-3 py-2 text-right font-medium">{money(c.amount)}</td>
                    <td className="px-3 py-2">
                      <StatusPill status={c.status} label={CLAIM_STATUS_LABEL[c.status]} />
                      {c.status === 'pending' && (c.approvalLevel ?? 0) > 0 && (
                        <div className="text-xs text-gray-500 mt-1" title={(c.approvalTrail ?? []).map((t) => `Level ${t.level}: ${t.by}`).join(', ')}>
                          {c.approvalLevel} level(s) approved
                        </div>
                      )}
                      {c.status === 'rejected' && c.rejectionReason && <div className="text-xs text-red-600 mt-1 max-w-[180px]">{c.rejectionReason}</div>}
                      {c.status === 'paid' && c.paymentReference && <div className="text-xs text-gray-500 mt-1">Ref {c.paymentReference}</div>}
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-600">
                      {c.submittedDate && <div>Submitted {day(c.submittedDate)}</div>}
                      {c.approvedDate && <div>Approved {day(c.approvedDate)}{c.approver ? ` by ${c.approver}` : ''}</div>}
                      {c.paidDate && <div>Paid {day(c.paidDate)}</div>}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-2">
                        {(c.status === 'draft' || c.status === 'rejected') && (
                          <>
                            <button type="button" className={btn.link} onClick={() => setEditing(c)}>
                              Edit
                            </button>
                            <button type="button" className={btn.ok} disabled={busy === k('submit')} onClick={() => run(k('submit'), () => api.submitClaim(c.id))}>
                              {c.status === 'rejected' ? 'Resubmit' : 'Submit'}
                            </button>
                          </>
                        )}
                        {c.status === 'draft' && (
                          <button
                            type="button"
                            className={btn.danger}
                            disabled={busy === k('del')}
                            onClick={() => window.confirm(`Delete draft ${c.claimNumber}?`) && run(k('del'), () => api.deleteClaim(c.id))}
                          >
                            Delete
                          </button>
                        )}
                        {c.status === 'pending' && (
                          <>
                            <button type="button" className={btn.ok} disabled={busy === k('ok')} onClick={() => run(k('ok'), () => api.approveClaim(c.id))}>
                              Approve
                            </button>
                            <button type="button" className={btn.danger} onClick={() => setRejecting(c)}>
                              Reject
                            </button>
                          </>
                        )}
                        {c.status === 'approved' && (
                          <button type="button" className={btn.ok} onClick={() => setPaying(c)}>
                            Record payment
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
          </tbody>
        </table>
      </div>

      {editing && (
        <ClaimDialog claim={editing === 'new' ? null : editing} kind={kind} onClose={() => setEditing(null)} onSaved={load} />
      )}
      {rejecting && (
        <ReasonDialog
          title={`Reject ${rejecting.claimNumber}`}
          subtitle={`${rejecting.employeeName} · ${money(rejecting.amount)}`}
          submitLabel="Reject claim"
          onClose={() => setRejecting(null)}
          onSubmit={async (reason) => {
            await api.rejectClaim(rejecting.id, reason);
            await load();
          }}
        />
      )}
      {paying && <PayDialog claim={paying} onClose={() => setPaying(null)} onSaved={load} />}
    </div>
  );
}

function ClaimDialog({
  claim,
  kind,
  onClose,
  onSaved,
}: {
  claim: Claim | null;
  kind?: string;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const [f, setF] = useState({
    kind: claim?.kind ?? kind ?? 'expense',
    employeeName: claim?.employeeName ?? '',
    employeeCode: claim?.employeeCode ?? '',
    department: claim?.department ?? '',
    category: claim?.category ?? (kind === 'travel' ? 'Travel' : 'Meals'),
    description: claim?.description ?? '',
    amount: claim ? String(claim.amount ?? '') : '',
    billDate: claim?.billDate?.slice(0, 10) ?? '',
    receiptAttached: claim?.receiptAttached ?? false,
    destination: claim?.destination ?? '',
    travelRequestId: claim?.travelRequestId ?? '',
  });
  const [submit, setSubmit] = useState(true);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((p) => ({ ...p, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));

  useEffect(() => {
    if (f.kind === 'travel') {
      api
        .trips()
        .then((t) => setTrips(t.filter((x) => x.status === 'approved' || x.status === 'completed')))
        .catch(() => setTrips([]));
    }
  }, [f.kind]);

  const pickTrip = (id: string) => {
    const t = trips.find((x) => x.id === id);
    setF((p) => ({
      ...p,
      travelRequestId: id,
      destination: t?.toLocation ?? p.destination,
      employeeName: p.employeeName || t?.employeeName || '',
      employeeCode: p.employeeCode || t?.employeeCode || '',
      department: p.department || t?.department || '',
    }));
  };

  return (
    <Shell
      title={claim ? `Edit ${claim.claimNumber}` : 'New claim'}
      subtitle={claim?.status === 'rejected' ? `Rejected: ${claim.rejectionReason ?? ''}` : undefined}
      onClose={onClose}
      submitLabel={claim ? 'Save' : submit ? 'Submit claim' : 'Save draft'}
      busy={busy}
      error={error}
      wide
      onSubmit={async () => {
        if (!f.employeeName.trim()) return setError('Employee name is required');
        if (!(Number(f.amount) > 0)) return setError('Enter an amount more than zero');
        setBusy(true);
        setError(null);
        try {
          const body = {
            ...f,
            amount: Number(f.amount),
            billDate: f.billDate || undefined,
            travelRequestId: f.travelRequestId || undefined,
            destination: f.destination || undefined,
          };
          if (claim) await api.updateClaim(claim.id, body);
          else await api.createClaim({ ...body, status: submit ? 'pending' : 'draft' });
          await onSaved();
          onClose();
        } catch (e) {
          setError(errText(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {!kind && (
          <Field label="Claim type">
            <select className={input} value={f.kind} onChange={set('kind')}>
              <option value="expense">Expense</option>
              <option value="travel">Travel expense</option>
              <option value="reimbursement">Reimbursement</option>
            </select>
          </Field>
        )}
        {f.kind === 'travel' && (
          <Field label="Trip">
            <select className={input} value={f.travelRequestId} onChange={(e) => pickTrip(e.target.value)}>
              <option value="">Not linked to a trip</option>
              {trips.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.requestNumber} · {t.employeeName} · {t.toLocation}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Employee name">
          <input className={input} value={f.employeeName} onChange={set('employeeName')} />
        </Field>
        <Field label="Employee code">
          <input className={input} value={f.employeeCode} onChange={set('employeeCode')} />
        </Field>
        <Field label="Department">
          <input className={input} value={f.department} onChange={set('department')} />
        </Field>
        <Field label="Category">
          <select className={input} value={f.category} onChange={set('category')}>
            {CLAIM_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Amount (INR)">
          <input className={input} type="number" min="0" step="0.01" value={f.amount} onChange={set('amount')} />
        </Field>
        <Field label="Bill date">
          <input className={input} type="date" value={f.billDate} onChange={set('billDate')} />
        </Field>
        {f.kind === 'travel' && (
          <Field label="Destination">
            <input className={input} value={f.destination} onChange={set('destination')} />
          </Field>
        )}
        <Field label="Description" wide>
          <textarea className={input} rows={2} value={f.description} onChange={set('description')} />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.receiptAttached} onChange={set('receiptAttached')} /> Receipt attached
        </label>
        {!claim && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={submit} onChange={(e) => setSubmit(e.target.checked)} /> Submit for approval now
          </label>
        )}
      </div>
    </Shell>
  );
}

function PayDialog({ claim, onClose, onSaved }: { claim: Claim; onClose: () => void; onSaved: () => Promise<void> | void }) {
  const [method, setMethod] = useState('bank_transfer');
  const [ref, setRef] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Shell
      title={`Pay ${claim.claimNumber}`}
      subtitle={`${claim.employeeName} · ${money(Number(claim.amount) - Number(claim.advanceAmount ?? 0))} payable`}
      onClose={onClose}
      submitLabel="Record payment"
      busy={busy}
      error={error}
      onSubmit={async () => {
        if (!ref.trim()) return setError('Enter the payment reference');
        setBusy(true);
        setError(null);
        try {
          await api.payClaim(claim.id, { paymentMethod: method, paymentReference: ref.trim(), paidDate: date });
          await onSaved();
          onClose();
        } catch (e) {
          setError(errText(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field label="Method">
        <select className={input} value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="bank_transfer">Bank transfer</option>
          <option value="payroll">With payroll</option>
          <option value="cheque">Cheque</option>
          <option value="cash">Cash</option>
        </select>
      </Field>
      <Field label="Reference (UTR, cheque no.)">
        <input className={input} value={ref} onChange={(e) => setRef(e.target.value)} />
      </Field>
      <Field label="Paid on">
        <input className={input} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
    </Shell>
  );
}
