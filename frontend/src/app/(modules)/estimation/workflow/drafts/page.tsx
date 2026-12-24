'use client'

import { Button } from '@/components/ui/button';
import { dateText, dateTimeText } from '@/lib/date-text';
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { costEstimateService, CostEstimate } from '@/services/estimation-cost-estimate.service'
import {
  FileText,
  Edit2,
  Trash2,
  Send,
  Copy,
  Plus,
  Calendar,
  User,
  Banknote,
} from 'lucide-react'
import { compactMoney, sharedCurrency } from '@/lib/currency';

const companyId = 'default-company-id'

interface DraftEstimate {
  id: string
  estimateNumber: string
  projectName: string
  customerName: string
  contactPerson: string
  category: string
  estimatedValue: number
  items: number
  createdBy: string
  createdDate: string
  lastModified: string
  completionPercent: number
  notes: string; currency?: string;
}

function mapEstimateToDraft(est: CostEstimate): DraftEstimate {
  return {
    id: est.id,
    estimateNumber: est.estimateNumber || '',
    projectName: est.title || '',
    customerName: est.customerName || '',
    contactPerson: est.customerName || '',
    category: est.estimateType || '',
    estimatedValue: est.totalCost || 0,
    items: 0,
    createdBy: est.submittedBy || '',
    createdDate: est.createdAt ? dateText(est.createdAt) : '',
    lastModified: est.updatedAt ? dateTimeText(est.updatedAt) : '',
    completionPercent: 100,
    notes: est.description || '', currency: est.currency,
  }
}

export default function EstimateWorkflowDraftsPage() {
  const router = useRouter()

  const [drafts, setDrafts] = useState<DraftEstimate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadDrafts = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await costEstimateService.findAll(companyId, { status: 'Draft' })
      setDrafts(Array.isArray(data) ? data.map(mapEstimateToDraft) : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load drafts.')
      setDrafts([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadDrafts()
  }, [loadDrafts])

  const handleNewDraft = () => {
    router.push('/estimation/workflow/drafts/create')
  }

  const handleEditDraft = (draftId: string) => {
    router.push(`/estimation/workflow/drafts/edit/${draftId}`)
  }

  const handleCopyDraft = (draftId: string) => {
    // The create screen loads this draft's header and lines as the start.
    router.push(`/estimation/workflow/drafts/create?copy=${draftId}`)
  }

  const handleDeleteDraft = async (draftId: string, projectName: string) => {
    if (!confirm(`Are you sure you want to delete draft "${projectName}"? This action cannot be undone.`)) {
      return
    }
    try {
      await costEstimateService.delete(companyId, draftId)
      setDrafts(prev => prev.filter(d => d.id !== draftId))
    } catch (err) {
      alert('Failed to delete draft. Please try again.')
    }
  }

  const handleSendDraft = (draftId: string) => {
    router.push(`/estimation/workflow/send/${draftId}`)
  }

  const getCompletionColor = (percent: number) => {
    if (percent >= 80) return 'bg-green-500'
    if (percent >= 50) return 'bg-blue-500'
    if (percent >= 30) return 'bg-yellow-500'
    return 'bg-orange-500'
  }

  const getCompletionTextColor = (percent: number) => {
    if (percent >= 80) return 'text-green-600'
    if (percent >= 50) return 'text-blue-600'
    if (percent >= 30) return 'text-yellow-600'
    return 'text-orange-600'
  }

  const totalDrafts = drafts.length
  const avgCompletion = totalDrafts > 0 ? drafts.reduce((sum, d) => sum + (Number(d.completionPercent) || 0), 0) / totalDrafts : 0
  const totalValue = drafts.reduce((sum, d) => sum + (Number(d.estimatedValue) || 0), 0)
  const nearComplete = drafts.filter(d => d.completionPercent >= 80).length

  return (
    <div className="p-3">
      {/* Action Buttons */}
      <div className="mb-2 flex justify-end">
        <div className="flex items-center gap-3">
          <Button
            onClick={handleNewDraft}
          >
            <Plus />
            New Draft
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Drafts</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalDrafts}</p>
              <p className="text-xs text-gray-600 mt-1">In progress</p>
            </div>
            <FileText className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Value</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(totalValue, sharedCurrency(drafts))}</p>
              <p className="text-xs text-gray-600 mt-1">Estimated pipeline</p>
            </div>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Completion</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{avgCompletion.toFixed(0)}%</p>
              <p className="text-xs text-gray-600 mt-1">Overall progress</p>
            </div>
            <div className="h-10 w-10 rounded-full border-4 border-gray-200 flex items-center justify-center">
              <span className="text-xs font-semibold text-gray-600">{avgCompletion.toFixed(0)}%</span>
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Near Complete</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{nearComplete}</p>
              <p className="text-xs text-gray-600 mt-1">≥80% complete</p>
            </div>
            <Send className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* States */}
      {loading && (
        <div className="rounded-lg border border-gray-200 bg-white p-3 text-center text-sm text-gray-500">
          Loading drafts...
        </div>
      )}
      {!loading && error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-center text-sm text-red-600">
          {error}
        </div>
      )}
      {!loading && !error && drafts.length === 0 && (
        <div className="rounded-lg border border-gray-200 bg-white p-3 text-center text-sm text-gray-500">
          No draft estimates found.
        </div>
      )}

      {/* Drafts Grid */}
      {!loading && !error && drafts.length > 0 && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {drafts.map((draft) => (
          <div key={draft.id} className="bg-white rounded-lg border border-gray-200">
            <div className="p-3">
              <div className="flex items-start justify-between mb-2">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs font-medium">
                      {draft.estimateNumber}
                    </span>
                    <span className={`px-2 py-1 rounded text-xs font-medium ${getCompletionTextColor(draft.completionPercent)} bg-opacity-10`}>
                      {draft.completionPercent}% Complete
                    </span>
                  </div>
                  <h3 className="font-semibold text-gray-900 text-sm">{draft.projectName}</h3>
                  <p className="text-sm text-gray-600 mt-1">{draft.category}</p>
                </div>
              </div>

              <div className="space-y-2 mb-2">
                <div className="flex items-center gap-2 text-sm">
                  <User className="h-4 w-4 text-gray-400" />
                  <span className="text-gray-900 font-medium">{draft.customerName}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Banknote className="h-4 w-4 text-gray-400" />
                  <span className="text-gray-900 font-semibold">{compactMoney(Number(draft.estimatedValue) || 0, draft.currency)}</span>
                  <span className="text-gray-600">• {draft.items} items</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-4 w-4 text-gray-400" />
                  <span className="text-gray-600">Created: {draft.createdDate}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Edit2 className="h-4 w-4 text-gray-400" />
                  <span className="text-gray-600">Modified: {draft.lastModified}</span>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="mb-2">
                <div className="flex items-center justify-between text-xs text-gray-600 mb-1">
                  <span>Completion Progress</span>
                  <span className="font-semibold">{draft.completionPercent}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full ${getCompletionColor(draft.completionPercent)}`}
                    style={{ width: `${draft.completionPercent}%` }}
                  />
                </div>
              </div>

              {/* Notes */}
              <div className="mb-2 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                <p className="text-xs text-gray-700">
                  <span className="font-semibold">Notes: </span>
                  {draft.notes}
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs text-gray-600 mb-2">
                <User className="h-3 w-3" />
                <span>Created by {draft.createdBy}</span>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2">
                <Button
                  onClick={() => handleEditDraft(draft.id)}
                  className="flex-1"
                >
                  <Edit2 />
                  Continue Editing
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleCopyDraft(draft.id)}
                >
                  <Copy />
                  <span className="text-gray-700">Copy</span>
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleDeleteDraft(draft.id, draft.projectName)}
                >
                  <Trash2 />
                  <span className="text-red-600">Delete</span>
                </Button>
                {draft.completionPercent >= 80 && (
                  <Button
                    variant="outline"
                    onClick={() => handleSendDraft(draft.id)}
                  >
                    <Send />
                    <span className="text-green-600">Send</span>
                  </Button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
      )}
    </div>
  )
}
