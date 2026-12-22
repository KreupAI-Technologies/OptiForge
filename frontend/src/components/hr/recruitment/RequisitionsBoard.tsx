'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Briefcase, Download, Plus, RefreshCw, Search } from 'lucide-react';
import apiClient from '@/lib/api-client';
import { exportToCsv } from '@/lib/export';
import {
  EMPLOYMENT_TYPES,
  RecruitmentSummary,
  Requisition,
  RequisitionInput,
  RequisitionStatus,
  recruitmentService as api,
} from '@/services/hr-recruitment.service';
import { Badge, Field, ReasonDialog, RecruitmentTabs, Shell, day, errText, input, money, num, useAction } from './ui';

type Option = { id: string; name?: string; title?: string };
type Dialog = { kind: 'edit'; r?: Requisition } | { kind: 'reject' | 'cancel'; r: Requisition };

const STATUSES: RequisitionStatus[] = ['Draft', 'Pending Approval', 'Rejected', 'Open', 'On Hold', 'Filled', 'Cancelled'];

function RequisitionDialog({ r, onClose, onSaved }: { r?: Requisition; onClose: () => void; onSaved: () => void }) {
  const [departments, setDepartments] = useState<Option[]>([]);
  const [designations, setDesignations] = useState<Option[]>([]);
  const [f, setF] = useState({
    title: r?.title ?? '',
    departmentId: r?.departmentId ?? '',
    designationId: r?.designationId ?? '',
    employmentType: r?.employmentType ?? 'Full Time',
    location: r?.location ?? '',
    openings: String(r?.openings ?? 1),
    minSalary: r?.minSalary != null ? String(r.minSalary) : '',
    maxSalary: r?.maxSalary != null ? String(r.maxSalary) : '',
    minExperienceYears: r?.minExperienceYears != null ? String(r.minExperienceYears) : '',
    priority: r?.priority ?? 'Medium',
    targetDate: r?.targetDate ? day(r.targetDate) : '',
    hiringManager: r?.hiringManager ?? '',
    description: r?.description ?? '',
    requirements: r?.requirements ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  useEffect(() => {
    apiClient.get('/hr/departments').then((res) => setDepartments(Array.isArray(res.data) ? res.data : [])).catch(() => setDepartments([]));
    apiClient.get('/hr/designations').then((res) => setDesignations(Array.isArray(res.data) ? res.data : [])).catch(() => setDesignations([]));
  }, []);

  const submit = async () => {
    if (!f.title.trim()) return setError('Title is required');
    const body: RequisitionInput = {
      title: (f.title ?? '').trim(),
      departmentId: f.departmentId || undefined,
      designationId: f.designationId || undefined,
      employmentType: f.employmentType,
      location: f.location || undefined,
      openings: Number(f.openings) || 1,
      minSalary: num(f.minSalary),
      maxSalary: num(f.maxSalary),
      minExperienceYears: num(f.minExperienceYears),
      priority: f.priority,
      targetDate: f.targetDate || undefined,
      hiringManager: f.hiringManager || undefined,
      description: f.description || undefined,
      requirements: f.requirements || undefined,
    };
    setBusy(true);
    setError(null);
    try {
      if (r) await api.updateRequisition(r.id, body);
      else await api.createRequisition(body);
      onSaved();
      onClose();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell title={r ? `Edit ${r.requisitionNumber}` : 'New job requisition'} onClose={onClose} onSubmit={submit} submitLabel="Save" busy={busy} error={error} wide>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Job title" wide>
          <input className={input} value={f.title} onChange={set('title')} />
        </Field>
        <Field label="Department">
          <select className={input} value={f.departmentId} onChange={set('departmentId')}>
            <option value="">—</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Designation">
          <select className={input} value={f.designationId} onChange={set('designationId')}>
            <option value="">—</option>
            {designations.map((d) => (
              <option key={d.id} value={d.id}>{d.title ?? d.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Employment type">
          <select className={input} value={f.employmentType} onChange={set('employmentType')}>
            {EMPLOYMENT_TYPES.map((t) => <option key={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Openings">
          <input type="number" min={1} className={input} value={f.openings} onChange={set('openings')} />
        </Field>
        <Field label="Location">
          <input className={input} value={f.location} onChange={set('location')} />
        </Field>
        <Field label="Priority">
          <select className={input} value={f.priority} onChange={set('priority')}>
            {['Low', 'Medium', 'High', 'Urgent'].map((p) => <option key={p}>{p}</option>)}
          </select>
        </Field>
        <Field label="Min annual salary (₹)">
          <input type="number" min={0} className={input} value={f.minSalary} onChange={set('minSalary')} />
        </Field>
        <Field label="Max annual salary (₹)">
          <input type="number" min={0} className={input} value={f.maxSalary} onChange={set('maxSalary')} />
        </Field>
        <Field label="Min experience (years)">
          <input type="number" min={0} className={input} value={f.minExperienceYears} onChange={set('minExperienceYears')} />
        </Field>
        <Field label="Target date">
          <input type="date" className={input} value={f.targetDate} onChange={set('targetDate')} />
        </Field>
        <Field label="Hiring manager" wide>
          <input className={input} value={f.hiringManager} onChange={set('hiringManager')} />
        </Field>
        <Field label="Job description" wide>
          <textarea rows={3} className={input} value={f.description} onChange={set('description')} />
        </Field>
        <Field label="Requirements" wide>
          <textarea rows={3} className={input} value={f.requirements} onChange={set('requirements')} />
        </Field>
      </div>
    </Shell>
  );
}

/** HR > Recruitment: job requisitions with their approval and status actions. */
export default function RequisitionsBoard() {
  const [rows, setRows] = useState<Requisition[]>([]);
  const [summary, setSummary] = useState<RecruitmentSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<string>('');
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [r, s] = await Promise.all([api.requisitions(), api.summary()]);
      setRows(r);
      setSummary(s);
    } finally {
      setLoading(false);
    }
  }, []);
  const { busy, error, setError, run } = useAction(load);

  useEffect(() => {
    load().catch((e) => setError(errText(e)));
  }, [load, setError]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!status || r.status === status) &&
        (!q || [r.requisitionNumber, r.title, r.departmentName, r.location].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [rows, status, search]);

  const actions = (r: Requisition) => {
    const b = (label: string, fn: () => void, tone = 'text-blue-600') => (
      <button key={label} onClick={fn} disabled={busy === r.id} className={`text-xs font-medium ${tone} hover:underline disabled:opacity-50`}>
        {label}
      </button>
    );
    const act = (a: 'submit' | 'approve' | 'hold' | 'reopen') => () => run(r.id, () => api.requisitionAction(r.id, a));
    const out: React.ReactNode[] = [];
    if (['Draft', 'Rejected'].includes(r.status)) {
      out.push(b('Edit', () => setDialog({ kind: 'edit', r })), b('Submit', act('submit')));
      out.push(b('Delete', () => confirm(`Delete ${r.requisitionNumber}?`) && run(r.id, () => api.deleteRequisition(r.id)), 'text-red-600'));
    }
    if (r.status === 'Pending Approval') out.push(b('Approve', act('approve'), 'text-green-700'), b('Reject', () => setDialog({ kind: 'reject', r }), 'text-red-600'));
    if (r.status === 'Open') {
      out.push(
        <Link key="c" href={`/hr/recruitment/candidates?requisitionId=${r.id}`} className="text-xs font-medium text-blue-600 hover:underline">Candidates</Link>,
        b('Edit', () => setDialog({ kind: 'edit', r })),
        b('Hold', act('hold'), 'text-orange-600'),
      );
    }
    if (r.status === 'On Hold') out.push(b('Reopen', act('reopen'), 'text-green-700'));
    if (['Draft', 'Pending Approval', 'Rejected', 'Open', 'On Hold'].includes(r.status)) {
      out.push(b('Cancel', () => setDialog({ kind: 'cancel', r }), 'text-red-600'));
    }
    return out;
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Briefcase className="h-6 w-6 text-blue-600" /> Recruitment</h1>
          <p className="text-sm text-gray-500">Openings are approved by someone other than the requester before candidates can be added.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => load()} className="px-3 py-2 rounded-lg border text-sm flex items-center gap-1"><RefreshCw className="h-4 w-4" /> Refresh</button>
          <button
            onClick={() =>
              exportToCsv('job-requisitions', shown.map((r) => ({
                Number: r.requisitionNumber, Title: r.title, Department: r.departmentName ?? '', Openings: r.openings, Filled: r.filled,
                Status: r.status, Priority: r.priority, 'Target date': day(r.targetDate), 'Requested by': r.requestedBy ?? '', 'Approved by': r.approvedBy ?? '',
              })))
            }
            className="px-3 py-2 rounded-lg border text-sm flex items-center gap-1"
          >
            <Download className="h-4 w-4" /> Export
          </button>
          <button onClick={() => setDialog({ kind: 'edit' })} className="px-3 py-2 rounded-lg bg-blue-600 text-white text-sm flex items-center gap-1">
            <Plus className="h-4 w-4" /> New requisition
          </button>
        </div>
      </div>
      <RecruitmentTabs />

      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          {[
            ['Open requisitions', summary.openRequisitions],
            ['Open positions', summary.openPositions],
            ['Awaiting approval', summary.pendingApproval],
            ['Active candidates', summary.activeCandidates],
            ['Interviews scheduled', summary.interviewsUpcoming],
            ['Hired this month', summary.hiredThisMonth],
          ].map(([l, v]) => (
            <div key={l as string} className="bg-white border rounded-lg p-3">
              <p className="text-xs text-gray-500">{l}</p>
              <p className="text-2xl font-semibold text-gray-900">{v}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative">
          <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
          <input className={`${input} pl-8 w-64`} placeholder="Search title, number, department" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className={`${input} w-48`} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">Requisition</th>
              <th className="px-3 py-2">Department</th>
              <th className="px-3 py-2">Positions</th>
              <th className="px-3 py-2">Salary band</th>
              <th className="px-3 py-2">Target</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && !rows.length ? (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-500">Loading…</td></tr>
            ) : !shown.length ? (
              <tr><td colSpan={7} className="px-3 py-6 text-center text-gray-500">No requisitions yet. Raise one with “New requisition”.</td></tr>
            ) : (
              shown.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="px-3 py-2">
                    <p className="font-medium text-gray-900">{r.title}</p>
                    <p className="text-xs text-gray-500">{r.requisitionNumber} · {r.employmentType}{r.location ? ` · ${r.location}` : ''}</p>
                    {r.rejectionReason && r.status === 'Rejected' && <p className="text-xs text-red-600">Rejected: {r.rejectionReason}</p>}
                    {r.closeReason && <p className="text-xs text-gray-500">Closed: {r.closeReason}</p>}
                  </td>
                  <td className="px-3 py-2">{r.departmentName ?? '—'}<p className="text-xs text-gray-500">{r.designationName ?? ''}</p></td>
                  <td className="px-3 py-2">{r.filled} / {r.openings} filled</td>
                  <td className="px-3 py-2">{r.minSalary || r.maxSalary ? `${money(r.minSalary)} – ${money(r.maxSalary)}` : '—'}</td>
                  <td className="px-3 py-2">{day(r.targetDate)}<p className="text-xs text-gray-500">{r.priority}</p></td>
                  <td className="px-3 py-2"><Badge value={r.status} />{r.approvedBy && <p className="text-xs text-gray-500 mt-1">by {r.approvedBy}</p>}</td>
                  <td className="px-3 py-2"><div className="flex flex-wrap gap-2">{actions(r)}</div></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {dialog?.kind === 'edit' && <RequisitionDialog r={dialog.r} onClose={() => setDialog(null)} onSaved={() => load()} />}
      {dialog?.kind === 'reject' && (
        <ReasonDialog title={`Reject ${dialog.r.requisitionNumber}`} submitLabel="Reject" onClose={() => setDialog(null)}
          onSubmit={(reason) => api.requisitionWithReason(dialog.r.id, 'reject', reason).then(load)} />
      )}
      {dialog?.kind === 'cancel' && (
        <ReasonDialog title={`Cancel ${dialog.r.requisitionNumber}`} subtitle="Candidates still in screening or interviews are rejected." submitLabel="Cancel requisition"
          onClose={() => setDialog(null)} onSubmit={(reason) => api.requisitionWithReason(dialog.r.id, 'cancel', reason).then(load)} />
      )}
    </div>
  );
}
