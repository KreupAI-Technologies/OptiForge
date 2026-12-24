'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle, AlertTriangle, CheckCircle2, FileCheck2, Loader2, RefreshCw, Search, Send, XCircle,
} from 'lucide-react';
import { procurementPurchaseInvoiceService as api } from '@/services/procurement-purchase-invoice.service';
import { companyCurrency } from '@/lib/currency';

interface MatchLine {
  itemCode: string;
  poQuantity: number;
  grnQuantity: number;
  invoiceQuantity: number;
  poPrice: number;
  invoicePrice: number;
  quantityVariance: number;
  priceVariance: number;
  amountVariance: number;
  status: string;
  remarks: string;
}

interface MatchException {
  type: string;
  description: string;
}

interface SupplierInvoice {
  id: string;
  internalInvoiceNumber: string;
  vendorInvoiceNumber: string;
  vendorName: string;
  invoiceDate: string;
  dueDate: string;
  status: string;
  matchingStatus: string;
  totalAmount: number;
  balanceAmount: number;
  currency?: string;
  purchaseOrderNumber?: string;
  matchingDetails?: MatchLine[];
  matchingExceptions?: MatchException[];
  approverName?: string;
  approvalNotes?: string | null;
  rejectionReason?: string;
  createdBy?: string;
}

type Tab = 'awaiting' | 'approved' | 'drafts' | 'rejected';
const TABS: { key: Tab; label: string }[] = [
  { key: 'awaiting', label: 'Awaiting approval' },
  { key: 'approved', label: 'Approved, not posted' },
  { key: 'drafts', label: 'Drafts' },
  { key: 'rejected', label: 'Rejected' },
];

const money = (n: number, currency = companyCurrency()) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(n ?? 0));
const dateOf = (d?: string) => (d ? String(d).slice(0, 10) : '');
const overdue = (d?: string) => !!d && dateOf(d) < new Date().toISOString().slice(0, 10);

function statusTone(status: string) {
  switch (status) {
    case 'Matched':
    case 'Approved':
      return 'bg-green-100 text-green-800';
    case 'Mismatch':
    case 'Rejected':
      return 'bg-red-100 text-red-800';
    case 'Under Verification':
      return 'bg-amber-100 text-amber-800';
    default:
      return 'bg-gray-100 text-gray-700';
  }
}

/**
 * Supplier invoice approval workspace: invoices are matched to their purchase
 * order and accepted receipts when submitted; an approver approves (with a
 * reason when the match failed) or rejects, and finance posts the approved
 * ones to the ledger. Used by Finance > Accounts payable and Procurement >
 * 3-way matching.
 */
export default function SupplierInvoiceApprovals({ title = 'Supplier invoice approvals' }: { title?: string }) {
  const [tab, setTab] = useState<Tab>('awaiting');
  const [rows, setRows] = useState<SupplierInvoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data =
        tab === 'awaiting'
          ? await api.getPending()
          : await api.getByStatus(tab === 'approved' ? 'Approved' : tab === 'drafts' ? 'Draft' : 'Rejected');
      setRows(data as SupplierInvoice[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load supplier invoices');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    load();
    setSelectedId(null);
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.internalInvoiceNumber, r.vendorInvoiceNumber, r.vendorName, r.purchaseOrderNumber]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q)),
    );
  }, [rows, search]);

  const selected = rows.find((r) => r.id === selectedId) ?? null;
  const totals = useMemo(
    () => ({
      count: rows.length,
      amount: rows.reduce((s, r) => s + Number(r.totalAmount || 0), 0),
      mismatched: rows.filter((r) => r.status === 'Mismatch' || r.status === 'Under Verification').length,
      overdue: rows.filter((r) => overdue(r.dueDate)).length,
    }),
    [rows],
  );

  const act = async (label: string, fn: () => Promise<any>) => {
    if (!selected) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fn();
      const updated: SupplierInvoice = res?.invoice ?? res;
      setNotice(`${selected.internalInvoiceNumber}: ${label}.`);
      setNote('');
      if (updated?.id) {
        setRows((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
      }
      await load();
      setSelectedId(updated?.id ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : `Could not ${label}`);
    } finally {
      setBusy(false);
    }
  };

  const matched = selected?.status === 'Matched';
  const awaiting = selected && ['Submitted', 'Under Verification', 'Matched', 'Mismatch'].includes(selected.status);
  const editable = selected && ['Draft', 'Rejected'].includes(selected.status);

  return (
    <div className="space-y-2 p-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
          <p className="text-sm text-gray-500">
            Matched to the purchase order and accepted goods receipts before approval; approved invoices post to the ledger.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/procurement/invoices" className={buttonVariants({ variant: 'outline' })}>
            All supplier invoices
          </Link>
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Tile label="Invoices" value={String(totals.count)} />
        <Tile label="Value" value={money(totals.amount)} />
        <Tile label="Need a decision on a mismatch" value={String(totals.mismatched)} />
        <Tile label="Past due date" value={String(totals.overdue)} />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded px-1.5 py-0.5 text-xs ${tab === t.key ? 'bg-blue-600 text-white' : 'border bg-white text-gray-700 hover:bg-gray-50'}`}
          >
            {t.label}
          </button>
        ))}
        <div className="relative ml-auto">
          <Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Invoice, supplier or PO"
            className="h-8 pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800">
          <CheckCircle2 className="h-4 w-4" /> {notice}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-5">
        <div className="overflow-x-auto rounded-lg border bg-white xl:col-span-3">
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-3 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </div>
          ) : filtered.length === 0 ? (
            <p className="p-3 text-center text-sm text-gray-500">No supplier invoices here.</p>
          ) : (
            <DataGrid emptyText={null}>
              <thead className="text-gray-500">
                <tr>
                  <th>Invoice</th>
                  <th>Supplier</th>
                  <th>PO</th>
                  <th>Due</th>
                  <th className="text-right">Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setSelectedId(r.id)}
                    className={`cursor-pointer hover:bg-blue-50 ${selectedId === r.id ? 'bg-blue-50' : ''}`}
                  >
                    <td>
                      <div className="font-medium text-gray-900">{r.internalInvoiceNumber}</div>
                      <div className="text-xs text-gray-500">{r.vendorInvoiceNumber}</div>
                    </td>
                    <td>{r.vendorName}</td>
                    <td>{r.purchaseOrderNumber || '—'}</td>
                    <td className={`px-3 py-2 ${overdue(r.dueDate) ? 'text-red-600' : ''}`}>{dateOf(r.dueDate)}</td>
                    <td className="text-right">{money(r.totalAmount, r.currency)}</td>
                    <td>
                      <span className={`rounded px-1.5 py-0.5 text-xs ${statusTone(r.status)}`}>{r.status}</span>
                      <div className="mt-0.5 text-xs text-gray-500">{r.matchingStatus}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          )}
        </div>

        <div className="rounded-lg border bg-white p-3 xl:col-span-2">
          {!selected ? (
            <p className="text-sm text-gray-500">Select an invoice to see how it matched and to act on it.</p>
          ) : (
            <div className="space-y-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">{selected.internalInvoiceNumber}</h2>
                  <p className="text-gray-500">
                    {selected.vendorName} · supplier ref {selected.vendorInvoiceNumber} · {money(selected.totalAmount, selected.currency)}
                  </p>
                </div>
                <span className={`rounded px-1.5 py-0.5 text-xs ${statusTone(selected.status)}`}>{selected.status}</span>
              </div>

              {(selected.matchingExceptions ?? []).length > 0 && (
                <ul className="space-y-1 rounded-md bg-amber-50 p-2 text-amber-900">
                  {selected.matchingExceptions!.map((e, i) => (
                    <li key={i} className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 flex-none" />{e.description}</li>
                  ))}
                </ul>
              )}

              {(selected.matchingDetails ?? []).length > 0 && (
                <div className="overflow-x-auto">
                  <DataGrid emptyText={null}>
                    <thead className="text-gray-500">
                      <tr>
                        <th className="pr-2">Item</th>
                        <th className="pr-2 text-right">Ordered</th>
                        <th className="pr-2 text-right">Accepted</th>
                        <th className="pr-2 text-right">Invoiced</th>
                        <th className="pr-2 text-right">PO price</th>
                        <th className="pr-2 text-right">Billed</th>
                        <th>Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selected.matchingDetails!.map((d, i) => (
                        <tr key={i}>
                          <td className="pr-2">{d.itemCode}</td>
                          <td className="pr-2 text-right">{d.poQuantity}</td>
                          <td className="pr-2 text-right">{d.grnQuantity}</td>
                          <td className="pr-2 text-right">{d.invoiceQuantity}</td>
                          <td className="pr-2 text-right">{d.poPrice}</td>
                          <td className="pr-2 text-right">{d.invoicePrice}</td>
                          <td className={d.status === 'Matched' ? 'text-green-700' : 'text-red-700'}>{d.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </DataGrid>
                </div>
              )}

              {selected.rejectionReason && selected.status === 'Rejected' && (
                <p className="rounded-md bg-red-50 p-2 text-red-800">Rejected: {selected.rejectionReason}</p>
              )}
              {selected.approverName && selected.status === 'Approved' && (
                <p className="rounded-md bg-green-50 p-2 text-green-800">
                  Approved by {selected.approverName}{selected.approvalNotes ? `: ${selected.approvalNotes}` : ''}
                </p>
              )}

              {awaiting && (
                <label className="block">
                  <span className="text-gray-600">
                    {matched ? 'Note (optional, required to reject)' : 'Reason (required to approve a mismatch or to reject)'}
                  </span>
                  <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                </label>
              )}

              <div className="flex flex-wrap gap-2">
                {editable && (
                  <Button disabled={busy} onClick={() => act('submitted and matched', () => api.submit(selected.id))}>
                    <Send /> Submit for approval
                  </Button>
                )}
                {awaiting && (
                  <>
                    <Button variant="outline" disabled={busy} onClick={() => act('matched again', () => api.performThreeWayMatch(selected.id))}>
                      <RefreshCw /> Re-run match
                    </Button>
                    <Button disabled={busy || (!matched && !note.trim())} onClick={() => act('approved', () => api.approve(selected.id, note.trim() || undefined))}>
                      <CheckCircle2 /> Approve
                    </Button>
                    <Button variant="destructive" disabled={busy || !note.trim()} onClick={() => act('rejected', () => api.reject(selected.id, note.trim()))}>
                      <XCircle /> Reject
                    </Button>
                  </>
                )}
                {selected.status === 'Approved' && (
                  <Button disabled={busy} onClick={() => act('posted to the ledger', () => api.postToAccounting(selected.id))}>
                    <FileCheck2 /> Post to ledger
                  </Button>
                )}
                <Link href={`/procurement/bills/${selected.id}`} className={buttonVariants({ variant: 'outline' })}>
                  Open invoice
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border bg-white p-3">
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-base font-semibold text-gray-900">{value}</div>
    </div>
  );
}
