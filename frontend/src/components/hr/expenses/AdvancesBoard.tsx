'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { ADVANCE_STATUS_LABEL, Advance, AdvanceStatus, Trip, expenseWorkflow as api } from '@/services/hr-expense-workflow.service';
import { Field, ReasonDialog, Shell, day, errText, input, money, useAction } from '@/components/hr/recruitment/ui';
import { StatusPill, Tiles, Toolbar, btn, matches, sum } from './common';

const ALL: AdvanceStatus[] = ['pending', 'approved', 'rejected', 'disbursed', 'settled'];

/** Travel advances against approved trips: approve, disburse, settle. */
export default function AdvancesBoard({
  title,
  subtitle,
  statuses = ALL,
  allowNew = true,
}: {
  title: string;
  subtitle?: string;
  statuses?: AdvanceStatus[];
  allowNew?: boolean;
}) {
  const [rows, setRows] = useState<Advance[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const [rejecting, setRejecting] = useState<Advance | null>(null);
  const [disbursing, setDisbursing] = useState<Advance | null>(null);
  const [settling, setSettling] = useState<Advance | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [a, t] = await Promise.all([api.advances(), api.trips('approved')]);
      setRows(a.filter((x) => statuses.includes(x.status)));
      setTrips(t);
    } catch (e) {
      setLoadError(errText(e));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statuses.join(',')]);

  useEffect(() => {
    load();
  }, [load]);

  const { busy, error, setError, run } = useAction(load);

  const shown = useMemo(
    () => rows.filter((a) => (!status || a.status === status) && matches(search, a.advanceNumber, a.tripNumber, a.employeeName, a.destination, a.purpose)),
    [rows, status, search],
  );

  const exportRows = () =>
    exportToCsv(
      `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`,
      shown.map((a) => ({
        number: a.advanceNumber,
        trip: a.tripNumber ?? '',
        employee: a.employeeName,
        destination: a.destination ?? '',
        amount: Number(a.advanceAmount) || 0,
        status: ADVANCE_STATUS_LABEL[a.status] ?? a.status,
        disbursed: day(a.disbursedDate),
        reference: a.paymentReference ?? '',
        expenses: a.expensesSubmitted ?? '',
        balance: a.balanceAmount ?? '',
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
            <button type="button" className={btn.primary} onClick={() => setCreating(true)} disabled={!trips.length} title={trips.length ? '' : 'No approved trips'}>
              <Plus className="h-4 w-4 inline mr-1" />
              Request advance
            </button>
          )}
        </div>
      </div>

      <Tiles
        items={[
          { label: 'Advances', value: shown.length },
          { label: 'Awaiting approval', value: money(sum(shown.filter((a) => a.status === 'pending'), 'advanceAmount')) },
          { label: 'Outstanding (disbursed)', value: money(sum(shown.filter((a) => a.status === 'disbursed'), 'advanceAmount')) },
          { label: 'Settled', value: shown.filter((a) => a.status === 'settled').length },
        ]}
      />

      <Toolbar
        search={search}
        onSearch={setSearch}
        status={status}
        onStatus={setStatus}
        statuses={statuses.map((s) => ({ value: s, label: ADVANCE_STATUS_LABEL[s] }))}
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
              <th className="px-3 py-2">Advance</th>
              <th className="px-3 py-2">Employee</th>
              <th className="px-3 py-2">Trip</th>
              <th className="px-3 py-2 text-right">Amount</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-gray-500">
                  Loading...
                </td>
              </tr>
            )}
            {!loading && !shown.length && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-gray-500">
                  No advances here.
                </td>
              </tr>
            )}
            {!loading &&
              shown.map((a) => {
                const k = (x: string) => `${x}:${a.id}`;
                const bal = Number(a.balanceAmount);
                return (
                  <tr key={a.id} className="border-t border-gray-100 align-top">
                    <td className="px-3 py-2">
                      <div className="font-medium text-gray-900">{a.advanceNumber}</div>
                      <div className="text-xs text-gray-500">Requested {day(a.requestedDate)}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div>{a.employeeName}</div>
                      <div className="text-xs text-gray-500">{a.department ?? ''}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div>
                        {a.tripNumber} · {a.destination}
                      </div>
                      <div className="text-xs text-gray-500">{a.travelDates}</div>
                    </td>
                    <td className="px-3 py-2 text-right font-medium">{money(a.advanceAmount)}</td>
                    <td className="px-3 py-2">
                      <StatusPill status={a.status} label={ADVANCE_STATUS_LABEL[a.status]} />
                      {a.rejectionReason && <div className="text-xs text-red-600 mt-1">{a.rejectionReason}</div>}
                      {a.paymentReference && <div className="text-xs text-gray-500 mt-1">Ref {a.paymentReference}</div>}
                      {a.status === 'settled' && (
                        <div className="text-xs text-gray-600 mt-1">
                          Spent {money(a.expensesSubmitted)} ·{' '}
                          {bal > 0 ? `employee returns ${money(bal)}` : bal < 0 ? `owed ${money(-bal)}` : 'no balance'}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-2">
                        {a.status === 'pending' && (
                          <>
                            <button type="button" className={btn.ok} disabled={busy === k('ok')} onClick={() => run(k('ok'), () => api.approveAdvance(a.id))}>
                              Approve
                            </button>
                            <button type="button" className={btn.danger} onClick={() => setRejecting(a)}>
                              Reject
                            </button>
                          </>
                        )}
                        {(a.status === 'pending' || a.status === 'rejected') && (
                          <button
                            type="button"
                            className={btn.danger}
                            disabled={busy === k('del')}
                            onClick={() => window.confirm(`Delete ${a.advanceNumber}?`) && run(k('del'), () => api.deleteAdvance(a.id))}
                          >
                            Delete
                          </button>
                        )}
                        {a.status === 'approved' && (
                          <button type="button" className={btn.ok} onClick={() => setDisbursing(a)}>
                            Disburse
                          </button>
                        )}
                        {a.status === 'disbursed' && (
                          <button type="button" className={btn.ok} onClick={() => setSettling(a)}>
                            Settle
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

      {creating && <AdvanceDialog trips={trips} onClose={() => setCreating(false)} onSaved={load} />}
      {rejecting && (
        <ReasonDialog
          title={`Reject ${rejecting.advanceNumber}`}
          submitLabel="Reject advance"
          onClose={() => setRejecting(null)}
          onSubmit={async (reason) => {
            await api.rejectAdvance(rejecting.id, reason);
            await load();
          }}
        />
      )}
      {disbursing && (
        <ReasonDialog
          title={`Disburse ${disbursing.advanceNumber}`}
          subtitle={`${disbursing.employeeName} · ${money(disbursing.advanceAmount)}`}
          label="Payment reference (UTR, cheque no.)"
          submitLabel="Record disbursement"
          onClose={() => setDisbursing(null)}
          onSubmit={async (ref) => {
            await api.disburseAdvance(disbursing.id, { paymentReference: ref });
            await load();
          }}
        />
      )}
      {settling && <SettleDialog advance={settling} onClose={() => setSettling(null)} onSaved={load} />}
    </div>
  );
}

export function AdvanceDialog({ trips, onClose, onSaved }: { trips: Trip[]; onClose: () => void; onSaved: () => Promise<void> | void }) {
  const [tripId, setTripId] = useState(trips[0]?.id ?? '');
  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trip = trips.find((t) => t.id === tripId);
  return (
    <Shell
      title="Request travel advance"
      subtitle={trip ? `${trip.requestNumber} · ${trip.employeeName} · ${trip.toLocation}` : undefined}
      onClose={onClose}
      submitLabel="Request advance"
      busy={busy}
      error={error}
      onSubmit={async () => {
        if (!tripId) return setError('Choose the trip');
        if (!(Number(amount) > 0)) return setError('Enter an amount more than zero');
        setBusy(true);
        setError(null);
        try {
          await api.createAdvance({ travelRequestId: tripId, advanceAmount: Number(amount), purpose: purpose || undefined });
          await onSaved();
          onClose();
        } catch (e) {
          setError(errText(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      {trips.length > 1 && (
        <Field label="Approved trip">
          <select className={input} value={tripId} onChange={(e) => setTripId(e.target.value)}>
            {trips.map((t) => (
              <option key={t.id} value={t.id}>
                {t.requestNumber} · {t.employeeName} · {t.toLocation}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field label={`Amount (INR)${trip?.estimatedCost ? `, up to ${money(trip.estimatedCost)}` : ''}`}>
        <input className={input} type="number" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
      </Field>
      <Field label="Purpose">
        <input className={input} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
      </Field>
    </Shell>
  );
}

function SettleDialog({ advance, onClose, onSaved }: { advance: Advance; onClose: () => void; onSaved: () => Promise<void> | void }) {
  const [spent, setSpent] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Pre-fill with the approved or paid travel claims against this trip.
    api
      .claims({ kind: 'travel' })
      .then((cs) => {
        const total = cs
          .filter((c) => c.travelRequestId === advance.travelRequestId && (c.status === 'approved' || c.status === 'paid'))
          .reduce((s, c) => s + (Number(c.amount) || 0), 0);
        if (total) setSpent(String(total));
      })
      .catch(() => undefined);
  }, [advance.travelRequestId]);

  const bal = Number(advance.advanceAmount) - (Number(spent) || 0);
  return (
    <Shell
      title={`Settle ${advance.advanceNumber}`}
      subtitle={`Advance ${money(advance.advanceAmount)}`}
      onClose={onClose}
      submitLabel="Settle advance"
      busy={busy}
      error={error}
      onSubmit={async () => {
        if (spent.trim() === '' || Number(spent) < 0) return setError('Enter the expenses claimed against the advance');
        setBusy(true);
        setError(null);
        try {
          await api.settleAdvance(advance.id, Number(spent));
          await onSaved();
          onClose();
        } catch (e) {
          setError(errText(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      <Field label="Expenses claimed against the trip (INR)">
        <input className={input} type="number" min="0" value={spent} onChange={(e) => setSpent(e.target.value)} />
      </Field>
      {spent !== '' && (
        <p className="text-sm text-gray-700">
          {bal > 0 ? `The employee returns ${money(bal)}.` : bal < 0 ? `The company owes the employee ${money(-bal)}.` : 'Nothing to return or pay.'}
        </p>
      )}
    </Shell>
  );
}
