'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, Calendar, CheckCircle, Send } from 'lucide-react';
import apiClient from '@/lib/api-client';
import { LeaveService } from '@/services/leave.service';

interface Emp {
  id: string;
  employeeCode?: string;
  fullName?: string;
  firstName?: string;
  lastName?: string;
}
interface LType {
  id: string;
  code: string;
  name: string;
  allowHalfDay?: boolean;
  includeWeekends?: boolean;
  minAdvanceNoticeDays?: number;
  maxDaysPerApplication?: number | string | null;
  requiresDocument?: boolean;
  status?: string;
}
interface Bal {
  employeeId: string;
  leaveTypeId: string;
  year: number;
  allocated: number | string;
  used: number | string;
  pending: number | string;
  available: number | string;
}

const field = 'w-full px-4 py-2 bg-gray-900/50 border border-gray-600 rounded-lg text-white focus:outline-none focus:border-green-500';
const name = (e: Emp) => e.fullName || [e.firstName, e.lastName].filter(Boolean).join(' ') || e.employeeCode || e.id;
const arr = <T,>(d: any): T[] => (Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : []);

/** Leave application: the server counts the days and checks the type's rules and the balance. */
export default function ApplyLeavePage() {
  const [employees, setEmployees] = useState<Emp[]>([]);
  const [types, setTypes] = useState<LType[]>([]);
  const [balances, setBalances] = useState<Bal[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [employeeId, setEmployeeId] = useState('');
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [fromHalf, setFromHalf] = useState(false);
  const [toHalf, setToHalf] = useState(false);
  const [singleHalf, setSingleHalf] = useState<'' | 'First Half' | 'Second Half'>('');
  const [reason, setReason] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [handoverTo, setHandoverTo] = useState('');
  const [documentUrl, setDocumentUrl] = useState('');
  const [busy, setBusy] = useState<'submit' | 'draft' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const [e, t, b] = await Promise.all([
          apiClient.get('/hr/employees').then((r) => arr<Emp>(r.data)),
          LeaveService.getAllLeaveTypesRaw(),
          LeaveService.getAllLeaveBalances(),
        ]);
        setEmployees(e);
        setTypes((t as LType[]).filter((x) => !x.status || x.status === 'Active'));
        setBalances(b as Bal[]);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Failed to load');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const type = types.find((t) => t.id === leaveTypeId);
  const year = fromDate ? new Date(fromDate).getFullYear() : new Date().getFullYear();
  const myBalances = useMemo(() => balances.filter((b) => b.employeeId === employeeId && b.year === year), [balances, employeeId, year]);
  const balance = myBalances.find((b) => b.leaveTypeId === leaveTypeId);
  const free = balance ? Number(balance.available) - Number(balance.pending) : null;
  const single = fromDate && toDate && fromDate === toDate;

  /** Same counting as the server, for the summary only. */
  const days = useMemo(() => {
    if (!fromDate || !toDate || toDate < fromDate) return 0;
    let n = 0;
    for (let t = Date.parse(fromDate); t <= Date.parse(toDate); t += 86_400_000) {
      const wd = new Date(t).getUTCDay();
      if (type?.includeWeekends !== false || (wd !== 0 && wd !== 6)) n += 1;
    }
    if (single) return singleHalf ? n - 0.5 : n;
    return n - (fromHalf ? 0.5 : 0) - (toHalf ? 0.5 : 0);
  }, [fromDate, toDate, type, single, singleHalf, fromHalf, toHalf]);

  const send = async (submit: boolean) => {
    if (!employeeId || !leaveTypeId) return setError('Choose the employee and the leave type');
    if (!fromDate || !toDate) return setError('Enter the leave dates');
    if (toDate < fromDate) return setError('The leave cannot end before it starts');
    if (!reason.trim()) return setError('Give a reason for the leave');
    setBusy(submit ? 'submit' : 'draft');
    setError(null);
    setDone(null);
    try {
      const body = {
        employeeId,
        leaveTypeId,
        startDate: fromDate,
        endDate: toDate,
        fromDatePeriod: single ? singleHalf || 'Full Day' : fromHalf ? 'Second Half' : 'Full Day',
        toDatePeriod: single ? singleHalf || 'Full Day' : toHalf ? 'First Half' : 'Full Day',
        reason: reason.trim(),
        contactPhone: contactPhone || undefined,
        handoverTo: handoverTo || undefined,
        attachmentUrl: documentUrl || undefined,
      };
      const saved = submit ? await LeaveService.applyLeave(body) : await LeaveService.saveLeaveDraft(body);
      const s = saved as any;
      setDone(
        submit
          ? `Leave ${s.applicationNumber ?? ''} submitted for ${s.totalDays ?? days} day(s). It now waits for approval.`
          : `Draft ${s.applicationNumber ?? ''} saved. Submit it from Leave History when ready.`,
      );
      setBalances((await LeaveService.getAllLeaveBalances()) as Bal[]);
      setFromDate('');
      setToDate('');
      setReason('');
      setFromHalf(false);
      setToHalf(false);
      setSingleHalf('');
      setDocumentUrl('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the application');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 p-3">
      <div className="w-full space-y-3">
        {loading && <div className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-4 py-3 text-sm text-blue-300">Loading…</div>}
        {loadError && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{loadError}</div>}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div>
            <h1 className="text-3xl font-bold text-white flex items-center gap-3">
              <Calendar className="w-8 h-8 text-green-500" />
              Apply Leave
            </h1>
            <p className="text-gray-400 mt-1">Submit a new leave request</p>
          </div>
          <Link href="/hr/leave/application/history" className="px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg text-sm">
            Leave history
          </Link>
        </div>

        {employeeId && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {myBalances.length === 0 && <p className="text-sm text-gray-400">No leave balances for {year}.</p>}
            {myBalances.map((b) => {
              const t = types.find((x) => x.id === b.leaveTypeId);
              return (
                <button
                  type="button"
                  key={b.leaveTypeId}
                  onClick={() => setLeaveTypeId(b.leaveTypeId)}
                  className={`text-left rounded-xl p-4 border ${leaveTypeId === b.leaveTypeId ? 'bg-green-500/20 border-green-500/50' : 'bg-gray-800/50 border-gray-700'}`}
                >
                  <p className="text-gray-400 text-sm">{t?.name ?? 'Leave'}</p>
                  <p className="text-3xl font-bold text-white">{Number(b.available) - Number(b.pending)}</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Used: {Number(b.used)} | Pending: {Number(b.pending)}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <form
            className="lg:col-span-2 bg-gray-800/50 backdrop-blur-sm rounded-xl p-6 border border-gray-700 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              send(true);
            }}
          >
            <h2 className="text-xl font-semibold text-white">Leave Request Form</h2>
            {error && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}
            {done && (
              <div className="rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-300 flex gap-2">
                <CheckCircle className="w-4 h-4 mt-0.5" />
                {done}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-gray-400 mb-2">Employee *</label>
                <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={field}>
                  <option value="">Select employee</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {name(e)} {e.employeeCode ? `(${e.employeeCode})` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-2">Leave Type *</label>
                <select value={leaveTypeId} onChange={(e) => setLeaveTypeId(e.target.value)} className={field}>
                  <option value="">Select leave type</option>
                  {types.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-2">From *</label>
                <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={field} />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-2">To *</label>
                <input type="date" value={toDate} min={fromDate || undefined} onChange={(e) => setToDate(e.target.value)} className={field} />
              </div>
            </div>

            {type?.allowHalfDay && fromDate && toDate && (
              <div className="flex flex-wrap gap-4 text-sm text-gray-300">
                {single ? (
                  <select value={singleHalf} onChange={(e) => setSingleHalf(e.target.value as any)} className={`${field} max-w-xs`}>
                    <option value="">Full day</option>
                    <option value="First Half">First half only</option>
                    <option value="Second Half">Second half only</option>
                  </select>
                ) : (
                  <>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={fromHalf} onChange={(e) => setFromHalf(e.target.checked)} /> Start in the second half
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={toHalf} onChange={(e) => setToHalf(e.target.checked)} /> End after the first half
                    </label>
                  </>
                )}
              </div>
            )}

            <div>
              <label className="block text-sm text-gray-400 mb-2">Reason *</label>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} className={field} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm text-gray-400 mb-2">Contact number during leave</label>
                <input value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} className={field} />
              </div>
              <div>
                <label className="block text-sm text-gray-400 mb-2">Work handed over to</label>
                <input value={handoverTo} onChange={(e) => setHandoverTo(e.target.value)} className={field} />
              </div>
            </div>
            {type?.requiresDocument && (
              <div>
                <label className="block text-sm text-gray-400 mb-2">Supporting document link *</label>
                <input value={documentUrl} onChange={(e) => setDocumentUrl(e.target.value)} className={field} placeholder="Link to the certificate or document" />
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                disabled={!!busy}
                className="flex-1 flex items-center justify-center gap-2 px-6 py-3 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white rounded-lg transition-colors"
              >
                <Send className="w-5 h-5" />
                {busy === 'submit' ? 'Submitting…' : 'Submit Request'}
              </button>
              <button
                type="button"
                disabled={!!busy}
                onClick={() => send(false)}
                className="px-6 py-3 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 text-white rounded-lg transition-colors"
              >
                {busy === 'draft' ? 'Saving…' : 'Save Draft'}
              </button>
            </div>
          </form>

          <div className="space-y-3">
            <div className="bg-gray-800/50 backdrop-blur-sm rounded-xl p-6 border border-gray-700">
              <h3 className="text-lg font-semibold text-white mb-4">Request Summary</h3>
              <div className="space-y-3 text-sm">
                <Row label="Leave Type" value={type?.name ?? '-'} />
                <Row label="Duration" value={`${days} day(s)`} />
                <Row label="Start Date" value={fromDate || '-'} />
                <Row label="End Date" value={toDate || '-'} />
                {free !== null && (
                  <>
                    <hr className="border-gray-700" />
                    <Row label="Available Balance" value={`${free} days`} tone="text-green-400" />
                    <Row label="After Request" value={`${free - days} days`} tone={free - days >= 0 ? 'text-green-400' : 'text-red-400'} />
                  </>
                )}
              </div>
            </div>
            {type && (
              <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-blue-400 mt-0.5" />
                <div className="text-sm text-gray-300 space-y-1">
                  <p className="text-blue-400 font-medium">{type.name} rules</p>
                  <p>{type.includeWeekends === false ? 'Weekends are not counted.' : 'Weekends inside the leave are counted.'}</p>
                  {Number(type.minAdvanceNoticeDays) > 0 && <p>Apply at least {type.minAdvanceNoticeDays} day(s) in advance.</p>}
                  {Number(type.maxDaysPerApplication) > 0 && <p>At most {Number(type.maxDaysPerApplication)} day(s) per application.</p>}
                  {type.requiresDocument && <p>A supporting document is required.</p>}
                  {!type.allowHalfDay && <p>Half days are not allowed.</p>}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, tone = 'text-white' }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-gray-400">{label}</span>
      <span className={`${tone} font-medium`}>{value}</span>
    </div>
  );
}
