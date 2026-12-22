'use client'

import { useState, useEffect, useCallback } from 'react'
import { Monitor, Laptop, Server, Printer, HardDrive, Cpu, AlertCircle, CheckCircle, MapPin, User, DollarSign, Settings, Eye, Edit, Search, Plus, Loader2, Clock } from 'lucide-react'
import { supportAssets, lifecycleOf, HARDWARE_CATEGORIES, HARDWARE_STATUSES, type SupportHardwareAssetRecord, type MaintenanceRecord } from '@/services/support-assets.service'
import { HardwareAssetModal, MaintenanceModal, RetireAssetModal } from '@/components/support/assets/AssetModals'

const categoryIcons: Record<string, typeof Monitor> = {
  Desktop: Monitor,
  Laptop: Laptop,
  Server: Server,
  Printer: Printer,
  'Network Device': Cpu,
  Storage: HardDrive,
  Other: Settings,
}

const getStatusColor = (status: string) => {
  switch (status) {
    case 'Active': return 'bg-blue-100 text-blue-700'
    case 'In Use': return 'bg-green-100 text-green-700'
    case 'In Storage': return 'bg-gray-100 text-gray-700'
    case 'Under Maintenance': return 'bg-yellow-100 text-yellow-700'
    case 'Retired': return 'bg-orange-100 text-orange-700'
    case 'Disposed': return 'bg-red-100 text-red-700'
    default: return 'bg-gray-100 text-gray-700'
  }
}

const getConditionColor = (condition: string) => {
  switch (condition) {
    case 'Excellent': return 'text-green-600'
    case 'Good': return 'text-blue-600'
    case 'Fair': return 'text-yellow-600'
    case 'Poor': return 'text-red-600'
    default: return 'text-gray-600'
  }
}

export default function HardwareAssets() {
  const [selectedCategory, setSelectedCategory] = useState<string>('All')
  const [selectedStatus, setSelectedStatus] = useState<string>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [assets, setAssets] = useState<SupportHardwareAssetRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [selected, setSelected] = useState<SupportHardwareAssetRecord | null>(null)
  const [history, setHistory] = useState<MaintenanceRecord[] | null>(null)
  const [editing, setEditing] = useState<SupportHardwareAssetRecord | null | undefined>(undefined)
  const [scheduling, setScheduling] = useState<SupportHardwareAssetRecord | null>(null)
  const [retiring, setRetiring] = useState<SupportHardwareAssetRecord | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      setAssets(await supportAssets.hardware.list())
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to load hardware assets')
      setAssets([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const openDetail = async (a: SupportHardwareAssetRecord) => {
    setSelected(a)
    setHistory(null)
    try {
      setHistory(await supportAssets.maintenance.list(a.id))
    } catch {
      setHistory([])
    }
  }

  const replace = (a: SupportHardwareAssetRecord) => {
    setAssets(prev => (prev.some(x => x.id === a.id) ? prev.map(x => (x.id === a.id ? a : x)) : [a, ...prev]))
    if (selected?.id === a.id) setSelected(a)
  }

  const ages = assets.map(a => lifecycleOf(a).ageYears).filter((n): n is number => n !== null)
  const stats = {
    totalAssets: assets.length,
    inUse: assets.filter(a => a.status === 'In Use').length,
    active: assets.filter(a => a.status === 'Active').length,
    maintenance: assets.filter(a => a.status === 'Under Maintenance').length,
    totalValue: assets.filter(a => a.status !== 'Disposed').reduce((sum, a) => sum + (a.purchase?.cost ?? 0), 0),
    avgAge: ages.length ? `${(ages.reduce((a, b) => a + b, 0) / (ages.length || 1)).toFixed(1)} years` : '—',
  }

  const q = searchQuery.toLowerCase()
  const filteredAssets = assets.filter(asset => {
    const matchesCategory = selectedCategory === 'All' || asset.category === selectedCategory
    const matchesStatus = selectedStatus === 'All' || asset.status === selectedStatus
    const matchesSearch = (asset.name ?? '').toLowerCase().includes(q) ||
      (asset.assetTag ?? '').toLowerCase().includes(q) ||
      (asset.serialNumber ?? '').toLowerCase().includes(q)
    return matchesCategory && matchesStatus && matchesSearch
  })

  const retired = (a: SupportHardwareAssetRecord) => ['Retired', 'Disposed'].includes(a.status)

  return (
    <div className="p-6 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Hardware Assets</h1>
          <p className="text-gray-600 mt-1">Manage and track hardware inventory</p>
        </div>
        <button onClick={() => setEditing(null)} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
          <Plus className="h-5 w-5" />
          Add Asset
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
          { label: 'Total Assets', value: stats.totalAssets, icon: Monitor, tone: 'text-blue-600' },
          { label: 'In Use', value: stats.inUse, icon: CheckCircle, tone: 'text-green-600' },
          { label: 'Active', value: stats.active, icon: Server, tone: 'text-blue-600' },
          { label: 'Maintenance', value: stats.maintenance, icon: AlertCircle, tone: 'text-yellow-600' },
          { label: 'Total Value', value: `$${((Number(stats.totalValue) || 0) / 1000).toFixed(1)}k`, icon: DollarSign, tone: 'text-green-600' },
          { label: 'Avg Age', value: stats.avgAge, icon: Clock, tone: 'text-purple-600' },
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
              placeholder="Search by name, tag or serial..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg">
            <option value="All">All Categories</option>
            {HARDWARE_CATEGORIES.map(c => <option key={c}>{c}</option>)}
          </select>
          <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg">
            <option value="All">All Statuses</option>
            {HARDWARE_STATUSES.map(c => <option key={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-gray-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading assets…</div>
        ) : filteredAssets.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            {assets.length === 0 ? 'No hardware assets yet. Add the first one.' : 'No assets match your filters.'}
          </div>
        ) : (
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                {['Asset', 'Category', 'Status', 'Assigned To', 'Location', 'Value', 'Lifecycle', 'Actions'].map(h => (
                  <th key={h} className="text-left p-4 text-sm font-medium text-gray-600">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {filteredAssets.map((asset) => {
                const Icon = categoryIcons[asset.category] ?? Settings
                const life = lifecycleOf(asset)
                return (
                  <tr key={asset.id} className="hover:bg-gray-50">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-blue-100 flex items-center justify-center"><Icon className="h-5 w-5 text-blue-600" /></div>
                        <div>
                          <p className="font-medium">{asset.name}</p>
                          <p className="text-sm text-gray-600">{asset.assetTag}</p>
                          <p className="text-xs text-gray-500">{asset.serialNumber}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4">
                      <p className="text-sm">{asset.category}</p>
                      <p className="text-xs text-gray-600">{[asset.manufacturer, asset.model].filter(Boolean).join(' ')}</p>
                    </td>
                    <td className="p-4">
                      <span className={`inline-block px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(asset.status)}`}>{asset.status}</span>
                      <p className={`text-xs mt-1 ${getConditionColor(asset.condition)}`}>{asset.condition}</p>
                    </td>
                    <td className="p-4">
                      {asset.assignedTo?.name ? (
                        <div className="flex items-start gap-1">
                          <User className="h-4 w-4 text-gray-400 mt-0.5" />
                          <div>
                            <p className="text-sm">{asset.assignedTo.name}</p>
                            <p className="text-xs text-gray-600">{asset.assignedTo.department}</p>
                          </div>
                        </div>
                      ) : <span className="text-sm text-gray-500">Unassigned</span>}
                    </td>
                    <td className="p-4">
                      <div className="flex items-start gap-1">
                        <MapPin className="h-4 w-4 text-gray-400 mt-0.5" />
                        <div>
                          <p className="text-sm">{asset.location?.building || '—'}</p>
                          <p className="text-xs text-gray-600">{asset.location?.room}</p>
                        </div>
                      </div>
                    </td>
                    <td className="p-4">
                      <p className="font-medium">${(asset.purchase?.cost ?? 0).toLocaleString()}</p>
                      <p className="text-xs text-gray-600">{life.depreciation}% deprec.</p>
                    </td>
                    <td className="p-4">
                      <p className="text-sm">{life.age}</p>
                      <p className="text-xs text-gray-600">{life.remaining} left</p>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <button onClick={() => openDetail(asset)} className="p-1 hover:bg-gray-100 rounded" title="View">
                          <Eye className="h-4 w-4 text-gray-600" />
                        </button>
                        <button onClick={() => setEditing(asset)} className="inline-flex items-center gap-1.5 px-3 py-2 hover:bg-gray-100 rounded-lg text-sm">
                          <Edit className="h-4 w-4 text-gray-600" />
                          <span className="text-gray-700">Edit</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {selected && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-40">
          <div className="bg-white rounded-lg shadow-xl max-w-3xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b px-3 py-2 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold">{selected.name}</h2>
                <p className="text-sm text-gray-600">{selected.assetTag}</p>
              </div>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-3 gap-3 text-sm">
                {[
                  ['Category', selected.category],
                  ['Manufacturer', selected.manufacturer],
                  ['Model', selected.model],
                  ['Serial Number', selected.serialNumber],
                  ['Status', selected.status],
                  ['Condition', selected.condition],
                  ['Location', [selected.location?.building, selected.location?.floor, selected.location?.room].filter(Boolean).join(', ')],
                  ['Assigned To', selected.assignedTo?.name ? `${selected.assignedTo.name} (${selected.assignedTo.department || '—'})` : 'Unassigned'],
                  ['Purchased', selected.purchase?.date],
                  ['Cost', `$${(selected.purchase?.cost ?? 0).toLocaleString()}`],
                  ['Book value', `$${lifecycleOf(selected).bookValue.toLocaleString()}`],
                  ['Warranty until', selected.purchase?.warrantyExpiry],
                  ['Expected life', selected.lifecycle?.expectedLife],
                  ['Last service', selected.maintenance?.lastService],
                  ['Next service', selected.maintenance?.nextService],
                ].map(([k, v]) => (
                  <div key={k}><p className="text-gray-600">{k}</p><p className="font-medium">{v || '—'}</p></div>
                ))}
              </div>
              {selected.specifications && Object.keys(selected.specifications).length > 0 && (
                <div>
                  <h3 className="font-semibold mb-2">Specifications</h3>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    {Object.entries(selected.specifications).map(([k, v]) => (
                      <div key={k}><span className="text-gray-600 capitalize">{k}: </span>{v}</div>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <h3 className="font-semibold mb-2">Maintenance History</h3>
                {history === null ? (
                  <p className="text-sm text-gray-500">Loading…</p>
                ) : history.length === 0 ? (
                  <p className="text-sm text-gray-500">No maintenance recorded.</p>
                ) : (
                  <ul className="divide-y border rounded-lg text-sm">
                    {history.map(m => (
                      <li key={m.id} className="flex justify-between p-2">
                        <span>{m.maintenanceNumber} · {m.maintenanceType} · due {m.dueDate}</span>
                        <span className="text-gray-600">{m.status}{m.actualCost != null ? ` · $${m.actualCost}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex gap-3 pt-4 border-t">
                <button onClick={() => setEditing(selected)} className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
                  Edit Asset
                </button>
                <button
                  onClick={() => setScheduling(selected)}
                  disabled={retired(selected)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                >
                  Schedule Maintenance
                </button>
                <button
                  onClick={() => setRetiring(selected)}
                  disabled={selected.status === 'Disposed'}
                  className="px-4 py-2 border border-red-300 text-red-600 rounded-lg hover:bg-red-50 disabled:opacity-50"
                >
                  Retire Asset
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {editing !== undefined && (
        <HardwareAssetModal
          asset={editing}
          onClose={() => setEditing(undefined)}
          onSaved={(a) => { replace(a); setEditing(undefined); setNotice(`${a.name} saved.`) }}
        />
      )}
      {scheduling && (
        <MaintenanceModal
          assets={assets}
          presetAssetId={scheduling.id}
          onClose={() => setScheduling(null)}
          onSaved={async (m) => {
            setScheduling(null)
            setNotice(`Maintenance ${m.maintenanceNumber} scheduled for ${m.dueDate}.`)
            await load()
            if (selected) openDetail({ ...selected, maintenance: { ...(selected.maintenance ?? { lastService: '', serviceCount: 0 }), nextService: m.dueDate } })
          }}
        />
      )}
      {retiring && (
        <RetireAssetModal
          asset={retiring}
          onClose={() => setRetiring(null)}
          onSaved={(a) => { replace(a); setRetiring(null); setNotice(`${a.name} is now ${(a.status ?? '').toLowerCase()}.`) }}
        />
      )}
    </div>
  )
}
