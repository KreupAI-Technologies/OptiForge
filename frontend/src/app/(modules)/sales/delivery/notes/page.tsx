'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, Plus, Printer, RefreshCw, Search, X } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { NewDeliveryNoteModal, ReceiptModal } from '@/components/sales/delivery/DeliveryNoteModals';
import {
  DN_STATUS_LABEL,
  DeliveryNote,
  DeliveryNoteStatus,
  deliveryNoteService,
} from '@/services/delivery-note.service';

const TONE: Record<DeliveryNoteStatus, string> = {
  draft: 'bg-gray-100 text-gray-700',
  issued: 'bg-blue-100 text-blue-800',
  acknowledged: 'bg-green-100 text-green-800',
  disputed: 'bg-red-100 text-red-800',
  cancelled: 'bg-gray-100 text-gray-500',
};
const FILTERS: Array<DeliveryNoteStatus | 'all'> = ['all', 'draft', 'issued', 'acknowledged', 'disputed', 'cancelled'];
const day = (s?: string) => (s ? String(s).slice(0, 10) : '—');
const errText = (e: unknown, f: string) => (e instanceof Error ? e.message : f);

type Dialog = { kind: 'new' } | { kind: 'acknowledge' | 'dispute' | 'view'; note: DeliveryNote };

export default function DeliveryNotesPage() {
  const [rows, setRows] = useState<DeliveryNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<DeliveryNoteStatus | 'all'>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await deliveryNoteService.list());
    } catch (e) {
      setError(errText(e, 'Failed to load delivery notes'));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (n) =>
        (filter === 'all' || n.status === filter) &&
        (!q || [n.deliveryNoteNumber, n.customerName, n.orderNumber, n.trackingNumber].filter(Boolean).some((v) => String(v).toLowerCase().includes(q))),
    );
  }, [rows, search, filter]);

  const count = (s: DeliveryNoteStatus) => rows.filter((n) => n.status === s).length;

  const run = async (n: DeliveryNote, fn: () => Promise<DeliveryNote>, done: (r: DeliveryNote) => string) => {
    setBusyId(n.id);
    setError(null);
    try {
      const r = await fn();
      setNotice(done(r));
      await load();
    } catch (e) {
      setError(errText(e, 'That step failed'));
    } finally {
      setBusyId(null);
    }
  };

  const exportRows = () =>
    exportToCsv(
      `delivery-notes-${new Date().toISOString().slice(0, 10)}`,
      visible.map((n) => ({
        deliveryNote: n.deliveryNoteNumber,
        order: n.orderNumber ?? '',
        customer: n.customerName,
        city: n.city ?? '',
        deliveryDate: day(n.deliveryDate),
        status: DN_STATUS_LABEL[n.status] ?? n.status,
        items: n.totalItems,
        quantity: n.totalDeliveredQty,
        carrier: n.carrier ?? '',
        tracking: n.trackingNumber ?? '',
        stockEntry: n.stockEntryNumber ?? '',
        receivedBy: n.receivedBy ?? '',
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
            <h1 className="text-xl font-bold text-gray-900">Delivery Notes</h1>
            <p className="text-sm text-gray-600">Goods issued from the warehouse against sales orders</p>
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
            <Plus className="w-4 h-4" /> New delivery note
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {(['draft', 'issued', 'acknowledged', 'disputed'] as DeliveryNoteStatus[]).map((s) => (
          <div key={s} className="bg-white rounded-lg border border-gray-200 p-3">
            <p className="text-sm text-gray-600">{DN_STATUS_LABEL[s]}</p>
            <p className="text-2xl font-bold text-gray-900">{count(s)}</p>
          </div>
        ))}
      </div>

      {notice && (
        <div className="flex justify-between items-center rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">
          <span>{notice}</span>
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
              placeholder="Search note, order, customer or tracking number"
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
          {FILTERS.map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-3 py-1.5 text-xs rounded-lg border ${filter === s ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700 border-gray-300'}`}
            >
              {s === 'all' ? 'All' : DN_STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        {loading ? (
          <p className="p-6 text-sm text-gray-600">Loading delivery notes…</p>
        ) : !visible.length ? (
          <p className="p-6 text-sm text-gray-600 text-center">No delivery notes. Raise one for an order with goods to deliver.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600 text-xs uppercase">
                <tr>
                  <th className="text-left px-3 py-2">Delivery note</th>
                  <th className="text-left px-3 py-2">Customer</th>
                  <th className="text-left px-3 py-2">Goods</th>
                  <th className="text-left px-3 py-2">Transport</th>
                  <th className="text-left px-3 py-2">Status</th>
                  <th className="text-right px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((n) => {
                  const busy = busyId === n.id;
                  return (
                    <tr key={n.id} className="hover:bg-gray-50 align-top">
                      <td className="px-3 py-2">
                        <button onClick={() => setDialog({ kind: 'view', note: n })} className="font-medium text-blue-700 hover:underline">
                          {n.deliveryNoteNumber}
                        </button>
                        <div className="text-xs text-gray-500">Order {n.orderNumber || '—'}</div>
                        <div className="text-xs text-gray-500">{day(n.deliveryDate)}</div>
                      </td>
                      <td className="px-3 py-2">
                        <div>{n.customerName}</div>
                        <div className="text-xs text-gray-500">{[n.city, n.state].filter(Boolean).join(', ')}</div>
                      </td>
                      <td className="px-3 py-2 text-xs text-gray-700">
                        {n.items.slice(0, 3).map((i) => (
                          <div key={i.id}>
                            {i.deliveredQuantity} {i.uom} {i.productName}
                          </div>
                        ))}
                        {(n.items ?? []).length > 3 && <div className="text-gray-500">+{(n.items ?? []).length - 3} more</div>}
                        {n.stockEntryNumber && <div className="text-gray-500">Stock entry {n.stockEntryNumber}</div>}
                      </td>
                      <td className="px-3 py-2 text-xs text-gray-700">
                        <div>{n.carrier || '—'}</div>
                        {n.trackingNumber && <div>{n.trackingNumber}</div>}
                        {n.vehicleNumber && <div>{n.vehicleNumber}</div>}
                      </td>
                      <td className="px-3 py-2">
                        <span className={`px-2 py-0.5 rounded text-xs ${TONE[n.status] ?? 'bg-gray-100 text-gray-700'}`}>{DN_STATUS_LABEL[n.status] ?? n.status}</span>
                        {n.status === 'acknowledged' && <div className="text-xs text-gray-500 mt-1">by {n.receivedBy} on {day(n.receivedDate)}</div>}
                        {n.status === 'disputed' && n.disputeReason && <div className="text-xs text-red-700 mt-1 max-w-xs">{n.disputeReason}</div>}
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex justify-end gap-1 flex-wrap">
                          {n.status === 'draft' && (
                            <>
                              <button
                                disabled={busy}
                                onClick={() => run(n, () => deliveryNoteService.issue(n.id), (r) => `${r.deliveryNoteNumber} issued${r.stockEntryNumber ? `; stock entry ${r.stockEntryNumber} posted` : ''}.`)}
                                className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}
                              >
                                {busy ? '…' : 'Issue goods'}
                              </button>
                              <button
                                disabled={busy}
                                onClick={() => run(n, () => deliveryNoteService.cancel(n.id), (r) => `${r.deliveryNoteNumber} cancelled.`)}
                                className={`${btn} bg-gray-100 text-red-700 hover:bg-red-50`}
                              >
                                Cancel
                              </button>
                            </>
                          )}
                          {(n.status === 'issued' || n.status === 'disputed') && (
                            <button onClick={() => setDialog({ kind: 'acknowledge', note: n })} className={`${btn} bg-green-600 text-white hover:bg-green-700`}>
                              Received
                            </button>
                          )}
                          {n.status === 'issued' && (
                            <button onClick={() => setDialog({ kind: 'dispute', note: n })} className={`${btn} bg-gray-100 text-red-700 hover:bg-red-50`}>
                              Dispute
                            </button>
                          )}
                          {n.status === 'disputed' && (
                            <Link href="/sales/returns" className={`${btn} bg-gray-100 text-gray-800 hover:bg-gray-200`}>
                              Raise return
                            </Link>
                          )}
                          <button onClick={() => setDialog({ kind: 'view', note: n })} className={`${btn} bg-gray-100 text-gray-800 hover:bg-gray-200`}>
                            View / print
                          </button>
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
        <NewDeliveryNoteModal
          onClose={() => setDialog(null)}
          onCreated={(n) => {
            setDialog(null);
            setNotice(`${n.deliveryNoteNumber} saved as a draft. Issue it when the goods leave.`);
            load();
          }}
        />
      )}
      {(dialog?.kind === 'acknowledge' || dialog?.kind === 'dispute') && (
        <ReceiptModal
          note={dialog.note}
          kind={dialog.kind}
          onClose={() => setDialog(null)}
          onDone={(n) => {
            setDialog(null);
            setNotice(`${n.deliveryNoteNumber}: ${DN_STATUS_LABEL[n.status] ?? n.status}.`);
            load();
          }}
        />
      )}
      {dialog?.kind === 'view' && <DeliveryNoteView note={dialog.note} onClose={() => setDialog(null)} />}
    </div>
  );
}

/** Printable delivery note. */
function DeliveryNoteView({ note, onClose }: { note: DeliveryNote; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3 print:static print:bg-white print:p-0" role="dialog" aria-modal="true">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto print:max-h-none print:shadow-none">
        <div className="flex justify-between items-center px-4 py-3 border-b print:hidden">
          <h2 className="font-semibold text-gray-900">Delivery note {note.deliveryNoteNumber}</h2>
          <div className="flex gap-2">
            <button onClick={() => window.print()} className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 hover:bg-gray-50 flex items-center gap-1">
              <Printer className="w-4 h-4" /> Print
            </button>
            <button onClick={onClose} aria-label="Close" className="p-1.5 hover:bg-gray-100 rounded-lg">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        <div className="p-4 space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-xs text-gray-500 uppercase">Deliver to</p>
              <p className="font-medium">{note.customerName}</p>
              <p>{note.deliveryAddress}</p>
              <p>{[note.city, note.state, note.postalCode].filter(Boolean).join(', ')}</p>
              {note.contactPerson && <p>Attn: {note.contactPerson} {note.contactPhone ?? ''}</p>}
            </div>
            <div className="text-right">
              <p><span className="text-gray-500">Delivery note:</span> {note.deliveryNoteNumber}</p>
              <p><span className="text-gray-500">Order:</span> {note.orderNumber || '—'}</p>
              <p><span className="text-gray-500">Date:</span> {day(note.deliveryDate ?? note.issuedAt)}</p>
              <p><span className="text-gray-500">Status:</span> {DN_STATUS_LABEL[note.status] ?? note.status}</p>
              {note.carrier && <p><span className="text-gray-500">Carrier:</span> {note.carrier} {note.trackingNumber ?? ''}</p>}
              {note.vehicleNumber && <p><span className="text-gray-500">Vehicle:</span> {note.vehicleNumber} {note.driverName ?? ''}</p>}
            </div>
          </div>
          <table className="w-full border text-sm">
            <thead className="bg-gray-50 text-xs text-gray-600">
              <tr>
                <th className="text-left px-2 py-1">#</th>
                <th className="text-left px-2 py-1">Item</th>
                <th className="text-left px-2 py-1">Batch / serials</th>
                <th className="text-right px-2 py-1">Ordered</th>
                <th className="text-right px-2 py-1">Delivered</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {(note.items ?? []).map((i) => (
                <tr key={i.id}>
                  <td className="px-2 py-1">{i.lineNumber}</td>
                  <td className="px-2 py-1">{i.productName}<span className="block text-xs text-gray-500">{i.productCode}</span></td>
                  <td className="px-2 py-1 text-xs">{[i.batchNumber, ...(i.serialNumbers ?? [])].filter(Boolean).join(', ') || '—'}</td>
                  <td className="px-2 py-1 text-right">{i.orderedQuantity} {i.uom}</td>
                  <td className="px-2 py-1 text-right font-medium">{i.deliveredQuantity} {i.uom}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {note.notes && <p className="whitespace-pre-line">{note.notes}</p>}
          <div className="grid grid-cols-2 gap-6 pt-6">
            <div className="border-t pt-1 text-xs text-gray-500">Issued by {note.issuedBy ?? ''}</div>
            <div className="border-t pt-1 text-xs text-gray-500">
              Received by {note.receivedBy ?? ''} {note.receivedDate ? `on ${day(note.receivedDate)}` : ''}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
