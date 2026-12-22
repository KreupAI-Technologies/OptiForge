'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Download, Plus, RefreshCw, Search, Send } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import {
  Invoice,
  InvoiceService,
  InvoiceStatus,
  InvoiceType,
} from '@/services/invoice.service';
import {
  RecordPaymentModal,
  SendInvoiceModal,
  VoidInvoiceModal,
} from '@/components/finance/ar/InvoiceActionModals';
import { Shell } from './DialogShell';

export type InvoiceBucket = 'pending' | 'overdue' | 'paid';

const DAY = 86_400_000;
const today = () => new Date(new Date().toISOString().slice(0, 10)).getTime();
const dayOf = (d?: Date) => (d && !isNaN(new Date(d).getTime()) ? new Date(d).toISOString().slice(0, 10) : '—');
const money = (n: number, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(n || 0);
const errText = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);

/** Days until due (negative = days overdue). */
export const daysToDue = (inv: Invoice) =>
  Math.round((new Date(dayOf(inv.dueDate)).getTime() - today()) / DAY);

/** Which Sales > Invoices page an invoice belongs on, or null when cancelled/void. */
export function bucketOf(inv: Invoice): InvoiceBucket | null {
  if (inv.status === InvoiceStatus.CANCELLED || inv.status === InvoiceStatus.VOID) return null;
  if (inv.status === InvoiceStatus.PAID || (inv.isPosted && inv.amountDue <= 0)) return 'paid';
  if (inv.status === InvoiceStatus.OVERDUE || (inv.isPosted && inv.amountDue > 0 && daysToDue(inv) < 0)) return 'overdue';
  return 'pending';
}

const STEP: Partial<Record<InvoiceStatus, { label: string; run: (id: string) => Promise<Invoice> }>> = {
  [InvoiceStatus.DRAFT]: { label: 'Submit', run: (id) => InvoiceService.submitInvoice(id) },
  [InvoiceStatus.PENDING_APPROVAL]: { label: 'Approve', run: (id) => InvoiceService.approveInvoice(id) },
  [InvoiceStatus.APPROVED]: { label: 'Post', run: (id) => InvoiceService.postInvoice(id) },
};

const canRemind = (inv: Invoice) => inv.isPosted && inv.amountDue > 0;

type Dialog = { kind: 'pay' | 'send' | 'void'; inv: Invoice } | { kind: 'bulk' };

/**
 * One Sales > Invoices status page: the company's real sales invoices from
 * Finance in that bucket, with the next approval step, payment, emailing and
 * voiding on each.
 */
export default function SalesInvoicesBoard({
  bucket,
  title,
  subtitle,
  emptyText,
}: {
  bucket: InvoiceBucket;
  title: string;
  subtitle: string;
  emptyText: string;
}) {
  const [rows, setRows] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [{ data }, parties] = await Promise.all([
        InvoiceService.getAllInvoices({ type: InvoiceType.SALES }),
        // Emails come from the customer master; reminders still work without it via the dialog.
        InvoiceService.getParties('Customer').catch(() => []),
      ]);
      const email = new Map(parties.filter((p) => p.email).map((p) => [p.id, p.email!]));
      setRows(
        data
          .filter((i) => bucketOf(i) === bucket)
          .map((i) => ({ ...i, customerEmail: i.customerEmail ?? email.get(i.partyId) })),
      );
    } catch (e) {
      setError(errText(e, 'Failed to load invoices'));
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [bucket]);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? rows.filter((i) => (i.invoiceNumber ?? '').toLowerCase().includes(q) || (i.partyName ?? '').toLowerCase().includes(q))
      : rows;
    return [...list].sort((a, b) =>
      bucket === 'paid'
        ? new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
        : daysToDue(a) - daysToDue(b),
    );
  }, [rows, search, bucket]);

  const remindable = rows.filter(canRemind);
  const withEmail = remindable.filter((i) => i.customerEmail);
  const totalAmount = rows.reduce((s, i) => s + (Number(i.totalAmount) || 0), 0);
  const totalDue = rows.reduce((s, i) => s + (Number(i.amountDue) || 0), 0);
  const collected = rows.reduce((s, i) => s + (Number(i.amountPaid) || 0), 0);
  const dueSoon = rows.filter((i) => canRemind(i) && daysToDue(i) <= 7).length;
  const avgOverdue = rows.length ? Math.round(rows.reduce((s, i) => s + Math.max(0, -daysToDue(i)), 0) / (rows.length || 1)) : 0;
  const awaitingApproval = rows.filter((i) => !i.isPosted).length;

  const stats: Array<{ label: string; value: string; hint: string }> =
    bucket === 'paid'
      ? [
          { label: 'Paid invoices', value: String(rows.length), hint: 'Fully settled' },
          { label: 'Collected', value: money(collected), hint: 'Receipts posted against them' },
          { label: 'Invoiced value', value: money(totalAmount), hint: 'Total of these invoices' },
        ]
      : bucket === 'overdue'
        ? [
            { label: 'Overdue amount', value: money(totalDue), hint: `${rows.length} invoices past due` },
            { label: 'Average days overdue', value: String(avgOverdue), hint: 'Across these invoices' },
            { label: 'Can be reminded by email', value: `${withEmail.length} / ${remindable.length}`, hint: 'Customers with an email on file' },
          ]
        : [
            { label: 'Outstanding', value: money(totalDue), hint: `${rows.length} open invoices` },
            { label: 'Due within 7 days', value: String(dueSoon), hint: 'Posted and unpaid' },
            { label: 'Not yet posted', value: String(awaitingApproval), hint: 'Draft or awaiting approval' },
          ];

  const step = async (inv: Invoice) => {
    const s = STEP[inv.status];
    if (!s) return;
    setBusyId(inv.id);
    setError(null);
    try {
      const r = await s.run(inv.id);
      setNotice(`${inv.invoiceNumber}: ${r.statusLabel || r.status}`);
      await load();
    } catch (e) {
      setError(errText(e, `Could not ${(s.label ?? '').toLowerCase()} ${inv.invoiceNumber}`));
    } finally {
      setBusyId(null);
    }
  };

  const sendBulk = async () => {
    setBulkBusy(true);
    setBulkError(null);
    let sent = 0;
    const failed: string[] = [];
    for (const inv of withEmail) {
      try {
        await InvoiceService.sendInvoice(inv.id, {
          to: [inv.customerEmail!],
          subject: `${bucket === 'overdue' ? 'Overdue' : 'Payment'} reminder: invoice ${inv.invoiceNumber}`,
          message:
            `This is a reminder that invoice ${inv.invoiceNumber} dated ${dayOf(inv.invoiceDate)} ` +
            `has ${money(inv.amountDue, inv.currency)} outstanding, ` +
            (daysToDue(inv) < 0 ? `which was due on ${dayOf(inv.dueDate)}.` : `due on ${dayOf(inv.dueDate)}.`),
        });
        sent += 1;
      } catch (e) {
        failed.push(`${inv.invoiceNumber} (${errText(e, 'failed')})`);
      }
    }
    setBulkBusy(false);
    if (failed.length) {
      setBulkError(`Sent ${sent}. Failed: ${failed.join('; ')}`);
      return;
    }
    setDialog(null);
    const skipped = remindable.length - withEmail.length;
    setNotice(`Queued ${sent} reminder email${sent === 1 ? '' : 's'}${skipped ? `; ${skipped} customer${skipped === 1 ? ' has' : 's have'} no email on file` : ''}.`);
  };

  const exportRows = () =>
    exportToCsv(
      `sales-invoices-${bucket}-${new Date().toISOString().slice(0, 10)}`,
      visible.map((i) => ({
        invoice: i.invoiceNumber,
        customer: i.partyName,
        invoiceDate: dayOf(i.invoiceDate),
        dueDate: dayOf(i.dueDate),
        status: i.statusLabel || i.status,
        total: i.totalAmount,
        paid: i.amountPaid,
        due: i.amountDue,
        daysToDue: bucket === 'paid' ? '' : daysToDue(i),
        currency: i.currency,
      })),
    );

  const btn = 'px-2.5 py-1 text-xs rounded-lg disabled:opacity-50 whitespace-nowrap';
  const dueBadge = (inv: Invoice) => {
    if (bucket === 'paid' || !inv.isPosted) return null;
    const d = daysToDue(inv);
    const tone = d < 0 ? 'bg-red-100 text-red-700' : d <= 7 ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700';
    return <span className={`px-2 py-0.5 rounded text-xs ${tone}`}>{d < 0 ? `${-d} d overdue` : d === 0 ? 'due today' : `${d} d left`}</span>;
  };

  return (
    <div className="w-full min-h-screen bg-gray-50 px-3 py-2 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Link href="/sales/invoices" className="p-2 hover:bg-white rounded-lg" aria-label="Back to invoices">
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
          {bucket !== 'paid' && (
            <button
              onClick={() => {
                setBulkError(null);
                setDialog({ kind: 'bulk' });
              }}
              disabled={!withEmail.length}
              className="px-3 py-2 bg-orange-600 text-white rounded-lg text-sm hover:bg-orange-700 flex items-center gap-1 disabled:opacity-50"
            >
              <Send className="w-4 h-4" /> Send reminders
            </button>
          )}
          <Link href="/sales/invoices/create" className="px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 flex items-center gap-1">
            <Plus className="w-4 h-4" /> New invoice
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {stats.map((s) => (
          <div key={s.label} className="bg-white rounded-lg border border-gray-200 p-3">
            <p className="text-sm text-gray-600">{s.label}</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{s.value}</p>
            <p className="text-xs text-gray-500 mt-1">{s.hint}</p>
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
        <div className="p-3 border-b">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search invoice number or customer"
              className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>
        </div>
        {loading ? (
          <p className="p-6 text-sm text-gray-600">Loading invoices…</p>
        ) : !visible.length ? (
          <p className="p-6 text-sm text-gray-600 text-center">{emptyText}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-gray-600 text-xs uppercase">
                <tr>
                  <th className="text-left px-3 py-2">Invoice</th>
                  <th className="text-left px-3 py-2">Customer</th>
                  <th className="text-left px-3 py-2">Date</th>
                  <th className="text-left px-3 py-2">Due</th>
                  <th className="text-right px-3 py-2">Total</th>
                  <th className="text-right px-3 py-2">{bucket === 'paid' ? 'Paid' : 'Outstanding'}</th>
                  <th className="text-left px-3 py-2">Status</th>
                  <th className="text-right px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {visible.map((inv) => {
                  const s = STEP[inv.status];
                  const busy = busyId === inv.id;
                  return (
                    <tr key={inv.id} className="hover:bg-gray-50">
                      <td className="px-3 py-2 font-medium">
                        <Link href={`/sales/invoices/${inv.id}`} className="text-blue-700 hover:underline">{inv.invoiceNumber}</Link>
                      </td>
                      <td className="px-3 py-2">{inv.partyName}</td>
                      <td className="px-3 py-2">{dayOf(inv.invoiceDate)}</td>
                      <td className="px-3 py-2">
                        <div>{dayOf(inv.dueDate)}</div>
                        {dueBadge(inv)}
                      </td>
                      <td className="px-3 py-2 text-right">{money(inv.totalAmount, inv.currency)}</td>
                      <td className="px-3 py-2 text-right font-medium">
                        {money(bucket === 'paid' ? inv.amountPaid : inv.amountDue, inv.currency)}
                      </td>
                      <td className="px-3 py-2"><span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-xs">{inv.statusLabel || inv.status}</span></td>
                      <td className="px-3 py-2">
                        <div className="flex justify-end gap-1 flex-wrap">
                          {s && (
                            <button onClick={() => step(inv)} disabled={busy} className={`${btn} bg-blue-600 text-white hover:bg-blue-700`}>
                              {busy ? '…' : s.label}
                            </button>
                          )}
                          {canRemind(inv) && (
                            <button onClick={() => setDialog({ kind: 'pay', inv })} className={`${btn} bg-green-600 text-white hover:bg-green-700`}>
                              Record payment
                            </button>
                          )}
                          {inv.isPosted && (
                            <button onClick={() => setDialog({ kind: 'send', inv })} className={`${btn} bg-gray-100 text-gray-800 hover:bg-gray-200`}>
                              {canRemind(inv) ? 'Remind' : 'Email'}
                            </button>
                          )}
                          {bucket !== 'paid' && inv.amountPaid <= 0 && (
                            <button onClick={() => setDialog({ kind: 'void', inv })} className={`${btn} bg-gray-100 text-red-700 hover:bg-red-50`}>
                              {inv.isPosted ? 'Void' : 'Cancel'}
                            </button>
                          )}
                          <Link href={`/sales/invoices/${inv.id}`} className={`${btn} bg-gray-100 text-gray-800 hover:bg-gray-200`}>
                            View
                          </Link>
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

      <RecordPaymentModal
        isOpen={dialog?.kind === 'pay'}
        invoice={dialog && dialog.kind === 'pay' ? dialog.inv : null}
        onClose={() => setDialog(null)}
        onRecorded={(no) => {
          setNotice(`Receipt ${no} saved as a draft. Approve and post it in Finance > Payments to settle the invoice.`);
          load();
        }}
      />
      <SendInvoiceModal
        isOpen={dialog?.kind === 'send'}
        invoice={dialog && dialog.kind === 'send' ? dialog.inv : null}
        defaultTo={dialog && dialog.kind === 'send' ? dialog.inv.customerEmail : undefined}
        onClose={() => setDialog(null)}
        onSent={(n) => setNotice(`Queued ${n} email${n === 1 ? '' : 's'}.`)}
      />
      <VoidInvoiceModal
        isOpen={dialog?.kind === 'void'}
        invoice={dialog && dialog.kind === 'void' ? dialog.inv : null}
        onClose={() => setDialog(null)}
        onVoided={(inv) => {
          setNotice(`${inv.invoiceNumber}: ${inv.statusLabel || inv.status}`);
          load();
        }}
      />
      {dialog?.kind === 'bulk' && (
        <Shell
          title="Send payment reminders"
          subtitle={`${withEmail.length} posted, unpaid invoice${withEmail.length === 1 ? '' : 's'} on this page`}
          onClose={() => setDialog(null)}
          onSubmit={sendBulk}
          submitLabel={`Email ${withEmail.length} customer${withEmail.length === 1 ? '' : 's'}`}
          busy={bulkBusy}
          error={bulkError}
        >
          <p className="text-sm text-gray-700">
            Each customer gets one email for each invoice, sent to the email on the customer record, with the amount
            outstanding and the due date.
          </p>
          {remindable.length > withEmail.length && (
            <p className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded p-2 mt-2">
              {remindable.length - withEmail.length} invoice(s) are skipped because the customer has no email on file.
            </p>
          )}
          <ul className="mt-2 max-h-48 overflow-y-auto text-sm divide-y">
            {withEmail.map((i) => (
              <li key={i.id} className="py-1 flex justify-between gap-2">
                <span>{i.invoiceNumber} · {i.partyName}</span>
                <span className="text-gray-600">{money(i.amountDue, i.currency)}</span>
              </li>
            ))}
          </ul>
        </Shell>
      )}
    </div>
  );
}
