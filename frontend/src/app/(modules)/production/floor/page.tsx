'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Search, Filter, Download, Eye, Edit2, Pause, Users, Activity, Package, TrendingUp } from 'lucide-react'
import { exportToCsv } from '@/lib/export'
import { ProductionOrphanService } from '@/services/production/production-orphan.service'
import { readable } from '@/lib/readable';
import { useNames } from '@/lib/names';

interface FloorActivity {
  id: string
  activity_id: string
  work_center: string
  operator_name: string
  employee_id: string
  work_order_id: string
  product_name: string
  product_code: string
  operation: string
  start_time: string
  duration_minutes: number
  output_qty: number
  target_qty: number
  efficiency_percent: number
  status: 'active' | 'paused' | 'completed'
  shift: 'Morning' | 'Afternoon' | 'Night'
}

const ProductionFloorPage = () => {
  const nameOf = useNames('production');
  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState('')
  const [workCenterFilter, setWorkCenterFilter] = useState('all')
  const [shiftFilter, setShiftFilter] = useState('all')

  const [activities, setActivities] = useState<FloorActivity[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = React.useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const rows = await ProductionOrphanService.getFloorActivities()
      const mapped: FloorActivity[] = (Array.isArray(rows) ? rows : []).map((r: any) => ({
        id: String(r.id ?? ''),
        activity_id: r.activityId ?? r.activity_id ?? '',
        work_center: r.workCenter ?? r.work_center ?? '',
        operator_name: r.operatorName ?? r.operator_name ?? '',
        employee_id: r.employeeId ?? r.employee_id ?? '',
        work_order_id: r.workOrderId ?? r.work_order_id ?? '',
        product_name: r.productName ?? r.product_name ?? '',
        product_code: r.productCode ?? r.product_code ?? '',
        operation: r.operation ?? '',
        start_time: r.startTime ?? r.start_time ?? '',
        duration_minutes: Number(r.durationMinutes ?? r.duration_minutes ?? 0),
        output_qty: Number(r.outputQty ?? r.output_qty ?? 0),
        target_qty: Number(r.targetQty ?? r.target_qty ?? 0),
        efficiency_percent: Number(r.efficiencyPercent ?? r.efficiency_percent ?? 0),
        status: (r.status ?? 'active') as FloorActivity['status'],
        shift: (r.shift ?? 'Morning') as FloorActivity['shift'],
      }))
      setActivities(mapped)
    } catch (e: any) {
      setError(e?.message || 'Failed to load floor activities')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800'
      case 'paused':
        return 'bg-yellow-100 text-yellow-800'
      case 'completed':
        return 'bg-blue-100 text-blue-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const getEfficiencyColor = (efficiency: number) => {
    if (efficiency >= 90) return 'text-green-600 font-semibold'
    if (efficiency >= 70) return 'text-yellow-600 font-semibold'
    return 'text-red-600 font-semibold'
  }

  const getEfficiencyBgColor = (efficiency: number) => {
    if (efficiency >= 90) return 'bg-green-100'
    if (efficiency >= 70) return 'bg-yellow-100'
    return 'bg-red-100'
  }

  const filteredActivities = activities.filter(activity => {
    const matchesSearch =
      (activity.activity_id ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      nameOf(activity.work_order_id).toLowerCase().includes(searchTerm.toLowerCase()) ||
      (activity.product_name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (activity.product_code ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (activity.operator_name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (activity.operation ?? '').toLowerCase().includes(searchTerm.toLowerCase())

    const matchesWorkCenter = workCenterFilter === 'all' || activity.work_center === workCenterFilter
    const matchesShift = shiftFilter === 'all' || activity.shift === shiftFilter

    return matchesSearch && matchesWorkCenter && matchesShift
  })


  const activeWorkCenters = new Set(activities.filter(a => a.status === 'active').map(a => a.work_center)).size
  const workersPresent = new Set(activities.map(a => a.employee_id)).size
  const currentOutput = activities.filter(a => a.status === 'active').reduce((sum, a) => sum + (Number(a.output_qty) || 0), 0)
  const totalTarget = activities.filter(a => a.status === 'active').reduce((sum, a) => sum + (Number(a.target_qty) || 0), 0)
  const overallEfficiency = totalTarget > 0 ? percentText(currentOutput, totalTarget, 1) : '0.0'

  const handleExport = () => {
    exportToCsv('production-floor', filteredActivities as unknown as Record<string, unknown>[])
  }

  const handleView = (id: string) => {
    router.push(`/production/floor/edit/${id}`)
  }

  const handleEdit = (id: string) => {
    router.push(`/production/floor/edit/${id}`)
  }

  const handlePause = async (id: string) => {
    try {
      setError(null)
      await ProductionOrphanService.updateFloorActivity(id, { status: 'paused' })
      await load()
    } catch (e: any) {
      setError(e?.message || 'Failed to pause floor activity')
    }
  }

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60)
    const mins = minutes % 60
    return `${hours}h ${mins}m`
  }

  return (
    <div className="w-full min-h-screen px-3 py-2">
      {loading && (
        <div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          Loading floor activities…
        </div>
      )}
      {error && !loading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {/* Stats Cards */}
      <div className="mb-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Active Work Centers</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{activeWorkCenters}</p>
              </div>
              <Activity className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Workers Present</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{workersPresent}</p>
              </div>
              <Users className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Current Output</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{currentOutput}</p>
              </div>
              <Package className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Efficiency</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{overallEfficiency}%</p>
              </div>
              <TrendingUp className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg">
        <div className="p-3 border-b border-gray-200">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
            <div className="flex-1 flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search by Activity ID, Work Order, Product, Operator..."
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>

              <div className="flex gap-2">
                <div className="relative">
                  <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                  <select
                    className="h-8 pl-8 pr-8 appearance-none rounded border border-gray-300 px-2 text-sm"
                    value={workCenterFilter}
                    onChange={(e) => setWorkCenterFilter(e.target.value)}
                  >
                    <option value="all">All Work Centers</option>
                    <option value="Assembly Line 1">Assembly Line 1</option>
                    <option value="Assembly Line 2">Assembly Line 2</option>
                    <option value="Machining Center">Machining Center</option>
                    <option value="Welding Shop">Welding Shop</option>
                    <option value="Paint Shop">Paint Shop</option>
                    <option value="Quality Station">Quality Station</option>
                  </select>
                </div>

                <div className="relative">
                  <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                  <select
                    className="h-8 pl-8 pr-8 appearance-none rounded border border-gray-300 px-2 text-sm"
                    value={shiftFilter}
                    onChange={(e) => setShiftFilter(e.target.value)}
                  >
                    <option value="all">All Shifts</option>
                    <option value="Morning">Morning (6AM-2PM)</option>
                    <option value="Afternoon">Afternoon (2PM-10PM)</option>
                    <option value="Night">Night (10PM-6AM)</option>
                  </select>
                </div>
              </div>
            </div>

            <Button
              onClick={handleExport}
            >
              <Download />
              Export Report
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-24rem)]">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>
                  Activity ID
                </th>
                <th>
                  Work Center
                </th>
                <th>
                  Operator Name
                </th>
                <th>
                  Work Order
                </th>
                <th>
                  Product
                </th>
                <th>
                  Operation
                </th>
                <th>
                  Start Time
                </th>
                <th>
                  Duration
                </th>
                <th>
                  Output/Target
                </th>
                <th>
                  Efficiency %
                </th>
                <th>
                  Status
                </th>
                <th>
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {filteredActivities.map((activity) => (
                <tr key={activity.id}>
                  <td>
                    <div className="font-medium text-gray-900">{activity.activity_id}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">{activity.work_center}</div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{activity.operator_name}</div>
                    <div className="text-gray-500">{readable(activity.employee_id)}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">{nameOf(activity.work_order_id) || '—'}</div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{activity.product_name}</div>
                    <div className="text-gray-500">{readable(activity.product_code)}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">{activity.operation}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">{activity.start_time}</div>
                    <div className="text-gray-500">{activity.shift}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">{formatDuration(activity.duration_minutes)}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">
                      {activity.output_qty} / {activity.target_qty}
                    </div>
                  </td>
                  <td>
                    <div className={`px-1.5 py-0.5 rounded text-xs ${getEfficiencyBgColor(activity.efficiency_percent)}`}>
                      <span className={getEfficiencyColor(activity.efficiency_percent)}>
                        {activity.efficiency_percent}%
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded ${getStatusColor(activity.status)}`}>
                      {activity.status}
                    </span>
                  </td>
                  <td className="font-medium">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleView(activity.id)}
                        className="text-blue-600 hover:text-blue-900"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleEdit(activity.id)}
                        className="text-yellow-600 hover:text-yellow-900"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      {activity.status === 'active' && (
                        <button
                          onClick={() => handlePause(activity.id)}
                          className="text-orange-600 hover:text-orange-900"
                        >
                          <Pause className="w-4 h-4" />
                        </button>
                      )}
                    </div>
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

export default ProductionFloorPage
