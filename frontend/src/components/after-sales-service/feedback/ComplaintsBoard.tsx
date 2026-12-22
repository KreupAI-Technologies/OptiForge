'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Download, Plus, RefreshCw, Search } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import {
  Complaint,
  COMPLAINT_CATEGORIES,
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUS_LABEL,
  COMPLAINT_STATUS_TONE,
  ComplaintStatus,
  csvDownload,
  feedbackApi,
} from '@/services/after-sales-feedback.service';
import { afterSalesRequests, ServiceRequest } from '@/services/after-sales-requests.service';
import { customerBody, CustomerPicker, PickedCustomer } from './CustomerPicker';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';
const PRIORITY_TONE: Record<string, string> = {
  critical: 'bg-red-100 text-red-700',
  high: 'bg-orange-100 text-orange-700',
  medium: 'bg-yellow-100 text-yellow-800',
  low: 'bg-gray-100 text-gray-700',
};
type Action = 'acknowledge' | 'start' | 'assign' | 'resolve' | 'close' | 'reopen';
const LABEL: Record<Action, string> = {
  acknowledge: 'Acknowledge',
  start: 'Investigate',
  assign: 'Assign',
  resolve: 'Resolve',
  close: 'Close',
  reopen: 'Reopen',
};
const ACTIONS: Record<ComplaintStatus, Action[]> = {
  open: ['acknowledge', 'start', 'assign'],
  acknowledged: ['start', 'resolve', 'assign'],
  in_progress: ['resolve', 'assign'],
  resolved: ['close', 'reopen'],
  closed: ['reopen'],
};

function NewComplaint({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [who, setWho] = useState<PickedCustomer>({ customerId: '', customerName: '' });
  const [f, setF] = useState({ subject: '', description: '', category: 'General', priority: 'medium', email: '', phone: '', serviceRequestId: '', assignedTo: '' });
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    // A request picked for the previous customer must not stay linked to the new one.
    setF((x) => (x.serviceRequestId ? { ...x, serviceRequestId: '' } : x));
    if (!who.customerId) return setRequests([]);
    afterSalesRequests.list({ customerId: who.customerId }).then(setRequests).catch(() => setRequests([]));
  }, [who.customerId]);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await feedbackApi.createComplaint({
        ...customerBody(who),
        subject: (f.subject ?? '').trim(),
        description: (f.description ?? '').trim() || undefined,
        category: f.category,
        priority: f.priority,
        email: (f.email ?? '').trim() || undefined,
        phone: (f.phone ?? '').trim() || undefined,
        serviceRequestId: f.serviceRequestId || undefined,
        assignedTo: (f.assignedTo ?? '').trim() || undefined,
      });
      onSaved();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title="Log a complaint" onClose={onClose} onSubmit={submit} submitLabel="Log complaint" busy={busy} error={error} wide>
      <CustomerPicker value={who} onChange={setWho} />
      <div className="grid grid-cols-3 gap-3">
        <label className="text-sm">
          Email
          <input type="email" className={input} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </label>
        <label className="text-sm">
          Phone
          <input className={input} value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
        </label>
        <label className="text-sm">
          Related service request
          <select className={input} value={f.serviceRequestId} onChange={(e) => setF({ ...f, serviceRequestId: e.target.value })} disabled={!requests.length}>
            <option value="">{requests.length ? 'None' : 'None on file'}</option>
            {requests.map((r) => (
              <option key={r.id} value={r.id}>
                {r.requestNumber}: {r.subject}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="text-sm block">
        Subject
        <input className={input} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} />
      </label>
      <label className="text-sm block">
        Details
        <textarea className={input} rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
      </label>
      <div className="grid grid-cols-3 gap-3">
        <label className="text-sm">
          Category
          <select className={input} value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>
            {COMPLAINT_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Priority
          <select className={input} value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value })}>
            {COMPLAINT_PRIORITIES.map((c) => (
              <option key={c} value={c}>
                {c[0].toUpperCase() + c.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Owner (optional)
          <input className={input} value={f.assignedTo} onChange={(e) => setF({ ...f, assignedTo: e.target.value })} />
        </label>
      </div>
    </Shell>
  );
}

function ActionDialog({ c, action, onClose, onDone }: { c: Complaint; action: Action; onClose: () => void; onDone: () => void }) {
  const [text, setText] = useState(action === 'assign' ? c.assignedTo ?? '' : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await feedbackApi.complaintAction(c.id, action, action === 'assign' ? { assignedTo: text.trim() } : { text: text.trim() || undefined });
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const label = { assign: 'Owner', resolve: 'What was done for the customer', close: 'Closing note (optional)', reopen: 'Why is it reopened?' }[action as 'assign'];
  return (
    <Shell title={LABEL[action]} subtitle={`${c.reference}: ${c.subject}`} onClose={onClose} onSubmit={submit} submitLabel={LABEL[action]} busy={busy} error={error}>
      <label className="text-sm block">
        {label}
        {action === 'assign' ? (
          <input className={input} value={text} onChange={(e) => setText(e.target.value)} />
        ) : (
          <textarea className={input} rows={3} value={text} onChange={(e) => setText(e.target.value)} />
        )}
      </label>
    </Shell>
  );
}

/** Customer complaints and their handling. */
export function ComplaintsBoard() {
  const [rows, setRows] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [creating, setCreating] = useState(false);
  const [dialog, setDialog] = useState<{ c: Complaint; action: Action } | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await feedbackApi.complaints());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  const shown = rows.filter(
    (r) =>
      (!status || (status === 'active' ? !['resolved', 'closed'].includes(r.status) : r.status === status)) &&
      (!search || [r.reference, r.subject, r.customerName, r.category].some((v) => v?.toLowerCase().includes(search.toLowerCase()))),
  );
  const stats = useMemo(() => {
    const active = rows.filter((r) => !['resolved', 'closed'].includes(r.status));
    const resp = rows.map((r) => r.responseHours).filter((x): x is number => x != null);
    const res = rows.map((r) => r.resolutionHours).filter((x): x is number => x != null);
    const avg = (xs: number[]) => (xs.length ? `${Math.round((xs.reduce((a, b) => a + b, 0) / (xs.length || 1)) * 10) / 10} h` : '—');
    return [
      ['Open', active.length],
      ['Critical open', active.filter((r) => r.priority === 'critical').length],
      ['Avg response', avg(resp)],
      ['Avg resolution', avg(res)],
      ['Resolved / closed', rows.length - active.length],
    ];
  }, [rows]);

  const act = async (c: Complaint, a: Action) => {
    if (a === 'acknowledge' || a === 'start') {
      setError(null);
      try {
        await feedbackApi.complaintAction(c.id, a);
        load();
      } catch (e: any) {
        setError(e.message);
      }
    } else setDialog({ c, action: a });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Customer Complaints</h1>
          <p className="text-sm text-gray-600">Log, investigate and resolve complaints</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            onClick={() =>
              csvDownload(
                'complaints',
                ['Reference', 'Customer', 'Subject', 'Category', 'Priority', 'Status', 'Owner', 'Raised', 'Response h', 'Resolution h'],
                shown.map((r) => [r.reference, r.customerName, r.subject, r.category, r.priority, r.status, r.assignedTo, r.createdAt, r.responseHours, r.resolutionHours]),
              )
            }
            disabled={!shown.length}
            className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Export
          </button>
          <button onClick={() => setCreating(true)} className="px-3 py-2 text-sm rounded-lg bg-emerald-600 text-white flex items-center gap-1">
            <Plus className="h-4 w-4" /> Log complaint
          </button>
        </div>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        {stats.map(([k, v]) => (
          <div key={String(k)} className="bg-white border rounded-lg p-3">
            <p className="text-xs text-gray-500">{k}</p>
            <p className="text-xl font-semibold">{v}</p>
          </div>
        ))}
      </div>
      <div className="bg-white border rounded-lg">
        <div className="flex flex-wrap gap-2 p-3 border-b">
          <div className="relative">
            <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Reference, customer, subject…" className="pl-8 pr-3 py-2 text-sm border rounded-lg w-64" />
          </div>
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="border rounded-lg px-2 py-2 text-sm">
            <option value="">All</option>
            <option value="active">Not yet resolved</option>
            {Object.entries(COMPLAINT_STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        {error && <p className="px-3 pt-2 text-sm text-red-600">{error}</p>}
        {!loading && !shown.length && <p className="p-6 text-center text-sm text-gray-500">No complaints here.</p>}
        <ul className="divide-y">
          {shown.map((c) => (
            <li key={c.id} className="p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <button className="text-left" onClick={() => setOpen(open === c.id ? null : c.id)}>
                  <p className="font-medium text-gray-900">
                    <span className="text-xs text-gray-500 mr-2">{c.reference}</span>
                    {c.subject}
                  </p>
                  <p className="text-xs text-gray-600">
                    {c.customerId ? (
                      <Link href={`/crm/customers/360?id=${c.customerId}`} className="hover:text-blue-600" onClick={(e) => e.stopPropagation()}>
                        {c.customerName}
                      </Link>
                    ) : (
                      c.customerName
                    )}{' '}
                    · {c.category} · {dateTimeText(c.createdAt)} {c.assignedTo ? `· ${c.assignedTo}` : ''}
                    {c.serviceRequestNumber ? ` · ${c.serviceRequestNumber}` : ''}
                  </p>
                </button>
                <div className="flex flex-wrap items-center gap-1">
                  <span className={`text-xs px-2 py-0.5 rounded-full capitalize ${PRIORITY_TONE[c.priority] ?? ''}`}>{c.priority}</span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${COMPLAINT_STATUS_TONE[c.status]}`}>{COMPLAINT_STATUS_LABEL[c.status]}</span>
                  {ACTIONS[c.status].map((a) => (
                    <button key={a} onClick={() => act(c, a)} className="px-2 py-1 text-xs rounded border hover:bg-gray-100">
                      {LABEL[a]}
                    </button>
                  ))}
                </div>
              </div>
              {open === c.id && (
                <div className="mt-2 text-sm space-y-2 bg-gray-50 rounded p-3">
                  {c.description && <p className="whitespace-pre-wrap">{c.description}</p>}
                  {c.resolution && (
                    <p>
                      <span className="font-medium">Resolution:</span> {c.resolution}
                    </p>
                  )}
                  <ol className="text-xs text-gray-600 space-y-0.5">
                    {(c.history ?? []).map((h, i) => (
                      <li key={i}>
                        {dateTimeText(h.at)} · {h.action} by {h.by}
                        {h.notes ? `: ${h.notes}` : ''}
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
      {creating && (
        <NewComplaint
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            load();
          }}
        />
      )}
      {dialog && (
        <ActionDialog
          c={dialog.c}
          action={dialog.action}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            load();
          }}
        />
      )}
    </div>
  );
}
