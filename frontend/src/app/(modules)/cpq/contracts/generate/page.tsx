'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { FileText, Eye, Plus, X } from 'lucide-react'
import {
  cpqContractService, ContractClause, ContractTemplate, ContractType, CONTRACT_TYPES, Signatory,
} from '@/services/cpq/cpq-contract.service'
import { cpqQuoteService, Quote } from '@/services/cpq/cpq-quote.service'
import { crmService } from '@/services/crm.service'
import { errorText } from '@/services/cpq/http'
import { Shell, inputCls, money, day } from '@/components/cpq/CpqUi'

export default function CPQContractsGeneratePage() {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-gray-500">Loading…</div>}>
      <Generator />
    </Suspense>
  )
}

function Generator() {
  const router = useRouter()
  const params = useSearchParams()
  const [templates, setTemplates] = useState<ContractTemplate[]>([])
  const [clauses, setClauses] = useState<ContractClause[]>([])
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [customers, setCustomers] = useState<{ id: string; name: string }[]>([])
  const [templateId, setTemplateId] = useState(params.get('templateId') ?? '')
  const [quoteId, setQuoteId] = useState(params.get('quoteId') ?? '')
  const today = new Date().toISOString().slice(0, 10)
  const [form, setForm] = useState({
    name: '',
    customerId: '',
    customerName: '',
    contractType: 'standard' as ContractType,
    totalValue: 0,
    currency: 'INR',
    startDate: today,
    endDate: new Date(Date.now() + 365 * 86_400_000).toISOString().slice(0, 10),
    autoRenewal: false,
    renewalNoticeDays: 30,
  })
  const [picked, setPicked] = useState<string[]>([])
  const [signatories, setSignatories] = useState<Signatory[]>([])
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    cpqContractService.findAllTemplates({ isActive: true }).then(setTemplates).catch((e) => setError(errorText(e)))
    cpqContractService.findAllClauses({ isActive: true }).then(setClauses).catch((e) => setError(errorText(e)))
    cpqQuoteService.findAll().then((q) => setQuotes(q.filter((x) => ['Accepted', 'Converted to Order', 'Sent to Customer', 'Approved'].includes(x.status)))).catch(() => undefined)
    crmService.customers
      .getAll()
      .then((res: any[]) => setCustomers((Array.isArray(res) ? res : []).map((c) => ({ id: String(c?.id ?? ''), name: c?.name ?? c?.customerName ?? 'Unnamed customer' }))))
      .catch(() => undefined)
  }, [])

  const template = templates.find((t) => t.id === templateId)
  useEffect(() => {
    if (!template) return
    setForm((f) => ({
      ...f,
      contractType: template.contractType,
      name: f.name || template.name,
      endDate: template.defaultTermMonths
        ? new Date(new Date(f.startDate).setMonth(new Date(f.startDate).getMonth() + template.defaultTermMonths)).toISOString().slice(0, 10)
        : f.endDate,
    }))
  }, [template])

  const quote = quotes.find((q) => q.id === quoteId)
  useEffect(() => {
    if (!quote) return
    setForm((f) => ({
      ...f,
      customerId: quote.customerId,
      customerName: quote.customerName ?? '',
      totalValue: Number(quote.totalAmount) || 0,
      currency: quote.currency || f.currency,
      name: f.name || `${quote.name || quote.quoteNumber} contract`,
    }))
  }, [quote])

  const templateClauseIds = useMemo(() => new Set((template?.clauses ?? []).map((c) => c.clauseId)), [template])
  const extra = clauses.filter((c) => picked.includes(c.id) && !templateClauseIds.has(c.id))

  const generate = async () => {
    setError(null)
    if (!form.customerId) return setError('Select a customer (or a quote)')
    if (!form.name.trim()) return setError('Give the contract a name')
    if (form.endDate <= form.startDate) return setError('The end date must be after the start date')
    const valid = signatories.filter((s) => (s.name ?? '').trim() && (s.email ?? '').trim())
    const body = {
      name: (form.name ?? '').trim(),
      customerId: form.customerId,
      customerName: form.customerName,
      quoteId: quoteId || undefined,
      contractType: form.contractType,
      totalValue: Number(form.totalValue) || 0,
      currency: form.currency,
      startDate: form.startDate,
      endDate: form.endDate,
      autoRenewal: form.autoRenewal,
      renewalNoticeDays: form.renewalNoticeDays,
      signatories: valid,
    }
    setBusy(true)
    try {
      const c = templateId
        ? await cpqContractService.createFromTemplate(templateId, body)
        : await cpqContractService.createContract(body)
      for (const cl of extra) await cpqContractService.addClause(c.id, cl.id)
      router.push(`/cpq/contracts/${c.id}`)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }))

  return (
    <div className="w-full h-full px-4 py-2">
      <div className="mb-3 flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Generate Contract</h2>
          <p className="text-sm text-gray-600 mt-1">Creates a draft contract; submit it for approval from the contract page</p>
        </div>
        <div className="flex items-center gap-3">
          <button onClick={() => setPreview(true)} className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2">
            <Eye className="h-4 w-4" /> Preview
          </button>
          <button onClick={generate} disabled={busy} className="px-4 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 flex items-center gap-2 disabled:opacity-50">
            <FileText className="h-4 w-4" /> {busy ? 'Creating…' : 'Create draft contract'}
          </button>
        </div>
      </div>
      {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <div className="lg:col-span-2 space-y-3">
          <section className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="font-semibold text-gray-900 mb-2">Source and template</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="text-sm font-medium text-gray-700">From quote (optional)
                <select className={inputCls} value={quoteId} onChange={(e) => setQuoteId(e.target.value)}>
                  <option value="">None</option>
                  {quotes.map((q) => <option key={q.id} value={q.id}>{q.quoteNumber} · {q.customerName} · {money(q.totalAmount, q.currency)}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium text-gray-700">Template
                <select className={inputCls} value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
                  <option value="">No template (blank contract)</option>
                  {templates.map((t) => <option key={t.id} value={t.id}>{t.name}{t.isDefault ? ' (default)' : ''}</option>)}
                </select>
              </label>
            </div>
            {template?.description && <p className="mt-2 text-sm text-gray-500">{template.description}</p>}
          </section>

          <section className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="font-semibold text-gray-900 mb-2">Contract</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="text-sm font-medium text-gray-700 md:col-span-2">Name<input className={inputCls} value={form.name} onChange={(e) => set('name', e.target.value)} /></label>
              <label className="text-sm font-medium text-gray-700">Customer
                <select className={inputCls} value={form.customerId}
                  onChange={(e) => setForm((f) => ({ ...f, customerId: e.target.value, customerName: customers.find((c) => c.id === e.target.value)?.name ?? '' }))}>
                  <option value="">Select…</option>
                  {form.customerId && !customers.some((c) => c.id === form.customerId) && <option value={form.customerId}>{form.customerName}</option>}
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium text-gray-700">Type
                <select className={inputCls} value={form.contractType} disabled={!!template} onChange={(e) => set('contractType', e.target.value as ContractType)}>
                  {CONTRACT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </label>
              <label className="text-sm font-medium text-gray-700">Value<input type="number" min={0} className={inputCls} value={form.totalValue} onChange={(e) => set('totalValue', Number(e.target.value))} /></label>
              <label className="text-sm font-medium text-gray-700">Currency<input className={inputCls} value={form.currency} onChange={(e) => set('currency', e.target.value.toUpperCase().slice(0, 3))} /></label>
              <label className="text-sm font-medium text-gray-700">Start date<input type="date" className={inputCls} value={form.startDate} onChange={(e) => set('startDate', e.target.value)} /></label>
              <label className="text-sm font-medium text-gray-700">End date<input type="date" className={inputCls} value={form.endDate} onChange={(e) => set('endDate', e.target.value)} /></label>
              <label className="flex items-center gap-2 text-sm text-gray-700"><input type="checkbox" checked={form.autoRenewal} onChange={(e) => set('autoRenewal', e.target.checked)} /> Auto-renews</label>
              <label className="text-sm font-medium text-gray-700">Renewal notice (days)<input type="number" min={0} className={inputCls} value={form.renewalNoticeDays} onChange={(e) => set('renewalNoticeDays', Number(e.target.value))} /></label>
            </div>
          </section>

          <section className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="font-semibold text-gray-900">Signatories</h3>
              <button className="text-sm text-blue-600 flex items-center gap-1" onClick={() => setSignatories((s) => [...s, { name: '', email: '', title: '', organization: '', signatureStatus: 'pending' }])}>
                <Plus className="h-4 w-4" /> Add
              </button>
            </div>
            {!signatories.length && <p className="text-sm text-gray-500">Add the people who sign, on both sides. They can also be added on the draft later.</p>}
            {signatories.map((s, i) => (
              <div key={i} className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-2">
                {(['name', 'email', 'title', 'organization'] as const).map((k) => (
                  <input key={k} placeholder={k} className="border rounded px-2 py-1 text-sm" value={s[k]} onChange={(e) => setSignatories((all) => all.map((x, j) => (j === i ? { ...x, [k]: e.target.value } : x)))} />
                ))}
                <button aria-label="Remove signatory" className="text-red-600 justify-self-start" onClick={() => setSignatories((all) => all.filter((_, j) => j !== i))}><X className="h-4 w-4" /></button>
              </div>
            ))}
          </section>
        </div>

        <aside className="bg-white rounded-lg border border-gray-200 p-3 h-fit">
          <h3 className="font-semibold text-gray-900 mb-2">Clauses</h3>
          {template && <p className="text-xs text-gray-500 mb-2">{template.clauses?.length ?? 0} clause(s) come from the template.</p>}
          {!clauses.length && <p className="text-sm text-gray-500">The clause library is empty.</p>}
          <div className="space-y-1 max-h-[60vh] overflow-y-auto">
            {clauses.map((c) => (
              <label key={c.id} className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" disabled={templateClauseIds.has(c.id)}
                  checked={templateClauseIds.has(c.id) || picked.includes(c.id)}
                  onChange={(e) => setPicked((p) => (e.target.checked ? [...p, c.id] : p.filter((x) => x !== c.id)))} />
                <span>{c.name}<span className="block text-xs text-gray-500 capitalize">{c.category}{c.clauseType === 'legal_required' ? ' · required' : ''}</span></span>
              </label>
            ))}
          </div>
        </aside>
      </div>

      {preview && (
        <Shell title={form.name || 'Contract preview'} subtitle={`${form.customerName || 'No customer'} · ${day(form.startDate)} to ${day(form.endDate)}`} onClose={() => setPreview(false)} busy={false} error={null} submitLabel="Close" onSubmit={() => setPreview(false)} wide>
          <p className="text-sm">Value: <b>{money(form.totalValue, form.currency)}</b> · Type: {CONTRACT_TYPES.find((t) => t.value === form.contractType)?.label}{form.autoRenewal ? ` · auto-renews (${form.renewalNoticeDays} days notice)` : ''}</p>
          {[...(template?.clauses ?? []).map((c) => ({ key: c.clauseId, title: c.title, content: c.content })), ...extra.map((c) => ({ key: c.id, title: c.name, content: c.content }))].map((c, i) => (
            <div key={c.key}>
              <p className="font-medium text-gray-900">{i + 1}. {c.title}</p>
              <p className="text-sm text-gray-700 whitespace-pre-line">{c.content}</p>
            </div>
          ))}
          {signatories.length > 0 && <p className="text-sm text-gray-600">Signatories: {signatories.map((s) => `${s.name} (${s.organization})`).join(', ')}</p>}
        </Shell>
      )}
    </div>
  )
}
