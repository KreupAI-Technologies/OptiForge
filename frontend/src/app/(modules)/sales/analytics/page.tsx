'use client'

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { ArrowLeft, TrendingUp, TrendingDown, DollarSign, Package, Users, ShoppingCart, BarChart3, PieChart, Target, Calendar, AlertCircle } from 'lucide-react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { salesConfigService, SalesAnalyticsDashboardDto } from '@/services/sales-config.service'

const EMPTY_STATS: SalesAnalyticsDashboardDto['currentStats'] = {
  revenue: 0,
  revenueGrowth: 0,
  orders: 0,
  ordersGrowth: 0,
  avgOrderValue: 0,
  avgOrderGrowth: 0,
  customers: 0,
  customersGrowth: 0,
  conversionRate: 0,
  conversionGrowth: 0,
}

export default function SalesAnalyticsPage() {
  const router = useRouter()
  const [timeframe, setTimeframe] = useState('month')

  const [monthlySales, setMonthlySales] = useState<SalesAnalyticsDashboardDto['monthlySales']>([])
  const [categoryData, setCategoryData] = useState<SalesAnalyticsDashboardDto['categoryData']>([])
  const [topProducts, setTopProducts] = useState<SalesAnalyticsDashboardDto['topProducts']>([])
  const [regionalData, setRegionalData] = useState<SalesAnalyticsDashboardDto['regionalData']>([])
  const [currentStats, setCurrentStats] = useState(EMPTY_STATS)
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const data = await salesConfigService.getAnalyticsDashboard()
        if (cancelled) return
        setCurrentStats(data.currentStats ?? EMPTY_STATS)
        setMonthlySales(Array.isArray(data.monthlySales) ? data.monthlySales : [])
        setCategoryData(Array.isArray(data.categoryData) ? data.categoryData : [])
        setTopProducts(Array.isArray(data.topProducts) ? data.topProducts : [])
        setRegionalData(Array.isArray(data.regionalData) ? data.regionalData : [])
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load analytics')
          setCurrentStats(EMPTY_STATS)
          setMonthlySales([])
          setCategoryData([])
          setTopProducts([])
          setRegionalData([])
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const maxMonthlyRevenue = Math.max(1, ...monthlySales.map((m) => m.revenue))
  const maxCategoryRevenue = Math.max(1, ...categoryData.map((c) => c.revenue))
  const maxRegionalRevenue = Math.max(1, ...regionalData.map((r) => r.revenue))

  return (
    <div className="p-3">
      {/* Inline Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Sales Analytics Dashboard</h1>
            <p className="text-sm text-gray-600 mt-1">Comprehensive sales performance insights</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={timeframe}
            onChange={(e) => setTimeframe(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="week">This Week</option>
            <option value="month">This Month</option>
            <option value="quarter">This Quarter</option>
            <option value="year">This Year</option>
          </select>
        </div>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading sales analytics…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2 mb-2">
        <div className="bg-primary-600 rounded-lg p-3 text-white">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-blue-100">Total Revenue</p>
            <DollarSign className="h-4 w-4 text-blue-200" />
          </div>
          <p className="text-xl font-semibold">₹{((Number(currentStats.revenue) || 0) / 10000000).toFixed(2)}Cr</p>
          <div className="flex items-center gap-1 mt-2">
            <TrendingUp className="h-4 w-4" />
            <span className="text-sm">{currentStats.revenueGrowth}% vs last month</span>
          </div>
        </div>

        <div className="bg-green-600 rounded-lg p-3 text-white">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-green-100">Total Orders</p>
            <ShoppingCart className="h-4 w-4 text-green-200" />
          </div>
          <p className="text-xl font-semibold">{currentStats.orders}</p>
          <div className="flex items-center gap-1 mt-2">
            <TrendingUp className="h-4 w-4" />
            <span className="text-sm">{currentStats.ordersGrowth}% vs last month</span>
          </div>
        </div>

        <div className="bg-primary-600 rounded-lg p-3 text-white">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-purple-100">Avg Order Value</p>
            <BarChart3 className="h-4 w-4 text-purple-200" />
          </div>
          <p className="text-xl font-semibold">₹{((Number(currentStats.avgOrderValue) || 0) / 1000).toFixed(0)}K</p>
          <div className="flex items-center gap-1 mt-2">
            <TrendingUp className="h-4 w-4" />
            <span className="text-sm">{currentStats.avgOrderGrowth}% vs last month</span>
          </div>
        </div>

        <div className="bg-orange-600 rounded-lg p-3 text-white">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-orange-100">Active Customers</p>
            <Users className="h-4 w-4 text-orange-200" />
          </div>
          <p className="text-xl font-semibold">{currentStats.customers}</p>
          <div className="flex items-center gap-1 mt-2">
            <TrendingUp className="h-4 w-4" />
            <span className="text-sm">{currentStats.customersGrowth}% vs last month</span>
          </div>
        </div>

        <div className="bg-primary-600 rounded-lg p-3 text-white">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-pink-100">Conversion Rate</p>
            <Target className="h-4 w-4 text-pink-200" />
          </div>
          <p className="text-xl font-semibold">{currentStats.conversionRate}%</p>
          <div className="flex items-center gap-1 mt-2">
            <TrendingUp className="h-4 w-4" />
            <span className="text-sm">{currentStats.conversionGrowth}% vs last month</span>
          </div>
        </div>
      </div>

      {/* Quick Links */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2 mb-2">
        <Link href="/sales/analytics/reports" className={buttonVariants({ variant: 'outline' })}>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-100 rounded-lg">
              <BarChart3 className="h-4 w-4 text-blue-600" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Reports</h3>
              <p className="text-xs text-gray-600">Sales reports</p>
            </div>
          </div>
        </Link>

        <Link href="/sales/analytics/products" className={buttonVariants({ variant: 'outline' })}>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-purple-100 rounded-lg">
              <Package className="h-4 w-4 text-purple-600" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Products</h3>
              <p className="text-xs text-gray-600">Product analytics</p>
            </div>
          </div>
        </Link>

        <Link href="/sales/analytics/customers" className={buttonVariants({ variant: 'outline' })}>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-green-100 rounded-lg">
              <Users className="h-4 w-4 text-green-600" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Customers</h3>
              <p className="text-xs text-gray-600">Customer insights</p>
            </div>
          </div>
        </Link>

        <Link href="/sales/analytics/forecast" className={buttonVariants({ variant: 'outline' })}>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-orange-100 rounded-lg">
              <TrendingUp className="h-4 w-4 text-orange-600" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Forecast</h3>
              <p className="text-xs text-gray-600">Sales predictions</p>
            </div>
          </div>
        </Link>

        <Link href="/sales/analytics/targets" className={buttonVariants({ variant: 'outline' })}>
          <div className="flex items-center gap-3">
            <div className="p-3 bg-pink-100 rounded-lg">
              <Target className="h-4 w-4 text-pink-600" />
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">Targets</h3>
              <p className="text-xs text-gray-600">Goals & targets</p>
            </div>
          </div>
        </Link>
      </div>

      {/* Monthly Trend Chart */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-base font-semibold text-gray-900">Revenue Trend (₹ Lakhs)</h2>
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-600">Jan - Oct 2025</span>
          </div>
        </div>
        <div className="space-y-2">
          {monthlySales.map((data, index) => (
            <div key={data.month} className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-gray-700 w-12">{data.month}</span>
                <span className="text-gray-600 w-20 text-right">{data.orders} orders</span>
                <span className="font-semibold text-gray-900 w-24 text-right">₹{data.revenue}L</span>
              </div>
              <div className="relative w-full bg-gray-200 rounded-full h-3">
                <div
                  className="absolute top-0 left-0 h-3 rounded-full bg-primary-600"
                  style={{ width: `${(data.revenue / maxMonthlyRevenue) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Category Performance & Regional Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 mb-2">
        {/* Category Performance */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-base font-semibold text-gray-900">Category Performance</h2>
            <PieChart className="h-4 w-4 text-gray-600" />
          </div>
          <div className="space-y-2">
            {categoryData.map((cat) => (
              <div key={cat.category} className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-gray-700">{cat.category}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-gray-600">{cat.orders} orders</span>
                    <span className={`flex items-center gap-1 ${cat.growth >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {cat.growth >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                      {Math.abs(cat.growth)}%
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full bg-${cat.color}-500`}
                      style={{ width: `${(cat.revenue / maxCategoryRevenue) * 100}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold text-gray-900 w-20 text-right">₹{((Number(cat.revenue) || 0) / 100000).toFixed(1)}L</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Regional Performance */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-base font-semibold text-gray-900">Regional Performance</h2>
            <BarChart3 className="h-4 w-4 text-gray-600" />
          </div>
          <div className="space-y-2">
            {regionalData.map((region) => (
              <div key={region.region} className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-gray-900">{region.region}</span>
                  <span className={`flex items-center gap-1 text-sm font-semibold ${region.growth >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {region.growth >= 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                    {Math.abs(region.growth)}%
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 bg-gray-200 rounded-full h-3">
                    <div
                      className={`h-3 rounded-full bg-${region.color}-500`}
                      style={{ width: `${(region.revenue / maxRegionalRevenue) * 100}%` }}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">{region.orders} orders</span>
                  <span className="font-semibold text-gray-900">₹{((Number(region.revenue) || 0) / 100000).toFixed(1)}L</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top Performing Products */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-base font-semibold text-gray-900">Top Performing Kitchen Products</h2>
          <Package className="h-4 w-4 text-gray-600" />
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Rank</th>
                <th>Product Name</th>
                <th>Product Code</th>
                <th className="text-right">Units Sold</th>
                <th className="text-right">Avg Price</th>
                <th className="text-right">Revenue</th>
              </tr>
            </thead>
            <tbody>
              {topProducts.map((product, index) => (
                <tr key={product.code}>
                  <td>
                    <div className="flex items-center justify-center w-8 h-8 rounded-full font-semibold bg-primary-100 text-primary-800">
                      {index + 1}
                    </div>
                  </td>
                  <td>
                    <p className="font-medium text-gray-900">{product.name}</p>
                  </td>
                  <td>
                    <span className="text-gray-600 font-mono">{product.code}</span>
                  </td>
                  <td className="text-right">
                    <span className="font-medium text-gray-900">{(product.units ?? 0).toLocaleString('en-IN')}</span>
                  </td>
                  <td className="text-right">
                    <span className="text-gray-700">₹{(product.avgPrice ?? 0).toLocaleString('en-IN')}</span>
                  </td>
                  <td className="text-right">
                    <span className="font-semibold text-green-600">₹{((Number(product.revenue) || 0) / 100000).toFixed(2)}L</span>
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
