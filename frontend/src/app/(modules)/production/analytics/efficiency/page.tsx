'use client'

import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  TrendingUp,
  TrendingDown,
  Minus,
  Zap,
  Users,
  Clock,
  Target,
  ArrowLeft,
  Download,
  RefreshCw
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import {
  productionMesService,
  rollupOee,
  monthKey,
  monthLabel,
  equipmentKey,
  OeeRecord,
  ProductivityMetric,
  WorkCenterSummary,
} from '@/services/production/production-mes.service'
import { exportToCsv } from '@/lib/export'

interface EfficiencyMetrics {
  overallEfficiency: number
  equipmentEfficiency: number
  laborEfficiency: number
  materialEfficiency: number
  energyEfficiency: number
  utilizationRate: number
  targetEfficiency: number
  improvementRate: number
}

interface MonthlyEfficiency {
  month: string
  overallEfficiency: number
  equipmentEfficiency: number
  laborEfficiency: number
  materialEfficiency: number
  trend: 'up' | 'down' | 'stable'
}

interface DepartmentEfficiency {
  id: string
  department: string
  efficiency: number
  target: number
  laborHours: number
  outputUnits: number
  variance: number
  trend: 'improving' | 'stable' | 'declining'
  bottlenecks: string[]
}

interface ResourceUtilization {
  id: string
  resourceName: string
  type: 'equipment' | 'labor' | 'material'
  plannedCapacity: number
  actualUtilization: number
  idleTime: number
  efficiency: number
  costPerHour: number
  totalCost: number
}

export default function EfficiencyAnalytics() {
  const router = useRouter()

  const TARGET = 90
  const [oee, setOee] = useState<OeeRecord[]>([])
  const [productivity, setProductivity] = useState<ProductivityMetric[]>([])
  const [centers, setCenters] = useState<WorkCenterSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  // Efficiency from OEE records (equipment) and productivity metrics (labour, yield)
  const load = useCallback(async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const [o, p, c] = await Promise.all([
        productionMesService.listOeeRecords(),
        productionMesService.listProductivityMetrics(),
        productionMesService.listWorkCenters().catch(() => [] as WorkCenterSummary[]),
      ])
      setOee(o)
      setProductivity(p)
      setCenters(c)
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load efficiency data')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const average = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / (xs.length || 1)) * 10) / 10 : 0)
  const yields = (rows: ProductivityMetric[]) => rows.map((r) => r.firstPassYield).filter((n): n is number => n !== null)

  const metrics: EfficiencyMetrics = useMemo(() => {
    const overall = average(oee.map((r) => r.oee))
    const months = rollupOee(oee, monthKey).sort((a, b) => (a.key ?? '').localeCompare(b.key ?? ''))
    const last = months[months.length - 1]
    const prev = months[months.length - 2]
    return {
      overallEfficiency: overall,
      equipmentEfficiency: average(oee.map((r) => r.performance)),
      laborEfficiency: average(productivity.map((r) => r.efficiencyPercentage)),
      materialEfficiency: average(yields(productivity)),
      energyEfficiency: 0,
      utilizationRate: average(oee.map((r) => r.availability)),
      targetEfficiency: TARGET,
      improvementRate: last && prev ? Math.round((last.oee - prev.oee) * 10) / 10 : 0,
    }
  }, [oee, productivity])

  const monthlyData: MonthlyEfficiency[] = useMemo(() => {
    const prodByMonth = new Map<string, ProductivityMetric[]>()
    productivity.forEach((r) => {
      const k = monthKey({ recordDate: r.metricDate })
      if (k) prodByMonth.set(k, [...(prodByMonth.get(k) ?? []), r])
    })
    const oeeByMonth = new Map(rollupOee(oee, monthKey).map((g) => [g.key, g]))
    const keys = Array.from(new Set([...Array.from(oeeByMonth.keys()), ...Array.from(prodByMonth.keys())])).sort()
    return keys.map((k, i) => {
      const g = oeeByMonth.get(k)
      const p = prodByMonth.get(k) ?? []
      const prevG = i > 0 ? oeeByMonth.get(keys[i - 1]) : undefined
      const delta = g && prevG ? g.oee - prevG.oee : 0
      return {
        month: monthLabel(k),
        overallEfficiency: g?.oee ?? 0,
        equipmentEfficiency: g?.performance ?? 0,
        laborEfficiency: average(p.map((r) => r.efficiencyPercentage)),
        materialEfficiency: average(yields(p)),
        trend: delta > 1 ? 'up' : delta < -1 ? 'down' : 'stable',
      }
    })
  }, [oee, productivity])

  const centerName = useCallback(
    (id: string | null) => {
      const wc = centers.find((c) => c.id === id)
      return wc ? wc.workCenterName || wc.workCenterCode : id || 'Unassigned'
    },
    [centers],
  )

  const departmentData: DepartmentEfficiency[] = useMemo(() => {
    const groups = new Map<string, ProductivityMetric[]>()
    productivity.forEach((r) => {
      const k = r.workCenterId || 'unassigned'
      groups.set(k, [...(groups.get(k) ?? []), r])
    })
    return Array.from(groups.entries()).map(([k, rows]) => {
      const sorted = [...rows].sort((a, b) => String(a.metricDate).localeCompare(String(b.metricDate)))
      const half = Math.floor(sorted.length / 2)
      const delta = half ? average(sorted.slice(half).map((r) => r.efficiencyPercentage)) - average(sorted.slice(0, half).map((r) => r.efficiencyPercentage)) : 0
      const eff = average(rows.map((r) => r.efficiencyPercentage))
      const nonProductive = rows.reduce((s, r) => s + (Number(r.nonProductiveHours) || 0), 0)
      const hours = rows.reduce((s, r) => s + (Number(r.actualHours) || 0), 0)
      return {
        id: k,
        department: centerName(k === 'unassigned' ? null : k),
        efficiency: eff,
        target: TARGET,
        laborHours: Math.round(hours * 10) / 10,
        outputUnits: rows.reduce((s, r) => s + (Number(r.actualOutput) || 0), 0),
        variance: Math.round((eff - TARGET) * 10) / 10,
        trend: delta > 1 ? 'improving' : delta < -1 ? 'declining' : 'stable',
        bottlenecks: hours > 0 && nonProductive / hours > 0.1 ? [`${Math.round(nonProductive)} h non-productive`] : ['None recorded'],
      }
    })
  }, [productivity, centerName])

  const resourceData: ResourceUtilization[] = useMemo(() => {
    const equipment = rollupOee(oee, equipmentKey).map((g) => ({
      id: `eq-${g.key}`,
      resourceName: g.label,
      type: 'equipment' as const,
      plannedCapacity: Math.round((g.plannedTime / 60) * 10) / 10,
      actualUtilization: Math.round((g.operatingTime / 60) * 10) / 10,
      idleTime: Math.round((g.downtime / 60) * 10) / 10,
      efficiency: g.oee,
      costPerHour: 0,
      totalCost: 0,
    }))
    const labour = departmentData.map((d) => {
      const rows = productivity.filter((r) => (r.workCenterId || 'unassigned') === d.id)
      const planned = rows.reduce((s, r) => s + (Number(r.plannedHours) || 0), 0)
      const actual = rows.reduce((s, r) => s + (Number(r.actualHours) || 0), 0)
      const cost = rows.reduce((s, r) => s + (Number(r.laborCost) || 0), 0)
      return {
        id: `lab-${d.id}`,
        resourceName: `${d.department} labour`,
        type: 'labor' as const,
        plannedCapacity: Math.round(planned * 10) / 10,
        actualUtilization: Math.round(actual * 10) / 10,
        idleTime: Math.round(rows.reduce((s, r) => s + (Number(r.nonProductiveHours) || 0), 0) * 10) / 10,
        efficiency: d.efficiency,
        costPerHour: actual ? Math.round(cost / actual) : 0,
        totalCost: Math.round(cost),
      }
    })
    return [...equipment, ...labour]
  }, [oee, productivity, departmentData])

  const handleExport = () =>
    exportToCsv(`efficiency-${new Date().toISOString().slice(0, 10)}`, [
      ...monthlyData.map((m) => ({ section: 'month', name: m.month, efficiency: m.overallEfficiency, equipment: m.equipmentEfficiency, labour: m.laborEfficiency, yield: m.materialEfficiency })),
      ...departmentData.map((d) => ({ section: 'work center', name: d.department, efficiency: d.efficiency, equipment: '', labour: d.efficiency, yield: '' })),
      ...resourceData.map((r) => ({ section: r.type, name: r.resourceName, efficiency: r.efficiency, equipment: r.actualUtilization, labour: r.plannedCapacity, yield: r.idleTime })),
    ])

  const getEfficiencyColor = (efficiency: number, target: number) => {
    const percentage = (efficiency / target) * 100
    if (percentage >= 95) return 'text-green-600'
    if (percentage >= 85) return 'text-blue-600'
    if (percentage >= 75) return 'text-yellow-600'
    return 'text-red-600'
  }

  const getEfficiencyBgColor = (efficiency: number, target: number) => {
    const percentage = (efficiency / target) * 100
    if (percentage >= 95) return 'bg-green-100 border-green-200'
    if (percentage >= 85) return 'bg-blue-100 border-blue-200'
    if (percentage >= 75) return 'bg-yellow-100 border-yellow-200'
    return 'bg-red-100 border-red-200'
  }

  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case 'up':
      case 'improving':
        return <TrendingUp className="h-4 w-4 text-green-600" />
      case 'down':
      case 'declining':
        return <TrendingDown className="h-4 w-4 text-red-600" />
      default:
        return <Minus className="h-4 w-4 text-gray-600" />
    }
  }

  const getResourceTypeColor = (type: string) => {
    switch (type) {
      case 'equipment':
        return 'bg-purple-100 text-purple-700 border-purple-200'
      case 'labor':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      case 'material':
        return 'bg-orange-100 text-orange-700 border-orange-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  return (
    <div className="w-full h-full px-4 py-2">
      {/* Inline Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.back()}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft className="h-5 w-5 text-gray-600" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Efficiency Analytics</h1>
            <p className="text-sm text-gray-600 mt-1">Monitor resource efficiency and utilization</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={load} disabled={loading} className="px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2 disabled:opacity-60">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button onClick={handleExport} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2">
            <Download className="h-4 w-4" />
            <span className="hidden sm:inline">Export Report</span>
          </button>
        </div>
      </div>

      {loadError && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">{loadError}</div>
      )}
      {!loading && !loadError && !oee.length && !productivity.length && (
        <div className="mb-3 rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm text-gray-600">No OEE records or productivity metrics recorded yet.</div>
      )}

      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-3">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-5 border border-blue-200 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-blue-600">Overall Efficiency</p>
              <p className="text-2xl font-bold text-blue-900 mt-1">{metrics.overallEfficiency}%</p>
              <p className="text-xs text-blue-700 mt-1">Target: {metrics.targetEfficiency}%</p>
            </div>
            <Zap className="h-10 w-10 text-blue-600" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-5 border border-purple-200 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-purple-600">Equipment Efficiency</p>
              <p className="text-2xl font-bold text-purple-900 mt-1">{metrics.equipmentEfficiency}%</p>
              <p className="text-xs text-purple-700 mt-1">+2.7% from last month</p>
            </div>
            <Target className="h-10 w-10 text-purple-600" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-5 border border-green-200 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-green-600">Labor Efficiency</p>
              <p className="text-2xl font-bold text-green-900 mt-1">{metrics.laborEfficiency}%</p>
              <p className="text-xs text-green-700 mt-1">+1.6% from last month</p>
            </div>
            <Users className="h-10 w-10 text-green-600" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-5 border border-orange-200 shadow-sm">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-orange-600">Utilization Rate</p>
              <p className="text-2xl font-bold text-orange-900 mt-1">{metrics.utilizationRate}%</p>
              <p className="text-xs text-orange-700 mt-1">Across all resources</p>
            </div>
            <Clock className="h-10 w-10 text-orange-600" />
          </div>
        </div>
      </div>

      {/* Monthly Trend */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-3">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Efficiency Trend (Last 4 Months)</h2>
          <p className="text-sm text-gray-600 mt-1">Track efficiency improvements over time</p>
        </div>
        <div className="p-6">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Month</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Overall</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Equipment</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Labor</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Material</th>
                  <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700">Trend</th>
                </tr>
              </thead>
              <tbody>
                {monthlyData.map((month, index) => (
                  <tr key={index} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-4 px-4 text-sm text-gray-900 font-medium">{month.month}</td>
                    <td className="py-4 px-4 text-sm text-right">
                      <span className={`font-semibold ${getEfficiencyColor(month.overallEfficiency, metrics.targetEfficiency)}`}>
                        {month.overallEfficiency}%
                      </span>
                    </td>
                    <td className="py-4 px-4 text-sm text-gray-900 text-right">{month.equipmentEfficiency}%</td>
                    <td className="py-4 px-4 text-sm text-gray-900 text-right">{month.laborEfficiency}%</td>
                    <td className="py-4 px-4 text-sm text-gray-900 text-right">{month.materialEfficiency}%</td>
                    <td className="py-4 px-4 text-center">
                      <div className="flex items-center justify-center">
                        {getTrendIcon(month.trend)}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Department Efficiency */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 mb-3">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Department-wise Efficiency</h2>
          <p className="text-sm text-gray-600 mt-1">Compare efficiency across departments</p>
        </div>
        <div className="p-6">
          <div className="space-y-2">
            {departmentData.map((dept) => (
              <div key={dept.id} className={`p-4 rounded-lg border ${getEfficiencyBgColor(dept.efficiency, dept.target)}`}>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-gray-900">{dept.department}</h3>
                      {getTrendIcon(dept.trend)}
                    </div>
                    <p className="text-xs text-gray-600 mt-1">
                      {(dept.outputUnits ?? 0).toLocaleString()} units produced in {(dept.laborHours ?? 0).toLocaleString()} hours
                    </p>
                  </div>
                  <div className="text-right">
                    <p className={`text-2xl font-bold ${getEfficiencyColor(dept.efficiency, dept.target)}`}>
                      {dept.efficiency}%
                    </p>
                    <p className="text-xs text-gray-600">Target: {dept.target}%</p>
                  </div>
                </div>

                {/* Efficiency Bar */}
                <div className="mb-3">
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${dept.efficiency >= dept.target * 0.95
                          ? 'bg-green-500'
                          : dept.efficiency >= dept.target * 0.85
                            ? 'bg-blue-500'
                            : dept.efficiency >= dept.target * 0.75
                              ? 'bg-yellow-500'
                              : 'bg-red-500'
                        }`}
                      style={{ width: `${Math.min((dept.efficiency / dept.target) * 100, 100)}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <div>
                    <p className="text-xs text-gray-600">Variance from Target</p>
                    <p className={`font-semibold ${dept.variance >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {dept.variance >= 0 ? '+' : ''}{dept.variance}%
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-600">Key Bottlenecks</p>
                    <p className="text-xs text-gray-900 font-medium">{(dept.bottlenecks ?? []).join(', ')}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Resource Utilization */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Resource Utilization Analysis</h2>
          <p className="text-sm text-gray-600 mt-1">Detailed utilization breakdown by resource type</p>
        </div>
        <div className="p-6">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Resource</th>
                  <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700">Type</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Planned (hrs)</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Actual (hrs)</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Idle (hrs)</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Efficiency</th>
                  <th className="text-right py-3 px-4 text-sm font-semibold text-gray-700">Total Cost</th>
                </tr>
              </thead>
              <tbody>
                {resourceData.map((resource) => (
                  <tr key={resource.id} className="border-b border-gray-100 hover:bg-gray-50">
                    <td className="py-4 px-4">
                      <p className="text-sm font-medium text-gray-900">{resource.resourceName}</p>
                    </td>
                    <td className="py-4 px-4 text-center">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium border ${getResourceTypeColor(resource.type)}`}>
                        {(resource.type ?? '').toUpperCase()}
                      </span>
                    </td>
                    <td className="py-4 px-4 text-sm text-gray-900 text-right">
                      {(resource.plannedCapacity ?? 0).toLocaleString()}
                    </td>
                    <td className="py-4 px-4 text-sm text-gray-900 text-right">
                      {(resource.actualUtilization ?? 0).toLocaleString()}
                    </td>
                    <td className="py-4 px-4 text-sm text-red-600 text-right">
                      {(resource.idleTime ?? 0).toLocaleString()}
                    </td>
                    <td className="py-4 px-4 text-right">
                      <span className={`font-semibold ${getEfficiencyColor(resource.efficiency, 90)}`}>
                        {resource.efficiency}%
                      </span>
                    </td>
                    <td className="py-4 px-4 text-sm text-gray-900 text-right font-medium">
                      {resource.totalCost ? `₹${(resource.totalCost ?? 0).toLocaleString()}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  )
}
