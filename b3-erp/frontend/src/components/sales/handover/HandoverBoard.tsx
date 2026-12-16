'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, Plus, RefreshCw, Search } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import {
  HANDOVER_STATUS_LABEL,
  Handover,
  HandoverStatus,
  salesHandoverService,
} from '@/services/sales-handover.service';
import { AcceptHandoverModal, NewHandoverModal, RejectHandoverModal } from './HandoverModals';

const TONE: Record<HandoverStatus, string> = {
  Pending: 'bg-yellow-100 text-yellow-800',
  Submitted: 'bg-blue-100 text-blue-800',
  Accepted: 'bg-green-100 text-green-800',
  Rejected: 'bg-red-100 text-red-800',
};

const day = (s?: string) => (s ? String(s).slice(0, 10) : '—');
const errText = (e: unknown, f: string) => (e instanceof Error ? e.message : f);
const money = (n?: number | string) =>
  n === undefined || n === null
    ? '—'
    : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(n) || 0);

type Dialog = { kind: 'new' } | { kind: 'accept' | 'reject'; h: Handover };

/**
 * Sales > Handover pages: real handovers of approved orders to the project
 * team, with the step each can take next.
 */
export default function HandoverBoard({
  title,
  subtitle,
  statuses,
  emptyText,
  showFilter,
}: {
  title: string;
  subtitle: string;
  statuses: HandoverStatus[];
  emptyText: string;
  showFilter?: boolean;
}) {
  const [rows, setRows] = useState<Handover[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; href?: string; link?: string } | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<HandoverStatus | 'All'>('All');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await salesHandoverService.list(statuses));
    } catch (e) {
      setError(errText(e, 'Failed to load handovers'));
      setRows([]);
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statuses.join(',')]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (h) =>
        (filter === 'All' || h.status === filter) &&
        (!q ||
          [h.handoverNumber, h.projectName, h.customer, h.orderNumber, h.projectNumber]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))),
    );
  }, [rows, search, filter]);

  const count = (s: HandoverStatus) => rows.filter((h) => h.status === s).length;

  const run = async (h: Handover, fn: () => Promise<Handover | { deleted: boolean }>, done: string) => {
    setBusyId(h.id);
    setError(null);
    try {
      await fn();
      setNotice({ text: done });
      await load();
    } catch (e) {
      setError(errText(e, 'That step failed'));
    } finally {
      setBusyId(null);
    }
  };

  const workOrdersHref = (h: Handover) => `/production/work-orders?search=${encodeURIComponent(h.orderNumber ?? '')}`;

  const showWorkOrders = async (h: Handover) => {
    setBusyId(h.id);
    setError(null);
    try {
      const { created, workOrders } = await salesHandoverService.workOrders(h.id);
      const list = workOrders.map((w) => w.workOrderNumber).join(', ');
      setNotice({
        text: `${created ? 'Created' : 'Production has'} ${workOrders.length} work order${workOrders.length === 1 ? '' : 's'} for ${h.orderNumber}: ${list}.`,
        href: workOrdersHref(h),
        link: 'Open in production',
      });
    } catch (e) {
      setError(errText(e, 'Could not load the work orders'));
    } finally {
      setBusyId(null);
    }
  };

  const exportRows = () =>
    exportToCsv(
      `sales-handovers-${new Date().toISOString().slice(0, 10)}`,
      visible.map((h) => ({
        handover: h.handoverNumber,
        order: h.orderNumber ?? '',
        project: h.projectName,
        projectNumber: h.projectNumber ?? '',
        customer: h.customer ?? '',
        salesPerson: h.salesPerson ?? '',
        projectManager: h.projectManager ?? '',
        status: HANDOVER_STATUS_LABEL[h.status] ?? h.status,
        documents: `${h.documentsAttached}/${h.requiredDocuments}`,
        submitted: day(h.submittedAt),
        accepted: day(h.approvedAt),
        value: Number(h.contractValue) || '',
      })),
    );

  const btn = 'px-2.5 py-1 text-xs rounded-lg disabled:opacity-50 whitespace-nowrap';

  return (
    <div className="w-full min-h-screen bg-gray-50 px-3 py-2 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Link href="/sales" className="p-2 hover:bg-white rounded-lg" aria-label="Back to sales">
            <ArrowLeft className="w-5 h-5 text-gray-700" />
          </Link>
          <div>
            <h1 className="text-xl font-bold text-gray-900">{title}</h1>
            <p className="text-sm text-gray-600">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={load} className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm hover:bg-gray-50 flex items-center gap-1">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
          <button onClick={exportRows} disabled={!visible.length} className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm hover:bg-gray-50 flex items-center gap-1 disabled:opacity-50">
            <Download className="w-4 h-4" /> Export
          </button>
          <button onClick={() => setDialog({ kind: 'new' })} className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 flex items-center gap-1">
            <Plus className="w-4 h-4" /> New handover
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <p className="text-sm text-gray-600">Handovers</p>
          <p className="text-2xl font-bold text-gray-900">{rows.length}</p>
        </div>
        {statuses.map((s) => (
          <div key={s} className="bg-white rounded-lg border border-gray-200 p-3">
            <p className="text-sm text-gray-600">{HANDOVER_STATUS_LABEL[s]}</p>
            <p className="text-2xl font-bold text-gray-900">{count(s)}</p>
          </div>
        ))}
      </div>

      {notice && (
        <div className="flex justify-between items-center rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          <span>
            {notice.text}{' '}
            {notice.href && (
              <Link href={notice.href} className="underline font-medium">
                {notice.link}
              </Link>
            )}
          </span>
          <button onClick={() => setNotice(null)} className="text-green-700 hover:underline">Dismiss</button>
        </div>
      )}
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3 border-b flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search handover, order, project or customer"
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
          {showFilter &&
            (['All', ...statuses] as const).map((s) => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`px-3 py-1.5 text-xs rounded-lg border ${filter === s ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300'}`}
              >
                {s === 'All' ? 'All' : HANDOVER_STATUS_LABEL[s]}
              </button>
            ))}
        </div>
        {loading ? (
          <p className="p-6 text-sm text-gray-600">Loading handovers…</p>
        ) : !visible.length ? (
          <p className="p-6 text-sm text-gray-600 text-center">{emptyText}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600 text-xs uppercase">
                <tr>
                  <th className="text-left px-3 py-2">Handover</th>
                  <th className="text-left px-3 py-2">Project</th>
                  <th className="text-left px-3 py-2">Team</th>
                  <th className="text-left px-3 py-2">Documents</th>
                  <th className="text-left px-3 py-2">Status</th>
                  <th className="text-right px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((h) => {
                  const busy = busyId === h.id;
                  const ready = h.completionPercentage >= 100;
                  return (
                    <tr key={h.id} className="hover:bg-gray-50 align-top">
                      <td className="px-3 py-2">
                        <Link href={`/sales/handover/package?id=${h.id}`} className="font-medium text-blue-700 hover:underline">
                          {h.handoverNumber}
                        </Link>
                        <div className="text-xs text-gray-500">Order {h.orderNumber || '—'}</div>
                        <div className="text-xs text-gray-500">{money(h.contractValue)}</div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium text-gray-900">{h.projectName}</div>
                        <div className="text-xs text-gray-500">{h.customer}</div>
                        {h.projectNumber && <div className="text-xs text-gray-500">Project {h.projectNumber}</div>}
                      </td>
                      <td className="px-3 py-2 text-xs text-gray-700">
                        <div>Sales: {h.salesPerson || '—'}</div>
                        <div>PM: {h.projectManager || '—'}</div>
                        {h.clientRequestDate && <div>Client date: {day(h.clientRequestDate)}</div>}
                      </td>
                      <td className="px-3 py-2 w-40">
                        <div className="text-xs text-gray-700">
                          {h.documentsAttached} attached · {h.completionPercentage}% of required
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-1.5 mt-1">
                          <div className="bg-blue-600 h-1.5 rounded-full" style={{ width: `${Math.min(100, h.completionPercentage)}%` }} />
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <span className={`px-2 py-0.5 rounded text-xs ${TONE[h.status] ?? 'bg-gray-100 text-gray-700'}`}>
                          {HANDOVER_STATUS_LABEL[h.status] ?? h.status}
                        </span>
                        {h.status === 'Rejected' && h.rejectionReason && (
                          <div className="text-xs text-red-700 mt-1 max-w-xs">{h.rejectionReason}</div>
                        )}
                        {h.status === 'Submitted' && <div className="text-xs text-gray-500 mt-1">by {h.submittedBy} on {day(h.submittedAt)}</div>}
                        {h.status === 'Accepted' && <div className="text-xs text-gray-500 mt-1">by {h.approvedBy} on {day(h.approvedAt)}</div>}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex justify-end gap-1 flex-wrap">
                          {(h.status === 'Pending' || h.status === 'Rejected') && (
                            <button
                              disabled={busy || !ready}
                              title={ready ? undefined : 'Attach the required documents first'}
                              onClick={() => run(h, () => salesHandoverService.submit(h.id), `${h.handoverNumber} submitted to the project team.`)}
                              className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}
                            >
                              Submit
                            </button>
                          )}
                          {h.status === 'Submitted' && (
                            <>
                              <button onClick={() => setDialog({ kind: 'accept', h })} className={`${btn} bg-green-600 text-white hover:bg-green-700`}>
                                Accept
                              </button>
                              <button onClick={() => setDialog({ kind: 'reject', h })} className={`${btn} bg-gray-100 text-red-700 hover:bg-red-50`}>
                                Send back
                              </button>
                            </>
                          )}
                          {h.status === 'Accepted' && h.projectId && (
                            <Link href={`/project-management/${h.projectId}/dashboard`} className={`${btn} bg-green-600 text-white hover:bg-green-700`}>
                              Open project
                            </Link>
                          )}
                          {h.status === 'Accepted' && h.orderNumber && (
                            <button disabled={busy} onClick={() => showWorkOrders(h)} className={`${btn} bg-gray-100 text-gray-800 hover:bg-gray-200`}>
                              Work orders
                            </button>
                          )}
                          <Link href={`/sales/handover/package?id=${h.id}`} className={`${btn} bg-gray-100 text-gray-800 hover:bg-gray-200`}>
                            {h.status === 'Pending' || h.status === 'Rejected' ? 'Documents' : 'Package'}
                          </Link>
                          {h.status === 'Pending' && (
                            <button
                              disabled={busy}
                              onClick={() => run(h, () => salesHandoverService.remove(h.id), `${h.handoverNumber} deleted.`)}
                              className={`${btn} bg-gray-100 text-red-700 hover:bg-red-50`}
                            >
                              Delete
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
        )}
      </div>

      {dialog?.kind === 'new' && (
        <NewHandoverModal
          onClose={() => setDialog(null)}
          onCreated={(h) => {
            setDialog(null);
            setNotice({ text: `${h.handoverNumber} created.`, href: `/sales/handover/package?id=${h.id}`, link: 'Attach its documents' });
            load();
          }}
        />
      )}
      {dialog?.kind === 'accept' && (
        <AcceptHandoverModal
          handover={dialog.h}
          onClose={() => setDialog(null)}
          onDone={(h) => {
            setDialog(null);
            setNotice({
              text: `${h.handoverNumber} accepted; project ${h.projectNumber} created and draft work orders raised in production for ${h.orderNumber}.`,
              href: workOrdersHref(h),
              link: 'Open work orders',
            });
            load();
          }}
        />
      )}
      {dialog?.kind === 'reject' && (
        <RejectHandoverModal
          handover={dialog.h}
          onClose={() => setDialog(null)}
          onDone={(h) => {
            setDialog(null);
            setNotice({ text: `${h.handoverNumber} sent back to sales.` });
            load();
          }}
        />
      )}
    </div>
  );
}
