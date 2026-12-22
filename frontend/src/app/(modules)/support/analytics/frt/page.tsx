'use client'

import { AnalyticsToolbar, BarRow, StatCard, StatusLine, useSupportAnalytics } from '@/components/support/analytics/AnalyticsToolbar'
import { fmtMins, fmtPct, type Breakdown } from '@/services/support-analytics.service'
import { humanise } from '@/services/support-desk.service'

export default function FirstResponseTime() {
  const { filters, setFilters, data, loading, error, reload } = useSupportAnalytics()
  const s = data?.summary
  const responded = (data?.firstResponseBands ?? []).reduce((n, b) => n + (Number(b.count) || 0), 0)
  const maxTrend = Math.max(1, ...(data?.trend ?? []).map(p => p.avgFirstResponseMinutes ?? 0))

  return (
    <div className="p-6 space-y-3">
      <AnalyticsToolbar title="First Response Time" subtitle="How fast customers hear back after raising a ticket" filters={filters} onChange={setFilters} onReload={reload} loading={loading} exportName="first-response" />
      <StatusLine loading={loading && !data} error={error} onRetry={reload} empty={!!data && data.summary.total === 0} />

      {s && (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <StatCard label="Average" value={fmtMins(s.avgFirstResponseMinutes)} />
            <StatCard label="Median" value={fmtMins(s.medianFirstResponseMinutes)} />
            <StatCard label="Within SLA" value={fmtPct(s.firstResponseSla)} sub={`${responded} tickets answered`} />
            <StatCard label="Not Yet Answered" value={s.total - responded} sub="created in range" />
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="rounded-lg border bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-lg font-semibold text-gray-900">Distribution</h2>
              <div className="space-y-3">
                {data!.firstResponseBands.map(b => (
                  <BarRow key={b.label} label={b.label} value={b.count} max={responded} right={`${b.count} · ${b.percentage}%`} tone="bg-teal-500" />
                ))}
              </div>
            </div>
            <div className="rounded-lg border bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-lg font-semibold text-gray-900">Average by {data!.range.groupBy}</h2>
              <div className="space-y-2">
                {data!.trend.filter(p => p.avgFirstResponseMinutes != null).map(p => (
                  <BarRow key={p.period} label={p.period} value={p.avgFirstResponseMinutes ?? 0} max={maxTrend} right={fmtMins(p.avgFirstResponseMinutes)} tone="bg-blue-500" />
                ))}
                {data!.trend.every(p => p.avgFirstResponseMinutes == null) && <p className="text-sm text-gray-500">No responses in this range.</p>}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {[['By Priority', data!.byPriority], ['By Agent', data!.byAgent]].map(([title, rows]) => (
              <div key={title as string} className="rounded-lg border bg-white p-4 shadow-sm">
                <h2 className="mb-3 text-lg font-semibold text-gray-900">{title as string}</h2>
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-gray-500"><tr><th className="py-1">Name</th><th>Tickets</th><th>Average</th><th>Median</th><th>Within SLA</th></tr></thead>
                  <tbody className="divide-y">
                    {(rows as Breakdown[]).map(r => (
                      <tr key={r.key}><td className="py-2 font-medium">{humanise(r.label)}</td><td>{r.total}</td><td>{fmtMins(r.avgFirstResponseMinutes)}</td><td>{fmtMins(r.medianFirstResponseMinutes)}</td><td>{fmtPct(r.firstResponseSla)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
