'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
  XCircle,
  Eye,
  RotateCcw,
  MessageSquare,
  ArrowLeft,
  Search,
  Filter,
  Download,
  User,
  DollarSign,
  Calendar,
  AlertTriangle
} from 'lucide-react'
import {
  estimationCostEstimateLiveService,
  CostEstimateRecord,
} from '@/services/estimation-cost-estimate-live.service'
import { costEstimateService } from '@/services/estimation-cost-estimate.service'
import { exportToCsv } from '@/lib/export'
import { currentActorName } from '@/lib/current-actor';

const COMPANY_ID = 'default-company-id'

interface RejectedEstimate {
  id: string
  estimateNumber: string
  projectName: string
  customerName: string
  category: string
  estimatedValue: number
  items: number
  submittedBy: string
  submittedDate: string
  rejectedBy: string
  rejectedDate: string
  rejectionReason: string
  rejectionCategory: 'pricing' | 'scope' | 'compliance' | 'margin' | 'other'
  canRevise: boolean
  revisedEstimate?: string
}

export default function EstimateWorkflowRejectedPage() {
  const router = useRouter()

  const [rejectedEstimates, setRejectedEstimates] = useState<RejectedEstimate[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [showFilters, setShowFilters] = useState(false)
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [searchTerm, setSearchTerm] = useState('')

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        // Rejected estimates are cost-estimate records with status = Rejected.
        const raw = await estimationCostEstimateLiveService.getEstimates({
          status: 'Rejected',
        })
        const inferCategory = (
          reason?: string,
        ): RejectedEstimate['rejectionCategory'] => {
          const r = (reason ?? '').toLowerCase()
          if (r.includes('margin')) return 'margin'
          if (r.includes('pric')) return 'pricing'
          if (r.includes('scope')) return 'scope'
          if (r.includes('complian')) return 'compliance'
          return 'other'
        }
        const mapped: RejectedEstimate[] = raw.map((e: CostEstimateRecord) => ({
          id: e.id,
          estimateNumber: e.estimateNumber ?? e.id,
          projectName: e.title ?? 'Untitled Estimate',
          customerName: e.customerName ?? '—',
          category: e.estimateType ?? 'General',
          estimatedValue: Number(e.totalCost ?? 0),
          items: Number(e.itemCount ?? (Array.isArray(e.items) ? e.items.length : 0)),
          submittedBy: e.submittedBy ?? '—',
          submittedDate: e.submittedAt ?? e.estimateDate ?? '',
          rejectedBy: e.rejectedBy ?? e.approvedBy ?? '—',
          rejectedDate: e.rejectedAt ?? e.updatedAt ?? '',
          rejectionReason: e.rejectionReason ?? e.approvalNotes ?? '',
          rejectionCategory: inferCategory(e.rejectionReason ?? e.approvalNotes),
          canRevise: true,
        }))
        if (!cancelled) setRejectedEstimates(mapped)
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Failed to load rejected estimates',
          )
          setRejectedEstimates([])
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [])

  const handleView = (estimateId: string) => {
    router.push(`/estimation/pricing/view/${estimateId}`)
  }

  const handleViewComments = (estimateId: string) => {
    router.push(`/estimation/workflow/pending/comments/${estimateId}`)
  }

  const handleRevise = async (estimateId: string, projectName: string) => {
    if (!confirm(`Create a new revision of "${projectName}"?`)) return
    try {
      const version = await costEstimateService.createVersion(COMPANY_ID, estimateId, currentActorName())
      router.push(`/estimation/workflow/drafts/edit/${version.id}`)
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to create revision.')
    }
  }

  const filteredEstimates = rejectedEstimates.filter((e) => {
    if (categoryFilter !== 'all' && e.rejectionCategory !== categoryFilter) return false
    const q = searchTerm.trim().toLowerCase()
    if (!q) return true
    return (
      (e.estimateNumber ?? '').toLowerCase().includes(q) ||
      (e.projectName ?? '').toLowerCase().includes(q) ||
      (e.customerName ?? '').toLowerCase().includes(q)
    )
  })

  const handleExport = () => {
    exportToCsv('rejected-estimates', filteredEstimates)
  }

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'margin':
        return 'bg-red-100 text-red-700 border-red-200'
      case 'pricing':
        return 'bg-orange-100 text-orange-700 border-orange-200'
      case 'scope':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200'
      case 'compliance':
        return 'bg-purple-100 text-purple-700 border-purple-200'
      case 'other':
        return 'bg-gray-100 text-gray-700 border-gray-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  const totalRejected = rejectedEstimates.length
  const totalValue = rejectedEstimates.reduce((sum, e) => sum + (Number(e.estimatedValue) || 0), 0)
  const canRevise = rejectedEstimates.filter(e => e.canRevise).length
  const alreadyRevised = rejectedEstimates.filter(e => e.revisedEstimate).length

  const rejectionStats = [
    { category: 'margin', count: rejectedEstimates.filter(e => e.rejectionCategory === 'margin').length },
    { category: 'pricing', count: rejectedEstimates.filter(e => e.rejectionCategory === 'pricing').length },
    { category: 'scope', count: rejectedEstimates.filter(e => e.rejectionCategory === 'scope').length },
    { category: 'compliance', count: rejectedEstimates.filter(e => e.rejectionCategory === 'compliance').length },
    { category: 'other', count: rejectedEstimates.filter(e => e.rejectionCategory === 'other').length }
  ]

  return (
    <div className="p-3">
      {/* Action Buttons */}
      <div className="mb-2 flex justify-end">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowFilters((v) => !v)}
            className={`px-4 py-2 border rounded-lg flex items-center gap-2 ${
              showFilters
                ? 'text-blue-700 bg-blue-50 border-blue-300'
                : 'text-gray-700 bg-white border-gray-300 hover:bg-gray-50'
            }`}
          >
            <Filter className="h-4 w-4" />
            Filter
          </button>
          <Button
            onClick={handleExport}
          >
            <Download />
            Export
          </Button>
        </div>
      </div>

      {showFilters && (
        <div className="mb-3 rounded-lg border border-gray-200 bg-white px-3 py-2 flex items-center gap-3">
          <label className="text-sm font-medium text-gray-700">Reason Category</label>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All</option>
            <option value="margin">Margin</option>
            <option value="pricing">Pricing</option>
            <option value="scope">Scope</option>
            <option value="compliance">Compliance</option>
            <option value="other">Other</option>
          </select>
        </div>
      )}

      {loadError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}
      {isLoading && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-600">
          Loading rejected estimates...
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Rejected</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalRejected}</p>
              <p className="text-xs text-gray-600 mt-1">This month</p>
            </div>
            <XCircle className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Lost Value</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">₹{(totalValue / 10000000).toFixed(2)}Cr</p>
              <p className="text-xs text-gray-600 mt-1">Rejected pipeline</p>
            </div>
            <DollarSign className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Can Revise</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{canRevise}</p>
              <p className="text-xs text-gray-600 mt-1">Opportunity to fix</p>
            </div>
            <RotateCcw className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Already Revised</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{alreadyRevised}</p>
              <p className="text-xs text-gray-600 mt-1">Re-submitted</p>
            </div>
            <RotateCcw className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Rejection Reasons Summary */}
      <div className="bg-white rounded-lg border border-gray-200 mb-2">
        <div className="p-3 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">Rejection Reasons Breakdown</h2>
        </div>
        <div className="p-3">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
            {rejectionStats.map((stat) => (
              <div key={stat.category} className="p-3 rounded-lg border border-gray-200 text-center">
                <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getCategoryColor(stat.category)}`}>
                  {(stat.category ?? '').toUpperCase()}
                </span>
                <p className="text-xl font-semibold text-gray-900 mt-3">{stat.count}</p>
                <p className="text-xs text-gray-600 mt-1">estimates</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Rejected Estimates Table */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="p-3 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-gray-900">Rejected Estimates</h2>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search estimates..."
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
                <th>Rejected</th>
                <th>Reason Category</th>
                <th>Rejection Reason</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredEstimates.length === 0 && (
                <tr>
                  <td colSpan={7} className="text-center text-gray-500">
                    {isLoading ? 'Loading...' : 'No rejected estimates found.'}
                  </td>
                </tr>
              )}
              {filteredEstimates.map((estimate) => (
                <tr key={estimate.id}>
                  <td>
                    <div>
                      <p className="font-medium text-gray-900">{estimate.estimateNumber}</p>
                      <p className="text-gray-900 mt-1">{estimate.projectName}</p>
                      <p className="text-xs text-gray-600 mt-1">{estimate.category} • {estimate.items} items</p>
                      {estimate.revisedEstimate && (
                        <p className="text-xs text-green-600 mt-1 flex items-center gap-1">
                          <RotateCcw className="h-3 w-3" />
                          Revised: {estimate.revisedEstimate}
                        </p>
                      )}
                    </div>
                  </td>
                  <td>
                    <p className="text-gray-900">{estimate.customerName}</p>
                  </td>
                  <td>
                    <p className="font-semibold text-gray-600">₹{((Number(estimate.estimatedValue) || 0) / 100000).toFixed(2)}L</p>
                  </td>
                  <td>
                    <div className="flex items-center gap-1 text-gray-900">
                      <XCircle className="h-4 w-4 text-red-500" />
                      <span>{estimate.rejectedDate}</span>
                    </div>
                    <p className="text-xs text-gray-600 mt-1">by {estimate.rejectedBy}</p>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getCategoryColor(estimate.rejectionCategory)}`}>
                      {(estimate.rejectionCategory ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td className="max-w-xs">
                    <p className="text-gray-700 line-clamp-2">{estimate.rejectionReason}</p>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleView(estimate.id)}
                        className="h-7 w-7"
                        title="View Details"
                      >
                        <Eye />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleViewComments(estimate.id)}
                        className="h-7 w-7"
                        title="View Comments"
                      >
                        <MessageSquare />
                      </Button>
                      {estimate.canRevise && !estimate.revisedEstimate && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRevise(estimate.id, estimate.projectName)}
                          className="h-7 w-7"
                          title="Create Revision"
                        >
                          <RotateCcw />
                        </Button>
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
