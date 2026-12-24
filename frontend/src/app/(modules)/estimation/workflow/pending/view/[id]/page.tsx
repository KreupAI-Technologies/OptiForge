'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText, timeText } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import { useRouter, useParams } from 'next/navigation'
import {
  ArrowLeft,
  CheckCircle,
  XCircle,
  Clock,
  User,
  Calendar,
  MessageSquare,
  Download,
} from 'lucide-react';
import { costEstimateService, CostEstimate, CostEstimateItem } from '@/services/estimation-cost-estimate.service'
import { currentActorName } from '@/lib/current-actor';
import { currencySign } from '@/lib/currency';

interface EstimateItem {
  id: string
  itemCode: string
  description: string
  category: string
  quantity: number
  unit: string
  rate: number
  amount: number
}

interface EstimateView {
  id: string
  estimateNumber: string
  projectName: string
  customerName: string
  contactPerson: string
  contactEmail: string
  contactPhone: string
  category: string
  estimatedValue: number
  submittedBy: string
  submittedDate: string
  submittedTime: string
  pendingWith: string
  pendingDays: number
  priority: 'high' | 'medium' | 'low'
  approvalLevel: string
  comments: number
  status: string
  validityDays: number
  paymentTerms: string
  deliveryTime: string
  items: EstimateItem[]
}

const COMPANY_ID = 'default-company-id'

const EMPTY_ESTIMATE: EstimateView = {
  id: '',
  estimateNumber: '',
  projectName: '',
  customerName: '',
  contactPerson: '',
  contactEmail: '',
  contactPhone: '',
  category: '',
  estimatedValue: 0,
  submittedBy: '',
  submittedDate: '',
  submittedTime: '',
  pendingWith: '',
  pendingDays: 0,
  priority: 'medium',
  approvalLevel: '',
  comments: 0,
  status: '',
  validityDays: 0,
  paymentTerms: '',
  deliveryTime: '',
  items: [],
}

function mapItem(it: CostEstimateItem): EstimateItem {
  return {
    id: it.id,
    itemCode: it.itemNumber || '',
    description: it.description || '',
    category: it.category || 'Uncategorized',
    quantity: it.quantity || 0,
    unit: it.unit || '',
    rate: it.unitCost || 0,
    amount: it.totalCost || 0,
  }
}

export default function ViewPendingEstimatePage() {
  // The document decides the sign; a new one follows the company.
  const [docCurrency, setDocCurrency] = useState<string>();
  const router = useRouter()
  const params = useParams()
  const estimateId = params?.id as string

  const [estimateData, setEstimateData] = useState<EstimateView>(EMPTY_ESTIMATE)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  useEffect(() => {
    if (!estimateId) return
    let mounted = true
    const load = async () => {
      setLoading(true)
      setError(null)
      try {
        const est = await costEstimateService.findOne(COMPANY_ID, estimateId) as CostEstimate & { items?: CostEstimateItem[] }
        setDocCurrency((est as { currency?: string } | null)?.currency);
        if (!mounted) return
        const submittedAt = est.submittedAt || est.createdAt
        setEstimateData({
          ...EMPTY_ESTIMATE,
          id: est.id,
          estimateNumber: est.estimateNumber || '',
          projectName: est.title || '',
          customerName: est.customerName || '',
          category: est.estimateType || '',
          estimatedValue: est.totalCost || 0,
          submittedBy: est.submittedBy || '',
          submittedDate: submittedAt || '',
          submittedTime: submittedAt ? timeText(submittedAt) : '',
          status: est.status || '',
          validityDays: est.validUntil && est.estimateDate
            ? Math.max(0, Math.round((new Date(est.validUntil).getTime() - new Date(est.estimateDate).getTime()) / (1000 * 60 * 60 * 24)))
            : 0,
          items: Array.isArray(est.items) ? (est.items ?? []).map(mapItem) : [],
        })
      } catch (err) {
        if (mounted) setError(err instanceof Error ? err.message : 'Failed to load estimate.')
      } finally {
        if (mounted) setLoading(false)
      }
    }
    load()
    return () => {
      mounted = false
    }
  }, [estimateId])

  const handleApprove = async () => {
    if (processing) return
    if (!confirm(`Are you sure you want to approve "${estimateData.projectName}"?`)) return
    setProcessing(true)
    try {
      await costEstimateService.approve(COMPANY_ID, estimateId, currentActorName())
      router.push('/estimation/workflow/pending')
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to approve estimate.')
    } finally {
      setProcessing(false)
    }
  }

  const handleReject = async () => {
    if (processing) return
    if (!confirm(`Are you sure you want to reject "${estimateData.projectName}"? Please provide a reason in comments.`)) return
    setProcessing(true)
    try {
      await costEstimateService.reject(COMPANY_ID, estimateId, currentActorName())
      router.push('/estimation/workflow/pending')
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to reject estimate.')
    } finally {
      setProcessing(false)
    }
  }

  const handleExportPdf = async () => {
    if (exporting || !estimateId) return
    setExporting(true)
    setExportError(null)
    try {
      const { blob, filename } = await costEstimateService.downloadExport(COMPANY_ID, estimateId, 'pdf')
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(url)
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export PDF.')
    } finally {
      setExporting(false)
    }
  }

  const handleViewComments = () => {
    router.push(`/estimation/workflow/pending/comments/${estimateId}`)
  }

  const handleBack = () => {
    router.push('/estimation/workflow/pending')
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

  // Group items by category
  const itemsByCategory = (estimateData.items ?? []).reduce((acc, item) => {
    if (!acc[item.category]) {
      acc[item.category] = []
    }
    acc[item.category].push(item)
    return acc
  }, {} as Record<string, typeof estimateData.items>)

  return (
    <div className="w-full h-full flex flex-col">
      <div className="flex-none bg-white border-b border-gray-200 px-3 py-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              onClick={handleBack}
              className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <div>
              <h1 className="text-xl font-semibold text-gray-900">{estimateData.projectName}</h1>
              <p className="text-sm text-gray-500 mt-1">{estimateData.estimateNumber}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={handleExportPdf}
              disabled={exporting || loading || !!error}
            >
              <Download />
              {exporting ? 'Exporting...' : 'Export PDF'}
            </Button>
            <Button
              variant="outline"
              onClick={handleViewComments}
              className="relative"
            >
              <MessageSquare />
              Comments
              {estimateData.comments > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs rounded-full h-5 w-5 flex items-center justify-center">
                  {estimateData.comments}
                </span>
              )}
            </Button>
            <Button
              variant="outline"
              onClick={handleReject}
              disabled={processing}
              className="text-red-700"
            >
              <XCircle />
              Reject
            </Button>
            <Button
              onClick={handleApprove}
              disabled={processing}
            >
              <CheckCircle />
              Approve
            </Button>
          </div>
        </div>
      </div>

      {exportError && (
        <div className="flex-none bg-red-50 border-b border-red-200 px-3 py-2 text-sm text-red-700">
          {exportError}
        </div>
      )}

      {loading && (
        <div className="flex-1 flex items-center justify-center text-sm text-gray-500">Loading estimate...</div>
      )}
      {!loading && error && (
        <div className="flex-1 flex items-center justify-center text-sm text-red-600">{error}</div>
      )}
      {!loading && !error && (
      <div className="flex-1 overflow-auto p-3">
        <div className="grid grid-cols-3 gap-2">
          {/* Main Content */}
          <div className="col-span-2 space-y-2">
            {/* Estimate Details */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
                Estimate Details
              </h2>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-sm text-gray-500 mb-1">Customer</p>
                  <p className="font-semibold text-gray-900">{estimateData.customerName}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Contact Person</p>
                  <p className="font-medium text-gray-900">{estimateData.contactPerson}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Email</p>
                  <p className="font-medium text-gray-900">{estimateData.contactEmail}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Phone</p>
                  <p className="font-medium text-gray-900">{estimateData.contactPhone}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Category</p>
                  <p className="font-medium text-gray-900">{estimateData.category}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Total Value</p>
                  <p className="font-semibold text-xl text-green-600">
                    {currencySign(docCurrency)}{(estimateData.estimatedValue ?? 0).toLocaleString()}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-sm text-gray-500 mb-1">Payment Terms</p>
                  <p className="font-medium text-gray-900">{estimateData.paymentTerms}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Validity</p>
                  <p className="font-medium text-gray-900">{estimateData.validityDays} days</p>
                </div>
                <div>
                  <p className="text-sm text-gray-500 mb-1">Delivery Time</p>
                  <p className="font-medium text-gray-900">{estimateData.deliveryTime}</p>
                </div>
              </div>
            </div>

            {/* Items by Category */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2">Estimate Items</h2>

              {Object.entries(itemsByCategory).map(([category, items]) => (
                <div key={category} className="mb-2 last:mb-0">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold text-gray-900">{category}</h3>
                    <span className="text-sm text-gray-600">
                      {items.length} items · {currencySign(docCurrency)}{items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0).toLocaleString()}
                    </span>
                  </div>

                  <div className="overflow-x-auto">
                    <DataGrid>
                      <thead>
                        <tr>
                          <th>Item Code</th>
                          <th>Description</th>
                          <th className="text-right">Qty</th>
                          <th className="text-center">Unit</th>
                          <th className="text-right">Rate ({currencySign(docCurrency)})</th>
                          <th className="text-right">Amount ({currencySign(docCurrency)})</th>
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item) => (
                          <tr key={item.id}>
                            <td className="font-medium text-gray-900">{item.itemCode}</td>
                            <td className="text-gray-900">{item.description}</td>
                            <td className="text-gray-900 text-right">{item.quantity}</td>
                            <td className="text-gray-600 text-center">{item.unit}</td>
                            <td className="text-gray-900 text-right">{(item.rate ?? 0).toLocaleString()}</td>
                            <td className="font-semibold text-gray-900 text-right">{(item.amount ?? 0).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-gray-50 border-t-2 border-gray-300">
                        <tr>
                          <td colSpan={5} className="font-semibold text-gray-900 text-right">
                            {category} Subtotal:
                          </td>
                          <td className="font-semibold text-gray-900 text-right">
                            {currencySign(docCurrency)}{items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0).toLocaleString()}
                          </td>
                        </tr>
                      </tfoot>
                    </DataGrid>
                  </div>
                </div>
              ))}

              {/* Grand Total */}
              <div className="mt-3 pt-3 border-t-2 border-gray-300">
                <div className="flex justify-between items-center">
                  <div className="text-base font-semibold text-gray-900">
                    Grand Total ({(estimateData.items ?? []).length} items)
                  </div>
                  <div className="text-xl font-semibold text-green-600">
                    {currencySign(docCurrency)}{(estimateData.estimatedValue ?? 0).toLocaleString()}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sidebar */}
          <div className="col-span-1 space-y-2">
            {/* Status Card */}
            <div className="bg-white rounded-lg border border-gray-200 p-3 sticky top-6">
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Approval Status</h3>

              <div className="space-y-2">
                <div>
                  <p className="text-sm text-gray-500 mb-1">Status</p>
                  <span className="inline-flex items-center gap-2 px-1.5 py-0.5 bg-yellow-100 text-yellow-700 rounded text-xs font-medium">
                    <Clock className="w-4 h-4" />
                    {estimateData.status}
                  </span>
                </div>

                <div>
                  <p className="text-sm text-gray-500 mb-1">Priority</p>
                  <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium border ${getPriorityColor(estimateData.priority)}`}>
                    {(estimateData.priority ?? '').toUpperCase()}
                  </span>
                </div>

                <div className="pt-3 border-t border-gray-200">
                  <p className="text-sm text-gray-500 mb-1 flex items-center gap-2">
                    <Clock className="w-4 h-4" />
                    Pending Days
                  </p>
                  <p className="text-xl font-semibold text-orange-600">{estimateData.pendingDays} days</p>
                </div>

                <div className="pt-3 border-t border-gray-200">
                  <p className="text-sm text-gray-500 mb-1">Approval Level</p>
                  <p className="font-medium text-gray-900">{estimateData.approvalLevel}</p>
                </div>

                <div className="pt-3 border-t border-gray-200">
                  <p className="text-sm text-gray-500 mb-1">Pending With</p>
                  <p className="font-semibold text-gray-900">{estimateData.pendingWith}</p>
                </div>

                <div className="pt-3 border-t border-gray-200">
                  <p className="text-sm text-gray-500 mb-1 flex items-center gap-2">
                    <User className="w-4 h-4" />
                    Submitted By
                  </p>
                  <p className="font-medium text-gray-900">{estimateData.submittedBy}</p>
                </div>

                <div className="pt-3 border-t border-gray-200">
                  <p className="text-sm text-gray-500 mb-1 flex items-center gap-2">
                    <Calendar className="w-4 h-4" />
                    Submitted On
                  </p>
                  <p className="font-medium text-gray-900">
                    {dateText(estimateData.submittedDate, 'en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric'
                    })}
                  </p>
                  <p className="text-sm text-gray-600">{estimateData.submittedTime}</p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="mt-3 pt-3 border-t border-gray-200 space-y-2">
                <Button
                  onClick={handleApprove}
                  disabled={processing}
                  className="w-full"
                >
                  <CheckCircle />
                  Approve Estimate
                </Button>
                <Button
                  variant="outline"
                  onClick={handleReject}
                  disabled={processing}
                  className="text-red-700 w-full"
                >
                  <XCircle />
                  Reject Estimate
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
      )}
    </div>
  )
}
