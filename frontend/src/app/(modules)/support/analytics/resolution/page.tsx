'use client'

import { DataGrid } from '@/components/data-grid';
import { AnalyticsToolbar, BarRow, StatCard, StatusLine, useSupportAnalytics } from '@/components/support/analytics/AnalyticsToolbar'
import { fmtMins, fmtPct } from '@/services/support-analytics.service'
import { humanise } from '@/services/support-desk.service'

export default function ResolutionAnalytics() {
  const { filters, setFilters, data, loading, error, reload } = useSupportAnalytics()
  const s = data?.summary
  const resolvedCount = (data?.resolutionBands ?? []).reduce((n, b) => n + (Number(b.count) || 0), 0)
  const slowest = [...(data?.byCategory ?? [])].filter(c => c.avgResolutionMinutes != null).sort((a, b) => (b.avgResolutionMinutes ?? 0) - (a.avgResolutionMinutes ?? 0))

  return (
    <div className="p-3 space-y-2">
      <AnalyticsToolbar title="Resolution Analytics" subtitle="Time to resolve and resolution SLA" filters={filters} onChange={setFilters} onReload={reload} loading={loading} exportName="resolution" />
      <StatusLine loading={loading && !data} error={error} onRetry={reload} empty={!!data && data.summary.total === 0} />

      {s && (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            <StatCard label="Resolved" value={s.resolved} sub={`${fmtPct(s.resolutionRate)} of created`} />
            <StatCard label="Average Time" value={fmtMins(s.avgResolutionMinutes)} />
            <StatCard label="Median Time" value={fmtMins(s.medianResolutionMinutes)} />
            <StatCard label="Within SLA" value={fmtPct(s.resolutionSla)} />
            <StatCard label="Reopened" value={s.reopened} />
          </div>

          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            <div className="rounded-lg border bg-white p-3">
              <h2 className="mb-2 text-base font-semibold text-gray-900">Time to Resolve</h2>
              <div className="space-y-2">
                {data!.resolutionBands.map(b => (
                  <BarRow key={b.label} label={b.label} value={b.count} max={resolvedCount} right={`${b.count} · ${b.percentage}%`} tone="bg-green-500" />
                ))}
              </div>
            </div>
            <div className="rounded-lg border bg-white p-3">
              <h2 className="mb-2 text-base font-semibold text-gray-900">Slowest Categories</h2>
              <div className="space-y-2">
                {slowest.map(c => (
                  <BarRow key={c.key} label={c.label} value={c.avgResolutionMinutes ?? 0} max={slowest[0]?.avgResolutionMinutes ?? 1} right={`${fmtMins(c.avgResolutionMinutes)} · SLA ${fmtPct(c.resolutionSla)}`} tone="bg-orange-500" />
                ))}
                {!slowest.length && <p className="text-sm text-gray-500">No resolved tickets in this range.</p>}
              </div>
            </div>
          </div>

          <div className="rounded-lg border bg-white p-3">
            <h2 className="mb-2 text-base font-semibold text-gray-900">By Agent</h2>
            <DataGrid>
              <thead className="text-gray-500"><tr><th>Agent</th><th>Assigned</th><th>Resolved</th><th>Still open</th><th>Average</th><th>Within SLA</th><th>CSAT</th></tr></thead>
              <tbody>
                {data!.byAgent.map(a => (
                  <tr key={a.key}><td className="font-medium">{humanise(a.label)}</td><td>{a.total}</td><td>{a.resolved}</td><td>{a.open}</td><td>{fmtMins(a.avgResolutionMinutes)}</td><td>{fmtPct(a.resolutionSla)}</td><td>{a.csatAverage ?? '—'}</td></tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </>
      )}
    </div>
  )
}
