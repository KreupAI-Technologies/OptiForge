'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { customer360Service, CustomerOption } from '@/services/customer-360.service';
import { COVERAGE_HINT, humanise, isoDay, Warranty, WARRANTY_COVERAGE, warrantyService } from '@/services/warranty.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';
const list = (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean);

/** Register a warranty, or edit the terms of one (period and product stay fixed). */
export function WarrantyForm({ existing }: { existing?: Warranty }) {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [f, setF] = useState({
    customerId: '',
    customerName: '',
    customerContact: existing?.customerContact ?? '',
    customerPhone: existing?.customerPhone ?? '',
    customerEmail: existing?.customerEmail ?? '',
    productName: existing?.productName ?? '',
    productCode: existing?.productCode ?? '',
    serialNumber: existing?.serialNumber ?? '',
    purchaseDate: existing?.purchaseDate.slice(0, 10) ?? isoDay(),
    warrantyStartDate: '',
    durationMonths: String(existing?.durationMonths ?? 12),
    coverageType: existing?.coverageType ?? 'comprehensive',
    warrantyTypeName: existing?.warrantyTypeName ?? 'standard',
    maxClaimsAllowed: existing?.maxClaimsAllowed != null ? String(existing.maxClaimsAllowed) : '',
    maxClaimAmount: existing?.maxClaimAmount ?? '',
    purchaseInvoice: existing?.purchaseInvoice ?? '',
    dealerName: existing?.dealerName ?? '',
    exclusions: (existing?.exclusions ?? []).join(', '),
    remarks: existing?.remarks ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => {
    if (!existing) customer360Service.customers().then(setCustomers).catch(() => setCustomers([]));
  }, [existing]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const opt = (v: string) => v.trim() || undefined;
    const num = (v: string) => (v.trim() === '' ? undefined : Number(v));
    setBusy(true);
    try {
      const saved = existing
        ? await warrantyService.update(existing.id, {
            customerContact: opt(f.customerContact),
            customerPhone: opt(f.customerPhone),
            customerEmail: opt(f.customerEmail),
            coverageType: f.coverageType,
            maxClaimsAllowed: num(f.maxClaimsAllowed),
            maxClaimAmount: num(f.maxClaimAmount),
            dealerName: opt(f.dealerName),
            exclusions: list(f.exclusions),
            remarks: opt(f.remarks),
          })
        : await warrantyService.create({
            customerId: f.customerId || undefined,
            customerName: f.customerId ? undefined : (f.customerName ?? '').trim(),
            customerContact: opt(f.customerContact),
            customerPhone: opt(f.customerPhone),
            customerEmail: opt(f.customerEmail),
            productName: (f.productName ?? '').trim(),
            productCode: opt(f.productCode),
            serialNumber: (f.serialNumber ?? '').trim(),
            purchaseDate: f.purchaseDate,
            warrantyStartDate: opt(f.warrantyStartDate),
            durationMonths: Number(f.durationMonths),
            coverageType: f.coverageType,
            warrantyTypeName: f.warrantyTypeName,
            maxClaimsAllowed: num(f.maxClaimsAllowed),
            maxClaimAmount: num(f.maxClaimAmount),
            purchaseInvoice: opt(f.purchaseInvoice),
            dealerName: opt(f.dealerName),
            exclusions: list(f.exclusions),
            remarks: opt(f.remarks),
          });
      router.push(`/after-sales-service/warranties/view/${saved.id}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-white border rounded-lg p-4 space-y-4 max-w-4xl">
      <h1 className="text-xl font-semibold">{existing ? `Edit ${existing.warrantyNumber}` : 'Register warranty'}</h1>
      {!existing && (
        <div className="grid md:grid-cols-3 gap-3">
          <label className="text-sm">
            Customer
            <select className={input} value={f.customerId} onChange={set('customerId')}>
              <option value="">Not in CRM</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.customerName}</option>
              ))}
            </select>
          </label>
          {!f.customerId && <label className="text-sm">Customer name<input className={input} value={f.customerName} onChange={set('customerName')} /></label>}
        </div>
      )}
      <div className="grid md:grid-cols-3 gap-3">
        <label className="text-sm">Contact<input className={input} value={f.customerContact} onChange={set('customerContact')} /></label>
        <label className="text-sm">Phone<input className={input} value={f.customerPhone} onChange={set('customerPhone')} /></label>
        <label className="text-sm">Email<input type="email" className={input} value={f.customerEmail} onChange={set('customerEmail')} /></label>
      </div>
      <div className="grid md:grid-cols-3 gap-3">
        <label className="text-sm">Product<input className={input} value={f.productName} onChange={set('productName')} required disabled={!!existing} /></label>
        <label className="text-sm">Product code<input className={input} value={f.productCode} onChange={set('productCode')} disabled={!!existing} /></label>
        <label className="text-sm">Serial number<input className={input} value={f.serialNumber} onChange={set('serialNumber')} required disabled={!!existing} /></label>
        <label className="text-sm">Purchase date<input type="date" className={input} value={f.purchaseDate} onChange={set('purchaseDate')} required disabled={!!existing} /></label>
        {!existing && <label className="text-sm">Warranty starts (blank: purchase date)<input type="date" className={input} value={f.warrantyStartDate} onChange={set('warrantyStartDate')} /></label>}
        <label className="text-sm">Months<input type="number" min={1} className={input} value={f.durationMonths} onChange={set('durationMonths')} required disabled={!!existing} /></label>
        <label className="text-sm">
          Coverage
          <select className={input} value={f.coverageType} onChange={set('coverageType')}>
            {WARRANTY_COVERAGE.map((c) => (
              <option key={c} value={c}>{humanise(c)} ({COVERAGE_HINT[c]})</option>
            ))}
          </select>
        </label>
        <label className="text-sm">Max claims (blank: no limit)<input type="number" min={1} className={input} value={f.maxClaimsAllowed} onChange={set('maxClaimsAllowed')} /></label>
        <label className="text-sm">Max claim value (blank: no cap)<input type="number" min={0} className={input} value={f.maxClaimAmount} onChange={set('maxClaimAmount')} /></label>
        {!existing && <label className="text-sm">Purchase invoice<input className={input} value={f.purchaseInvoice} onChange={set('purchaseInvoice')} /></label>}
        <label className="text-sm">Dealer<input className={input} value={f.dealerName} onChange={set('dealerName')} /></label>
      </div>
      <label className="text-sm block">Exclusions (comma separated)<input className={input} value={f.exclusions} onChange={set('exclusions')} /></label>
      <label className="text-sm block">Remarks<textarea className={input} rows={2} value={f.remarks} onChange={set('remarks')} /></label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => router.back()} className="px-4 py-2 text-sm rounded-lg border">Cancel</button>
        <button type="submit" disabled={busy} className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white disabled:opacity-50">{busy ? 'Saving…' : existing ? 'Save' : 'Register'}</button>
      </div>
    </form>
  );
}
