'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { customer360Service, CustomerOption } from '@/services/customer-360.service';
import {
  humanise,
  supportDesk,
  Ticket,
  TICKET_CHANNELS,
  TICKET_PRIORITIES,
  TICKET_TYPES,
  TicketPriority,
} from '@/services/support-desk.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';

/** Raise a support ticket, or edit the details of an open one. */
export function TicketForm({ existing, presetCustomerId }: { existing?: Ticket; presetCustomerId?: string | null }) {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [f, setF] = useState({
    customerId: existing?.customerId ?? presetCustomerId ?? '',
    customerName: existing?.customerId ? '' : existing?.customerName ?? '',
    customerEmail: existing?.customerEmail ?? '',
    customerPhone: existing?.customerPhone ?? '',
    companyName: existing?.companyName ?? '',
    priority: (existing?.priority ?? '') as TicketPriority | '',
    channel: existing?.channel ?? 'email',
    ticketType: existing?.ticketType ?? 'question',
    categoryId: existing?.categoryId ?? '',
    subject: existing?.subject ?? '',
    description: existing?.description ?? '',
    tags: existing?.tags?.join(', ') ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => {
    if (!existing) customer360Service.customers().then(setCustomers).catch(() => setCustomers([]));
    supportDesk.categories().then(setCategories).catch(() => setCategories([]));
  }, [existing]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((f.subject ?? '').trim().length < 3) return setError('Enter a short subject');
    if ((f.description ?? '').trim().length < 3) return setError('Describe the problem');
    if (!existing && !f.customerId && !f.customerName.trim()) return setError('Pick the customer or type their name');
    setBusy(true);
    setError(null);
    const opt = (v: string) => v.trim() || undefined;
    const tags = f.tags
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      const common = {
        subject: (f.subject ?? '').trim(),
        description: (f.description ?? '').trim(),
        priority: f.priority || undefined,
        channel: f.channel,
        ticketType: f.ticketType,
        categoryId: f.categoryId || undefined,
        tags,
      };
      const saved = existing
        ? await supportDesk.update(existing.id, common)
        : await supportDesk.create({
            ...common,
            customerId: f.customerId || undefined,
            customerName: f.customerId ? undefined : (f.customerName ?? '').trim(),
            customerEmail: opt(f.customerEmail),
            customerPhone: opt(f.customerPhone),
            companyName: opt(f.companyName),
          });
      router.push(`/support/tickets/view/${saved.id}`);
    } catch (err: any) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="bg-white border rounded-lg p-4 space-y-4 max-w-4xl">
      <h1 className="text-xl font-semibold">{existing ? `Edit ${existing.ticketNumber}` : 'New support ticket'}</h1>
      {!existing && (
        <>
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
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="text-sm">
              Email
              <input type="email" className={input} value={f.customerEmail} onChange={set('customerEmail')} placeholder={f.customerId ? 'From the customer if blank' : ''} />
            </label>
            <label className="text-sm">
              Phone
              <input className={input} value={f.customerPhone} onChange={set('customerPhone')} placeholder={f.customerId ? 'From the customer if blank' : ''} />
            </label>
            <label className="text-sm">
              Organisation
              <input className={input} value={f.companyName} onChange={set('companyName')} />
            </label>
          </div>
        </>
      )}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <label className="text-sm">
          Priority
          <select className={input} value={f.priority} onChange={set('priority')}>
            <option value="">{existing ? 'Unchanged' : "Category's default (else medium)"}</option>
            {TICKET_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {humanise(p)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Category
          <select className={input} value={f.categoryId} onChange={set('categoryId')}>
            <option value="">None</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Type
          <select className={input} value={f.ticketType} onChange={set('ticketType')}>
            {TICKET_TYPES.map((p) => (
              <option key={p} value={p}>
                {humanise(p)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Channel
          <select className={input} value={f.channel} onChange={set('channel')}>
            {TICKET_CHANNELS.map((p) => (
              <option key={p} value={p}>
                {humanise(p)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="text-sm block">
        Subject
        <input className={input} value={f.subject} onChange={set('subject')} />
      </label>
      <label className="text-sm block">
        Description
        <textarea className={input} rows={6} value={f.description} onChange={set('description')} />
      </label>
      <label className="text-sm block">
        Tags (comma separated)
        <input className={input} value={f.tags} onChange={set('tags')} />
      </label>
      {existing && f.priority && f.priority !== existing.priority && (
        <p className="text-xs text-amber-700">Changing the priority recalculates the SLA due times from when the ticket was raised.</p>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex justify-end gap-2">
        <Link href={existing ? `/support/tickets/view/${existing.id}` : '/support/tickets'} className="px-4 py-2 text-sm border rounded-lg">
          Cancel
        </Link>
        <button type="submit" disabled={busy} className="px-4 py-2 text-sm rounded-lg bg-blue-600 text-white disabled:opacity-50">
          {busy ? 'Saving…' : existing ? 'Save' : 'Create ticket'}
        </button>
      </div>
    </form>
  );
}

/** Loads a ticket, then shows the edit form. */
export function TicketEdit({ id }: { id: string }) {
  const [t, setT] = useState<Ticket | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    supportDesk.get(id).then(setT).catch((e) => setError(e.message));
  }, [id]);
  if (!t) return <p className="text-sm text-gray-500">{error ?? 'Loading…'}</p>;
  if (!['new', 'assigned', 'in_progress', 'pending'].includes(t.status)) {
    return <p className="text-sm text-gray-600">{t.ticketNumber} is {(t.status ?? '').replace('_', ' ')} and can no longer be edited.</p>;
  }
  return <TicketForm existing={t} />;
}
