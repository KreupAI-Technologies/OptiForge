'use client'

import { percentOf } from '@/lib/date-text';
import { useEffect, useState } from 'react'
import { exportDashboardCsv } from '@/components/cpq/CpqUi'
import {
  TrendingUp,
  TrendingDown,
  FileText,
  CheckCircle,
  XCircle,
  Clock,
  DollarSign,
  Users,
  Calendar,
  Download,
  ArrowUpRight,
  ArrowDownRight,
  Loader2,
  AlertTriangle
} from 'lucide-react'
import { cpqAnalyticsService, type QuotesDashboard } from '@/services/cpq/cpq-analytics.service'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts'
import { useRouter } from 'next/navigation'
import { ClickableTableRow } from '@/components/reports/ClickableTableRow'

const STATUS_COLORS = ['#10b981', '#f59e0b', '#ef4444', '#6b7280', '#3b82f6', '#8b5cf6', '#ec4899']

export default function CPQAnalyticsQuotesPage() {
  const router = useRouter()
  const [timeRange, setTimeRange] = useState('last-30-days')

  const [data, setData] = useState<QuotesDashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    cpqAnalyticsService
      .getQuotesDashboard(timeRange)
      .then((res) => {
        if (active) setData(res)
      })
      .catch((err) => {
        if (active) setError(err?.message || 'Failed to load quote analytics')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [timeRange])

  const metrics = data?.metrics ?? {
    totalQuotes: 0,
    totalValue: 0,
    avgQuoteValue: 0,
    conversionRate: 0,
  }
  // Map API shapes to the chart keys this page renders.
  const volumeTrend = (Array.isArray(data?.volumeTrend) ? data!.volumeTrend : []).map((v) => ({
    month: v.month,
    quotes: v.count,
    value: v.value,
  }))
  const statusTotal = (data?.statusDistribution ?? []).reduce((s, x) => s + (x.count || 0), 0)
  const statusDistribution = (Array.isArray(data?.statusDistribution) ? data!.statusDistribution : []).map(
    (s, idx) => ({
      name: s.status,
      count: s.count,
      value: statusTotal ? percentOf(s.count, statusTotal) : 0,
      color: STATUS_COLORS[idx % STATUS_COLORS.length],
    })
  )
  const avgQuoteValue = (Array.isArray(data?.avgQuoteValue) ? data!.avgQuoteValue : []).map((v) => ({
    month: v.month,
    avgValue: v.value,
  }))

  const fmtMoney = (v: number) =>
    new Intl.NumberFormat('en-US', { notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(v || 0)

  const hasData =
    volumeTrend.length > 0 || statusDistribution.length > 0 || metrics.totalQuotes > 0

  // Leaderboard (quote owner) and turnaround (created -> sent) from the API.
  const topPerformers = Array.isArray(data?.topPerformers) ? data!.topPerformers : []
  const turnaroundTime = Array.isArray(data?.turnaroundTime) ? data!.turnaroundTime : []
  const sentCount = turnaroundTime.reduce((s, t) => s + (Number(t.count) || 0), 0)
  const within8h = turnaroundTime.filter((t) => t.range === '< 2 hours' || t.range === '2-8 hours').reduce((s, t) => s + (Number(t.count) || 0), 0)
  const slowest = turnaroundTime.filter((t) => t.range === '1-3 days' || t.range === '> 3 days').reduce((s, t) => s + (Number(t.count) || 0), 0)
  const lastTwo = volumeTrend.slice(-2)
  const volumeChange =
    lastTwo.length === 2 && lastTwo[0].quotes > 0 ? Math.round(((lastTwo[1].quotes - lastTwo[0].quotes) / lastTwo[0].quotes) * 1000) / 10 : null
  const insights: { title: string; text: string }[] = [
    {
      title: 'Quote volume',
      text:
        volumeChange === null
          ? `${metrics.totalQuotes} quotes in the period, ${metrics.conversionRate}% converted.`
          : `Quote count ${volumeChange >= 0 ? 'up' : 'down'} ${Math.abs(volumeChange)}% on the previous month; ${metrics.conversionRate}% converted overall.`,
    },
    {
      title: 'Turnaround',
      text: sentCount
        ? `${percentOf(within8h, sentCount)}% of sent quotes went out within 8 hours; ${slowest} took more than a day.`
        : 'No quotes have been sent to customers in this period yet.',
    },
    {
      title: 'Top performer',
      text: topPerformers[0]
        ? `${topPerformers[0].name}: ${topPerformers[0].converted} of ${topPerformers[0].quotes} quotes converted (${topPerformers[0].conversionRate}%).`
        : 'No converted quotes yet.',
    },
  ]

  const exportDashboard = () =>
    exportDashboardCsv(`cpq-quote-analytics-${timeRange}`, {
      'Volume trend': volumeTrend,
      'Status distribution': statusDistribution,
      'Average quote value': avgQuoteValue,
      'Top performers': topPerformers,
      'Turnaround time': turnaroundTime,
    })

  if (loading) {
    return (
      <div className="w-full h-full flex items-center justify-center py-24">
        <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
        <span className="ml-3 text-gray-600">Loading quote analytics…</span>
      </div>
    )
  }

  if (error) {
    return (
      <div className="w-full h-full px-4 py-8">
        <div className="bg-red-50 border border-red-200 rounded-lg p-6 text-center">
          <XCircle className="h-8 w-8 text-red-500 mx-auto mb-2" />
          <p className="text-red-700 font-medium">{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full h-full px-4 py-2">
      {/* Header Actions */}
      <div className="mb-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Quote Analytics</h2>
          <p className="text-sm text-gray-600 mt-1">Comprehensive insights into quote performance and trends</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
          >
            <option value="last-7-days">Last 7 Days</option>
            <option value="last-30-days">Last 30 Days</option>
            <option value="last-90-days">Last 90 Days</option>
            <option value="last-6-months">Last 6 Months</option>
            <option value="last-year">Last Year</option>
          </select>
          <button type="button" onClick={exportDashboard} className="px-4 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 flex items-center gap-2">
            <Download className="h-4 w-4" />
            Export
          </button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-3">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-5 border border-blue-200">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-blue-600">Total Quotes</p>
            <FileText className="h-8 w-8 text-blue-600" />
          </div>
          <p className="text-3xl font-bold text-blue-900">{metrics.totalQuotes}</p>
          {volumeChange !== null && (
            <div className="flex items-center gap-1 mt-2 text-sm">
              <span className={volumeChange >= 0 ? 'text-green-600 font-semibold' : 'text-red-600 font-semibold'}>
                {volumeChange >= 0 ? '+' : ''}
                {volumeChange}%
              </span>
              <span className="text-blue-700">vs previous month</span>
            </div>
          )}
        </div>

        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-5 border border-green-200">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-green-600">Converted</p>
            <CheckCircle className="h-8 w-8 text-green-600" />
          </div>
          <p className="text-3xl font-bold text-green-900">{Math.round((metrics.totalQuotes * metrics.conversionRate) / 100)}</p>
          <div className="flex items-center gap-1 mt-2 text-sm">
            <span className="text-green-700 font-semibold">{metrics.conversionRate}% conversion rate</span>
          </div>
        </div>

        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-5 border border-purple-200">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-purple-600">Total Value</p>
            <DollarSign className="h-8 w-8 text-purple-600" />
          </div>
          <p className="text-3xl font-bold text-purple-900">{fmtMoney(metrics.totalValue)}</p>
        </div>

        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-5 border border-orange-200">
          <div className="flex items-center justify-between mb-3">
            <p className="text-sm font-medium text-orange-600">Avg Quote Value</p>
            <TrendingUp className="h-8 w-8 text-orange-600" />
          </div>
          <p className="text-3xl font-bold text-orange-900">{fmtMoney(metrics.avgQuoteValue)}</p>
        </div>
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-3">
        {/* Quote Volume Trend */}
        <div className="bg-white rounded-lg shadow-md border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-lg font-bold text-gray-900">Quote Volume Trend</h3>
              <p className="text-sm text-gray-600">Monthly quote creation and conversion</p>
            </div>
            <TrendingUp className="h-6 w-6 text-blue-600" />
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={volumeTrend}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="quotes" stroke="#3b82f6" strokeWidth={2} name="Total Quotes" />
              <Line type="monotone" dataKey="converted" stroke="#10b981" strokeWidth={2} name="Converted" />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Quote Status Distribution */}
        <div className="bg-white rounded-lg shadow-md border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-lg font-bold text-gray-900">Quote Status Distribution</h3>
              <p className="text-sm text-gray-600">Current status breakdown</p>
            </div>
            <FileText className="h-6 w-6 text-purple-600" />
          </div>
          <div className="flex items-center gap-3">
            <ResponsiveContainer width="50%" height={250}>
              <PieChart>
                <Pie
                  data={statusDistribution}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, value }) => `${name}: ${value}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {statusDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex-1 space-y-3">
              {statusDistribution.map((status) => (
                <div key={status.name} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: status.color }}></div>
                    <span className="text-sm font-medium text-gray-700">{status.name}</span>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-gray-900">{status.count}</p>
                    <p className="text-xs text-gray-500">{status.value}%</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-3">
        {/* Average Quote Value */}
        <div className="bg-white rounded-lg shadow-md border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-lg font-bold text-gray-900">Average Quote Value Trend</h3>
              <p className="text-sm text-gray-600">Average and median quote values (₹L)</p>
            </div>
            <DollarSign className="h-6 w-6 text-green-600" />
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={avgQuoteValue}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="avgValue" fill="#10b981" name="Average Value" />
              <Bar dataKey="medianValue" fill="#6366f1" name="Median Value" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Top Performers */}
      <div className="bg-white rounded-lg shadow-md border border-gray-200 p-3 mb-3">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-lg font-bold text-gray-900">Top Performing Sales Representatives</h3>
            <p className="text-sm text-gray-600">Ranked by total quote value generated</p>
          </div>
          <Users className="h-6 w-6 text-purple-600" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-gray-200">
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Rank</th>
                <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Sales Rep</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Total Quotes</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Converted</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Conversion Rate</th>
                <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Total Value</th>
              </tr>
            </thead>
            <tbody>
              {topPerformers.map((rep, idx) => (
                <ClickableTableRow
                  key={idx}
                  onClick={() => router.push(`/cpq/quotes?search=${encodeURIComponent(rep.name)}`)}
                  className="border-b border-gray-100 hover:bg-gray-50"
                >
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br from-purple-100 to-purple-200 text-purple-700 font-bold text-sm">
                      {idx + 1}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-gray-900">{rep.name}</p>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="text-gray-900 font-medium">{rep.quotes}</span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="text-green-600 font-medium">{rep.converted}</span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${rep.conversionRate >= 50 ? 'bg-green-100 text-green-700' :
                      rep.conversionRate >= 45 ? 'bg-yellow-100 text-yellow-700' :
                        'bg-red-100 text-red-700'
                      }`}>
                      {rep.conversionRate}%
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="text-purple-600 font-bold">{fmtMoney(rep.value)}</span>
                  </td>
                </ClickableTableRow>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quote Turnaround Time */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-white rounded-lg shadow-md border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-lg font-bold text-gray-900">Quote Turnaround Time</h3>
              <p className="text-sm text-gray-600">Time from quote creation to sending it to the customer</p>
            </div>
            <Clock className="h-6 w-6 text-blue-600" />
          </div>
          <div className="space-y-3">
            {turnaroundTime.map((item, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <div className="flex-1">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-medium text-gray-700">{item.range}</span>
                    <span className="text-sm font-bold text-gray-900">{item.count} quotes</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full"
                      style={{ width: `${item.percentage}%` }}
                    ></div>
                  </div>
                </div>
                <span className="text-sm font-semibold text-blue-600 w-12 text-right">{item.percentage}%</span>
              </div>
            ))}
          </div>
          <div className="mt-4 pt-4 border-t border-gray-200">
            <p className="text-xs text-gray-600">
              {sentCount ? (
                <>
                  <strong className="text-green-600">{percentOf(within8h, sentCount)}% of sent quotes</strong> went out within 8 hours
                </>
              ) : (
                'No quotes sent in this period'
              )}
            </p>
          </div>
        </div>

        {/* Key Insights */}
        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg shadow-md border border-purple-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-lg font-bold text-purple-900">Key Insights</h3>
              <p className="text-sm text-purple-700">Computed from the quotes in this period</p>
            </div>
            <TrendingUp className="h-6 w-6 text-purple-600" />
          </div>
          <div className="space-y-2">
            {insights.map((i) => (
              <div key={i.title} className="bg-white rounded-lg p-3 border border-purple-200">
                <p className="text-sm font-semibold text-gray-900 mb-1">{i.title}</p>
                <p className="text-xs text-gray-600">{i.text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
