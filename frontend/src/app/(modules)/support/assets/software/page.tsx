'use client'

import { percentOf } from '@/lib/date-text';
import { useState, useEffect, useCallback } from 'react'
import { Package, Shield, Code, Database, Cloud, AlertCircle, CheckCircle, DollarSign, Eye, RefreshCw, Search, Plus, Users, Loader2, Calendar } from 'lucide-react'
import { supportAssets, daysUntil, type SupportSoftwareAssetRecord } from '@/services/support-assets.service'
import { LicensesModal, RenewModal, SoftwareModal } from '@/components/support/assets/AssetModals'

const categoryIcons: Record<string, typeof Package> = {
  'Operating System': Shield,
  Productivity: Package,
  Development: Code,
  Security: Shield,
  Database: Database,
  'Cloud Service': Cloud,
  Other: Package,
}

/** Compliance from licence counts: over-deployed is non-compliant, ≥95% used is a warning. */
const complianceOf = (s: SupportSoftwareAssetRecord) => {
  const total = s.licenses?.total ?? 0
  const used = s.licenses?.used ?? 0
  if (used > total) return 'Non-Compliant'
  if (s.compliance?.status === 'Non-Compliant') return 'Non-Compliant'
  if (total > 0 && used / total >= 0.95) return 'Warning'
  return s.compliance?.status || 'Compliant'
}

const getComplianceColor = (status: string) => {
  switch (status) {
    case 'Compliant': return 'bg-green-100 text-green-700'
    case 'Warning': return 'bg-yellow-100 text-yellow-700'
    case 'Non-Compliant': return 'bg-red-100 text-red-700'
    default: return 'bg-gray-100 text-gray-700'
  }
}

const getUtilizationColor = (percentage: number) => {
  if (percentage >= 95) return 'text-red-600'
  if (percentage >= 85) return 'text-yellow-600'
  return 'text-green-600'
}

export default function SoftwareAssets() {
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedCompliance, setSelectedCompliance] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [items, setItems] = useState<SupportSoftwareAssetRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [selected, setSelected] = useState<SupportSoftwareAssetRecord | null>(null)
  const [editing, setEditing] = useState<SupportSoftwareAssetRecord | null | undefined>(undefined)
  const [licensing, setLicensing] = useState<SupportSoftwareAssetRecord | null>(null)
  const [renewing, setRenewing] = useState<SupportSoftwareAssetRecord | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      setItems(await supportAssets.software.list())
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to load software')
      setItems([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const replace = (s: SupportSoftwareAssetRecord, msg: string) => {
    setItems(prev => (prev.some(x => x.id === s.id) ? prev.map(x => (x.id === s.id ? s : x)) : [s, ...prev]))
    if (selected?.id === s.id) setSelected(s)
    setNotice(msg)
  }

  const stats = {
    totalSoftware: items.length,
    totalLicenses: items.reduce((sum, s) => sum + (s.licenses?.total ?? 0), 0),
    usedLicenses: items.reduce((sum, s) => sum + (s.licenses?.used ?? 0), 0),
    totalAnnualCost: items.reduce((sum, s) => sum + (s.cost?.totalAnnual ?? 0), 0),
    compliant: items.filter(s => complianceOf(s) === 'Compliant').length,
    renewingSoon: items.filter(s => {
      const d = daysUntil(s.contract?.renewalDate)
      return d !== null && d <= 60
    }).length,
  }

  const categories = ['All', ...Array.from(new Set([...Object.keys(categoryIcons), ...items.map(s => s.category).filter(Boolean)]))]
  const q = searchQuery.toLowerCase()
  const filtered = items.filter(s => {
    const matchesCategory = selectedCategory === 'All' || s.category === selectedCategory
    const matchesCompliance = selectedCompliance === 'All' || complianceOf(s) === selectedCompliance
    const matchesSearch = (s.name ?? '').toLowerCase().includes(q) || (s.vendor ?? '').toLowerCase().includes(q)
    return matchesCategory && matchesCompliance && matchesSearch
  })

  return (
    <div className="p-6 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Software Assets</h1>
          <p className="text-gray-600 mt-1">Licences, subscriptions and contracts</p>
        </div>
        <button onClick={() => setEditing(null)} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
          <Plus className="h-5 w-5" />
          Add Software
        </button>
      </div>

      {loadError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {loadError}
          <button onClick={load} className="ml-auto underline">Retry</button>
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          <CheckCircle className="h-4 w-4" /> {notice}
          <button onClick={() => setNotice(null)} className="ml-auto">✕</button>
        </div>
      )}

      <div className="grid grid-cols-6 gap-2">
        {[
          { label: 'Software Titles', value: stats.totalSoftware, icon: Package, tone: 'text-blue-600' },
          { label: 'Total Licences', value: stats.totalLicenses, icon: Users, tone: 'text-purple-600' },
          { label: 'In Use', value: stats.usedLicenses, icon: CheckCircle, tone: 'text-green-600' },
          { label: 'Annual Cost', value: `$${((Number(stats.totalAnnualCost) || 0) / 1000).toFixed(1)}k`, icon: DollarSign, tone: 'text-green-600' },
          { label: 'Compliant', value: stats.compliant, icon: Shield, tone: 'text-green-600' },
          { label: 'Renewing ≤60d', value: stats.renewingSoon, icon: Calendar, tone: 'text-orange-600' },
        ].map(card => (
          <div key={card.label} className="bg-white rounded-lg shadow-sm border p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">{card.label}</p>
                <p className="text-2xl font-bold mt-1">{card.value}</p>
              </div>
              <card.icon className={`h-8 w-8 ${card.tone}`} />
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-lg shadow-sm border p-3">
        <div className="grid grid-cols-3 gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-gray-400" />
            <input
              type="text"
              placeholder="Search software or vendor..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border rounded-lg"
            />
          </div>
          <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="px-4 py-2 border rounded-lg">
            {categories.map(c => <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>)}
          </select>
          <select value={selectedCompliance} onChange={(e) => setSelectedCompliance(e.target.value)} className="px-4 py-2 border rounded-lg">
            <option value="All">All Compliance</option>
            <option value="Compliant">Compliant</option>
            <option value="Warning">Warning</option>
            <option value="Non-Compliant">Non-Compliant</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 p-12 text-gray-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading software…</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-lg border p-12 text-center text-gray-500">
          {items.length === 0 ? 'No software recorded yet. Add the first title.' : 'No software matches your filters.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {filtered.map((s) => {
            const Icon = categoryIcons[s.category] ?? Package
            const total = s.licenses?.total ?? 0
            const used = s.licenses?.used ?? 0
            const pct = total ? percentOf(used, total) : 0
            const compliance = complianceOf(s)
            const renewIn = daysUntil(s.contract?.renewalDate)
            return (
              <div key={s.id} className="bg-white rounded-lg shadow-sm border p-3">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-lg bg-blue-100 flex items-center justify-center"><Icon className="h-6 w-6 text-blue-600" /></div>
                    <div>
                      <h3 className="font-semibold">{s.name}</h3>
                      <p className="text-sm text-gray-600">{s.vendor}</p>
                    </div>
                  </div>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${getComplianceColor(compliance)}`}>{compliance}</span>
                </div>
                <div className="grid grid-cols-2 gap-3 mb-2 pb-4 border-b text-sm">
                  <div><p className="text-xs text-gray-600">Version</p><p className="font-medium">{s.version || '—'}</p></div>
                  <div><p className="text-xs text-gray-600">Licence Type</p><p className="font-medium">{s.licenseType}</p></div>
                  <div><p className="text-xs text-gray-600">Category</p><p className="font-medium">{s.category}</p></div>
                  <div><p className="text-xs text-gray-600">Deployment</p><p className="font-medium">{s.deployment?.type || '—'}</p></div>
                </div>
                <div className="mb-2">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm text-gray-600">Licence Usage</span>
                    <span className={`text-sm font-bold ${getUtilizationColor(pct)}`}>{pct}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div className={`h-2 rounded-full ${pct >= 95 ? 'bg-red-500' : pct >= 85 ? 'bg-yellow-500' : 'bg-green-500'}`} style={{ width: `${Math.min(100, pct)}%` }} />
                  </div>
                  <div className="flex justify-between text-xs text-gray-500 mt-1">
                    <span>{used} used</span>
                    <span>{total - used} available</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 mb-2 text-sm">
                  <div><p className="text-xs text-gray-600">Annual Cost</p><p className="text-lg font-bold">${(s.cost?.totalAnnual ?? 0).toLocaleString()}</p></div>
                  <div>
                    <p className="text-xs text-gray-600">Renewal Date</p>
                    <p className="font-medium">{s.contract?.renewalDate || '—'}</p>
                    {renewIn !== null && renewIn <= 60 && (
                      <p className={`text-xs ${renewIn < 0 ? 'text-red-600' : 'text-orange-600'}`}>{renewIn < 0 ? `expired ${-renewIn} days ago` : `in ${renewIn} days`}</p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => setSelected(s)} className="flex-1 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm flex items-center justify-center gap-2">
                    <Eye className="h-4 w-4" /> View Details
                  </button>
                  <button onClick={() => setRenewing(s)} className="flex-1 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm flex items-center justify-center gap-2">
                    <RefreshCw className="h-4 w-4" /> Renew
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-40">
          <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b px-3 py-2 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold">{selected.name}</h2>
                <p className="text-sm text-gray-600">{selected.vendor} {selected.version}</p>
              </div>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-3 gap-3 text-sm">
                {[
                  ['Category', selected.category],
                  ['Licence type', selected.licenseType],
                  ['Compliance', complianceOf(selected)],
                  ['Licences', `${selected.licenses?.used ?? 0} / ${selected.licenses?.total ?? 0}`],
                  ['Per licence', `$${selected.cost?.perLicense ?? 0} (${selected.cost?.billingCycle ?? '—'})`],
                  ['Annual cost', `$${(selected.cost?.totalAnnual ?? 0).toLocaleString()}`],
                  ['Deployment', selected.deployment?.type],
                  ['Installs', String(selected.deployment?.installCount ?? '')],
                  ['Last deployed', selected.deployment?.lastDeployed],
                  ['Contract start', selected.contract?.startDate],
                  ['Renewal', selected.contract?.renewalDate],
                  ['Vendor contact', [selected.contract?.contactPerson, selected.contract?.contactEmail].filter(Boolean).join(' · ')],
                  ['Support', [selected.support?.level, selected.support?.supportHours].filter(Boolean).join(' · ')],
                  ['Support until', selected.support?.expiryDate],
                  ['Last audit', selected.compliance?.lastAudit],
                ].map(([k, v]) => (
                  <div key={k}><p className="text-gray-600">{k}</p><p className="font-medium">{v || '—'}</p></div>
                ))}
              </div>
              <div className="flex gap-3 pt-4 border-t">
                <button onClick={() => setEditing(selected)} className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">Edit Software</button>
                <button onClick={() => setLicensing(selected)} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Manage Licenses</button>
                <button onClick={() => setRenewing(selected)} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">Renew Contract</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {editing !== undefined && (
        <SoftwareModal software={editing} onClose={() => setEditing(undefined)}
          onSaved={(s) => { setEditing(undefined); replace(s, `${s.name} saved.`) }} />
      )}
      {licensing && (
        <LicensesModal software={licensing} onClose={() => setLicensing(null)}
          onSaved={(s) => { setLicensing(null); replace(s, `Licences for ${s.name} updated.`) }} />
      )}
      {renewing && (
        <RenewModal software={renewing} onClose={() => setRenewing(null)}
          onSaved={(s) => { setRenewing(null); replace(s, `${s.name} renewed until ${s.contract?.renewalDate}.`) }} />
      )}
    </div>
  )
}
