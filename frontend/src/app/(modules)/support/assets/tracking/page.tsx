'use client'

import { dateTimeText } from '@/lib/date-text';
import { useState, useEffect, useCallback } from 'react'
import { MapPin, Package, User, Calendar, CheckCircle, Clock, AlertCircle, Truck, Eye, Search, Plus, History, Loader2, ArrowRight } from 'lucide-react'
import {
  supportAssets,
  MOVEMENT_TYPES,
  type AssetPlace,
  type MovementRecord,
  type SupportHardwareAssetRecord,
} from '@/services/support-assets.service'
import { MovementModal } from '@/components/support/assets/AssetModals'

const placeText = (p: AssetPlace | null | undefined) =>
  [p?.building || p?.location, p?.floor, p?.room].filter(Boolean).join(', ') || '—'

const getStatusColor = (status: string) => {
  switch (status) {
    case 'Pending': return 'bg-yellow-100 text-yellow-700'
    case 'In Transit': return 'bg-blue-100 text-blue-700'
    case 'Completed': return 'bg-green-100 text-green-700'
    case 'Cancelled': return 'bg-gray-100 text-gray-700'
    default: return 'bg-gray-100 text-gray-700'
  }
}

const fmt = (d: string | null | undefined) => (d ? dateTimeText(d) : '—')

export default function AssetTracking() {
  const [selectedType, setSelectedType] = useState<string>('All')
  const [selectedStatus, setSelectedStatus] = useState<string>('All')
  const [searchQuery, setSearchQuery] = useState('')

  const [movements, setMovements] = useState<MovementRecord[]>([])
  const [assets, setAssets] = useState<SupportHardwareAssetRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [selected, setSelected] = useState<MovementRecord | null>(null)
  const [history, setHistory] = useState<{ asset: string; rows: MovementRecord[] } | null>(null)
  const [creating, setCreating] = useState(false)

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const [m, a] = await Promise.all([supportAssets.movements.list(), supportAssets.hardware.list()])
      setMovements(m)
      setAssets(a)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load asset movements')
      setMovements([])
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const act = async (m: MovementRecord, fn: () => Promise<unknown>) => {
    if (busyId) return
    setBusyId(m.id)
    setActionError(null)
    try {
      await fn()
      const rows = await supportAssets.movements.list()
      setMovements(rows)
      if (selected) setSelected(rows.find(r => r.id === selected.id) ?? null)
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Action failed')
    } finally {
      setBusyId(null)
    }
  }

  const cancel = (m: MovementRecord) => {
    const reason = window.prompt(`Cancel ${m.movementNumber}? Reason:`)
    if (reason === null) return
    act(m, () => supportAssets.movements.cancel(m.id, reason || undefined))
  }

  const showHistory = async (m: MovementRecord) => {
    setActionError(null)
    try {
      setHistory({ asset: `${m.assetTag ?? ''} ${m.assetName ?? ''}`.trim(), rows: await supportAssets.movements.list(m.assetId) })
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not load the history')
    }
  }

  const weekAgo = Date.now() - 7 * 86400000
  const stats = {
    total: movements.length,
    pending: movements.filter(m => m.status === 'Pending').length,
    inTransit: movements.filter(m => m.status === 'In Transit').length,
    completedWeek: movements.filter(m => m.status === 'Completed' && m.completedAt && new Date(m.completedAt).getTime() > weekAgo).length,
    assignments: movements.filter(m => m.movementType === 'Assignment').length,
    disposals: movements.filter(m => m.movementType === 'Disposal').length,
  }

  const q = searchQuery.toLowerCase()
  const filtered = movements.filter(m => {
    const matchesType = selectedType === 'All' || m.movementType === selectedType
    const matchesStatus = selectedStatus === 'All' || m.status === selectedStatus
    const matchesSearch = (m.assetName ?? '').toLowerCase().includes(q) ||
      (m.assetTag ?? '').toLowerCase().includes(q) ||
      (m.movementNumber ?? '').toLowerCase().includes(q)
    return matchesType && matchesStatus && matchesSearch
  })

  const ActionButtons = ({ m, large }: { m: MovementRecord; large?: boolean }) => {
    const cls = large ? 'flex-1 px-4 py-2 rounded-lg' : 'px-3 py-1.5 rounded-lg text-sm'
    return (
      <>
        {m.status === 'Pending' && (
          <button onClick={() => act(m, () => supportAssets.movements.start(m.id))} disabled={busyId === m.id} className={`${cls} bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50`}>
            Start Movement
          </button>
        )}
        {(m.status === 'Pending' || m.status === 'In Transit') && (
          <>
            <button onClick={() => act(m, () => supportAssets.movements.complete(m.id))} disabled={busyId === m.id} className={`${cls} bg-green-600 text-white hover:bg-green-700 disabled:opacity-50`}>
              Mark as Completed
            </button>
            <button onClick={() => cancel(m)} disabled={busyId === m.id} className={`${cls} border border-gray-300 hover:bg-gray-50 disabled:opacity-50`}>
              Cancel
            </button>
          </>
        )}
      </>
    )
  }

  return (
    <div className="p-6 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Asset Tracking</h1>
          <p className="text-gray-600 mt-1">Track asset movements, assignments and returns</p>
        </div>
        <button onClick={() => setCreating(true)} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
          <Plus className="h-5 w-5" />
          New Movement
        </button>
      </div>

      {(loadError || actionError) && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {loadError || actionError}
          {loadError && <button onClick={load} className="ml-auto underline">Retry</button>}
        </div>
      )}

      <div className="grid grid-cols-6 gap-2">
        {[
          { label: 'Total Movements', value: stats.total, icon: Package, tone: 'text-blue-600' },
          { label: 'Pending', value: stats.pending, icon: Clock, tone: 'text-yellow-600' },
          { label: 'In Transit', value: stats.inTransit, icon: Truck, tone: 'text-blue-600' },
          { label: 'Completed (7d)', value: stats.completedWeek, icon: CheckCircle, tone: 'text-green-600' },
          { label: 'Assignments', value: stats.assignments, icon: User, tone: 'text-purple-600' },
          { label: 'Disposals', value: stats.disposals, icon: AlertCircle, tone: 'text-red-600' },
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
              placeholder="Search by asset, tag or movement number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <select value={selectedType} onChange={(e) => setSelectedType(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg">
            <option value="All">All Types</option>
            {MOVEMENT_TYPES.map(t => <option key={t}>{t}</option>)}
          </select>
          <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg">
            <option value="All">All Statuses</option>
            {['Pending', 'In Transit', 'Completed', 'Cancelled'].map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-gray-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading movements…</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-gray-500">{movements.length === 0 ? 'No asset movements yet.' : 'No movements match your filters.'}</div>
        ) : (
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                {['Movement', 'Asset', 'Type', 'From', 'To', 'Requested', 'Status', 'Actions'].map(h => (
                  <th key={h} className="text-left p-4 text-sm font-medium text-gray-600">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {filtered.map(m => (
                <tr key={m.id} className="hover:bg-gray-50">
                  <td className="p-4 text-sm font-mono">{m.movementNumber}</td>
                  <td className="p-4"><p className="font-medium">{m.assetName}</p><p className="text-xs text-gray-600">{m.assetTag}</p></td>
                  <td className="p-4 text-sm">{m.movementType}</td>
                  <td className="p-4 text-sm">
                    <div className="flex items-start gap-1"><MapPin className="h-4 w-4 text-gray-400 mt-0.5" /><div>{placeText(m.fromPlace)}{m.fromPlace?.person && <p className="text-xs text-gray-600">{m.fromPlace.person}</p>}</div></div>
                  </td>
                  <td className="p-4 text-sm">
                    <div className="flex items-start gap-1"><MapPin className="h-4 w-4 text-blue-500 mt-0.5" /><div>{placeText(m.toPlace)}{m.toPlace?.person && <p className="text-xs text-gray-600">{m.toPlace.person}</p>}</div></div>
                  </td>
                  <td className="p-4 text-sm">
                    <div className="flex items-center gap-1"><Calendar className="h-4 w-4 text-gray-400" />{m.scheduledDate ?? '—'}</div>
                    {m.requestedBy && <p className="text-xs text-gray-600">{m.requestedBy}</p>}
                  </td>
                  <td className="p-4"><span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(m.status)}`}>{m.status}</span></td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <button onClick={() => setSelected(m)} className="p-1 hover:bg-gray-100 rounded" title="View"><Eye className="h-4 w-4 text-gray-600" /></button>
                      <button onClick={() => showHistory(m)} className="inline-flex items-center gap-1 px-2 py-1 hover:bg-gray-100 rounded text-sm">
                        <History className="h-4 w-4 text-gray-600" /> History
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {selected && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-40">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b px-3 py-2 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-semibold">{selected.movementNumber} · {selected.movementType}</h2>
                <p className="text-sm text-gray-600">{selected.assetTag} {selected.assetName}</p>
              </div>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            <div className="p-6 space-y-4">
              <div className="flex items-center gap-3 text-sm">
                <div className="flex-1 rounded-lg border p-3">
                  <p className="text-xs text-gray-500 mb-1">From</p>
                  <p className="font-medium">{placeText(selected.fromPlace)}</p>
                  {selected.fromPlace?.person && <p className="text-gray-600">{selected.fromPlace.person}</p>}
                </div>
                <ArrowRight className="h-5 w-5 text-gray-400" />
                <div className="flex-1 rounded-lg border p-3">
                  <p className="text-xs text-gray-500 mb-1">To</p>
                  <p className="font-medium">{placeText(selected.toPlace)}</p>
                  {selected.toPlace?.person && <p className="text-gray-600">{selected.toPlace.person} {selected.toPlace.department ? `(${selected.toPlace.department})` : ''}</p>}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3 text-sm">
                {[
                  ['Status', selected.status],
                  ['Requested by', [selected.requestedBy, selected.requestedByDepartment].filter(Boolean).join(', ')],
                  ['Scheduled', selected.scheduledDate],
                  ['Created', fmt(selected.createdAt)],
                  ['Started', fmt(selected.startedAt)],
                  ['Completed', fmt(selected.completedAt)],
                ].map(([k, v]) => (
                  <div key={k}><p className="text-gray-600">{k}</p><p className="font-medium">{v || '—'}</p></div>
                ))}
              </div>
              {selected.notes && <p className="text-sm text-gray-700 whitespace-pre-wrap">{selected.notes}</p>}
              {selected.cancelReason && <p className="text-sm text-red-700">Cancelled: {selected.cancelReason}</p>}
              <div className="flex gap-3 pt-4 border-t">
                <ActionButtons m={selected} large />
                <button onClick={() => showHistory(selected)} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
                  View History
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {history && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[80vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b px-3 py-2 flex items-center justify-between">
              <h2 className="text-lg font-semibold">Movement history — {history.asset}</h2>
              <button onClick={() => setHistory(null)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            <ul className="divide-y text-sm">
              {(history.rows ?? []).map(h => (
                <li key={h.id} className="p-3 flex justify-between gap-3">
                  <div>
                    <p className="font-medium">{h.movementNumber} · {h.movementType}</p>
                    <p className="text-gray-600">{placeText(h.fromPlace)} → {placeText(h.toPlace)}{h.toPlace?.person ? ` (${h.toPlace.person})` : ''}</p>
                  </div>
                  <div className="text-right">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(h.status)}`}>{h.status}</span>
                    <p className="text-xs text-gray-500 mt-1">{fmt(h.completedAt ?? h.createdAt)}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {creating && (
        <MovementModal
          assets={assets}
          onClose={() => setCreating(false)}
          onSaved={async () => { setCreating(false); setMovements(await supportAssets.movements.list()) }}
        />
      )}
    </div>
  )
}
