'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { FileText, CheckCircle, Download, Send, Eye, Plus, RefreshCw } from 'lucide-react'
import { Shell } from '@/components/sales/DialogShell'
import {
  procurementContractService,
  toBackendContractType,
  type VendorContractRecord,
} from '@/services/procurement-contract.service'
import { procurementRFQService, type ProcurementRFQ } from '@/services/procurement-rfq.service'

export interface Contract {
  id: string
  contractId: string
  rfqId: string | null
  title: string
  vendor: string
  value: number
  currency: string
  status: string
  contractType: string
  startDate: string
  endDate: string
  paymentTerms: string
  generatedDate: string
  terms: string[]
  description: string
}

type RfqOption = { id: string; rfqNumber: string; title: string }

const RFQ_REF = /\bRFQ-[A-Za-z0-9-]+/
const statusColor: Record<string, string> = {
  draft: 'bg-gray-100 text-gray-700',
  pending_approval: 'bg-yellow-100 text-yellow-700',
  active: 'bg-green-100 text-green-700',
  expired: 'bg-orange-100 text-orange-700',
  terminated: 'bg-red-100 text-red-700',
  suspended: 'bg-red-100 text-red-700',
  renewed: 'bg-blue-100 text-blue-700',
}
const CONTRACT_TYPES = ['framework', 'rate', 'quantity', 'value', 'service', 'maintenance']

const day = (v: unknown) => (v ? String(v).slice(0, 10) : '')
const formatCurrency = (amount: number, currency = 'INR') =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount || 0)

const TERMS_HEADING = 'Terms:'

function toContract(c: VendorContractRecord): Contract {
  const ref = `${c.title ?? ''} ${c.description ?? ''}`.match(RFQ_REF)
  const [summary, termsText = ''] = (c.description ?? '').split(TERMS_HEADING)
  return {
    id: String(c.id),
    contractId: c.contractNumber ?? '',
    rfqId: ref ? ref[0] : null,
    title: c.title ?? '',
    vendor: c.vendorName ?? '',
    value: Number(c.totalValue ?? 0),
    currency: c.currency || 'INR',
    status: c.status ?? 'draft',
    contractType: c.contractType ?? '',
    startDate: day(c.startDate),
    endDate: day(c.endDate),
    paymentTerms: c.paymentTerms ?? '',
    generatedDate: day(c.createdAt),
    terms: termsText.split('\n').map((t) => t.replace(/^-\s*/, '').trim()).filter(Boolean),
    description: summary.trim(),
  }
}

function contractDocument(c: Contract): string {
  const esc = (s: string) => s.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]!)
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(c.contractId)}</title>
<style>body{font-family:sans-serif;max-width:760px;margin:40px auto;color:#111}td{padding:4px 12px 4px 0;vertical-align:top}h1{font-size:22px}</style></head><body>
<h1>${esc(c.title)}</h1>
<table>
<tr><td><b>Contract</b></td><td>${esc(c.contractId)}</td></tr>
<tr><td><b>RFQ</b></td><td>${esc(c.rfqId ?? '-')}</td></tr>
<tr><td><b>Supplier</b></td><td>${esc(c.vendor)}</td></tr>
<tr><td><b>Type</b></td><td>${esc(c.contractType)}</td></tr>
<tr><td><b>Value</b></td><td>${esc(formatCurrency(c.value, c.currency))}</td></tr>
<tr><td><b>Term</b></td><td>${esc(c.startDate)} to ${esc(c.endDate)}</td></tr>
<tr><td><b>Payment terms</b></td><td>${esc(c.paymentTerms || '-')}</td></tr>
<tr><td><b>Status</b></td><td>${esc((c.status ?? '').replace('_', ' '))}</td></tr>
</table>
<h2>Terms</h2><ol>${(c.terms ?? []).map((t) => `<li>${esc(t)}</li>`).join('')}</ol>
<p>${esc(c.description)}</p>
<p style="margin-top:60px">Buyer signature: ____________________ &nbsp;&nbsp; Supplier signature: ____________________</p>
</body></html>`
}

/** Supplier contracts generated from awarded RFQ bids, submitted for approval from here. */
export default function ContractGeneration() {
  const [contracts, setContracts] = useState<Contract[]>([])
  const [rfqs, setRfqs] = useState<RfqOption[]>([])
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [viewing, setViewing] = useState<Contract | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [award, setAward] = useState<ProcurementRFQ | null>(null)
  const [form, setForm] = useState({
    rfqId: '', contractType: 'framework', startDate: new Date().toISOString().slice(0, 10), endDate: '',
    paymentTerms: 'Net 30', terms: 'Delivery as per RFQ schedule\nWarranty: 12 months',
  })

  const load = useCallback(async () => {
    try {
      const [c, r] = await Promise.all([procurementContractService.getContracts(), procurementRFQService.getAllRFQs()])
      setContracts(c.map(toContract).filter((x) => x.rfqId))
      const raw: any[] = Array.isArray(r) ? r : Array.isArray(r?.data) ? r.data : []
      setRfqs(raw.map((x) => ({ id: String(x.id), rfqNumber: x.rfqNumber ?? '', title: x.title ?? '' })))
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load contracts')
    }
  }, [])
  useEffect(() => { load() }, [load])

  const selectedRfq = rfqs.find((r) => r.id === form.rfqId) ?? null
  const awarded = useMemo(() => {
    if (!award || award.status !== 'Awarded' || !award.awardedVendorId) return null
    const quote = (award.quotes ?? []).find((q) => q.id === award.awardedQuoteId)
      ?? (award.quotes ?? []).find((q) => q.vendorId === award.awardedVendorId)
    return {
      vendorId: award.awardedVendorId,
      vendorName: award.awardedVendorName ?? quote?.vendorName ?? '',
      amount: Number(quote?.totalAmount ?? 0),
    }
  }, [award])
  const existing = selectedRfq
    ? contracts.find((c) => c.rfqId === selectedRfq.rfqNumber && !['terminated', 'expired'].includes(c.status))
    : null

  const pickRfq = async (rfqId: string) => {
    setForm((f) => ({ ...f, rfqId }))
    setAward(null)
    setFormError(null)
    if (!rfqId) return
    try {
      setAward(await procurementRFQService.getRFQById(rfqId))
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not load the RFQ')
    }
  }

  const generate = async () => {
    if (!selectedRfq) return setFormError('Choose an RFQ')
    if (!awarded) return setFormError('This RFQ has not been awarded yet; award a vendor first')
    if (existing) return setFormError(`${existing.contractId} already covers ${selectedRfq.rfqNumber}`)
    if (!form.endDate || form.endDate <= form.startDate) return setFormError('End date must be after the start date')
    const terms = (form.terms ?? '').split('\n').map((t) => t.trim()).filter(Boolean)
    setBusy('generate')
    try {
      const created = await procurementContractService.createContract({
        title: `${selectedRfq.rfqNumber} - ${selectedRfq.title}`.slice(0, 255),
        description: `Generated from ${selectedRfq.rfqNumber}, awarded to ${awarded.vendorName}.\n\n${TERMS_HEADING}\n${terms.map((t) => `- ${t}`).join('\n')}`,
        contractType: toBackendContractType(form.contractType),
        vendorId: awarded.vendorId,
        vendorName: awarded.vendorName,
        startDate: form.startDate,
        endDate: form.endDate,
        totalValue: Number(awarded.amount),
        paymentTerms: form.paymentTerms,
      })
      setGenerating(false)
      setNotice(`${created?.contractNumber ?? 'Contract'} generated as a draft`)
      await load()
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not generate the contract')
    } finally {
      setBusy(null)
    }
  }

  const download = (c: Contract) => {
    const url = URL.createObjectURL(new Blob([contractDocument(c)], { type: 'text/html' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${c.contractId || 'contract'}.html`
    a.click()
    URL.revokeObjectURL(url)
  }

  const send = async (c: Contract) => {
    setBusy(c.id)
    try {
      await procurementContractService.submitContract(c.id)
      setNotice(`${c.contractId} sent for approval`)
      setViewing(null)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not submit the contract')
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-3">
      <div className="bg-white shadow-lg p-3 flex items-start justify-between gap-2">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 flex items-center gap-3">
            <FileText className="h-8 w-8 text-emerald-600" />
            Contract Generation
          </h2>
          <p className="text-gray-600 mt-1">Supplier contracts drawn up from awarded RFQ bids</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="px-3 py-2 border rounded-lg text-sm flex items-center gap-1"><RefreshCw className="h-4 w-4" />Refresh</button>
          <button
            onClick={() => { setFormError(null); setAward(null); setForm((f) => ({ ...f, rfqId: '' })); setGenerating(true) }}
            className="px-3 py-2 bg-emerald-600 text-white rounded-lg text-sm flex items-center gap-1"
          >
            <Plus className="h-4 w-4" />Generate Contract
          </button>
        </div>
      </div>
      {error && <div className="p-3 bg-red-50 border border-red-200 rounded text-sm text-red-700">{error}</div>}
      {notice && <div className="p-3 bg-green-50 border border-green-200 rounded text-sm text-green-700">{notice}</div>}

      <div className="bg-white shadow-lg border border-gray-200 p-3">
        {contracts.length === 0 && <p className="text-sm text-gray-500 p-6 text-center">No contracts generated from RFQs yet.</p>}
        <div className="space-y-2">
          {contracts.map((contract) => (
            <div key={contract.id} className="p-5 border border-gray-200 rounded-lg">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h4 className="text-lg font-bold text-gray-900">{contract.contractId}</h4>
                  <p className="text-sm text-gray-600 mt-1">{contract.vendor}</p>
                </div>
                <span className={`px-3 py-1 rounded-full text-sm font-medium ${statusColor[contract.status] ?? 'bg-gray-100 text-gray-700'}`}>
                  {(contract.status ?? '').replace('_', ' ').toUpperCase()}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 mb-2">
                <div className="p-3 bg-blue-50 rounded-lg">
                  <p className="text-xs text-blue-600 font-medium">RFQ Reference</p>
                  <p className="text-lg font-bold text-blue-900">{contract.rfqId}</p>
                </div>
                <div className="p-3 bg-green-50 rounded-lg">
                  <p className="text-xs text-green-600 font-medium">Contract Value</p>
                  <p className="text-lg font-bold text-green-900">{formatCurrency(contract.value, contract.currency)}</p>
                </div>
              </div>

              {(contract.terms ?? []).length > 0 && (
                <div className="mb-2">
                  <p className="text-sm font-semibold text-gray-700 mb-2">Contract Terms:</p>
                  <div className="space-y-1">
                    {(contract.terms ?? []).map((term, idx) => (
                      <div key={idx} className="flex items-center gap-2 text-sm text-gray-700">
                        <CheckCircle className="h-4 w-4 text-green-600" />
                        <span>{term}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between">
                <p className="text-xs text-gray-600">Generated: {contract.generatedDate}</p>
                <div className="flex gap-2">
                  <button onClick={() => setViewing(contract)} className="px-3 py-1 bg-blue-100 text-blue-700 rounded text-sm flex items-center gap-1">
                    <Eye className="h-4 w-4" />
                    View
                  </button>
                  <button onClick={() => download(contract)} className="px-3 py-1 bg-green-100 text-green-700 rounded text-sm flex items-center gap-1">
                    <Download className="h-4 w-4" />
                    Download
                  </button>
                  {contract.status === 'draft' && (
                    <button
                      onClick={() => send(contract)}
                      disabled={busy === contract.id}
                      className="px-3 py-1 bg-purple-100 text-purple-700 rounded text-sm flex items-center gap-1 disabled:opacity-50"
                    >
                      <Send className="h-4 w-4" />
                      Send for approval
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {viewing && (
        <Shell
          title={viewing.contractId}
          subtitle={viewing.title}
          onClose={() => setViewing(null)}
          onSubmit={() => download(viewing)}
          submitLabel="Download"
          busy={false}
          error={null}
          wide
        >
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-gray-500">Supplier</dt><dd>{viewing.vendor}</dd>
            <dt className="text-gray-500">RFQ</dt><dd>{viewing.rfqId}</dd>
            <dt className="text-gray-500">Type</dt><dd className="capitalize">{viewing.contractType}</dd>
            <dt className="text-gray-500">Value</dt><dd>{formatCurrency(viewing.value, viewing.currency)}</dd>
            <dt className="text-gray-500">Term</dt><dd>{viewing.startDate} to {viewing.endDate}</dd>
            <dt className="text-gray-500">Payment terms</dt><dd>{viewing.paymentTerms || '-'}</dd>
            <dt className="text-gray-500">Status</dt><dd>{(viewing.status ?? '').replace('_', ' ')}</dd>
          </dl>
          {(viewing.terms ?? []).length > 0 && (
            <ol className="list-decimal list-inside text-sm text-gray-700 mt-3">{(viewing.terms ?? []).map((t, i) => <li key={i}>{t}</li>)}</ol>
          )}
          <p className="text-sm text-gray-600 mt-3">{viewing.description}</p>
        </Shell>
      )}

      {generating && (
        <Shell
          title="Generate contract from RFQ award"
          onClose={() => setGenerating(false)}
          onSubmit={generate}
          submitLabel="Generate draft"
          busy={busy === 'generate'}
          error={formError}
          wide
        >
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="col-span-2">RFQ
              <select className="mt-1 w-full border rounded px-2 py-1.5" value={form.rfqId} onChange={(e) => pickRfq(e.target.value)}>
                <option value="">Choose an RFQ</option>
                {rfqs.map((r) => <option key={r.id} value={r.id}>{r.rfqNumber} - {r.title}</option>)}
              </select>
            </label>
            {selectedRfq && award && (
              <div className="col-span-2 p-2 rounded bg-gray-50 border">
                {awarded ? (
                  <>Awarded to <b>{awarded.vendorName}</b> at {formatCurrency(awarded.amount)}</>
                ) : (
                  <span className="text-red-700">This RFQ is {award.status}; only an awarded RFQ can become a contract.</span>
                )}
                {existing && <p className="text-red-700 mt-1">{existing.contractId} already covers this RFQ.</p>}
              </div>
            )}
            <label>Contract type
              <select className="mt-1 w-full border rounded px-2 py-1.5 capitalize" value={form.contractType} onChange={(e) => setForm({ ...form, contractType: e.target.value })}>
                {CONTRACT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
            <label>Payment terms<input className="mt-1 w-full border rounded px-2 py-1.5" value={form.paymentTerms} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} /></label>
            <label>Start date<input type="date" className="mt-1 w-full border rounded px-2 py-1.5" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></label>
            <label>End date<input type="date" className="mt-1 w-full border rounded px-2 py-1.5" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></label>
            <label className="col-span-2">Terms (one per line)
              <textarea rows={4} className="mt-1 w-full border rounded px-2 py-1.5" value={form.terms} onChange={(e) => setForm({ ...form, terms: e.target.value })} />
            </label>
          </div>
        </Shell>
      )}
    </div>
  )
}
