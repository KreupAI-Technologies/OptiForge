'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useEffect, useState } from 'react'
import { ArrowLeft, Package, TrendingUp, TrendingDown, Banknote, Star, AlertCircle, BarChart3 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { salesConfigService } from '@/services/sales-config.service'
import { compactMoney, currencySign } from '@/lib/currency';

interface ProductAnalytics {
  code: string
  name: string
  category: string
  unitsSold: number
  revenue: number
  avgPrice: number
  stockLevel: number
  reorderPoint: number
  margin: number
  rating: number
  reviews: number
  returns: number
  returnRate: number
  trend: number
  topRegion: string
  topCustomerType: string
}

export default function ProductsAnalyticsPage() {
  const router = useRouter()
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [sortBy, setSortBy] = useState('revenue')
  const [products, setProducts] = useState<ProductAnalytics[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        const rows = await salesConfigService.getProductAnalytics()
        if (cancelled) return
        const mapped: ProductAnalytics[] = (Array.isArray(rows) ? rows : []).map((r) => ({
          code: r.code ?? '',
          name: r.name ?? '',
          category: r.category ?? 'General',
          unitsSold: Number(r.unitsSold) || 0,
          revenue: Number(r.revenue) || 0,
          avgPrice: Number(r.avgPrice) || 0,
          stockLevel: Number(r.stockLevel) || 0,
          reorderPoint: Number(r.reorderPoint) || 0,
          margin: Number(r.margin) || 0,
          rating: Number(r.rating) || 0,
          reviews: Number(r.reviews) || 0,
          returns: Number(r.returns) || 0,
          returnRate: Number(r.returnRate) || 0,
          trend: Number(r.trend) || 0,
          topRegion: r.topRegion ?? '',
          topCustomerType: r.topCustomerType ?? '',
        }))
        setProducts(mapped)
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : 'Failed to load product analytics')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  const categories = ['all', 'Kitchen Sinks', 'Kitchen Faucets', 'Cookware', 'Kitchen Appliances', 'Kitchen Storage', 'Kitchen Ventilation', 'Countertops', 'Kitchen Accessories']

  const sortOptions = [
    { value: 'revenue', label: 'Revenue (High to Low)' },
    { value: 'units', label: 'Units Sold (High to Low)' },
    { value: 'margin', label: 'Margin (High to Low)' },
    { value: 'rating', label: 'Rating (High to Low)' },
    { value: 'trend', label: 'Growth (High to Low)' }
  ]

  const filteredProducts = products
    .filter(product => selectedCategory === 'all' || product.category === selectedCategory)
    .sort((a, b) => {
      switch (sortBy) {
        case 'revenue':
          return b.revenue - a.revenue
        case 'units':
          return b.unitsSold - a.unitsSold
        case 'margin':
          return b.margin - a.margin
        case 'rating':
          return b.rating - a.rating
        case 'trend':
          return b.trend - a.trend
        default:
          return 0
      }
    })

  const stats = {
    totalProducts: filteredProducts.length,
    totalRevenue: filteredProducts.reduce((sum, p) => sum + (Number(p.revenue) || 0), 0),
    avgMargin: filteredProducts.length ? filteredProducts.reduce((sum, p) => sum + (Number(p.margin) || 0), 0) / (filteredProducts.length || 1) : 0,
    avgRating: filteredProducts.length ? filteredProducts.reduce((sum, p) => sum + (Number(p.rating) || 0), 0) / (filteredProducts.length || 1) : 0,
    lowStockItems: filteredProducts.filter(p => p.stockLevel < p.reorderPoint).length
  }

  if (isLoading) {
    return (
      <div className="w-full h-full px-3 py-3 flex items-center justify-center text-gray-500">
        Loading product analytics...
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="w-full h-full px-3 py-3 flex items-center justify-center text-red-600">
        {loadError}
      </div>
    )
  }

  return (
    <div className="p-3">
      {/* Inline Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Product Analytics</h1>
            <p className="text-sm text-gray-600 mt-1">Detailed performance metrics for kitchen products</p>
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2 mb-2">
        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Products</p>
              <p className="text-xl font-semibold mt-1">{stats.totalProducts}</p>
              <p className="text-xs text-gray-600 mt-1">Active SKUs</p>
            </div>
            <Package className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Revenue</p>
              <p className="text-xl font-semibold mt-1">{compactMoney(Number(stats.totalRevenue) || 0)}</p>
              <p className="text-xs text-gray-600 mt-1">From selected</p>
            </div>
            <Banknote className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Margin</p>
              <p className="text-xl font-semibold mt-1">{Number(stats.avgMargin ?? 0).toFixed(1)}%</p>
              <p className="text-xs text-gray-600 mt-1">Profit margin</p>
            </div>
            <BarChart3 className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Rating</p>
              <p className="text-xl font-semibold mt-1">{Number(stats.avgRating ?? 0).toFixed(1)}</p>
              <p className="text-xs text-gray-600 mt-1">Out of 5.0</p>
            </div>
            <Star className="h-5 w-5 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg p-3 border border-gray-200 bg-white">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Low Stock</p>
              <p className="text-xl font-semibold mt-1">{stats.lowStockItems}</p>
              <p className="text-xs text-gray-600 mt-1">Need reorder</p>
            </div>
            <AlertCircle className="h-5 w-5 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Filter by Category</label>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              {categories.map(category => (
                <option key={category} value={category}>
                  {category === 'all' ? 'All Categories' : category}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Sort By</label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              {sortOptions.map(option => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid emptyText={null}>
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th className="text-right">Units Sold</th>
                <th className="text-right">Revenue</th>
                <th className="text-right">Avg Price</th>
                <th className="text-right">Margin</th>
                <th className="text-center">Rating</th>
                <th className="text-right">Returns</th>
                <th className="text-center">Trend</th>
                <th className="text-center">Stock</th>
              </tr>
            </thead>
            <tbody>
              {filteredProducts.map((product) => (
                <tr key={product.code}>
                  <td>
                    <div>
                      <p className="font-medium text-gray-900">{product.name}</p>
                      <p className="text-gray-600 font-mono">{product.code}</p>
                    </div>
                  </td>
                  <td>
                    <span className="text-gray-700">{product.category}</span>
                  </td>
                  <td className="text-right">
                    <span className="font-medium text-gray-900">{(product.unitsSold ?? 0).toLocaleString('en-IN')}</span>
                  </td>
                  <td className="text-right">
                    <span className="font-semibold text-green-600">{compactMoney(Number(product.revenue) || 0)}</span>
                  </td>
                  <td className="text-right">
                    <span className="text-gray-700">{currencySign()}{(product.avgPrice ?? 0).toLocaleString('en-IN')}</span>
                  </td>
                  <td className="text-right">
                    <span className={`font-semibold ${product.margin >= 40 ? 'text-green-600' : product.margin >= 30 ? 'text-blue-600' : 'text-orange-600'}`}>
                      {product.margin}%
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center justify-center gap-1">
                      <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" />
                      <span className="font-medium text-gray-900">{product.rating}</span>
                      <span className="text-xs text-gray-600">({product.reviews})</span>
                    </div>
                  </td>
                  <td className="text-right">
                    <div>
                      <span className="text-gray-700">{product.returns}</span>
                      <span className={`block text-xs ${product.returnRate > 2 ? 'text-red-600' : 'text-gray-600'}`}>
                        {product.returnRate}%
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center justify-center gap-1">
                      {product.trend >= 0 ? (
                        <TrendingUp className="h-4 w-4 text-green-600" />
                      ) : (
                        <TrendingDown className="h-4 w-4 text-red-600" />
                      )}
                      <span className={`font-semibold ${product.trend >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {Math.abs(product.trend)}%
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className="text-center">
                      <span className={`font-medium ${product.stockLevel < product.reorderPoint ? 'text-red-600' : 'text-gray-900'}`}>
                        {product.stockLevel}
                      </span>
                      {product.stockLevel < product.reorderPoint && (
                        <div className="flex items-center justify-center gap-1 mt-1">
                          <AlertCircle className="h-3 w-3 text-red-600" />
                          <span className="text-xs text-red-600">Low</span>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {filteredProducts.length === 0 && (
        <div className="text-center py-6">
          <Package className="h-5 w-5 text-gray-400 mb-2" />
          <p className="text-gray-600">No products found matching your criteria</p>
        </div>
      )}
    </div>
  )
}
