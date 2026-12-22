'use client'

import { dateTimeText } from '@/lib/date-text';
import { useState, useEffect, useCallback } from 'react'
import { Wrench, Calendar, CheckCircle, AlertCircle, Clock, DollarSign, User, Eye, Plus, Search, Loader2, XCircle } from 'lucide-react'
import {
  supportAssets,
  daysUntil,
  MAINTENANCE_PRIORITIES,
  type MaintenanceRecord,
  type SupportHardwareAssetRecord,
} from '@/services/support-assets.service'
import { CompleteMaintenanceModal, MaintenanceModal } from '@/components/support/assets/AssetModals'

type DisplayStatus = MaintenanceRecord['status'] | 'Overdue'

/** Open work past its due date shows as overdue. */
const displayStatus = (m: MaintenanceRecord): DisplayStatus =>
  m.status === 'Scheduled' && (daysUntil(m.dueDate) ?? 0) < 0 ? 'Overdue' : m.status

const getStatusColor = (status: string) => {
  switch (status) {
    case 'Scheduled': return 'bg-blue-100 text-blue-700'
    case 'In Progress': return 'bg-yellow-100 text-yellow-700'
    case 'Completed': return 'bg-green-100 text-green-700'
    case 'Overdue': return 'bg-red-100 text-red-700'
    default: return 'bg-gray-100 text-gray-700'
  }
}

const getPriorityColor = (priority: string) => {
  switch (priority) {
    case 'Critical': return 'text-red-600'
    case 'High': return 'text-orange-600'
    case 'Medium': return 'text-yellow-600'
    case 'Low': return 'text-green-600'
    default: return 'text-gray-600'
  }
}

const money = (n: number | null | undefined) => `$${Number(n ?? 0).toLocaleString()}`

export default function AssetMaintenance() {
  const [selectedPriority, setSelectedPriority] = useState<string>('All')
  const [selectedStatus, setSelectedStatus] = useState<string>('All')
  const [searchQuery, setSearchQuery] = useState('')

  const [schedules, setSchedules] = useState<MaintenanceRecord[]>([])
  const [assets, setAssets] = useState<SupportHardwareAssetRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [selected, setSelected] = useState<MaintenanceRecord | null>(null)
  const [fullHistory, setFullHistory] = useState<MaintenanceRecord[] | null>(null)
  const [editing, setEditing] = useState<MaintenanceRecord | null | undefined>(undefined)
  const [completing, setCompleting] = useState<MaintenanceRecord | null>(null)

  const load = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const [m, a] = await Promise.all([supportAssets.maintenance.list(), supportAssets.hardware.list()])
      setSchedules(m)
      setAssets(a)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load maintenance schedules')
      setSchedules([])
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const refreshSelected = (rows: MaintenanceRecord[]) => {
    if (selected) setSelected(rows.find(r => r.id === selected.id) ?? null)
  }

  const act = async (m: MaintenanceRecord, fn: () => Promise<unknown>) => {
    if (busyId) return
    setBusyId(m.id)
    setActionError(null)
    try {
      await fn()
      const rows = await supportAssets.maintenance.list()
      setSchedules(rows)
      refreshSelected(rows)
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Action failed')
    } finally {
      setBusyId(null)
    }
  }

  const start = (m: MaintenanceRecord) => act(m, () => supportAssets.maintenance.start(m.id))
  const cancel = (m: MaintenanceRecord) => {
    const reason = window.prompt(`Cancel ${m.maintenanceNumber}? Reason:`)
    if (reason === null) return
    act(m, () => supportAssets.maintenance.cancel(m.id, reason || undefined))
  }

  const openDetail = (m: MaintenanceRecord) => {
    setSelected(m)
    setFullHistory(null)
  }

  const loadFullHistory = async (m: MaintenanceRecord) => {
    try {
      setFullHistory(await supportAssets.maintenance.list(m.assetId))
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not load the history')
    }
  }

  const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()
  const open = schedules.filter(s => s.status === 'Scheduled' || s.status === 'In Progress')
  const completedThisMonth = schedules.filter(s => s.status === 'Completed' && s.completedAt && new Date(s.completedAt).getTime() >= monthStart)
  const stats = {
    totalScheduled: schedules.filter(s => s.status === 'Scheduled').length,
    inProgress: schedules.filter(s => s.status === 'In Progress').length,
    overdue: schedules.filter(s => displayStatus(s) === 'Overdue').length,
    completedThisMonth: completedThisMonth.length,
    openEstimate: open.reduce((sum, s) => sum + Number(s.estimatedCost ?? 0), 0),
    spentThisMonth: completedThisMonth.reduce((sum, s) => sum + Number(s.actualCost ?? 0), 0),
  }

  const q = searchQuery.toLowerCase()
  const filtered = schedules.filter(s => {
    const status = displayStatus(s)
    const matchesPriority = selectedPriority === 'All' || s.priority === selectedPriority
    const matchesStatus = selectedStatus === 'All' || status === selectedStatus
    const matchesSearch = (s.assetName ?? '').toLowerCase().includes(q) ||
      (s.assetTag ?? '').toLowerCase().includes(q) ||
      (s.maintenanceNumber ?? '').toLowerCase().includes(q)
    return matchesPriority && matchesStatus && matchesSearch
  })

  return (
    <div className="p-6 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Asset Maintenance</h1>
          <p className="text-gray-600 mt-1">Schedule and track asset maintenance activities</p>
        </div>
        <button onClick={() => setEditing(null)} className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700">
          <Plus className="h-5 w-5" />
          Schedule Maintenance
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
          { label: 'Scheduled', value: stats.totalScheduled, icon: Calendar, tone: 'text-blue-600' },
          { label: 'In Progress', value: stats.inProgress, icon: Wrench, tone: 'text-yellow-600' },
          { label: 'Overdue', value: stats.overdue, icon: AlertCircle, tone: 'text-red-600' },
          { label: 'Completed (month)', value: stats.completedThisMonth, icon: CheckCircle, tone: 'text-green-600' },
          { label: 'Open estimate', value: money(stats.openEstimate), icon: Clock, tone: 'text-purple-600' },
          { label: 'Spent (month)', value: money(stats.spentThisMonth), icon: DollarSign, tone: 'text-green-600' },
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
              placeholder="Search by asset, tag or job number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <select value={selectedPriority} onChange={(e) => setSelectedPriority(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg">
            <option value="All">All Priorities</option>
            {MAINTENANCE_PRIORITIES.map(p => <option key={p}>{p}</option>)}
          </select>
          <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg">
            <option value="All">All Statuses</option>
            {['Scheduled', 'Overdue', 'In Progress', 'Completed', 'Cancelled'].map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 p-12 text-gray-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading maintenance schedules…</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-lg border p-12 text-center text-gray-500">
          {schedules.length === 0 ? 'No maintenance scheduled yet.' : 'No maintenance matches your filters.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {filtered.map((s) => {
            const status = displayStatus(s)
            const days = daysUntil(s.dueDate)
            return (
              <div key={s.id} className="bg-white rounded-lg shadow-sm border p-5">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-lg">{s.assetName}</h3>
                    <p className="text-sm text-gray-600">{s.assetTag} · {s.maintenanceNumber}</p>
                  </div>
                  <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(status)}`}>{status}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 mb-3 text-sm">
                  <div><p className="text-xs text-gray-600">Type</p><p className="font-medium">{s.maintenanceType}</p></div>
                  <div><p className="text-xs text-gray-600">Priority</p><p className={`font-medium ${getPriorityColor(s.priority)}`}>{s.priority}</p></div>
                  <div><p className="text-xs text-gray-600">Repeats</p><p className="font-medium">{s.frequency}</p></div>
                  <div>
                    <p className="text-xs text-gray-600">Due</p>
                    <p className="font-medium">{s.dueDate}</p>
                    {(s.status === 'Scheduled') && days !== null && (
                      <p className={`text-xs ${days < 0 ? 'text-red-600' : 'text-gray-500'}`}>{days < 0 ? `${-days} days late` : `in ${days} days`}</p>
                    )}
                  </div>
                  <div><p className="text-xs text-gray-600">Estimate</p><p className="font-medium">{money(s.estimatedCost)}</p></div>
                  <div><p className="text-xs text-gray-600">Actual</p><p className="font-medium">{s.actualCost != null ? money(s.actualCost) : '—'}</p></div>
                </div>
                <div className="flex items-center gap-2 mb-3 text-sm">
                  <User className="h-4 w-4 text-gray-400" />
                  <span>{s.technician || 'Unassigned'}</span>
                  {s.team && <span className="text-xs text-gray-500">({s.team})</span>}
                </div>
                {s.description && <p className="text-sm text-gray-700 line-clamp-2 mb-3">{s.description}</p>}
                <div className="flex gap-2">
                  <button onClick={() => openDetail(s)} className="flex-1 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm flex items-center justify-center gap-2">
                    <Eye className="h-4 w-4" /> View Details
                  </button>
                  {s.status === 'Scheduled' && (
                    <button onClick={() => start(s)} disabled={busyId === s.id} className="flex-1 px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm disabled:opacity-50">
                      Start
                    </button>
                  )}
                  {s.status === 'In Progress' && (
                    <button onClick={() => setCompleting(s)} className="flex-1 px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 text-sm">
                      Complete
                    </button>
                  )}
                  {(s.status === 'Scheduled' || s.status === 'In Progress') && (
                    <button onClick={() => cancel(s)} disabled={busyId === s.id} title="Cancel" className="px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm disabled:opacity-50">
                      <XCircle className="h-4 w-4 text-gray-600" />
                    </button>
                  )}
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
                <h2 className="text-xl font-semibold">{selected.assetName}</h2>
                <p className="text-sm text-gray-600">{selected.assetTag} · {selected.maintenanceNumber}</p>
              </div>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            <div className="p-6 space-y-4">
              <div className="grid grid-cols-3 gap-3 text-sm">
                {[
                  ['Status', displayStatus(selected)],
                  ['Type', selected.maintenanceType],
                  ['Priority', selected.priority],
                  ['Repeats', selected.frequency],
                  ['Due', selected.dueDate],
                  ['Duration', selected.estimatedDuration],
                  ['Estimated cost', money(selected.estimatedCost)],
                  ['Actual cost', selected.actualCost != null ? money(selected.actualCost) : ''],
                  ['Downtime', selected.downtimeMinutes != null ? `${selected.downtimeMinutes} min` : ''],
                  ['Technician', selected.technician],
                  ['Team', selected.team],
                  ['Contact', selected.contactEmail],
                  ['Started', selected.startedAt ? dateTimeText(selected.startedAt) : ''],
                  ['Completed', selected.completedAt ? dateTimeText(selected.completedAt) : ''],
                ].map(([k, v]) => (
                  <div key={k}><p className="text-gray-600">{k}</p><p className="font-medium">{v || '—'}</p></div>
                ))}
              </div>
              {selected.description && <div><h3 className="font-semibold mb-1">Work</h3><p className="text-sm text-gray-700 whitespace-pre-wrap">{selected.description}</p></div>}
              {selected.notes && <div><h3 className="font-semibold mb-1">Notes</h3><p className="text-sm text-gray-700 whitespace-pre-wrap">{selected.notes}</p></div>}

              {fullHistory && (
                <div>
                  <h3 className="font-semibold mb-2">All maintenance on this asset</h3>
                  <ul className="divide-y border rounded-lg text-sm">
                    {fullHistory.map(h => (
                      <li key={h.id} className="flex justify-between p-2">
                        <span>{h.maintenanceNumber} · {h.maintenanceType} · due {h.dueDate}</span>
                        <span className="text-gray-600">{displayStatus(h)}{h.actualCost != null ? ` · ${money(h.actualCost)}` : ''}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex gap-3 pt-4 border-t">
                <button
                  onClick={() => setEditing(selected)}
                  disabled={!(selected.status === 'Scheduled' || selected.status === 'In Progress')}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
                >
                  Edit Schedule
                </button>
                <button onClick={() => loadFullHistory(selected)} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50">
                  View Full History
                </button>
                {selected.status === 'Scheduled' && (
                  <button onClick={() => start(selected)} disabled={busyId === selected.id} className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                    Start Now
                  </button>
                )}
                {selected.status === 'In Progress' && (
                  <button onClick={() => setCompleting(selected)} className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700">
                    Complete
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {editing !== undefined && (
        <MaintenanceModal
          assets={assets}
          record={editing}
          onClose={() => setEditing(undefined)}
          onSaved={async () => {
            setEditing(undefined)
            const rows = await supportAssets.maintenance.list()
            setSchedules(rows)
            refreshSelected(rows)
          }}
        />
      )}
      {completing && (
        <CompleteMaintenanceModal
          record={completing}
          onClose={() => setCompleting(null)}
          onSaved={async () => {
            setCompleting(null)
            const rows = await supportAssets.maintenance.list()
            setSchedules(rows)
            refreshSelected(rows)
          }}
        />
      )}
    </div>
  )
}
