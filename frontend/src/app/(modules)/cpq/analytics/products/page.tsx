'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import { exportDashboardCsv, KpiRow } from '@/components/cpq/CpqUi'
import {
  Package,
  TrendingUp,
  Banknote,
  ShoppingCart,
  GitMerge,
  Target,
  Download,
} from 'lucide-react'
import { cpqAnalyticsLiveService, type ProductsDashboardLive } from '@/services/cpq/cpq-analytics-live.service'
import {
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
  ResponsiveContainer,
} from 'recharts'
import { companyCurrency, currencySign } from '@/lib/currency';

// Fixed colour palette for the product-mix pie (config, not data).
const PRODUCT_MIX_COLORS = ['var(--chart-1)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-2)', 'var(--chart-6)', 'var(--chart-5)']

interface ProductMixRow { category: string; value: number; percentage: number; deals: number; color: string }
interface ProductTrendRow { month: string; kitchens: number; wardrobes: number; living: number; office: number; bathroom: number }
interface BundleRow { name: string; popularity: number; avgValue: number; margin: number; conversionRate: number }
interface ConfigTrendRow { feature: string; adoption: number; avgUpsell: number; deals: number }
interface CrossSellRow { product: string; successRate: number; avgValue: number; attempts: number; conversions: number }
interface ProfitabilityRow { category: string; revenue: number; cost: number; margin: number; deals: number; profitRatio: number }
interface TopProductRow { name: string; revenue: number; deals: number; avgValue: number; margin: number }

export default function CPQAnalyticsProductsPage() {
  const [timeRange, setTimeRange] = useState('last-6-months')

  // Data arrays wired to GET /cpq/analytics/dashboards/products. The dashboard
  // aggregates cpq_quote_items into topProducts; product mix and profitability
  // are derived from those same rows. Trend/bundle/config/cross-sell views have
  // no backing field on the endpoint and stay empty until the API exposes them.
  const [productMix, setProductMix] = useState<ProductMixRow[]>([])
  const [productTrend, setProductTrend] = useState<ProductTrendRow[]>([])
  const [bundles, setBundles] = useState<BundleRow[]>([])
  const [configTrends, setConfigTrends] = useState<ConfigTrendRow[]>([])
  const [crossSell, setCrossSell] = useState<CrossSellRow[]>([])
  const [profitability, setProfitability] = useState<ProfitabilityRow[]>([])
  const [topProducts, setTopProducts] = useState<TopProductRow[]>([])
  const [metrics, setMetrics] = useState<ProductsDashboardLive['metrics'] | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const dash = await cpqAnalyticsLiveService.getProductsDashboard(timeRange)
        if (!cancelled) setMetrics(dash.metrics ?? null)
        const rows = dash.topProducts ?? []
        const totalRevenue = dash.metrics?.totalRevenue || rows.reduce((s, r) => s + Number(r.totalRevenue || 0), 0)

        const top: TopProductRow[] = rows.map((r) => ({
          name: r.name || r.productId || 'Unknown',
          revenue: Number((Number(r.totalRevenue || 0) / 10000000).toFixed(2)), // ₹Cr
          deals: Number(r.timesQuoted || 0),
          avgValue: Number((Number(r.avgSellingPrice || 0) / 100000).toFixed(2)), // ₹L
          margin: 0,
        }))

        const mix: ProductMixRow[] = rows.map((r, idx) => {
          const rev = Number(r.totalRevenue || 0)
          return {
            category: r.name || r.productId || 'Unknown',
            value: Number((rev / 10000000).toFixed(2)),
            percentage: totalRevenue ? Number(percentText(rev, totalRevenue, 1)) : 0,
            deals: Number(r.timesQuoted || 0),
            color: PRODUCT_MIX_COLORS[idx % PRODUCT_MIX_COLORS.length],
          }
        })

        const profit: ProfitabilityRow[] = rows.map((r) => {
          const rev = Number(r.totalRevenue || 0) / 10000000
          return {
            category: r.name || r.productId || 'Unknown',
            revenue: Number(rev.toFixed(2)),
            cost: 0,
            margin: 0,
            deals: Number(r.timesQuoted || 0),
            profitRatio: 0,
          }
        })

        if (!cancelled) {
          setTopProducts(top)
          setProductMix(mix)
          setProfitability(profit)
          setProductTrend([])
          setBundles([])
          setConfigTrends([])
          setCrossSell([])
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load product analytics')
          setProductMix([]); setProductTrend([]); setBundles([])
          setConfigTrends([]); setCrossSell([]); setProfitability([]); setTopProducts([])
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
    exportDashboardCsv(`cpq-products-analytics-${timeRange}`, {
      productMix,
      productTrend,
      bundles,
      configTrends,
      crossSell,
      profitability,
      topProducts,
    })
  return (
    <div className="p-3">
      {/* Header Actions */}
      <div className="mb-3 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Product Analytics</h1>
          <p className="text-sm text-gray-600 mt-1">Product mix, bundling, and profitability analysis</p>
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
        <div className="mb-2 text-sm text-gray-500">Loading product analytics...</div>
      )}
      {!isLoading && loadError && (
        <div className="mb-2 text-sm text-red-600">{loadError}</div>
      )}

      {/* Key Metrics (from the dashboard API) */}
      <KpiRow
        items={[
            { label: 'Quoted revenue', value: inr(metrics?.totalRevenue) },
            { label: 'Distinct products quoted', value: metrics?.distinctProducts ?? 0 },
            { label: 'Quote lines', value: metrics?.totalLineItems ?? 0 },
            { label: 'Top product', value: topProducts[0]?.name ?? '—' },
          ]}
      />

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 mb-2">
        {/* Product Mix */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Product Mix by Revenue</h3>
              <p className="text-sm text-gray-600">Revenue distribution across categories</p>
            </div>
            <Package className="h-4 w-4 text-blue-600" />
          </div>
          <div className="flex items-center gap-3">
            <ResponsiveContainer width="50%" height={250}>
              <PieChart>
                <Pie
                  data={productMix}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ category, percentage }) => `${percentage}%`}
                  outerRadius={80}
                  fill="var(--chart-3)"
                  dataKey="percentage"
                >
                  {productMix.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
            <div className="flex-1 space-y-2">
              {productMix.map((item, idx) => (
                <div key={idx} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full" style={{ backgroundColor: item.color }}></div>
                    <span className="text-sm font-medium text-gray-700">{item.category}</span>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-gray-900">{currencySign()}{item.value}Cr</p>
                    <p className="text-xs text-gray-500">{item.deals} deals</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Product Revenue Trend */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Product Revenue Trend</h3>
              <p className="text-sm text-gray-600">Monthly revenue by category ({currencySign()}Cr)</p>
            </div>
            <TrendingUp className="h-4 w-4 text-green-600" />
          </div>
          <ResponsiveContainer width="100%" height={250}>
            <AreaChart data={productTrend}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Area type="monotone" dataKey="kitchens" stackId="1" stroke="var(--chart-1)" fill="#93c5fd" name="Kitchens" />
              <Area type="monotone" dataKey="wardrobes" stackId="1" stroke="var(--chart-3)" fill="var(--chart-3)" name="Wardrobes" />
              <Area type="monotone" dataKey="living" stackId="1" stroke="var(--chart-4)" fill="#6ee7b7" name="Living Room" />
              <Area type="monotone" dataKey="office" stackId="1" stroke="var(--chart-2)" fill="#fcd34d" name="Office" />
              <Area type="monotone" dataKey="bathroom" stackId="1" stroke="var(--chart-6)" fill="#fca5a5" name="Bathroom" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Bundle Performance */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Bundle Performance</h3>
            <p className="text-sm text-gray-600">Popular product bundles and their metrics</p>
          </div>
          <GitMerge className="h-4 w-4 text-purple-600" />
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Bundle Name</th>
                <th className="text-right">Popularity</th>
                <th className="text-right">Avg Value</th>
                <th className="text-right">Margin</th>
                <th className="text-right">Conversion Rate</th>
                <th className="text-right">Performance</th>
              </tr>
            </thead>
            <tbody>
              {bundles.map((bundle, idx) => (
                <tr key={idx}>
                  <td>
                    <p className="font-medium text-gray-900">{bundle.name}</p>
                  </td>
                  <td className="text-right">
                    <span className="text-gray-900 font-medium">{bundle.popularity}</span>
                  </td>
                  <td className="text-right">
                    <span className="text-blue-600 font-semibold">{currencySign()}{bundle.avgValue}L</span>
                  </td>
                  <td className="text-right">
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${
                      bundle.margin >= 28 ? 'bg-green-100 text-green-700' :
                      bundle.margin >= 25 ? 'bg-yellow-100 text-yellow-700' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {bundle.margin}%
                    </span>
                  </td>
                  <td className="text-right">
                    <span className="text-purple-600 font-semibold">{bundle.conversionRate}%</span>
                  </td>
                  <td className="text-right">
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${
                      bundle.conversionRate >= 60 ? 'bg-green-100 text-green-700' :
                      bundle.conversionRate >= 50 ? 'bg-yellow-100 text-yellow-700' :
                      'bg-orange-100 text-orange-700'
                    }`}>
                      {bundle.conversionRate >= 60 ? 'Excellent' :
                       bundle.conversionRate >= 50 ? 'Good' : 'Average'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Configuration Trends */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Configuration & Upsell Trends</h3>
            <p className="text-sm text-gray-600">Feature adoption and average upsell value</p>
          </div>
          <Target className="h-4 w-4 text-orange-600" />
        </div>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={configTrends}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="feature" angle={-45} textAnchor="end" height={100} />
            <YAxis yAxisId="left" />
            <YAxis yAxisId="right" orientation="right" />
            <Tooltip />
            <Legend />
            <Bar yAxisId="left" dataKey="adoption" fill="var(--chart-3)" name="Adoption %" />
            <Bar yAxisId="right" dataKey="avgUpsell" fill="var(--chart-4)" name={`Avg Upsell (${currencySign()}L)`} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Cross-Sell Performance */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Cross-Sell Performance</h3>
            <p className="text-sm text-gray-600">Product cross-sell success rates and values</p>
          </div>
          <ShoppingCart className="h-4 w-4 text-green-600" />
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Product Pair</th>
                <th className="text-right">Attempts</th>
                <th className="text-right">Conversions</th>
                <th className="text-right">Success Rate</th>
                <th className="text-right">Avg Value</th>
                <th className="text-right">Effectiveness</th>
              </tr>
            </thead>
            <tbody>
              {crossSell.map((item, idx) => (
                <tr key={idx}>
                  <td>
                    <p className="font-medium text-gray-900">{item.product}</p>
                  </td>
                  <td className="text-right">
                    <span className="text-gray-700">{item.attempts}</span>
                  </td>
                  <td className="text-right">
                    <span className="text-green-600 font-medium">{item.conversions}</span>
                  </td>
                  <td className="text-right">
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${
                      item.successRate >= 45 ? 'bg-green-100 text-green-700' :
                      item.successRate >= 35 ? 'bg-yellow-100 text-yellow-700' :
                      'bg-red-100 text-red-700'
                    }`}>
                      {item.successRate}%
                    </span>
                  </td>
                  <td className="text-right">
                    <span className="text-blue-600 font-semibold">{currencySign()}{item.avgValue}L</span>
                  </td>
                  <td className="text-right">
                    <span className={`px-2 py-1 rounded text-xs font-semibold ${
                      item.successRate >= 45 ? 'bg-green-100 text-green-700' :
                      item.successRate >= 35 ? 'bg-yellow-100 text-yellow-700' :
                      'bg-orange-100 text-orange-700'
                    }`}>
                      {item.successRate >= 45 ? 'High' :
                       item.successRate >= 35 ? 'Medium' : 'Low'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 mb-2">
        {/* Product Profitability */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Product Profitability</h3>
              <p className="text-sm text-gray-600">Revenue vs cost by category ({currencySign()}Cr)</p>
            </div>
            <Banknote className="h-4 w-4 text-green-600" />
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={profitability}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="category" angle={-45} textAnchor="end" height={100} />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="revenue" fill="var(--chart-1)" name="Revenue" />
              <Bar dataKey="cost" fill="var(--chart-6)" name="Cost" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Top Products */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Top 5 Products by Revenue</h3>
              <p className="text-sm text-gray-600">Best performing individual products</p>
            </div>
            <Target className="h-4 w-4 text-purple-600" />
          </div>
          <div className="space-y-2">
            {topProducts.map((product, idx) => (
              <div key={idx} className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <div className="flex items-center justify-center w-8 h-8 rounded-full bg-white border border-gray-200 text-purple-700 font-semibold text-sm">
                      {idx + 1}
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{product.name}</p>
                      <p className="text-xs text-gray-500">{product.deals} deals</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-semibold text-blue-600">{currencySign()}{product.revenue}Cr</p>
                    <p className="text-xs text-gray-500">{currencySign()}{product.avgValue}L avg</p>
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className={`px-2 py-1 rounded font-semibold ${
                    product.margin >= 28 ? 'bg-green-100 text-green-700' :
                    product.margin >= 25 ? 'bg-yellow-100 text-yellow-700' :
                    'bg-red-100 text-red-700'
                  }`}>
                    {product.margin}% margin
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

    </div>
  )
}
