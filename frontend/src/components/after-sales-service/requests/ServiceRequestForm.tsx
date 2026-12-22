'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { customer360Service, CustomerOption } from '@/services/customer-360.service';
import {
  afterSalesRequests,
  humanise,
  ServiceRequest,
  SR_CHANNELS,
  SR_PRIORITIES,
  SR_TYPES,
  SrPriority,
} from '@/services/after-sales-requests.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

/** Raise a service request, or edit the details of an open one. */
export function ServiceRequestForm({ existing, presetCustomerId }: { existing?: ServiceRequest; presetCustomerId?: string | null }) {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [f, setF] = useState({
    customerId: existing?.customerId ?? presetCustomerId ?? '',
    customerName: existing?.customerId ? '' : existing?.customerName ?? '',
    contactPerson: existing?.customerContact ?? '',
    contactPhone: existing?.customerPhone ?? '',
    contactEmail: existing?.customerEmail ?? '',
    serviceAddress: existing?.serviceAddress ?? '',
    priority: (existing?.priority ?? 'medium') as SrPriority,
    serviceType: existing?.serviceType ?? 'repair',
    channel: existing?.channel ?? 'phone',
    subject: existing?.subject ?? '',
    description: existing?.issueDescription ?? '',
    issueCategory: existing?.issueCategory ?? '',
    productName: existing?.productName ?? '',
    serialNumber: existing?.serialNumber ?? '',
    preferredServiceDate: '',
    billable: existing?.isBillable ?? true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));

  useEffect(() => {
    if (!existing) customer360Service.customers().then(setCustomers).catch(() => setCustomers([]));
  }, [existing]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((f.subject ?? '').trim().length < 3) return setError('Enter a short subject');
    if (!existing && !f.customerId && !f.customerName.trim()) return setError('Pick the customer or type their name');
    setBusy(true);
    setError(null);
    const opt = (v: string) => v.trim() || undefined;
    try {
      const common = {
        contactPerson: opt(f.contactPerson),
        contactPhone: opt(f.contactPhone),
        contactEmail: opt(f.contactEmail),
        serviceAddress: opt(f.serviceAddress),
        priority: f.priority,
        serviceType: f.serviceType,
        channel: f.channel,
        subject: (f.subject ?? '').trim(),
        description: opt(f.description),
        issueCategory: opt(f.issueCategory),
        productName: opt(f.productName),
        serialNumber: opt(f.serialNumber),
        billable: f.billable,
      };
      const saved = existing
        ? await afterSalesRequests.update(existing.id, common)
        : await afterSalesRequests.create({
            ...common,
            customerId: f.customerId || undefined,
            customerName: f.customerId ? undefined : (f.customerName ?? '').trim(),
            preferredServiceDate: f.preferredServiceDate ? new Date(f.preferredServiceDate).toISOString() : undefined,
          });
      router.push(`/after-sales-service/service-requests/view/${saved.id}`);
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-white border rounded-lg p-4 space-y-4 max-w-4xl">
      <h1 className="text-xl font-semibold">{existing ? `Edit ${existing.requestNumber}` : 'New service request'}</h1>
      {!existing && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="text-sm">
            Customer
            <select className={input} value={f.customerId} onChange={set('customerId')}>
              <option value="">Not in CRM (type the name)</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.customerName}
                </option>
              ))}
            </select>
          </label>
          {!f.customerId && (
            <label className="text-sm">
              Customer name
              <input className={input} value={f.customerName} onChange={set('customerName')} />
            </label>
          )}
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <label className="text-sm">
          Contact person
          <input className={input} value={f.contactPerson} onChange={set('contactPerson')} placeholder={existing ? '' : 'From the customer if blank'} />
        </label>
        <label className="text-sm">
          Phone
          <input className={input} value={f.contactPhone} onChange={set('contactPhone')} />
        </label>
        <label className="text-sm">
          Email
          <input type="email" className={input} value={f.contactEmail} onChange={set('contactEmail')} />
        </label>
      </div>
      <label className="text-sm block">
        Service address
        <input className={input} value={f.serviceAddress} onChange={set('serviceAddress')} />
      </label>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <label className="text-sm">
          Priority
          <select className={input} value={f.priority} onChange={set('priority')}>
            {SR_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {humanise(p)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Service type
          <select className={input} value={f.serviceType} onChange={set('serviceType')}>
            {SR_TYPES.map((p) => (
              <option key={p} value={p}>
                {humanise(p)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Received via
          <select className={input} value={f.channel} onChange={set('channel')}>
            {SR_CHANNELS.map((p) => (
              <option key={p} value={p}>
                {humanise(p)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="text-sm block">
        Subject
        <input className={input} value={f.subject} onChange={set('subject')} placeholder="e.g. Combi oven not heating" />
      </label>
      <label className="text-sm block">
        Description
        <textarea className={input} rows={4} value={f.description} onChange={set('description')} />
      </label>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <label className="text-sm">
          Product / equipment
          <input className={input} value={f.productName} onChange={set('productName')} />
        </label>
        <label className="text-sm">
          Serial no.
          <input className={input} value={f.serialNumber} onChange={set('serialNumber')} />
        </label>
        <label className="text-sm">
          Fault category
          <input className={input} value={f.issueCategory} onChange={set('issueCategory')} />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-6">
        {!existing && (
          <label className="text-sm">
            Preferred visit
            <input type="datetime-local" className={input} value={f.preferredServiceDate} onChange={set('preferredServiceDate')} />
          </label>
        )}
        <label className="text-sm flex items-center gap-2 mt-4">
          <input type="checkbox" checked={f.billable} onChange={set('billable')} /> Billable (not covered by warranty or contract)
        </label>
      </div>
      <p className="text-xs text-gray-500">Response and resolution due times are set from the SLA policy for the priority.</p>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={() => router.back()} className="px-4 py-2 text-sm border rounded-lg">
          Cancel
        </button>
        <button type="submit" disabled={busy} className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white disabled:opacity-50">
          {busy ? 'Saving…' : existing ? 'Save changes' : 'Create request'}
        </button>
      </div>
    </form>
  );
}
