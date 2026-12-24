'use client';

import { Button } from '@/components/ui/button';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, Plus, RefreshCw, Search } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import {
  RETURN_STATUS_LABEL,
  ReturnResolution,
  ReturnStatus,
  SalesReturn,
  SalesReturnsService,
} from '@/services/sales-returns.service';
import { CompleteModal, InspectModal, NewReturnModal, ReceiveModal, RejectModal } from './ReturnModals';
import { companyCurrency } from '@/lib/currency';

const money = (n: number, currency = companyCurrency()) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n || 0);
const day = (s?: string | null) => (s ? String(s).slice(0, 10) : '—');

const TONE: Record<ReturnStatus, string> = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-blue-100 text-blue-800',
  rejected: 'bg-red-100 text-red-800',
  received: 'bg-indigo-100 text-indigo-800',
  inspected: 'bg-purple-100 text-purple-800',
  completed: 'bg-green-100 text-green-800',
};

type Dialog = { kind: 'new' } | { kind: 'reject' | 'receive' | 'inspect' | 'complete'; ret: SalesReturn };

/**
 * Sales returns list with the next step each return can take. `resolution`
 * narrows it to refunds or replacements.
 */
export default function ReturnsBoard({
  title,
  subtitle,
  resolution,
}: {
  title: string;
  subtitle: string;
  resolution?: ReturnResolution;
}) {
  const [rows, setRows] = useState<SalesReturn[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | ReturnStatus>('all');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await SalesReturnsService.list({ resolution }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load returns');
    } finally {
      setLoading(false);
    }
  }, [resolution]);

  useEffect(() => {
    load();
  }, [load]);

  const upsert = (r: SalesReturn, message?: string) => {
    setRows((list) => (list.some((x) => x.id === r.id) ? list.map((x) => (x.id === r.id ? r : x)) : [r, ...list]));
    setDialog(null);
    if (message) setNotice(message);
  };

  const approve = async (r: SalesReturn) => {
    setBusy(r.id);
    setError(null);
    try {
      const done = await SalesReturnsService.approve(r.id);
      upsert(done, `${done.returnNumber} approved; RA number ${done.raNumber}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not approve');
    } finally {
      setBusy(null);
    }
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (status === 'all' || r.status === status) &&
        (!q ||
          [r.returnNumber, r.raNumber, r.orderNumber, r.customerName, r.creditNoteNumber, r.replacementOrderNumber]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))),
    );
  }, [rows, search, status]);

  const open = rows.filter((r) => !['completed', 'rejected'].includes(r.status));
  const openValue = open.reduce((s, r) => s + (Number(r.totalRefundAmount) || 0), 0);

  const exportRows = () =>
    exportToCsv(
      `sales-returns-${new Date().toISOString().slice(0, 10)}`,
      visible.map((r) => ({
        return: r.returnNumber,
        ra: r.raNumber ?? '',
        date: day(r.returnDate || r.createdAt),
        order: r.orderNumber ?? '',
        customer: r.customerName,
        resolution: r.resolution,
        status: RETURN_STATUS_LABEL[r.status],
        reason: r.reasonCategory ?? r.returnReason,
        refund: r.totalRefundAmount,
        creditNote: r.creditNoteNumber ?? '',
        replacementOrder: r.replacementOrderNumber ?? '',
      })),
    );

  const btn = 'px-3 py-1.5 text-xs rounded-lg disabled:opacity-50';
  const actions = (r: SalesReturn) => {
    switch (r.status) {
      case 'pending':
        return (
          <>
            <button type="button" disabled={busy === r.id} onClick={() => approve(r)} className={`${btn} bg-blue-600 hover:bg-blue-700 text-white`}>
              {busy === r.id ? 'Approving…' : 'Approve'}
            </button>
            <button type="button" onClick={() => setDialog({ kind: 'reject', ret: r })} className={`${btn} border border-red-200 text-red-700 hover:bg-red-50`}>
              Reject
            </button>
          </>
        );
      case 'approved':
        return (
          <>
            <button type="button" onClick={() => setDialog({ kind: 'receive', ret: r })} className={`${btn} bg-indigo-600 hover:bg-indigo-700 text-white`}>
              Receive goods
            </button>
            <button type="button" onClick={() => setDialog({ kind: 'reject', ret: r })} className={`${btn} border border-red-200 text-red-700 hover:bg-red-50`}>
              Reject
            </button>
          </>
        );
      case 'received':
        return (
          <button type="button" onClick={() => setDialog({ kind: 'inspect', ret: r })} className={`${btn} bg-purple-600 hover:bg-purple-700 text-white`}>
            Inspect
          </button>
        );
      case 'inspected':
        return (
          <button type="button" onClick={() => setDialog({ kind: 'complete', ret: r })} className={`${btn} bg-green-600 hover:bg-green-700 text-white`}>
            Complete
          </button>
        );
      case 'completed':
        return r.creditNoteId ? (
          <Link href={`/sales/invoices/${r.creditNoteId}`} className={`${btn} border border-gray-300 hover:bg-gray-50 text-gray-700`}>
            Credit note {r.creditNoteNumber}
          </Link>
        ) : r.replacementOrderId ? (
          <Link href={`/sales/orders/${r.replacementOrderId}`} className={`${btn} border border-gray-300 hover:bg-gray-50 text-gray-700`}>
            Order {r.replacementOrderNumber}
          </Link>
        ) : null;
      default:
        return null;
    }
  };

  return (
    <div className="w-full px-3 py-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" type="button" onClick={() => window.history.back()} aria-label="Back">
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
            <p className="text-sm text-gray-600">{subtitle}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" type="button" onClick={load}>
            <RefreshCw /> Refresh
          </Button>
          <Button
            variant="outline"
            type="button"
            onClick={exportRows}
            disabled={!visible.length}
          >
            <Download /> Export
          </Button>
          <Button
            type="button"
            onClick={() => setDialog({ kind: 'new' })}
          >
            <Plus /> New return
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Open returns</p>
          <p className="text-xl font-semibold">{open.length}</p>
        </div>
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Awaiting approval</p>
          <p className="text-xl font-semibold">{rows.filter((r) => r.status === 'pending').length}</p>
        </div>
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">{resolution === 'replacement' ? 'Value being replaced' : 'Open refund value'}</p>
          <p className="text-xl font-semibold">{money(openValue)}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search return, RA, order, customer…"
            className="h-8 w-full pl-9 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as 'all' | ReturnStatus)} className="h-8 rounded border border-gray-300 px-2 text-sm">
          <option value="all">All statuses</option>
          {(Object.keys(RETURN_STATUS_LABEL) as ReturnStatus[]).map((s) => (
            <option key={s} value={s}>
              {RETURN_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </div>

      {notice && <div className="p-3 rounded-lg bg-green-50 text-green-800 text-sm">{notice}</div>}
      {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
      {loading ? (
        <div className="p-3 text-gray-500 text-sm">Loading returns…</div>
      ) : !visible.length ? (
        <div className="p-3 text-gray-500 text-sm bg-white border rounded-lg">No returns here yet.</div>
      ) : (
        <div className="space-y-2">
          {visible.map((r) => (
            <div key={r.id} className="bg-white border rounded-lg p-3">
              <div className="flex flex-wrap justify-between gap-3">
                <div className="space-y-1 flex-1 min-w-[240px]">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-semibold text-gray-900">{r.returnNumber}</span>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${TONE[r.status]}`}>{RETURN_STATUS_LABEL[r.status]}</span>
                    <span className="px-1.5 py-0.5 rounded text-xs bg-gray-100 text-gray-700">
                      {r.resolution === 'replacement' ? 'Replacement' : 'Refund'}
                    </span>
                    {r.raNumber && <span className="text-xs text-gray-500">RA {r.raNumber}</span>}
                  </div>
                  <p className="text-sm text-gray-700">
                    {r.customerName}
                    {r.orderId ? (
                      <>
                        {' · '}
                        <Link className="text-blue-700 hover:underline" href={`/sales/orders/${r.orderId}`}>
                          {r.orderNumber}
                        </Link>
                      </>
                    ) : null}
                    {r.invoiceNumber ? ` · Invoice ${r.invoiceNumber}` : ''}
                  </p>
                  <p className="text-xs text-gray-500">
                    {day(r.returnDate || r.createdAt)} · {r.reasonCategory ? `${r.reasonCategory}: ` : ''}
                    {r.returnReason}
                  </p>
                  <p className="text-xs text-gray-600">
                    {r.items
                      .map((i) => `${i.receivedQuantity || i.returnQuantity} × ${i.productName}${i.disposition ? ` (${i.disposition})` : ''}`)
                      .join(', ')}
                  </p>
                  {r.rejectionReason && <p className="text-xs text-red-600">Rejected: {r.rejectionReason}</p>}
                  {r.stockEntryNumber && <p className="text-xs text-gray-500">Restocked on {r.stockEntryNumber}</p>}
                </div>
                <div className="text-right space-y-2">
                  <p className="text-base font-semibold text-gray-900">{money(r.totalRefundAmount, r.currency)}</p>
                  <div className="flex flex-wrap gap-2 justify-end">{actions(r)}</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {dialog?.kind === 'new' && (
        <NewReturnModal
          resolution={resolution}
          onClose={() => setDialog(null)}
          onDone={(r) => upsert(r, `${r.returnNumber} created; it now needs approval`)}
        />
      )}
      {dialog?.kind === 'reject' && <RejectModal ret={dialog.ret} onClose={() => setDialog(null)} onDone={(r) => upsert(r)} />}
      {dialog?.kind === 'receive' && <ReceiveModal ret={dialog.ret} onClose={() => setDialog(null)} onDone={(r) => upsert(r)} />}
      {dialog?.kind === 'inspect' && <InspectModal ret={dialog.ret} onClose={() => setDialog(null)} onDone={(r) => upsert(r)} />}
      {dialog?.kind === 'complete' && (
        <CompleteModal
          ret={dialog.ret}
          onClose={() => setDialog(null)}
          onDone={(r) =>
            upsert(
              r,
              r.creditNoteNumber
                ? `${r.returnNumber} completed; credit note ${r.creditNoteNumber} is in finance for approval`
                : `${r.returnNumber} completed; replacement order ${r.replacementOrderNumber} raised`,
            )
          }
        />
      )}
    </div>
  );
}
