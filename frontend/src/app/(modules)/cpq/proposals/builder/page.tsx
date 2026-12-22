'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { FileText, Plus, Search, Download } from 'lucide-react'
import { cpqProposalService, Proposal, ProposalTemplate, PROPOSAL_STATUS_STYLE } from '@/services/cpq/cpq-proposal.service'
import { cpqQuoteService, Quote } from '@/services/cpq/cpq-quote.service'
import { crmService } from '@/services/crm.service'
import { errorText } from '@/services/cpq/http'
import { exportToCsv } from '@/lib/export'
import { inputCls, money, day } from '@/components/cpq/CpqUi'

export default function CPQProposalsBuilderPage() {
  return (
    <Suspense fallback={<div className="p-4 text-sm text-gray-500">Loading…</div>}>
      <Builder />
    </Suspense>
  )
}

function Builder() {
  const router = useRouter()
  const params = useSearchParams()
  const [proposals, setProposals] = useState<Proposal[]>([])
  const [templates, setTemplates] = useState<ProposalTemplate[]>([])
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [customers, setCustomers] = useState<{ id: string; name: string }[]>([])
  const [search, setSearch] = useState('')
  const [form, setForm] = useState({
    name: '',
    customerId: '',
    customerName: '',
    quoteId: params.get('quoteId') ?? '',
    templateId: params.get('templateId') ?? '',
    validityDays: 30,
    requiresSignature: true,
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    cpqProposalService.findAllProposals().then(setProposals).catch((e) => setError(errorText(e)))
    cpqProposalService.findAllTemplates({ isActive: true }).then(setTemplates).catch(() => undefined)
    cpqQuoteService.findAll().then((q) => setQuotes(q.filter((x) => !['Cancelled', 'Declined', 'Expired'].includes(x.status)))).catch(() => undefined)
    crmService.customers
      .getAll()
      .then((res: any[]) => setCustomers((Array.isArray(res) ? res : []).map((c) => ({ id: String(c?.id ?? ''), name: c?.name ?? c?.customerName ?? 'Unnamed customer' }))))
      .catch(() => undefined)
  }, [])

  const quote = quotes.find((q) => q.id === form.quoteId)
  useEffect(() => {
    if (quote) setForm((f) => ({ ...f, customerId: quote.customerId, customerName: quote.customerName ?? '', name: f.name || `Proposal for ${quote.name || quote.quoteNumber}` }))
  }, [quote])

  const shown = useMemo(() => {
    const t = search.trim().toLowerCase()
    return proposals.filter((p) => !t || [p.proposalNumber, p.name, p.customerName].some((v) => v?.toLowerCase().includes(t)))
  }, [proposals, search])

  const create = async () => {
    setError(null)
    if (!form.customerId) return setError('Select a customer or a quote')
    if (!form.name.trim()) return setError('Give the proposal a name')
    const body: Partial<Proposal> = {
      name: (form.name ?? '').trim(),
      customerId: form.customerId,
      customerName: form.customerName,
      quoteId: form.quoteId || undefined,
      totalValue: quote ? Number(quote.totalAmount) : undefined,
      currency: quote?.currency,
      validityDays: form.validityDays,
      requiresSignature: form.requiresSignature,
      sections: [],
    }
    setBusy(true)
    try {
      const p = form.templateId ? await cpqProposalService.createFromTemplate(form.templateId, body) : await cpqProposalService.createProposal(body)
      router.push(`/cpq/proposals/${p.id}`)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="w-full h-full px-4 py-2">
      <div className="mb-3">
        <h2 className="text-2xl font-bold text-gray-900">Proposal Builder</h2>
        <p className="text-sm text-gray-600">Start a proposal from a quote and a template, then build its sections, review and send it</p>
      </div>
      {error && <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        <section className="bg-white rounded-lg border border-gray-200 p-3 h-fit">
          <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-2"><Plus className="h-4 w-4" /> New proposal</h3>
          <div className="space-y-3">
            <label className="block text-sm font-medium text-gray-700">From quote (optional)
              <select className={inputCls} value={form.quoteId} onChange={(e) => setForm({ ...form, quoteId: e.target.value })}>
                <option value="">None</option>
                {quotes.map((q) => <option key={q.id} value={q.id}>{q.quoteNumber} · {q.customerName} · {money(q.totalAmount, q.currency)}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium text-gray-700">Customer
              <select className={inputCls} value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value, customerName: customers.find((c) => c.id === e.target.value)?.name ?? '' })}>
                <option value="">Select…</option>
                {form.customerId && !customers.some((c) => c.id === form.customerId) && <option value={form.customerId}>{form.customerName}</option>}
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium text-gray-700">Template
              <select className={inputCls} value={form.templateId} onChange={(e) => setForm({ ...form, templateId: e.target.value })}>
                <option value="">Blank proposal</option>
                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}{t.isDefault ? ' (default)' : ''}</option>)}
              </select>
            </label>
            <label className="block text-sm font-medium text-gray-700">Name<input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label className="block text-sm font-medium text-gray-700">Valid for (days)<input type="number" min={1} className={inputCls} value={form.validityDays} onChange={(e) => setForm({ ...form, validityDays: Number(e.target.value) })} /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.requiresSignature} onChange={(e) => setForm({ ...form, requiresSignature: e.target.checked })} /> Requires the customer&apos;s signature</label>
            <button onClick={create} disabled={busy} className="w-full px-4 py-2 rounded-lg bg-blue-600 text-white disabled:opacity-50">{busy ? 'Creating…' : 'Create and open'}</button>
          </div>
        </section>

        <section className="lg:col-span-2 bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-b">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2"><FileText className="h-4 w-4" /> Proposals ({proposals.length})</h3>
            <div className="relative ml-auto w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" className="w-full pl-9 pr-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
            </div>
            <button onClick={() => exportToCsv('proposals', shown.map((p) => ({ number: p.proposalNumber, name: p.name, customer: p.customerName ?? '', status: p.status, value: Number(p.totalValue ?? 0), views: p.viewCount, sent: p.sentAt ?? '', signed: p.signedAt ?? '' })))}
              disabled={!shown.length} className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg flex items-center gap-1 disabled:opacity-50">
              <Download className="h-4 w-4" /> Export
            </button>
          </div>
          <table className="w-full text-sm">
            <thead className="bg-gray-50"><tr>
              <th className="px-3 py-2 text-left text-xs text-gray-500 uppercase">Proposal</th>
              <th className="px-3 py-2 text-left text-xs text-gray-500 uppercase">Customer</th>
              <th className="px-3 py-2 text-right text-xs text-gray-500 uppercase">Value</th>
              <th className="px-3 py-2 text-left text-xs text-gray-500 uppercase">Updated</th>
              <th className="px-3 py-2 text-left text-xs text-gray-500 uppercase">Status</th>
            </tr></thead>
            <tbody className="divide-y">
              {!shown.length && <tr><td colSpan={5} className="px-3 py-6 text-center text-gray-500">No proposals yet.</td></tr>}
              {shown.map((p) => (
                <tr key={p.id} className="hover:bg-gray-50 cursor-pointer" onClick={() => router.push(`/cpq/proposals/${p.id}`)}>
                  <td className="px-3 py-2"><p className="font-medium text-blue-600">{p.proposalNumber}</p><p className="text-xs text-gray-500">{p.name}</p></td>
                  <td className="px-3 py-2">{p.customerName}</td>
                  <td className="px-3 py-2 text-right">{p.totalValue != null ? money(p.totalValue, p.currency) : '—'}</td>
                  <td className="px-3 py-2 text-xs text-gray-600">{day(p.updatedAt)}</td>
                  <td className="px-3 py-2"><span className={`px-2 py-0.5 rounded-full text-xs ${PROPOSAL_STATUS_STYLE[p.status] ?? ''}`}>{p.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  )
}
