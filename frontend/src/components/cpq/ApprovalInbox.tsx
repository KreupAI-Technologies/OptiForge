'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle, XCircle, Clock, AlertTriangle, Search, Download, MessageSquare, ExternalLink, ArrowUpCircle,
} from 'lucide-react';
import {
  cpqApprovalService, CPQApprovalItem, ApprovalCategory, ApprovalItemStatus, approvalComments, approvalRecordHref,
} from '@/services/cpq/cpq-approval.service';
import { errorText } from '@/services/cpq/http';
import { exportToCsv } from '@/lib/export';
import { Notice, NoticeState, ReasonDialog, money, day } from './CpqUi';
import { RaiseReviewDialog, RaiseReviewConfig } from './RaiseReviewDialog';

const STATUS_STYLE: Record<ApprovalItemStatus, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  escalated: 'bg-orange-100 text-orange-800',
  approved: 'bg-green-100 text-green-700',
  rejected: 'bg-red-100 text-red-700',
};
const PRIORITY_STYLE: Record<string, string> = {
  low: 'bg-gray-100 text-gray-600',
  medium: 'bg-blue-100 text-blue-700',
  high: 'bg-orange-100 text-orange-700',
  urgent: 'bg-red-100 text-red-700',
};

type Dialog = null | { kind: 'approve' | 'reject' | 'escalate' | 'comment'; item: CPQApprovalItem };

/**
 * The CPQ approval inbox, filtered to some categories. Approving or
 * rejecting an item decides the quote, proposal or contract behind it on
 * the server.
 */
export function ApprovalInbox({
  categories,
  title,
  subtitle,
  include,
  raise,
}: {
  categories?: ApprovalCategory[];
  title: string;
  subtitle: string;
  /** Also show items outside `categories` that match (e.g. escalations). */
  include?: (item: CPQApprovalItem) => boolean;
  /** Lets the page raise a new review request of this kind. */
  raise?: RaiseReviewConfig;
}) {
  const [raising, setRaising] = useState(false);
  const router = useRouter();
  const [items, setItems] = useState<CPQApprovalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<NoticeState>(null);
  const [tab, setTab] = useState<ApprovalItemStatus | 'all' | 'open'>('open');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<ApprovalCategory | ''>('');
  const [selected, setSelected] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await cpqApprovalService.findAll();
      setItems(rows.filter((r) => !categories || categories.includes(r.category) || (include ? include(r) : false)));
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'Could not load approvals') });
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories?.join(',')]);

  useEffect(() => {
    load();
  }, [load]);

  const inTab = (i: CPQApprovalItem, t: typeof tab) =>
    t === 'all' ? true : t === 'open' ? i.status === 'pending' || i.status === 'escalated' : i.status === t;
  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return items.filter(
      (i) =>
        inTab(i, tab) &&
        (!category || i.category === category) &&
        (!term || [i.reference, i.title, i.customerName, i.requestedBy].some((v) => v?.toLowerCase().includes(term))),
    );
  }, [items, tab, search, category]);
  const current = items.find((i) => i.id === selected) ?? null;
  const overdue = items.filter((i) => inTab(i, 'open') && i.dueDate && new Date(i.dueDate) < new Date()).length;

  const decide = async (item: CPQApprovalItem, status: 'approved' | 'rejected' | 'escalated', comment?: string) => {
    await cpqApprovalService.decide(item.id, status, comment);
    setNotice({ kind: 'ok', text: `${item.reference ?? 'Request'} ${status}` });
    await load();
  };

  const tabs: { key: typeof tab; label: string }[] = [
    { key: 'open', label: 'Open' },
    { key: 'pending', label: 'Pending' },
    { key: 'escalated', label: 'Escalated' },
    { key: 'approved', label: 'Approved' },
    { key: 'rejected', label: 'Rejected' },
    { key: 'all', label: 'All' },
  ];

  return (
    <div className="w-full h-full px-3 py-2">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          <p className="text-sm text-gray-600">{subtitle}</p>
        </div>
        <div className="flex gap-2">
        {raise && (
          <Button
            type="button"
            onClick={() => setRaising(true)}
          >
            {raise.buttonLabel}
          </Button>
        )}
        <Button
          variant="outline"
          onClick={() =>
            exportToCsv(
              'cpq-approvals',
              shown.map((i) => ({
                reference: i.reference ?? '',
                category: i.category,
                title: i.title ?? '',
                customer: i.customerName ?? '',
                value: Number(i.value ?? 0),
                requestedBy: i.requestedBy ?? '',
                priority: i.priority,
                status: i.status,
                due: i.dueDate ?? '',
                requested: i.createdAt,
              })),
            )
          }
          disabled={!shown.length}
        >
          <Download /> Export
        </Button>
        </div>
      </div>
      {raising && raise && (
        <RaiseReviewDialog
          config={raise}
          onClose={() => setRaising(false)}
          onRaised={async (ref) => {
            setNotice({ kind: 'ok', text: `Review requested for ${ref}` });
            await load();
          }}
        />
      )}
      <Notice notice={notice} onClose={() => setNotice(null)} />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2">
        <Stat icon={<Clock className="h-4 w-4 text-yellow-600" />} label="Open" value={items.filter((i) => inTab(i, 'open')).length} />
        <Stat icon={<AlertTriangle className="h-4 w-4 text-red-600" />} label="Overdue" value={overdue} />
        <Stat icon={<CheckCircle className="h-4 w-4 text-green-600" />} label="Approved" value={items.filter((i) => i.status === 'approved').length} />
        <Stat icon={<XCircle className="h-4 w-4 text-red-600" />} label="Rejected" value={items.filter((i) => i.status === 'rejected').length} />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`px-3 py-1.5 rounded-lg border text-sm ${tab === t.key ? 'bg-blue-100 border-blue-200 text-blue-700 font-medium' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'}`}>
            {t.label} ({items.filter((i) => inTab(i, t.key)).length})
          </button>
        ))}
        {(!categories || categories.length > 1) && (
          <select value={category} onChange={(e) => setCategory(e.target.value as ApprovalCategory | '')} className="h-8 ml-auto rounded border border-gray-300 px-2 text-sm">
            <option value="">All types</option>
            {(categories ?? ['quote', 'discount', 'proposal', 'contract', 'legal', 'executive']).map((c) => (
              <option key={c} value={c} className="capitalize">{c}</option>
            ))}
          </select>
        )}
        <div className="relative w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search reference, customer, requester…"
            className="h-8 w-full pl-9 rounded border border-gray-300 px-2 text-sm" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
        <div className="lg:col-span-2 bg-white rounded-lg border border-gray-200 overflow-hidden">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Reference</th>
                <th>Customer</th>
                <th className="text-right">Value</th>
                <th>Requested</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading && <tr><td colSpan={5} className="text-center text-gray-500">Loading…</td></tr>}
              {!loading && !shown.length && <tr><td colSpan={5} className="text-center text-gray-500">Nothing here.</td></tr>}
              {shown.map((i) => (
                <tr key={i.id} onClick={() => setSelected(i.id)} className={`cursor-pointer hover:bg-gray-50 ${selected === i.id ? 'bg-blue-50' : ''}`}>
                  <td>
                    <p className="font-medium text-gray-900">{i.reference ?? '—'}</p>
                    <p className="text-xs text-gray-500 capitalize">{i.category}{i.title ? ` · ${i.title}` : ''}</p>
                  </td>
                  <td>{i.customerName ?? '—'}</td>
                  <td className="text-right">{i.value != null ? money(i.value) : '—'}</td>
                  <td className="text-gray-600">{i.requestedBy ?? '—'}<br />{day(i.createdAt)}</td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs ${STATUS_STYLE[i.status]}`}>{i.status}</span>
                    <span className={`ml-1 px-1.5 py-0.5 rounded text-xs ${PRIORITY_STYLE[i.priority] ?? ''}`}>{i.priority}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          {!current ? (
            <p className="text-sm text-gray-500">Select a request to see its details and decide it.</p>
          ) : (
            <div className="space-y-2 text-sm">
              <div>
                <p className="text-base font-semibold text-gray-900">{current.reference}</p>
                <p className="text-gray-600">{current.title}</p>
              </div>
              <dl className="grid grid-cols-2 gap-2">
                <dt className="text-gray-500">Requested by</dt><dd>{current.requestedBy ?? '—'}</dd>
                <dt className="text-gray-500">Due</dt><dd>{day(current.dueDate)}</dd>
                <dt className="text-gray-500">Value</dt><dd>{current.value != null ? money(current.value) : '—'}</dd>
                <dt className="text-gray-500">Reason</dt><dd>{current.reason ?? '—'}</dd>
                {Boolean(current.payload?.decidedBy) && (<><dt className="text-gray-500">Decided by</dt><dd>{String(current.payload!.decidedBy)}</dd></>)}
              </dl>
              <div className="flex flex-wrap gap-2">
                {(current.status === 'pending' || current.status === 'escalated') && (
                  <>
                    <Button size="sm" onClick={() => setDialog({ kind: 'approve', item: current })}>
                      <CheckCircle /> Approve
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'reject', item: current })} className="text-red-700">
                      <XCircle /> Reject
                    </Button>
                    {current.status === 'pending' && (
                      <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'escalate', item: current })}>
                        <ArrowUpCircle /> Escalate
                      </Button>
                    )}
                  </>
                )}
                <Button variant="outline" size="sm" onClick={() => setDialog({ kind: 'comment', item: current })}>
                  <MessageSquare /> Add comment
                </Button>
                {approvalRecordHref(current) && (
                  <Button variant="outline" size="sm" onClick={() => router.push(approvalRecordHref(current)!)}>
                    <ExternalLink /> Open record
                  </Button>
                )}
              </div>
              <div>
                <p className="font-medium text-gray-900 mb-1">Comments</p>
                {approvalComments(current).length === 0 && <p className="text-gray-500">No comments yet.</p>}
                {approvalComments(current).map((c) => (
                  <div key={c.id} className="border-l-2 border-gray-200 pl-2 mb-2">
                    <p className="text-xs text-gray-500">{c.author} · {day(c.createdAt)}</p>
                    <p>{c.text}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {dialog?.kind === 'approve' && (
        <ReasonDialog title={`Approve ${dialog.item.reference ?? ''}`} label="Comment" required={false} submitLabel="Approve"
          onClose={() => setDialog(null)} onSubmit={(t) => decide(dialog.item, 'approved', t || undefined)} />
      )}
      {dialog?.kind === 'reject' && (
        <ReasonDialog title={`Reject ${dialog.item.reference ?? ''}`} submitLabel="Reject"
          onClose={() => setDialog(null)} onSubmit={(t) => decide(dialog.item, 'rejected', t)} />
      )}
      {dialog?.kind === 'escalate' && (
        <ReasonDialog title={`Escalate ${dialog.item.reference ?? ''}`} label="Why it needs a higher approver" submitLabel="Escalate"
          onClose={() => setDialog(null)} onSubmit={(t) => decide(dialog.item, 'escalated', t)} />
      )}
      {dialog?.kind === 'comment' && (
        <ReasonDialog title="Add comment" label="Comment" submitLabel="Add comment"
          onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqApprovalService.addComment(dialog.item.id, t); await load(); }} />
      )}
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-3 flex items-center justify-between">
      <div>
        <p className="text-xs text-gray-500">{label}</p>
        <p className="text-xl font-semibold text-gray-900">{value}</p>
      </div>
      {icon}
    </div>
  );
}
