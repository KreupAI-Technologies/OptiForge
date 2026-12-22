'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle, Info, Send, X } from 'lucide-react';
import { AttachmentsService } from '@/services/attachments.service';
import {
  LeaveDayPart,
  MY_LEAVE_ATTACHMENT_TYPE,
  MyLeave,
  MyProfile,
  MySelfServiceApi,
} from '@/services/employee-self-service.service';

type Duration = 'full-day' | 'half-day-first' | 'half-day-second';

const PERIOD: Record<Duration, LeaveDayPart> = {
  'full-day': 'Full Day',
  'half-day-first': 'First Half',
  'half-day-second': 'Second Half',
};

const errorText = (e: unknown, fallback: string) => {
  const msg = (e as any)?.response?.data?.message;
  if (Array.isArray(msg)) return msg.join('; ');
  return typeof msg === 'string' ? msg : e instanceof Error ? e.message : fallback;
};

/** Counts calendar days; the server applies holidays, weekends and the leave type's rules. */
function roughDays(from: string, to: string, duration: Duration): number {
  if (!from || !to || to < from) return 0;
  if (duration !== 'full-day') return from === to ? 0.5 : 0;
  return Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000) + 1;
}

/** Leave application for the signed-in employee (hr/me self-service API). */
export default function ApplyLeavePage() {
  const [profile, setProfile] = useState<MyProfile | null>(null);
  const [leave, setLeave] = useState<MyLeave | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [duration, setDuration] = useState<Duration>('full-day');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reason, setReason] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [handoverTo, setHandoverTo] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<string | null>(null);

  const load = async () => {
    try {
      const [p, l] = await Promise.all([MySelfServiceApi.profile(), MySelfServiceApi.leave()]);
      setProfile(p);
      setLeave(l);
      setContactPhone((c) => c || p.mobileNumber || '');
      setLoadError(null);
    } catch (e) {
      setLoadError(errorText(e, 'Could not load your leave details'));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const type = leave?.types.find((t) => t.id === leaveTypeId) ?? null;
  const balance = leave?.balances.find((b) => b.leaveTypeId === leaveTypeId) ?? null;
  const days = useMemo(() => roughDays(fromDate, toDate, duration), [fromDate, toDate, duration]);
  const exceeds = !!balance && type?.isPaid !== false && days > balance.free;
  const needsFile = !!type?.requiresDocument;
  const canSubmit =
    !!leaveTypeId && !!fromDate && !!toDate && reason.trim().length >= 3 && (!needsFile || !!file) && !submitting;

  const reset = () => {
    setLeaveTypeId('');
    setDuration('full-day');
    setFromDate('');
    setToDate('');
    setReason('');
    setHandoverTo('');
    setFile(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !profile) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const attachmentIds: string[] = [];
      if (file) {
        const att = await AttachmentsService.upload(file, MY_LEAVE_ATTACHMENT_TYPE, profile.id);
        attachmentIds.push(att.id);
      }
      const res = await MySelfServiceApi.applyLeave({
        leaveTypeId,
        fromDate,
        toDate,
        fromDatePeriod: PERIOD[duration],
        toDatePeriod: PERIOD[duration],
        reason: reason.trim(),
        ...(contactPhone.trim() ? { contactPhone: contactPhone.trim() } : {}),
        ...(handoverTo.trim() ? { handoverTo: handoverTo.trim() } : {}),
        ...(attachmentIds.length ? { attachmentIds } : {}),
      });
      setSubmitted(res.applicationNumber);
      reset();
      await load();
    } catch (err) {
      setSubmitError(errorText(err, 'Failed to submit the leave application'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 space-y-3">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Send className="w-7 h-7 text-blue-600" />
          Apply for Leave
        </h1>
        <p className="text-gray-600 mt-1">Submit a leave application to your approver</p>
      </div>

      {loadError && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-2 text-sm">{loadError}</div>
      )}
      {submitError && (
        <div className="bg-red-50 border border-red-200 text-red-800 rounded-lg px-4 py-2 text-sm">{submitError}</div>
      )}
      {submitted && (
        <div className="bg-green-50 border border-green-200 rounded-lg p-3 flex items-start gap-3">
          <CheckCircle className="w-5 h-5 text-green-600 mt-0.5" />
          <div className="flex-1 text-sm text-green-800">
            Application {submitted} was submitted for approval.{' '}
            <Link href="/hr/leave/status" className="underline">
              Track its status
            </Link>
          </div>
          <button onClick={() => setSubmitted(null)} className="text-green-600 hover:text-green-800">
            <X className="w-5 h-5" />
          </button>
        </div>
      )}

      {profile && (
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-lg p-4 text-white grid grid-cols-2 md:grid-cols-4 gap-3">
          <div>
            <div className="text-lg font-bold">{profile.fullName}</div>
            <div className="text-sm text-blue-100">{profile.designation || '—'}</div>
          </div>
          <div>
            <div className="text-xs text-blue-100">Employee code</div>
            <div className="font-mono font-semibold">{profile.employeeCode}</div>
          </div>
          <div>
            <div className="text-xs text-blue-100">Department</div>
            <div className="font-semibold">{profile.department || '—'}</div>
          </div>
          <div>
            <div className="text-xs text-blue-100">Reporting manager</div>
            <div className="font-semibold">{profile.reportingManager || '—'}</div>
          </div>
        </div>
      )}

      {leave && (leave.balances ?? []).length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {(leave.balances ?? []).map((b) => (
            <button
              key={b.leaveTypeId}
              type="button"
              onClick={() => setLeaveTypeId(b.leaveTypeId)}
              className={`text-left bg-white rounded-lg border p-3 ${
                leaveTypeId === b.leaveTypeId ? 'border-blue-500 ring-1 ring-blue-500' : 'border-gray-200'
              }`}
            >
              <div className="text-sm font-semibold text-gray-900">{b.leaveType}</div>
              <div className="text-2xl font-bold text-gray-900">{b.free}</div>
              <div className="text-xs text-gray-500">
                free of {b.allocated} · {b.used} used · {b.pending} pending
              </div>
            </button>
          ))}
        </div>
      )}

      <form onSubmit={submit} className="bg-white rounded-lg border border-gray-200 p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-sm font-medium text-gray-700">Leave type *</span>
            <select
              value={leaveTypeId}
              onChange={(e) => setLeaveTypeId(e.target.value)}
              className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
            >
              <option value="">Select a leave type</option>
              {leave?.types.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                  {t.isPaid ? '' : ' (unpaid)'}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium text-gray-700">Duration</span>
            <select
              value={duration}
              onChange={(e) => setDuration(e.target.value as Duration)}
              className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
            >
              <option value="full-day">Full day(s)</option>
              {(!type || type.allowHalfDay) && <option value="half-day-first">First half</option>}
              {(!type || type.allowHalfDay) && <option value="half-day-second">Second half</option>}
            </select>
          </label>
          <label className="block">
            <span className="text-sm font-medium text-gray-700">From *</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                if (duration !== 'full-day' || !toDate) setToDate(e.target.value);
              }}
              className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-gray-700">To *</span>
            <input
              type="date"
              value={toDate}
              min={fromDate || undefined}
              disabled={duration !== 'full-day'}
              onChange={(e) => setToDate(e.target.value)}
              className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg disabled:bg-gray-50"
            />
          </label>
        </div>

        {type && (
          <div className="flex items-start gap-2 text-sm text-blue-800 bg-blue-50 border border-blue-200 rounded-lg p-3">
            <Info className="w-4 h-4 mt-0.5" />
            <div>
              About {days} day{days === 1 ? '' : 's'} (holidays and weekly offs are counted by the server).
              {type.minAdvanceNoticeDays ? ` Apply at least ${type.minAdvanceNoticeDays} days ahead.` : ''}
              {needsFile ? ' A supporting document is required.' : ''}
            </div>
          </div>
        )}
        {exceeds && (
          <div className="flex items-center gap-2 text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
            <AlertCircle className="w-4 h-4" />
            This is more than your free balance ({balance?.free}). The application may be refused.
          </div>
        )}

        <label className="block">
          <span className="text-sm font-medium text-gray-700">Reason *</span>
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={3}
            maxLength={2000}
            className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
          />
        </label>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-sm font-medium text-gray-700">Contact number while away</span>
            <input
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              maxLength={20}
              className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-gray-700">Work handed over to</span>
            <input
              value={handoverTo}
              onChange={(e) => setHandoverTo(e.target.value)}
              maxLength={100}
              className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg"
            />
          </label>
        </div>
        <label className="block">
          <span className="text-sm font-medium text-gray-700">
            Supporting document{needsFile ? ' *' : ' (optional)'}
          </span>
          <input
            type="file"
            accept=".pdf,.jpg,.jpeg,.png"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            className="mt-1 block w-full text-sm"
          />
        </label>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={reset} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">
            Clear
          </button>
          <button
            type="submit"
            disabled={!canSubmit}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm disabled:opacity-50 flex items-center gap-2"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Submitting…' : 'Submit application'}
          </button>
        </div>
      </form>
    </div>
  );
}
