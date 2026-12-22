'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Building, Calendar, Eye, FileText, Plus, Save, Send, Trash2, X } from 'lucide-react';
import { RFPService } from '@/services/rfp.service';
import CustomerPicker from '@/components/sales/document/CustomerPicker';
import { DocCustomer, useSalesMasters } from '@/components/sales/document/useSalesMasters';

interface ItemRow {
  key: string;
  itemName: string;
  description: string;
  quantity: number;
  unit: string;
  specifications: string;
  estimatedCost?: number;
}

const TYPES = [
  ['new_project', 'New project'],
  ['product', 'Product supply'],
  ['service', 'Service'],
  ['maintenance', 'Maintenance'],
  ['consulting', 'Consulting'],
  ['custom', 'Custom'],
];
const today = () => new Date().toISOString().slice(0, 10);
let seq = 0;
const newItem = (): ItemRow => ({ key: `i${++seq}`, itemName: '', description: '', quantity: 1, unit: 'Nos', specifications: '' });
const esc = (v: unknown) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/**
 * Registers an RFP a customer sent us: what they ask for, by when, and the
 * lines to price. The response (bid) is then prepared, approved and
 * submitted from the RFP's own page.
 */
export default function RegisterCustomerRFPPage() {
  const router = useRouter();
  const masters = useSalesMasters();
  const [customer, setCustomer] = useState<DocCustomer | null>(null);
  const [contactPerson, setContactPerson] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [type, setType] = useState('product');
  const [priority, setPriority] = useState('medium');
  const [issueDate, setIssueDate] = useState(today());
  const [deadline, setDeadline] = useState('');
  const [startDate, setStartDate] = useState('');
  const [completionDate, setCompletionDate] = useState('');
  const [scope, setScope] = useState('');
  const [deliverables, setDeliverables] = useState('');
  const [techSpecs, setTechSpecs] = useState('');
  const [criteria, setCriteria] = useState('');
  const [budget, setBudget] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [salesPerson, setSalesPerson] = useState('');
  const [items, setItems] = useState<ItemRow[]>([newItem()]);
  const [saving, setSaving] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);

  const pickCustomer = (c: DocCustomer | null) => {
    setCustomer(c);
    setContactPerson(c?.contactPerson ?? '');
    setContactEmail(c?.email ?? '');
    setContactPhone(c?.phone ?? '');
  };
  const update = (key: string, patch: Partial<ItemRow>) => setItems((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const list = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
  const filled = items.filter((i) => (i.itemName ?? '').trim());

  const validate = () => {
    const e: string[] = [];
    if (!customer) e.push('Pick the customer who sent the RFP');
    if (!title.trim()) e.push('Give the RFP title');
    if (!deadline) e.push('Give the submission deadline');
    if (deadline && deadline < issueDate) e.push('The deadline must be on or after the issue date');
    if (completionDate && startDate && completionDate < startDate) e.push('Completion must be on or after the start');
    if (!scope.trim()) e.push('Describe the project scope');
    if (!filled.length) e.push('Add at least one line the customer asks for');
    filled.forEach((i, n) => {
      if (!(i.quantity > 0)) e.push(`Line ${n + 1}: quantity must be above zero`);
    });
    if (contactEmail && !/^\S+@\S+\.\S+$/.test(contactEmail)) e.push('The contact email is not valid');
    return e;
  };

  const save = async (status: 'draft' | 'in_progress') => {
    const e = validate();
    setErrors(e);
    if (e.length) return;
    setSaving(status);
    try {
      const rfp = await RFPService.createRFP({
        title: title.trim(),
        description: description.trim() || title.trim(),
        type,
        priority,
        status,
        customerId: customer!.id,
        customerName: customer!.name,
        contactPerson: contactPerson || undefined,
        contactEmail: contactEmail || undefined,
        contactPhone: contactPhone || undefined,
        issueDate,
        submissionDeadline: deadline,
        expectedStartDate: startDate || undefined,
        expectedCompletionDate: completionDate || undefined,
        projectScope: scope.trim(),
        deliverables: list(deliverables),
        technicalSpecifications: techSpecs || undefined,
        evaluationCriteria: list(criteria),
        estimatedBudget: budget ? Number(budget) : undefined,
        currency: 'INR',
        paymentTerms: paymentTerms || undefined,
        salesPerson: salesPerson || undefined,
        items: filled.map((i) => ({
          itemName: (i.itemName ?? '').trim(),
          description: (i.description ?? '').trim() || (i.itemName ?? '').trim(),
          quantity: Number(i.quantity),
          unit: i.unit || 'Nos',
          specifications: i.specifications || undefined,
          estimatedCost: i.estimatedCost,
        })),
      } as any);
      router.push(`/sales/rfp/view/${rfp.id}`);
    } catch (err) {
      setErrors([err instanceof Error ? err.message : 'Could not save the RFP']);
      setSaving(null);
    }
  };

  const preview = () => {
    const w = window.open('', '_blank', 'width=900,height=1100');
    if (!w) {
      setErrors(['The browser blocked the preview window; allow pop-ups for this site']);
      return;
    }
    w.document.write(`<!doctype html><html><head><title>RFP ${esc(title)}</title><style>body{font-family:Arial;font-size:12px;margin:32px}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #ddd;padding:6px;text-align:left}pre{white-space:pre-wrap;font-family:inherit}</style></head><body>
<h1>${esc(title || 'Untitled RFP')}</h1><p><b>${esc(customer?.name ?? '(no customer)')}</b> ${esc(contactPerson)} ${esc(contactEmail)}</p>
<p>Issued ${esc(issueDate)} · Response due ${esc(deadline)} · ${esc(TYPES.find((t) => t[0] === type)?.[1])} · Priority ${esc(priority)}</p>
<h3>Scope</h3><pre>${esc(scope)}</pre>${deliverables ? `<h3>Deliverables</h3><pre>${esc(deliverables)}</pre>` : ''}
<h3>Lines</h3><table><tr><th>Item</th><th>Qty</th><th>Specifications</th></tr>${filled
      .map((i) => `<tr><td>${esc(i.itemName)}<br><small>${esc(i.description)}</small></td><td>${esc(i.quantity)} ${esc(i.unit)}</td><td>${esc(i.specifications)}</td></tr>`)
      .join('')}</table>${techSpecs ? `<h3>Technical specifications</h3><pre>${esc(techSpecs)}</pre>` : ''}${criteria ? `<h3>Evaluation criteria</h3><pre>${esc(criteria)}</pre>` : ''}
</body></html>`);
    w.document.close();
    w.focus();
    w.print();
  };

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';
  return (
    <div className="w-full min-h-screen px-4 py-2 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-gray-700" />
        </button>
        <div className="mr-auto">
          <h1 className="text-xl font-bold text-gray-900">Register customer RFP</h1>
          <p className="text-xs text-gray-500">Record an RFP a customer sent; prepare and submit the bid from its page.</p>
        </div>
        <button onClick={preview} className="px-4 py-2 border border-gray-300 bg-white rounded-lg hover:bg-gray-50 text-sm flex items-center gap-2">
          <Eye className="w-4 h-4" /> Preview
        </button>
        <button onClick={() => save('draft')} disabled={saving !== null} className="px-4 py-2 border border-gray-300 bg-white rounded-lg hover:bg-gray-50 text-sm flex items-center gap-2 disabled:opacity-50">
          <Save className="w-4 h-4" /> {saving === 'draft' ? 'Saving…' : 'Save as Draft'}
        </button>
        <button onClick={() => save('in_progress')} disabled={saving !== null} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm flex items-center gap-2 disabled:opacity-50">
          <Send className="w-4 h-4" /> {saving === 'in_progress' ? 'Saving…' : 'Register & Start Response'}
        </button>
      </div>

      {(errors.length > 0 || (masters.errors ?? []).length > 0) && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex justify-between gap-2">
          <ul className="list-disc pl-4">
            {[...errors, ...masters.errors].map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
          <button onClick={() => setErrors([])} aria-label="Dismiss" className="self-start">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 space-y-3">
          <section className="bg-white rounded-lg border border-gray-200 p-3 space-y-2 text-sm">
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" /> RFP
            </h2>
            <input className={input} placeholder="Title, as the customer gave it" value={title} onChange={(e) => setTitle(e.target.value)} />
            <textarea className={input} rows={2} placeholder="Summary" value={description} onChange={(e) => setDescription(e.target.value)} />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <label>
                <span className="text-xs text-gray-600">Type</span>
                <select className={input} value={type} onChange={(e) => setType(e.target.value)}>
                  {TYPES.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-xs text-gray-600">Priority</span>
                <select className={input} value={priority} onChange={(e) => setPriority(e.target.value)}>
                  {['low', 'medium', 'high', 'urgent'].map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-xs text-gray-600">Issued on</span>
                <input type="date" className={input} value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
              </label>
              <label>
                <span className="text-xs text-gray-600">Response due</span>
                <input type="date" className={input} value={deadline} min={issueDate} onChange={(e) => setDeadline(e.target.value)} />
              </label>
              <label>
                <span className="text-xs text-gray-600">Expected start</span>
                <input type="date" className={input} value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </label>
              <label>
                <span className="text-xs text-gray-600">Expected completion</span>
                <input type="date" className={input} value={completionDate} onChange={(e) => setCompletionDate(e.target.value)} />
              </label>
              <label>
                <span className="text-xs text-gray-600">Customer budget ₹</span>
                <input type="number" min={0} className={input} value={budget} onChange={(e) => setBudget(e.target.value)} />
              </label>
              <label>
                <span className="text-xs text-gray-600">Payment terms asked</span>
                <input className={input} value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} />
              </label>
            </div>
            <textarea className={input} rows={3} placeholder="Project scope" value={scope} onChange={(e) => setScope(e.target.value)} />
            <textarea className={input} rows={2} placeholder="Deliverables, one per line" value={deliverables} onChange={(e) => setDeliverables(e.target.value)} />
          </section>

          <section className="bg-white rounded-lg border border-gray-200 p-3 text-sm">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-semibold text-gray-900">Lines requested</h2>
              <button type="button" onClick={() => setItems((r) => [...r, newItem()])} className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs">
                <Plus className="w-3.5 h-3.5" /> Add line
              </button>
            </div>
            <div className="space-y-2">
              {items.map((i) => (
                <div key={i.key} className="grid grid-cols-12 gap-2 border border-gray-100 rounded-lg p-2">
                  <input className={`${input} col-span-4`} placeholder="Item" value={i.itemName} onChange={(e) => update(i.key, { itemName: e.target.value })} />
                  <input className={`${input} col-span-4`} placeholder="Description" value={i.description} onChange={(e) => update(i.key, { description: e.target.value })} />
                  <input type="number" min={0} className={`${input} col-span-2`} value={i.quantity} onChange={(e) => update(i.key, { quantity: Number(e.target.value) })} aria-label="Quantity" />
                  <input className={`${input} col-span-1`} value={i.unit} onChange={(e) => update(i.key, { unit: e.target.value })} aria-label="Unit" />
                  <button type="button" aria-label="Remove line" disabled={items.length === 1} onClick={() => setItems((r) => r.filter((x) => x.key !== i.key))} className="col-span-1 flex items-center justify-center rounded hover:bg-red-50 disabled:opacity-30">
                    <Trash2 className="w-4 h-4 text-red-500" />
                  </button>
                  <input className={`${input} col-span-12`} placeholder="Specifications" value={i.specifications} onChange={(e) => update(i.key, { specifications: e.target.value })} />
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-lg border border-gray-200 p-3 grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
            <label>
              <span className="font-semibold text-gray-800">Technical specifications</span>
              <textarea className={`${input} mt-1`} rows={4} value={techSpecs} onChange={(e) => setTechSpecs(e.target.value)} />
            </label>
            <label>
              <span className="font-semibold text-gray-800">Evaluation criteria (one per line)</span>
              <textarea className={`${input} mt-1`} rows={4} value={criteria} onChange={(e) => setCriteria(e.target.value)} />
            </label>
          </section>
        </div>

        <div className="space-y-3">
          <section className="bg-white rounded-lg border border-gray-200 p-3 space-y-2 text-sm">
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <Building className="w-4 h-4 text-blue-600" /> Customer
            </h2>
            <CustomerPicker customers={masters.customers} value={customer} onChange={pickCustomer} />
            <input className={input} placeholder="Contact person" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
            <input className={input} placeholder="Contact email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
            <input className={input} placeholder="Contact phone" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
          </section>
          <section className="bg-white rounded-lg border border-gray-200 p-3 space-y-2 text-sm">
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-600" /> Our team
            </h2>
            <input className={input} placeholder="Sales person responsible" value={salesPerson} onChange={(e) => setSalesPerson(e.target.value)} />
            <p className="text-xs text-gray-500">
              {deadline ? `${Math.max(0, Math.ceil((new Date(deadline).getTime() - Date.now()) / 86_400_000))} days to respond.` : 'Set the response deadline.'}
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
