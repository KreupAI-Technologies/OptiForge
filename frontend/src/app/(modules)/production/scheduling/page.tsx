'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Search, Filter, Download, Eye, Edit2, Play, Calendar, Clock, CheckCircle, AlertCircle } from 'lucide-react'
import { exportToCsv } from '@/lib/export'
import { ProductionOrphanService } from '@/services/production/production-orphan.service'
import { useNames } from '@/lib/names';

interface ProductionSchedule {
  id: string
  schedule_id: string
  work_order_id: string
  product_name: string
  product_code: string
  work_center: string
  planned_start: string
  planned_end: string
  actual_start: string | null
  actual_end: string | null
  quantity: number
  unit: string
  status: 'scheduled' | 'in_progress' | 'completed' | 'delayed' | 'on_hold'
  priority: 'low' | 'medium' | 'high' | 'urgent'
  assigned_to: string
}

const ProductionSchedulingPage = () => {
  const nameOf = useNames('production');
  const router = useRouter()
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [workCenterFilter, setWorkCenterFilter] = useState('all')

  const [schedules, setSchedules] = useState<ProductionSchedule[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [startingId, setStartingId] = useState<string | null>(null)
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const load = React.useCallback(async () => {
    try {
      setLoading(true)
      setError(null)
      const rows = await ProductionOrphanService.getScheduleLines()
      const mapped: ProductionSchedule[] = (Array.isArray(rows) ? rows : []).map((r: any) => ({
        id: String(r.id ?? ''),
        schedule_id: r.scheduleCode ?? r.schedule_code ?? '',
        work_order_id: r.workOrderId ?? r.work_order_id ?? '',
        product_name: r.productName ?? r.product_name ?? '',
        product_code: r.productCode ?? r.product_code ?? '',
        work_center: r.workCenter ?? r.work_center ?? '',
        planned_start: r.plannedStart ?? r.planned_start ?? '',
        planned_end: r.plannedEnd ?? r.planned_end ?? '',
        actual_start: r.actualStart ?? r.actual_start ?? null,
        actual_end: r.actualEnd ?? r.actual_end ?? null,
        quantity: Number(r.quantity ?? 0),
        unit: r.unit ?? 'units',
        status: (r.status ?? 'scheduled') as ProductionSchedule['status'],
        priority: (r.priority ?? 'medium') as ProductionSchedule['priority'],
        assigned_to: r.assignedTo ?? r.assigned_to ?? '',
      }))
      setSchedules(mapped)
    } catch (e: any) {
      setError(e?.message || 'Failed to load production schedules')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'scheduled':
        return 'bg-blue-100 text-blue-800'
      case 'in_progress':
        return 'bg-yellow-100 text-yellow-800'
      case 'completed':
        return 'bg-green-100 text-green-800'
      case 'delayed':
        return 'bg-red-100 text-red-800'
      case 'on_hold':
        return 'bg-gray-100 text-gray-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent':
        return 'text-red-600'
      case 'high':
        return 'text-orange-600'
      case 'medium':
        return 'text-yellow-600'
      case 'low':
        return 'text-green-600'
      default:
        return 'text-gray-600'
    }
  }

  const filteredSchedules = schedules.filter(schedule => {
    const matchesSearch =
      (schedule.schedule_id ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      nameOf(schedule.work_order_id).toLowerCase().includes(searchTerm.toLowerCase()) ||
      (schedule.product_name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (schedule.product_code ?? '').toLowerCase().includes(searchTerm.toLowerCase())

    const matchesStatus = statusFilter === 'all' || schedule.status === statusFilter
    const matchesWorkCenter = workCenterFilter === 'all' || schedule.work_center === workCenterFilter

    return matchesSearch && matchesStatus && matchesWorkCenter
  })


  const scheduledToday = schedules.filter(s => s.status === 'scheduled').length
  const inProgress = schedules.filter(s => s.status === 'in_progress').length
  const completed = schedules.filter(s => s.status === 'completed').length
  const delayed = schedules.filter(s => s.status === 'delayed').length

  const [publishing, setPublishing] = useState(false)
  const [optimizing, setOptimizing] = useState(false)

  // Publish every scheduled line via POST /production/schedule-lines/publish.
  const handlePublish = async () => {
    try {
      setPublishing(true)
      setActionMessage(null)
      const res = await ProductionOrphanService.publishScheduleLines()
      setActionMessage({ type: 'success', text: `Published ${res?.published ?? 0} schedule line(s).` })
      await load()
    } catch (e: any) {
      setActionMessage({ type: 'error', text: e?.message || 'Failed to publish schedule.' })
    } finally {
      setPublishing(false)
    }
  }

  // Level-load / optimize the schedule via POST /production/schedule-lines/optimize.
  const handleOptimize = async () => {
    try {
      setOptimizing(true)
      setActionMessage(null)
      const workCenter = workCenterFilter !== 'all' ? workCenterFilter : undefined
      const res = await ProductionOrphanService.optimizeScheduleLines(workCenter)
      setActionMessage({ type: 'success', text: `Optimized ${res?.optimized ?? 0} schedule line(s).` })
      await load()
    } catch (e: any) {
      setActionMessage({ type: 'error', text: e?.message || 'Failed to optimize schedule.' })
    } finally {
      setOptimizing(false)
    }
  }

  const handleExport = () => {
    exportToCsv('production-schedule', filteredSchedules as unknown as Record<string, unknown>[])
  }

  const handleView = (id: string) => {
    router.push(`/production/scheduling/view/${id}`)
  }

  const handleEdit = (id: string) => {
    router.push(`/production/scheduling/edit/${id}`)
  }

  const handleStart = async (id: string) => {
    const schedule = schedules.find(s => s.id === id)
    if (!schedule) return
    if (!confirm(`Start production for Schedule ${schedule.schedule_id}?\n\nWork Order: ${schedule.work_order_id}\nProduct: ${schedule.product_name}\nQuantity: ${schedule.quantity} ${schedule.unit}`)) {
      return
    }
    try {
      setStartingId(id)
      setActionMessage(null)
      await ProductionOrphanService.updateScheduleLine(id, { status: 'in_progress' })
      setActionMessage({ type: 'success', text: `Production started for ${schedule.schedule_id}.` })
      await load()
    } catch (e: any) {
      setActionMessage({ type: 'error', text: e?.message || 'Failed to start production.' })
    } finally {
      setStartingId(null)
    }
  }

  return (
    <div className="w-full min-h-screen px-3 py-2">
      {loading && (
        <div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          Loading production schedules…
        </div>
      )}
      {error && !loading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {actionMessage && (
        <div
          className={`mb-2 rounded-lg border px-3 py-2 text-sm ${
            actionMessage.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-700'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {actionMessage.text}
        </div>
      )}
      {/* Stats Cards */}
      <div className="mb-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Scheduled Today</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{scheduledToday}</p>
              </div>
              <Calendar className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">In Progress</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{inProgress}</p>
              </div>
              <Clock className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Completed</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{completed}</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Delayed</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{delayed}</p>
              </div>
              <AlertCircle className="h-4 w-4 text-gray-400" />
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
                  placeholder="Search by Schedule ID, Work Order, Product..."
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
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <option value="all">All Status</option>
                    <option value="scheduled">Scheduled</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                    <option value="delayed">Delayed</option>
                    <option value="on_hold">On Hold</option>
                  </select>
                </div>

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
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                onClick={handleOptimize}
                disabled={optimizing}
              >
                <Clock />
                {optimizing ? 'Optimizing…' : 'Optimize'}
              </Button>
              <Button
                onClick={handlePublish}
                disabled={publishing}
              >
                <CheckCircle />
                {publishing ? 'Publishing…' : 'Publish'}
              </Button>
              <Button
                onClick={handleExport}
              >
                <Download />
                Export Report
              </Button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-24rem)]">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>
                  Schedule ID
                </th>
                <th>
                  Work Order
                </th>
                <th>
                  Product Name
                </th>
                <th>
                  Work Center
                </th>
                <th>
                  Planned Start
                </th>
                <th>
                  Planned End
                </th>
                <th>
                  Actual Start
                </th>
                <th>
                  Actual End
                </th>
                <th>
                  Quantity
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
              {filteredSchedules.map((schedule) => (
                <tr key={schedule.id}>
                  <td>
                    <div className="font-medium text-gray-900">{schedule.schedule_id}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">{nameOf(schedule.work_order_id) || '—'}</div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{schedule.product_name}</div>
                    <div className="text-gray-500">{schedule.product_code}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">{schedule.work_center}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">{schedule.planned_start}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">{schedule.planned_end}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">
                      {schedule.actual_start || '-'}
                    </div>
                  </td>
                  <td>
                    <div className="text-gray-900">
                      {schedule.actual_end || '-'}
                    </div>
                  </td>
                  <td>
                    <div className="text-gray-900">
                      {schedule.quantity} {schedule.unit}
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded ${getStatusColor(schedule.status)}`}>
                      {(schedule.status ?? '').replace('_', ' ')}
                    </span>
                  </td>
                  <td className="font-medium">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleView(schedule.id)}
                        className="text-blue-600 hover:text-blue-900"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleEdit(schedule.id)}
                        className="text-yellow-600 hover:text-yellow-900"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      {schedule.status === 'scheduled' && (
                        <button
                          onClick={() => handleStart(schedule.id)}
                          disabled={startingId === schedule.id}
                          className="text-green-600 hover:text-green-900 disabled:opacity-40"
                        >
                          <Play className="w-4 h-4" />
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

export default ProductionSchedulingPage
