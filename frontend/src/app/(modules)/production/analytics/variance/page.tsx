'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect, useCallback, useMemo } from 'react'
import { exportToCsv } from '@/lib/export'
import {
  TrendingDown,
  AlertCircle,
  CheckCircle,
  Clock,
  Banknote,
  Package,
  ArrowLeft,
  Download,
  RefreshCw,
  Target,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import {
  productionVarianceService,
  type ProductionVariance,
} from '@/services/production/production-variance.service'
import { compactMoney, currencySign } from '@/lib/currency';


interface VarianceSummary {
  totalVariances: number
  favorableVariances: number
  unfavorableVariances: number
  totalVarianceAmount: number
  costVariance: number
  scheduleVariance: number
  quantityVariance: number
  qualityVariance: number
}

interface CostVariance {
  id: string
  category: string
  workOrder: string
  product: string
  standardCost: number
  actualCost: number
  variance: number
  variancePercent: number
  status: 'favorable' | 'unfavorable' | 'critical'
  reason: string
  action: string
}

interface ScheduleVariance {
  id: string
  workOrder: string
  product: string
  plannedStartDate: string
  actualStartDate: string
  plannedEndDate: string
  actualEndDate: string
  plannedDuration: number
  actualDuration: number
  varianceDays: number
  status: 'on-time' | 'delayed' | 'early' | 'critical'
  impactCost: number
}

interface QuantityVariance {
  id: string
  workOrder: string
  product: string
  plannedQuantity: number
  actualQuantity: number
  variance: number
  variancePercent: number
  yieldRate: number
  scrapRate: number
  status: 'favorable' | 'unfavorable'
  reason: string
}

interface QualityVariance {
  id: string
  product: string
  inspectionDate: string
  plannedQualityRate: number
  actualQualityRate: number
  variance: number
  defectCount: number
  rejectionRate: number
  reworkCost: number
  status: 'acceptable' | 'warning' | 'critical'
}

export default function VarianceAnalytics() {
  const router = useRouter()

  const [records, setRecords] = useState<ProductionVariance[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // All variance records for the signed-in company (the backend scopes by tenant)
  const loadVariances = useCallback(async () => {
    setIsLoading(true)
    setLoadError(null)
    try {
      const rows = await productionVarianceService.getVariances()
      setRecords(Array.isArray(rows) ? rows : [])
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load variance data')
      setRecords([])
    } finally {
      setIsLoading(false)
    }
  }, [])

  useEffect(() => {
    loadVariances()
  }, [loadVariances])

  const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0)
  const m = (v: ProductionVariance) => v.metrics ?? {}
  const of = (c: string) => records.filter((r) => r.category === c)

  const summary: VarianceSummary = useMemo(() => {
    const favorable = new Set(['favorable', 'on-time', 'early', 'acceptable'])
    const amount = (c: string) => of(c).reduce((s, r) => s + n(r.impactCost || (c === 'cost' ? r.variance : 0)), 0)
    const costVariance = amount('cost')
    const scheduleVariance = amount('schedule')
    const quantityVariance = amount('quantity')
    const qualityVariance = amount('quality')
    return {
      totalVariances: records.length,
      favorableVariances: records.filter((r) => favorable.has(r.status)).length,
      unfavorableVariances: records.filter((r) => !favorable.has(r.status)).length,
      totalVarianceAmount: costVariance + scheduleVariance + quantityVariance + qualityVariance,
      costVariance,
      scheduleVariance,
      quantityVariance,
      qualityVariance,
    }
  }, [records])

  const costVariances: CostVariance[] = useMemo(
    () =>
      of('cost').map((v) => ({
        id: v.id,
        category: v.subCategory || 'Cost',
        workOrder: v.workOrder || '—',
        product: v.product || '—',
        standardCost: n(v.plannedValue),
        actualCost: n(v.actualValue),
        variance: n(v.variance),
        variancePercent: n(v.variancePercent),
        status: v.status === 'favorable' || v.status === 'unfavorable' || v.status === 'critical' ? v.status : n(v.variance) >= 0 ? 'favorable' : 'unfavorable',
        reason: v.reason || '',
        action: v.action || '',
      })),
    [records],
  )

  const scheduleVariances: ScheduleVariance[] = useMemo(
    () =>
      of('schedule').map((v) => ({
        id: v.id,
        workOrder: v.workOrder || '—',
        product: v.product || '—',
        plannedStartDate: m(v).plannedStartDate || '—',
        actualStartDate: m(v).actualStartDate || '—',
        plannedEndDate: m(v).plannedEndDate || '—',
        actualEndDate: m(v).actualEndDate || '—',
        plannedDuration: n(m(v).plannedDuration ?? v.plannedValue),
        actualDuration: n(m(v).actualDuration ?? v.actualValue),
        varianceDays: n(m(v).varianceDays ?? v.variance),
        status: (['on-time', 'delayed', 'early', 'critical'].includes(v.status) ? v.status : n(v.variance) < 0 ? 'delayed' : 'on-time') as ScheduleVariance['status'],
        impactCost: n(v.impactCost),
      })),
    [records],
  )

  const quantityVariances: QuantityVariance[] = useMemo(
    () =>
      of('quantity').map((v) => ({
        id: v.id,
        workOrder: v.workOrder || '—',
        product: v.product || '—',
        plannedQuantity: n(v.plannedValue),
        actualQuantity: n(v.actualValue),
        variance: n(v.variance),
        variancePercent: n(v.variancePercent),
        yieldRate: n(m(v).yieldRate),
        scrapRate: n(m(v).scrapRate),
        status: (v.status === 'favorable' ? 'favorable' : 'unfavorable') as QuantityVariance['status'],
        reason: v.reason || '',
      })),
    [records],
  )

  const qualityVariances: QualityVariance[] = useMemo(
    () =>
      of('quality').map((v) => ({
        id: v.id,
        product: v.product || '—',
        inspectionDate: m(v).inspectionDate || (v.recordDate ? String(v.recordDate).slice(0, 10) : '—'),
        plannedQualityRate: n(v.plannedValue),
        actualQualityRate: n(v.actualValue),
        variance: n(v.variance),
        defectCount: n(m(v).defectCount),
        rejectionRate: n(m(v).rejectionRate),
        reworkCost: n(m(v).reworkCost ?? -v.impactCost),
        status: (['acceptable', 'warning', 'critical'].includes(v.status) ? v.status : 'warning') as QualityVariance['status'],
      })),
    [records],
  )

  const handleExport = () =>
    exportToCsv(
      `production-variances-${new Date().toISOString().slice(0, 10)}`,
      records.map((r) => ({
        category: r.category,
        subCategory: r.subCategory ?? '',
        workOrder: r.workOrder ?? '',
        product: r.product ?? '',
        planned: r.plannedValue,
        actual: r.actualValue,
        variance: r.variance,
        variancePercent: r.variancePercent,
        impactCost: r.impactCost,
        status: r.status,
        reason: r.reason ?? '',
        action: r.action ?? '',
        recordDate: r.recordDate ?? '',
      })),
    )


  const getStatusColor = (status: string) => {
    switch (status) {
      case 'favorable':
      case 'early':
      case 'on-time':
      case 'acceptable':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'unfavorable':
      case 'delayed':
      case 'warning':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200'
      case 'critical':
        return 'bg-red-100 text-red-700 border-red-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getVarianceColor = (variance: number) => {
    if (variance > 0) return 'text-green-600'
    if (variance < 0) return 'text-red-600'
    return 'text-gray-600'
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
            <h1 className="text-xl font-semibold text-gray-900">Variance Analysis</h1>
            <p className="text-sm text-gray-600 mt-1">Track planned vs actual performance</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={loadVariances}
            disabled={isLoading}
          >
            <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
          <Button onClick={handleExport} disabled={!records.length}>
            <Download />
            <span className="hidden sm:inline">Export Report</span>
          </Button>
        </div>
      </div>

      {loadError && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <AlertCircle className="h-4 w-4" />
          <span>Could not load variance data: {loadError}</span>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Variances</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{summary.totalVariances}</p>
              <p className="text-xs text-gray-600 mt-1">
                {summary.favorableVariances} favorable | {summary.unfavorableVariances} unfavorable
              </p>
            </div>
            <Target className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Cost Variance</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {compactMoney(Math.abs(summary.costVariance))}
              </p>
              <p className="text-xs text-gray-600 mt-1 flex items-center gap-1">
                <TrendingDown className="h-4 w-4 text-gray-400" />
                Unfavorable
              </p>
            </div>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Schedule Variance</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {compactMoney(Math.abs(summary.scheduleVariance))}
              </p>
              <p className="text-xs text-gray-600 mt-1">Time-related costs</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Quantity Variance</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {compactMoney(Math.abs(summary.quantityVariance))}
              </p>
              <p className="text-xs text-gray-600 mt-1">Output differences</p>
            </div>
            <Package className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Cost Variance Analysis */}
      <div className="bg-white rounded-lg border border-gray-200 mb-2">
        <div className="p-3 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Cost Variance Analysis</h2>
          <p className="text-sm text-gray-600 mt-1">Standard vs actual cost comparison</p>
        </div>
        <div className="p-3">
          <div className="space-y-2">
            {costVariances.map((variance) => (
              <div key={variance.id} className="p-3 rounded-lg border border-gray-200">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <h3 className="font-semibold text-gray-900">{variance.product}</h3>
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(variance.status)}`}>
                        {(variance.status ?? '').toUpperCase()}
                      </span>
                    </div>
                    <p className="text-xs text-gray-600">{variance.workOrder} | {variance.category}</p>
                  </div>
                  <div className="text-right">
                    <p className={`text-xl font-semibold ${getVarianceColor(variance.variance)}`}>
                      {variance.variance >= 0 ? '+' : ''}{currencySign()}{(variance.variance ?? 0).toLocaleString()}
                    </p>
                    <p className={`text-xs font-semibold ${getVarianceColor(variance.variance)}`}>
                      {variance.variancePercent >= 0 ? '+' : ''}{variance.variancePercent}%
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 mb-2 text-sm">
                  <div>
                    <p className="text-xs text-gray-600">Standard Cost</p>
                    <p className="font-semibold text-gray-900">{currencySign()}{(variance.standardCost ?? 0).toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600">Actual Cost</p>
                    <p className="font-semibold text-gray-900">{currencySign()}{(variance.actualCost ?? 0).toLocaleString()}</p>
                  </div>
                </div>

                <div className="border-t border-gray-200 pt-3 space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 text-gray-500 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-xs text-gray-600 font-medium">Reason</p>
                      <p className="text-xs text-gray-900">{variance.reason}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle className="h-4 w-4 text-blue-500 mt-0.5 flex-shrink-0" />
                    <div>
                      <p className="text-xs text-gray-600 font-medium">Action</p>
                      <p className="text-xs text-gray-900">{variance.action}</p>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Schedule Variance Analysis */}
      <div className="bg-white rounded-lg border border-gray-200 mb-2">
        <div className="p-3 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Schedule Variance Analysis</h2>
          <p className="text-sm text-gray-600 mt-1">Planned vs actual timeline comparison</p>
        </div>
        <div className="p-3">
          <div className="overflow-x-auto">
            <DataGrid>
              <thead>
                <tr>
                  <th>Work Order</th>
                  <th>Product</th>
                  <th className="text-right">Planned (days)</th>
                  <th className="text-right">Actual (days)</th>
                  <th className="text-right">Variance</th>
                  <th className="text-center">Status</th>
                  <th className="text-right">Impact</th>
                </tr>
              </thead>
              <tbody>
                {scheduleVariances.map((variance) => (
                  <tr key={variance.id}>
                    <td className="font-medium text-gray-900">{variance.workOrder}</td>
                    <td className="text-gray-900">{variance.product}</td>
                    <td className="text-gray-900 text-right">{variance.plannedDuration}</td>
                    <td className="text-gray-900 text-right">{variance.actualDuration}</td>
                    <td className="text-right">
                      <span className={`font-semibold ${getVarianceColor(variance.varianceDays)}`}>
                        {variance.varianceDays >= 0 ? '+' : ''}{variance.varianceDays}
                      </span>
                    </td>
                    <td className="text-center">
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(variance.status)}`}>
                        {(variance.status ?? '').toUpperCase()}
                      </span>
                    </td>
                    <td className="text-right">
                      <span className={`font-semibold ${getVarianceColor(variance.impactCost)}`}>
                        {variance.impactCost >= 0 ? '+' : ''}{compactMoney(Math.abs(variance.impactCost))}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>
      </div>

      {/* Quantity & Quality Variances */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {/* Quantity Variance */}
        <div className="bg-white rounded-lg border border-gray-200">
          <div className="p-3 border-b border-gray-200">
            <h2 className="text-base font-semibold text-gray-900">Quantity Variance</h2>
            <p className="text-sm text-gray-600 mt-1">Yield analysis</p>
          </div>
          <div className="p-3">
            <div className="space-y-2">
              {quantityVariances.map((variance) => (
                <div key={variance.id} className="p-3 rounded-lg border border-gray-200">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <h4 className="font-semibold text-sm text-gray-900">{variance.product}</h4>
                      <p className="text-xs text-gray-600">{variance.workOrder}</p>
                    </div>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(variance.status)}`}>
                      {(variance.status ?? '').toUpperCase()}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs mb-2">
                    <div>
                      <p className="text-gray-600">Planned</p>
                      <p className="font-semibold text-gray-900">{variance.plannedQuantity}</p>
                    </div>
                    <div>
                      <p className="text-gray-600">Actual</p>
                      <p className="font-semibold text-gray-900">{variance.actualQuantity}</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className={`font-semibold ${getVarianceColor(variance.variance)}`}>
                      {variance.variance >= 0 ? '+' : ''}{variance.variance} units ({variance.variancePercent}%)
                    </span>
                    <span className="text-gray-600">Yield: {variance.yieldRate}%</span>
                  </div>
                  <p className="text-xs text-gray-600 mt-2 italic">{variance.reason}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Quality Variance */}
        <div className="bg-white rounded-lg border border-gray-200">
          <div className="p-3 border-b border-gray-200">
            <h2 className="text-base font-semibold text-gray-900">Quality Variance</h2>
            <p className="text-sm text-gray-600 mt-1">Quality rate analysis</p>
          </div>
          <div className="p-3">
            <div className="space-y-2">
              {qualityVariances.map((variance) => (
                <div key={variance.id} className="p-3 rounded-lg border border-gray-200">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <h4 className="font-semibold text-sm text-gray-900">{variance.product}</h4>
                      <p className="text-xs text-gray-600">{variance.inspectionDate}</p>
                    </div>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(variance.status)}`}>
                      {(variance.status ?? '').toUpperCase()}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs mb-2">
                    <div>
                      <p className="text-gray-600">Target Quality</p>
                      <p className="font-semibold text-gray-900">{variance.plannedQualityRate}%</p>
                    </div>
                    <div>
                      <p className="text-gray-600">Actual Quality</p>
                      <p className="font-semibold text-gray-900">{variance.actualQualityRate}%</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs border-t border-gray-200 pt-2">
                    <div>
                      <p className="text-gray-600">Defects</p>
                      <p className="font-semibold text-red-600">{variance.defectCount}</p>
                    </div>
                    <div>
                      <p className="text-gray-600">Rejection</p>
                      <p className="font-semibold text-gray-900">{variance.rejectionRate}%</p>
                    </div>
                    <div>
                      <p className="text-gray-600">Rework Cost</p>
                      <p className="font-semibold text-gray-900">{compactMoney(Number(variance.reworkCost) || 0)}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
