'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateTimeText, percentOf } from '@/lib/date-text';
import React, { useEffect, useState } from 'react'
import { BaselineVariance, pmPlanningService, scheduleService, apiError } from '@/services/pm-planning.service'
import { exportToCsv } from '@/lib/export'
import {
  X,
  Plus,
  TrendingUp,
  Download,
  Filter,
  GitBranch,
  AlertCircle,
  Save,
  Printer,
  RefreshCw,
  FileText,
  Layers,
  ChevronRight,
  Flag,
} from 'lucide-react'



// ============================================================================
// 3. RESOURCE LOADING MODAL
// ============================================================================
interface ResourceLoadingModalProps {
  isOpen: boolean
  onClose: () => void
}

export function ResourceLoadingModal({ isOpen, onClose }: ResourceLoadingModalProps) {
  const [selectedPeriod, setSelectedPeriod] = useState('week')
  const [selectedResource, setSelectedResource] = useState('all')

  // Weekly load from the active resource allocations: 100% of a 40h week = 40h.
  const [weeklyLoad, setResources] = useState<Array<{ name: string; role: string; allocation: number; capacity: number; overloaded: boolean }>>([])
  useEffect(() => {
    if (!isOpen) return
    pmPlanningService
      .listAllocations({ status: 'active' })
      .then((rows) => {
        const today = new Date().toISOString().slice(0, 10)
        const byName = new Map<string, { name: string; role: string; allocation: number; capacity: number; overloaded: boolean }>()
        for (const a of rows) {
          if (a.endDate && a.endDate < today) continue
          const name = a.resourceName || a.resourceId || 'Unnamed'
          const r = byName.get(name) ?? { name, role: a.role ?? '', allocation: 0, capacity: 40, overloaded: false }
          r.allocation += Math.round((Number(a.allocation) || 0) * 0.4)
          r.overloaded = r.allocation > r.capacity
          byName.set(name, r)
        }
        setResources(Array.from(byName.values()).sort((x, y) => y.allocation - x.allocation))
      })
      .catch(() => setResources([]))
  }, [isOpen])

  const weeks = selectedPeriod === 'day' ? 1 / 5 : selectedPeriod === 'month' ? 52 / 12 : 1
  const resources = weeklyLoad
    .filter((r) => selectedResource === 'all' || r.name === selectedResource)
    .map((r) => ({ ...r, allocation: Math.round(r.allocation * weeks), capacity: Math.round(r.capacity * weeks) }))

  const getLoadingColor = (allocation: number, capacity: number) => {
    const percentage = (allocation / capacity) * 100
    if (percentage > 100) return 'bg-red-500'
    if (percentage > 80) return 'bg-orange-500'
    if (percentage > 60) return 'bg-yellow-500'
    return 'bg-green-500'
  }

  const getLoadingPercentage = (allocation: number, capacity: number) => {
    return percentOf(allocation, capacity)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <TrendingUp className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Resource Loading Analysis</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        {/* Controls */}
        <div className="bg-gray-50 px-3 py-2 border-b border-gray-200">
          <div className="flex items-center gap-2">
            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Period</label>
              <select
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="day">Daily</option>
                <option value="week">Weekly</option>
                <option value="month">Monthly</option>
              </select>
            </div>

            <div>
              <label className="text-sm font-medium text-gray-700 mb-1 block">Resource</label>
              <select
                value={selectedResource}
                onChange={(e) => setSelectedResource(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Resources</option>
                {weeklyLoad.map((r) => (
                  <option key={r.name} value={r.name}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {/* Summary Cards */}
          <div className="grid grid-cols-4 gap-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-sm text-gray-600 mb-1">Overloaded</p>
              <p className="text-xl font-semibold text-gray-900">
                {resources.filter(r => r.overloaded).length}
              </p>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-sm text-gray-600 mb-1">Available</p>
              <p className="text-xl font-semibold text-gray-900">
                {resources.filter(r => !r.overloaded).length}
              </p>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-sm text-gray-600 mb-1">Total Capacity</p>
              <p className="text-xl font-semibold text-gray-900">
                {resources.reduce((sum, r) => sum + (Number(r.capacity) || 0), 0)}h
              </p>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-sm text-gray-600 mb-1">Total Allocated</p>
              <p className="text-xl font-semibold text-gray-900">
                {resources.reduce((sum, r) => sum + (Number(r.allocation) || 0), 0)}h
              </p>
            </div>
          </div>

          {/* Resource List */}
          <div className="space-y-2">
            {resources.map((resource) => (
              <div key={resource.name} className="bg-white border border-gray-200 rounded-lg p-3">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <h4 className="font-semibold text-gray-900">{resource.name}</h4>
                    <p className="text-sm text-gray-600">{resource.role}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-600">
                      {resource.allocation}h / {resource.capacity}h
                    </p>
                    <span
                      className={`text-sm font-medium ${
                        resource.overloaded ? 'text-red-600' : 'text-green-600'
                      }`}
                    >
                      {getLoadingPercentage(resource.allocation, resource.capacity)}% loaded
                    </span>
                  </div>
                </div>

                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div
                    className={`h-3 rounded-full ${getLoadingColor(
                      resource.allocation,
                      resource.capacity
                    )}`}
                    style={{
                      width: `${Math.min(getLoadingPercentage(resource.allocation, resource.capacity), 100)}%`,
                    }}
                  ></div>
                </div>

                {resource.overloaded && (
                  <div className="mt-2 flex items-center gap-2 text-sm text-red-600">
                    <AlertCircle className="w-4 h-4" />
                    <span>
                      Overloaded by {resource.allocation - resource.capacity} hours
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Recommendations */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-yellow-600 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-yellow-900">Resource Balancing Recommendations</p>
                <ul className="text-sm text-yellow-700 mt-2 space-y-1 ml-4 list-disc">
                  {resources.filter((r) => r.overloaded).map((r) => (
                    <li key={r.name}>Consider reassigning work from {r.name} ({getLoadingPercentage(r.allocation, r.capacity)}% loaded)</li>
                  ))}
                  {resources.filter((r) => r.allocation < r.capacity * 0.6).slice(0, 3).map((r) => (
                    <li key={r.name}>{r.name} has {100 - getLoadingPercentage(r.allocation, r.capacity)}% available capacity</li>
                  ))}
                  {resources.length === 0 && <li>No active allocations.</li>}
                </ul>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-gray-50 px-3 py-2 flex items-center justify-between border-t border-gray-200">
          <Button
            variant="outline"
            onClick={onClose}
          >
            Close
          </Button>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={() => exportToCsv('resource-loading', resources as unknown as Record<string, unknown>[])}
            >
              <Download />
              Export Report
            </Button>
            <Button
              onClick={() => { window.location.href = '/project-management/resource-scheduling/conflicts' }}
              title="Resolve over-allocations"
            >
              <RefreshCw />
              Balance Resources
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}



// ============================================================================
// 6. BASELINE COMPARISON MODAL
// ============================================================================
interface BaselineComparisonModalProps {
  isOpen: boolean
  onClose: () => void
}

export function BaselineComparisonModal({ isOpen, onClose }: BaselineComparisonModalProps) {
  const [variances, setVariances] = useState<BaselineVariance[]>([])
  const [message, setMessage] = useState<string | null>(null)
  const load = () => scheduleService.baseline().then(setVariances).catch((e) => setMessage(apiError(e)))
  useEffect(() => {
    if (isOpen) { setMessage(null); load() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])
  const baselinedAt = variances[0]?.baselinedAt
  const group = (st: string) => variances.filter((v) => v.status === st)
  const sum = (vs: BaselineVariance[]) => vs.reduce((n, v) => n + (Number(v.variance) || 0), 0)
  const saveBaseline = async () => {
    try {
      const r = await scheduleService.saveBaseline()
      setMessage(`Baseline saved for ${r.tasks} task(s)`)
      await load()
    } catch (e) {
      setMessage(apiError(e, 'Could not save the baseline'))
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Layers className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Baseline Comparison</h2>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <div className="bg-gray-50 px-3 py-2 border-b border-gray-200 text-sm text-gray-700">
          {baselinedAt
            ? <>Compared against the baseline saved {dateTimeText(baselinedAt)} by {variances[0]?.baselinedBy}</>
            : <>No baseline saved yet. Save one to track slippage from today&apos;s plan.</>}
          {message && <span className="ml-3 font-medium text-indigo-700">{message}</span>}
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          {/* Summary Cards */}
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-sm text-gray-600 mb-1">On Track</p>
              <p className="text-xl font-semibold text-gray-900">{group('On Track').length}</p>
              <p className="text-xs text-gray-600 mt-1">{sum(group('On Track'))} days variance</p>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-sm text-gray-600 mb-1">Delayed</p>
              <p className="text-xl font-semibold text-gray-900">{group('Delayed').length}</p>
              <p className="text-xs text-gray-600 mt-1">+{sum(group('Delayed'))} days variance</p>
            </div>
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <p className="text-sm text-gray-600 mb-1">Ahead</p>
              <p className="text-xl font-semibold text-gray-900">{group('Ahead').length}</p>
              <p className="text-xs text-gray-600 mt-1">{sum(group('Ahead'))} days variance</p>
            </div>
          </div>

          {/* Variance Table */}
          <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
            <DataGrid emptyText={null}>
              <thead>
                <tr>
                  <th>Task</th>
                  <th>Baseline</th>
                  <th>Actual</th>
                  <th>Variance</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {variances.map((item, index) => (
                  <tr key={index}>
                    <td className="text-gray-900">{item.task}</td>
                    <td className="text-gray-600">{item.plannedDays} days</td>
                    <td className="text-gray-600">{item.actualDays} days</td>
                    <td>
                      <span
                        className={`font-medium ${
                          item.variance > 0
                            ? 'text-red-600'
                            : item.variance < 0
                            ? 'text-blue-600'
                            : 'text-green-600'
                        }`}
                      >
                        {item.variance > 0 ? '+' : ''}
                        {item.variance} days
                      </span>
                    </td>
                    <td>
                      <span
                        className={`inline-flex items-center px-2 py-1 rounded text-xs font-medium ${
                          item.status === 'On Track'
                            ? 'bg-green-100 text-green-700'
                            : item.status === 'Delayed'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>

          {/* Analysis */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-blue-600 mt-0.5" />
              <div>
                <p className="text-sm font-medium text-blue-900">Schedule Analysis</p>
                <p className="text-sm text-blue-700 mt-1">
                  Overall project is tracking close to baseline. One task (Cooking Equipment Installation) is
                  3 days behind schedule. Consider allocating additional resources to this task.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-gray-50 px-3 py-2 flex items-center justify-between border-t border-gray-200">
          <Button
            variant="outline"
            onClick={onClose}
          >
            Close
          </Button>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={() => exportToCsv('baseline-variance', variances as unknown as Record<string, unknown>[])}
            >
              <Download />
              Export Report
            </Button>
            <Button onClick={saveBaseline}>
              <Save />
              Save as New Baseline
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}

// Add Task Link Modal
export function AddTaskLinkModal({ isOpen, onClose, onAdd, tasks }: { tasks: { id: string; name: string }[]; isOpen: boolean; onClose: () => void; onAdd: (link: any) => void }) {
  const [fromTask, setFromTask] = useState('')
  const [toTask, setToTask] = useState('')
  const [linkType, setLinkType] = useState('finish-to-start')

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Add Task Link</h2>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>
        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">From Task</label>
            <select value={fromTask} onChange={(e) => setFromTask(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="">Select task...</option>
              {tasks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">To Task</label>
            <select value={toTask} onChange={(e) => setToTask(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="">Select task...</option>
              {tasks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Link Type</label>
            <select value={linkType} onChange={(e) => setLinkType(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="finish-to-start">Finish-to-Start</option>
              <option value="start-to-start">Start-to-Start</option>
              <option value="finish-to-finish">Finish-to-Finish</option>
            </select>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onAdd({ fromTask, toTask, linkType })}>
            Add Link
          </Button>
        </div>
      </div>
    </div>
  )
}
