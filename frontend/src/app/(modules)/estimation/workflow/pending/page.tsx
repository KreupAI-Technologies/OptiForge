'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText, timeText } from '@/lib/date-text';
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { exportToCsv } from '@/lib/export'
import { costEstimateService, CostEstimate } from '@/services/estimation-cost-estimate.service'
import {
  Clock,
  CheckCircle,
  XCircle,
  Eye,
  MessageSquare,
  Search,
  Download,
  Banknote,
  Calendar,
  AlertCircle,
} from 'lucide-react'
import { currentActorName } from '@/lib/current-actor';
import { rowMatches } from '@/lib/row-search';
import { compactMoney, sharedCurrency } from '@/lib/currency';

interface PendingEstimate {
  id: string
  estimateNumber: string
  projectName: string
  customerName: string
  category: string
  estimatedValue: number
  items: number
  submittedBy: string
  submittedDate: string
  submittedTime: string
  pendingWith: string
  pendingDays: number
  priority: 'high' | 'medium' | 'low'
  approvalLevel: string
  comments: number
  documents: number; currency?: string;
}

const COMPANY_ID = 'default-company-id'

function daysBetween(dateStr?: string): number {
  if (!dateStr) return 0
  const then = new Date(dateStr).getTime()
  if (Number.isNaN(then)) return 0
  return Math.max(0, Math.floor((Date.now() - then) / (1000 * 60 * 60 * 24)))
}

function mapEstimateToPending(est: CostEstimate): PendingEstimate {
  const submittedAt = est.submittedAt || est.createdAt
  return {
    id: est.id,
    estimateNumber: est.estimateNumber || '',
    projectName: est.title || '',
    customerName: est.customerName || '',
    category: est.estimateType || '',
    estimatedValue: est.totalCost || 0,
    items: 0,
    submittedBy: est.submittedBy || '',
    submittedDate: submittedAt ? dateText(submittedAt) : '',
    submittedTime: submittedAt ? timeText(submittedAt) : '',
    pendingWith: '',
    pendingDays: daysBetween(submittedAt),
    priority: 'medium',
    approvalLevel: '',
    comments: 0,
    documents: 0, currency: est.currency,
  }
}

export default function EstimateWorkflowPendingPage() {
  const router = useRouter()

  const [searchTerm, setSearchTerm] = useState('')
  const [pendingEstimates, setPendingEstimates] = useState<PendingEstimate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadPending = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await costEstimateService.findAll(COMPANY_ID, { status: 'Pending Approval' })
      setPendingEstimates(Array.isArray(data) ? data.map(mapEstimateToPending) : [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load pending estimates.')
      setPendingEstimates([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadPending()
  }, [loadPending])

  const handleViewEstimate = (estimateId: string) => {
    router.push(`/estimation/workflow/pending/view/${estimateId}`)
  }

  const handleViewComments = (estimateId: string) => {
    router.push(`/estimation/workflow/pending/comments/${estimateId}`)
  }

  const handleApprove = async (estimateId: string, projectName: string) => {
    if (!confirm(`Are you sure you want to approve "${projectName}"?`)) return
    try {
      await costEstimateService.approve(COMPANY_ID, estimateId, currentActorName())
      setPendingEstimates(prev => prev.filter(e => e.id !== estimateId))
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to approve estimate.')
    }
  }

  const handleReject = async (estimateId: string, projectName: string) => {
    if (!confirm(`Are you sure you want to reject "${projectName}"? Please provide a reason in comments.`)) return
    try {
      await costEstimateService.reject(COMPANY_ID, estimateId, currentActorName())
      setPendingEstimates(prev => prev.filter(e => e.id !== estimateId))
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to reject estimate.')
    }
  }

  const handleExport = () => {
    exportToCsv('pending-estimates', pendingEstimates)
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'bg-red-100 text-red-700 border-red-200'
      case 'medium':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200'
      case 'low':
        return 'bg-blue-100 text-blue-700 border-blue-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const getPendingDaysColor = (days: number) => {
    if (days >= 7) return 'text-red-600'
    if (days >= 4) return 'text-orange-600'
    if (days >= 2) return 'text-yellow-600'
    return 'text-green-600'
  }

  const totalPending = pendingEstimates.length
  const totalValue = pendingEstimates.reduce((sum, e) => sum + (Number(e.estimatedValue) || 0), 0)
  const highPriority = pendingEstimates.filter(e => e.priority === 'high').length
  const overdue = pendingEstimates.filter(e => e.pendingDays >= 5).length

  return (
    <div className="p-3">
      {/* Action Buttons */}
      <div className="mb-2 flex justify-end">
        <div className="flex items-center gap-3">
          <Button
            onClick={handleExport}
          >
            <Download />
            Export
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Pending Approval</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalPending}</p>
              <p className="text-xs text-gray-600 mt-1">Total estimates</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Value</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(totalValue, sharedCurrency(pendingEstimates))}</p>
              <p className="text-xs text-gray-600 mt-1">Pending pipeline</p>
            </div>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">High Priority</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{highPriority}</p>
              <p className="text-xs text-gray-600 mt-1">Need urgent review</p>
            </div>
            <AlertCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Overdue (≥5 days)</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{overdue}</p>
              <p className="text-xs text-gray-600 mt-1">Delayed approvals</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Pending Estimates Table */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">Pending Estimates</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search estimates..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="h-8 pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Estimate</th>
                <th>Customer</th>
                <th>Value</th>
                <th>Submitted</th>
                <th>Pending Days</th>
                <th>Pending With</th>
                <th>Priority</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={8} className="text-center text-gray-500">Loading pending estimates...</td>
                </tr>
              )}
              {!loading && error && (
                <tr>
                  <td colSpan={8} className="text-center text-red-600">{error}</td>
                </tr>
              )}
              {!loading && !error && pendingEstimates.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center text-gray-500">No pending estimates found.</td>
                </tr>
              )}
              {!loading && !error && pendingEstimates.filter((r) => rowMatches(r, searchTerm)).map((estimate) => (
                <tr key={estimate.id}>
                  <td>
                    <div>
                      <p className="font-medium text-gray-900">{estimate.estimateNumber}</p>
                      <p className="text-gray-900 mt-1">{estimate.projectName}</p>
                      <p className="text-xs text-gray-600 mt-1">{estimate.category} • {estimate.items} items</p>
                    </div>
                  </td>
                  <td>
                    <p className="text-gray-900">{estimate.customerName}</p>
                  </td>
                  <td>
                    <p className="font-semibold text-green-600">{compactMoney(Number(estimate.estimatedValue) || 0, estimate.currency)}</p>
                  </td>
                  <td>
                    <div className="flex items-center gap-1 text-gray-900">
                      <Calendar className="h-4 w-4 text-gray-400" />
                      <span>{estimate.submittedDate}</span>
                    </div>
                    <p className="text-xs text-gray-600 mt-1">{estimate.submittedTime}</p>
                    <p className="text-xs text-gray-600">by {estimate.submittedBy}</p>
                  </td>
                  <td>
                    <div className="flex items-center gap-1">
                      <Clock className={`h-4 w-4 ${getPendingDaysColor(estimate.pendingDays)}`} />
                      <span className={`font-semibold ${getPendingDaysColor(estimate.pendingDays)}`}>
                        {estimate.pendingDays} days
                      </span>
                    </div>
                  </td>
                  <td>
                    <div>
                      <p className="text-gray-900 font-medium">{estimate.pendingWith}</p>
                      <p className="text-xs text-gray-600 mt-1">{estimate.approvalLevel}</p>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getPriorityColor(estimate.priority)}`}>
                      {(estimate.priority ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleViewEstimate(estimate.id)}
                        className="h-7 w-7"
                        title="View Details"
                      >
                        <Eye />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleViewComments(estimate.id)}
                        className="relative"
                        title="View Comments"
                      >
                        <MessageSquare />
                        {estimate.comments > 0 && (
                          <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full h-4 w-4 flex items-center justify-center">
                            {estimate.comments}
                          </span>
                        )}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleApprove(estimate.id, estimate.projectName)}
                        className="h-7 w-7"
                        title="Approve"
                      >
                        <CheckCircle />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleReject(estimate.id, estimate.projectName)}
                        className="text-red-700 h-7 w-7"
                        title="Reject"
                      >
                        <XCircle />
                      </Button>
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
