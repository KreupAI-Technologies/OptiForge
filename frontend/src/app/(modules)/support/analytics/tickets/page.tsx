'use client'

import { DataGrid } from '@/components/data-grid';
import { AnalyticsToolbar, BarRow, StatCard, StatusLine, useSupportAnalytics } from '@/components/support/analytics/AnalyticsToolbar'
import { fmtMins, fmtPct } from '@/services/support-analytics.service'
import { humanise } from '@/services/support-desk.service'

export default function TicketAnalytics() {
  const { filters, setFilters, data, loading, error, reload } = useSupportAnalytics()
  const s = data?.summary
  const maxTrend = Math.max(1, ...(data?.trend ?? []).map(p => p.total))

  return (
    <div className="p-3 space-y-2">
      <AnalyticsToolbar title="Ticket Analytics" subtitle="Volume, backlog and resolution from the ticket desk" filters={filters} onChange={setFilters} onReload={reload} loading={loading} exportName="ticket-analytics" />
      <StatusLine loading={loading && !data} error={error} onRetry={reload} empty={!!data && data.summary.total === 0} />

      {s && (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
            <StatCard label="Tickets Created" value={s.total} />
            <StatCard label="Still Open" value={s.open} />
            <StatCard label="Resolved" value={s.resolved} sub={`${fmtPct(s.resolutionRate)} of created`} />
            <StatCard label="Closed" value={s.closed} />
            <StatCard label="Avg Resolution" value={fmtMins(s.avgResolutionMinutes)} sub={`median ${fmtMins(s.medianResolutionMinutes)}`} />
            <StatCard label="Reopened" value={s.reopened} />
          </div>

          <div className="rounded-lg border bg-white p-3">
            <h2 className="mb-2 text-base font-semibold text-gray-900">Volume by {data!.range.groupBy}</h2>
            <div className="flex h-48 items-end gap-1 overflow-x-auto">
              {data!.trend.map(p => (
                <div key={p.period} className="flex min-w-[18px] flex-1 flex-col items-center justify-end" title={`${p.period}: ${p.total} created, ${p.resolved} resolved`}>
                  <div className="w-full rounded-t bg-blue-500" style={{ height: `${(p.total / maxTrend) * 100}%` }} />
                  <div className="w-full bg-green-400" style={{ height: `${(Math.min(p.resolved, p.total) / maxTrend) * 30}%` }} />
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-between text-xs text-gray-500"><span>{data!.trend[0]?.period}</span><span>{data!.trend[data!.trend.length - 1]?.period}</span></div>
            <p className="mt-1 text-xs text-gray-500"><span className="inline-block h-2 w-2 bg-blue-500" /> created <span className="ml-2 inline-block h-2 w-2 bg-green-400" /> of which resolved</p>
          </div>

          <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
            <div className="rounded-lg border bg-white p-3">
              <h2 className="mb-2 text-base font-semibold text-gray-900">By Category</h2>
              <div className="space-y-2">
                {data!.byCategory.map(c => (
                  <BarRow key={c.key} label={c.label} value={c.total} max={data!.byCategory[0]?.total ?? 1} right={`${c.total} · ${c.share}% · avg ${fmtMins(c.avgResolutionMinutes)}`} />
                ))}
              </div>
            </div>
            <div className="rounded-lg border bg-white p-3">
              <h2 className="mb-2 text-base font-semibold text-gray-900">By Priority</h2>
              <DataGrid>
                <thead className="text-gray-500"><tr><th>Priority</th><th>Tickets</th><th>Avg first response</th><th>Resolution SLA</th></tr></thead>
                <tbody>
                  {data!.byPriority.map(p => (
                    <tr key={p.key}><td className="font-medium">{humanise(p.label)}</td><td>{p.total} ({p.share}%)</td><td>{fmtMins(p.avgFirstResponseMinutes)}</td><td>{fmtPct(p.resolutionSla)}</td></tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
