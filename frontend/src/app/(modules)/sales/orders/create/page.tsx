'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Calculator, Copy, Download, Eye, FileText, Package, Save, ShoppingCart, Truck, Upload, User, X } from 'lucide-react';
import apiClient from '@/lib/api-client';
import { exportToCsv } from '@/lib/export';
import { quotationService, Quotation } from '@/services/quotation.service';
import { SalesFulfilmentService } from '@/services/sales-fulfilment.service';
import { salesConfigService, ShippingMethodDto } from '@/services/sales-config.service';
import CustomerPicker from '@/components/sales/document/CustomerPicker';
import SalesLinesEditor from '@/components/sales/document/SalesLinesEditor';
import { DocCustomer, useSalesMasters } from '@/components/sales/document/useSalesMasters';
import { DocLine, documentTotals, lineErrors, newLine, parseLinesCsv } from '@/components/sales/document/lines';
import { printSalesDocument } from '@/components/sales/document/print';
import ViewDialog from '@/components/sales/ViewDialog';

const today = () => new Date().toISOString().slice(0, 10);
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
const money = (v: number) => v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function apiMessage(err: unknown, fallback: string): string {
  const e = err as any;
  const m = e?.response?.data?.message;
  return (Array.isArray(m) ? m.join('; ') : m) || e?.message || fallback;
}

interface Address {
  addressLine1: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}
const emptyAddress = (): Address => ({ addressLine1: '', city: '', state: '', postalCode: '', country: 'India' });

/** Accepted quotations become orders through the quotation's own conversion. */
function FromQuotationDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [rows, setRows] = useState<Quotation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    quotationService
      .getAllQuotations({ status: 'Accepted' })
      .then((r) => setRows(r.data))
      .catch((err) => setError(apiMessage(err, 'Could not load the quotations')));
  }, []);
  const convert = async (q: Quotation) => {
    setBusy(q.id);
    setError(null);
    try {
      const r = await quotationService.convertToOrder(q.id);
      router.push(`/sales/orders/${r.orderId}`);
    } catch (err) {
      setError(apiMessage(err, 'Could not convert the quotation'));
      setBusy(null);
    }
  };
  return (
    <ViewDialog title="Order from an accepted quotation" subtitle="The order takes the quotation's customer, lines and agreed prices" onClose={onClose} wide>
      {error && <p className="text-red-600 mb-2">{error}</p>}
      {!rows ? (
        !error && <p className="text-gray-500">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-gray-500">No accepted quotations are waiting to become orders.</p>
      ) : (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-gray-500">
              <th className="py-1">Quotation</th>
              <th className="py-1">Customer</th>
              <th className="py-1 text-right">Total</th>
              <th className="py-1" />
            </tr>
          </thead>
          <tbody>
            {rows.map((q) => (
              <tr key={q.id} className="border-t">
                <td className="py-1">{q.quotationNumber}</td>
                <td className="py-1">{q.customerName}</td>
                <td className="py-1 text-right">₹{money(Number(q.totalAmount) || 0)}</td>
                <td className="py-1 text-right">
                  <button type="button" disabled={busy !== null} onClick={() => convert(q)} className="px-3 py-1 rounded bg-blue-600 text-white text-xs disabled:opacity-50">
                    {busy === q.id ? 'Creating…' : 'Create order'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </ViewDialog>
  );
}

export default function CreateSalesOrderPage() {
  const router = useRouter();
  const masters = useSalesMasters();
  const [shippingMethods, setShippingMethods] = useState<ShippingMethodDto[]>([]);
  const [customer, setCustomer] = useState<DocCustomer | null>(null);
  const [contactPerson, setContactPerson] = useState('');
  const [orderDate, setOrderDate] = useState(today());
  const [deliveryDate, setDeliveryDate] = useState(inDays(15));
  const [poNumber, setPoNumber] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('');
  const [deliveryTerms, setDeliveryTerms] = useState('');
  const [shippingMethod, setShippingMethod] = useState('');
  const [priority, setPriority] = useState<'normal' | 'high' | 'urgent'>('normal');
  const [shipTo, setShipTo] = useState<Address>(emptyAddress());
  const [billSame, setBillSame] = useState(true);
  const [billTo, setBillTo] = useState<Address>(emptyAddress());
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  const [lines, setLines] = useState<DocLine[]>([newLine()]);
  const [saving, setSaving] = useState<'draft' | 'confirm' | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [fromQuotation, setFromQuotation] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    salesConfigService
      .getShippingMethods()
      .then((rows) => setShippingMethods(rows.filter((r) => r.status === 'active')))
      .catch((err) => setErrors((e) => [...e, `Shipping methods: ${apiMessage(err, 'failed')}`]));
  }, []);

  useEffect(() => {
    if (paymentTerms || !masters.paymentTerms.length) return;
    setPaymentTerms(((masters.paymentTerms ?? []).find((t) => t.isDefault) ?? masters.paymentTerms[0]).name);
  }, [masters.paymentTerms, paymentTerms]);

  // Opened from a customer record with ?customerId=…
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('customerId');
    if (!id || customer) return;
    const c = (masters.customers ?? []).find((x) => x.id === id);
    if (c) pickCustomer(c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [masters.customers]);

  const pickCustomer = (c: DocCustomer | null) => {
    setCustomer(c);
    setContactPerson(c?.contactPerson ?? '');
    if (c?.paymentTerms) setPaymentTerms(c.paymentTerms);
    if (c && !shipTo.addressLine1 && !shipTo.city) setShipTo({ ...emptyAddress(), city: c.location, state: c.region });
  };

  const totals = documentTotals(lines);
  const filled = lines.filter((l) => (l.productName ?? '').trim() || (l.productCode ?? '').trim());

  const validate = (mode: 'draft' | 'confirm'): string[] => {
    const e: string[] = [];
    if (!customer) e.push('Pick the customer');
    if (customer?.salesBlock) e.push(`${customer.name} is blocked for sales`);
    if (deliveryDate && deliveryDate < orderDate) e.push('The requested delivery must be on or after the order date');
    if (mode === 'confirm' && !poNumber.trim()) e.push("Give the customer's PO number to confirm the order");
    if (mode === 'confirm' && !shipTo.addressLine1.trim()) e.push('Give the delivery address to confirm the order');
    return [...e, ...lineErrors(lines)];
  };

  const save = async (mode: 'draft' | 'confirm') => {
    const e = validate(mode);
    setErrors(e);
    if (e.length) return;
    setSaving(mode);
    let id: string;
    let number = '';
    try {
      const res = await apiClient.post('/sales/orders', {
        customerId: customer!.id,
        customerName: customer!.name,
        contactPerson,
        contactEmail: customer!.email,
        contactPhone: customer!.phone,
        orderDate: new Date(`${orderDate}T00:00:00`).toISOString(),
        requestedDeliveryDate: deliveryDate || undefined,
        poNumber: poNumber.trim() || undefined,
        paymentTerms,
        deliveryTerms,
        shippingMethod: shippingMethod || undefined,
        priority,
        shippingAddress: shipTo,
        billingAddress: billSame ? shipTo : billTo,
        specialInstructions: notes || undefined,
        customerNotes: terms || undefined,
        items: filled.map((l) => ({
          id: '', // new line: the order assigns its own id
          itemId: l.productId ?? '',
          itemCode: (l.productCode ?? '').trim(),
          itemName: (l.productName ?? '').trim(),
          description: l.description,
          quantity: Number(l.quantity),
          unit: l.unit || 'Nos',
          unitPrice: Number(l.unitPrice),
          discount: Number(l.discountPercent) || 0,
          discountType: 'percentage',
          taxRate: Number(l.taxRate) || 0,
          taxAmount: 0,
          lineTotal: 0,
        })),
      });
      id = res.data.id;
      number = res.data.orderNumber;
    } catch (err) {
      setErrors([apiMessage(err, 'Could not save the order')]);
      setSaving(null);
      return;
    }
    if (mode === 'confirm') {
      try {
        await SalesFulfilmentService.advance(id, 'confirm', { poNumber: poNumber.trim() });
      } catch (err) {
        setErrors([`Saved as draft ${number} but not confirmed: ${err instanceof Error ? err.message : 'failed'}`]);
        setSaving(null);
        setTimeout(() => router.push(`/sales/orders/${id}`), 2500);
        return;
      }
    }
    router.push(`/sales/orders/${id}`);
  };

  const preview = () => {
    try {
      printSalesDocument({
        title: 'Sales order',
        watermark: 'DRAFT: not yet saved',
        party: customer?.name ?? '(no customer picked)',
        partyLines: [contactPerson, [shipTo.addressLine1, shipTo.city, shipTo.state, shipTo.postalCode].filter(Boolean).join(', ')],
        meta: [
          ['Order date', orderDate],
          ['Customer PO', poNumber],
          ['Requested delivery', deliveryDate],
          ['Payment terms', paymentTerms],
          ['Delivery terms', deliveryTerms],
          ['Shipping', shippingMethod],
          ['Priority', priority],
        ],
        currency: 'INR',
        lines,
        notes,
        terms,
      });
    } catch (err) {
      setErrors([err instanceof Error ? err.message : 'Could not open the preview']);
    }
  };

  const importCsv = async (file: File) => {
    try {
      const imported = parseLinesCsv(await file.text(), 18);
      setLines((cur) => [...cur.filter((l) => (l.productName ?? '').trim() || (l.productCode ?? '').trim()), ...imported]);
      setErrors([]);
    } catch (err) {
      setErrors([`Import: ${err instanceof Error ? err.message : 'could not read the file'}`]);
    }
  };

  const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';
  const addressFields = (a: Address, set: (a: Address) => void) => (
    <div className="grid grid-cols-2 gap-2">
      <input className={`${input} col-span-2`} placeholder="Address" value={a.addressLine1} onChange={(e) => set({ ...a, addressLine1: e.target.value })} />
      <input className={input} placeholder="City" value={a.city} onChange={(e) => set({ ...a, city: e.target.value })} />
      <input className={input} placeholder="State" value={a.state} onChange={(e) => set({ ...a, state: e.target.value })} />
      <input className={input} placeholder="PIN code" value={a.postalCode} onChange={(e) => set({ ...a, postalCode: e.target.value })} />
      <input className={input} placeholder="Country" value={a.country} onChange={(e) => set({ ...a, country: e.target.value })} />
    </div>
  );

  return (
    <div className="w-full h-full px-4 py-2 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-gray-700" />
        </button>
        <h1 className="text-xl font-bold text-gray-900 mr-auto">New sales order</h1>
        <button onClick={preview} className="flex items-center gap-2 px-4 py-2 border border-gray-300 bg-white rounded-lg hover:bg-gray-50 text-sm">
          <Eye className="w-4 h-4" /> Preview
        </button>
        <button onClick={() => save('draft')} disabled={saving !== null} className="flex items-center gap-2 px-4 py-2 border border-gray-300 bg-white rounded-lg hover:bg-gray-50 text-sm disabled:opacity-50">
          <Save className="w-4 h-4" /> {saving === 'draft' ? 'Saving…' : 'Save as Draft'}
        </button>
        <button onClick={() => save('confirm')} disabled={saving !== null} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm disabled:opacity-50">
          <ShoppingCart className="w-4 h-4" /> {saving === 'confirm' ? 'Confirming…' : 'Confirm Order'}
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

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        <div className="xl:col-span-2 space-y-3">
          <section className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" /> Order details
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
              <label>
                <span className="text-xs text-gray-600">Number</span>
                <input className={`${input} bg-gray-50`} value="Assigned on save" readOnly />
              </label>
              <label>
                <span className="text-xs text-gray-600">Order date</span>
                <input type="date" className={input} value={orderDate} onChange={(e) => setOrderDate(e.target.value)} />
              </label>
              <label>
                <span className="text-xs text-gray-600">Requested delivery</span>
                <input type="date" className={input} value={deliveryDate} min={orderDate} onChange={(e) => setDeliveryDate(e.target.value)} />
              </label>
              <label>
                <span className="text-xs text-gray-600">Customer PO number</span>
                <input className={input} value={poNumber} placeholder="Needed to confirm" onChange={(e) => setPoNumber(e.target.value)} />
              </label>
              <label>
                <span className="text-xs text-gray-600">Payment terms</span>
                <select className={input} value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)}>
                  {paymentTerms && !masters.paymentTerms.some((t) => t.name === paymentTerms) && <option>{paymentTerms}</option>}
                  {(masters.paymentTerms ?? []).map((t) => (
                    <option key={t.id} value={t.name}>
                      {t.name}
                      {t.isDefault ? ' (default)' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-xs text-gray-600">Delivery terms</span>
                <input className={input} value={deliveryTerms} placeholder="DAP site" onChange={(e) => setDeliveryTerms(e.target.value)} />
              </label>
              <label>
                <span className="text-xs text-gray-600">Shipping method</span>
                <select className={input} value={shippingMethod} onChange={(e) => setShippingMethod(e.target.value)}>
                  <option value="">—</option>
                  {shippingMethods.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.name}
                      {m.carrier ? ` (${m.carrier})` : ''}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span className="text-xs text-gray-600">Priority</span>
                <select className={input} value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>
            </div>
          </section>

          <section className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
              <User className="w-4 h-4 text-blue-600" /> Customer
            </h2>
            <CustomerPicker customers={masters.customers} value={customer} onChange={pickCustomer} />
            {customer && (
              <label className="block mt-2 text-sm">
                <span className="text-xs text-gray-600">Contact person</span>
                <input className={input} value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
              </label>
            )}
          </section>

          <section className="bg-white rounded-lg border border-gray-200 p-3 text-sm">
            <h2 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
              <Truck className="w-4 h-4 text-blue-600" /> Delivery address
            </h2>
            {addressFields(shipTo, setShipTo)}
            <label className="flex items-center gap-2 mt-2">
              <input type="checkbox" checked={billSame} onChange={(e) => setBillSame(e.target.checked)} />
              <span>Bill to the same address</span>
            </label>
            {!billSame && <div className="mt-2">{addressFields(billTo, setBillTo)}</div>}
          </section>

          <section className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-600" /> Lines
            </h2>
            <SalesLinesEditor
              lines={lines}
              onChange={setLines}
              customer={customer}
              date={orderDate}
              products={masters.products}
              taxRates={masters.taxRates}
              currencySymbol="₹"
            />
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="bg-white rounded-lg border border-gray-200 p-3 text-sm">
              <span className="font-semibold text-gray-800">Special instructions</span>
              <textarea rows={4} className={`${input} mt-1`} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
            <label className="bg-white rounded-lg border border-gray-200 p-3 text-sm">
              <span className="font-semibold text-gray-800">Notes to the customer</span>
              <textarea rows={4} className={`${input} mt-1`} value={terms} onChange={(e) => setTerms(e.target.value)} />
            </label>
          </div>
        </div>

        <div className="space-y-3">
          <section className="bg-white rounded-lg border border-gray-200 p-4">
            <h2 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <Calculator className="w-4 h-4 text-blue-600" /> Summary
            </h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-gray-500">Subtotal</dt><dd>₹{money(totals.gross)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Discount</dt><dd className="text-orange-600">-₹{money(totals.discount)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Tax</dt><dd>₹{money(totals.tax)}</dd></div>
              <div className="flex justify-between border-t pt-2 text-base font-bold"><dt>Total</dt><dd className="text-blue-700">₹{money(totals.total)}</dd></div>
            </dl>
            <p className="text-xs text-gray-500 mt-3">
              Confirming needs the customer&apos;s PO number and a delivery address; the order then waits for approval by another user before production and billing.
            </p>
          </section>

          <section className="bg-white rounded-lg border border-gray-200 p-3 space-y-2">
            <h3 className="text-xs font-bold text-gray-500 uppercase">Tools</h3>
            <button type="button" onClick={() => setFromQuotation(true)} className="w-full flex items-center justify-center gap-2 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-xs">
              <Copy className="w-3.5 h-3.5" /> Copy from Quotation
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importCsv(f);
                e.target.value = '';
              }}
            />
            <button type="button" onClick={() => fileRef.current?.click()} className="w-full flex items-center justify-center gap-2 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-xs" title="CSV with columns code, name, quantity, price, discount, tax">
              <Upload className="w-3.5 h-3.5" /> Import Items (CSV)
            </button>
            <button
              type="button"
              disabled={filled.length === 0}
              onClick={() =>
                exportToCsv(`order-draft-${orderDate}`, filled, [
                  { key: 'productCode', label: 'code' },
                  { key: 'productName', label: 'name' },
                  { key: 'description', label: 'description' },
                  { key: 'quantity', label: 'quantity' },
                  { key: 'unit', label: 'unit' },
                  { key: 'unitPrice', label: 'price' },
                  { key: 'discountPercent', label: 'discount' },
                  { key: 'taxRate', label: 'tax' },
                ])
              }
              className="w-full flex items-center justify-center gap-2 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-xs disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" /> Export Items (CSV)
            </button>
          </section>
        </div>
      </div>
      {fromQuotation && <FromQuotationDialog onClose={() => setFromQuotation(false)} />}
    </div>
  );
}
