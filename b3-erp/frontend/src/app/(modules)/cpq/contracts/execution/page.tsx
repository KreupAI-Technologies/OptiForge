'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { FileCheck, Search, Download, CheckCircle, Clock, AlertTriangle, RefreshCw, Eye, Mail, Printer, PenTool } from 'lucide-react'
import { cpqContractService, Contract, CONTRACT_STATUS_STYLE } from '@/services/cpq/cpq-contract.service'
import { errorText } from '@/services/cpq/http'
import { exportToCsv } from '@/lib/export'
import { Notice, NoticeState, money, day } from '@/components/cpq/CpqUi'
import { RenewDialog } from '@/components/cpq/ContractDialogs'

const EXECUTION = ['Sent for Signature', 'Partially Signed', 'Fully Signed', 'Active', 'Expired', 'Terminated', 'Renewed']
const DAY = 86_400_000

type Tab = 'all' | 'signature' | 'active' | 'expiring' | 'ended' | 'renewable'

export default function CPQContractsExecutionPage() {
  const router = useRouter()
  const [contracts, setContracts] = useState<Contract[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState<NoticeState>(null)
  const [tab, setTab] = useState<Tab>('all')
  const [search, setSearch] = useState('')
  const [renewing, setRenewing] = useState<Contract | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const all = await cpqContractService.findAllContracts()
      setContracts(all.filter((c) => EXECUTION.includes(c.status)))
    } catch (err) {
      setNotice({ kind: 'error', text: errorText(err, 'Could not load contracts') })
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const daysLeft = (c: Contract) => (c.endDate ? Math.ceil((new Date(c.endDate).getTime() - Date.now()) / DAY) : null)
  const expiring = (c: Contract) => {
    const d = daysLeft(c)
    return c.status === 'Active' && d !== null && d <= Math.max(60, Number(c.renewalNoticeDays) || 0)
  }
  const inTab = (c: Contract, t: Tab) =>
    t === 'all' ||
    (t === 'signature' && ['Sent for Signature', 'Partially Signed', 'Fully Signed'].includes(c.status)) ||
    (t === 'active' && c.status === 'Active') ||
    (t === 'expiring' && expiring(c)) ||
    (t === 'ended' && ['Expired', 'Terminated', 'Renewed'].includes(c.status)) ||
    (t === 'renewable' && ['Active', 'Expired'].includes(c.status))
  const shown = useMemo(() => {
    const term = search.trim().toLowerCase()
    return contracts.filter((c) => inTab(c, tab) && (!term || [c.contractNumber, c.name, c.customerName].some((v) => v?.toLowerCase().includes(term))))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contracts, tab, search])

  const tabs: { key: Tab; label: string }[] = [
    { key: 'all', label: 'All Contracts' },
    { key: 'signature', label: 'In Signature' },
    { key: 'active', label: 'Active' },
    { key: 'expiring', label: 'Expiring' },
    { key: 'ended', label: 'Ended' },
    { key: 'renewable', label: 'Renewable' },
  ]

  return (
    <div className="w-full h-full px-4 py-2">
      <Notice notice={notice} onClose={() => setNotice(null)} />
      <div className="mb-3 flex justify-end">
        <button
          onClick={() =>
            exportToCsv('contract-execution', shown.map((c) => ({
              contract: c.contractNumber, name: c.name, customer: c.customerName ?? '', status: c.status, value: Number(c.totalValue), currency: c.currency,
              start: c.startDate ?? '', end: c.endDate ?? '', daysLeft: daysLeft(c) ?? '',
              signed: (c.signatories ?? []).filter((s) => s.signatureStatus === 'signed').length, signatories: (c.signatories ?? []).length,
            })))
          }
          disabled={!shown.length}
          className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2 disabled:opacity-50"
        >
          <Download className="h-4 w-4" /> Export
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
        <Stat icon={<PenTool className="h-6 w-6 text-blue-600" />} label="In signature" value={contracts.filter((c) => inTab(c, 'signature')).length} />
        <Stat icon={<CheckCircle className="h-6 w-6 text-green-600" />} label="Active" value={contracts.filter((c) => c.status === 'Active').length} />
        <Stat icon={<AlertTriangle className="h-6 w-6 text-orange-600" />} label="Expiring" value={contracts.filter(expiring).length} />
        <Stat icon={<FileCheck className="h-6 w-6 text-purple-600" />} label="Active value" value={money(contracts.filter((c) => c.status === 'Active').reduce((s, c) => s + Number(c.totalValue || 0), 0))} />
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`px-3 py-1.5 rounded-lg border text-sm ${tab === t.key ? 'bg-blue-100 border-blue-200 text-blue-700' : 'bg-white border-gray-300 hover:bg-gray-50'}`}>
            {t.label} ({contracts.filter((c) => inTab(c, t.key)).length})
          </button>
        ))}
        <div className="relative ml-auto w-full md:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search contracts…" className="w-full pl-9 pr-3 py-1.5 border border-gray-300 rounded-lg text-sm" />
        </div>
      </div>

      {loading && <p className="text-sm text-gray-500">Loading contracts…</p>}
      {!loading && !shown.length && <p className="rounded-lg border bg-gray-50 p-4 text-sm text-gray-600">No contracts in execution.</p>}
      <div className="space-y-3">
        {shown.map((c) => {
          const left = daysLeft(c)
          const signers = c.signatories ?? []
          const signed = signers.filter((s) => s.signatureStatus === 'signed').length
          const customerEmail = signers.find((s) => s.organization && s.organization === c.customerName)?.email ?? signers[0]?.email
          return (
            <div key={c.id} className="bg-white rounded-lg border border-gray-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-gray-900">{c.contractNumber} · {c.name}</p>
                  <p className="text-sm text-gray-600">{c.customerName} · {money(c.totalValue, c.currency)}</p>
                  <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                    <Clock className="h-3 w-3" /> {day(c.startDate)} to {day(c.endDate)}
                    {left !== null && c.status === 'Active' && <span className={left < 0 ? 'text-red-600' : left <= 60 ? 'text-orange-600' : ''}> · {left < 0 ? `${-left} days overdue` : `${left} days left`}</span>}
                  </p>
                  {signers.length > 0 && <p className="text-xs text-gray-500">Signatures: {signed}/{signers.length}</p>}
                </div>
                <span className={`px-2 py-1 rounded-full text-xs font-medium ${CONTRACT_STATUS_STYLE[c.status] ?? ''}`}>{c.status}</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => router.push(`/cpq/contracts/${c.id}`)} className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
                  <Eye className="h-4 w-4" /> View Contract
                </button>
                {inTab(c, 'renewable') && (
                  <button onClick={() => setRenewing(c)} className="px-3 py-1.5 text-sm rounded-lg border border-blue-300 text-blue-700 flex items-center gap-1">
                    <RefreshCw className="h-4 w-4" /> Renew
                  </button>
                )}
                {customerEmail && (
                  <a href={`mailto:${customerEmail}?subject=${encodeURIComponent(`Contract ${c.contractNumber}`)}`} className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 flex items-center gap-1">
                    <Mail className="h-4 w-4" /> Contact Customer
                  </a>
                )}
                <button onClick={() => router.push(`/cpq/contracts/${c.id}?print=1`)} className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 flex items-center gap-1">
                  <Printer className="h-4 w-4" /> Print
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {renewing && (
        <RenewDialog contract={renewing} onClose={() => setRenewing(null)} onDone={(c) => router.push(`/cpq/contracts/${c.id}`)} />
      )}
    </div>
  )
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-3 flex items-center justify-between">
      <div>
        <p className="text-xs text-gray-500">{label}</p>
        <p className="text-xl font-bold text-gray-900">{value}</p>
      </div>
      {icon}
    </div>
  )
}
