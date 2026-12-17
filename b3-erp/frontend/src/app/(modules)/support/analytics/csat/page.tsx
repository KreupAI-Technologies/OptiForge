'use client'

import Link from 'next/link'
import { Star } from 'lucide-react'
import { AnalyticsToolbar, BarRow, StatCard, StatusLine, useSupportAnalytics } from '@/components/support/analytics/AnalyticsToolbar'
import { fmtPct } from '@/services/support-analytics.service'
import { humanise, fmtDateTime } from '@/services/support-desk.service'

export default function CSATAnalytics() {
  const { filters, setFilters, data, loading, error, reload } = useSupportAnalytics()
  const s = data?.summary
  const withCsat = (rows: NonNullable<typeof data>['byAgent']) => rows.filter(r => r.csatResponses > 0)

  return (
    <div className="p-6 space-y-3">
      <AnalyticsToolbar title="Customer Satisfaction" subtitle="Ratings customers gave on their tickets" filters={filters} onChange={setFilters} onReload={reload} loading={loading} exportName="csat" />
      <StatusLine loading={loading && !data} error={error} onRetry={reload} empty={!!data && data.summary.total === 0} />

      {s && (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <StatCard label="Average Rating" value={s.csatAverage != null ? <span className="flex items-center gap-1">{s.csatAverage}<Star className="h-5 w-5 fill-yellow-400 text-yellow-400" /></span> : '—'} sub="out of 5" />
            <StatCard label="Satisfied (4-5)" value={fmtPct(s.csatSatisfied)} />
            <StatCard label="Responses" value={s.csatResponses} />
            <StatCard label="Response Rate" value={fmtPct(s.resolved ? Math.round((s.csatResponses / s.resolved) * 1000) / 10 : null)} sub="of resolved tickets" />
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            <div className="rounded-lg border bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-lg font-semibold text-gray-900">Rating Distribution</h2>
              <div className="space-y-3">
                {data!.csatDistribution.map(d => (
                  <BarRow key={d.score} label={`${d.score} star${d.score > 1 ? 's' : ''}`} value={d.count} max={s.csatResponses} right={`${d.count} · ${d.percentage}%`} tone={d.score >= 4 ? 'bg-green-500' : d.score === 3 ? 'bg-yellow-500' : 'bg-red-500'} />
                ))}
              </div>
            </div>
            <div className="rounded-lg border bg-white p-4 shadow-sm">
              <h2 className="mb-3 text-lg font-semibold text-gray-900">Average by {data!.range.groupBy}</h2>
              <div className="space-y-2">
                {data!.trend.filter(p => p.csatAverage != null).map(p => (
                  <BarRow key={p.period} label={p.period} value={p.csatAverage ?? 0} max={5} right={`${p.csatAverage} (${p.csatResponses})`} tone="bg-yellow-500" />
                ))}
                {data!.trend.every(p => p.csatAverage == null) && <p className="text-sm text-gray-500">No ratings in this range.</p>}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {([['By Agent', withCsat(data!.byAgent)], ['By Category', withCsat(data!.byCategory)]] as const).map(([title, rows]) => (
              <div key={title} className="rounded-lg border bg-white p-4 shadow-sm">
                <h2 className="mb-3 text-lg font-semibold text-gray-900">{title}</h2>
                <table className="w-full text-sm">
                  <thead className="text-left text-xs uppercase text-gray-500"><tr><th className="py-1">Name</th><th>Ratings</th><th>Average</th><th>Satisfied</th></tr></thead>
                  <tbody className="divide-y">
                    {rows.map(r => <tr key={r.key}><td className="py-2 font-medium">{humanise(r.label)}</td><td>{r.csatResponses}</td><td>{r.csatAverage}</td><td>{fmtPct(r.csatSatisfied)}</td></tr>)}
                    {!rows.length && <tr><td colSpan={4} className="py-2 text-gray-500">No ratings.</td></tr>}
                  </tbody>
                </table>
              </div>
            ))}
          </div>

          <div className="rounded-lg border bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-semibold text-gray-900">Recent Feedback</h2>
            <div className="divide-y">
              {data!.recentFeedback.map(f => (
                <div key={f.ticketId} className="py-3">
                  <div className="flex items-center gap-2 text-sm">
                    <Link href={`/support/tickets/view/${f.ticketId}`} className="font-mono text-blue-600 hover:underline">{f.ticketNumber}</Link>
                    <span className="text-gray-700">{f.customerName}</span>
                    <span className="flex">{Array.from({ length: 5 }, (_, i) => <Star key={i} className={`h-4 w-4 ${i < f.score ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'}`} />)}</span>
                    <span className="text-xs text-gray-500">{f.agent ? `${f.agent} · ` : ''}{fmtDateTime(f.submittedAt)}</span>
                  </div>
                  <p className="mt-1 text-sm text-gray-800">{f.feedback}</p>
                </div>
              ))}
              {!data!.recentFeedback.length && <p className="text-sm text-gray-500">No written feedback in this range.</p>}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
