'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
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
    <div className="p-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" type="button" onClick={() => window.history.back()} aria-label="Back">
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Credit Notes</h1>
            <p className="text-sm text-gray-600">Credits to customers from sales returns and voided invoices</p>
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
          <Link href="/sales/returns" className={buttonVariants()}>
            <Undo2 /> Sales returns
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Credit notes</p>
          <p className="text-xl font-semibold">{notes.length}</p>
        </div>
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Awaiting approval or posting</p>
          <p className="text-xl font-semibold">{money(open.reduce((s, n) => s + (Number(n.totalAmount) || 0), 0))}</p>
        </div>
        <div className="bg-white border rounded-lg p-3">
          <p className="text-xs text-gray-500">Credited to customers</p>
          <p className="text-xl font-semibold">{money(posted.reduce((s, n) => s + (Number(n.totalAmount) || 0), 0))}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search credit note, customer, invoice…"
            className="h-8 w-full pl-9 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="h-8 rounded border border-gray-300 px-2 text-sm">
          <option value="all">All</option>
          <option value="open">Not yet posted</option>
          <option value="posted">Posted</option>
        </select>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{error}</div>}
      {loading ? (
        <div className="p-3 text-gray-500 text-sm">Loading credit notes…</div>
      ) : !visible.length ? (
        <div className="p-3 text-gray-500 text-sm bg-white border rounded-lg">
          No credit notes. They are raised when a sales return is completed or an invoice is voided.
        </div>
      ) : (
        <div className="bg-white border rounded-lg overflow-x-auto">
          <DataGrid search={false}>
            <thead className="text-gray-600">
              <tr>
                <th>Credit note</th>
                <th>Date</th>
                <th>Customer</th>
                <th>Against</th>
                <th>Status</th>
                <th className="text-right">Amount</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((n) => {
                const next = NEXT[n.status];
                return (
                  <tr key={n.id} className="border-t">
                    <td className="font-medium">{n.invoiceNumber}</td>
                    <td>{day(n.invoiceDate)}</td>
                    <td>{n.partyName}</td>
                    <td className="text-gray-600" title={n.notes}>
                      {n.reference ?? '—'}
                    </td>
                    <td>{n.isPosted ? 'Posted' : n.statusLabel}</td>
                    <td className="text-right">{money(n.totalAmount, n.currency)}</td>
                    <td>
                      <div className="flex gap-2 justify-end">
                        <Link href={`/sales/invoices/${n.id}`} className={buttonVariants({ variant: 'outline', size: 'sm' })}>
                          View
                        </Link>
                        {next && !n.isPosted && (
                          <Button
                            size="sm"
                            type="button"
                            disabled={busy === n.id}
                            onClick={() => step(n)}
                          >
                            {busy === n.id ? 'Saving…' : next.label}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataGrid>
        </div>
      )}
    </div>
  );
}
