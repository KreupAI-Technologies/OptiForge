'use client'

import { Button } from '@/components/ui/button';
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Calendar, Download, Filter, Loader2, RefreshCw } from 'lucide-react'
import {
  supportAnalytics,
  daysAgo,
  isoDay,
  type AnalyticsFilters,
  type SupportAnalytics,
} from '@/services/support-analytics.service'
import { supportDesk, TICKET_CHANNELS, TICKET_PRIORITIES, humanise } from '@/services/support-desk.service'

const PRESETS: Array<[string, number]> = [['7 days', 7], ['30 days', 30], ['90 days', 90], ['12 months', 365]]

/** Loads analytics for the current filters; reloads when they change. */
export function useSupportAnalytics() {
  const [filters, setFilters] = useState<AnalyticsFilters>({ from: daysAgo(29), to: isoDay(new Date()) })
  const [data, setData] = useState<SupportAnalytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await supportAnalytics.get(filters))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load analytics')
    } finally {
      setLoading(false)
    }
  }, [filters])

  useEffect(() => { load() }, [load])
  return { filters, setFilters, data, loading, error, reload: load }
}

/**
 * Page header with the date range, the filter panel (priority, channel,
 * category) and the CSV export of the tickets in range.
 */
export function AnalyticsToolbar({ title, subtitle, filters, onChange, onReload, loading, exportName, extra }: {
  title: string
  subtitle: string
  filters: AnalyticsFilters
  onChange: (f: AnalyticsFilters) => void
  onReload: () => void
  loading: boolean
  exportName: string
  extra?: ReactNode
}) {
  const [showRange, setShowRange] = useState(false)
  const [showFilters, setShowFilters] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([])

  useEffect(() => {
    if (showFilters && !categories.length) supportDesk.categories().then(setCategories).catch(() => setCategories([]))
  }, [showFilters, categories.length])

  const doExport = async () => {
    setExporting(true)
    setExportError(null)
    try {
      await supportAnalytics.exportCsv(filters, exportName)
    } catch (e) {
      setExportError(e instanceof Error ? e.message : 'Could not export the data')
    } finally {
      setExporting(false)
    }
  }

  const active = [filters.priority, filters.channel, filters.categoryId].filter(Boolean).length
  const input = 'rounded-lg border border-gray-300 px-3 py-1.5 text-sm'

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">{title}</h1>
          <p className="mt-1 text-gray-600">{subtitle} · {filters.from} to {filters.to}</p>
        </div>
        <div className="flex gap-2">
          {extra}
          <Button variant="ghost" onClick={onReload} title="Refresh">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </Button>
          <Button variant="outline" onClick={() => { setShowRange(v => !v); setShowFilters(false) }}>
            <Calendar /> Date Range
          </Button>
          <Button variant="outline" onClick={() => { setShowFilters(v => !v); setShowRange(false) }}>
            <Filter /> Filter{active ? ` (${active})` : ''}
          </Button>
          <Button onClick={doExport} disabled={exporting}>
            {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Export
          </Button>
        </div>
      </div>
      {exportError && <div className="rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-700">{exportError}</div>}
      {showRange && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-white p-3">
          {PRESETS.map(([label, n]) => (
            <Button variant="outline" size="sm" key={label} onClick={() => onChange({ ...filters, from: daysAgo(n - 1), to: isoDay(new Date()) })}>
              Last {label}
            </Button>
          ))}
          <input type="date" className={input} value={filters.from} max={filters.to} onChange={e => e.target.value && onChange({ ...filters, from: e.target.value })} />
          <span className="text-gray-500">to</span>
          <input type="date" className={input} value={filters.to} min={filters.from} onChange={e => e.target.value && onChange({ ...filters, to: e.target.value })} />
          <select className={input} value={filters.groupBy ?? ''} onChange={e => onChange({ ...filters, groupBy: (e.target.value || undefined) as AnalyticsFilters['groupBy'] })}>
            <option value="">Auto grouping</option>
            <option value="day">By day</option>
            <option value="week">By week</option>
            <option value="month">By month</option>
          </select>
        </div>
      )}
      {showFilters && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-white p-3">
          <select className={input} value={filters.priority ?? ''} onChange={e => onChange({ ...filters, priority: e.target.value || undefined })}>
            <option value="">All priorities</option>
            {TICKET_PRIORITIES.map(p => <option key={p} value={p}>{humanise(p)}</option>)}
          </select>
          <select className={input} value={filters.channel ?? ''} onChange={e => onChange({ ...filters, channel: e.target.value || undefined })}>
            <option value="">All channels</option>
            {TICKET_CHANNELS.map(c => <option key={c} value={c}>{humanise(c)}</option>)}
          </select>
          <select className={input} value={filters.categoryId ?? ''} onChange={e => onChange({ ...filters, categoryId: e.target.value || undefined })}>
            <option value="">All categories</option>
            {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {active > 0 && (
            <button onClick={() => onChange({ from: filters.from, to: filters.to, groupBy: filters.groupBy })} className="text-sm text-blue-600 hover:underline">Clear filters</button>
          )}
        </div>
      )}
    </div>
  )
}

/** Simple horizontal bar row. */
export function BarRow({ label, value, max, right, tone = 'bg-blue-500' }: { label: string; value: number; max: number; right: string; tone?: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm"><span className="text-gray-700">{label}</span><span className="font-medium text-gray-900">{right}</span></div>
      <div className="h-2 w-full rounded-full bg-gray-200"><div className={`h-2 rounded-full ${tone}`} style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} /></div>
    </div>
  )
}

export function StatCard({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-lg border bg-white p-3">
      <div className="text-sm text-gray-600">{label}</div>
      <div className="mt-1 text-xl font-semibold text-gray-900">{value}</div>
      {sub && <div className="mt-1 text-xs text-gray-500">{sub}</div>}
    </div>
  )
}

export function StatusLine({ loading, error, onRetry, empty }: { loading: boolean; error: string | null; onRetry: () => void; empty: boolean }) {
  if (error) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
        <span>{error}</span><button onClick={onRetry} className="underline">Retry</button>
      </div>
    )
  }
  if (loading) return <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-700"><Loader2 className="h-4 w-4 animate-spin" /> Loading analytics…</div>
  if (empty) return <div className="rounded-lg border bg-gray-50 p-3 text-sm text-gray-600">No tickets were created in this range.</div>
  return null
}
