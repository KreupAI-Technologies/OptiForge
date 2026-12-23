'use client'

import { Button } from '@/components/ui/button';
import React, { useState } from 'react'
import {
  X,
  Plus,
  Edit,
  Move,
  GitBranch,
  Eye,
  Users,
  TrendingUp,
  Download,
  Upload,
  Save,
  CheckCircle,
  AlertCircle,
  Calendar,
  DollarSign,
  Clock,
  ChevronDown,
  ChevronRight,
  Trash2,
  Copy,
} from 'lucide-react'
import { EmployeeOptions } from '@/components/ui/EmployeeOptions';

// ============================================================================
// 1. ADD WORK PACKAGE MODAL
// ============================================================================

interface AddWorkPackageModalProps {
  isOpen: boolean
  onClose: () => void
  parentNode?: any
  onAdd: (workPackage: any) => void
}

export function AddWorkPackageModal({ isOpen, onClose, parentNode, onAdd }: AddWorkPackageModalProps) {
  const [packageName, setPackageName] = useState('')
  const [packageCode, setPackageCode] = useState('')
  const [packageType, setPackageType] = useState('Activity')
  const [assignedTo, setAssignedTo] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [estimatedHours, setEstimatedHours] = useState('')
  const [budget, setBudget] = useState('')
  const [description, setDescription] = useState('')
  const [deliverables, setDeliverables] = useState('')

  const handleAdd = () => {
    const workPackage = {
      name: packageName,
      code: packageCode,
      type: packageType,
      assignedTo,
      startDate,
      endDate,
      estimatedHours: parseFloat(estimatedHours),
      budget: parseFloat(budget),
      description,
      deliverables,
      parent: parentNode?.id || null,
    }
    onAdd(workPackage)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Plus className="w-4 h-4 text-gray-900" />
            <div>
              <h2 className="text-base font-semibold text-gray-900">Add Work Package</h2>
              {parentNode && (
                <p className="text-gray-600 text-sm mt-1">Under: {parentNode.name}</p>
              )}
            </div>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-blue-700 p-2 rounded-lg transition">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Basic Info */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                WBS Code *
              </label>
              <input
                type="text"
                value={packageCode}
                onChange={(e) => setPackageCode(e.target.value)}
                placeholder="e.g., 1.2.3"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Package Type *
              </label>
              <select
                value={packageType}
                onChange={(e) => setPackageType(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="Phase">Phase</option>
                <option value="Activity">Activity</option>
                <option value="Task">Task</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Work Package Name *
            </label>
            <input
              type="text"
              value={packageName}
              onChange={(e) => setPackageName(e.target.value)}
              placeholder="Enter work package name"
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Description
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the work package scope and objectives..."
              rows={3}
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          {/* Assignment & Schedule */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Assigned To *
              </label>
              <select
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="">Select team member...</option>
                <EmployeeOptions value={assignedTo} />
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Estimated Hours *
              </label>
              <input
                type="number"
                value={estimatedHours}
                onChange={(e) => setEstimatedHours(e.target.value)}
                placeholder="0"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Start Date *
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                End Date *
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

          {/* Budget */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Budget (₹) *
            </label>
            <input
              type="number"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="0"
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          {/* Deliverables */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Expected Deliverables
            </label>
            <textarea
              value={deliverables}
              onChange={(e) => setDeliverables(e.target.value)}
              placeholder="List the expected deliverables for this work package..."
              rows={2}
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            />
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
            onClick={handleAdd}
            disabled={!packageName || !packageCode || !assignedTo}
          >
            <Plus />
            Add Work Package
          </Button>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// 2-10. SIMPLIFIED MODALS FOR FILE SIZE MANAGEMENT
// ============================================================================

// 2. Edit WBS Item Modal
export function EditWBSItemModal({ isOpen, onClose, item, onUpdate }: any) {
  const [name, setName] = useState(item?.name || '')
  const [status, setStatus] = useState(item?.status || 'Not Started')
  const [progress, setProgress] = useState(item?.progress || 0)

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Edit className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Edit Work Package</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-green-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Name</label>
            <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                <option value="Not Started">Not Started</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="On Hold">On Hold</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Progress (%)</label>
              <input type="number" value={progress} onChange={(e) => setProgress(parseInt(e.target.value))} min="0" max="100" className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
            </div>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onUpdate({ name, status, progress })}>Update</Button>
        </div>
      </div>
    </div>
  )
}

// 3. Move WBS Item Modal
export function MoveWBSItemModal({ isOpen, onClose, item, onMove, nodes = [] }: any) {
  const [targetParent, setTargetParent] = useState('')

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Move className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Move Work Package</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-purple-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3">
          <p className="text-sm text-gray-600 mb-2">Moving: <span className="font-medium">{item?.name}</span></p>
          <label className="block text-sm font-medium text-gray-700 mb-2">New Parent</label>
          <select value={targetParent} onChange={(e) => setTargetParent(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
            <option value="">Select parent...</option>
            <option value="root">— Top level —</option>
            {(nodes as Array<{ id: string; code: string; name: string }>)
              .filter((n) => n.id !== item?.id)
              .map((n) => (
                <option key={n.id} value={n.id}>{n.code} - {n.name}</option>
              ))}
          </select>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onMove(targetParent)} disabled={!targetParent}>Move</Button>
        </div>
      </div>
    </div>
  )
}

// 4. Decompose Task Modal
export function DecomposeTaskModal({ isOpen, onClose, task, onDecompose }: any) {
  const [subtasks, setSubtasks] = useState([{ name: '', hours: '' }])

  const addSubtask = () => {
    setSubtasks([...subtasks, { name: '', hours: '' }])
  }

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <GitBranch className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Decompose into Subtasks</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-orange-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 space-y-2">
          <p className="text-sm text-gray-600">Breaking down: <span className="font-medium">{task?.name}</span></p>
          {subtasks.map((subtask, index) => (
            <div key={index} className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <input type="text" placeholder="Subtask name" value={subtask.name} onChange={(e) => {
                  const newSubtasks = [...subtasks]
                  newSubtasks[index].name = e.target.value
                  setSubtasks(newSubtasks)
                }} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <input type="number" placeholder="Hours" value={subtask.hours} onChange={(e) => {
                  const newSubtasks = [...subtasks]
                  newSubtasks[index].hours = e.target.value
                  setSubtasks(newSubtasks)
                }} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
            </div>
          ))}
          <button onClick={addSubtask} className="text-sm text-orange-600 hover:text-orange-700">+ Add Subtask</button>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onDecompose(subtasks)}>Create Subtasks</Button>
        </div>
      </div>
    </div>
  )
}

// 5. WBS Details Modal
export function WBSDetailsModal({ isOpen, onClose, item }: any) {
  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-hidden flex flex-col">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Eye className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Work Package Details</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-indigo-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <p className="text-sm text-gray-600">WBS Code</p>
              <p className="font-semibold text-gray-900">{item?.code}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Type</p>
              <p className="font-semibold text-gray-900">{item?.type}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Status</p>
              <span className="inline-flex px-2 py-1 rounded text-sm bg-blue-100 text-blue-700">{item?.status}</span>
            </div>
            <div>
              <p className="text-sm text-gray-600">Progress</p>
              <p className="font-semibold text-gray-900">{item?.progress}%</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Estimated Hours</p>
              <p className="font-semibold text-gray-900">{item?.estimatedHours}h</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Actual Hours</p>
              <p className="font-semibold text-gray-900">{item?.actualHours}h</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Budget</p>
              <p className="font-semibold text-gray-900">₹{item?.budget?.toLocaleString()}</p>
            </div>
            <div>
              <p className="text-sm text-gray-600">Actual Cost</p>
              <p className="font-semibold text-gray-900">₹{item?.actualCost?.toLocaleString()}</p>
            </div>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end border-t">
          <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  )
}

// 6. Assign Resources Modal
export function AssignResourcesModal({ isOpen, onClose, item, onAssign, people = [] }: any) {
  const current: string[] = String(item?.assignedTo ?? '').split(',').map((s: string) => s.trim()).filter(Boolean)
  const [selectedResources, setSelectedResources] = useState<string[]>(current)
  const [extra, setExtra] = useState('')

  const resources: string[] = Array.from(new Set([...(people as string[]), ...current, ...selectedResources]))

  const toggleResource = (resource: string) => {
    if (selectedResources.includes(resource)) {
      setSelectedResources(selectedResources.filter(r => r !== resource))
    } else {
      setSelectedResources([...selectedResources, resource])
    }
  }

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Users className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Assign Resources</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-teal-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3">
          <p className="text-sm text-gray-600 mb-2">Assigning to: <span className="font-medium">{item?.name}</span></p>
          <div className="space-y-2">
            {resources.map((resource) => (
              <label key={resource} className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded cursor-pointer">
                <input type="checkbox" checked={selectedResources.includes(resource)} onChange={() => toggleResource(resource)} className="rounded" />
                <span className="text-sm">{resource}</span>
              </label>
            ))}
          </div>
          <div className="flex gap-2 mt-3">
            <input value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Another person or team" className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm" />
            <Button
              variant="outline"
              type="button"
              onClick={() => { if (extra.trim()) { setSelectedResources([...selectedResources, extra.trim()]); setExtra('') } }}
            >
              Add
            </Button>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onAssign(selectedResources)}>Assign</Button>
        </div>
      </div>
    </div>
  )
}

// 7. Track Progress Modal
export function TrackProgressModal({ isOpen, onClose, item, onUpdate }: any) {
  const [progress, setProgress] = useState(item?.progress || 0)
  const [actualHours, setActualHours] = useState(item?.actualHours || 0)
  const [notes, setNotes] = useState('')

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <TrendingUp className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Track Progress</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-yellow-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Progress (%)</label>
            <input type="range" min="0" max="100" value={progress} onChange={(e) => setProgress(parseInt(e.target.value))} className="w-full" />
            <div className="text-center font-semibold text-xl text-yellow-600">{progress}%</div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Actual Hours Spent</label>
            <input type="number" value={actualHours} onChange={(e) => setActualHours(parseFloat(e.target.value))} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Progress Notes</label>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm" />
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onUpdate({ progress, actualHours, notes })}>Update Progress</Button>
        </div>
      </div>
    </div>
  )
}

// 8. WBS Dependencies Modal
export function WBSDependenciesModal({ isOpen, onClose, item, onUpdate, nodes = [] }: any) {
  const [dependencies, setDependencies] = useState<string[]>(item?.dependencies ?? [])
  const toggle = (id: string) =>
    setDependencies(dependencies.includes(id) ? dependencies.filter((d) => d !== id) : [...dependencies, id])

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <GitBranch className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Manage Dependencies</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-pink-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3">
          <p className="text-sm text-gray-600 mb-2">Setting dependencies for: <span className="font-medium">{item?.name}</span></p>
          <p className="text-xs text-gray-500 mb-2">This work package starts after the checked ones finish.</p>
          <div className="max-h-72 overflow-y-auto space-y-1">
            {(nodes as Array<{ id: string; code: string; name: string }>)
              .filter((n) => n.id !== item?.id)
              .map((n) => (
                <label key={n.id} className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded cursor-pointer">
                  <input type="checkbox" checked={dependencies.includes(n.id)} onChange={() => toggle(n.id)} className="rounded" />
                  <span className="text-sm font-mono text-gray-500">{n.code}</span>
                  <span className="text-sm">{n.name}</span>
                </label>
              ))}
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onUpdate(dependencies)}>Save Dependencies</Button>
        </div>
      </div>
    </div>
  )
}

// 9. Export WBS Modal
export function ExportWBSModal({ isOpen, onClose, onExport }: any) {
  const [format, setFormat] = useState('excel')
  const [includeChildren, setIncludeChildren] = useState(true)
  const [includeMetrics, setIncludeMetrics] = useState(true)

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="bg-gray-600 p-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Download className="w-4 h-4 text-white" />
            <h2 className="text-base font-semibold text-white">Export WBS</h2>
          </div>
          <button onClick={onClose} className="text-white hover:bg-gray-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Format</label>
            <select value={format} onChange={(e) => setFormat(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="excel">Excel (.xlsx)</option>
              <option value="pdf">PDF</option>
              <option value="csv">CSV</option>
            </select>
          </div>
          <div className="space-y-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeChildren} onChange={(e) => setIncludeChildren(e.target.checked)} className="rounded" />
              <span className="text-sm">Include all child packages</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeMetrics} onChange={(e) => setIncludeMetrics(e.target.checked)} className="rounded" />
              <span className="text-sm">Include hours and budget metrics</span>
            </label>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="outline" onClick={() => onExport({ format, includeChildren, includeMetrics })}>
            <Download />
            Export
          </Button>
        </div>
      </div>
    </div>
  )
}

// 10. Import WBS Template Modal
export function ImportWBSTemplateModal({ isOpen, onClose, onImport, templates = [] }: any) {
  const [selectedTemplate, setSelectedTemplate] = useState('')

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Upload className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Import WBS Template</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-red-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 space-y-2">
          {(templates as Array<{ id: string; name: string; packages: number }>).map((template) => (
            <label key={template.id} className={`block p-3 border-2 rounded-lg cursor-pointer ${selectedTemplate === template.id ? 'border-red-500 bg-red-50' : 'border-gray-200'}`}>
              <input type="radio" name="template" value={template.id} checked={selectedTemplate === template.id} onChange={(e) => setSelectedTemplate(e.target.value)} className="sr-only" />
              <div className="flex justify-between">
                <div>
                  <p className="font-semibold text-gray-900">{template.name}</p>
                  <p className="text-sm text-gray-600">{template.packages} work packages</p>
                </div>
                {selectedTemplate === template.id && <CheckCircle className="w-4 h-4 text-red-600" />}
              </div>
            </label>
          ))}
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" onClick={() => onImport(selectedTemplate)} disabled={!selectedTemplate}>
            <Upload />
            Import Template
          </Button>
        </div>
      </div>
    </div>
  )
}
