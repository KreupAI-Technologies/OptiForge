'use client'

import { useState } from 'react'
import {
  TrendingUp,
  TrendingDown,
  Award,
  Star,
  Truck,
  DollarSign,
  CheckCircle,
  Shield,
  Download,
  AlertTriangle,
  ThumbsUp,
  ThumbsDown,
  Activity,
  ArrowUp,
  ArrowDown,
  RefreshCw,
  Eye,
} from 'lucide-react'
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
  ResponsiveContainer,
} from 'recharts'
import { VendorScorecard } from '@/components/procurement/VendorScorecard'
import { exportToCsv } from '@/lib/export'
import { ContractHealth } from '@/components/procurement/ContractHealth'
import { money, useLoader } from '@/components/ui/LiveTabShell'
import {
  procurementOperationsService,
  PerformancePeriod,
  VendorPerformanceMetric,
} from '@/services/procurement-operations.service'

const DELIVERY_COLORS: Record<string, string> = {
  early: '#3B82F6',
  onTime: '#10B981',
  late1to3: '#F59E0B',
  lateOver3: '#EF4444',
}
const PERIOD_LABEL: Record<PerformancePeriod, string> = { month: 'month', quarter: 'quarter', year: 'year' }

const pctText = (n: number | null) => (n === null ? '—' : `${n}%`)
const scoreText = (n: number | null) => (n === null ? '—' : String(n))

function Change({ value, unit = ' pts', invert = false }: { value: number | null; unit?: string; invert?: boolean }) {
  if (value === null || value === 0) return null
  const good = invert ? value < 0 : value > 0
  return (
    <span className={`text-xs font-medium flex items-center gap-1 ${good ? 'text-green-600' : 'text-red-600'}`}>
      {value > 0 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}
      {Math.abs(value)}
      {unit}
    </span>
  )
}

const getScoreColor = (score: number | null) => {
  if (score === null) return 'text-gray-400'
  if (score >= 90) return 'text-green-600'
  if (score >= 80) return 'text-blue-600'
  if (score >= 70) return 'text-yellow-600'
  if (score >= 60) return 'text-orange-600'
  return 'text-red-600'
}

const getScoreBgColor = (score: number | null) => {
  if (score === null) return 'bg-gray-100'
  if (score >= 90) return 'bg-green-100'
  if (score >= 80) return 'bg-blue-100'
  if (score >= 70) return 'bg-yellow-100'
  if (score >= 60) return 'bg-orange-100'
  return 'bg-red-100'
}

const getRiskColor = (risk: VendorPerformanceMetric['riskLevel']) => {
  switch (risk) {
    case 'low':
      return 'bg-green-100 text-green-800 border-green-300'
    case 'medium':
      return 'bg-yellow-100 text-yellow-800 border-yellow-300'
    case 'high':
      return 'bg-red-100 text-red-800 border-red-300'
    default:
      return 'bg-gray-100 text-gray-600 border-gray-300'
  }
}

const getTrendIcon = (trend: VendorPerformanceMetric['trend']) => {
  switch (trend) {
    case 'improving':
      return <TrendingUp className="h-4 w-4 text-green-600" />
    case 'declining':
      return <TrendingDown className="h-4 w-4 text-red-600" />
    default:
      return <Activity className="h-4 w-4 text-gray-600" />
  }
}

export default function VendorPerformancePage() {
  const [selectedPeriod, setSelectedPeriod] = useState<PerformancePeriod>('quarter')
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [selectedVendorForScorecard, setSelectedVendorForScorecard] = useState<string | null>(null)

  const overview = useLoader(
    () => procurementOperationsService.getVendorPerformanceOverview(selectedPeriod, selectedCategory),
    [selectedPeriod, selectedCategory],
  )
  const data = overview.data
  const vendorMetrics = data?.vendors ?? []
  const stats = data?.stats
  const evaluated = vendorMetrics.filter((v) => v.overallScore !== null)
  const topVendors = [...evaluated].sort((a, b) => b.overallScore! - a.overallScore!).slice(0, 3)
  const bottomVendors = [...evaluated]
    .filter((v) => !topVendors.includes(v))
    .sort((a, b) => a.overallScore! - b.overallScore!)
    .slice(0, 3)
  const deliveryTotal = (data?.deliveryDistribution ?? []).reduce((n, d) => n + (Number(d.value) || 0), 0)
  const spendChange = stats && stats.previousSpend ? Math.round(((stats.totalSpend - stats.previousSpend) / stats.previousSpend) * 1000) / 10 : null

  return (
    <div className="p-6 space-y-3">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Vendor Performance Dashboard</h1>
          <p className="text-gray-500 mt-1">
            Evaluations, purchase orders, goods receipts and inspections this {PERIOD_LABEL[selectedPeriod]}, compared with the previous {PERIOD_LABEL[selectedPeriod]}
          </p>
        </div>
        <div className="flex gap-3">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="all">All categories</option>
            {(data?.categories ?? []).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value as PerformancePeriod)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="month">This Month</option>
            <option value="quarter">This Quarter</option>
            <option value="year">This Year</option>
          </select>
          <button
            onClick={overview.retry}
            disabled={overview.loading}
            className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${overview.loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={() =>
              exportToCsv(`vendor-performance-${selectedPeriod}-${new Date().toISOString().slice(0, 10)}`, vendorMetrics, [
                { key: 'vendorCode', label: 'Vendor Code' },
                { key: 'vendorName', label: 'Vendor' },
                { key: 'category', label: 'Category' },
                { key: 'evaluatedAt', label: 'Evaluated' },
                { key: 'overallScore', label: 'Overall Score' },
                { key: 'qualityScore', label: 'Quality' },
                { key: 'deliveryScore', label: 'Delivery' },
                { key: 'priceScore', label: 'Price' },
                { key: 'serviceScore', label: 'Responsiveness' },
                { key: 'complianceScore', label: 'Compliance' },
                { key: 'orderVolume', label: 'Orders' },
                { key: 'totalSpend', label: 'Committed Spend' },
                { key: 'receipts', label: 'Receipts' },
                { key: 'onTimeDeliveryRate', label: 'On-time Delivery %' },
                { key: 'averageLeadTime', label: 'Avg Lead Time (days)' },
                { key: 'acceptanceRate', label: 'Acceptance %' },
                { key: 'defectRate', label: 'Defect Rate %' },
                { key: 'riskLevel', label: 'Risk' },
                { key: 'trend', label: 'Trend' },
              ])
            }
            disabled={vendorMetrics.length === 0}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2 disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            Export Report
          </button>
        </div>
      </div>

      {/* Status banners */}
      {overview.loading && !data && (
        <div className="bg-blue-50 border border-blue-200 text-blue-700 rounded-lg p-3 text-sm">Loading vendor performance...</div>
      )}
      {overview.error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 text-sm flex items-center justify-between">
          <span>{overview.error}</span>
          <button onClick={overview.retry} className="underline">Retry</button>
        </div>
      )}
      {data && vendorMetrics.length === 0 && (
        <div className="bg-amber-50 border border-amber-200 text-amber-700 rounded-lg p-3 text-sm">
          No vendor evaluations, committed purchase orders or receipts for this {PERIOD_LABEL[selectedPeriod]}.
        </div>
      )}

      <ContractHealth />

      {selectedVendorForScorecard && (
        <div className="bg-blue-50/50 p-4 rounded-2xl border border-blue-100 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-blue-900 flex items-center gap-2">
              <Star className="h-5 w-5 text-blue-600" />
              Scorecard: {vendorMetrics.find((v) => v.vendorId === selectedVendorForScorecard)?.vendorName}
            </h3>
            <button onClick={() => setSelectedVendorForScorecard(null)} className="text-xs text-blue-600 hover:underline font-bold">
              Close Scorecard
            </button>
          </div>
          <VendorScorecard vendorId={selectedVendorForScorecard} />
        </div>
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Award className="h-8 w-8 text-indigo-500" />
            <Change value={stats?.avgScoreChange ?? null} />
          </div>
          <p className="text-2xl font-bold text-gray-900">{scoreText(stats?.avgScore ?? null)}</p>
          <p className="text-sm text-gray-500 mt-1">Avg evaluation score ({stats?.evaluated ?? 0} vendors)</p>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Truck className="h-8 w-8 text-blue-500" />
            <Change value={stats?.onTimeChange ?? null} />
          </div>
          <p className="text-2xl font-bold text-gray-900">{pctText(stats?.onTimeRate ?? null)}</p>
          <p className="text-sm text-gray-500 mt-1">On-time receipts ({stats?.timedReceipts ?? 0} with a due date)</p>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Shield className="h-8 w-8 text-green-500" />
            <Change value={stats?.acceptanceChange ?? null} />
          </div>
          <p className="text-2xl font-bold text-gray-900">{pctText(stats?.acceptanceRate ?? null)}</p>
          <p className="text-sm text-gray-500 mt-1">Accepted value of receipts</p>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <DollarSign className="h-8 w-8 text-purple-500" />
            <Change value={spendChange} unit="%" />
          </div>
          <p className="text-2xl font-bold text-gray-900">{money(stats?.totalSpend ?? 0)}</p>
          <p className="text-sm text-gray-500 mt-1">Committed spend ({stats?.orders ?? 0} POs)</p>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <AlertTriangle className="h-8 w-8 text-red-500" />
          </div>
          <p className="text-2xl font-bold text-red-600">{stats?.highRiskVendors ?? 0}</p>
          <p className="text-sm text-gray-500 mt-1">High risk (score below 65)</p>
        </div>

        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-8 w-8 text-green-500" />
          </div>
          <p className="text-2xl font-bold text-green-600">{stats?.improvingVendors ?? 0}</p>
          <p className="text-sm text-gray-500 mt-1">Improving · {stats?.decliningVendors ?? 0} declining</p>
        </div>
      </div>

      {/* Evaluation trend */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <h3 className="text-lg font-semibold text-gray-900">Evaluation Scores by Month</h3>
        <p className="text-xs text-gray-500 mb-2">Average sub-scores of the evaluations made each month (last 6 months)</p>
        {(data?.trend ?? []).every((m) => m.evaluations === 0) ? (
          <p className="text-sm text-gray-500 py-10 text-center">No evaluations in the last 6 months.</p>
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={data?.trend ?? []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis domain={[0, 100]} />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="quality" stroke="#10B981" strokeWidth={2} name="Quality" connectNulls />
              <Line type="monotone" dataKey="delivery" stroke="#3B82F6" strokeWidth={2} name="Delivery" connectNulls />
              <Line type="monotone" dataKey="price" stroke="#8B5CF6" strokeWidth={2} name="Price" connectNulls />
              <Line type="monotone" dataKey="service" stroke="#F59E0B" strokeWidth={2} name="Responsiveness" connectNulls />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-lg font-semibold text-gray-900">Category Performance</h3>
          <p className="text-xs text-gray-500 mb-2">Average latest evaluation score per vendor category</p>
          {(data?.categoryPerformance ?? []).length === 0 ? (
            <p className="text-sm text-gray-500 py-10 text-center">No evaluated vendors.</p>
          ) : (
            <ResponsiveContainer width="100%" height={250}>
              <BarChart data={data?.categoryPerformance ?? []} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" domain={[0, 100]} />
                <YAxis dataKey="category" type="category" width={120} />
                <Tooltip />
                <Bar dataKey="score" name="Score">
                  {(data?.categoryPerformance ?? []).map((entry) => (
                    <Cell key={entry.category} fill={entry.score >= 80 ? '#10B981' : entry.score >= 70 ? '#F59E0B' : '#EF4444'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-lg font-semibold text-gray-900">Delivery Performance</h3>
          <p className="text-xs text-gray-500 mb-2">Goods receipts this {PERIOD_LABEL[selectedPeriod]} against the PO delivery date</p>
          {deliveryTotal === 0 ? (
            <p className="text-sm text-gray-500 py-10 text-center">No receipts against a PO with a delivery date.</p>
          ) : (
            <ResponsiveContainer width="100%" height={250}>
              <PieChart>
                <Pie data={data?.deliveryDistribution ?? []} cx="50%" cy="50%" innerRadius={60} outerRadius={90} paddingAngle={5} dataKey="value">
                  {(data?.deliveryDistribution ?? []).map((entry) => (
                    <Cell key={entry.key} fill={DELIVERY_COLORS[entry.key]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Vendor table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="px-3 py-2 bg-gray-50 border-b">
          <h3 className="text-lg font-semibold text-gray-900">Vendor Scorecard</h3>
          {stats?.avgLeadTime != null && <p className="text-xs text-gray-500">Average lead time {stats.avgLeadTime} days (PO date to receipt)</p>}
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead className="bg-gray-50">
              <tr>
                {['Vendor', 'Overall', 'Quality', 'Delivery', 'Price', 'Responsiveness', 'Compliance', 'On-time', 'Accepted', 'Spend', 'Risk', 'Trend', 'Actions'].map((h, i) => (
                  <th key={h} className={`px-3 py-2 text-xs font-medium text-gray-500 uppercase tracking-wider ${i === 0 ? 'text-left' : 'text-center'}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {vendorMetrics.map((vendor) => (
                <tr key={vendor.vendorId} className="hover:bg-gray-50">
                  <td className="px-3 py-2">
                    <div className="text-sm font-medium text-gray-900">{vendor.vendorName}</div>
                    <div className="text-xs text-gray-500">
                      {vendor.vendorCode} • {vendor.category}
                      {vendor.evaluatedAt ? ` • evaluated ${vendor.evaluatedAt}` : ' • not evaluated'}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <div className={`inline-flex items-center justify-center w-14 h-14 rounded-full ${getScoreBgColor(vendor.overallScore)}`}>
                      <span className={`text-lg font-bold ${getScoreColor(vendor.overallScore)}`}>{scoreText(vendor.overallScore)}</span>
                    </div>
                  </td>
                  {[vendor.qualityScore, vendor.deliveryScore, vendor.priceScore, vendor.serviceScore, vendor.complianceScore].map((s, i) => (
                    <td key={i} className="px-3 py-2 text-center">
                      <span className={`text-sm font-medium ${getScoreColor(s)}`}>{scoreText(s)}</span>
                    </td>
                  ))}
                  <td className="px-3 py-2 text-center text-sm">
                    {pctText(vendor.onTimeDeliveryRate)}
                    <div className="text-xs text-gray-500">{vendor.receipts} receipt(s)</div>
                  </td>
                  <td className="px-3 py-2 text-center text-sm">
                    {pctText(vendor.acceptanceRate)}
                    {vendor.defectRate !== null && <div className="text-xs text-gray-500">{vendor.defectRate}% defects</div>}
                  </td>
                  <td className="px-3 py-2 text-center text-sm">
                    {money(vendor.totalSpend)}
                    <div className="text-xs text-gray-500">{vendor.orderVolume} PO(s)</div>
                  </td>
                  <td className="px-3 py-2 text-center">
                    <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full border ${getRiskColor(vendor.riskLevel)}`}>
                      {vendor.riskLevel ?? 'unassessed'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-center">
                    {vendor.trend ? (
                      <div className="flex items-center justify-center gap-1">
                        {getTrendIcon(vendor.trend)}
                        <span className="text-xs text-gray-500">{vendor.trend}</span>
                      </div>
                    ) : (
                      <span className="text-xs text-gray-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    <button
                      onClick={() => setSelectedVendorForScorecard(vendor.vendorId)}
                      className={`p-2 rounded-lg transition-colors ${selectedVendorForScorecard === vendor.vendorId ? 'bg-blue-600 text-white' : 'text-blue-600 hover:bg-blue-50'}`}
                      title="View scorecard"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-lg font-semibold text-gray-900 mb-2 flex items-center gap-2">
            <ThumbsUp className="h-5 w-5 text-green-500" />
            Top Performers
          </h3>
          {topVendors.length === 0 && <p className="text-sm text-gray-500">No evaluated vendors.</p>}
          <div className="space-y-3">
            {topVendors.map((vendor, index) => (
              <div key={vendor.vendorId} className="flex items-center justify-between p-3 bg-green-50 rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-green-600 text-white rounded-full flex items-center justify-center font-bold text-sm">{index + 1}</div>
                  <div>
                    <p className="font-medium text-gray-900">{vendor.vendorName}</p>
                    <p className="text-xs text-gray-500">{vendor.category}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-green-600">{vendor.overallScore}</p>
                  <p className="text-xs text-gray-500">Score</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-lg font-semibold text-gray-900 mb-2 flex items-center gap-2">
            <ThumbsDown className="h-5 w-5 text-red-500" />
            Needs Improvement
          </h3>
          {bottomVendors.length === 0 && <p className="text-sm text-gray-500">No other evaluated vendors.</p>}
          <div className="space-y-3">
            {bottomVendors.map((vendor, index) => (
              <div key={vendor.vendorId} className="flex items-center justify-between p-3 bg-red-50 rounded-lg">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 bg-red-600 text-white rounded-full flex items-center justify-center font-bold text-sm">{index + 1}</div>
                  <div>
                    <p className="font-medium text-gray-900">{vendor.vendorName}</p>
                    <p className="text-xs text-gray-500">{vendor.category}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold text-red-600">{vendor.overallScore}</p>
                  <p className="text-xs text-gray-500">Score</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <h3 className="text-lg font-semibold text-gray-900">Incoming Inspections by Vendor</h3>
        <p className="text-xs text-gray-500 mb-2">Inspections with a pass or fail result this {PERIOD_LABEL[selectedPeriod]}</p>
        {(data?.inspectionResults ?? []).length === 0 ? (
          <p className="text-sm text-gray-500 py-10 text-center flex items-center justify-center gap-2">
            <CheckCircle className="h-4 w-4" /> No completed inspections in this period.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={data?.inspectionResults ?? []}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="supplier" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="passed" stackId="a" fill="#10B981" name="Passed" />
              <Bar dataKey="failed" stackId="a" fill="#EF4444" name="Failed" />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  )
}
