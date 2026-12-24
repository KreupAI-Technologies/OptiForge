'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  TrendingUp,
  Package,
  Users,
  Banknote,
  ArrowLeft,
  Download,
  RefreshCw,
  Factory,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import {
  productionMesService,
  monthKey,
  monthLabel,
  ProductivityMetric,
  ShopFloorEntry,
  WorkCenterSummary,
} from '@/services/production/production-mes.service'
import { exportToCsv } from '@/lib/export'
import { compactMoney, currencySign } from '@/lib/currency';

interface ProductivityMetrics {
  overallProductivity: number
  laborProductivity: number
  machineProductivity: number
  valueAddedPerHour: number
  unitsPerLaborHour: number
  revenuePerEmployee: number
  outputGrowth: number
  productivityIndex: number
}

interface MonthlyProductivity {
  month: string
  totalOutput: number
  laborHours: number
  machineHours: number
  productivity: number
  revenue: number
  costPerUnit: number
}

interface ProductLineProductivity {
  id: string
  productLine: string
  category: string
  unitsProduced: number
  laborHours: number
  machineHours: number
  unitsPerHour: number
  targetUnitsPerHour: number
  variance: number
  revenue: number
  costOfProduction: number
  profitMargin: number
}

interface WorkerProductivity {
  id: string
  workerName: string
  shift: string
  hoursWorked: number
  unitsProduced: number
  productivityRate: number
  qualityScore: number
  targetRate: number
  performanceRating: 'excellent' | 'good' | 'average' | 'below-average'
}

export default function ProductivityAnalytics() {
  const router = useRouter()

  const [rows, setRows] = useState<ProductivityMetric[]>([])
  const [entries, setEntries] = useState<ShopFloorEntry[]>([])
  const [centers, setCenters] = useState<WorkCenterSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Productivity metrics per work center, and operator output from shop-floor bookings
  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const [p, e, c] = await Promise.all([
        productionMesService.listProductivityMetrics(),
        productionMesService.listShopFloor().catch(() => [] as ShopFloorEntry[]),
        productionMesService.listWorkCenters().catch(() => [] as WorkCenterSummary[]),
      ])
      setRows(p)
      setEntries(e)
      setCenters(c)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load productivity data')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const r1 = (n: number) => Math.round(n * 10) / 10
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

  const monthlyData: MonthlyProductivity[] = useMemo(() => {
    const groups = new Map<string, ProductivityMetric[]>()
    rows.forEach((r) => {
      const k = monthKey({ recordDate: r.metricDate })
      if (k) groups.set(k, [...(groups.get(k) ?? []), r])
    })
    return Array.from(groups.keys())
      .sort()
      .map((k) => {
        const g = groups.get(k)!
        const output = sum(g.map((r) => r.actualOutput))
        const labour = sum(g.map((r) => r.actualHours))
        const cost = sum(g.map((r) => r.laborCost + r.materialCost))
        return {
          month: monthLabel(k),
          totalOutput: output,
          laborHours: r1(labour),
          machineHours: r1(sum(g.map((r) => r.productiveHours))),
          productivity: labour ? r1(output / labour) : 0,
          revenue: cost,
          costPerUnit: output ? Math.round(cost / output) : 0,
        }
      })
  }, [rows])

  const metrics: ProductivityMetrics = useMemo(() => {
    const output = sum(rows.map((r) => r.actualOutput))
    const planned = sum(rows.map((r) => r.plannedOutput))
    const labour = sum(rows.map((r) => r.actualHours))
    const machine = sum(rows.map((r) => r.productiveHours))
    const cost = sum(rows.map((r) => r.laborCost + r.materialCost))
    const last = monthlyData[monthlyData.length - 1]
    const prev = monthlyData[monthlyData.length - 2]
    return {
      overallProductivity: planned ? r1((output / planned) * 100) : 0,
      laborProductivity: labour ? r1(output / labour) : 0,
      machineProductivity: machine ? r1(output / machine) : 0,
      valueAddedPerHour: labour ? Math.round(cost / labour) : 0,
      unitsPerLaborHour: labour ? r1(output / labour) : 0,
      revenuePerEmployee: 0,
      outputGrowth: last && prev && prev.totalOutput ? r1(((last.totalOutput - prev.totalOutput) / prev.totalOutput) * 100) : 0,
      productivityIndex: planned ? r1((output / planned) * 100) : 0,
    }
  }, [rows, monthlyData])

  const productLineData: ProductLineProductivity[] = useMemo(() => {
    const groups = new Map<string, ProductivityMetric[]>()
    rows.forEach((r) => {
      const k = r.workCenterId || 'unassigned'
      groups.set(k, [...(groups.get(k) ?? []), r])
    })
    return Array.from(groups.entries()).map(([k, g]) => {
      const wc = centers.find((c) => c.id === k)
      const units = sum(g.map((r) => r.actualOutput))
      const plannedUnits = sum(g.map((r) => r.plannedOutput))
      const labour = sum(g.map((r) => r.actualHours))
      const plannedHours = sum(g.map((r) => r.plannedHours))
      const rate = labour ? r1(units / labour) : 0
      const target = plannedHours ? r1(plannedUnits / plannedHours) : 0
      return {
        id: k,
        productLine: wc ? wc.workCenterName || wc.workCenterCode : k === 'unassigned' ? 'Unassigned' : k,
        category: wc?.workCenterType || '',
        unitsProduced: units,
        laborHours: r1(labour),
        machineHours: r1(sum(g.map((r) => r.productiveHours))),
        unitsPerHour: rate,
        targetUnitsPerHour: target,
        variance: target ? r1(((rate - target) / target) * 100) : 0,
        revenue: sum(g.map((r) => r.materialCost)),
        costOfProduction: sum(g.map((r) => r.laborCost)),
        profitMargin: r1(sum(g.map((r) => r.utilizationPercentage)) / (g.length || 1)),
      }
    })
  }, [rows, centers])

  const workerData: WorkerProductivity[] = useMemo(() => {
    const groups = new Map<string, ShopFloorEntry[]>()
    entries
      .filter((e) => e.operatorName && e.status === 'Completed')
      .forEach((e) => groups.set(e.operatorName!, [...(groups.get(e.operatorName!) ?? []), e]))
    const list = Array.from(groups.entries()).map(([name, g]) => {
      const hours = sum(g.map((e) => e.durationMinutes)) / 60
      const units = sum(g.map((e) => e.completedQuantity))
      const accepted = sum(g.map((e) => e.acceptedQuantity))
      return {
        id: name,
        workerName: name,
        shift: (g[0] as any).shift || '—',
        hoursWorked: r1(hours),
        unitsProduced: units,
        productivityRate: hours ? r1(units / hours) : 0,
        qualityScore: units ? r1((accepted / units) * 100) : 0,
        targetRate: 0,
        performanceRating: 'average' as WorkerProductivity['performanceRating'],
      }
    })
    const avgRate = list.length ? r1(sum(list.map((w) => w.productivityRate)) / list.length) : 0
    return list
      .map((w) => {
        const ratio = avgRate ? w.productivityRate / avgRate : 1
        return {
          ...w,
          targetRate: avgRate,
          performanceRating: (ratio >= 1.15 ? 'excellent' : ratio >= 1 ? 'good' : ratio >= 0.85 ? 'average' : 'below-average') as WorkerProductivity['performanceRating'],
        }
      })
      .sort((a, b) => b.productivityRate - a.productivityRate)
      .slice(0, 15)
  }, [entries])

  const handleExport = () =>
    exportToCsv(`productivity-${new Date().toISOString().slice(0, 10)}`, [
      ...monthlyData.map((m) => ({ section: 'month', name: m.month, units: m.totalOutput, hours: m.laborHours, rate: m.productivity, cost: m.revenue })),
      ...productLineData.map((l) => ({ section: 'work center', name: l.productLine, units: l.unitsProduced, hours: l.laborHours, rate: l.unitsPerHour, cost: l.costOfProduction + l.revenue })),
      ...workerData.map((w) => ({ section: 'operator', name: w.workerName, units: w.unitsProduced, hours: w.hoursWorked, rate: w.productivityRate, cost: '' })),
    ])

  const getPerformanceColor = (rating: string) => {
    switch (rating) {
      case 'excellent':
        return 'bg-green-100 text-green-700 border-green-200'
      case 'good':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'average':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200'
      case 'below-average':
        return 'bg-red-100 text-red-700 border-red-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getVarianceColor = (variance: number) => {
    if (variance >= 5) return 'text-green-600'
    if (variance >= 0) return 'text-blue-600'
    if (variance >= -5) return 'text-yellow-600'
    return 'text-red-600'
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
            <h1 className="text-xl font-semibold text-gray-900">Productivity Analytics</h1>
            <p className="text-sm text-gray-600 mt-1">Track output and performance metrics</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </Button>
          <Button onClick={handleExport}>
            <Download />
            <span className="hidden sm:inline">Export Report</span>
          </Button>
        </div>
      </div>

      {loadError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>
      )}
      {!loading && !loadError && !rows.length && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-600">No productivity metrics recorded yet.</div>
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Productivity Index</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{metrics.productivityIndex}</p>
              <p className="text-xs text-gray-600 mt-1 flex items-center gap-1">
                <TrendingUp className="h-4 w-4 text-gray-400" />
                +{metrics.outputGrowth}% growth
              </p>
            </div>
            <Factory className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Labor Productivity</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{metrics.laborProductivity}</p>
              <p className="text-xs text-gray-600 mt-1">units per labor hour</p>
            </div>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Machine Productivity</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{metrics.machineProductivity}</p>
              <p className="text-xs text-gray-600 mt-1">units per machine hour</p>
            </div>
            <Package className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Cost per Labour Hour</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(metrics.valueAddedPerHour) || 0)}</p>
              <p className="text-xs text-gray-600 mt-1">per productive hour</p>
            </div>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Monthly Productivity Trend */}
      <div className="bg-white rounded-lg border border-gray-200 mb-2">
        <div className="p-3 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Monthly Productivity Trend</h2>
          <p className="text-sm text-gray-600 mt-1">Track production output and efficiency over time</p>
        </div>
        <div className="p-3">
          <div className="overflow-x-auto">
            <DataGrid>
              <thead>
                <tr>
                  <th>Month</th>
                  <th className="text-right">Output (Units)</th>
                  <th className="text-right">Labor Hours</th>
                  <th className="text-right">Machine Hours</th>
                  <th className="text-right">Productivity</th>
                  <th className="text-right">Production Cost</th>
                  <th className="text-right">Cost/Unit</th>
                </tr>
              </thead>
              <tbody>
                {monthlyData.map((month, index) => (
                  <tr key={index}>
                    <td className="text-gray-900 font-medium">{month.month}</td>
                    <td className="text-gray-900 text-right font-semibold">
                      {(month.totalOutput ?? 0).toLocaleString()}
                    </td>
                    <td className="text-gray-900 text-right">
                      {(month.laborHours ?? 0).toLocaleString()}
                    </td>
                    <td className="text-gray-900 text-right">
                      {(month.machineHours ?? 0).toLocaleString()}
                    </td>
                    <td className="text-right">
                      <span className="font-semibold text-blue-600">{month.productivity}</span>
                      <span className="text-xs text-gray-600"> units/hr</span>
                    </td>
                    <td className="text-gray-900 text-right">
                      {currencySign()}{(month.revenue ?? 0).toLocaleString()}
                    </td>
                    <td className="text-gray-900 text-right">
                      {currencySign()}{(month.costPerUnit ?? 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>
      </div>

      {/* Product Line Productivity */}
      <div className="bg-white rounded-lg border border-gray-200 mb-2">
        <div className="p-3 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Work Center Productivity</h2>
          <p className="text-sm text-gray-600 mt-1">Units per labour hour against plan, by work center</p>
        </div>
        <div className="p-3">
          <div className="space-y-2">
            {productLineData.map((line) => (
              <div key={line.id} className="p-3 rounded-lg border border-gray-200">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1">
                    <h3 className="font-semibold text-gray-900">{line.productLine}</h3>
                    <p className="text-xs text-gray-600 mt-1">
                      {(line.unitsProduced ?? 0).toLocaleString()} units | {line.laborHours} labor hrs | {line.machineHours} machine hrs
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-semibold text-gray-900">{line.unitsPerHour}</p>
                    <p className="text-xs text-gray-600">units/hour</p>
                  </div>
                </div>

                {/* Productivity Bar */}
                <div className="mb-2">
                  <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
                    <span>vs Target: {line.targetUnitsPerHour} units/hr</span>
                    <span className={`font-semibold ${getVarianceColor(line.variance)}`}>
                      {line.variance >= 0 ? '+' : ''}{Number(line.variance ?? 0).toFixed(1)}%
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${line.variance >= 5
                          ? 'bg-green-500'
                          : line.variance >= 0
                            ? 'bg-blue-500'
                            : line.variance >= -5
                              ? 'bg-yellow-500'
                              : 'bg-red-500'
                        }`}
                      style={{ width: `${line.targetUnitsPerHour ? Math.min((line.unitsPerHour / line.targetUnitsPerHour) * 100, 100) : 0}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 text-sm">
                  <div>
                    <p className="text-xs text-gray-600">Material Cost</p>
                    <p className="font-semibold text-gray-900">{currencySign()}{(line.revenue ?? 0).toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-600">Labour Cost</p>
                    <p className="font-semibold text-gray-900">{currencySign()}{(line.costOfProduction ?? 0).toLocaleString()}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-600">Utilization</p>
                    <p className="font-semibold text-green-600">{line.profitMargin}%</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Worker Productivity */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Top Worker Productivity</h2>
          <p className="text-sm text-gray-600 mt-1">Individual worker performance tracking</p>
        </div>
        <div className="p-3">
          <div className="overflow-x-auto">
            <DataGrid>
              <thead>
                <tr>
                  <th>Worker</th>
                  <th className="text-center">Shift</th>
                  <th className="text-right">Hours</th>
                  <th className="text-right">Units</th>
                  <th className="text-right">Rate</th>
                  <th className="text-right">Quality</th>
                  <th className="text-center">Performance</th>
                </tr>
              </thead>
              <tbody>
                {workerData.map((worker) => (
                  <tr key={worker.id}>
                    <td>
                      <p className="font-medium text-gray-900">{worker.workerName}</p>
                    </td>
                    <td className="text-gray-600 text-center">{worker.shift}</td>
                    <td className="text-gray-900 text-right">{worker.hoursWorked}</td>
                    <td className="text-gray-900 text-right font-medium">
                      {(worker.unitsProduced ?? 0).toLocaleString()}
                    </td>
                    <td className="text-right">
                      <span className={`font-semibold ${worker.productivityRate >= worker.targetRate ? 'text-green-600' : 'text-orange-600'
                        }`}>
                        {worker.productivityRate}
                      </span>
                      <span className="text-xs text-gray-600"> /hr</span>
                    </td>
                    <td className="text-gray-900 text-right">{worker.qualityScore}%</td>
                    <td className="text-center">
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getPerformanceColor(worker.performanceRating)}`}>
                        {(worker.performanceRating ?? '').toUpperCase()}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>
      </div>
    </div>
  )
}
