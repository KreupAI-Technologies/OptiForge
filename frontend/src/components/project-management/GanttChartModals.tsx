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
  Calendar,
  Users,
  Link2,
  TrendingUp,
  Download,
  Filter,
  Target,
  Clock,
  Edit,
  GitBranch,
  AlertCircle,
  CheckCircle,
  Copy,
  Save,
  Printer,
  Settings,
  RefreshCw,
  FileText,
  Layers,
  ChevronDown,
  ChevronRight,
  Flag,
} from 'lucide-react'

// ============================================================================
// 1. ADD MILESTONE MODAL
// ============================================================================

interface AddMilestoneModalProps {
  isOpen: boolean
  onClose: () => void
  onAdd: (milestone: any) => void
}

export function AddMilestoneModal({ isOpen, onClose, onAdd }: AddMilestoneModalProps) {
  const [milestoneName, setMilestoneName] = useState('')
  const [milestoneDate, setMilestoneDate] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('major')
  const [linkedTasks, setLinkedTasks] = useState<string[]>([])
  const [notifyTeam, setNotifyTeam] = useState(true)
  const [criticalPath, setCriticalPath] = useState(false)

  const categories = [
    { value: 'major', label: 'Major Milestone', color: 'red' },
    { value: 'phase', label: 'Phase Completion', color: 'blue' },
    { value: 'delivery', label: 'Delivery', color: 'green' },
    { value: 'review', label: 'Review/Approval', color: 'purple' },
    { value: 'payment', label: 'Payment', color: 'orange' },
  ]

  const availableTasks = [
    'Site Survey & Planning',
    'Equipment Procurement',
    'Material Procurement',
    'Quality Inspection',
    'Cooking Equipment Installation',
  ]

  const toggleTask = (task: string) => {
    if (linkedTasks.includes(task)) {
      setLinkedTasks(linkedTasks.filter(t => t !== task))
    } else {
      setLinkedTasks([...linkedTasks, task])
    }
  }

  const handleAdd = () => {
    const milestone = {
      name: milestoneName,
      date: milestoneDate,
      description,
      category,
      linkedTasks,
      notifyTeam,
      criticalPath,
    }
    onAdd(milestone)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Flag className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Add Milestone</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-red-700 p-2 rounded-lg transition">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Basic Info */}
          <div className="space-y-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Milestone Name *
              </label>
              <input
                type="text"
                value={milestoneName}
                onChange={(e) => setMilestoneName(e.target.value)}
                placeholder="e.g., Phase 1 Completion"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Target Date *
                </label>
                <input
                  type="date"
                  value={milestoneDate}
                  onChange={(e) => setMilestoneDate(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Category *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  {categories.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add milestone description and success criteria..."
                rows={3}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

          {/* Linked Tasks */}
          <div className="bg-gray-50 p-3 rounded-lg">
            <h3 className="font-semibold text-gray-900 mb-2">Link to Tasks</h3>
            <div className="space-y-2">
              {availableTasks.map((task) => (
                <label key={task} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={linkedTasks.includes(task)}
                    onChange={() => toggleTask(task)}
                    className="rounded border-gray-300"
                  />
                  <span className="text-sm text-gray-700">{task}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Options */}
          <div className="space-y-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={criticalPath}
                onChange={(e) => setCriticalPath(e.target.checked)}
                className="rounded border-gray-300"
              />
              <div>
                <span className="text-sm font-medium text-gray-900">Critical Path Milestone</span>
                <p className="text-xs text-gray-600">Mark as critical to project timeline</p>
              </div>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyTeam}
                onChange={(e) => setNotifyTeam(e.target.checked)}
                className="rounded border-gray-300"
              />
              <span className="text-sm text-gray-700">Notify team members when milestone is reached</span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-gray-50 px-3 py-2 flex items-center justify-between border-t border-gray-200">
          <Button
            variant="outline"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={handleAdd}
            disabled={!milestoneName || !milestoneDate}
          >
            <Plus />
            Add Milestone
          </Button>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// 2. EDIT TASK DEPENDENCIES MODAL
// ============================================================================

interface EditDependenciesModalProps {
  isOpen: boolean
  onClose: () => void
  task: any
  onUpdate: (dependencies: any) => void
}

export function EditDependenciesModal({ isOpen, onClose, task, onUpdate }: EditDependenciesModalProps) {
  const [dependencyType, setDependencyType] = useState('finish-to-start')
  const [lag, setLag] = useState('0')
  const [selectedTasks, setSelectedTasks] = useState<string[]>(task?.dependencies || [])

  const dependencyTypes = [
    { value: 'finish-to-start', label: 'Finish-to-Start (FS)', description: 'Task B starts when Task A finishes' },
    { value: 'start-to-start', label: 'Start-to-Start (SS)', description: 'Task B starts when Task A starts' },
    { value: 'finish-to-finish', label: 'Finish-to-Finish (FF)', description: 'Task B finishes when Task A finishes' },
    { value: 'start-to-finish', label: 'Start-to-Finish (SF)', description: 'Task B finishes when Task A starts' },
  ]

  const availableTasks = [
    { id: '1', name: 'Site Survey & Planning' },
    { id: '2', name: 'Equipment Procurement' },
    { id: '3', name: 'Material Procurement' },
    { id: '4', name: 'Quality Inspection' },
    { id: '5', name: 'Floor Preparation' },
    { id: '6', name: 'Drainage & Plumbing' },
    { id: '7', name: 'Electrical Infrastructure' },
  ]

  const toggleTask = (taskId: string) => {
    if (selectedTasks.includes(taskId)) {
      setSelectedTasks(selectedTasks.filter(t => t !== taskId))
    } else {
      setSelectedTasks([...selectedTasks, taskId])
    }
  }

  const handleUpdate = () => {
    const dependencies = {
      tasks: selectedTasks,
      type: dependencyType,
      lag: parseInt(lag),
    }
    onUpdate(dependencies)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <GitBranch className="w-4 h-4 text-gray-900" />
            <div>
              <h2 className="text-base font-semibold text-gray-900">Edit Dependencies</h2>
              <p className="text-gray-600 text-sm mt-1">{task?.name}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-purple-700 p-2 rounded-lg transition">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Dependency Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Dependency Type
            </label>
            <div className="space-y-2">
              {dependencyTypes.map((type) => (
                <label
                  key={type.value}
                  className="flex items-start gap-3 p-3 border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50"
                >
                  <input
                    type="radio"
                    name="dependencyType"
                    value={type.value}
                    checked={dependencyType === type.value}
                    onChange={(e) => setDependencyType(e.target.value)}
                    className="mt-1"
                  />
                  <div>
                    <p className="font-medium text-gray-900">{type.label}</p>
                    <p className="text-xs text-gray-600">{type.description}</p>
                  </div>
                </label>
              ))}
            </div>
          </div>

          {/* Lag Time */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Lag Time (days)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={lag}
                onChange={(e) => setLag(e.target.value)}
                className="h-8 w-32 rounded border border-gray-300 px-2 text-sm"
              />
              <p className="text-sm text-gray-600">
                {lag} day{lag !== '1' ? 's' : ''} delay between tasks
              </p>
            </div>
          </div>

          {/* Predecessor Tasks */}
          <div className="bg-gray-50 p-3 rounded-lg">
            <h3 className="font-semibold text-gray-900 mb-2">Predecessor Tasks</h3>
            <p className="text-sm text-gray-600 mb-2">
              Select tasks that must be completed before this task can start
            </p>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {availableTasks.map((t) => (
                <label
                  key={t.id}
                  className="flex items-center gap-2 cursor-pointer p-2 hover:bg-white rounded"
                >
                  <input
                    type="checkbox"
                    checked={selectedTasks.includes(t.id)}
                    onChange={() => toggleTask(t.id)}
                    className="rounded border-gray-300"
                  />
                  <span className="text-sm text-gray-700">{t.name}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Visual Diagram */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
            <h4 className="font-semibold text-blue-900 mb-2">Dependency Chain Preview</h4>
            <div className="flex items-center gap-2 text-sm text-blue-800">
              <div className="px-3 py-2 bg-white rounded border border-blue-300">
                {selectedTasks.length} Predecessors
              </div>
              <ChevronRight className="w-4 h-4" />
              <div className="px-3 py-2 bg-blue-100 rounded border border-blue-300 font-medium">
                {task?.name}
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
            Cancel
          </Button>
          <Button
            onClick={handleUpdate}
          >
            <Save />
            Update Dependencies
          </Button>
        </div>
      </div>
    </div>
  )
}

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
  const [resources, setResources] = useState<Array<{ name: string; role: string; allocation: number; capacity: number; overloaded: boolean }>>([])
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
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <TrendingUp className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Resource Loading Analysis</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-orange-700 p-2 rounded-lg transition">
            <X className="w-4 h-4" />
          </button>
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
                {resources.map((r) => (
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
// 4. TIMELINE ZOOM/FILTER MODAL
// ============================================================================

interface TimelineFilterModalProps {
  isOpen: boolean
  onClose: () => void
  onApply: (filters: any) => void
}

export function TimelineFilterModal({ isOpen, onClose, onApply }: TimelineFilterModalProps) {
  const [zoomLevel, setZoomLevel] = useState('week')
  const [dateRange, setDateRange] = useState('all')
  const [customStartDate, setCustomStartDate] = useState('')
  const [customEndDate, setCustomEndDate] = useState('')
  const [filterStatus, setFilterStatus] = useState<string[]>([])
  const [filterPhase, setFilterPhase] = useState<string[]>([])
  const [showCriticalPath, setShowCriticalPath] = useState(false)
  const [showMilestones, setShowMilestones] = useState(true)
  const [showDependencies, setShowDependencies] = useState(true)

  const statuses = ['Completed', 'In Progress', 'Delayed', 'Not Started']
  const phases = ['Initiation', 'Procurement', 'Civil Work', 'Installation', 'Testing', 'Commissioning', 'Handover']

  const toggleStatus = (status: string) => {
    if (filterStatus.includes(status)) {
      setFilterStatus(filterStatus.filter(s => s !== status))
    } else {
      setFilterStatus([...filterStatus, status])
    }
  }

  const togglePhase = (phase: string) => {
    if (filterPhase.includes(phase)) {
      setFilterPhase(filterPhase.filter(p => p !== phase))
    } else {
      setFilterPhase([...filterPhase, phase])
    }
  }

  const handleApply = () => {
    const filters = {
      zoomLevel,
      dateRange,
      customStartDate,
      customEndDate,
      filterStatus,
      filterPhase,
      showCriticalPath,
      showMilestones,
      showDependencies,
    }
    onApply(filters)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Filter className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Timeline Zoom & Filters</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-blue-700 p-2 rounded-lg transition">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Zoom Level */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">Zoom Level</label>
            <div className="grid grid-cols-4 gap-3">
              {['day', 'week', 'month', 'quarter'].map((level) => (
                <label
                  key={level}
                  className={`p-3 border-2 rounded-lg cursor-pointer text-center transition ${
                    zoomLevel === level
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-blue-300'
                  }`}
                >
                  <input
                    type="radio"
                    name="zoomLevel"
                    value={level}
                    checked={zoomLevel === level}
                    onChange={(e) => setZoomLevel(e.target.value)}
                    className="sr-only"
                  />
                  <span className="font-medium text-gray-900 capitalize">{level}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Date Range */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">Date Range</label>
            <div className="space-y-3">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="dateRange"
                  value="all"
                  checked={dateRange === 'all'}
                  onChange={(e) => setDateRange(e.target.value)}
                />
                <span className="text-sm text-gray-700">All Timeline</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="dateRange"
                  value="current"
                  checked={dateRange === 'current'}
                  onChange={(e) => setDateRange(e.target.value)}
                />
                <span className="text-sm text-gray-700">Current Period</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="dateRange"
                  value="custom"
                  checked={dateRange === 'custom'}
                  onChange={(e) => setDateRange(e.target.value)}
                />
                <span className="text-sm text-gray-700">Custom Range</span>
              </label>

              {dateRange === 'custom' && (
                <div className="ml-6 grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">Start Date</label>
                    <input
                      type="date"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-600 mb-1">End Date</label>
                    <input
                      type="date"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Filter by Status */}
          <div className="bg-gray-50 p-3 rounded-lg">
            <h3 className="font-semibold text-gray-900 mb-2">Filter by Status</h3>
            <div className="grid grid-cols-2 gap-2">
              {statuses.map((status) => (
                <label key={status} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filterStatus.includes(status)}
                    onChange={() => toggleStatus(status)}
                    className="rounded border-gray-300"
                  />
                  <span className="text-sm text-gray-700">{status}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Filter by Phase */}
          <div className="bg-gray-50 p-3 rounded-lg">
            <h3 className="font-semibold text-gray-900 mb-2">Filter by Phase</h3>
            <div className="grid grid-cols-2 gap-2">
              {phases.map((phase) => (
                <label key={phase} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={filterPhase.includes(phase)}
                    onChange={() => togglePhase(phase)}
                    className="rounded border-gray-300"
                  />
                  <span className="text-sm text-gray-700">{phase}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Display Options */}
          <div className="space-y-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showCriticalPath}
                onChange={(e) => setShowCriticalPath(e.target.checked)}
                className="rounded border-gray-300"
              />
              <div>
                <span className="text-sm font-medium text-gray-900">Highlight Critical Path</span>
                <p className="text-xs text-gray-600">Show tasks that affect project completion date</p>
              </div>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showMilestones}
                onChange={(e) => setShowMilestones(e.target.checked)}
                className="rounded border-gray-300"
              />
              <span className="text-sm text-gray-700">Show Milestones</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showDependencies}
                onChange={(e) => setShowDependencies(e.target.checked)}
                className="rounded border-gray-300"
              />
              <span className="text-sm text-gray-700">Show Task Dependencies</span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-gray-50 px-3 py-2 flex items-center justify-between border-t border-gray-200">
          <Button
            variant="outline"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            onClick={handleApply}
          >
            <Filter />
            Apply Filters
          </Button>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// 5. EXPORT GANTT MODAL
// ============================================================================

interface ExportGanttModalProps {
  isOpen: boolean
  onClose: () => void
  onExport: (options: any) => void
}

export function ExportGanttModal({ isOpen, onClose, onExport }: ExportGanttModalProps) {
  const [exportFormat, setExportFormat] = useState('pdf')
  const [includeOptions, setIncludeOptions] = useState({
    timeline: true,
    taskList: true,
    dependencies: true,
    milestones: true,
    resourceInfo: false,
    notes: false,
  })
  const [pageSize, setPageSize] = useState('A4')
  const [orientation, setOrientation] = useState('landscape')
  const [dateRange, setDateRange] = useState('all')

  const toggleOption = (option: keyof typeof includeOptions) => {
    setIncludeOptions({
      ...includeOptions,
      [option]: !includeOptions[option],
    })
  }

  const handleExport = () => {
    const options = {
      format: exportFormat,
      include: includeOptions,
      pageSize,
      orientation,
      dateRange,
    }
    onExport(options)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Download className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Export Gantt Chart</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-green-700 p-2 rounded-lg transition">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Export Format */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">Export Format</label>
            <div className="grid grid-cols-3 gap-3">
              <label
                className={`p-3 border-2 rounded-lg cursor-pointer text-center transition ${
                  exportFormat === 'pdf'
                    ? 'border-green-500 bg-green-50'
                    : 'border-gray-200 hover:border-green-300'
                }`}
              >
                <input
                  type="radio"
                  name="format"
                  value="pdf"
                  checked={exportFormat === 'pdf'}
                  onChange={(e) => setExportFormat(e.target.value)}
                  className="sr-only"
                />
                <FileText className="w-5 h-5 text-red-600 mb-2" />
                <span className="font-medium text-gray-900">PDF</span>
              </label>

              <label
                className={`p-3 border-2 rounded-lg cursor-pointer text-center transition ${
                  exportFormat === 'png'
                    ? 'border-green-500 bg-green-50'
                    : 'border-gray-200 hover:border-green-300'
                }`}
              >
                <input
                  type="radio"
                  name="format"
                  value="png"
                  checked={exportFormat === 'png'}
                  onChange={(e) => setExportFormat(e.target.value)}
                  className="sr-only"
                />
                <FileText className="w-5 h-5 text-blue-600 mb-2" />
                <span className="font-medium text-gray-900">PNG</span>
              </label>

              <label
                className={`p-3 border-2 rounded-lg cursor-pointer text-center transition ${
                  exportFormat === 'excel'
                    ? 'border-green-500 bg-green-50'
                    : 'border-gray-200 hover:border-green-300'
                }`}
              >
                <input
                  type="radio"
                  name="format"
                  value="excel"
                  checked={exportFormat === 'excel'}
                  onChange={(e) => setExportFormat(e.target.value)}
                  className="sr-only"
                />
                <FileText className="w-5 h-5 text-green-600 mb-2" />
                <span className="font-medium text-gray-900">Excel</span>
              </label>
            </div>
          </div>

          {/* Include Options */}
          <div className="bg-gray-50 p-3 rounded-lg">
            <h3 className="font-semibold text-gray-900 mb-2">Include in Export</h3>
            <div className="space-y-2">
              {Object.entries(includeOptions).map(([key, value]) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={value}
                    onChange={() => toggleOption(key as keyof typeof includeOptions)}
                    className="rounded border-gray-300"
                  />
                  <span className="text-sm text-gray-700 capitalize">
                    {key.replace(/([A-Z])/g, ' $1').trim()}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* Page Settings (for PDF) */}
          {exportFormat === 'pdf' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Page Size</label>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="A4">A4</option>
                  <option value="A3">A3</option>
                  <option value="Letter">Letter</option>
                  <option value="Legal">Legal</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Orientation</label>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="landscape">Landscape</option>
                  <option value="portrait">Portrait</option>
                </select>
              </div>
            </div>
          )}

          {/* Date Range */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Timeline Range</label>
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">Entire Project Timeline</option>
              <option value="current">Current Month</option>
              <option value="remaining">Remaining Tasks Only</option>
              <option value="completed">Completed Tasks Only</option>
            </select>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-gray-50 px-3 py-2 flex items-center justify-between border-t border-gray-200">
          <Button
            variant="outline"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            onClick={handleExport}
          >
            <Download />
            Export
          </Button>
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
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Layers className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Baseline Comparison</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-indigo-700 p-2 rounded-lg transition">
            <X className="w-4 h-4" />
          </button>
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

// ============================================================================
// 7-12. REMAINING MODALS (Simplified versions for file size)
// ============================================================================

// 7. Critical Path View Modal
export function CriticalPathModal({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Critical Path Analysis</h2>
          <button onClick={onClose} className="text-gray-900 hover:bg-red-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-3">
          <p className="text-gray-600">Critical path visualization and analysis will be displayed here.</p>
        </div>
        <div className="bg-gray-50 px-3 py-2 border-t flex justify-end">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}

// 8. Add Task Link Modal
export function AddTaskLinkModal({ isOpen, onClose, onAdd }: { isOpen: boolean; onClose: () => void; onAdd: (link: any) => void }) {
  const [fromTask, setFromTask] = useState('')
  const [toTask, setToTask] = useState('')
  const [linkType, setLinkType] = useState('finish-to-start')

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Add Task Link</h2>
          <button onClick={onClose} className="text-gray-900 hover:bg-teal-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">From Task</label>
            <select value={fromTask} onChange={(e) => setFromTask(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="">Select task...</option>
              <option value="1">Site Survey & Planning</option>
              <option value="2">Equipment Procurement</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">To Task</label>
            <select value={toTask} onChange={(e) => setToTask(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="">Select task...</option>
              <option value="3">Material Procurement</option>
              <option value="4">Quality Inspection</option>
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

// 9. Edit Task Duration Modal
export function EditDurationModal({ isOpen, onClose, task, onUpdate }: { isOpen: boolean; onClose: () => void; task: any; onUpdate: (duration: any) => void }) {
  const [duration, setDuration] = useState(task?.duration || '10')
  const [startDate, setStartDate] = useState(task?.startDate || '')
  const [endDate, setEndDate] = useState(task?.endDate || '')

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Edit Task Duration</h2>
          <button onClick={onClose} className="text-gray-900 hover:bg-yellow-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Duration (days)</label>
            <input type="number" value={duration} onChange={(e) => setDuration(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Start Date</label>
              <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">End Date</label>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </div>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onUpdate({ duration, startDate, endDate })}>
            Update Duration
          </Button>
        </div>
      </div>
    </div>
  )
}

// 10. Reschedule Tasks Modal
export function RescheduleModal({ isOpen, onClose, onReschedule }: { isOpen: boolean; onClose: () => void; onReschedule: (options: any) => void }) {
  const [rescheduleFrom, setRescheduleFrom] = useState('')
  const [shiftDays, setShiftDays] = useState('0')
  const [updateDependents, setUpdateDependents] = useState(true)

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Reschedule Tasks</h2>
          <button onClick={onClose} className="text-gray-900 hover:bg-purple-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Reschedule From Date</label>
            <input type="date" value={rescheduleFrom} onChange={(e) => setRescheduleFrom(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Shift By (days)</label>
            <input type="number" value={shiftDays} onChange={(e) => setShiftDays(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={updateDependents} onChange={(e) => setUpdateDependents(e.target.checked)} className="rounded" />
            <span className="text-sm text-gray-700">Update dependent tasks automatically</span>
          </label>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onReschedule({ rescheduleFrom, shiftDays, updateDependents })}>
            Reschedule
          </Button>
        </div>
      </div>
    </div>
  )
}

// 11. Print Setup Modal
export function PrintSetupModal({ isOpen, onClose, onPrint }: { isOpen: boolean; onClose: () => void; onPrint: (options: any) => void }) {
  const [pageSize, setPageSize] = useState('A4')
  const [orientation, setOrientation] = useState('landscape')
  const [includeHeader, setIncludeHeader] = useState(true)
  const [includeFooter, setIncludeFooter] = useState(true)

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="bg-gray-600 p-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-white">Print Setup</h2>
          <button onClick={onClose} className="text-white hover:bg-gray-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Page Size</label>
              <select value={pageSize} onChange={(e) => setPageSize(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                <option value="A4">A4</option>
                <option value="A3">A3</option>
                <option value="Letter">Letter</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Orientation</label>
              <select value={orientation} onChange={(e) => setOrientation(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                <option value="landscape">Landscape</option>
                <option value="portrait">Portrait</option>
              </select>
            </div>
          </div>
          <div className="space-y-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeHeader} onChange={(e) => setIncludeHeader(e.target.checked)} className="rounded" />
              <span className="text-sm text-gray-700">Include header</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeFooter} onChange={(e) => setIncludeFooter(e.target.checked)} className="rounded" />
              <span className="text-sm text-gray-700">Include footer</span>
            </label>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="outline" onClick={() => onPrint({ pageSize, orientation, includeHeader, includeFooter })}>
            <Printer />
            Print
          </Button>
        </div>
      </div>
    </div>
  )
}

// 12. Timeline Templates Modal
export function TimelineTemplatesModal({ isOpen, onClose, onApply }: { isOpen: boolean; onClose: () => void; onApply: (template: any) => void }) {
  const [selectedTemplate, setSelectedTemplate] = useState('')

  const templates = [
    { id: 'commercial-kitchen', name: 'Commercial Kitchen Standard', duration: '90 days', tasks: 25 },
    { id: 'cold-room', name: 'Cold Room Installation', duration: '60 days', tasks: 18 },
    { id: 'switchgear', name: 'Switchgear Manufacturing', duration: '45 days', tasks: 15 },
  ]

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Timeline Templates</h2>
          <button onClick={onClose} className="text-gray-900 hover:bg-pink-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 space-y-2">
          {templates.map((template) => (
            <label key={template.id} className={`block p-3 border-2 rounded-lg cursor-pointer ${selectedTemplate === template.id ? 'border-pink-500 bg-pink-50' : 'border-gray-200'}`}>
              <input type="radio" name="template" value={template.id} checked={selectedTemplate === template.id} onChange={(e) => setSelectedTemplate(e.target.value)} className="sr-only" />
              <div className="flex justify-between">
                <div>
                  <p className="font-semibold text-gray-900">{template.name}</p>
                  <p className="text-sm text-gray-600">{template.duration} • {template.tasks} tasks</p>
                </div>
                {selectedTemplate === template.id && <CheckCircle className="w-4 h-4 text-pink-600" />}
              </div>
            </label>
          ))}
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onApply(selectedTemplate)} disabled={!selectedTemplate}>
            Apply Template
          </Button>
        </div>
      </div>
    </div>
  )
}
