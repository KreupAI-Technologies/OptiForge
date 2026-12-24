'use client'

import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import { useState, useEffect, useCallback } from 'react'
import { Wrench, Calendar, CheckCircle, AlertCircle, Clock, Banknote, User, Eye, Plus, Search, Loader2, XCircle } from 'lucide-react'
import {
  supportAssets,
  daysUntil,
  MAINTENANCE_PRIORITIES,
  type MaintenanceRecord,
  type SupportHardwareAssetRecord,
} from '@/services/support-assets.service'
import { CompleteMaintenanceModal, MaintenanceModal } from '@/components/support/assets/AssetModals'
import { currencySign } from '@/lib/currency';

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

const money = (n: number | null | undefined) => `${currencySign()}${Number(n ?? 0).toLocaleString()}`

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
    <div className="p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">Asset Maintenance</h1>
          <p className="text-gray-600 mt-1">Schedule and track asset maintenance activities</p>
        </div>
        <Button onClick={() => setEditing(null)}>
          <Plus />
          Schedule Maintenance
        </Button>
      </div>

      {(loadError || actionError) && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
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
          { label: 'Spent (month)', value: money(stats.spentThisMonth), icon: Banknote, tone: 'text-green-600' },
        ].map(card => (
          <div key={card.label} className="bg-white rounded-lg border p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">{card.label}</p>
                <p className="text-xl font-semibold mt-1">{card.value}</p>
              </div>
              <card.icon className={`h-8 w-8 ${card.tone}`} />
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-lg border p-3">
        <div className="grid grid-cols-3 gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by asset, tag or job number..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <select value={selectedPriority} onChange={(e) => setSelectedPriority(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
            <option value="All">All Priorities</option>
            {MAINTENANCE_PRIORITIES.map(p => <option key={p}>{p}</option>)}
          </select>
          <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
            <option value="All">All Statuses</option>
            {['Scheduled', 'Overdue', 'In Progress', 'Completed', 'Cancelled'].map(s => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 p-3 text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading maintenance schedules…</div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-lg border p-3 text-center text-gray-500">
          {schedules.length === 0 ? 'No maintenance scheduled yet.' : 'No maintenance matches your filters.'}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {filtered.map((s) => {
            const status = displayStatus(s)
            const days = daysUntil(s.dueDate)
            return (
              <div key={s.id} className="bg-white rounded-lg border p-3">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h3 className="font-semibold text-sm">{s.assetName}</h3>
                    <p className="text-sm text-gray-600">{s.assetTag} · {s.maintenanceNumber}</p>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(status)}`}>{status}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 mb-2 text-sm">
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
                <div className="flex items-center gap-2 mb-2 text-sm">
                  <User className="h-4 w-4 text-gray-400" />
                  <span>{s.technician || 'Unassigned'}</span>
                  {s.team && <span className="text-xs text-gray-500">({s.team})</span>}
                </div>
                {s.description && <p className="text-sm text-gray-700 line-clamp-2 mb-2">{s.description}</p>}
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => openDetail(s)} className="flex-1">
                    <Eye /> View Details
                  </Button>
                  {s.status === 'Scheduled' && (
                    <Button onClick={() => start(s)} disabled={busyId === s.id} className="flex-1">
                      Start
                    </Button>
                  )}
                  {s.status === 'In Progress' && (
                    <Button onClick={() => setCompleting(s)} className="flex-1">
                      Complete
                    </Button>
                  )}
                  {(s.status === 'Scheduled' || s.status === 'In Progress') && (
                    <Button variant="ghost" onClick={() => cancel(s)} disabled={busyId === s.id} title="Cancel">
                      <XCircle />
                    </Button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {selected && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-40">
          <div className="bg-white rounded-lg max-w-3xl w-full mx-3 max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b px-3 py-2 flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold">{selected.assetName}</h2>
                <p className="text-sm text-gray-600">{selected.assetTag} · {selected.maintenanceNumber}</p>
              </div>
              <button onClick={() => setSelected(null)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            <div className="p-3 space-y-2">
              <div className="grid grid-cols-3 gap-2 text-sm">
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

              <div className="flex gap-3 pt-3 border-t">
                <Button
                  variant="outline"
                  onClick={() => setEditing(selected)}
                  disabled={!(selected.status === 'Scheduled' || selected.status === 'In Progress')}
                  className="flex-1"
                >
                  Edit Schedule
                </Button>
                <Button variant="outline" onClick={() => loadFullHistory(selected)} className="flex-1">
                  View Full History
                </Button>
                {selected.status === 'Scheduled' && (
                  <Button onClick={() => start(selected)} disabled={busyId === selected.id} className="flex-1">
                    Start Now
                  </Button>
                )}
                {selected.status === 'In Progress' && (
                  <Button onClick={() => setCompleting(selected)} className="flex-1">
                    Complete
                  </Button>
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
