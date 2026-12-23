'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
  Activity,
  TrendingUp,
  Clock,
  Download,
  Filter,
  Target,
  Award,
  Calendar,
  DollarSign,
  CheckCircle,
  Percent,
  BarChart3,
} from 'lucide-react';
import { ClickableTableRow } from '@/components/reports/ClickableTableRow'
import {
  estimationAnalyticsService,
  EstimatorPerformance as EstimatorPerformanceApi,
  CategoryPerformance as CategoryPerformanceApi
} from '@/services/estimation-analytics.service'
import { neutralizeCsvFormulas } from '@/lib/csv';

interface EstimatorPerformance {
  name: string
  totalEstimates: number
  won: number
  pending: number
  winRate: number
  avgTurnaround: number | null
  totalValue: number
  avgValue: number
  /** Against completed projects' actual cost; null until one is measured. */
  accuracy: number | null
  /** Average quoted margin on the estimates' prices. */
  margin: number | null
}

interface CategoryMetrics {
  category: string
  count: number
  value: number
  avgTime: number
  winRate: number
}

const companyId = 'default-company-id'

export default function EstimationAnalyticsPerformancePage() {
  const router = useRouter()

  const [loading, setLoading] = useState(true)
  const [apiPerformance, setApiPerformance] = useState<EstimatorPerformanceApi[]>([])
  const [apiCategories, setApiCategories] = useState<CategoryPerformanceApi[]>([])

  const loadPerformance = async () => {
    setLoading(true)
    try {
      const now = new Date()
      const [perf, categories] = await Promise.all([
        estimationAnalyticsService.getAllEstimatorsPerformance(
          companyId,
          now.getFullYear()
        ),
        estimationAnalyticsService.getCategoryPerformance()
      ])
      setApiPerformance(Array.isArray(perf) ? perf : [])
      setApiCategories(Array.isArray(categories) ? categories : [])
    } catch (e) {
      console.error('Failed to load estimator performance', e)
      setApiPerformance([])
      setApiCategories([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadPerformance()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const estimatorPerformance: EstimatorPerformance[] = apiPerformance.map((p) => {
    const won = p.wonEstimates ?? 0
    const lost = p.lostEstimates ?? 0
    const total = p.totalEstimates ?? 0
    return {
      name: p.estimatorName,
      totalEstimates: total,
      won,
      pending: Math.max(total - won - lost, 0),
      winRate: p.winRate ?? 0,
      avgTurnaround: p.averageTurnaroundDays ?? null,
      totalValue: p.totalEstimatedValue ?? 0,
      avgValue: total > 0 ? (p.totalEstimatedValue ?? 0) / total : 0,
      accuracy: p.averageAccuracy ?? null,
      margin: p.averageMargin ?? null
    }
  })

  // Category breakdown from real aggregation of estimate rows.
  // `value` is reconstructed as avgValue * count so the table's value/count
  // division yields the backend-computed avgValue. avgTime has no per-category
  // source, so it stays 0 rather than being fabricated.
  const categoryMetrics: CategoryMetrics[] = apiCategories.map((c) => ({
    category: c.category,
    count: c.totalEstimates,
    value: c.avgValue * c.totalEstimates,
    avgTime: 0,
    winRate: c.winRate
  }))

  const getPerformanceColor = (value: number | null, type: 'winRate' | 'accuracy') => {
    if (value === null) return 'text-gray-400'
    if (type === 'winRate') {
      if (value >= 75) return 'text-green-600'
      if (value >= 65) return 'text-blue-600'
      if (value >= 55) return 'text-yellow-600'
      return 'text-red-600'
    }
    if (type === 'accuracy') {
      if (value >= 90) return 'text-green-600'
      if (value >= 80) return 'text-blue-600'
      if (value >= 70) return 'text-yellow-600'
      return 'text-red-600'
    }
    return 'text-gray-600'
  }

  const estimatorCount = estimatorPerformance.length
  const totalEstimates = estimatorPerformance.reduce((sum, e) => sum + (Number(e.totalEstimates) || 0), 0)
  const totalValue = estimatorPerformance.reduce((sum, e) => sum + (Number(e.totalValue) || 0), 0)
  const avgWinRate = (
    estimatorCount > 0
      ? estimatorPerformance.reduce((sum, e) => sum + (Number(e.winRate) || 0), 0) / estimatorCount
      : 0
  ).toFixed(1)
  const measured = estimatorPerformance.filter((e) => e.accuracy !== null)
  const avgAccuracy = measured.length
    ? (measured.reduce((sum, e) => sum + (e.accuracy ?? 0), 0) / (measured.length || 1)).toFixed(1)
    : '—'

  const handleExport = () => {
    const headers = [
      'Estimator',
      'Total Estimates',
      'Won',
      'Pending',
      'Win Rate %',
      'Avg Turnaround (days)',
      'Total Value',
      'Accuracy %',
      'Quoted margin %',
    ]
    const rows = estimatorPerformance.map((e) => [
      e.name,
      e.totalEstimates,
      e.won,
      e.pending,
      Number(e.winRate ?? 0).toFixed(1),
      e.avgTurnaround === null ? '' : Number(e.avgTurnaround ?? 0).toFixed(1),
      e.totalValue,
      e.accuracy === null ? '' : Number(e.accuracy ?? 0).toFixed(1),
      e.margin === null ? '' : Number(e.margin ?? 0).toFixed(1),
    ])
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `estimator-performance-${new Date().toISOString().split('T')[0]}.csv`
    link.click()
    URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <div className="w-full h-full px-3 py-2 flex items-center justify-center">
        <p className="text-sm text-gray-500">Loading estimator performance...</p>
      </div>
    )
  }

  return (
    <div className="p-3">
      {/* Action Buttons */}
      <div className="mb-2 flex justify-end">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={loadPerformance}
          >
            <Filter />
            Filter
          </Button>
          <Button
            variant="outline"
            onClick={loadPerformance}
          >
            <Calendar />
            Date Range
          </Button>
          <Button
            onClick={handleExport}
          >
            <Download />
            Export
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Estimates</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalEstimates}</p>
              <p className="text-xs text-gray-600 mt-1">All estimators</p>
            </div>
            <BarChart3 className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Value</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">₹{(totalValue / 10000000).toFixed(1)}Cr</p>
              <p className="text-xs text-gray-600 mt-1">Pipeline created</p>
            </div>
            <DollarSign className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Win Rate</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{avgWinRate}%</p>
              <p className="text-xs text-gray-600 mt-1">Team average</p>
            </div>
            <Target className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Accuracy</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{avgAccuracy}%</p>
              <p className="text-xs text-gray-600 mt-1">Team average</p>
            </div>
            <CheckCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Estimator Performance Table */}
      <div className="bg-white rounded-lg border border-gray-200 mb-2 overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Estimator Performance</h2>
          <p className="text-sm text-gray-600 mt-1">Individual performance metrics and KPIs</p>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>
                  Estimator
                </th>
                <th className="text-center">
                  Total Estimates
                </th>
                <th className="text-center">
                  Won
                </th>
                <th className="text-center">
                  Pending
                </th>
                <th className="text-center">
                  Win Rate
                </th>
                <th className="text-center">
                  Avg Turnaround
                </th>
                <th className="text-right">
                  Total Value
                </th>
                <th className="text-center">
                  Accuracy
                </th>
                <th className="text-center">
                  Quoted margin
                </th>
              </tr>
            </thead>
            <tbody>
              {estimatorPerformance.length === 0 && (
                <tr>
                  <td colSpan={9} className="text-center text-gray-500">
                    No estimator performance data available
                  </td>
                </tr>
              )}
              {estimatorPerformance.map((estimator) => (
                <ClickableTableRow
                  key={estimator.name}
                  onClick={() => router.push(`/estimation?estimator=${encodeURIComponent(estimator.name)}`)}
                  className="hover:bg-gray-50 transition-colors"
                >
                  <td>
                    <div className="flex items-center">
                      <div className="ml-3">
                        <div className="font-medium text-gray-900">{estimator.name}</div>
                      </div>
                    </div>
                  </td>
                  <td className="text-center">
                    <span className="font-semibold text-gray-900">{estimator.totalEstimates}</span>
                  </td>
                  <td className="text-center">
                    <span className="font-semibold text-green-600">{estimator.won}</span>
                  </td>
                  <td className="text-center">
                    <span className="text-yellow-600">{estimator.pending}</span>
                  </td>
                  <td className="text-center">
                    <div className="flex items-center justify-center gap-2">
                      <span className={`font-semibold ${getPerformanceColor(estimator.winRate, 'winRate')}`}>
                        {Number(estimator.winRate ?? 0).toFixed(1)}%
                      </span>
                      {estimator.winRate >= 75 && <TrendingUp className="h-4 w-4 text-green-600" />}
                    </div>
                  </td>
                  <td className="text-center">
                    <div className="flex items-center justify-center gap-1">
                      <Clock className="h-4 w-4 text-gray-500" />
                      <span className="text-gray-900">{estimator.avgTurnaround === null ? '—' : `${Number(estimator.avgTurnaround ?? 0).toFixed(1)} days`}</span>
                    </div>
                  </td>
                  <td className="text-right">
                    <div className="font-semibold text-gray-900">
                      ₹{((Number(estimator.totalValue) || 0) / 10000000).toFixed(2)}Cr
                    </div>
                    <div className="text-xs text-gray-500">Avg: ₹{((Number(estimator.avgValue) || 0) / 100000).toFixed(1)}L</div>
                  </td>
                  <td className="text-center">
                    <span className={`font-semibold ${getPerformanceColor(estimator.accuracy, 'accuracy')}`}>
                      {estimator.accuracy === null ? '—' : `${Number(estimator.accuracy ?? 0).toFixed(1)}%`}
                    </span>
                  </td>
                  <td className="text-center">
                    <span className="text-gray-900">
                      {estimator.margin === null ? '—' : `${Number(estimator.margin ?? 0).toFixed(1)}%`}
                    </span>
                  </td>
                </ClickableTableRow>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Category Performance */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Category Performance</h2>
          <p className="text-sm text-gray-600 mt-1">Performance metrics by kitchen category</p>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>
                  Category
                </th>
                <th className="text-center">
                  Count
                </th>
                <th className="text-right">
                  Total Value
                </th>
                <th className="text-right">
                  Avg Value
                </th>
                <th className="text-center">
                  Avg Time
                </th>
                <th className="text-center">
                  Win Rate
                </th>
              </tr>
            </thead>
            <tbody>
              {categoryMetrics.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center text-gray-500">
                    No category performance data available
                  </td>
                </tr>
              )}
              {categoryMetrics.map((category) => (
                <ClickableTableRow
                  key={category.category}
                  onClick={() => router.push(`/estimation?category=${encodeURIComponent(category.category)}`)}
                  className="hover:bg-gray-50 transition-colors"
                >
                  <td>
                    <div className="font-medium text-gray-900">{category.category}</div>
                  </td>
                  <td className="text-center">
                    <span className="font-semibold text-gray-900">{category.count}</span>
                  </td>
                  <td className="text-right">
                    <div className="font-semibold text-gray-900">
                      ₹{((Number(category.value) || 0) / 10000000).toFixed(2)}Cr
                    </div>
                  </td>
                  <td className="text-right">
                    <div className="text-gray-900">₹{(category.value / category.count / 100000).toFixed(1)}L</div>
                  </td>
                  <td className="text-center">
                    <div className="flex items-center justify-center gap-1">
                      <Clock className="h-4 w-4 text-gray-500" />
                      <span className="text-gray-900">{Number(category.avgTime ?? 0).toFixed(1)} days</span>
                    </div>
                  </td>
                  <td className="text-center">
                    <span className={`font-semibold ${getPerformanceColor(category.winRate, 'winRate')}`}>
                      {Number(category.winRate ?? 0).toFixed(1)}%
                    </span>
                  </td>
                </ClickableTableRow>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>
    </div>
  )
}
