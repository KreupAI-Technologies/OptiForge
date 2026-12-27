'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Copy, Download, Eye, Save, ShoppingCart, Upload, X } from 'lucide-react';
import apiClient from '@/lib/api-client';
import { exportToCsv } from '@/lib/export';
import { quotationService, Quotation } from '@/services/quotation.service';
import { SalesFulfilmentService } from '@/services/sales-fulfilment.service';
import { salesConfigService, ShippingMethodDto } from '@/services/sales-config.service';
import CustomerPicker from '@/components/sales/document/CustomerPicker';
import SalesLinesEditor from '@/components/sales/document/SalesLinesEditor';
import { DocCustomer, useSalesMasters } from '@/components/sales/document/useSalesMasters';
import { DocLine, documentTotals, keptDetails, lineErrors, newLine, parseLinesCsv, SavedLine } from '@/components/sales/document/lines';
import { printSalesDocument } from '@/components/sales/document/print';
import ViewDialog from '@/components/sales/ViewDialog';
import { companyCurrency, currencySign } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart, listStartNumber } from '@/lib/option-lists';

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
const emptyAddress = (): Address => ({ addressLine1: '', city: '', state: '', postalCode: '', country: listStart('countries') });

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
        <DataGrid emptyText={null}>
          <thead>
            <tr className="text-gray-500">
              <th>Quotation</th>
              <th>Customer</th>
              <th className="text-right">Total</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((q) => (
              <tr key={q.id} className="border-t">
                <td>{q.quotationNumber}</td>
                <td>{q.customerName}</td>
                <td className="text-right">{currencySign(q.currency)}{money(Number(q.totalAmount) || 0)}</td>
                <td className="text-right">
                  <Button size="sm" type="button" disabled={busy !== null} onClick={() => convert(q)}>
                    {busy === q.id ? 'Creating…' : 'Create order'}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      )}
    </ViewDialog>
  );
}

/** A sales order as the API returns it, for editing a draft. */
export interface DraftOrder {
  id: string;
  orderNumber: string;
  status: string;
  customerId: string;
  customerName: string;
  contactPerson?: string;
  contactEmail?: string;
  contactPhone?: string;
  orderDate?: string;
  requestedDeliveryDate?: string;
  poNumber?: string;
  paymentTerms?: string;
  deliveryTerms?: string;
  shippingMethod?: string;
  priority?: 'normal' | 'high' | 'urgent';
  shippingAddress?: Partial<Address>;
  billingAddress?: Partial<Address>;
  specialInstructions?: string;
  customerNotes?: string;
  currency?: string;
  items?: Array<SavedLine & {
    itemName?: string;
    description?: string;
    quantity: number | string;
    unit?: string;
    unitPrice: number | string;
    discount?: number | string;
    discountType?: string;
    taxRate?: number | string;
  }>;
}

const toAddress = (a?: Partial<Address>): Address => ({
  addressLine1: a?.addressLine1 ?? '',
  city: a?.city ?? '',
  state: a?.state ?? '',
  postalCode: a?.postalCode ?? '',
  country: a?.country || listStart('countries'),
});

/** Prices already on the order are the agreed ones: pricing leaves them alone. */
const toLines = (order: DraftOrder): DocLine[] => {
  const lines = (order.items ?? []).map((it) => {
    const gross = (Number(it.quantity) || 0) * (Number(it.unitPrice) || 0);
    const discount = Number(it.discount) || 0;
    const isAmount = !!it.discountType && it.discountType !== 'percentage';
    return {
      ...newLine(Number(it.taxRate) || 0),
      productCode: it.itemCode ?? '',
      productName: it.itemName ?? '',
      description: it.description ?? '',
      quantity: Number(it.quantity) || 0,
      unit: it.unit || listStart('units'),
      unitPrice: Number(it.unitPrice) || 0,
      discountPercent: isAmount ? (gross > 0 ? (discount / gross) * 100 : 0) : discount,
      manual: true,
      saved: it,
    };
  });
  return lines.length ? lines : [newLine()];
};

/** The form for a new sales order, or for a saved draft when `order` is given. */
export default function SalesOrderForm({ order }: { order?: DraftOrder }) {
  const router = useRouter();
  const masters = useSalesMasters();
  const [shippingMethods, setShippingMethods] = useState<ShippingMethodDto[]>([]);
  const [customer, setCustomer] = useState<DocCustomer | null>(
    order
      ? {
          id: order.customerId,
          name: order.customerName,
          contactPerson: order.contactPerson ?? '',
          email: order.contactEmail ?? '',
          phone: order.contactPhone ?? '',
          location: order.shippingAddress?.city ?? '',
          region: order.shippingAddress?.state ?? '',
          paymentTerms: order.paymentTerms ?? '',
          salesBlock: false,
        }
      : null,
  );
  const [contactPerson, setContactPerson] = useState(order?.contactPerson ?? '');
  const [orderDate, setOrderDate] = useState(order?.orderDate?.slice(0, 10) || today());
  const [deliveryDate, setDeliveryDate] = useState(order ? (order.requestedDeliveryDate?.slice(0, 10) ?? '') : inDays(15));
  const [poNumber, setPoNumber] = useState(order?.poNumber ?? '');
  const [paymentTerms, setPaymentTerms] = useState(order?.paymentTerms ?? '');
  const [deliveryTerms, setDeliveryTerms] = useState(order?.deliveryTerms ?? '');
  const [shippingMethod, setShippingMethod] = useState(order?.shippingMethod ?? '');
  const [priority, setPriority] = useState<'normal' | 'high' | 'urgent'>(() => order?.priority ?? listStart('inventory_kitting_orders_priority'));
  const [shipTo, setShipTo] = useState<Address>(() => toAddress(order?.shippingAddress));
  const [billSame, setBillSame] = useState(
    !order || JSON.stringify(toAddress(order.billingAddress)) === JSON.stringify(toAddress(order.shippingAddress)),
  );
  const [billTo, setBillTo] = useState<Address>(() => toAddress(order?.billingAddress));
  const [notes, setNotes] = useState(order?.specialInstructions ?? '');
  const [terms, setTerms] = useState(order?.customerNotes ?? '');
  const [lines, setLines] = useState<DocLine[]>(() => (order ? toLines(order) : [newLine()]));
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
      const body = {
        customerId: customer!.id,
        customerName: customer!.name,
        contactPerson,
        contactEmail: customer!.email,
        contactPhone: customer!.phone,
        orderDate: new Date(`${orderDate}T00:00:00`).toISOString(),
        requestedDeliveryDate: deliveryDate || undefined,
        poNumber: order ? poNumber.trim() : poNumber.trim() || undefined,
        paymentTerms,
        deliveryTerms,
        shippingMethod: shippingMethod || undefined,
        priority,
        shippingAddress: shipTo,
        billingAddress: billSame ? shipTo : billTo,
        specialInstructions: order ? notes : notes || undefined,
        customerNotes: order ? terms : terms || undefined,
        items: filled.map((l) => ({
          id: '', // new line: the order assigns its own id
          ...keptDetails(l),
          itemId: keptDetails(l).itemId ?? l.productId ?? '',
          itemCode: (l.productCode ?? '').trim(),
          itemName: (l.productName ?? '').trim(),
          description: l.description,
          quantity: Number(l.quantity),
          unit: l.unit || listStart('units'),
          unitPrice: Number(l.unitPrice),
          discount: Number(l.discountPercent) || 0,
          discountType: 'percentage',
          taxRate: Number(l.taxRate) || 0,
          taxAmount: 0,
          lineTotal: 0,
        })),
      };
      const res = order
        ? await apiClient.put(`/sales/orders/${order.id}`, body)
        : await apiClient.post('/sales/orders', body);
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
        currency: order?.currency || companyCurrency(),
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
      const imported = parseLinesCsv(await file.text(), listStartNumber('tax_rate'));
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
      <ListSelect list="countries" className={input} aria-label="Country" value={a.country} onChange={(e) => set({ ...a, country: e.target.value })} />
    </div>
  );

  return (
    <div className="p-3 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="icon" onClick={() => router.back()} aria-label="Back">
          <ArrowLeft />
        </Button>
        <h1 className="text-xl font-semibold text-gray-900 mr-auto">{order ? `Edit sales order ${order.orderNumber}` : 'New sales order'}</h1>
        <Button variant="outline" onClick={preview}>
          <Eye /> Preview
        </Button>
        <Button variant="outline" onClick={() => save('draft')} disabled={saving !== null}>
          <Save /> {saving === 'draft' ? 'Saving…' : 'Save as Draft'}
        </Button>
        <Button onClick={() => save('confirm')} disabled={saving !== null}>
          <ShoppingCart /> {saving === 'confirm' ? 'Confirming…' : 'Confirm Order'}
        </Button>
      </div>

      {(errors.length > 0 || (masters.errors ?? []).length > 0) && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 flex justify-between gap-2">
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

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-2">
        <div className="xl:col-span-2 space-y-3">
          <section className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
               Order details
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
              <label>
                <span className="text-xs text-gray-600">Number</span>
                <input className={`${input} bg-gray-50`} value={order?.orderNumber ?? 'Assigned on save'} readOnly />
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
                <ListSelect list="payment_terms" className={input} value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} />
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
                <ListSelect list="inventory_kitting_orders_priority" className={input} value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)} />
              </label>
            </div>
          </section>

          <section className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
               Customer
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
               Delivery address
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
               Lines
            </h2>
            <SalesLinesEditor
              lines={lines}
              onChange={setLines}
              customer={customer}
              date={orderDate}
              products={masters.products}
              taxRates={masters.taxRates}
              currencySymbol={currencySign(order?.currency)}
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
          <section className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
               Summary
            </h2>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-gray-500">Subtotal</dt><dd>{currencySign(order?.currency)}{money(totals.gross)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Discount</dt><dd className="text-orange-600">-{currencySign(order?.currency)}{money(totals.discount)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Tax</dt><dd>{currencySign(order?.currency)}{money(totals.tax)}</dd></div>
              <div className="flex justify-between border-t pt-2 text-base font-semibold"><dt>Total</dt><dd className="text-blue-700">{currencySign(order?.currency)}{money(totals.total)}</dd></div>
            </dl>
            <p className="text-xs text-gray-500 mt-3">
              Confirming needs the customer&apos;s PO number and a delivery address; the order then waits for approval by another user before production and billing.
            </p>
          </section>

          <section className="bg-white rounded-lg border border-gray-200 p-3 space-y-2">
            <h3 className="text-sm font-semibold text-gray-500">Tools</h3>
            {!order && (
              <button type="button" onClick={() => setFromQuotation(true)} className="w-full flex items-center justify-center gap-2 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-xs">
                <Copy className="w-3.5 h-3.5" /> Copy from Quotation
              </button>
            )}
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
