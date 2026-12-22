'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { customer360Service, CustomerOption } from '@/services/customer-360.service';
import { afterSalesRequests, ServiceRequest } from '@/services/after-sales-requests.service';
import {
  FIELD_JOB_TYPES,
  FIELD_PRIORITIES,
  FieldJob,
  FieldJobPriority,
  fieldService,
  humanise,
  Technician,
  TIME_SLOTS,
  today,
} from '@/services/field-service.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

/** Book a field visit (for a service request, a CRM customer or a walk-in), or edit a planned one. */
export function FieldJobForm({ existing, presetRequestId }: { existing?: FieldJob; presetRequestId?: string | null }) {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [requests, setRequests] = useState<ServiceRequest[]>([]);
  const [techs, setTechs] = useState<Technician[]>([]);
  const [f, setF] = useState({
    serviceRequestId: presetRequestId ?? '',
    customerId: '',
    customerName: '',
    jobType: existing?.jobType ?? 'repair',
    priority: (existing?.priority ?? 'medium') as FieldJobPriority,
    serviceAddress: existing?.serviceAddress ?? '',
    city: existing?.city ?? '',
    gpsCoordinates: existing?.gpsCoordinates ?? '',
    siteContactPerson: existing?.siteContactPerson ?? '',
    siteContactPhone: existing?.siteContactPhone ?? '',
    productName: existing?.productName ?? '',
    serialNumber: existing?.serialNumber ?? '',
    scheduledDate: existing?.scheduledDate.slice(0, 10) ?? today(),
    scheduledTimeSlot: existing?.scheduledTimeSlot ?? '',
    estimatedDuration: String(existing?.estimatedDuration ?? 120),
    workDescription: existing?.workDescription ?? '',
    isBillable: existing?.isBillable ?? true,
    technicianId: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((x) => ({ ...x, [k]: e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.value }));

  useEffect(() => {
    if (existing) return;
    customer360Service.customers().then(setCustomers).catch(() => setCustomers([]));
    afterSalesRequests.list({ status: 'open,acknowledged,in_progress,on_hold' }).then(setRequests).catch(() => setRequests([]));
    fieldService.technicians().then(setTechs).catch(() => setTechs([]));
  }, [existing]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const opt = (v: string) => v.trim() || undefined;
    const common = {
      jobType: f.jobType,
      priority: f.priority,
      serviceAddress: opt(f.serviceAddress),
      city: opt(f.city),
      gpsCoordinates: opt(f.gpsCoordinates),
      siteContactPerson: opt(f.siteContactPerson),
      siteContactPhone: opt(f.siteContactPhone),
      productName: opt(f.productName),
      serialNumber: opt(f.serialNumber),
      estimatedDuration: Number(f.estimatedDuration) || undefined,
      workDescription: opt(f.workDescription),
      isBillable: f.isBillable,
    };
    if (!existing && !f.serviceRequestId && !f.customerId && !f.customerName.trim()) {
      return setError('Pick the service request or customer, or type the customer name');
    }
    setBusy(true);
    try {
      const saved = existing
        ? await fieldService.update(existing.id, common)
        : await fieldService.create({
            ...common,
            serviceRequestId: f.serviceRequestId || undefined,
            customerId: f.serviceRequestId ? undefined : f.customerId || undefined,
            customerName: f.serviceRequestId || f.customerId ? undefined : (f.customerName ?? '').trim(),
            scheduledDate: f.scheduledDate,
            scheduledTimeSlot: f.scheduledTimeSlot || undefined,
            technicianId: f.technicianId || undefined,
          });
      router.push(`/after-sales-service/field-service/view/${saved.id}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-white rounded-lg border p-4 space-y-4 max-w-4xl">
      <h1 className="text-xl font-semibold">{existing ? `Edit ${existing.jobNumber}` : 'New field service job'}</h1>
      {!existing && (
        <div className="grid md:grid-cols-3 gap-3">
          <label className="text-sm">
            Service request
            <select className={input} value={f.serviceRequestId} onChange={set('serviceRequestId')}>
              <option value="">None (direct visit)</option>
              {requests.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.requestNumber} · {r.customerName} · {r.subject}
                </option>
              ))}
            </select>
          </label>
          {!f.serviceRequestId && (
            <>
              <label className="text-sm">
                Customer
                <select className={input} value={f.customerId} onChange={set('customerId')}>
                  <option value="">Not in CRM</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.customerName}</option>
                  ))}
                </select>
              </label>
              {!f.customerId && (
                <label className="text-sm">
                  Customer name
                  <input className={input} value={f.customerName} onChange={set('customerName')} />
                </label>
              )}
            </>
          )}
        </div>
      )}
      <div className="grid md:grid-cols-3 gap-3">
        <label className="text-sm">
          Job type
          <select className={input} value={f.jobType} onChange={set('jobType')}>
            {FIELD_JOB_TYPES.map((t) => (
              <option key={t} value={t}>{humanise(t)}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Priority
          <select className={input} value={f.priority} onChange={set('priority')}>
            {FIELD_PRIORITIES.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Estimated minutes
          <input type="number" min={15} className={input} value={f.estimatedDuration} onChange={set('estimatedDuration')} />
        </label>
      </div>
      {!existing && (
        <div className="grid md:grid-cols-3 gap-3">
          <label className="text-sm">
            Date
            <input type="date" className={input} value={f.scheduledDate} onChange={set('scheduledDate')} required />
          </label>
          <label className="text-sm">
            Time slot
            <select className={input} value={f.scheduledTimeSlot} onChange={set('scheduledTimeSlot')}>
              <option value="">Any time</option>
              {TIME_SLOTS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Technician (optional)
            <select className={input} value={f.technicianId} onChange={set('technicianId')}>
              <option value="">Assign later</option>
              {techs.map((t) => (
                <option key={t.id} value={t.id}>{t.technicianName}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="grid md:grid-cols-3 gap-3">
        <label className="text-sm md:col-span-2">
          Site address {f.serviceRequestId || f.customerId ? '(blank: from the request / customer)' : ''}
          <input className={input} value={f.serviceAddress} onChange={set('serviceAddress')} />
        </label>
        <label className="text-sm">
          City
          <input className={input} value={f.city} onChange={set('city')} />
        </label>
        <label className="text-sm">
          GPS (lat,lng) for routing
          <input className={input} value={f.gpsCoordinates} onChange={set('gpsCoordinates')} placeholder="9.9312,76.2673" />
        </label>
        <label className="text-sm">
          Site contact
          <input className={input} value={f.siteContactPerson} onChange={set('siteContactPerson')} />
        </label>
        <label className="text-sm">
          Site phone
          <input className={input} value={f.siteContactPhone} onChange={set('siteContactPhone')} />
        </label>
        <label className="text-sm">
          Product
          <input className={input} value={f.productName} onChange={set('productName')} />
        </label>
        <label className="text-sm">
          Serial number
          <input className={input} value={f.serialNumber} onChange={set('serialNumber')} />
        </label>
        <label className="flex items-center gap-2 text-sm mt-6">
          <input type="checkbox" checked={f.isBillable} onChange={set('isBillable')} /> Billable visit
        </label>
      </div>
      <label className="text-sm block">
        Work to do
        <textarea className={input} rows={3} value={f.workDescription} onChange={set('workDescription')} />
      </label>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex gap-2 justify-end">
        <button type="button" onClick={() => router.back()} className="px-4 py-2 text-sm rounded-lg border">Cancel</button>
        <button type="submit" disabled={busy} className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white disabled:opacity-50">
          {busy ? 'Saving…' : existing ? 'Save changes' : 'Book job'}
        </button>
      </div>
    </form>
  );
}
