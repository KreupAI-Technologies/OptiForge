'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
  Package,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  ShoppingCart,
  Layers,
  DollarSign,
  ArrowLeft,
  Search,
  Filter,
  Download,
  RefreshCw,
  AlertCircle
} from 'lucide-react'
import { estimationMaterialCostService } from '@/services/estimation-material-cost.service'
import { neutralizeCsvFormulas } from '@/lib/csv';

interface MaterialCost {
  id: string
  materialCode: string
  materialName: string
  category: string
  unit: string
  standardCost: number
  currentCost: number
  variance: number
  variancePercent: number
  supplier: string
  lastPurchasePrice: number
  lastPurchaseDate: string
  avgLeadTime: number
  minimumOrderQty: number
  usagePerMonth: number
  status: 'stable' | 'increasing' | 'decreasing' | 'volatile'
}

interface CategoryStats {
  category: string
  totalMaterials: number
  avgCost: number
  totalVariance: number
  status: 'stable' | 'increasing' | 'decreasing'
}

export default function MaterialsCostingPage() {
  const router = useRouter()

  const [materialCosts, setMaterialCosts] = useState<MaterialCost[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')

  const load = async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      // Backend returns raw ORM shape (decimals as strings). Map onto the
      // page's MaterialCost; page-only fields are defaulted.
      const raw = (await estimationMaterialCostService.getRates()) as any[]
      const statusMap: Record<string, MaterialCost['status']> = {
        stable: 'stable',
        increasing: 'increasing',
        decreasing: 'decreasing',
        volatile: 'volatile',
      }
      const mapped: MaterialCost[] = raw.map((m) => {
        const currentCost = Number(m.currentPrice ?? 0)
        const previousCost = Number(m.previousPrice ?? 0)
        return {
          id: String(m.id),
          materialCode: m.materialCode ?? '',
          materialName: m.materialName ?? '',
          category: m.category ?? '',
          unit: m.unit ?? '',
          standardCost: previousCost,
          currentCost,
          variance: currentCost - previousCost,
          variancePercent: Number(m.variancePercent ?? 0),
          supplier: m.supplier ?? '',
          lastPurchasePrice: currentCost,
          lastPurchaseDate: m.lastUpdated ?? '',
          avgLeadTime: 0,
          minimumOrderQty: 0,
          usagePerMonth: 0,
          status: statusMap[String(m.status ?? '').toLowerCase()] ?? 'stable',
        }
      })
      setMaterialCosts(mapped)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load material costs')
      setMaterialCosts([])
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const filteredMaterials = materialCosts.filter((m) => {
    const q = searchTerm.trim().toLowerCase()
    if (!q) return true
    return (
      (m.materialName ?? '').toLowerCase().includes(q) ||
      (m.materialCode ?? '').toLowerCase().includes(q) ||
      (m.category ?? '').toLowerCase().includes(q) ||
      (m.supplier ?? '').toLowerCase().includes(q)
    )
  })

  const handleExport = () => {
    const headers = ['Material Code', 'Material Name', 'Category', 'Unit', 'Standard Cost', 'Current Cost', 'Variance %', 'Supplier', 'Status']
    const rows = filteredMaterials.map((m) => [
      m.materialCode,
      m.materialName,
      m.category,
      m.unit,
      m.standardCost,
      m.currentCost,
      m.variancePercent,
      m.supplier,
      m.status,
    ])
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'material-costs.csv'
    link.click()
    URL.revokeObjectURL(url)
  }

  // Aggregate category stats from the fetched material costs.
  const categoryStats: CategoryStats[] = (() => {
    const byCat = new Map<string, MaterialCost[]>()
    materialCosts.forEach((m) => {
      const key = m.category || 'Uncategorized'
      if (!byCat.has(key)) byCat.set(key, [])
      byCat.get(key)!.push(m)
    })
    return Array.from(byCat.entries()).map(([category, rows]) => {
      const avgCost = rows.length
        ? Math.round(rows.reduce((s, r) => s + (Number(r.currentCost) || 0), 0) / (rows.length || 1))
        : 0
      const totalVariance = rows.length
        ? rows.reduce((s, r) => s + (Number(r.variancePercent) || 0), 0) / (rows.length || 1)
        : 0
      const status: CategoryStats['status'] =
        totalVariance > 0.5 ? 'increasing' : totalVariance < -0.5 ? 'decreasing' : 'stable'
      return { category, totalMaterials: rows.length, avgCost, totalVariance, status }
    })
  })()

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'stable':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'increasing':
        return 'bg-red-100 text-red-700 border-red-200'
      case 'decreasing':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'volatile':
        return 'bg-orange-100 text-orange-700 border-orange-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getVarianceColor = (variance: number) => {
    if (variance > 5) return 'text-red-600'
    if (variance > 0) return 'text-orange-600'
    if (variance < -5) return 'text-blue-600'
    if (variance < 0) return 'text-green-600'
    return 'text-gray-600'
  }

  const totalMaterials = materialCosts.length
  const avgVariance = totalMaterials ? materialCosts.reduce((sum, m) => sum + (Number(m.variancePercent) || 0), 0) / totalMaterials : 0
  const increasingCount = materialCosts.filter(m => m.status === 'increasing').length
  const volatileCount = materialCosts.filter(m => m.status === 'volatile').length

  return (
    <div className="p-3">
      {/* Header */}
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Materials Costing</h1>
            <p className="text-sm text-gray-600 mt-1">Track and analyze material cost variations</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={() => load()}
          >
            <RefreshCw />
            Update Costs
          </Button>
          <Button
            variant="outline"
            onClick={() => document.getElementById('material-search')?.focus()}
          >
            <Filter />
            Filter
          </Button>
          <Button
            onClick={handleExport}
          >
            <Download />
            Export
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading material costs…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Materials</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalMaterials}</p>
              <p className="text-xs text-gray-600 mt-1">Tracked items</p>
            </div>
            <Package className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Variance</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{avgVariance.toFixed(1)}%</p>
              <p className="text-xs text-gray-600 mt-1">From standard cost</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Cost Increasing</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{increasingCount}</p>
              <p className="text-xs text-gray-600 mt-1">Materials trending up</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Volatile Materials</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{volatileCount}</p>
              <p className="text-xs text-gray-600 mt-1">High fluctuation</p>
            </div>
            <AlertTriangle className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Category Summary */}
      <div className="bg-white rounded-lg border border-gray-200 mb-2">
        <div className="p-3 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Category Summary</h2>
        </div>
        <div className="p-3">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {categoryStats.map((cat) => (
              <div key={cat.category} className="p-3 rounded-lg border border-gray-200">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <p className="font-semibold text-gray-900 text-sm">{cat.category}</p>
                    <p className="text-xs text-gray-600 mt-1">{cat.totalMaterials} materials</p>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(cat.status)}`}>
                    {(cat.status ?? '').toUpperCase()}
                  </span>
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Avg Cost:</span>
                    <span className="font-semibold text-gray-900">₹{(cat.avgCost ?? 0).toLocaleString()}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Variance:</span>
                    <span className={`font-semibold ${getVarianceColor(cat.totalVariance)}`}>
                      {cat.totalVariance > 0 ? '+' : ''}{Number(cat.totalVariance ?? 0).toFixed(1)}%
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Materials Table */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">Material Cost Details</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                id="material-search"
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search materials..."
                className="h-8 pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Material</th>
                <th>Category</th>
                <th>Standard Cost</th>
                <th>Current Cost</th>
                <th>Variance</th>
                <th>Supplier</th>
                <th>Usage/Month</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredMaterials.map((material) => (
                <tr key={material.id}>
                  <td>
                    <div>
                      <p className="font-medium text-gray-900">{material.materialName}</p>
                      <p className="text-xs text-gray-600 mt-1">{material.materialCode}</p>
                    </div>
                  </td>
                  <td>
                    <p className="text-gray-900">{material.category}</p>
                  </td>
                  <td>
                    <p className="font-medium text-gray-900">₹{(material.standardCost ?? 0).toLocaleString()}</p>
                    <p className="text-xs text-gray-600">per {material.unit}</p>
                  </td>
                  <td>
                    <p className="font-medium text-gray-900">₹{(material.currentCost ?? 0).toLocaleString()}</p>
                    <p className="text-xs text-gray-600">{material.lastPurchaseDate}</p>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      {material.variancePercent > 0 ? (
                        <TrendingUp className="h-4 w-4 text-red-600" />
                      ) : material.variancePercent < 0 ? (
                        <TrendingDown className="h-4 w-4 text-green-600" />
                      ) : (
                        <div className="h-4 w-4" />
                      )}
                      <div>
                        <p className={`font-semibold ${getVarianceColor(material.variancePercent)}`}>
                          {material.variancePercent > 0 ? '+' : ''}{Number(material.variancePercent ?? 0).toFixed(1)}%
                        </p>
                        <p className="text-xs text-gray-600">₹{material.variance > 0 ? '+' : ''}{material.variance}</p>
                      </div>
                    </div>
                  </td>
                  <td>
                    <p className="text-gray-900">{material.supplier}</p>
                    <p className="text-xs text-gray-600">{material.avgLeadTime} days lead</p>
                  </td>
                  <td>
                    <p className="font-medium text-gray-900">{material.usagePerMonth} {material.unit}</p>
                    <p className="text-xs text-gray-600">MOQ: {material.minimumOrderQty}</p>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(material.status)}`}>
                      {(material.status ?? '').toUpperCase()}
                    </span>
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
