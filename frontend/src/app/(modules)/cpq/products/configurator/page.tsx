'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { AlertCircle, CheckCircle, ChevronLeft, ChevronRight, FileText, Settings } from 'lucide-react'
import { crmService } from '@/services/crm.service'
import {
  cpqProductService,
  CPQProduct,
  ProductConfiguration,
  ProductOption,
  SelectedOption,
} from '@/services/cpq/cpq-product.service'
import { cpqQuoteService } from '@/services/cpq/cpq-quote.service'
import { errorText } from '@/services/cpq/http'
import { money, Notice, NoticeState } from '@/components/cpq/CpqUi'

type Choice = Record<string, unknown> // optionId -> value (true for picked options, text or quantity)

/**
 * Product configurator: pick a configurable product, choose its options
 * group by group, then save the configuration so the server validates it
 * (required groups, configuration rules) and prices it from the option
 * catalogue. A valid configuration becomes a draft quote line.
 */
export default function CPQProductsConfiguratorPage() {
  const router = useRouter()
  const [products, setProducts] = useState<CPQProduct[]>([])
  const [productId, setProductId] = useState('')
  const [options, setOptions] = useState<ProductOption[]>([])
  const [choice, setChoice] = useState<Choice>({})
  const [step, setStep] = useState(0)
  const [config, setConfig] = useState<ProductConfiguration | null>(null)
  const [errors, setErrors] = useState<{ field: string; message: string }[]>([])
  const [customers, setCustomers] = useState<{ id: string; name: string }[]>([])
  const [customerId, setCustomerId] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<NoticeState>(null)

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('productId')
    cpqProductService
      .findAllProducts({ isConfigurable: true, isActive: true })
      .then((list) => {
        setProducts(list)
        setProductId(wanted && list.some((p) => p.id === wanted) ? wanted : list[0]?.id ?? '')
      })
      .catch((err) => setNotice({ kind: 'error', text: errorText(err, 'Could not load products') }))
    crmService.customers
      .getAll()
      .then((res: any[]) =>
        setCustomers((Array.isArray(res) ? res : []).map((c) => ({ id: String(c?.id ?? ''), name: c?.name ?? c?.companyName ?? 'Customer' }))),
      )
      .catch((err) => setNotice({ kind: 'error', text: errorText(err, 'Could not load customers') }))
  }, [])

  useEffect(() => {
    setChoice({})
    setStep(0)
    setConfig(null)
    setErrors([])
    if (!productId) return setOptions([])
    cpqProductService
      .findProductOptions(productId)
      .then((list) => setOptions(list.filter((o) => o.isActive !== false)))
      .catch((err) => setNotice({ kind: 'error', text: errorText(err, 'Could not load options') }))
  }, [productId])

  const product = products.find((p) => p.id === productId)
  const groups = useMemo(() => {
    const map = new Map<string, ProductOption[]>()
    ;[...options]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .forEach((o) => map.set(o.optionGroupName, [...(map.get(o.optionGroupName) ?? []), o]))
    return Array.from(map.entries()).map(([name, list]) => ({ name, list, required: list.some((o) => o.isRequired) }))
  }, [options])
  const reviewStep = groups.length
  const base = Number(product?.basePrice) || 0

  // Client-side estimate only; the saved configuration carries the server price.
  const adjustment = (o: ProductOption) => {
    const raw = Number(o.priceAdjustment) || 0
    const per = o.priceAdjustmentType === 'percentage' ? (base * raw) / 100 : raw
    const v = choice[o.id]
    return o.selectionType === 'number' ? per * (Number(v) || 0) : per
  }
  const picked = options.filter((o) => {
    const v = choice[o.id]
    return v !== undefined && v !== '' && v !== false && !(o.selectionType === 'number' && !Number(v))
  })
  const estimate = base + picked.reduce((s, o) => s + adjustment(o), 0)
  const groupDone = (g: (typeof groups)[number]) => (g.list ?? []).some((o) => picked.includes(o))

  const pickSingle = (g: (typeof groups)[number], id: string) =>
    setChoice((c) => {
      const next = { ...c }
      ;(g.list ?? []).forEach((o) => delete next[o.id])
      if (id) next[id] = true
      return next
    })

  const selectedOptions = (): SelectedOption[] =>
    picked.map((o) => ({
      optionId: o.id,
      optionName: `${o.optionGroupName}: ${o.optionName}`,
      value: o.selectionType === 'text' || o.selectionType === 'number' ? choice[o.id] : true,
      priceAdjustment: 0,
    }))

  const saveAndPrice = async () => {
    if (!product) return
    setBusy(true)
    setNotice(null)
    try {
      const saved = config
        ? await cpqProductService.updateConfiguration(config.id, { selectedOptions: selectedOptions(), customerId: customerId || null })
        : await cpqProductService.createConfiguration({
            productId: product.id,
            name: `${product.name} configuration`,
            customerId: customerId || undefined,
            selectedOptions: selectedOptions(),
          })
      const result = await cpqProductService.validateConfiguration(saved.id)
      const priced = await cpqProductService.calculateConfigurationPrice(saved.id)
      setConfig({ ...priced, status: result.isValid ? 'valid' : 'invalid' })
      setErrors(result.errors)
      setNotice(
        result.isValid
          ? { kind: 'ok', text: `Configuration ${priced.configurationNumber} is valid at ${money(priced.totalPrice, priced.currency)}` }
          : { kind: 'error', text: `Configuration ${priced.configurationNumber} has ${(result.errors ?? []).length} problem(s)` },
      )
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err) })
    } finally {
      setBusy(false)
    }
  }

  const createQuote = async () => {
    if (!product || !config || config.status !== 'valid') return
    const customer = customers.find((c) => c.id === customerId)
    if (!customer) return setNotice({ kind: 'error', text: 'Pick the customer for the quote' })
    setBusy(true)
    try {
      const quote = await cpqQuoteService.create({
        quote: { customerId: customer.id, customerName: customer.name, name: `${product.name} (configured)`, currency: config.currency },
        items: [
          {
            productId: product.id,
            sku: product.sku,
            name: product.name,
            description: (config.selectedOptions ?? []).map((o) => o.optionName).join('; '),
            quantity: Math.max(1, quantity),
            unit: product.unit ?? undefined,
            listPrice: Number(config.totalPrice),
            configurationId: config.id,
            selectedOptions: config.selectedOptions,
          },
        ],
      })
      await cpqProductService.updateConfiguration(config.id, { quoteId: quote.id })
      router.push(`/cpq/quotes/view/${quote.id}`)
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err) })
    } finally {
      setBusy(false)
    }
  }

  const changed = () => config && setConfig({ ...config, status: 'draft' })

  return (
    <div className="w-full p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <Settings className="h-6 w-6 text-blue-600" /> Product Configurator
          </h1>
          <p className="text-sm text-gray-600">Choose options, let the server validate and price them, then quote</p>
        </div>
        <select aria-label="Product" value={productId} onChange={(e) => setProductId(e.target.value)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
          {products.length === 0 && <option value="">No configurable products</option>}
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.sku} — {p.name}
            </option>
          ))}
        </select>
      </div>
      <Notice notice={notice} onClose={() => setNotice(null)} />

      {products.length === 0 && (
        <p className="rounded-lg border border-gray-200 bg-white p-4 text-sm text-gray-600">
          No active configurable products. Mark a product configurable in the{' '}
          <Link href="/cpq/products/catalog" className="text-blue-600 underline">
            catalog
          </Link>{' '}
          and give it{' '}
          <Link href="/cpq/products/options" className="text-blue-600 underline">
            options
          </Link>
          .
        </p>
      )}

      {product && (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="lg:col-span-2">
            {/* Steps: one per option group, then review */}
            <div className="mb-3 flex flex-wrap gap-2">
              {groups.map((g, i) => (
                <button
                  key={g.name}
                  type="button"
                  onClick={() => setStep(i)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    i === step ? 'bg-blue-600 text-white' : groupDone(g) ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {i + 1}. {g.name}
                  {g.required ? ' *' : ''}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setStep(reviewStep)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${step === reviewStep ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700'}`}
              >
                {groups.length + 1}. Review
              </button>
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-4">
              {groups.length === 0 && step !== reviewStep && (
                <p className="text-sm text-gray-600">
                  This product has no options yet.{' '}
                  <Link href={`/cpq/products/options?productId=${product.id}`} className="text-blue-600 underline">
                    Add options
                  </Link>
                </p>
              )}
              {step < reviewStep &&
                groups[step] &&
                (() => {
                  const g = groups[step]
                  const kind = g.list[0].selectionType
                  return (
                    <div>
                      <h2 className="mb-2 text-lg font-semibold text-gray-900">
                        {g.name} {g.required && <span className="text-sm text-red-600">(required)</span>}
                      </h2>
                      {kind === 'dropdown' ? (
                        <select
                          aria-label={g.name}
                          className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
                          value={(g.list ?? []).find((o) => choice[o.id])?.id ?? ''}
                          onChange={(e) => {
                            pickSingle(g, e.target.value)
                            changed()
                          }}
                        >
                          <option value="">None</option>
                          {(g.list ?? []).map((o) => (
                            <option key={o.id} value={o.id}>
                              {o.optionName} ({adjustment(o) >= 0 ? '+' : ''}
                              {money(adjustment({ ...o, selectionType: 'single' }), product.currency)})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="space-y-2">
                          {(g.list ?? []).map((o) => (
                            <label key={o.id} className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 p-3 text-sm hover:bg-gray-50">
                              <span className="flex items-center gap-2">
                                {o.selectionType === 'single' && (
                                  <input type="radio" name={g.name} checked={!!choice[o.id]} onChange={() => (pickSingle(g, o.id), changed())} />
                                )}
                                {o.selectionType === 'multiple' && (
                                  <input
                                    type="checkbox"
                                    checked={!!choice[o.id]}
                                    onChange={(e) => {
                                      setChoice((c) => ({ ...c, [o.id]: e.target.checked }))
                                      changed()
                                    }}
                                  />
                                )}
                                <span>
                                  <span className="font-medium text-gray-900">{o.optionName}</span>
                                  {o.description && <span className="block text-xs text-gray-500">{o.description}</span>}
                                </span>
                              </span>
                              {o.selectionType === 'text' && (
                                <input
                                  aria-label={o.optionName}
                                  className="w-48 rounded border border-gray-300 px-2 py-1"
                                  value={String(choice[o.id] ?? '')}
                                  onChange={(e) => {
                                    setChoice((c) => ({ ...c, [o.id]: e.target.value }))
                                    changed()
                                  }}
                                />
                              )}
                              {o.selectionType === 'number' && (
                                <input
                                  aria-label={o.optionName}
                                  type="number"
                                  min={0}
                                  className="w-24 rounded border border-gray-300 px-2 py-1"
                                  value={String(choice[o.id] ?? '')}
                                  onChange={(e) => {
                                    setChoice((c) => ({ ...c, [o.id]: e.target.value }))
                                    changed()
                                  }}
                                />
                              )}
                              <span className="whitespace-nowrap text-gray-700">
                                {o.priceAdjustmentType === 'percentage'
                                  ? `${Number(o.priceAdjustment)}%`
                                  : money(o.priceAdjustment, product.currency)}
                                {o.selectionType === 'number' ? ' each' : ''}
                              </span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })()}

              {step === reviewStep && (
                <div>
                  <h2 className="mb-2 text-lg font-semibold text-gray-900">Review</h2>
                  <ul className="mb-3 space-y-1 text-sm">
                    <li className="flex justify-between">
                      <span>{product.name} (base)</span>
                      <span>{money(base, product.currency)}</span>
                    </li>
                    {picked.map((o) => (
                      <li key={o.id} className="flex justify-between text-gray-700">
                        <span>
                          {o.optionGroupName}: {o.optionName}
                          {o.selectionType === 'number' || o.selectionType === 'text' ? ` (${String(choice[o.id])})` : ''}
                        </span>
                        <span>{money(adjustment(o), product.currency)}</span>
                      </li>
                    ))}
                  </ul>
                  {errors.length > 0 && (
                    <ul className="mb-3 space-y-1 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      {errors.map((e, i) => (
                        <li key={i} className="flex items-center gap-2">
                          <AlertCircle className="h-4 w-4" /> {e.field}: {e.message}
                        </li>
                      ))}
                    </ul>
                  )}
                  <button
                    type="button"
                    onClick={saveAndPrice}
                    disabled={busy}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    {busy ? 'Working…' : config ? 'Re-validate & price' : 'Save, validate & price'}
                  </button>
                </div>
              )}

              <div className="mt-4 flex justify-between border-t pt-3">
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.max(0, s - 1))}
                  disabled={step === 0}
                  className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" /> Previous Step
                </button>
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(reviewStep, s + 1))}
                  disabled={step === reviewStep}
                  className="flex items-center gap-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm disabled:opacity-40"
                >
                  Next Step <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <p className="text-sm text-gray-600">Estimated price</p>
              <p className="text-2xl font-bold text-gray-900">{money(estimate, product.currency)}</p>
              {config && (
                <div className="mt-2 border-t pt-2 text-sm">
                  <p className="flex items-center gap-1 font-medium">
                    {config.status === 'valid' ? (
                      <CheckCircle className="h-4 w-4 text-green-600" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-amber-600" />
                    )}
                    {config.configurationNumber}: {config.status === 'draft' ? 'changed, re-validate' : config.status}
                  </p>
                  <p className="text-gray-700">Server price: {money(config.totalPrice, config.currency)}</p>
                </div>
              )}
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-4 text-sm">
              <h3 className="mb-2 font-semibold text-gray-900">Quote it</h3>
              <label className="mb-2 block">
                Customer
                <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5">
                  <option value="">Select a customer</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="mb-3 block">
                Quantity
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value) || 1)}
                  className="mt-1 w-full rounded border border-gray-300 px-2 py-1.5"
                />
              </label>
              <button
                type="button"
                onClick={createQuote}
                disabled={busy || !config || config.status !== 'valid' || !customerId}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-white hover:bg-green-700 disabled:opacity-50"
              >
                <FileText className="h-4 w-4" /> Create draft quote
              </button>
              {(!config || config.status !== 'valid') && (
                <p className="mt-2 text-xs text-gray-500">Save and validate the configuration on the Review step first.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
