'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Edit, Printer, RefreshCw, Send, XCircle } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import { INVOICE_STATUS_LABEL, INVOICE_STATUS_TONE, ServiceInvoice, serviceBilling } from '@/services/service-billing.service';
import { fmtDate, fmtDateTime, fmtMoney, humanise } from '@/services/warranty.service';

/** One service invoice: lines, GST, Finance link and payment status, and its history. */
export function InvoiceDetail({ id }: { id: string }) {
  const [inv, setInv] = useState<ServiceInvoice | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const load = useCallback(() => {
    serviceBilling.get(id).then(setInv).catch((e) => setError(e.message));
  }, [id]);
  useEffect(load, [load]);
  if (!inv) return <p className="p-4 text-gray-500">{error ?? 'Loading…'}</p>;

  const run = async (fn: () => Promise<ServiceInvoice>) => {
    setBusy(true);
    setError(null);
    try {
      setInv(await fn());
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const row = (k: string, v: React.ReactNode) => (
    <div className="flex justify-between gap-3 py-1 text-sm"><span className="text-gray-500">{k}</span><span className="text-right">{v ?? '-'}</span></div>
  );
  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex flex-wrap justify-between gap-3">
        <div>
          <Link href="/after-sales-service/billing" className="text-sm text-blue-600 inline-flex items-center gap-1"><ArrowLeft className="h-4 w-4" /> Billing</Link>
          <h1 className="text-2xl font-bold">{inv.invoiceNumber}</h1>
          <span className={`px-2 py-0.5 rounded text-xs ${INVOICE_STATUS_TONE[inv.status]}`}>{INVOICE_STATUS_LABEL[inv.status]}</span>
          {inv.isOverdue && <span className="ml-2 px-2 py-0.5 rounded text-xs bg-red-100 text-red-700">overdue</span>}
        </div>
        <div className="flex flex-wrap gap-2 items-start">
          {inv.status === 'draft' && (
            <>
              <button disabled={busy} onClick={() => run(() => serviceBilling.post(inv.id))} className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white inline-flex items-center gap-1 disabled:opacity-50"><Send className="h-4 w-4" /> Post to Finance</button>
              <Link href={`/after-sales-service/billing/edit/${inv.id}`} className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1"><Edit className="h-4 w-4" /> Edit</Link>
            </>
          )}
          {['posted', 'partially_paid'].includes(inv.status) && !inv.financeInvoiceId && (
            <span className="inline-flex gap-1">
              <input type="number" min="0.01" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder="Amount received" aria-label="Amount received" className="w-36 px-2 py-2 text-sm border rounded-lg" />
              <button disabled={busy || !(Number(payAmount) > 0)} onClick={() => run(() => serviceBilling.legacyPayment(inv.id, { amount: Number(payAmount) })).then(() => setPayAmount(''))} className="px-3 py-2 text-sm rounded-lg border bg-white disabled:opacity-50">Record payment</button>
            </span>
          )}
          {['posted', 'partially_paid'].includes(inv.status) && !!inv.financeInvoiceId && (
            <button disabled={busy} onClick={() => run(() => serviceBilling.sync(inv.id))} className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1"><RefreshCw className="h-4 w-4" /> Refresh from Finance</button>
          )}
          {['draft', 'posted'].includes(inv.status) && (
            <button onClick={() => setCancelOpen(true)} className="px-3 py-2 text-sm rounded-lg border bg-white text-red-600 inline-flex items-center gap-1"><XCircle className="h-4 w-4" /> Cancel</button>
          )}
          <button onClick={() => window.print()} className="px-3 py-2 text-sm rounded-lg border bg-white inline-flex items-center gap-1"><Printer className="h-4 w-4" /> Print</button>
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="grid md:grid-cols-3 gap-4">
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Bill to</h2>
          {row('Customer', inv.customerName)}
          {row('GSTIN', inv.customerGst)}
          {row('Address', inv.billingAddress)}
          {inv.fieldJobId && row('Field visit', <Link className="text-blue-600" href={`/after-sales-service/field-service/view/${inv.fieldJobId}`}>open</Link>)}
          {inv.contractId && row('Contract', <Link className="text-blue-600" href={`/after-sales-service/service-contracts/view/${inv.contractId}`}>open</Link>)}
        </div>
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Invoice</h2>
          {row('Type', <span className="capitalize">{humanise(inv.invoiceType)}</span>)}
          {row('Date', fmtDate(inv.invoiceDate))}
          {row('Due', fmtDate(inv.dueDate))}
          {row('Terms', inv.paymentTerms)}
          {row('Finance invoice', inv.financeInvoiceNumber)}
          {row('Finance status', inv.financeStatus)}
          {inv.cancellationReason && row('Cancelled', inv.cancellationReason)}
        </div>
        <div className="bg-white border rounded-lg p-4">
          <h2 className="font-semibold mb-2">Amounts</h2>
          {row('Subtotal', fmtMoney(inv.subtotal))}
          {row(`Discount ${Number(inv.discountPercent ?? 0)}%`, fmtMoney(inv.discountAmount))}
          {row('Taxable', fmtMoney(inv.taxableAmount))}
          {Number(inv.igst ?? 0) > 0 ? row(`IGST ${Number(inv.taxRate)}%`, fmtMoney(inv.igst)) : (
            <>
              {row(`CGST ${Number(inv.taxRate) / 2}%`, fmtMoney(inv.cgst))}
              {row(`SGST ${Number(inv.taxRate) / 2}%`, fmtMoney(inv.sgst))}
            </>
          )}
          {row('Round off', fmtMoney(inv.roundOff))}
          {row('Total', <b>{fmtMoney(inv.grandTotal)}</b>)}
          {row('Paid', fmtMoney(inv.amountPaid))}
          {row('Balance', fmtMoney(inv.balanceDue))}
        </div>
      </div>
      <div className="bg-white border rounded-lg">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-600"><tr><th className="px-3 py-2">Line</th><th className="px-3 py-2">Kind</th><th className="px-3 py-2">Qty</th><th className="px-3 py-2">Rate</th><th className="px-3 py-2">Amount</th></tr></thead>
          <tbody>
            {(inv.items ?? []).map((l, i) => (
              <tr key={i} className="border-t"><td className="px-3 py-2">{l.description}{l.partNumber && <span className="text-xs text-gray-500"> ({l.partNumber})</span>}</td><td className="px-3 py-2 capitalize">{l.kind}</td><td className="px-3 py-2">{l.quantity}</td><td className="px-3 py-2">{fmtMoney(l.unitPrice)}</td><td className="px-3 py-2">{fmtMoney(l.amount)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="bg-white border rounded-lg p-4">
        <h2 className="font-semibold mb-2">History</h2>
        <ol className="space-y-1 text-sm">
          {[...inv.timeline].reverse().map((e, i) => (
            <li key={i} className="flex gap-3"><span className="text-gray-500 w-32 shrink-0">{fmtDateTime(e.at)}</span><span className="capitalize w-32 shrink-0">{humanise(e.action)}</span><span>{e.note}</span><span className="ml-auto text-gray-400">{e.by}</span></li>
          ))}
        </ol>
      </div>
      {cancelOpen && (
        <Shell
          title={`Cancel ${inv.invoiceNumber}`}
          subtitle={inv.status === 'posted' ? 'Finance’s draft invoice is cancelled too' : undefined}
          onClose={() => setCancelOpen(false)}
          onSubmit={async () => {
            if (reason.trim().length < 3) return setError('Give the reason');
            await run(() => serviceBilling.cancel(inv.id, reason.trim()));
            setCancelOpen(false);
          }}
          submitLabel="Cancel invoice"
          busy={busy}
          error={error}
        >
          <label className="text-sm block">Reason<textarea className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        </Shell>
      )}
    </div>
  );
}
