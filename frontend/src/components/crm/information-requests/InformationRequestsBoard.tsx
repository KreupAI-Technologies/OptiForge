'use client';

import { dateText, dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, RefreshCw, Search, X } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import {
  InformationRequest,
  InformationRequestStats,
  InformationRequestStatus,
  informationRequestService,
  IR_STATUS_LABEL,
  IR_TYPES,
} from '@/services/information-request.service';
import { InformationRequestDialog } from './InformationRequestDialog';

const STATUS_TONE: Record<InformationRequestStatus, string> = {
  new: 'bg-blue-100 text-blue-700',
  in_progress: 'bg-amber-100 text-amber-700',
  awaiting_customer: 'bg-purple-100 text-purple-700',
  responded: 'bg-green-100 text-green-700',
  closed: 'bg-gray-100 text-gray-700',
  cancelled: 'bg-red-100 text-red-700',
};
const FILTERS: Array<{ id: string; label: string; status?: string }> = [
  { id: 'open', label: 'Open', status: 'new,in_progress,awaiting_customer' },
  { id: 'responded', label: 'Responded', status: 'responded' },
  { id: 'closed', label: 'Closed', status: 'closed,cancelled' },
  { id: 'all', label: 'All' },
];
const typeLabel = (t: string) => IR_TYPES.find((x) => x.value === t)?.label ?? t;
const day = (v: string | null) => (v ? dateText(v, 'en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '-');
const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

type Action = 'assign' | 'await' | 'respond' | 'close' | 'reopen' | 'cancel';
const ACTION_META: Record<Action, { title: string; field: string; required: boolean; submit: string; multiline: boolean }> = {
  assign: { title: 'Assign request', field: 'Assign to (user name)', required: true, submit: 'Assign', multiline: false },
  await: { title: 'Waiting on the customer', field: 'What must the customer clarify?', required: true, submit: 'Save', multiline: true },
  respond: { title: 'Record the response', field: 'Response sent to the customer', required: true, submit: 'Record response', multiline: true },
  close: { title: 'Close request', field: 'Closing note (optional)', required: false, submit: 'Close', multiline: true },
  reopen: { title: 'Reopen request', field: 'Why is it reopened?', required: true, submit: 'Reopen', multiline: true },
  cancel: { title: 'Cancel request', field: 'Reason', required: true, submit: 'Cancel request', multiline: true },
};

function ActionDialog({ action, request, onClose, onDone }: { action: Action; request: InformationRequest; onClose: () => void; onDone: (r: InformationRequest) => void }) {
  const meta = ACTION_META[action];
  const [text, setText] = useState(action === 'assign' ? request.assignedTo ?? '' : '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (meta.required && text.trim().length < (action === 'assign' ? 1 : 3)) return setError('Please fill this in');
    setBusy(true);
    setError(null);
    try {
      const s = informationRequestService;
      const t = text.trim();
      const r =
        action === 'assign'
          ? await s.assign(request.id, t)
          : action === 'await'
          ? await s.awaitCustomer(request.id, t)
          : action === 'respond'
          ? await s.respond(request.id, t)
          : action === 'close'
          ? await s.close(request.id, t || undefined)
          : action === 'reopen'
          ? await s.reopen(request.id, t)
          : await s.cancel(request.id, t);
      onDone(r);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={meta.title} subtitle={`${request.requestNumber}: ${request.subject}`} onClose={onClose} onSubmit={submit} submitLabel={meta.submit} busy={busy} error={error}>
      <label className="text-sm block">
        {meta.field}
        {meta.multiline ? (
          <textarea className={input} rows={action === 'respond' ? 6 : 3} value={text} onChange={(e) => setText(e.target.value)} />
        ) : (
          <input className={input} value={text} onChange={(e) => setText(e.target.value)} />
        )}
      </label>
      {action === 'respond' && <p className="text-xs text-gray-500">The response is also logged on the customer&apos;s interaction timeline.</p>}
    </Shell>
  );
}

function Detail({ request, onClose, onChanged }: { request: InformationRequest; onClose: () => void; onChanged: (r: InformationRequest | null) => void }) {
  const [action, setAction] = useState<Action | null>(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const s = request.status;
  const open = ['new', 'in_progress', 'awaiting_customer'].includes(s);
  const btn = 'px-3 py-1.5 text-sm rounded-lg border';

  const run = async (fn: () => Promise<InformationRequest>) => {
    setError(null);
    try {
      onChanged(await fn());
    } catch (e: any) {
      setError(e.message);
    }
  };
  const remove = async () => {
    if (!window.confirm(`Delete ${request.requestNumber}?`)) return;
    setError(null);
    try {
      await informationRequestService.remove(request.id);
      onChanged(null);
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={onClose}>
      <aside className="w-full max-w-xl h-full bg-white shadow-xl overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between border-b px-4 py-3">
          <div>
            <p className="text-xs text-gray-500">{request.requestNumber}</p>
            <h2 className="font-semibold text-gray-900">{request.subject}</h2>
            <span className={`inline-block mt-1 text-xs px-2 py-0.5 rounded-full ${STATUS_TONE[s]}`}>{IR_STATUS_LABEL[s]}</span>
            {request.isOverdue && <span className="ml-2 text-xs text-red-600 font-medium">Overdue</span>}
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1 rounded hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="p-4 space-y-4 text-sm">
          <div className="flex flex-wrap gap-2">
            {s === 'new' && <button className={btn} onClick={() => run(() => informationRequestService.start(request.id))}>Start work</button>}
            {s === 'awaiting_customer' && <button className={btn} onClick={() => run(() => informationRequestService.start(request.id))}>Customer replied, resume</button>}
            {open && <button className={btn} onClick={() => setAction('assign')}>Assign</button>}
            {s === 'in_progress' && <button className={btn} onClick={() => setAction('await')}>Waiting on customer</button>}
            {open && <button className={`${btn} bg-blue-600 text-white border-blue-600`} onClick={() => setAction('respond')}>Respond</button>}
            {s === 'responded' && <button className={`${btn} bg-blue-600 text-white border-blue-600`} onClick={() => setAction('close')}>Close</button>}
            {(s === 'responded' || s === 'closed') && <button className={btn} onClick={() => setAction('reopen')}>Reopen</button>}
            {(open || s === 'responded') && <button className={btn} onClick={() => setEditing(true)}>Edit</button>}
            {open && <button className={`${btn} text-red-600`} onClick={() => setAction('cancel')}>Cancel</button>}
            {s === 'new' && <button className={`${btn} text-red-600`} onClick={remove}>Delete</button>}
          </div>
          {error && <p className="text-red-600">{error}</p>}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
            <dt className="text-gray-500">From</dt>
            <dd>
              {request.customerId ? (
                <Link className="text-blue-600 hover:underline" href={`/crm/customers/360?id=${request.customerId}`}>
                  {request.customerName}
                </Link>
              ) : (
                <>Lead: {request.leadName ?? '-'}</>
              )}
            </dd>
            <dt className="text-gray-500">Contact</dt>
            <dd>{[request.contactName, request.contactEmail, request.contactPhone].filter(Boolean).join(' · ') || '-'}</dd>
            <dt className="text-gray-500">Type / channel</dt>
            <dd>{typeLabel(request.requestType)} · {request.channel}</dd>
            <dt className="text-gray-500">Priority</dt>
            <dd className="capitalize">{request.priority}</dd>
            <dt className="text-gray-500">Assigned to</dt>
            <dd>{request.assignedTo ?? 'Unassigned'}</dd>
            <dt className="text-gray-500">Due</dt>
            <dd className={request.isOverdue ? 'text-red-600' : ''}>{day(request.dueDate)}</dd>
          </dl>
          {request.description && (
            <div>
              <h3 className="font-medium mb-1">Details</h3>
              <p className="whitespace-pre-wrap text-gray-700">{request.description}</p>
            </div>
          )}
          {request.response && (
            <div className="rounded-lg bg-green-50 p-3">
              <h3 className="font-medium mb-1">Response ({request.respondedBy}, {day(request.respondedAt)})</h3>
              <p className="whitespace-pre-wrap text-gray-700">{request.response}</p>
            </div>
          )}
          {request.cancelReason && <p className="text-red-700">Cancelled: {request.cancelReason}</p>}
          <div>
            <h3 className="font-medium mb-1">History</h3>
            <ul className="space-y-1">
              {[...request.history].reverse().map((h, i) => (
                <li key={i} className="text-xs text-gray-600">
                  <span className="text-gray-400">{dateTimeText(h.at, 'en-IN')}</span> · {h.by} · {(h.action ?? '').replace(/_/g, ' ')}
                  {h.note ? `: ${h.note}` : ''}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </aside>
      {action && (
        <ActionDialog
          action={action}
          request={request}
          onClose={() => setAction(null)}
          onDone={(r) => {
            setAction(null);
            onChanged(r);
          }}
        />
      )}
      {editing && (
        <InformationRequestDialog
          existing={request}
          onClose={() => setEditing(false)}
          onSaved={(r) => {
            setEditing(false);
            onChanged(r);
          }}
        />
      )}
    </div>
  );
}

/** Information requests from customers and leads: list, stats and workflow. */
export function InformationRequestsBoard({ initialId }: { initialId?: string | null }) {
  const [filter, setFilter] = useState('open');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<InformationRequest[]>([]);
  const [stats, setStats] = useState<InformationRequestStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<InformationRequest | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const status = FILTERS.find((f) => f.id === filter)?.status;
      const [list, st] = await Promise.all([
        informationRequestService.list({ status, search: search.trim() || undefined }),
        informationRequestService.stats(),
      ]);
      setRows(list);
      setStats(st);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [filter, search]);

  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  useEffect(() => {
    if (initialId) informationRequestService.get(initialId).then(setSelected).catch(() => undefined);
  }, [initialId]);

  const changed = (r: InformationRequest | null) => {
    setSelected(r);
    load();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Information Requests</h1>
          <p className="text-sm text-gray-600">Questions from customers and leads, tracked until they are answered</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button onClick={() => setCreating(true)} className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
            <Plus className="h-4 w-4" /> New request
          </button>
        </div>
      </div>

      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            ['Open', String(stats.open)],
            ['Overdue', String(stats.overdue)],
            ['Responded', String(stats.byStatus.responded ?? 0)],
            ['Avg. response', stats.averageResponseHours != null ? `${stats.averageResponseHours} h` : '-'],
            ['Answered on time', stats.onTimeRate != null ? `${stats.onTimeRate}%` : '-'],
          ].map(([k, v]) => (
            <div key={k} className="bg-white rounded-lg border p-3">
              <p className="text-xs text-gray-500">{k}</p>
              <p className={`text-lg font-semibold ${k === 'Overdue' && v !== '0' ? 'text-red-600' : 'text-gray-900'}`}>{v}</p>
            </div>
          ))}
        </div>
      )}

      <div className="bg-white rounded-lg border">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 border-b">
          <div className="flex gap-1">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFilter(f.id)}
                className={`px-3 py-1.5 text-sm rounded-lg ${filter === f.id ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search number, subject, customer…" className="pl-8 pr-3 py-2 text-sm border rounded-lg w-72" />
          </div>
        </div>
        {error && <p className="p-3 text-sm text-red-600">{error}</p>}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b bg-gray-50">
                {['Request', 'Subject', 'From', 'Type', 'Priority', 'Assigned', 'Due', 'Status'].map((h) => (
                  <th key={h} className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!loading && rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-gray-500">
                    No information requests here.
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.id} className="border-b hover:bg-gray-50 cursor-pointer" onClick={() => setSelected(r)}>
                  <td className="px-3 py-2 font-medium text-blue-600">{r.requestNumber}</td>
                  <td className="px-3 py-2">{r.subject}</td>
                  <td className="px-3 py-2">{r.customerName ?? (r.leadName ? `Lead: ${r.leadName}` : '-')}</td>
                  <td className="px-3 py-2">{typeLabel(r.requestType)}</td>
                  <td className="px-3 py-2 capitalize">{r.priority}</td>
                  <td className="px-3 py-2">{r.assignedTo ?? '-'}</td>
                  <td className={`px-3 py-2 ${r.isOverdue ? 'text-red-600 font-medium' : ''}`}>{day(r.dueDate)}</td>
                  <td className="px-3 py-2">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${STATUS_TONE[r.status]}`}>{IR_STATUS_LABEL[r.status]}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {selected && <Detail request={selected} onClose={() => setSelected(null)} onChanged={changed} />}
      {creating && (
        <InformationRequestDialog
          onClose={() => setCreating(false)}
          onSaved={(r) => {
            setCreating(false);
            changed(r);
          }}
        />
      )}
    </div>
  );
}
