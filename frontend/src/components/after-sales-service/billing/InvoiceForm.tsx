'use client';

import { Button } from '@/components/ui/button';
import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2 } from 'lucide-react';
import { customer360Service, CustomerOption } from '@/services/customer-360.service';
import { LINE_KINDS, LineKind, ServiceInvoice, serviceBilling } from '@/services/service-billing.service';
import { fmtMoney, humanise } from '@/services/warranty.service';
import { listStart } from '@/lib/option-lists';
import { ListSelect } from '@/components/ui/ListSelect';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';
type Row = { description: string; kind: LineKind; partNumber: string; quantity: string; unitPrice: string };

/** Draft a service invoice by hand, or edit a draft (lines, discount, GST, due date). */
export function InvoiceForm({ existing }: { existing?: ServiceInvoice }) {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [gst, setGst] = useState(existing?.customerGst ?? '');
  const [address, setAddress] = useState(existing?.billingAddress ?? '');
  const [rows, setRows] = useState<Row[]>(
    existing?.items.map((l) => ({ description: l.description, kind: l.kind, partNumber: l.partNumber ?? '', quantity: String(l.quantity), unitPrice: String(l.unitPrice) })) ?? [
      { description: '', kind: 'labor', partNumber: '', quantity: '1', unitPrice: '0' },
    ],
  );
  const [taxRate, setTaxRate] = useState(() => existing ? String(Number(existing.taxRate)) : listStart('tax_rate'));
  const [supply, setSupply] = useState<'intra' | 'inter'>(existing && Number(existing.igst ?? 0) > 0 ? 'inter' : 'intra');
  const [discount, setDiscount] = useState(existing ? String(Number(existing.discountPercent ?? 0)) : '0');
  const [dueDate, setDueDate] = useState(existing?.dueDate?.slice(0, 10) ?? '');
  const [terms, setTerms] = useState(() => existing?.paymentTerms ?? listStart('payment_terms'));
  const [remarks, setRemarks] = useState(existing?.remarks ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const contract = existing?.invoiceType === 'contract';

  useEffect(() => {
    if (!existing) customer360Service.customers().then(setCustomers).catch(() => setCustomers([]));
  }, [existing]);

  const preview = useMemo(() => {
    const sub = rows.reduce((s, r) => s + (Number(r.quantity) || 0) * (Number(r.unitPrice) || 0), 0);
    const taxable = sub * (1 - (Number(discount) || 0) / 100);
    const tax = (taxable * (Number(taxRate) || 0)) / 100;
    return { sub, taxable, tax, total: Math.round(taxable + tax) };
  }, [rows, discount, taxRate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const items = rows
      .filter((r) => (r.description ?? '').trim())
      .map((r) => ({ description: (r.description ?? '').trim(), kind: r.kind, partNumber: (r.partNumber ?? '').trim() || undefined, quantity: Number(r.quantity) || 1, unitPrice: Number(r.unitPrice) || 0 }));
    if (!items.length && !contract) return setError('Add at least one line');
    const pricing = {
      taxRate: Number(taxRate) || 0,
      supply,
      discountPercent: Number(discount) || 0,
      dueDate: dueDate || undefined,
      paymentTerms: terms.trim() || undefined,
      remarks: remarks.trim() || undefined,
    };
    setBusy(true);
    try {
      const saved = existing
        ? await serviceBilling.update(existing.id, { ...pricing, ...(contract ? {} : { items }), customerGst: gst.trim() || undefined, billingAddress: address.trim() || undefined })
        : await serviceBilling.create({
            ...pricing,
            items,
            customerId: customerId || undefined,
            customerName: customerId ? undefined : customerName.trim(),
            customerGst: gst.trim() || undefined,
            billingAddress: address.trim() || undefined,
          });
      router.push(`/after-sales-service/billing/view/${saved.id}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-white border rounded-lg p-3 space-y-3 max-w-4xl">
      <h1 className="text-xl font-semibold">{existing ? `Edit ${existing.invoiceNumber}` : 'New service invoice'}</h1>
      {!existing && (
        <div className="grid md:grid-cols-3 gap-3">
          <label className="text-sm">
            Customer
            <select className={input} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">Not in CRM (cannot be posted to Finance)</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.customerName}</option>)}
            </select>
          </label>
          {!customerId && <label className="text-sm">Customer name<input className={input} value={customerName} onChange={(e) => setCustomerName(e.target.value)} /></label>}
        </div>
      )}
      <div className="grid md:grid-cols-2 gap-3">
        <label className="text-sm">GSTIN<input className={input} value={gst} onChange={(e) => setGst(e.target.value)} /></label>
        <label className="text-sm">Billing address<input className={input} value={address} onChange={(e) => setAddress(e.target.value)} /></label>
      </div>
      {!contract && (
        <div>
          <div className="flex justify-between items-center mb-1">
            <span className="text-sm font-medium">Lines</span>
            <button type="button" onClick={() => setRows((r) => [...r, { description: '', kind: 'parts', partNumber: '', quantity: '1', unitPrice: '0' }])} className="text-xs text-blue-600 inline-flex items-center gap-1"><Plus className="h-3 w-3" /> Add line</button>
          </div>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-12 gap-2 mb-1">
              <select aria-label="Kind" className={`${input} col-span-2`} value={r.kind} onChange={(e) => setRows((a) => a.map((x, j) => (j === i ? { ...x, kind: e.target.value as LineKind } : x)))}>
                {LINE_KINDS.map((k) => <option key={k} value={k}>{humanise(k)}</option>)}
              </select>
              <input className={`${input} col-span-4`} placeholder="Description" value={r.description} onChange={(e) => setRows((a) => a.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
              <input className={`${input} col-span-2`} placeholder="Part no." value={r.partNumber} onChange={(e) => setRows((a) => a.map((x, j) => (j === i ? { ...x, partNumber: e.target.value } : x)))} />
              <input className={`${input} col-span-1`} type="number" placeholder="Qty" value={r.quantity} onChange={(e) => setRows((a) => a.map((x, j) => (j === i ? { ...x, quantity: e.target.value } : x)))} />
              <input className={`${input} col-span-2`} type="number" placeholder="Rate" value={r.unitPrice} onChange={(e) => setRows((a) => a.map((x, j) => (j === i ? { ...x, unitPrice: e.target.value } : x)))} />
              <button type="button" aria-label="Remove line" onClick={() => setRows((a) => a.filter((_, j) => j !== i))} className="text-red-600"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      )}
      <div className="grid md:grid-cols-5 gap-3">
        <label className="text-sm">Discount %<input type="number" className={input} value={discount} onChange={(e) => setDiscount(e.target.value)} disabled={contract} /></label>
        <label className="text-sm">GST %<ListSelect list="tax_rate" className={input} value={taxRate} onChange={(e) => setTaxRate(e.target.value)} /></label>
        <label className="text-sm">
          Supply
          <select className={input} value={supply} onChange={(e) => setSupply(e.target.value as 'intra' | 'inter')}>
            <option value="intra">Same state (CGST + SGST)</option>
            <option value="inter">Other state (IGST)</option>
          </select>
        </label>
        <label className="text-sm">Due date<input type="date" className={input} value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></label>
        <label className="text-sm">Payment terms<ListSelect list="payment_terms" className={input} value={terms} onChange={(e) => setTerms(e.target.value)} /></label>
      </div>
      <label className="text-sm block">Remarks<input className={input} value={remarks} onChange={(e) => setRemarks(e.target.value)} /></label>
      {!contract && (
        <p className="text-sm text-gray-600">
          Subtotal {fmtMoney(preview.sub)} · taxable {fmtMoney(preview.taxable)} · GST {fmtMoney(preview.tax)} · <b>total {fmtMoney(preview.total)}</b>
        </p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="outline" type="button" onClick={() => router.back()}>Cancel</Button>
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : existing ? 'Save' : 'Create draft'}</Button>
      </div>
    </form>
  );
}
