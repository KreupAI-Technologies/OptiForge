'use client';

import React, { useEffect, useState } from 'react';
import { Shell } from '@/components/sales/DialogShell';
import apiClient from '@/lib/api-client';
import { customer360Service, CustomerOption } from '@/services/customer-360.service';
import {
  InformationRequest,
  informationRequestService,
  IR_CHANNELS,
  IR_PRIORITIES,
  IR_TYPES,
} from '@/services/information-request.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

interface LeadOption {
  id: string;
  firstName?: string;
  lastName?: string;
  companyName?: string;
}

/** Create or edit an information request from a customer or a lead. */
export function InformationRequestDialog({
  existing,
  presetCustomer,
  onClose,
  onSaved,
}: {
  existing?: InformationRequest;
  presetCustomer?: { id: string; name: string };
  onClose: () => void;
  onSaved: (r: InformationRequest) => void;
}) {
  const [from, setFrom] = useState<'customer' | 'lead'>(existing?.leadId && !existing.customerId ? 'lead' : 'customer');
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [leads, setLeads] = useState<LeadOption[]>([]);
  const [form, setForm] = useState({
    subject: existing?.subject ?? '',
    description: existing?.description ?? '',
    requestType: existing?.requestType ?? 'product_info',
    channel: existing?.channel ?? 'email',
    priority: existing?.priority ?? 'medium',
    customerId: existing?.customerId ?? presetCustomer?.id ?? '',
    leadId: existing?.leadId ?? '',
    contactName: existing?.contactName ?? '',
    contactEmail: existing?.contactEmail ?? '',
    contactPhone: existing?.contactPhone ?? '',
    assignedTo: '',
    dueDate: existing?.dueDate ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  useEffect(() => {
    if (existing || presetCustomer) return;
    customer360Service.customers().then(setCustomers).catch(() => setCustomers([]));
    apiClient
      .get('/crm/leads')
      .then((r) => setLeads(Array.isArray(r.data) ? r.data : r.data?.data ?? r.data?.items ?? []))
      .catch(() => setLeads([]));
  }, [existing, presetCustomer]);

  const submit = async () => {
    if ((form.subject ?? '').trim().length < 3) return setError('Enter a subject');
    setBusy(true);
    setError(null);
    try {
      const common = {
        subject: (form.subject ?? '').trim(),
        description: (form.description ?? '').trim() || undefined,
        requestType: form.requestType,
        channel: form.channel,
        priority: form.priority as any,
        contactName: (form.contactName ?? '').trim() || undefined,
        contactEmail: (form.contactEmail ?? '').trim() || undefined,
        contactPhone: (form.contactPhone ?? '').trim() || undefined,
        dueDate: form.dueDate || undefined,
      };
      const saved = existing
        ? await informationRequestService.update(existing.id, common)
        : await informationRequestService.create({
            ...common,
            customerId: from === 'customer' ? form.customerId || undefined : undefined,
            leadId: from === 'lead' ? form.leadId || undefined : undefined,
            assignedTo: (form.assignedTo ?? '').trim() || undefined,
          });
      onSaved(saved);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title={existing ? `Edit ${existing.requestNumber}` : 'New information request'}
      subtitle={presetCustomer?.name ?? existing?.customerName ?? existing?.leadName ?? undefined}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={existing ? 'Save' : 'Create'}
      busy={busy}
      error={error}
      wide
    >
      {!existing && !presetCustomer && (
        <div className="grid grid-cols-3 gap-3">
          <label className="text-sm">
            From
            <select className={input} value={from} onChange={(e) => setFrom(e.target.value as any)}>
              <option value="customer">Customer</option>
              <option value="lead">Lead</option>
            </select>
          </label>
          {from === 'customer' ? (
            <label className="text-sm col-span-2">
              Customer
              <select className={input} value={form.customerId} onChange={set('customerId')}>
                <option value="">Select a customer…</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.customerName}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label className="text-sm col-span-2">
              Lead
              <select className={input} value={form.leadId} onChange={set('leadId')}>
                <option value="">Select a lead…</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {[l.firstName, l.lastName].filter(Boolean).join(' ')}
                    {l.companyName ? ` (${l.companyName})` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      )}
      <label className="text-sm block">
        Subject
        <input className={input} value={form.subject} onChange={set('subject')} placeholder="What do they want to know?" />
      </label>
      <label className="text-sm block">
        Details
        <textarea className={input} rows={3} value={form.description} onChange={set('description')} />
      </label>
      <div className="grid grid-cols-3 gap-3">
        <label className="text-sm">
          Type
          <select className={input} value={form.requestType} onChange={set('requestType')}>
            {IR_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Received via
          <select className={input} value={form.channel} onChange={set('channel')}>
            {IR_CHANNELS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Priority
          <select className={input} value={form.priority} onChange={set('priority')}>
            {IR_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <label className="text-sm">
          Contact name
          <input className={input} value={form.contactName} onChange={set('contactName')} />
        </label>
        <label className="text-sm">
          Contact email
          <input type="email" className={input} value={form.contactEmail} onChange={set('contactEmail')} />
        </label>
        <label className="text-sm">
          Contact phone
          <input className={input} value={form.contactPhone} onChange={set('contactPhone')} />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {!existing && (
          <label className="text-sm">
            Assign to (optional)
            <input className={input} value={form.assignedTo} onChange={set('assignedTo')} placeholder="User name" />
          </label>
        )}
        <label className="text-sm">
          Due date {existing ? '' : '(blank: by priority)'}
          <input type="date" className={input} value={form.dueDate} onChange={set('dueDate')} />
        </label>
      </div>
    </Shell>
  );
}
