'use client'

import { Button } from '@/components/ui/button';
import React, { useEffect, useState } from 'react'
import RecordAttachments from '@/components/procurement/RecordAttachments'
import { AttachmentsService, type Attachment } from '@/services/attachments.service'

const DELIVERABLE_ENTITY = 'pm-deliverable'
import {
  X,
  Plus,
  Edit,
  Upload,
  History,
  CheckSquare,
  Link2,
  ClipboardCheck,
  Calendar,
  Users,
  FileText,
  Download,
  GitBranch,
  Save,
  CheckCircle,
  AlertCircle,
  Clock,
  Eye,
  Trash2,
} from 'lucide-react'
import { EmployeeOptions } from '@/components/ui/EmployeeOptions';

// ============================================================================
// 1. CREATE DELIVERABLE MODAL
// ============================================================================

interface CreateDeliverableModalProps {
  isOpen: boolean
  onClose: () => void
  onCreate: (deliverable: any) => void
}

export function CreateDeliverableModal({ isOpen, onClose, onCreate }: CreateDeliverableModalProps) {
  const [deliverableName, setDeliverableName] = useState('')
  const [deliverableNumber, setDeliverableNumber] = useState('')
  const [type, setType] = useState('Equipment')
  const [description, setDescription] = useState('')
  const [assignedTo, setAssignedTo] = useState('')
  const [plannedDate, setPlannedDate] = useState('')
  const [quantity, setQuantity] = useState('')
  const [unit, setUnit] = useState('Units')
  const [linkedTasks, setLinkedTasks] = useState<string[]>([])
  const [attachments, setAttachments] = useState<File[]>([])

  const deliverableTypes = ['Equipment', 'Installation', 'Documentation', 'Training', 'Service']
  const units = ['Units', 'Phase', 'Set', 'Items', 'Panels', 'Staff', 'Project', 'Documents']

  const handleCreate = () => {
    const deliverable = {
      deliverableName,
      deliverableNumber,
      type,
      description,
      assignedTo,
      plannedDate,
      quantity: parseFloat(quantity),
      unit,
      linkedTasks,
      attachments,
    }
    onCreate(deliverable)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Plus className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Create Deliverable</h2>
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
                Deliverable Number *
              </label>
              <input
                type="text"
                value={deliverableNumber}
                onChange={(e) => setDeliverableNumber(e.target.value)}
                placeholder="e.g., DEL-001"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                required
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Type *
              </label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                {deliverableTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Deliverable Name *
            </label>
            <input
              type="text"
              value={deliverableName}
              onChange={(e) => setDeliverableName(e.target.value)}
              placeholder="Enter deliverable name"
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
              placeholder="Describe the deliverable..."
              rows={3}
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Quantity *
              </label>
              <input
                type="number"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="0"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Unit *
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                {units.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Planned Date *
              </label>
              <input
                type="date"
                value={plannedDate}
                onChange={(e) => setPlannedDate(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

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
            onClick={handleCreate}
            disabled={!deliverableName || !deliverableNumber || !assignedTo}
          >
            <Plus />
            Create Deliverable
          </Button>
        </div>
      </div>
    </div>
  )
}

// ============================================================================
// 2-12. STREAMLINED MODALS FOR FILE SIZE MANAGEMENT
// ============================================================================

// 2. Edit Deliverable Modal
export function EditDeliverableModal({ isOpen, onClose, deliverable, onUpdate }: any) {
  const [status, setStatus] = useState(deliverable?.status || 'Not Started')
  const [progress, setProgress] = useState(deliverable?.progress || 0)

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Edit className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Edit Deliverable</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-green-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="Not Started">Not Started</option>
              <option value="In Progress">In Progress</option>
              <option value="Completed">Completed</option>
              <option value="Delayed">Delayed</option>
              <option value="On Hold">On Hold</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Progress (%)</label>
            <input type="range" min="0" max="100" value={progress} onChange={(e) => setProgress(parseInt(e.target.value))} className="w-full" />
            <div className="text-center text-xl font-semibold text-green-600">{progress}%</div>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onUpdate({ status, progress })}>Update</Button>
        </div>
      </div>
    </div>
  )
}

// 3. Upload Document Modal: files stored against the deliverable (attachments API)
export function UploadDocumentModal({ isOpen, onClose, deliverable }: any) {
  if (!isOpen || !deliverable?.id) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Upload className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Documents, {deliverable.name ?? deliverable.title ?? 'deliverable'}</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-purple-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3">
          <RecordAttachments
            entityType={DELIVERABLE_ENTITY}
            entityId={String(deliverable.id)}
            hint="Specifications, drawings, certificates, reports"
          />
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end border-t">
          <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  )
}

// 4. Version History Modal: every file uploaded to the deliverable, newest first
export function VersionHistoryModal({ isOpen, onClose, deliverable }: any) {
  const [files, setFiles] = useState<Attachment[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen || !deliverable?.id) return
    setFiles(null)
    setError(null)
    AttachmentsService.list(DELIVERABLE_ENTITY, String(deliverable.id))
      .then((rows) => setFiles([...rows].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))))
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load documents'))
  }, [isOpen, deliverable?.id])

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <History className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Document History</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-indigo-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3">
          {error && <p className="text-sm text-red-600">{error}</p>}
          {!error && files === null && <p className="text-sm text-gray-500">Loading…</p>}
          {files && files.length === 0 && <p className="text-sm text-gray-500">No documents uploaded for this deliverable yet.</p>}
          <div className="space-y-2">
            {(files ?? []).map((f, index) => (
              <div key={f.id} className="border border-gray-200 rounded-lg p-3 flex justify-between items-start">
                <div>
                  <p className="font-semibold text-gray-900">
                    {f.fileName}
                    {index === 0 && <span className="ml-2 text-xs text-green-700 bg-green-50 px-2 py-0.5 rounded">Latest</span>}
                  </p>
                  <a href={AttachmentsService.downloadUrl(f.id)} className="text-sm text-indigo-600 hover:underline">Download</a>
                </div>
                <div className="text-right text-sm text-gray-500">
                  <p>{f.uploadedBy || '—'}</p>
                  <p>{f.createdAt.slice(0, 10)}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end border-t">
          <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  )
}

// 5. Review/Approval Modal
export function ReviewApprovalModal({ isOpen, onClose, deliverable, onSubmit }: any) {
  const [action, setAction] = useState('approve')
  const [comments, setComments] = useState('')

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <CheckSquare className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Review & Approve</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-orange-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Action</label>
            <div className="flex gap-2">
              <label className="flex items-center gap-2">
                <input type="radio" name="action" value="approve" checked={action === 'approve'} onChange={(e) => setAction(e.target.value)} />
                <span className="text-sm">Approve</span>
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="action" value="reject" checked={action === 'reject'} onChange={(e) => setAction(e.target.value)} />
                <span className="text-sm">Reject</span>
              </label>
              <label className="flex items-center gap-2">
                <input type="radio" name="action" value="request_changes" checked={action === 'request_changes'} onChange={(e) => setAction(e.target.value)} />
                <span className="text-sm">Request Changes</span>
              </label>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Comments</label>
            <textarea value={comments} onChange={(e) => setComments(e.target.value)} rows={4} placeholder="Add your review comments..." className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm" />
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSubmit({ action, comments })}>Submit Review</Button>
        </div>
      </div>
    </div>
  )
}

// 6. Link to Tasks Modal
export function LinkToTasksModal({ isOpen, onClose, deliverable, onLink }: any) {
  const [selectedTasks, setSelectedTasks] = useState<string[]>(deliverable?.dependencies ?? [])

  // Whatever is linked already stays on the list, so saving does not drop it.
  const availableTasks = [
    ...new Set([
      'Site Survey & Planning',
      'Equipment Procurement',
      'Installation',
      'Testing',
      'Commissioning',
      ...((deliverable?.dependencies ?? []) as string[]),
    ]),
  ]

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <Link2 className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Link to Tasks</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-teal-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3">
          <div className="space-y-2">
            {availableTasks.map((task) => (
              <label key={task} className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded cursor-pointer">
                <input
                  type="checkbox"
                  className="rounded"
                  checked={selectedTasks.includes(task)}
                  onChange={(e) => setSelectedTasks((t) => (e.target.checked ? [...t, task] : t.filter((x) => x !== task)))}
                />
                <span className="text-sm">{task}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onLink(selectedTasks)}>Link Tasks</Button>
        </div>
      </div>
    </div>
  )
}

// 7. Quality Checklist Modal
export function QualityChecklistModal({ isOpen, onClose, deliverable, onSave }: any) {
  const [checked, setChecked] = useState<string[]>(deliverable?.qualityChecks ?? [])
  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <ClipboardCheck className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Quality Checklist</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-pink-700 p-2 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-3">
          <p className="text-sm text-gray-600 mb-2">Complete the quality checklist for this deliverable</p>
          <div className="space-y-3">
            {['Specifications met', 'Documentation complete', 'Testing passed', 'Approval received'].map((item, index) => (
              <label key={index} className="flex items-center gap-2 p-3 border rounded-lg hover:bg-gray-50 cursor-pointer">
                <input
                  type="checkbox"
                  className="rounded"
                  checked={checked.includes(item)}
                  onChange={(e) => setChecked((c) => (e.target.checked ? [...c, item] : c.filter((x) => x !== item)))}
                />
                <span className="text-sm">{item}</span>
              </label>
            ))}
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSave({ qualityChecks: checked })}>Save Checklist</Button>
        </div>
      </div>
    </div>
  )
}

// 8-12. Remaining Modals (Simplified)
export function DeliverableTimelineModal({ isOpen, onClose, deliverable }: any) {
  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Deliverable Timeline</h2>
          <button onClick={onClose} className="text-gray-900 hover:bg-yellow-700 p-2 rounded-lg"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-3"><p className="text-gray-600">Timeline visualization for deliverable milestones</p></div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end border-t">
          <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  )
}

export function StakeholderSignOffModal({ isOpen, onClose, deliverable, onSubmit }: any) {
  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Stakeholder Sign-off</h2>
          <button onClick={onClose} className="text-gray-900 hover:bg-red-700 p-2 rounded-lg"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-3"><p className="text-gray-600">Request and track stakeholder sign-offs</p></div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" onClick={onSubmit}>Request Sign-off</Button>
        </div>
      </div>
    </div>
  )
}

export function DeliverableTemplatesModal({ isOpen, onClose, onSelect }: any) {
  const templates = [
    { id: 'equipment', name: 'Equipment Delivery Template', items: 12 },
    { id: 'installation', name: 'Installation Template', items: 8 },
    { id: 'documentation', name: 'Documentation Template', items: 15 },
  ]

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold text-gray-900">Deliverable Templates</h2>
          <button onClick={onClose} className="text-gray-900 hover:bg-cyan-700 p-2 rounded-lg"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-3 space-y-2">
          {templates.map((t) => (
            <div key={t.id} className="border rounded-lg p-3 hover:bg-gray-50 cursor-pointer">
              <p className="font-semibold">{t.name}</p>
              <p className="text-sm text-gray-600">{t.items} checklist items</p>
            </div>
          ))}
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-end border-t">
          <Button variant="outline" onClick={onClose}>Close</Button>
        </div>
      </div>
    </div>
  )
}

export function ExportDeliverablesModal({ isOpen, onClose, onExport }: any) {
  const [format, setFormat] = useState('excel')

  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-2xl w-full">
        <div className="bg-gray-600 p-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Download className="w-4 h-4 text-white" />
            <h2 className="text-base font-semibold text-white">Export Deliverables</h2>
          </div>
          <button onClick={onClose} className="text-white hover:bg-gray-700 p-2 rounded-lg"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-3 space-y-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Format</label>
            <select value={format} onChange={(e) => setFormat(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="excel">Excel</option>
              <option value="pdf">PDF</option>
              <option value="csv">CSV</option>
            </select>
          </div>
        </div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="outline" onClick={() => onExport(format)}>
            <Download />
            Export
          </Button>
        </div>
      </div>
    </div>
  )
}

export function DeliverableDependenciesModal({ isOpen, onClose, deliverable, onUpdate }: any) {
  if (!isOpen) return null
  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-3xl w-full">
        <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <GitBranch className="w-4 h-4 text-gray-900" />
            <h2 className="text-base font-semibold text-gray-900">Deliverable Dependencies</h2>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-violet-700 p-2 rounded-lg"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-3"><p className="text-gray-600">Manage dependencies between deliverables</p></div>
        <div className="bg-gray-50 px-3 py-2 flex justify-between border-t">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={onUpdate}>Save Dependencies</Button>
        </div>
      </div>
    </div>
  )
}
