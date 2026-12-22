'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, RefreshCw, Search, Undo2 } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Invoice, InvoiceService, InvoiceStatus, InvoiceType } from '@/services/invoice.service';

const money = (n: number, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(n || 0);
const day = (d?: Date | string) => (d ? new Date(d).toISOString().slice(0, 10) : '—');

/** Next approval step for a credit note, as finance runs it. */
const NEXT: Partial<Record<InvoiceStatus, { label: string; run: (id: string) => Promise<Invoice> }>> = {
  [InvoiceStatus.DRAFT]: { label: 'Submit', run: (id) => InvoiceService.submitInvoice(id) },
  [InvoiceStatus.PENDING_APPROVAL]: { label: 'Approve', run: (id) => InvoiceService.approveInvoice(id) },
  [InvoiceStatus.APPROVED]: { label: 'Post to ledger', run: (id) => InvoiceService.postInvoice(id) },
};

/**
 * Customer credit notes: the finance credit notes raised by completed sales
 * returns and by voided invoices. Posting one credits the customer's account.
 */
export default function CreditNotesPage() {
  const [notes, setNotes] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'open' | 'posted'>('all');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data } = await InvoiceService.getAllInvoices({ type: InvoiceType.CREDIT_NOTE });
      setNotes(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load credit notes');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const step = async (n: Invoice) => {
    const next = NEXT[n.status];
    if (!next) return;
    setBusy(n.id);
    setError(null);
    try {
      const updated = await next.run(n.id);
      setNotes((list) => list.map((x) => (x.id === n.id ? updated : x)));
    } catch (e) {
      setError(e instanceof Error ? e.message : `Could not ${(next.label ?? '').toLowerCase()}`);
    } finally {
      setBusy(null);
    }
  };

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return notes.filter(
      (n) =>
        (status === 'all' || (status === 'posted' ? n.isPosted : !n.isPosted)) &&
        (!q ||
          [n.invoiceNumber, n.partyName, n.reference, n.notes]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(q))),
    );
  }, [notes, search, status]);

  const posted = notes.filter((n) => n.isPosted);
  const open = notes.filter((n) => !n.isPosted && n.status !== InvoiceStatus.CANCELLED && n.status !== InvoiceStatus.VOID);

  const exportRows = () =>
    exportToCsv(
      `credit-notes-${new Date().toISOString().slice(0, 10)}`,
      visible.map((n) => ({
        creditNote: n.invoiceNumber,
        date: day(n.invoiceDate),
        customer: n.partyName,
        against: n.reference ?? '',
        status: n.statusLabel,
        posted: n.isPosted ? 'Yes' : 'No',
        amount: n.totalAmount,
        currency: n.currency,
        notes: n.notes ?? '',
      })),
    );

  return (
    <div className="w-full px-4 py-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button type="button" onClick={() => window.history.back()} aria-label="Back" className="p-2 rounded-lg hover:bg-gray-100">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Credit Notes</h1>
            <p className="text-sm text-gray-600">Credits to customers from sales returns and voided invoices</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={load} className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white hover:bg-gray-50 inline-flex items-center gap-2">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button
            type="button"
            onClick={exportRows}
            disabled={!visible.length}
            className="px-3 py-2 text-sm rounded-lg border border-gray-300 bg-white hover:bg-gray-50 inline-flex items-center gap-2 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Export
          </button>
          <Link href="/sales/returns" className="px-3 py-2 text-sm rounded-lg bg-blue-600 hover:bg-blue-700 text-white inline-flex items-center gap-2">
            <Undo2 className="h-4 w-4" /> Sales returns
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Credit notes</p>
          <p className="text-2xl font-bold">{notes.length}</p>
        </div>
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Awaiting approval or posting</p>
          <p className="text-2xl font-bold">{money(open.reduce((s, n) => s + (Number(n.totalAmount) || 0), 0))}</p>
        </div>
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Credited to customers</p>
          <p className="text-2xl font-bold">{money(posted.reduce((s, n) => s + (Number(n.totalAmount) || 0), 0))}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search credit note, customer, invoice…"
            className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          <option value="all">All</option>
          <option value="open">Not yet posted</option>
          <option value="posted">Posted</option>
        </select>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
      {loading ? (
        <div className="p-6 text-gray-500 text-sm">Loading credit notes…</div>
      ) : !visible.length ? (
        <div className="p-6 text-gray-500 text-sm bg-white border rounded-lg">
          No credit notes. They are raised when a sales return is completed or an invoice is voided.
        </div>
      ) : (
        <div className="bg-white border rounded-lg overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-3 py-2">Credit note</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Customer</th>
                <th className="px-3 py-2">Against</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((n) => {
                const next = NEXT[n.status];
                return (
                  <tr key={n.id} className="border-t">
                    <td className="px-3 py-2 font-medium">{n.invoiceNumber}</td>
                    <td className="px-3 py-2">{day(n.invoiceDate)}</td>
                    <td className="px-3 py-2">{n.partyName}</td>
                    <td className="px-3 py-2 text-gray-600" title={n.notes}>
                      {n.reference ?? '—'}
                    </td>
                    <td className="px-3 py-2">{n.isPosted ? 'Posted' : n.statusLabel}</td>
                    <td className="px-3 py-2 text-right">{money(n.totalAmount, n.currency)}</td>
                    <td className="px-3 py-2">
                      <div className="flex gap-2 justify-end">
                        <Link href={`/sales/invoices/${n.id}`} className="px-3 py-1.5 text-xs rounded-lg border border-gray-300 hover:bg-gray-50">
                          View
                        </Link>
                        {next && !n.isPosted && (
                          <button
                            type="button"
                            disabled={busy === n.id}
                            onClick={() => step(n)}
                            className="px-3 py-1.5 text-xs rounded-lg bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
                          >
                            {busy === n.id ? 'Saving…' : next.label}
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
  );
}
