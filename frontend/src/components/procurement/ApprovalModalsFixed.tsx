'use client'

import { cn } from '@/lib/utils';
import { Button, cardLink } from '@/components/ui/button';
import { useEffect, useState } from 'react'
import { userManagementService } from '@/services/user-management.service'
import {
  X,
  ThumbsUp,
  ThumbsDown,
  RotateCcw,
  Send,
  UserCheck,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  FileText,
  User,
  Calendar,
  Download,
} from 'lucide-react';
import { exportToCsv } from '@/lib/export'

// ==================== TYPES ====================

export interface ApprovalData {
  id?: string
  documentType?: string
  documentNumber?: string
  title?: string
  requestedBy?: string
  requestedDate?: string
  amount?: number
  currency?: string
  priority?: string
  status?: string
  currentApprover?: string
  approvalLevel?: number
  totalLevels?: number
  dueDate?: string
  department?: string
  vendor?: string
  justification?: string
  attachments?: number
  comments?: number
  approvalHistory?: Array<{
    approver: string
    action: string
    date: string
    comments?: string
    level: number
  }>
  nextApprovers?: string[]
  slaStatus?: string
}

interface ApprovalModalProps {
  isOpen: boolean
  onClose: () => void
  approval?: ApprovalData
  onSubmit?: (data: any) => void
  onApprove?: (data: any) => void
  onReject?: (data: any) => void
  onDelegate?: (data: any) => void
  onReturn?: (data: any) => void
  request?: ApprovalData
}

interface BulkActionsModalProps {
  isOpen: boolean
  onClose: () => void
  selectedCount: number
  /** Runs the action on every selected request; resolves with how many failed. */
  onExecute: (action: 'approve' | 'reject', comments: string) => Promise<{ failed: number; firstError?: string }>
  onComplete: () => void
}

interface ExportModalProps {
  isOpen: boolean
  onClose: () => void
  rows?: ApprovalData[]
}

// ==================== APPROVE MODAL ====================

export function ApproveModal({ isOpen, onClose, request, onApprove }: ApprovalModalProps) {
  const [comments, setComments] = useState('')
  const [notifyNext, setNotifyNext] = useState(true)
  const [addConditions, setAddConditions] = useState(false)
  const [conditions, setConditions] = useState('')
  const [attachFiles, setAttachFiles] = useState(false)

  if (!isOpen) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onApprove?.({
      action: 'approved',
      comments,
      notifyNext,
      conditions: addConditions ? conditions : null,
      timestamp: new Date().toISOString()
    })
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold">Approve Request</h2>
              <p className="text-gray-600 text-sm">{request?.documentNumber} - {request?.title}</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="p-3 space-y-3">
          {/* Request Summary */}
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-green-900 mb-2 flex items-center gap-2">
              Request Summary
            </h3>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <span className="text-gray-600">Document:</span>
                <p className="font-medium text-gray-900">{request?.documentNumber}</p>
              </div>
              <div>
                <span className="text-gray-600">Requested By:</span>
                <p className="font-medium text-gray-900">{request?.requestedBy}</p>
              </div>
              <div>
                <span className="text-gray-600">Amount:</span>
                <p className="font-medium text-gray-900">{request?.currency} {request?.amount?.toLocaleString()}</p>
              </div>
              <div>
                <span className="text-gray-600">Department:</span>
                <p className="font-medium text-gray-900">{request?.department}</p>
              </div>
              <div className="col-span-2">
                <span className="text-gray-600">Justification:</span>
                <p className="font-medium text-gray-900">{request?.justification}</p>
              </div>
            </div>
          </div>

          {/* Approval Level Progress */}
          <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-blue-900">Approval Progress</span>
              <span className="text-sm text-blue-700">Level {request?.approvalLevel} of {request?.totalLevels}</span>
            </div>
            <div className="w-full bg-blue-200 rounded-full h-3">
              <div
                className="bg-primary-600 h-3 rounded-full"
                style={{ width: `${((request?.approvalLevel || 1) / (request?.totalLevels || 1)) * 100}%` }}
              />
            </div>
            {request?.nextApprovers && (request.nextApprovers ?? []).length > 0 && (
              <p className="text-sm text-blue-700 mt-2">
                Next Approver: <span className="font-medium">{(request.nextApprovers ?? []).join(', ')}</span>
              </p>
            )}
          </div>

          {/* Comments */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Approval Comments <span className="text-red-500">*</span>
            </label>
            <textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={4}
              required
              className="py-1.5 w-full resize-none rounded border border-gray-300 px-2 text-sm"
              placeholder="Enter your approval comments and any recommendations..."
            />
            <p className="text-xs text-gray-500 mt-1">Your comments will be visible to all approvers in the chain</p>
          </div>

          {/* Conditional Approval */}
          <div className="bg-gray-50 rounded-lg p-3">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={addConditions}
                onChange={(e) => setAddConditions(e.target.checked)}
                className="w-4 h-4 text-green-600 rounded"
              />
              <div className="flex-1">
                <span className="text-sm font-medium text-gray-900">Add Conditions to Approval</span>
                <p className="text-xs text-gray-500">Specify conditions that must be met for this approval</p>
              </div>
            </label>
            {addConditions && (
              <textarea
                value={conditions}
                onChange={(e) => setConditions(e.target.value)}
                rows={3}
                className="py-1.5 w-full mt-3 rounded border border-gray-300 px-2 text-sm"
                placeholder="E.g., Approval valid only if final price is within 5% of quote..."
              />
            )}
          </div>

          {/* Options */}
          <div className="space-y-3">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyNext}
                onChange={(e) => setNotifyNext(e.target.checked)}
                className="w-4 h-4 text-green-600 rounded"
              />
              <div>
                <span className="text-sm font-medium text-gray-900">Notify next approver</span>
                <p className="text-xs text-gray-500">Send email notification to the next approver in the chain</p>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={attachFiles}
                onChange={(e) => setAttachFiles(e.target.checked)}
                className="w-4 h-4 text-green-600 rounded"
              />
              <div>
                <span className="text-sm font-medium text-gray-900">Attach supporting documents</span>
                <p className="text-xs text-gray-500">Add additional files to support your approval decision</p>
              </div>
            </label>
          </div>

          {/* Impact Warning */}
          <div className="bg-green-50 border border-green-200 rounded-lg p-3 flex gap-3">
            <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h4 className="text-sm font-semibold text-green-900">Approval Impact</h4>
              <p className="text-sm text-green-700 mt-1">
                Approving this request will {request?.approvalLevel === request?.totalLevels ?
                  'finalize the approval process and allow execution' :
                  `move it to Level ${(request?.approvalLevel || 0) + 1} (${request?.nextApprovers?.[0]})`}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-3 border-t">
            <Button
              variant="outline"
              type="button"
              onClick={onClose}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="flex-1"
            >
              <ThumbsUp />
              Approve Request
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ==================== REJECT MODAL ====================

export function RejectModal({ isOpen, onClose, request, onReject }: ApprovalModalProps) {
  const [reason, setReason] = useState('')
  const [category, setCategory] = useState('')
  const [notifyRequester, setNotifyRequester] = useState(true)
  const [allowResubmission, setAllowResubmission] = useState(true)
  const [suggestions, setSuggestions] = useState('')

  if (!isOpen) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onReject?.({
      action: 'rejected',
      reason,
      category,
      notifyRequester,
      allowResubmission,
      suggestions,
      timestamp: new Date().toISOString()
    })
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold">Reject Request</h2>
              <p className="text-gray-600 text-sm">{request?.documentNumber} - {request?.title}</p>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <form onSubmit={handleSubmit} className="p-3 space-y-3">
          {/* Request Summary */}
          <div className="bg-white rounded-lg p-3 border border-gray-200">
            <h3 className="text-sm font-semibold text-red-900 mb-2 flex items-center gap-2">
              Request Summary
            </h3>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div>
                <span className="text-gray-600">Document:</span>
                <p className="font-medium text-gray-900">{request?.documentNumber}</p>
              </div>
              <div>
                <span className="text-gray-600">Requested By:</span>
                <p className="font-medium text-gray-900">{request?.requestedBy}</p>
              </div>
              <div>
                <span className="text-gray-600">Amount:</span>
                <p className="font-medium text-gray-900">{request?.currency} {request?.amount?.toLocaleString()}</p>
              </div>
              <div>
                <span className="text-gray-600">Department:</span>
                <p className="font-medium text-gray-900">{request?.department}</p>
              </div>
            </div>
          </div>

          {/* Rejection Category */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Rejection Category <span className="text-red-500">*</span>
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="">Select a category</option>
              <option value="budget">Budget Exceeded / Not Available</option>
              <option value="policy">Policy Violation</option>
              <option value="incomplete">Incomplete Information</option>
              <option value="justification">Insufficient Justification</option>
              <option value="timing">Inappropriate Timing</option>
              <option value="alternative">Better Alternative Available</option>
              <option value="vendor">Vendor Related Issues</option>
              <option value="compliance">Compliance Concerns</option>
              <option value="other">Other</option>
            </select>
          </div>

          {/* Rejection Reason */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Detailed Rejection Reason <span className="text-red-500">*</span>
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={4}
              required
              className="py-1.5 w-full resize-none rounded border border-gray-300 px-2 text-sm"
              placeholder="Provide clear and specific reasons for rejecting this request..."
            />
            <p className="text-xs text-gray-500 mt-1">Be specific to help the requester understand the decision</p>
          </div>

          {/* Suggestions for Resubmission */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Suggestions for Improvement (Optional)
            </label>
            <textarea
              value={suggestions}
              onChange={(e) => setSuggestions(e.target.value)}
              rows={3}
              className="py-1.5 w-full resize-none rounded border border-gray-300 px-2 text-sm"
              placeholder="E.g., Reduce quantity by 20%, get quotes from 3 vendors, align with Q2 budget..."
            />
            <p className="text-xs text-gray-500 mt-1">Help the requester by suggesting how to address the issues</p>
          </div>

          {/* Options */}
          <div className="space-y-3">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={notifyRequester}
                onChange={(e) => setNotifyRequester(e.target.checked)}
                className="w-4 h-4 text-red-600 rounded"
              />
              <div>
                <span className="text-sm font-medium text-gray-900">Notify requester immediately</span>
                <p className="text-xs text-gray-500">Send email notification with rejection details</p>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={allowResubmission}
                onChange={(e) => setAllowResubmission(e.target.checked)}
                className="w-4 h-4 text-red-600 rounded"
              />
              <div>
                <span className="text-sm font-medium text-gray-900">Allow resubmission</span>
                <p className="text-xs text-gray-500">Requester can modify and resubmit the request</p>
              </div>
            </label>
          </div>

          {/* Warning */}
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex gap-3">
            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h4 className="text-sm font-semibold text-red-900">Rejection Impact</h4>
              <p className="text-sm text-red-700 mt-1">
                Rejecting this request will terminate the current approval workflow.
                {allowResubmission ? ' The requester can modify and resubmit.' : ' This is a final rejection.'}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 pt-3 border-t">
            <Button
              variant="outline"
              type="button"
              onClick={onClose}
              className="flex-1"
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              type="submit"
              className="flex-1"
            >
              <ThumbsDown />
              Reject Request
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ==================== DELEGATE MODAL ====================

interface DelegateModalProps {
  isOpen: boolean
  onClose: () => void
  /** How many requests are handed over. */
  count: number
  onDelegate: (toUserId: string, reason: string) => Promise<void>
}

export function DelegateModalFixed({ isOpen, onClose, count, onDelegate }: DelegateModalProps) {
  const [people, setPeople] = useState<Array<{ id: string; name: string }>>([])
  const [delegateTo, setDelegateTo] = useState('')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    let active = true
    userManagementService
      .getAllUsers()
      .then((rows) => {
        if (!active || !Array.isArray(rows)) return
        setPeople(
          rows
            .filter((u) => String(u.status).toLowerCase() === 'active')
            .map((u) => ({ id: u.id, name: `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.email })),
        )
      })
      .catch(() => active && setError('The list of users could not be loaded.'))
    return () => {
      active = false
    }
  }, [isOpen])

  if (!isOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await onDelegate(delegateTo, reason)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The approval was not delegated.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="px-3 py-2 flex items-center justify-between border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">
            Delegate {count === 1 ? 'the selected approval' : `${count} approvals`}
          </h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>
        <form onSubmit={handleSubmit} className="p-3 space-y-3">
          <label className="block text-sm font-medium text-gray-700">
            Delegate to
            <select
              value={delegateTo}
              onChange={(e) => setDelegateTo(e.target.value)}
              required
              className="mt-1 h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="">Select a person</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Reason
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              required
              className="mt-1 py-1.5 w-full resize-none rounded border border-gray-300 px-2 text-sm"
            />
          </label>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end gap-2 border-t border-gray-200 pt-3">
            <Button variant="outline" type="button" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving || !delegateTo}>
              <UserCheck />
              {saving ? 'Delegating…' : 'Delegate'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ==================== VIEW HISTORY MODAL ====================

export function ViewHistoryModal({ isOpen, onClose, request }: ApprovalModalProps) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="px-3 py-2 border-b flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900">Approval History</h2>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <div className="p-3">
          <div className="mb-2">
            <h3 className="font-semibold text-gray-900 mb-1">{request?.title}</h3>
            <p className="text-sm text-gray-500">{request?.documentNumber}</p>
          </div>

          <div className="relative pl-6 border-l-2 border-gray-200 space-y-2">
            {request?.approvalHistory && (request.approvalHistory ?? []).map((history, index) => (
              <div key={index} className="relative">
                <div className={`absolute -left-[33px] p-2 rounded-full border-2 ${history.action === 'approved' ? 'bg-green-100 border-green-500 text-green-600' :
                  history.action === 'rejected' ? 'bg-red-100 border-red-500 text-red-600' :
                    'bg-yellow-100 border-yellow-500 text-yellow-600'
                  }`}>
                  {history.action === 'approved' ? <CheckCircle className="w-4 h-4" /> :
                    history.action === 'rejected' ? <XCircle className="w-4 h-4" /> :
                      <RotateCcw className="w-4 h-4" />}
                </div>
                <div className="bg-gray-50 rounded-lg p-3 border border-gray-100">
                  <div className="flex justify-between items-start mb-2">
                    <div>
                      <span className="font-semibold text-gray-900">{history.approver}</span>
                      <span className="text-gray-500 text-sm ml-2">Level {history.level}</span>
                    </div>
                    <span className="text-xs text-gray-500 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {history.date}
                    </span>
                  </div>
                  <div className={`text-sm font-medium mb-1 ${history.action === 'approved' ? 'text-green-700' :
                    history.action === 'rejected' ? 'text-red-700' :
                      'text-yellow-700'
                    }`}>
                    {(history.action ?? '').charAt(0).toUpperCase() + (history.action ?? '').slice(1)}
                  </div>
                  {history.comments && (
                    <p className="text-sm text-gray-600 mt-2 bg-white p-2 rounded border border-gray-200 italic">
                      "{history.comments}"
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// ==================== VIEW DETAILS MODAL ====================

export function ViewDetailsModal({ isOpen, onClose, request }: ApprovalModalProps) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 bg-white border-b px-3 py-2 flex items-center justify-between z-10">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Request Details</h2>
            <p className="text-sm text-gray-500">{request?.documentNumber}</p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X />
          </Button>
        </div>

        <div className="p-3">
          {/* Header Info */}
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2 mb-2 bg-gray-50 p-3 rounded-lg border border-gray-200">
            <div>
              <h1 className="text-xl font-semibold text-gray-900 mb-1">{request?.title}</h1>
              <div className="flex items-center gap-2 text-sm text-gray-500">
                <span className="flex items-center gap-1">
                  <Calendar className="w-4 h-4" />
                  {request?.requestedDate}
                </span>
                <span className="flex items-center gap-1">
                  <User className="w-4 h-4" />
                  {request?.requestedBy}
                </span>
              </div>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-500 mb-1">Total Amount</p>
              <p className="text-xl font-semibold text-gray-900">{request?.currency} {request?.amount?.toLocaleString()}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
            <div className="space-y-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                  General Information
                </h3>
                <div className="bg-white border rounded-lg overflow-hidden">
                  <table className="of-table">
                    <tbody>
                      <tr>
                        <td className="font-medium text-gray-600 bg-gray-50 w-1/3">Department</td>
                        <td>{request?.department}</td>
                      </tr>
                      <tr>
                        <td className="font-medium text-gray-600 bg-gray-50">Document Type</td>
                        <td className="capitalize">{request?.documentType?.replace('_', ' ')}</td>
                      </tr>
                      <tr>
                        <td className="font-medium text-gray-600 bg-gray-50">Priority</td>
                        <td className="capitalize">
                          <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${request?.priority === 'urgent' ? 'bg-red-100 text-red-800' :
                            request?.priority === 'high' ? 'bg-orange-100 text-orange-800' :
                              'bg-green-100 text-green-800'
                            }`}>
                            {request?.priority}
                          </span>
                        </td>
                      </tr>
                      <tr>
                        <td className="font-medium text-gray-600 bg-gray-50">Due Date</td>
                        <td>{request?.dueDate}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                  Justification
                </h3>
                <div className="bg-gray-50 p-3 rounded-lg border text-gray-700 leading-relaxed">
                  {request?.justification}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                  Vendor Information
                </h3>
                <div className="bg-white border rounded-lg p-3">
                  {request?.vendor ? (
                    <>
                      <div className="flex items-center gap-3 mb-2">
                        <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-semibold">
                          {(request.vendor ?? '').charAt(0)}
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">{request.vendor}</p>
                          <p className="text-sm text-gray-500">Vendor ID: V-2024-001</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm mt-3 pt-3 border-t">
                        <div>
                          <p className="text-gray-500 mb-1">Status</p>
                          <span className="text-green-600 bg-green-50 px-2 py-1 rounded text-xs font-medium">Preferred</span>
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="text-gray-500 italic">No vendor associated with this request.</p>
                  )}
                </div>
              </div>

            </div>
          </div>
        </div>

        <div className="sticky bottom-0 bg-white border-t px-3 py-2 flex justify-end gap-3 rounded-b-lg z-10 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)]">
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>
  )
}

// ==================== BULK ACTIONS MODAL ====================

export function BulkActionsModal({ isOpen, onClose, selectedCount, onExecute, onComplete }: BulkActionsModalProps) {
  const [action, setAction] = useState<'approve' | 'reject'>('approve')
  const [comments, setComments] = useState('')
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen) return null

  const handleExecute = async () => {
    if (!comments.trim()) {
      setError('Comments are required for a bulk action.')
      return
    }
    setIsProcessing(true)
    setError(null)
    try {
      const { failed, firstError } = await onExecute(action, comments.trim())
      if (failed > 0) {
        setError(`${selectedCount - failed} done, ${failed} failed${firstError ? `: ${firstError}` : ''}`)
        return
      }
      setComments('')
      onComplete()
    } finally {
      setIsProcessing(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-lg">
        <div className="px-3 py-2 border-b">
          <h2 className="text-base font-semibold flex items-center gap-2">
            Bulk Actions
          </h2>
        </div>

        <div className="p-3 space-y-2">
          <div className="bg-purple-50 p-3 rounded-lg border border-purple-100">
            <p className="font-medium text-purple-900">
              You defined {selectedCount} items for bulk action.
            </p>
            <p className="text-sm text-purple-700 mt-1">
              All selected items receive the same action and comments.
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Action</label>
            <div className="flex gap-2">
              <label className={`flex-1 p-3 rounded-lg border cursor-pointer transition-colors flex items-center justify-center gap-2 ${action === 'approve' ? 'bg-green-50 border-green-500 text-green-700' : 'hover:bg-gray-50'
                }`}>
                <input
                  type="radio"
                  name="action"
                  value="approve"
                  checked={action === 'approve'}
                  onChange={() => setAction('approve')}
                  className="hidden"
                />
                <ThumbsUp className="w-4 h-4" />
                Approve All
              </label>
              <label className={`flex-1 p-3 rounded-lg border cursor-pointer transition-colors flex items-center justify-center gap-2 ${action === 'reject' ? 'bg-red-50 border-red-500 text-red-700' : 'hover:bg-gray-50'
                }`}>
                <input
                  type="radio"
                  name="action"
                  value="reject"
                  checked={action === 'reject'}
                  onChange={() => setAction('reject')}
                  className="hidden"
                />
                <ThumbsDown className="w-4 h-4" />
                Reject All
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Comments <span className="text-red-500">*</span>
            </label>
            <textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              rows={3}
              className="py-1.5 w-full resize-none rounded border border-gray-300 px-2 text-sm"
              placeholder="Enter bulk action comments..."
              required
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
        </div>

        <div className="px-3 py-2 border-t flex justify-end gap-3 bg-gray-50 rounded-b-lg">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-600 hover:text-gray-800 font-medium"
            disabled={isProcessing}
          >
            Cancel
          </button>
          <button
            onClick={handleExecute}
            disabled={isProcessing || !comments}
            className={`px-6 py-2 rounded-lg text-white font-medium flex items-center gap-2 ${isProcessing ? 'bg-gray-400' : 'bg-purple-600 hover:bg-purple-700'
              }`}
          >
            {isProcessing ? (
              <span className="flex items-center gap-2">
                <RotateCcw className="w-4 h-4 animate-spin" />
                Processing...
              </span>
            ) : (
              <span>Execute Bulk Action</span>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

// ==================== EXPORT MODAL ====================

export function ExportApprovalsModal({ isOpen, onClose, rows = [] }: ExportModalProps) {
  if (!isOpen) return null

  const exportCsv = () => {
    exportToCsv(
      'approvals',
      rows.map(r => ({
        documentNumber: r.documentNumber ?? '',
        documentType: r.documentType ?? '',
        title: r.title ?? '',
        requestedBy: r.requestedBy ?? '',
        requestedDate: r.requestedDate ?? '',
        amount: r.amount ?? '',
        currency: r.currency ?? '',
        priority: r.priority ?? '',
        status: r.status ?? '',
        currentApprover: r.currentApprover ?? '',
        dueDate: r.dueDate ?? '',
        department: r.department ?? '',
      })),
    )
    onClose()
  }

  const printReport = () => {
    onClose()
    // Let the modal unmount before the print dialog captures the page.
    setTimeout(() => window.print(), 100)
  }

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-w-md">
        <div className="px-3 py-2 border-b flex justify-between items-center">
          <h2 className="text-base font-semibold flex items-center gap-2">
            Export Data
          </h2>
          <button onClick={onClose}>
            <X className="w-4 h-4 text-gray-400 hover:text-gray-600" />
          </button>
        </div>

        <div className="p-3 space-y-2">
          <p className="text-gray-600 text-sm">
            Select the format to export your approval history and current requests.
          </p>

          <div className="grid grid-cols-1 gap-2">
            <button type="button" onClick={printReport} className={cn(cardLink, 'flex items-center justify-between group')}>
              <div className="flex items-center gap-3">
                <div className="bg-red-100 p-2 rounded text-red-600">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <p className="font-semibold text-gray-900 group-hover:text-blue-700">Print / Save as PDF</p>
                  <p className="text-xs text-gray-500">Opens the browser print dialog for this page</p>
                </div>
              </div>
              <Download />
            </button>

            <button type="button" onClick={exportCsv} disabled={rows.length === 0} className={cn(cardLink, 'flex items-center justify-between group')}>
              <div className="flex items-center gap-3">
                <div className="bg-green-100 p-2 rounded text-green-600">
                  <FileText className="w-4 h-4" />
                </div>
                <div className="text-left">
                  <p className="font-semibold text-gray-900 group-hover:text-blue-700">Excel / CSV</p>
                  <p className="text-xs text-gray-500">{rows.length} request(s) in the current view</p>
                </div>
              </div>
              <Download />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
