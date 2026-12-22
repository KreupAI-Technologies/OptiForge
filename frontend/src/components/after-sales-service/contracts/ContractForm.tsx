'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { customer360Service, CustomerOption } from '@/services/customer-360.service';
import {
  BILLING_FREQUENCIES,
  CONTRACT_COVERAGE,
  CONTRACT_TYPES,
  contractService,
  ServiceContract,
} from '@/services/service-contract.service';
import { humanise, isoDay } from '@/services/warranty.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';
const list = (v: string) => v.split('\n').map((s) => s.trim()).filter(Boolean);

/** Draft a service contract, or edit its terms (the price is fixed once active). */
export function ContractForm({ existing }: { existing?: ServiceContract }) {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const taxPct =
    existing && Number(existing.contractValue) > 0 ? String(Math.round((Number(existing.taxAmount ?? 0) / Number(existing.contractValue)) * 10000) / 100) : '18';
  const [f, setF] = useState({
    customerId: '',
    customerName: '',
    contractType: existing?.contractType?.toLowerCase() ?? 'amc',
    coverageType: existing?.coverageType ?? 'comprehensive',
    startDate: existing?.startDate.slice(0, 10) ?? isoDay(),
    durationMonths: String(existing?.durationMonths ?? 12),
    contractValue: existing?.contractValue ?? '',
    taxPercent: taxPct,
    visitsIncluded: existing?.visitsIncluded != null ? String(existing.visitsIncluded) : '4',
    responseTimeHours: existing?.responseTimeHours != null ? String(existing.responseTimeHours) : '24',
    resolutionTimeHours: existing?.resolutionTimeHours != null ? String(existing.resolutionTimeHours) : '72',
    billingFrequency: existing?.billingFrequency ?? 'upfront',
    paymentTerms: existing?.paymentTerms ?? '',
    inclusions: (existing?.inclusions ?? []).join('\n'),
    exclusions: (existing?.exclusions ?? []).join('\n'),
    termsAndConditions: existing?.termsAndConditions ?? '',
    autoRenewal: existing?.autoRenewal ?? false,
    renewalReminder: existing?.renewalReminder != null ? String(existing.renewalReminder) : '30',
    customerContact: existing?.customerContact ?? '',
    customerPhone: existing?.customerPhone ?? '',
    customerEmail: existing?.customerEmail ?? '',
    billingAddress: existing?.billingAddress ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));
  const priceLocked = !!existing && existing.status !== 'draft';

  useEffect(() => {
    if (!existing) customer360Service.customers().then(setCustomers).catch(() => setCustomers([]));
  }, [existing]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const num = (v: string) => (v.trim() === '' ? undefined : Number(v));
    const opt = (v: string) => v.trim() || undefined;
    const terms = {
      contractType: f.contractType,
      coverageType: f.coverageType,
      visitsIncluded: num(f.visitsIncluded),
      responseTimeHours: num(f.responseTimeHours),
      resolutionTimeHours: num(f.resolutionTimeHours),
      billingFrequency: f.billingFrequency,
      paymentTerms: opt(f.paymentTerms),
      inclusions: list(f.inclusions),
      exclusions: list(f.exclusions),
      termsAndConditions: opt(f.termsAndConditions),
      autoRenewal: f.autoRenewal,
      renewalReminder: num(f.renewalReminder),
      customerContact: opt(f.customerContact),
      customerPhone: opt(f.customerPhone),
      customerEmail: opt(f.customerEmail),
      billingAddress: opt(f.billingAddress),
      ...(priceLocked ? {} : { contractValue: Number(f.contractValue || 0), taxPercent: Number(f.taxPercent || 0) }),
    };
    setBusy(true);
    try {
      const saved = existing
        ? await contractService.update(existing.id, terms)
        : await contractService.create({
            ...terms,
            customerId: f.customerId || undefined,
            customerName: f.customerId ? undefined : (f.customerName ?? '').trim(),
            startDate: f.startDate,
            durationMonths: Number(f.durationMonths),
            contractValue: Number(f.contractValue || 0),
          });
      router.push(`/after-sales-service/service-contracts/view/${saved.id}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-white border rounded-lg p-4 space-y-4 max-w-4xl">
      <h1 className="text-xl font-semibold">{existing ? `Edit ${existing.contractNumber}` : 'New service contract'}</h1>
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
      <div className="grid md:grid-cols-4 gap-3">
        <label className="text-sm">
          Type
          <select className={input} value={f.contractType} onChange={set('contractType')}>
            {CONTRACT_TYPES.map((t) => <option key={t} value={t}>{humanise(t).toUpperCase()}</option>)}
          </select>
        </label>
        <label className="text-sm">
          Coverage
          <select className={input} value={f.coverageType} onChange={set('coverageType')}>
            {CONTRACT_COVERAGE.map((t) => <option key={t} value={t}>{humanise(t)}</option>)}
          </select>
        </label>
        <label className="text-sm">Start<input type="date" className={input} value={f.startDate} onChange={set('startDate')} disabled={!!existing} /></label>
        <label className="text-sm">Months<input type="number" min={1} className={input} value={f.durationMonths} onChange={set('durationMonths')} disabled={!!existing} /></label>
        <label className="text-sm">Value (before tax)<input type="number" min={0} className={input} value={f.contractValue} onChange={set('contractValue')} disabled={priceLocked} /></label>
        <label className="text-sm">Tax %<input type="number" min={0} className={input} value={f.taxPercent} onChange={set('taxPercent')} disabled={priceLocked} /></label>
        <label className="text-sm">
          Billing
          <select className={input} value={f.billingFrequency} onChange={set('billingFrequency')}>
            {BILLING_FREQUENCIES.map((b) => <option key={b} value={b}>{humanise(b)}</option>)}
          </select>
        </label>
        <label className="text-sm">Payment terms<input className={input} value={f.paymentTerms} onChange={set('paymentTerms')} /></label>
        <label className="text-sm">Visits included (blank: unlimited)<input type="number" min={0} className={input} value={f.visitsIncluded} onChange={set('visitsIncluded')} /></label>
        <label className="text-sm">Response (h)<input type="number" min={1} className={input} value={f.responseTimeHours} onChange={set('responseTimeHours')} /></label>
        <label className="text-sm">Resolution (h)<input type="number" min={1} className={input} value={f.resolutionTimeHours} onChange={set('resolutionTimeHours')} /></label>
        <label className="text-sm">Remind days before end<input type="number" min={0} className={input} value={f.renewalReminder} onChange={set('renewalReminder')} /></label>
      </div>
      <div className="grid md:grid-cols-4 gap-3">
        <label className="text-sm">Contact<input className={input} value={f.customerContact} onChange={set('customerContact')} /></label>
        <label className="text-sm">Phone<input className={input} value={f.customerPhone} onChange={set('customerPhone')} /></label>
        <label className="text-sm">Email<input type="email" className={input} value={f.customerEmail} onChange={set('customerEmail')} /></label>
        <label className="text-sm">Billing address<input className={input} value={f.billingAddress} onChange={set('billingAddress')} /></label>
      </div>
      <div className="grid md:grid-cols-2 gap-3">
        <label className="text-sm">Inclusions (one per line)<textarea className={input} rows={4} value={f.inclusions} onChange={set('inclusions')} /></label>
        <label className="text-sm">Exclusions (one per line)<textarea className={input} rows={4} value={f.exclusions} onChange={set('exclusions')} /></label>
      </div>
      <label className="text-sm block">Terms and conditions<textarea className={input} rows={4} value={f.termsAndConditions} onChange={set('termsAndConditions')} /></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.autoRenewal} onChange={set('autoRenewal')} /> Renews automatically</label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => router.back()} className="px-4 py-2 text-sm rounded-lg border">Cancel</button>
        <button type="submit" disabled={busy} className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white disabled:opacity-50">{busy ? 'Saving…' : existing ? 'Save' : 'Create draft'}</button>
      </div>
    </form>
  );
}
