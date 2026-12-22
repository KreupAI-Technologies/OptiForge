'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Trash2 } from 'lucide-react';
import { customer360Service, CustomerOption } from '@/services/customer-360.service';
import { Installation, InstallationInput, installations } from '@/services/installation.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';
type Row = { productName: string; productCode: string; quantity: string; serialNumber: string; warrantyMonths: string };
const blank: Row = { productName: '', productCode: '', quantity: '1', serialNumber: '', warrantyMonths: '' };

/** Register an installation, or edit one that has not started. */
export function InstallationForm({ existing }: { existing?: Installation }) {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [f, setF] = useState({
    customerContact: existing?.customerContact ?? '',
    customerPhone: existing?.customerPhone ?? '',
    customerEmail: existing?.customerEmail ?? '',
    installationAddress: existing?.installationAddress ?? '',
    city: existing?.city ?? '',
    state: existing?.state ?? '',
    pincode: existing?.pincode ?? '',
    siteContactPerson: existing?.siteContactPerson ?? '',
    siteContactPhone: existing?.siteContactPhone ?? '',
    salesOrderNumber: existing?.salesOrderNumber ?? '',
    requestedDate: existing?.requestedDate?.slice(0, 10) ?? '',
    estimatedHours: existing?.estimatedDuration ? String(existing.estimatedDuration / 60) : '',
    remarks: existing?.remarks ?? '',
  });
  const [rows, setRows] = useState<Row[]>(
    existing?.equipmentItems.map((i) => ({
      productName: i.productName,
      productCode: i.productCode ?? '',
      quantity: String(i.quantity),
      serialNumber: i.serialNumber ?? '',
      warrantyMonths: i.warrantyMonths ? String(i.warrantyMonths) : '',
    })) ?? [{ ...blank }],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!existing) customer360Service.customers().then(setCustomers).catch(() => setCustomers([]));
  }, [existing]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  // On an edit a cleared field is sent as null (the API leaves omitted fields unchanged).
  const opt = (v: string) => v.trim() || (existing ? null : undefined);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const equipmentItems = rows
      .filter((r) => (r.productName ?? '').trim())
      .map((r) => ({
        productName: (r.productName ?? '').trim(),
        productCode: opt(r.productCode),
        quantity: Math.max(1, Number(r.quantity) || 1),
        serialNumber: opt(r.serialNumber),
        warrantyMonths: r.warrantyMonths ? Number(r.warrantyMonths) : undefined,
      }));
    if (!equipmentItems.length) return setError('Add at least one unit of equipment');
    const body: InstallationInput = {
      installationAddress: (f.installationAddress ?? '').trim(),
      customerContact: opt(f.customerContact),
      customerPhone: opt(f.customerPhone),
      customerEmail: opt(f.customerEmail),
      city: opt(f.city),
      state: opt(f.state),
      pincode: opt(f.pincode),
      siteContactPerson: opt(f.siteContactPerson),
      siteContactPhone: opt(f.siteContactPhone),
      salesOrderNumber: opt(f.salesOrderNumber),
      requestedDate: opt(f.requestedDate),
      estimatedDuration: f.estimatedHours ? Math.round(Number(f.estimatedHours) * 60) : existing ? null : undefined,
      remarks: opt(f.remarks),
      equipmentItems,
    };
    setBusy(true);
    try {
      const saved = existing
        ? await installations.update(existing.id, body)
        : await installations.create({ ...body, customerId: customerId || undefined, customerName: customerId ? undefined : customerName.trim() });
      router.push(`/after-sales-service/installations/view/${saved.id}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4 max-w-4xl">
      <h1 className="text-2xl font-bold text-gray-900">{existing ? `Edit ${existing.installationNumber}` : 'New installation'}</h1>
      {error && <p className="text-red-600 text-sm">{error}</p>}

      <section className="bg-white rounded-lg border p-4 space-y-3">
        <h2 className="font-semibold">Customer</h2>
        {existing ? (
          <p className="text-sm">{existing.customerName}</p>
        ) : (
          <div className="grid md:grid-cols-2 gap-3">
            <label className="block text-sm">
              Customer
              <select className={input} value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
                <option value="">Not in CRM (enter name)</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.customerName}
                  </option>
                ))}
              </select>
            </label>
            {!customerId && (
              <label className="block text-sm">
                Customer name
                <input className={input} value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
              </label>
            )}
          </div>
        )}
        <div className="grid md:grid-cols-3 gap-3">
          <label className="block text-sm">
            Contact person
            <input className={input} value={f.customerContact} onChange={set('customerContact')} />
          </label>
          <label className="block text-sm">
            Phone
            <input className={input} value={f.customerPhone} onChange={set('customerPhone')} />
          </label>
          <label className="block text-sm">
            Email
            <input type="email" className={input} value={f.customerEmail} onChange={set('customerEmail')} />
          </label>
        </div>
      </section>

      <section className="bg-white rounded-lg border p-4 space-y-3">
        <h2 className="font-semibold">Site</h2>
        <label className="block text-sm">
          Installation address
          <textarea className={input} rows={2} value={f.installationAddress} onChange={set('installationAddress')} required minLength={3} />
        </label>
        <div className="grid md:grid-cols-3 gap-3">
          <label className="block text-sm">
            City
            <input className={input} value={f.city} onChange={set('city')} />
          </label>
          <label className="block text-sm">
            State
            <input className={input} value={f.state} onChange={set('state')} />
          </label>
          <label className="block text-sm">
            PIN code
            <input className={input} value={f.pincode} onChange={set('pincode')} />
          </label>
          <label className="block text-sm">
            Site contact
            <input className={input} value={f.siteContactPerson} onChange={set('siteContactPerson')} />
          </label>
          <label className="block text-sm">
            Site phone
            <input className={input} value={f.siteContactPhone} onChange={set('siteContactPhone')} />
          </label>
          <label className="block text-sm">
            Sales order
            <input className={input} value={f.salesOrderNumber} onChange={set('salesOrderNumber')} />
          </label>
          <label className="block text-sm">
            Requested date
            <input type="date" className={input} value={f.requestedDate} onChange={set('requestedDate')} />
          </label>
          <label className="block text-sm">
            Estimated hours
            <input type="number" min={0.25} step={0.25} className={input} value={f.estimatedHours} onChange={set('estimatedHours')} />
          </label>
        </div>
      </section>

      <section className="bg-white rounded-lg border p-4 space-y-3">
        <div className="flex justify-between items-center">
          <h2 className="font-semibold">Equipment</h2>
          <button type="button" onClick={() => setRows([...rows, { ...blank }])} className="px-2 py-1 text-sm border rounded flex items-center gap-1">
            <Plus className="w-4 h-4" /> Add unit
          </button>
        </div>
        <table className="w-full text-sm">
          <thead className="text-left text-gray-500">
            <tr>
              <th>Product</th>
              <th>Code</th>
              <th className="w-20">Qty</th>
              <th>Serial (optional now)</th>
              <th className="w-28">Warranty months</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => {
              const upd = (k: keyof Row) => (e: React.ChangeEvent<HTMLInputElement>) =>
                setRows(rows.map((x, i) => (i === idx ? { ...x, [k]: e.target.value } : x)));
              return (
                <tr key={idx}>
                  <td className="pr-2 py-1">
                    <input className={input} value={r.productName} onChange={upd('productName')} />
                  </td>
                  <td className="pr-2">
                    <input className={input} value={r.productCode} onChange={upd('productCode')} />
                  </td>
                  <td className="pr-2">
                    <input type="number" min={1} className={input} value={r.quantity} onChange={upd('quantity')} />
                  </td>
                  <td className="pr-2">
                    <input className={input} value={r.serialNumber} onChange={upd('serialNumber')} />
                  </td>
                  <td className="pr-2">
                    <input type="number" min={1} max={240} className={input} value={r.warrantyMonths} onChange={upd('warrantyMonths')} />
                  </td>
                  <td>
                    {rows.length > 1 && (
                      <button type="button" aria-label="Remove unit" onClick={() => setRows(rows.filter((_, i) => i !== idx))} className="text-red-600">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <label className="block text-sm">
        Remarks
        <textarea className={input} rows={2} value={f.remarks} onChange={set('remarks')} />
      </label>

      <div className="flex gap-2">
        <button type="button" onClick={() => router.back()} className="px-4 py-2 border rounded-lg text-sm">
          Back
        </button>
        <button type="submit" disabled={busy} className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm disabled:opacity-50">
          {busy ? 'Saving…' : existing ? 'Save changes' : 'Register installation'}
        </button>
      </div>
    </form>
  );
}
