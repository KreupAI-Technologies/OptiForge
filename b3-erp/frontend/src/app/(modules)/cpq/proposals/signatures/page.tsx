'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { PenTool, Search, Download, CheckCircle, XCircle, Clock, Eye, Printer, ExternalLink } from 'lucide-react'
import { cpqProposalService, Proposal } from '@/services/cpq/cpq-proposal.service'
import { errorText } from '@/services/cpq/http'
import { exportToCsv } from '@/lib/export'
import { Notice, NoticeState, ReasonDialog, money, day } from '@/components/cpq/CpqUi'

type SigState = 'awaiting' | 'viewed' | 'signed' | 'declined' | 'expired'
type Tab = 'all' | SigState

const sigState = (p: Proposal): SigState => {
  if (p.signedAt) return 'signed'
  if (p.status === 'Rejected') return 'declined'
  if (p.status === 'Expired' || (p.expirationDate && new Date(p.expirationDate) < new Date())) return 'expired'
  if (p.status === 'Viewed' || p.viewCount > 0) return 'viewed'
  return 'awaiting'
}
const STYLE: Record<SigState, string> = {
  awaiting: 'bg-gray-100 text-gray-700',
  viewed: 'bg-blue-100 text-blue-700',
  signed: 'bg-green-100 text-green-700',
  declined: 'bg-red-100 text-red-700',
  expired: 'bg-orange-100 text-orange-700',
}

export default function CPQProposalsSignaturesPage() {
  const router = useRouter()
  const [proposals, setProposals] = useState<Proposal[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<NoticeState>(null)
  const [tab, setTab] = useState<Tab>('all')
  const [search, setSearch] = useState('')
  const [dialog, setDialog] = useState<null | { kind: 'sign' | 'decline'; p: Proposal }>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const all = await cpqProposalService.findAllProposals()
      setProposals(all.filter((p) => p.requiresSignature && (p.sentAt || p.signedAt)))
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'Could not load proposals') })
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const shown = useMemo(() => {
    const t = search.trim().toLowerCase()
    return proposals.filter((p) => (tab === 'all' || sigState(p) === tab) && (!t || [p.proposalNumber, p.name, p.customerName].some((v) => v?.toLowerCase().includes(t))))
  }, [proposals, tab, search])
  const count = (s: SigState) => proposals.filter((p) => sigState(p) === s).length
  const signedValue = proposals.filter((p) => sigState(p) === 'signed').reduce((s, p) => s + Number(p.totalValue || 0), 0)
  const rate = proposals.length ? ((count('signed') / proposals.length) * 100).toFixed(1) : '0.0'

  const recordView = async (p: Proposal) => {
    try {
      await cpqProposalService.recordProposalView(p.id)
      setNotice({ kind: 'ok', text: `View recorded on ${p.proposalNumber}` })
      await load()
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err) })
    }
  }

  return (
    <div className="w-full h-full px-4 py-2">
      <Notice notice={notice} onClose={() => setNotice(null)} />
      <div className="mb-3 flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Proposal Signatures</h2>
          <p className="text-sm text-gray-600">Sent proposals that need the customer&apos;s signature</p>
        </div>
        <button
          onClick={() => exportToCsv('proposal-signatures', shown.map((p) => ({ proposal: p.proposalNumber, customer: p.customerName ?? '', value: Number(p.totalValue ?? 0), state: sigState(p), sent: p.sentAt ?? '', lastViewed: p.lastViewedAt ?? '', views: p.viewCount, signedBy: p.signedBy ?? '', signed: p.signedAt ?? '', expires: p.expirationDate ?? '' })))}
          disabled={!shown.length} className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2 disabled:opacity-50">
          <Download className="h-4 w-4" /> Export
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
        <Stat label="Awaiting signature" value={count('awaiting') + count('viewed')} icon={<Clock className="h-6 w-6 text-gray-600" />} />
        <Stat label="Signed" value={count('signed')} icon={<CheckCircle className="h-6 w-6 text-green-600" />} />
        <Stat label="Signature rate" value={`${rate}%`} icon={<PenTool className="h-6 w-6 text-blue-600" />} />
        <Stat label="Signed value" value={money(signedValue)} icon={<CheckCircle className="h-6 w-6 text-purple-600" />} />
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        {(['all', 'awaiting', 'viewed', 'signed', 'declined', 'expired'] as Tab[]).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`px-3 py-1.5 rounded-lg border text-sm capitalize ${tab === t ? 'bg-blue-100 border-blue-200 text-blue-700' : 'bg-white border-gray-300 hover:bg-gray-50'}`}>
            {t === 'all' ? 'All Proposals' : t} ({t === 'all' ? proposals.length : count(t)})
          </button>
        ))}
        <div className="relative ml-auto w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search…" className="w-full pl-9 pr-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50"><tr>
            <th className="px-3 py-2 text-left text-xs text-gray-500 uppercase">Proposal</th>
            <th className="px-3 py-2 text-left text-xs text-gray-500 uppercase">Customer</th>
            <th className="px-3 py-2 text-right text-xs text-gray-500 uppercase">Value</th>
            <th className="px-3 py-2 text-left text-xs text-gray-500 uppercase">Sent / viewed</th>
            <th className="px-3 py-2 text-left text-xs text-gray-500 uppercase">Signature</th>
            <th className="px-3 py-2 text-right text-xs text-gray-500 uppercase">Actions</th>
          </tr></thead>
          <tbody className="divide-y">
            {loading && <tr><td colSpan={6} className="px-3 py-6 text-center text-gray-500">Loading…</td></tr>}
            {!loading && !shown.length && <tr><td colSpan={6} className="px-3 py-6 text-center text-gray-500">Nothing here.</td></tr>}
            {shown.map((p) => {
              const s = sigState(p)
              const open = s === 'awaiting' || s === 'viewed'
              return (
                <tr key={p.id}>
                  <td className="px-3 py-2"><p className="font-medium">{p.proposalNumber}</p><p className="text-xs text-gray-500">{p.name}</p></td>
                  <td className="px-3 py-2">{p.customerName}</td>
                  <td className="px-3 py-2 text-right">{money(p.totalValue, p.currency)}</td>
                  <td className="px-3 py-2 text-xs text-gray-600">Sent {day(p.sentAt)}<br />{p.viewCount ? `Viewed ${p.viewCount}× (last ${day(p.lastViewedAt)})` : 'Not viewed'}</td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded-full text-xs capitalize ${STYLE[s]}`}>{s}</span>
                    {p.signedAt && <p className="text-xs text-gray-500 mt-1">{p.signedBy}, {day(p.signedAt)}</p>}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => router.push(`/cpq/proposals/${p.id}`)} className="p-1.5 rounded border border-gray-300" aria-label="Open proposal" title="Open proposal"><ExternalLink className="h-4 w-4" /></button>
                      {p.status === 'Sent' && <button onClick={() => recordView(p)} className="p-1.5 rounded border border-gray-300" aria-label="Customer viewed" title="Record that the customer viewed it"><Eye className="h-4 w-4" /></button>}
                      {open && <button onClick={() => setDialog({ kind: 'sign', p })} className="p-1.5 rounded border border-green-300 text-green-700" aria-label="Record signature" title="Record signature"><PenTool className="h-4 w-4" /></button>}
                      {open && ['Sent', 'Viewed'].includes(p.status) && <button onClick={() => setDialog({ kind: 'decline', p })} className="p-1.5 rounded border border-red-300 text-red-700" aria-label="Customer declined" title="Customer declined"><XCircle className="h-4 w-4" /></button>}
                      {s === 'signed' && <button onClick={() => router.push(`/cpq/proposals/${p.id}?print=1`)} className="p-1.5 rounded border border-gray-300" aria-label="Print signed copy" title="Print signed copy"><Printer className="h-4 w-4" /></button>}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {dialog?.kind === 'sign' && (
        <ReasonDialog title={`Signature on ${dialog.p.proposalNumber}`} label="Signed by (name and title)" submitLabel="Record signature" onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqProposalService.signProposal(dialog.p.id, t); setNotice({ kind: 'ok', text: 'Signature recorded' }); await load() }} />
      )}
      {dialog?.kind === 'decline' && (
        <ReasonDialog title={`${dialog.p.proposalNumber} declined`} label="Why the customer declined" submitLabel="Record decline" onClose={() => setDialog(null)}
          onSubmit={async (t) => { await cpqProposalService.recordProposalResponse(dialog.p.id, false, t); setNotice({ kind: 'ok', text: 'Decline recorded' }); await load() }} />
      )}
    </div>
  )
}

function Stat({ label, value, icon }: { label: string; value: React.ReactNode; icon: React.ReactNode }) {
  return (
    <div className="bg-white rounded-lg p-3 border border-gray-200 flex items-center justify-between">
      <div><p className="text-xs text-gray-600">{label}</p><p className="text-xl font-bold text-gray-900">{value}</p></div>
      {icon}
    </div>
  )
}
