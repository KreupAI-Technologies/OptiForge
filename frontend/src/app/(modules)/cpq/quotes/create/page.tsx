'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowLeft, Save, Send, Plus, X, Calculator } from 'lucide-react'
import { cpqQuoteService, QuoteLineInput } from '@/services/cpq/cpq-quote.service'
import { cpqProductService, CPQProduct } from '@/services/cpq/cpq-product.service'
import { crmService } from '@/services/crm.service'
import { errorText } from '@/services/cpq/http'
import { money, inputCls } from '@/components/cpq/CpqUi'

interface Line {
  key: string
  productId?: string
  sku: string
  name: string
  description: string
  quantity: number
  listPrice: number
  costPrice: number
  discountPercentage: number
}

interface CustomerOpt {
  id: string
  name: string
  contact: string
}

const PAYMENT_TERMS = ['Net 15', 'Net 30', 'Net 45', 'Net 60', '50% advance, 50% on delivery', '100% advance']
const DELIVERY_TERMS = ['Ex-Works', 'FOB', 'CIF', 'DAP', 'Delivered to site']

const newLine = (): Line => ({
  key: Math.random().toString(36).slice(2),
  sku: '',
  name: '',
  description: '',
  quantity: 1,
  listPrice: 0,
  costPrice: 0,
  discountPercentage: 0,
})

export default function CPQQuotesCreatePage() {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-gray-500">Loading…</div>}>
      <QuoteEditor />
    </Suspense>
  )
}

function QuoteEditor() {
  const router = useRouter()
  const editId = useSearchParams().get('id')

  const [customers, setCustomers] = useState<CustomerOpt[]>([])
  const [products, setProducts] = useState<CPQProduct[]>([])
  const [form, setForm] = useState({
    customerId: '',
    customerName: '',
    contactName: '',
    name: '',
    currency: 'INR',
    validityDays: 30,
    taxPercentage: 18,
    shippingAmount: 0,
    paymentTerms: 'Net 30',
    deliveryTerms: 'Ex-Works',
    termsAndConditions: '',
    notes: '',
  })
  const [lines, setLines] = useState<Line[]>([newLine()])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(!!editId)

  useEffect(() => {
    crmService.customers
      .getAll()
      .then((res: any[]) =>
        setCustomers(
          (Array.isArray(res) ? res : []).map((c) => ({
            id: String(c?.id ?? ''),
            name: c?.name ?? c?.customerName ?? c?.companyName ?? 'Unnamed customer',
            contact: c?.contactPerson ?? c?.primaryContact ?? '',
          })),
        ),
      )
      .catch((err) => setError(errorText(err, 'Could not load customers')))
    cpqProductService
      .findAllProducts()
      .then((p) => setProducts(Array.isArray(p) ? p : []))
      .catch((err) => setError(errorText(err, 'Could not load products')))
  }, [])

  useEffect(() => {
    if (!editId) return
    Promise.all([cpqQuoteService.findOne(editId), cpqQuoteService.findItems(editId)])
      .then(([q, items]) => {
        if (q.status !== 'Draft') setError(`Quote ${q.quoteNumber} is ${q.status}; only drafts can be edited`)
        setForm({
          customerId: q.customerId,
          customerName: q.customerName ?? '',
          contactName: q.contactName ?? '',
          name: q.name ?? '',
          currency: q.currency || 'INR',
          validityDays: q.validityDays,
          taxPercentage: Number(q.taxPercentage) || 0,
          shippingAmount: Number(q.shippingAmount) || 0,
          paymentTerms: q.paymentTerms ?? '',
          deliveryTerms: q.deliveryTerms ?? '',
          termsAndConditions: q.termsAndConditions ?? '',
          notes: q.notes ?? '',
        })
        setLines(
          items.length
            ? items.map((it) => ({
                key: it.id,
                productId: it.productId,
                sku: it.sku,
                name: it.name,
                description: it.description ?? '',
                quantity: Number(it.quantity),
                listPrice: Number(it.listPrice),
                costPrice: Number(it.costPrice),
                discountPercentage: Number(it.discountPercentage),
              }))
            : [newLine()],
        )
      })
      .catch((err) => setError(errorText(err)))
      .finally(() => setLoading(false))
  }, [editId])

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))
  const setLine = (key: string, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)))

  const pickProduct = (key: string, productId: string) => {
    const p = products.find((x) => x.id === productId)
    if (!p) return setLine(key, { productId: undefined })
    setLine(key, {
      productId: p.id,
      sku: p.sku,
      name: p.name,
      description: p.description ?? '',
      listPrice: Number(p.basePrice) || 0,
      costPrice: Number((p as any).costPrice) || 0,
    })
  }

  const totals = useMemo(() => {
    const gross = lines.reduce((s, l) => s + l.listPrice * l.quantity, 0)
    const discount = lines.reduce((s, l) => s + (l.listPrice * l.quantity * l.discountPercentage) / 100, 0)
    const net = gross - discount
    const tax = (net * form.taxPercentage) / 100
    const cost = lines.reduce((s, l) => s + l.costPrice * l.quantity, 0)
    return { gross, discount, net, tax, total: net + tax + Number(form.shippingAmount || 0), margin: net > 0 && cost > 0 ? ((net - cost) / net) * 100 : null }
  }, [lines, form.taxPercentage, form.shippingAmount])

  const save = async (andSend: boolean) => {
    setError(null)
    if (!form.customerId) return setError('Select a customer')
    const valid = lines.filter((l) => (l.name ?? '').trim() && l.quantity > 0)
    if (!valid.length) return setError('Add at least one line with a name and quantity')
    if (valid.some((l) => !l.sku.trim())) return setError('Every line needs a SKU (pick a product or type one)')
    const items: QuoteLineInput[] = valid.map((l) => ({
      productId: l.productId,
      sku: (l.sku ?? '').trim(),
      name: (l.name ?? '').trim(),
      description: l.description || undefined,
      quantity: l.quantity,
      listPrice: l.listPrice,
      costPrice: l.costPrice,
      discountPercentage: l.discountPercentage,
    }))
    const quote = {
      customerId: form.customerId,
      customerName: form.customerName,
      contactName: form.contactName || undefined,
      name: form.name || undefined,
      currency: form.currency,
      validityDays: Number(form.validityDays) || 30,
      taxPercentage: Number(form.taxPercentage) || 0,
      shippingAmount: Number(form.shippingAmount) || 0,
      paymentTerms: form.paymentTerms,
      deliveryTerms: form.deliveryTerms,
      termsAndConditions: form.termsAndConditions || undefined,
      notes: form.notes || undefined,
    }
    setBusy(true)
    try {
      let id = editId
      if (id) {
        await cpqQuoteService.update(id, quote)
        await cpqQuoteService.replaceItems(id, items)
      } else {
        id = (await cpqQuoteService.create({ quote, items })).id
      }
      if (andSend) {
        try {
          await cpqQuoteService.sendToCustomer(id)
        } catch (err) {
          // Over the approval threshold: route it to approval instead.
          if (/approval/i.test(errorText(err))) await cpqQuoteService.submitForApproval(id)
          else throw err
        }
      }
      router.push(`/cpq/quotes/view/${id}`)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <div className="p-4 text-sm text-gray-500">Loading quote…</div>

  return (
    <div className="w-full h-full px-4 py-2">
      <div className="mb-3 flex justify-between items-center">
        <button
          onClick={() => router.push(editId ? `/cpq/quotes/view/${editId}` : '/cpq/quotes')}
          className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2"
        >
          <ArrowLeft className="h-4 w-4" />
          {editId ? 'Back to quote' : 'Back to Quotes'}
        </button>
        <div className="flex items-center gap-3">
          <button onClick={() => save(false)} disabled={busy} className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2 disabled:opacity-50">
            <Save className="h-4 w-4" />
            Save Draft
          </button>
          <button onClick={() => save(true)} disabled={busy} className="px-4 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 flex items-center gap-2 disabled:opacity-50">
            <Send className="h-4 w-4" />
            Save &amp; Send
          </button>
        </div>
      </div>
      {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 space-y-3">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Customer</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="block text-sm font-medium text-gray-700">
                Customer *
                <select
                  value={form.customerId}
                  onChange={(e) => {
                    const c = customers.find((x) => x.id === e.target.value)
                    setForm((f) => ({ ...f, customerId: e.target.value, customerName: c?.name ?? '', contactName: f.contactName || c?.contact || '' }))
                  }}
                  className={inputCls}
                >
                  <option value="">Select a customer…</option>
                  {form.customerId && !customers.some((c) => c.id === form.customerId) && (
                    <option value={form.customerId}>{form.customerName || form.customerId}</option>
                  )}
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Contact person
                <input value={form.contactName} onChange={(e) => set('contactName', e.target.value)} className={inputCls} />
              </label>
              <label className="block text-sm font-medium text-gray-700 md:col-span-2">
                Quote name / project
                <input value={form.name} onChange={(e) => set('name', e.target.value)} className={inputCls} placeholder="e.g. Hotel kitchen line, phase 1" />
              </label>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold text-gray-900">Line items</h2>
              <button onClick={() => setLines((l) => [...l, newLine()])} className="px-3 py-1.5 text-sm text-blue-600 border border-blue-200 rounded-lg hover:bg-blue-50 flex items-center gap-1">
                <Plus className="h-4 w-4" /> Add line
              </button>
            </div>
            <div className="space-y-3">
              {lines.map((l, i) => (
                <div key={l.key} className="rounded-lg border border-gray-200 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-gray-500">Line {i + 1}</span>
                    <button onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} disabled={lines.length === 1} className="p-1 text-red-600 hover:bg-red-50 rounded disabled:opacity-30" aria-label="Remove line">
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-6 gap-2">
                    <label className="text-xs text-gray-600 col-span-2">
                      Product
                      <select value={l.productId ?? ''} onChange={(e) => pickProduct(l.key, e.target.value)} className={inputCls}>
                        <option value="">Free-text line</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>
                        ))}
                      </select>
                    </label>
                    <label className="text-xs text-gray-600">
                      SKU
                      <input value={l.sku} onChange={(e) => setLine(l.key, { sku: e.target.value })} className={inputCls} />
                    </label>
                    <label className="text-xs text-gray-600 col-span-3">
                      Name
                      <input value={l.name} onChange={(e) => setLine(l.key, { name: e.target.value })} className={inputCls} />
                    </label>
                    <label className="text-xs text-gray-600">
                      Qty
                      <input type="number" min={0} value={l.quantity} onChange={(e) => setLine(l.key, { quantity: Number(e.target.value) })} className={inputCls} />
                    </label>
                    <label className="text-xs text-gray-600">
                      List price
                      <input type="number" min={0} value={l.listPrice} onChange={(e) => setLine(l.key, { listPrice: Number(e.target.value) })} className={inputCls} />
                    </label>
                    <label className="text-xs text-gray-600">
                      Cost
                      <input type="number" min={0} value={l.costPrice} onChange={(e) => setLine(l.key, { costPrice: Number(e.target.value) })} className={inputCls} />
                    </label>
                    <label className="text-xs text-gray-600">
                      Disc %
                      <input type="number" min={0} max={100} value={l.discountPercentage} onChange={(e) => setLine(l.key, { discountPercentage: Number(e.target.value) })} className={inputCls} />
                    </label>
                    <div className="col-span-2 text-right text-sm self-end pb-2">
                      <span className="text-gray-500">Amount </span>
                      <span className="font-semibold">{money(l.listPrice * l.quantity * (1 - l.discountPercentage / 100), form.currency)}</span>
                    </div>
                    <label className="text-xs text-gray-600 col-span-2 md:col-span-6">
                      Description
                      <input value={l.description} onChange={(e) => setLine(l.key, { description: e.target.value })} className={inputCls} />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
            <h2 className="text-lg font-semibold text-gray-900 mb-3">Terms</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label className="block text-sm font-medium text-gray-700">
                Payment terms
                <select value={form.paymentTerms} onChange={(e) => set('paymentTerms', e.target.value)} className={inputCls}>
                  {[...new Set([form.paymentTerms, ...PAYMENT_TERMS].filter(Boolean))].map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Delivery terms
                <select value={form.deliveryTerms} onChange={(e) => set('deliveryTerms', e.target.value)} className={inputCls}>
                  {[...new Set([form.deliveryTerms, ...DELIVERY_TERMS].filter(Boolean))].map((t) => <option key={t}>{t}</option>)}
                </select>
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Valid for (days)
                <input type="number" min={1} value={form.validityDays} onChange={(e) => set('validityDays', Number(e.target.value))} className={inputCls} />
              </label>
              <label className="block text-sm font-medium text-gray-700 md:col-span-3">
                Terms and conditions
                <textarea rows={3} value={form.termsAndConditions} onChange={(e) => set('termsAndConditions', e.target.value)} className={inputCls} />
              </label>
              <label className="block text-sm font-medium text-gray-700 md:col-span-3">
                Notes to the customer
                <textarea rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} className={inputCls} />
              </label>
            </div>
          </div>
        </div>

        <div className="space-y-3">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 sticky top-4">
            <div className="flex items-center gap-2 mb-3">
              <Calculator className="h-5 w-5 text-blue-600" />
              <h2 className="text-lg font-semibold text-gray-900">Summary</h2>
            </div>
            <div className="grid grid-cols-3 gap-2 mb-3">
              <label className="text-xs text-gray-600">
                Currency
                <input value={form.currency} onChange={(e) => set('currency', e.target.value.toUpperCase().slice(0, 3))} className={inputCls} />
              </label>
              <label className="text-xs text-gray-600">
                Tax %
                <input type="number" min={0} value={form.taxPercentage} onChange={(e) => set('taxPercentage', Number(e.target.value))} className={inputCls} />
              </label>
              <label className="text-xs text-gray-600">
                Shipping
                <input type="number" min={0} value={form.shippingAmount} onChange={(e) => set('shippingAmount', Number(e.target.value))} className={inputCls} />
              </label>
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-gray-600">Gross</dt><dd>{money(totals.gross, form.currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-600">Discount</dt><dd className="text-red-600">- {money(totals.discount, form.currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-600">Tax</dt><dd>{money(totals.tax, form.currency)}</dd></div>
              <div className="flex justify-between"><dt className="text-gray-600">Shipping</dt><dd>{money(form.shippingAmount, form.currency)}</dd></div>
              <div className="flex justify-between border-t pt-2 font-semibold text-gray-900"><dt>Total</dt><dd>{money(totals.total, form.currency)}</dd></div>
              {totals.margin != null && (
                <div className="flex justify-between text-xs text-gray-500"><dt>Margin</dt><dd>{Number(totals.margin ?? 0).toFixed(1)}%</dd></div>
              )}
            </dl>
            <p className="mt-3 text-xs text-gray-500">
              Totals are recalculated by the server on save. Quotes over the company&apos;s discount or value thresholds go to approval before they are sent.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
