'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Calculator, Download, Eye, FileText, Package, Save, Send, Upload, User, X } from 'lucide-react';
import { quotationService } from '@/services/quotation.service';
import { exportToCsv } from '@/lib/export';
import CustomerPicker from '@/components/sales/document/CustomerPicker';
import SalesLinesEditor from '@/components/sales/document/SalesLinesEditor';
import { DocCustomer, useSalesMasters } from '@/components/sales/document/useSalesMasters';
import { DocLine, documentTotals, lineErrors, newLine, parseLinesCsv } from '@/components/sales/document/lines';
import { printSalesDocument } from '@/components/sales/document/print';

const CURRENCIES = [
  { code: 'INR', symbol: '₹' },
  { code: 'USD', symbol: '$' },
  { code: 'EUR', symbol: '€' },
  { code: 'GBP', symbol: '£' },
  { code: 'AED', symbol: 'AED ' },
];

const today = () => new Date().toISOString().slice(0, 10);
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
const money = (v: number) => v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function apiMessage(err: unknown, fallback: string): string {
  const e = err as any;
  const m = e?.response?.data?.message;
  return (Array.isArray(m) ? m.join('; ') : m) || e?.message || fallback;
}

export default function CreateQuotationPage() {
  const router = useRouter();
  const masters = useSalesMasters();
  const [customer, setCustomer] = useState<DocCustomer | null>(null);
  const [contactPerson, setContactPerson] = useState('');
  const [quotationDate, setQuotationDate] = useState(today());
  const [validUntil, setValidUntil] = useState(inDays(30));
  const [currency, setCurrency] = useState(CURRENCIES[0]);
  const [exchangeRate, setExchangeRate] = useState(1);
  const [paymentTerms, setPaymentTerms] = useState('');
  const [deliveryTerms, setDeliveryTerms] = useState('');
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  const [template, setTemplate] = useState('');
  const [lines, setLines] = useState<DocLine[]>([newLine()]);
  const [saving, setSaving] = useState<'draft' | 'send' | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  // Default payment terms: the customer's, else the company default.
  useEffect(() => {
    if (paymentTerms || !masters.paymentTerms.length) return;
    const def = (masters.paymentTerms ?? []).find((t) => t.isDefault) ?? masters.paymentTerms[0];
    setPaymentTerms(def.name);
  }, [masters.paymentTerms, paymentTerms]);

  const pickCustomer = (c: DocCustomer | null) => {
    setCustomer(c);
    setContactPerson(c?.contactPerson ?? '');
    if (c?.paymentTerms) setPaymentTerms(c.paymentTerms);
  };

  const totals = documentTotals(lines);
  const filled = lines.filter((l) => (l.productName ?? '').trim() || (l.productCode ?? '').trim());

  const validate = (): string[] => {
    const e: string[] = [];
    if (!customer) e.push('Pick the customer');
    if (customer?.salesBlock) e.push(`${customer.name} is blocked for sales`);
    if (validUntil < quotationDate) e.push('Valid until must be on or after the quotation date');
    if (!(exchangeRate > 0)) e.push('Give the exchange rate');
    return [...e, ...lineErrors(lines)];
  };

  const save = async (mode: 'draft' | 'send') => {
    const e = validate();
    setErrors(e);
    if (e.length) return;
    setSaving(mode);
    let created: { id: string; quotationNumber?: string } | null = null;
    try {
      created = await quotationService.createQuotation({
        customerId: customer!.id,
        customerName: customer!.name,
        quotationDate,
        validUntil,
        status: 'draft',
        currency: currency.code,
        exchangeRate,
        paymentTerms,
        deliveryTerms,
        notes,
        termsAndConditions: terms,
        items: filled.map((l) => ({
          productId: l.productId ?? '',
          productCode: (l.productCode ?? '').trim(),
          productName: (l.productName ?? '').trim(),
          description: l.description,
          quantity: Number(l.quantity),
          unitPrice: Number(l.unitPrice),
          discountPercentage: Number(l.discountPercent) || 0,
          taxRate: Number(l.taxRate) || 0,
        })),
        ...(contactPerson ? { contactPerson } : {}),
      } as any);
    } catch (err) {
      setErrors([apiMessage(err, 'Could not save the quotation')]);
      setSaving(null);
      return;
    }
    if (mode === 'send') {
      try {
        await quotationService.sendQuotation(created!.id);
      } catch (err) {
        // Saved, but not sent: say so and open it so it can be fixed and sent.
        setErrors([`Saved as draft ${created!.quotationNumber ?? ''} but not sent: ${apiMessage(err, 'sending failed')}`]);
        setSaving(null);
        setTimeout(() => router.push(`/sales/quotations/${created!.id}`), 2500);
        return;
      }
    }
    router.push(`/sales/quotations/${created!.id}`);
  };

  const preview = () => {
    try {
      printSalesDocument({
        title: 'Quotation',
        watermark: 'DRAFT: not yet saved',
        party: customer?.name ?? '(no customer picked)',
        partyLines: [contactPerson, customer?.email ?? '', customer?.location ?? ''],
        meta: [
          ['Date', quotationDate],
          ['Valid until', validUntil],
          ['Payment terms', paymentTerms],
          ['Delivery terms', deliveryTerms],
          ['Currency', currency.code],
        ],
        currency: currency.code,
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
  const margin = totals.margin;

  return (
    <div className="w-full h-full px-4 py-2 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-gray-700" />
        </button>
        <h1 className="text-xl font-bold text-gray-900 mr-auto">New quotation</h1>
        <button onClick={preview} className="flex items-center gap-2 px-4 py-2 border border-gray-300 bg-white rounded-lg hover:bg-gray-50 text-sm">
          <Eye className="w-4 h-4" /> Preview
        </button>
        <button onClick={() => save('draft')} disabled={saving !== null} className="flex items-center gap-2 px-4 py-2 border border-gray-300 bg-white rounded-lg hover:bg-gray-50 text-sm disabled:opacity-50">
          <Save className="w-4 h-4" /> {saving === 'draft' ? 'Saving…' : 'Save as Draft'}
        </button>
        <button onClick={() => save('send')} disabled={saving !== null} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm disabled:opacity-50">
          <Send className="w-4 h-4" /> {saving === 'send' ? 'Sending…' : 'Save & Send'}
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
              <FileText className="w-4 h-4 text-blue-600" /> Quotation details
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
              <label>
                <span className="text-xs text-gray-600">Number</span>
                <input className={`${input} bg-gray-50`} value="Assigned on save" readOnly />
              </label>
              <label>
                <span className="text-xs text-gray-600">Date</span>
                <input type="date" className={input} value={quotationDate} onChange={(e) => setQuotationDate(e.target.value)} />
              </label>
              <label>
                <span className="text-xs text-gray-600">Valid until</span>
                <input type="date" className={input} value={validUntil} min={quotationDate} onChange={(e) => setValidUntil(e.target.value)} />
              </label>
              <div className="grid grid-cols-2 gap-1">
                <label>
                  <span className="text-xs text-gray-600">Currency</span>
                  <select
                    className={input}
                    value={currency.code}
                    onChange={(e) => {
                      const c = CURRENCIES.find((x) => x.code === e.target.value)!;
                      setCurrency(c);
                      if (c.code === 'INR') setExchangeRate(1);
                    }}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code}>{c.code}</option>
                    ))}
                  </select>
                </label>
                <label title="Rupees per unit of the quotation currency">
                  <span className="text-xs text-gray-600">Rate</span>
                  <input type="number" min={0} step="any" className={input} value={exchangeRate} disabled={currency.code === 'INR'} onChange={(e) => setExchangeRate(Number(e.target.value))} />
                </label>
              </div>
              <label className="col-span-2">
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
              <label className="col-span-2">
                <span className="text-xs text-gray-600">Delivery terms</span>
                <input className={input} value={deliveryTerms} placeholder="Ex-works, DAP site, …" onChange={(e) => setDeliveryTerms(e.target.value)} />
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
                <span className="text-xs text-gray-600">Attention of</span>
                <input className={input} value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
              </label>
            )}
          </section>

          <section className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-600" /> Lines
            </h2>
            <SalesLinesEditor
              lines={lines}
              onChange={setLines}
              customer={customer}
              date={quotationDate}
              products={masters.products}
              taxRates={masters.taxRates}
              currencySymbol={currency.symbol}
              showMargin
            />
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="bg-white rounded-lg border border-gray-200 p-3 text-sm">
              <span className="font-semibold text-gray-800">Notes</span>
              <textarea rows={4} className={`${input} mt-1`} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
            <label className="bg-white rounded-lg border border-gray-200 p-3 text-sm">
              <span className="font-semibold text-gray-800">Terms and conditions</span>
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
              <div className="flex justify-between"><dt className="text-gray-500">Subtotal</dt><dd>{currency.symbol}{money(totals.gross)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Discount</dt><dd className="text-orange-600">-{currency.symbol}{money(totals.discount)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-500">Tax</dt><dd>{currency.symbol}{money(totals.tax)}</dd></div>
              <div className="flex justify-between border-t pt-2 text-base font-bold"><dt>Total</dt><dd className="text-blue-700">{currency.symbol}{money(totals.total)}</dd></div>
              <div className="flex justify-between border-t pt-2">
                <dt className="text-gray-500">Gross margin</dt>
                <dd className={margin === undefined ? 'text-gray-400' : margin < 15 ? 'text-red-600 font-semibold' : margin < 25 ? 'text-orange-600' : 'text-green-700'}>
                  {margin === undefined ? 'Not all lines have a cost' : `${margin.toFixed(1)}%`}
                </dd>
              </div>
              {margin !== undefined && margin < 15 && (
                <p className="text-xs text-red-600">Below the 15% minimum: the quotation will need approval before it is sent.</p>
              )}
            </dl>
          </section>

          <section className="bg-white rounded-lg border border-gray-200 p-3 space-y-2">
            <h3 className="text-xs font-bold text-gray-500 uppercase">Tools</h3>
            <div className="flex gap-2">
              <select className={`${input} flex-1`} value={template} onChange={(e) => setTemplate(e.target.value)} aria-label="Terms template">
                <option value="">Terms template…</option>
                {(masters.termsTemplates ?? []).map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!template}
                onClick={() => {
                  const t = (masters.termsTemplates ?? []).find((x) => x.id === template);
                  if (t) setTerms((cur) => (cur.trim() ? `${cur.trim()}\n\n${t.content ?? ''}` : t.content ?? ''));
                }}
                className="px-3 py-2 border border-gray-300 rounded-lg text-xs hover:bg-gray-50 disabled:opacity-50"
              >
                Template
              </button>
            </div>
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
              <Upload className="w-3.5 h-3.5" /> Import lines (CSV)
            </button>
            <button
              type="button"
              disabled={filled.length === 0}
              onClick={() =>
                exportToCsv(`quotation-draft-${quotationDate}`, filled, [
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
              <Download className="w-3.5 h-3.5" /> Download draft lines (CSV)
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}
