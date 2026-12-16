'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Plus } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { TRIP_STATUS_LABEL, Trip, TripStatus, expenseWorkflow as api } from '@/services/hr-expense-workflow.service';
import { Field, ReasonDialog, Shell, day, errText, input, money, useAction } from '@/components/hr/recruitment/ui';
import { StatusPill, Tiles, Toolbar, btn, matches, sum } from './common';
import { AdvanceDialog } from './AdvancesBoard';

const ALL: TripStatus[] = ['draft', 'pending', 'approved', 'rejected', 'cancelled', 'completed'];

/** Travel requests: raise, approve by someone else, advance, complete or cancel. */
export default function TripsBoard({
  title,
  subtitle,
  statuses = ALL,
  allowNew = true,
}: {
  title: string;
  subtitle?: string;
  statuses?: TripStatus[];
  allowNew?: boolean;
}) {
  const [rows, setRows] = useState<Trip[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [editing, setEditing] = useState<Trip | 'new' | null>(null);
  const [rejecting, setRejecting] = useState<Trip | null>(null);
  const [cancelling, setCancelling] = useState<Trip | null>(null);
  const [advanceFor, setAdvanceFor] = useState<Trip | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      setRows((await api.trips()).filter((t) => statuses.includes(t.status)));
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
    () => rows.filter((t) => (!status || t.status === status) && matches(search, t.requestNumber, t.employeeName, t.toLocation, t.fromLocation, t.purpose)),
    [rows, status, search],
  );

  const exportRows = () =>
    exportToCsv(
      `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`,
      shown.map((t) => ({
        number: t.requestNumber,
        employee: t.employeeName,
        from: t.fromLocation ?? '',
        to: t.toLocation,
        start: day(t.startDate),
        end: day(t.endDate),
        days: t.duration ?? '',
        estimatedCost: Number(t.estimatedCost) || 0,
        purpose: t.purpose ?? '',
        status: TRIP_STATUS_LABEL[t.status] ?? t.status,
        approver: t.approver ?? '',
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
              New travel request
            </button>
          )}
        </div>
      </div>

      <Tiles
        items={[
          { label: 'Requests', value: shown.length },
          { label: 'Awaiting approval', value: shown.filter((t) => t.status === 'pending').length },
          { label: 'Approved trips', value: shown.filter((t) => t.status === 'approved').length },
          { label: 'Estimated cost', value: money(sum(shown, 'estimatedCost')) },
        ]}
      />

      <Toolbar
        search={search}
        onSearch={setSearch}
        status={status}
        onStatus={setStatus}
        statuses={statuses.map((s) => ({ value: s, label: TRIP_STATUS_LABEL[s] }))}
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
              <th className="px-3 py-2">Request</th>
              <th className="px-3 py-2">Employee</th>
              <th className="px-3 py-2">Trip</th>
              <th className="px-3 py-2 text-right">Estimate</th>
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
                  No travel requests here.
                </td>
              </tr>
            )}
            {!loading &&
              shown.map((t) => {
                const k = (a: string) => `${a}:${t.id}`;
                return (
                  <tr key={t.id} className="border-t border-gray-100 align-top">
                    <td className="px-3 py-2">
                      <div className="font-medium text-gray-900">{t.requestNumber}</div>
                      <div className="text-xs text-gray-500">{t.travelType ?? ''}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div>{t.employeeName}</div>
                      <div className="text-xs text-gray-500">{t.department ?? ''}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div>
                        {t.fromLocation ? `${t.fromLocation} → ` : ''}
                        {t.toLocation}
                      </div>
                      <div className="text-xs text-gray-500">
                        {day(t.startDate)} to {day(t.endDate)}
                        {t.duration ? ` · ${t.duration} day${t.duration > 1 ? 's' : ''}` : ''}
                      </div>
                      {t.purpose && <div className="text-xs text-gray-500 max-w-xs truncate">{t.purpose}</div>}
                    </td>
                    <td className="px-3 py-2 text-right">{money(t.estimatedCost)}</td>
                    <td className="px-3 py-2">
                      <StatusPill status={t.status} label={TRIP_STATUS_LABEL[t.status]} />
                      {t.approver && t.status !== 'pending' && <div className="text-xs text-gray-500 mt-1">by {t.approver}</div>}
                      {t.rejectionReason && <div className="text-xs text-red-600 mt-1 max-w-[180px]">{t.rejectionReason}</div>}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap gap-2">
                        {(t.status === 'draft' || t.status === 'rejected') && (
                          <>
                            <button type="button" className={btn.link} onClick={() => setEditing(t)}>
                              Edit
                            </button>
                            <button type="button" className={btn.ok} disabled={busy === k('submit')} onClick={() => run(k('submit'), () => api.submitTrip(t.id))}>
                              {t.status === 'rejected' ? 'Resubmit' : 'Submit'}
                            </button>
                          </>
                        )}
                        {t.status === 'draft' && (
                          <button
                            type="button"
                            className={btn.danger}
                            disabled={busy === k('del')}
                            onClick={() => window.confirm(`Delete draft ${t.requestNumber}?`) && run(k('del'), () => api.deleteTrip(t.id))}
                          >
                            Delete
                          </button>
                        )}
                        {t.status === 'pending' && (
                          <>
                            <button type="button" className={btn.ok} disabled={busy === k('ok')} onClick={() => run(k('ok'), () => api.approveTrip(t.id))}>
                              Approve
                            </button>
                            <button type="button" className={btn.danger} onClick={() => setRejecting(t)}>
                              Reject
                            </button>
                          </>
                        )}
                        {t.status === 'approved' && (
                          <>
                            <button type="button" className={btn.link} onClick={() => setAdvanceFor(t)}>
                              Request advance
                            </button>
                            <button type="button" className={btn.ok} disabled={busy === k('done')} onClick={() => run(k('done'), () => api.completeTrip(t.id))}>
                              Mark completed
                            </button>
                          </>
                        )}
                        {['draft', 'pending', 'approved'].includes(t.status) && (
                          <button type="button" className={btn.danger} onClick={() => setCancelling(t)}>
                            Cancel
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

      {editing && <TripDialog trip={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={load} />}
      {rejecting && (
        <ReasonDialog
          title={`Reject ${rejecting.requestNumber}`}
          submitLabel="Reject request"
          onClose={() => setRejecting(null)}
          onSubmit={async (reason) => {
            await api.rejectTrip(rejecting.id, reason);
            await load();
          }}
        />
      )}
      {cancelling && (
        <ReasonDialog
          title={`Cancel ${cancelling.requestNumber}`}
          submitLabel="Cancel trip"
          optional
          onClose={() => setCancelling(null)}
          onSubmit={async (reason) => {
            await api.cancelTrip(cancelling.id, reason);
            await load();
          }}
        />
      )}
      {advanceFor && <AdvanceDialog trips={[advanceFor]} onClose={() => setAdvanceFor(null)} onSaved={load} />}
    </div>
  );
}

function TripDialog({ trip, onClose, onSaved }: { trip: Trip | null; onClose: () => void; onSaved: () => Promise<void> | void }) {
  const [f, setF] = useState({
    employeeName: trip?.employeeName ?? '',
    employeeCode: trip?.employeeCode ?? '',
    department: trip?.department ?? '',
    travelType: trip?.travelType ?? 'Domestic',
    purpose: trip?.purpose ?? '',
    fromLocation: trip?.fromLocation ?? '',
    toLocation: trip?.toLocation ?? '',
    startDate: trip?.startDate?.slice(0, 10) ?? '',
    endDate: trip?.endDate?.slice(0, 10) ?? '',
    estimatedCost: trip?.estimatedCost != null ? String(trip.estimatedCost) : '',
  });
  const [submit, setSubmit] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((p) => ({ ...p, [k]: e.target.value }));

  return (
    <Shell
      title={trip ? `Edit ${trip.requestNumber}` : 'New travel request'}
      onClose={onClose}
      submitLabel={trip ? 'Save' : submit ? 'Submit request' : 'Save draft'}
      busy={busy}
      error={error}
      wide
      onSubmit={async () => {
        if (!f.employeeName.trim() || !f.toLocation.trim()) return setError('Employee and destination are required');
        if (!f.startDate || !f.endDate) return setError('Travel dates are required');
        if (f.endDate < f.startDate) return setError('The trip cannot end before it starts');
        setBusy(true);
        setError(null);
        try {
          const body = { ...f, estimatedCost: f.estimatedCost ? Number(f.estimatedCost) : undefined };
          if (trip) await api.updateTrip(trip.id, body);
          else await api.createTrip({ ...body, status: submit ? 'pending' : 'draft' });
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
        <Field label="Employee name">
          <input className={input} value={f.employeeName} onChange={set('employeeName')} />
        </Field>
        <Field label="Employee code">
          <input className={input} value={f.employeeCode} onChange={set('employeeCode')} />
        </Field>
        <Field label="Department">
          <input className={input} value={f.department} onChange={set('department')} />
        </Field>
        <Field label="Travel type">
          <select className={input} value={f.travelType} onChange={set('travelType')}>
            <option>Domestic</option>
            <option>International</option>
            <option>Local</option>
          </select>
        </Field>
        <Field label="From">
          <input className={input} value={f.fromLocation} onChange={set('fromLocation')} />
        </Field>
        <Field label="To">
          <input className={input} value={f.toLocation} onChange={set('toLocation')} />
        </Field>
        <Field label="Start date">
          <input className={input} type="date" value={f.startDate} onChange={set('startDate')} />
        </Field>
        <Field label="End date">
          <input className={input} type="date" value={f.endDate} onChange={set('endDate')} />
        </Field>
        <Field label="Estimated cost (INR)">
          <input className={input} type="number" min="0" value={f.estimatedCost} onChange={set('estimatedCost')} />
        </Field>
        <Field label="Purpose" wide>
          <textarea className={input} rows={2} value={f.purpose} onChange={set('purpose')} />
        </Field>
        {!trip && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={submit} onChange={(e) => setSubmit(e.target.checked)} /> Submit for approval now
          </label>
        )}
      </div>
    </Shell>
  );
}
