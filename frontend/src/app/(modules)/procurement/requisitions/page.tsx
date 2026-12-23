'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import {
  Search,
  Filter,
  Download,
  Eye,
  Edit2,
  CheckCircle,
  XCircle,
  ShoppingCart,
  ChevronLeft,
  ChevronRight,
  FileText,
  Users,
  Clock,
  DollarSign,
  Loader2,
  AlertCircle,
  X
} from 'lucide-react'
import { purchaseRequisitionService, PurchaseRequisition as PRServiceType, PRStatus, PRPriority } from '@/services/purchase-requisition.service'
import { exportToCsv } from '@/lib/export'
import { apiErrorMessage } from '@/services/purchase-requisition.service'
import ConvertRequisitionToPoModal from '@/components/procurement/ConvertRequisitionToPoModal'

interface PurchaseRequisition {
  id: string
  prNumber: string
  requestedBy: string
  department: string
  requestDate: string
  itemsCount: number
  totalValue: number
  priority: 'low' | 'medium' | 'high' | 'urgent'
  status: 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'converted_to_po' | 'cancelled'
  approver: string
  approvalDate?: string
  deliveryDate: string
  purpose: string
  notes?: string
}

export default function ProcurementRequisitionsPage() {
  const router = useRouter()
  const [requisitions, setRequisitions] = useState<PurchaseRequisition[]>([])
  const [actioningId, setActioningId] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [departmentFilter, setDepartmentFilter] = useState('all')
  const [rejectModal, setRejectModal] = useState<{ id: string } | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [rejectSubmitting, setRejectSubmitting] = useState(false)
  const [convertFor, setConvertFor] = useState<{ id: string; prNumber: string } | null>(null)

  // Map service status to local status
  const mapStatus = (status: PRStatus): PurchaseRequisition['status'] => {
    const statusMap: Record<PRStatus, PurchaseRequisition['status']> = {
      'Draft': 'draft',
      'Pending Approval': 'pending_approval',
      'Approved': 'approved',
      'Rejected': 'rejected',
      'Converted to PO': 'converted_to_po',
      'Cancelled': 'cancelled'
    }
    return statusMap[status] || 'draft'
  }

  // Map service priority to local priority
  const mapPriority = (priority: PRPriority): PurchaseRequisition['priority'] => {
    const priorityMap: Record<PRPriority, PurchaseRequisition['priority']> = {
      'Low': 'low',
      'Medium': 'medium',
      'High': 'high',
      'Urgent': 'urgent'
    }
    return priorityMap[priority] || 'medium'
  }

  // Load requisitions from service
  const loadRequisitions = async () => {
    try {
      setIsLoading(true)
      setError(null)

      const response = await purchaseRequisitionService.getAllRequisitions()

      const mappedRequisitions: PurchaseRequisition[] = (response.data ?? []).map(pr => ({
        id: pr.id,
        prNumber: pr.prNumber,
        requestedBy: pr.requestedByName,
        department: pr.department,
        requestDate: pr.requestDate,
        itemsCount: (pr.items ?? []).length,
        totalValue: pr.estimatedTotal,
        priority: mapPriority(pr.priority),
        status: mapStatus(pr.status),
        approver: pr.approvedByName || '-',
        approvalDate: pr.approvedAt?.split('T')[0],
        deliveryDate: pr.requiredDate,
        purpose: pr.title,
        notes: pr.description || pr.rejectionReason
      }))

      setRequisitions(mappedRequisitions)
    } catch (err) {
      console.error('Error loading requisitions:', err)
      setError('Failed to load requisitions. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadRequisitions()
  }, [])

  const filteredRequisitions = requisitions.filter(req => {
    const matchesSearch = (req.prNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (req.requestedBy ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (req.department ?? '').toLowerCase().includes(searchTerm.toLowerCase())
    const matchesStatus = statusFilter === 'all' || req.status === statusFilter
    const matchesDepartment = departmentFilter === 'all' || req.department === departmentFilter
    return matchesSearch && matchesStatus && matchesDepartment
  })


  const stats = {
    pendingApprovals: requisitions.filter(r => r.status === 'pending_approval').length,
    approved: requisitions.filter(r => r.status === 'approved').length,
    inProgress: requisitions.filter(r => r.status === 'draft' || r.status === 'pending_approval').length,
    totalValue: requisitions.reduce((sum, r) => sum + (Number(r.totalValue) || 0), 0)
  }

  const getPriorityBadge = (priority: string) => {
    const badges = {
      low: 'bg-gray-100 text-gray-800 border-gray-300',
      medium: 'bg-blue-100 text-blue-800 border-blue-300',
      high: 'bg-yellow-100 text-yellow-800 border-yellow-300',
      urgent: 'bg-red-100 text-red-800 border-red-300'
    }
    return badges[priority as keyof typeof badges] || badges.low
  }

  const getStatusBadge = (status: string) => {
    const badges = {
      draft: 'bg-gray-100 text-gray-800 border-gray-300',
      pending_approval: 'bg-yellow-100 text-yellow-800 border-yellow-300',
      approved: 'bg-green-100 text-green-800 border-green-300',
      rejected: 'bg-red-100 text-red-800 border-red-300',
      converted_to_po: 'bg-purple-100 text-purple-800 border-purple-300',
      cancelled: 'bg-gray-100 text-gray-500 border-gray-300'
    }
    return badges[status as keyof typeof badges] || badges.draft
  }

  const formatStatus = (status: string) => {
    return status.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
  }

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(value)
  }

  const handleExport = () => {
    exportToCsv('procurement-requisitions', filteredRequisitions as unknown as Record<string, unknown>[])
  }

  const handleView = (id: string) => {
    router.push(`/procurement/requisitions/view/${id}`)
  }

  const handleEdit = (id: string) => {
    router.push(`/procurement/requisitions/edit/${id}`)
  }

  const handleApprove = async (id: string) => {
    try {
      setActioningId(id)
      await purchaseRequisitionService.approveRequisition(id)
      await loadRequisitions()
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to approve requisition.'))
    } finally {
      setActioningId(null)
    }
  }

  const handleReject = (id: string) => {
    setRejectReason('')
    setRejectModal({ id })
  }

  const confirmReject = async () => {
    if (!rejectModal || rejectSubmitting) return
    if (!rejectReason.trim()) {
      setError('Enter a reason for rejecting the requisition.')
      return
    }
    const id = rejectModal.id
    try {
      setRejectSubmitting(true)
      setActioningId(id)
      await purchaseRequisitionService.rejectRequisition(id, rejectReason)
      await loadRequisitions()
      setRejectModal(null)
    } catch (err) {
      setError(apiErrorMessage(err, 'Failed to reject requisition.'))
    } finally {
      setActioningId(null)
      setRejectSubmitting(false)
    }
  }

  const handleConvertToPO = (id: string) => {
    const req = requisitions.find((r) => r.id === id)
    setConvertFor({ id, prNumber: req?.prNumber ?? '' })
  }

  if (isLoading) {
    return (
      <div className="w-full min-h-screen px-3 py-2 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          <p className="mt-3 text-gray-600">Loading requisitions...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="p-3">
      <div className="w-full space-y-2">
        {/* Error Display */}
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-center gap-3">
            <AlertCircle className="h-4 w-4 text-red-600" />
            <span className="text-red-700">{error}</span>
            <Button
              variant="destructive"
              size="sm"
              onClick={loadRequisitions}
              className="ml-auto"
            >
              Retry
            </Button>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Pending Approvals</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.pendingApprovals}</p>
              </div>
              <Clock className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Approved</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.approved}</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">In Progress</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.inProgress}</p>
              </div>
              <FileText className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Value</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{formatCurrency(stats.totalValue)}</p>
              </div>
              <DollarSign className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        {/* Filters and Actions */}
        <div className="bg-white rounded-lg p-3 border border-gray-100">
          <div className="flex flex-col lg:flex-row gap-2 items-center justify-between">
            <div className="flex-1 w-full lg:w-auto">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search by PR number, requestor, or department..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-3 w-full lg:w-auto">
              <div className="relative">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-8 pl-8 pr-8 appearance-none cursor-pointer rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Status</option>
                  <option value="draft">Draft</option>
                  <option value="pending_approval">Pending Approval</option>
                  <option value="approved">Approved</option>
                  <option value="rejected">Rejected</option>
                  <option value="converted_to_po">Converted to PO</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div className="relative">
                <Users className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <select
                  value={departmentFilter}
                  onChange={(e) => setDepartmentFilter(e.target.value)}
                  className="h-8 pl-8 pr-8 appearance-none cursor-pointer rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Departments</option>
                  <option value="Production">Production</option>
                  <option value="Maintenance">Maintenance</option>
                  <option value="Quality Control">Quality Control</option>
                  <option value="R&D">R&D</option>
                  <option value="Administration">Administration</option>
                </select>
              </div>

              <Button
                onClick={handleExport}
              >
                <Download />
                Export Report
              </Button>
            </div>
          </div>
        </div>

        {/* Requisitions Table */}
        <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-24rem)]">
            <DataGrid search={false}>
              <thead>
                <tr>
                  <th>
                    PR Number
                  </th>
                  <th>
                    Requested By
                  </th>
                  <th>
                    Department
                  </th>
                  <th>
                    Request Date
                  </th>
                  <th>
                    Items Count
                  </th>
                  <th>
                    Total Value
                  </th>
                  <th>
                    Priority
                  </th>
                  <th>
                    Status
                  </th>
                  <th>
                    Approver
                  </th>
                  <th>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredRequisitions.map((req) => (
                  <tr key={req.id}>
                    <td>
                      <div className="flex items-center">
                        <div className="font-semibold text-gray-900">{req.prNumber}</div>
                      </div>
                    </td>
                    <td>
                      <div className="text-gray-900">{req.requestedBy}</div>
                    </td>
                    <td>
                      <div className="text-gray-900">{req.department}</div>
                    </td>
                    <td>
                      <div className="text-gray-600">{req.requestDate}</div>
                    </td>
                    <td>
                      <div className="text-gray-900 text-center">{req.itemsCount}</div>
                    </td>
                    <td>
                      <div className="font-semibold text-gray-900">{formatCurrency(req.totalValue)}</div>
                    </td>
                    <td>
                      <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded border ${getPriorityBadge(req.priority)}`}>
                        {(req.priority ?? '').charAt(0).toUpperCase() + (req.priority ?? '').slice(1)}
                      </span>
                    </td>
                    <td>
                      <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded border ${getStatusBadge(req.status)}`}>
                        {formatStatus(req.status)}
                      </span>
                    </td>
                    <td>
                      <div className="text-gray-900">{req.approver}</div>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleView(req.id)}
                          className="h-7 w-7"
                        >
                          <Eye />
                        </Button>
                        {(req.status === 'draft' || req.status === 'rejected') && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEdit(req.id)}
                            title="Edit"
                            className="h-7 w-7"
                          >
                            <Edit2 />
                          </Button>
                        )}
                        {req.status === 'pending_approval' && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleApprove(req.id)}
                              disabled={actioningId === req.id}
                              title="Approve"
                              className="h-7 w-7"
                            >
                              <CheckCircle />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleReject(req.id)}
                              disabled={actioningId === req.id}
                              title="Reject"
                              className="text-red-700 h-7 w-7"
                            >
                              <XCircle />
                            </Button>
                          </>
                        )}
                        {req.status === 'approved' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleConvertToPO(req.id)}
                            disabled={actioningId === req.id}
                            title="Convert to PO"
                            className="h-7 w-7"
                          >
                            <ShoppingCart />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>

          {/* Pagination */}
        </div>
      </div>

      {/* Reject Requisition Modal */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="bg-white rounded-lg w-full max-w-md">
            <div className="flex items-center justify-between px-3 py-3 border-b border-gray-200">
              <h2 className="text-base font-semibold text-gray-900">Reject Requisition</h2>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setRejectModal(null)}
                disabled={rejectSubmitting}
              >
                <X />
              </Button>
            </div>
            <div className="px-3 py-3">
              <label htmlFor="reject-reason" className="block text-sm font-medium text-gray-700 mb-2">
                Reason for rejection
              </label>
              <textarea
                id="reject-reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={4}
                placeholder="Enter a reason for rejecting this requisition..."
                className="py-1.5 w-full resize-none rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div className="flex items-center justify-end gap-3 px-3 py-3 border-t border-gray-200">
              <Button
                variant="outline"
                onClick={() => setRejectModal(null)}
                disabled={rejectSubmitting}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={confirmReject}
                disabled={rejectSubmitting}
              >
                {rejectSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Reject
              </Button>
            </div>
          </div>
        </div>
      )}
      {convertFor && (
        <ConvertRequisitionToPoModal
          requisitionId={convertFor.id}
          prNumber={convertFor.prNumber}
          onClose={() => setConvertFor(null)}
          onConverted={({ poId }) => router.push(`/procurement/purchase-orders/view/${poId}`)}
        />
      )}
    </div>
  )
}
