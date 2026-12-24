'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { exportDashboardCsv, KpiRow } from '@/components/cpq/CpqUi'
import {
  Percent,
  TrendingUp,
  TrendingDown,
  Banknote,
  Users,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Download,
} from 'lucide-react'
import { cpqAnalyticsLiveService, type DiscountsDashboardLive } from '@/services/cpq/cpq-analytics-live.service'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer
} from 'recharts'
import { companyCurrency, currencySign } from '@/lib/currency';

// Fixed colour palette for the discount-distribution pie (config, not data).
const DISCOUNT_DIST_COLORS = ['var(--chart-4)', 'var(--chart-1)', 'var(--chart-3)', 'var(--chart-2)', 'var(--chart-6)', '#991b1b']

interface DiscountTrendRow { month: string; avgDiscount: number; totalDiscountValue: number; dealsWithDiscount: number }
interface DiscountDistRow { range: string; count: number; percentage: number; color: string }
interface DiscountByCustomerRow { type: string; avgDiscount: number; deals: number; totalValue: number; margin: number }
interface ApprovalPatternRow { approver: string; avgDiscount: number; count: number; approved: number; rejected: number; approvalRate: number }
interface MarginImpactRow { discountRange: string; avgMargin: number; deals: number; revenue: number }
interface DiscountEffRow { range: string; winRate: number; lostDeals: number; wonDeals: number }
interface DiscountByProductRow { category: string; avgDiscount: number; deals: number; totalValue: number; margin: number }

export default function CPQAnalyticsDiscountsPage() {
  const [timeRange, setTimeRange] = useState('last-6-months')

  // Data arrays wired to GET /cpq/analytics/dashboards/discounts (aggregates
  // cpq_quotes). discountTrend, discountDistribution and marginImpact come
  // straight from the endpoint. Customer/approval/effectiveness/category cuts
  // have no backing field and stay empty until the API exposes them.
  const [discountTrend, setDiscountTrend] = useState<DiscountTrendRow[]>([])
  const [discountDistribution, setDiscountDistribution] = useState<DiscountDistRow[]>([])
  const [discountByCustomer, setDiscountByCustomer] = useState<DiscountByCustomerRow[]>([])
  const [approvalPatterns, setApprovalPatterns] = useState<ApprovalPatternRow[]>([])
  const [marginImpact, setMarginImpact] = useState<MarginImpactRow[]>([])
  const [discountEffectiveness, setDiscountEffectiveness] = useState<DiscountEffRow[]>([])
  const [discountByProduct, setDiscountByProduct] = useState<DiscountByProductRow[]>([])
  const [metrics, setMetrics] = useState<DiscountsDashboardLive['metrics'] | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const dash = await cpqAnalyticsLiveService.getDiscountsDashboard(timeRange)
        if (!cancelled) setMetrics(dash.metrics ?? null)

        const trend: DiscountTrendRow[] = (dash.discountTrend ?? []).map((t) => ({
          month: t.month,
          avgDiscount: Number(t.avgDiscount || 0),
          totalDiscountValue: 0,
          dealsWithDiscount: 0,
        }))

        const dist: DiscountDistRow[] = (dash.discountDistribution ?? []).map((d, idx) => ({
          range: d.range,
          count: Number(d.count || 0),
          percentage: Number(d.percentage || 0),
          color: DISCOUNT_DIST_COLORS[idx % DISCOUNT_DIST_COLORS.length],
        }))

        const margin: MarginImpactRow[] = (dash.marginImpact ?? []).map((m) => ({
          discountRange: m.month,
          avgMargin: Number(m.avgMargin || 0),
          deals: 0,
          revenue: 0,
        }))

        if (!cancelled) {
          setDiscountTrend(trend)
          setDiscountDistribution(dist)
          setMarginImpact(margin)
          setDiscountByCustomer([])
          setApprovalPatterns([])
          setDiscountEffectiveness([])
          setDiscountByProduct([])
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load discount analytics')
          setDiscountTrend([]); setDiscountDistribution([]); setDiscountByCustomer([])
          setApprovalPatterns([]); setMarginImpact([]); setDiscountEffectiveness([]); setDiscountByProduct([])
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [timeRange])


  const inr = (v?: number) =>
    new Intl.NumberFormat('en-IN', { style: 'currency', currency: companyCurrency(), notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(Number(v) || 0)
  const exportDashboard = () =>
    exportDashboardCsv(`cpq-discounts-analytics-${timeRange}`, {
      discountTrend,
      discountDistribution,
      discountByCustomer,
      approvalPatterns,
      marginImpact,
      discountEffectiveness,
      discountByProduct,
    })
  return (
    <div className="p-3">
      {/* Header Actions */}
      <div className="mb-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Discount Analytics</h1>
          <p className="text-sm text-gray-600 mt-1">Discount patterns and impact analysis</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="last-30-days">Last 30 Days</option>
            <option value="last-90-days">Last 90 Days</option>
            <option value="last-6-months">Last 6 Months</option>
            <option value="last-year">Last Year</option>
          </select>
          <Button type="button" onClick={exportDashboard}>
            <Download />
            Export
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="mb-2 text-sm text-gray-500">Loading discount analytics...</div>
      )}
      {!isLoading && loadError && (
        <div className="mb-2 text-sm text-red-600">{loadError}</div>
      )}

      {/* Key Metrics (from the dashboard API) */}
      <KpiRow
        items={[
            { label: 'Average discount', value: `${metrics?.avgDiscountPercentage ?? 0}%` },
            { label: 'Total discount given', value: inr(metrics?.totalDiscountAmount) },
            { label: 'Quotes with a discount', value: metrics?.quotesWithDiscount ?? 0 },
            { label: 'Discount bands', value: discountDistribution.length },
          ]}
      />

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 mb-2">
        {/* Discount Trend */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Discount Trend Over Time</h3>
              <p className="text-sm text-gray-600">Average discount rate and total value</p>
            </div>
            <Percent className="h-4 w-4 text-purple-600" />
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={discountTrend}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis yAxisId="left" />
              <YAxis yAxisId="right" orientation="right" />
              <Tooltip />
              <Legend />
              <Line yAxisId="left" type="monotone" dataKey="avgDiscount" stroke="var(--chart-3)" strokeWidth={2} name="Avg Discount %" />
              <Line yAxisId="right" type="monotone" dataKey="totalDiscountValue" stroke="var(--chart-6)" strokeWidth={2} name={`Total Value (${currencySign()}Cr)`} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Discount Distribution */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Discount Distribution</h3>
              <p className="text-sm text-gray-600">Deal count by discount range</p>
            </div>
            <Banknote className="h-4 w-4 text-blue-600" />
          </div>
          <div className="flex items-center gap-3">
            <ResponsiveContainer width="50%" height={250}>
              <PieChart>
                <Pie
                  data={discountDistribution}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ range, percentage }) => `${range}: ${percentage}%`}
                  outerRadius={80}
                  fill="var(--chart-3)"
                  dataKey="percentage"
                >
                  {discountDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex-1 space-y-2">
              {discountDistribution.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }}></div>
                    <span className="text-sm font-medium text-gray-700">{item.range}</span>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-gray-900">{item.count}</p>
                    <p className="text-xs text-gray-500">{item.percentage}%</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Discount by Customer Type */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Discount Analysis by Customer Type</h3>
            <p className="text-sm text-gray-600">Average discount and margin impact by segment</p>
          </div>
          <Users className="h-4 w-4 text-green-600" />
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Customer Type</th>
                <th className="text-right">Avg Discount</th>
                <th className="text-right">Deal Count</th>
                <th className="text-right">Total Value</th>
                <th className="text-right">Avg Margin</th>
                <th className="text-right">Health</th>
              </tr>
            </thead>
            <tbody>
              {discountByCustomer.map((item, idx) => (
                <tr key={idx}>
                  <td>
                    <p className="font-medium text-gray-900">{item.type}</p>
                  </td>
                  <td className="text-right">
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${
                      item.avgDiscount <= 10 ? 'bg-green-100 text-green-700' :
                      item.avgDiscount <= 15 ? 'bg-yellow-100 text-yellow-700' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {item.avgDiscount}%
                    </span>
                  </td>
                  <td className="text-right">
                    <span className="text-gray-900 font-medium">{item.deals}</span>
                  </td>
                  <td className="text-right">
                    <span className="text-blue-600 font-semibold">{currencySign()}{item.totalValue}Cr</span>
                  </td>
                  <td className="text-right">
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${
                      item.margin >= 28 ? 'bg-green-100 text-green-700' :
                      item.margin >= 25 ? 'bg-yellow-100 text-yellow-700' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {item.margin}%
                    </span>
                  </td>
                  <td className="text-right">
                    {item.margin >= 28 ? (
                      <CheckCircle className="h-4 w-4 text-green-600 ml-auto" />
                    ) : item.margin >= 25 ? (
                      <AlertTriangle className="h-4 w-4 text-yellow-600 ml-auto" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-600 ml-auto" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Approval Patterns */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Approval Patterns by Level</h3>
            <p className="text-sm text-gray-600">Discount approvals across organizational hierarchy</p>
          </div>
          <CheckCircle className="h-4 w-4 text-green-600" />
        </div>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={approvalPatterns}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="approver" />
            <YAxis yAxisId="left" />
            <YAxis yAxisId="right" orientation="right" />
            <Tooltip />
            <Legend />
            <Bar yAxisId="left" dataKey="approved" stackId="a" fill="var(--chart-4)" name="Approved" />
            <Bar yAxisId="left" dataKey="rejected" stackId="a" fill="var(--chart-6)" name="Rejected" />
            <Line yAxisId="right" type="monotone" dataKey="avgDiscount" stroke="var(--chart-3)" strokeWidth={2} name="Avg Discount %" />
          </BarChart>
        </ResponsiveContainer>
        <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-2">
          {approvalPatterns.map((item, idx) => (
            <div key={idx} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
              <p className="text-xs font-medium text-gray-600">{item.approver}</p>
              <p className="text-base font-semibold text-gray-900">{item.approvalRate}%</p>
              <p className="text-xs text-gray-500">approval rate</p>
              <p className="text-xs text-purple-600 font-semibold mt-1">{item.avgDiscount}% avg</p>
            </div>
          ))}
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 mb-2">
        {/* Margin Impact */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Margin Impact by Discount Level</h3>
              <p className="text-sm text-gray-600">How discounts affect profitability</p>
            </div>
            <TrendingDown className="h-4 w-4 text-red-600" />
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={marginImpact}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="discountRange" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Area type="monotone" dataKey="avgMargin" stroke="var(--chart-4)" fill="#d1fae5" name="Avg Margin %" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Discount Effectiveness */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Discount Effectiveness</h3>
              <p className="text-sm text-gray-600">Win rate by discount level</p>
            </div>
            <TrendingUp className="h-4 w-4 text-orange-600" />
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={discountEffectiveness}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="range" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="winRate" fill="var(--chart-1)" name="Win Rate %" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Discount by Product Category */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Discount Analysis by Product Category</h3>
            <p className="text-sm text-gray-600">Category-wise discount patterns and impact</p>
          </div>
          <Banknote className="h-4 w-4 text-purple-600" />
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Product Category</th>
                <th className="text-right">Avg Discount</th>
                <th className="text-right">Deal Count</th>
                <th className="text-right">Total Value</th>
                <th className="text-right">Avg Margin</th>
                <th className="text-right">Recommendation</th>
              </tr>
            </thead>
            <tbody>
              {discountByProduct.map((item, idx) => (
                <tr key={idx}>
                  <td>
                    <p className="font-medium text-gray-900">{item.category}</p>
                  </td>
                  <td className="text-right">
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${
                      item.avgDiscount <= 10 ? 'bg-green-100 text-green-700' :
                      item.avgDiscount <= 15 ? 'bg-yellow-100 text-yellow-700' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {item.avgDiscount}%
                    </span>
                  </td>
                  <td className="text-right">
                    <span className="text-gray-900 font-medium">{item.deals}</span>
                  </td>
                  <td className="text-right">
                    <span className="text-blue-600 font-semibold">{currencySign()}{item.totalValue}Cr</span>
                  </td>
                  <td className="text-right">
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${
                      item.margin >= 28 ? 'bg-green-100 text-green-700' :
                      item.margin >= 25 ? 'bg-yellow-100 text-yellow-700' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {item.margin}%
                    </span>
                  </td>
                  <td className="text-right">
                    <p className="text-xs text-gray-600">
                      {item.avgDiscount <= 10 ? 'Maintain strategy' :
                       item.avgDiscount <= 15 ? 'Monitor closely' :
                       'Review pricing'}
                    </p>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

    </div>
  )
}
