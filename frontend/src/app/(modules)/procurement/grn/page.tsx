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
  FileText,
  AlertCircle,
  Banknote,
  Plus,
  ClipboardCheck,
  Package,
  Printer,
  History,
  Loader2,
} from 'lucide-react'

// Import GRN Modals
import {
  CreateGRNModal,
  QualityInspectionModal,
  AcceptRejectGRNModal,
  PostToInventoryModal,
  ViewGRNDetailsModal,
  EditGRNModal,
  PrintGRNModal,
  ExportGRNsModal,
  GRNHistoryModal,
  type GRNData
} from '@/components/procurement/GRNModals'
import { goodsReceiptService, GRStatus } from '@/services/goods-receipt.service'
import { exportToCsv } from '@/lib/export'
import { companyCurrency } from '@/lib/currency';

interface GRN {
  id: string
  grnNumber: string
  poNumber: string
  vendorName: string
  receiptDate: string
  itemsCount: number
  orderedQty: number
  receivedQty: number
  acceptedQty: number
  rejectedQty: number
  invoiceValue: number
  status: 'draft' | 'under_inspection' | 'partially_accepted' | 'accepted' | 'rejected'
  inspector: string
  inspectionDate?: string
  qualityStatus: 'passed' | 'failed' | 'pending'
  discrepancyNotes?: string
  createdBy: string
}

export default function ProcurementGRNPage() {
  const router = useRouter()
  const [grns, setGrns] = useState<GRN[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [vendorFilter, setVendorFilter] = useState('all')

  // Modal state management
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [isViewModalOpen, setIsViewModalOpen] = useState(false)
  const [isEditModalOpen, setIsEditModalOpen] = useState(false)
  const [isInspectionModalOpen, setIsInspectionModalOpen] = useState(false)
  const [isAcceptRejectModalOpen, setIsAcceptRejectModalOpen] = useState(false)
  const [isPostToInventoryModalOpen, setIsPostToInventoryModalOpen] = useState(false)
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false)
  const [isExportModalOpen, setIsExportModalOpen] = useState(false)
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false)
  const [selectedGRN, setSelectedGRN] = useState<GRN | null>(null)

  // Map service status to local status
  const mapStatus = (status: GRStatus): GRN['status'] => {
    const statusMap: Record<GRStatus, GRN['status']> = {
      'Pending': 'draft',
      'Quality Check': 'under_inspection',
      'Passed': 'accepted',
      'Partially Passed': 'partially_accepted',
      'Failed': 'rejected',
      'Posted to Inventory': 'accepted',
      'Returned': 'rejected'
    }
    return statusMap[status] || 'draft'
  }

  // Map service status to quality status
  const mapQualityStatus = (status: GRStatus): GRN['qualityStatus'] => {
    if (['Passed', 'Partially Passed', 'Posted to Inventory'].includes(status)) return 'passed'
    if (['Failed', 'Returned'].includes(status)) return 'failed'
    return 'pending'
  }

  // Load GRNs from service
  const loadGRNs = async () => {
    try {
      setIsLoading(true)
      setError(null)

      const response = await goodsReceiptService.getAllGoodsReceipts()

      const mappedGRNs: GRN[] = (response.data ?? []).map(gr => ({
        id: gr.id,
        grnNumber: gr.grNumber,
        poNumber: gr.poNumber,
        vendorName: gr.vendorName,
        receiptDate: gr.receiptDate,
        itemsCount: gr.totalItems,
        orderedQty: gr.totalQuantityOrdered,
        receivedQty: gr.totalQuantityReceived,
        acceptedQty: gr.totalQuantityAccepted,
        rejectedQty: gr.totalQuantityRejected,
        invoiceValue: gr.totalAmount,
        status: mapStatus(gr.status),
        inspector: gr.qualityInspectorName || '-',
        inspectionDate: gr.items[0]?.qualityCheckDate?.split('T')[0],
        qualityStatus: mapQualityStatus(gr.status),
        discrepancyNotes: gr.notes,
        createdBy: gr.receivedByName
      }))

      setGrns(mappedGRNs)
    } catch (err) {
      console.error('Error loading GRNs:', err)
      setError('Failed to load goods receipts. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    loadGRNs()
  }, [])

  const filteredGRNs = grns.filter(grn => {
    const matchesSearch = (grn.grnNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (grn.poNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (grn.vendorName ?? '').toLowerCase().includes(searchTerm.toLowerCase())
    const matchesStatus = statusFilter === 'all' || grn.status === statusFilter
    const matchesVendor = vendorFilter === 'all' || grn.vendorName === vendorFilter
    return matchesSearch && matchesStatus && matchesVendor
  })


  const uniqueVendors = Array.from(new Set(grns.map(grn => grn.vendorName))).sort()

  const today = new Date().toISOString().split('T')[0]
  const stats = {
    pendingInspection: grns.filter(g => g.status === 'under_inspection').length,
    approvedToday: grns.filter(g => g.status === 'accepted' && g.inspectionDate === today).length,
    rejected: grns.filter(g => g.status === 'rejected').length,
    totalValueReceived: grns.filter(g => g.status === 'accepted' || g.status === 'partially_accepted').reduce((sum, g) => sum + (Number(g.invoiceValue) || 0), 0)
  }

  const getStatusBadge = (status: string) => {
    const badges = {
      draft: 'bg-gray-100 text-gray-800 border-gray-300',
      under_inspection: 'bg-blue-100 text-blue-800 border-blue-300',
      partially_accepted: 'bg-yellow-100 text-yellow-800 border-yellow-300',
      accepted: 'bg-green-100 text-green-800 border-green-300',
      rejected: 'bg-red-100 text-red-800 border-red-300'
    }
    return badges[status as keyof typeof badges] || badges.draft
  }

  const getQualityBadge = (quality: string) => {
    const badges = {
      passed: 'bg-green-100 text-green-800',
      failed: 'bg-red-100 text-red-800',
      pending: 'bg-gray-100 text-gray-800'
    }
    return badges[quality as keyof typeof badges] || badges.pending
  }

  const formatStatus = (status: string) => {
    return status.split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')
  }

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      maximumFractionDigits: 0
    }).format(value)
  }

  // Modal handlers
  const handleView = (id: string) => {
    const grn = grns.find(g => g.id === id)
    if (grn) {
      setSelectedGRN(grn)
      setIsViewModalOpen(true)
    }
  }

  const handleEdit = (id: string) => {
    const grn = grns.find(g => g.id === id)
    if (grn) {
      setSelectedGRN(grn)
      setIsEditModalOpen(true)
    }
  }

  const handleInspection = (id: string) => {
    const grn = grns.find(g => g.id === id)
    if (grn) {
      setSelectedGRN(grn)
      setIsInspectionModalOpen(true)
    }
  }

  const handleAcceptReject = (id: string) => {
    const grn = grns.find(g => g.id === id)
    if (grn) {
      setSelectedGRN(grn)
      setIsAcceptRejectModalOpen(true)
    }
  }

  const handlePostToInventory = (id: string) => {
    const grn = grns.find(g => g.id === id)
    if (grn) {
      setSelectedGRN(grn)
      setIsPostToInventoryModalOpen(true)
    }
  }

  const handlePrint = (id: string) => {
    const grn = grns.find(g => g.id === id)
    if (grn) {
      setSelectedGRN(grn)
      setIsPrintModalOpen(true)
    }
  }

  const handleHistory = (id: string) => {
    const grn = grns.find(g => g.id === id)
    if (grn) {
      setSelectedGRN(grn)
      setIsHistoryModalOpen(true)
    }
  }

  const handleExport = () => {
    setIsExportModalOpen(true)
  }

  const handleCreateGRN = () => {
    setIsCreateModalOpen(true)
  }

  // Quality Inspection modal → qualityCheck endpoint
  const handleInspectionSubmit = async (overallResult: 'passed' | 'failed' | 'conditional') => {
    if (!selectedGRN) return
    const result = overallResult === 'passed' ? 'Passed' : overallResult === 'failed' ? 'Failed' : 'Conditional Pass'
    try {
      setSubmitting(true)
      setActionError(null)
      if (result === 'Conditional Pass') {
        // Part accepted, part rejected: record it line by line.
        router.push(`/procurement/grn/${selectedGRN.id}/inspect`)
        return
      }
      if (result === 'Passed') {
        await goodsReceiptService.acceptAll(selectedGRN.id, selectedGRN.discrepancyNotes || undefined)
      } else {
        await goodsReceiptService.rejectAll(selectedGRN.id, selectedGRN.discrepancyNotes || 'Failed inspection')
      }
      setIsInspectionModalOpen(false)
      await loadGRNs()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to submit quality inspection')
    } finally {
      setSubmitting(false)
    }
  }

  // Accept/Reject modal → qualityCheck (accept/reject) or returnToVendor
  const handleAcceptRejectSubmit = async (action: 'accept' | 'reject', reason: string) => {
    if (!selectedGRN) return
    try {
      setSubmitting(true)
      setActionError(null)
      if (action === 'accept') {
        await goodsReceiptService.acceptAll(selectedGRN.id)
      } else {
        const why = reason || 'Rejected on inspection'
        if (selectedGRN.qualityStatus === 'pending') await goodsReceiptService.rejectAll(selectedGRN.id, why)
        await goodsReceiptService.returnToVendor(selectedGRN.id, why)
      }
      setIsAcceptRejectModalOpen(false)
      await loadGRNs()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update GRN')
    } finally {
      setSubmitting(false)
    }
  }

  // Post to Inventory modal → postToInventory endpoint
  const handlePostToInventorySubmit = async () => {
    if (!selectedGRN) return
    try {
      setSubmitting(true)
      setActionError(null)
      await goodsReceiptService.postToInventory(selectedGRN.id)
      setIsPostToInventoryModalOpen(false)
      await loadGRNs()
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to post to inventory')
    } finally {
      setSubmitting(false)
    }
  }

  if (isLoading) {
    return (
      <div className="w-full min-h-screen px-3 py-2 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-5 w-5 animate-spin text-green-600" />
          <p className="mt-3 text-gray-600">Loading goods receipts...</p>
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
              onClick={loadGRNs}
              className="ml-auto"
            >
              Retry
            </Button>
          </div>
        )}

        {/* Action Error Display */}
        {actionError && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-center gap-3">
            <AlertCircle className="h-4 w-4 text-red-600" />
            <span className="text-red-700">{actionError}</span>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => setActionError(null)}
              className="ml-auto"
            >
              Dismiss
            </Button>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Pending Inspection</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.pendingInspection}</p>
              </div>
              <FileText className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Approved Today</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.approvedToday}</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Rejected</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.rejected}</p>
              </div>
              <AlertCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Value Received</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{formatCurrency(stats.totalValueReceived)}</p>
              </div>
              <Banknote className="h-4 w-4 text-gray-400" />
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
                  placeholder="Search by GRN number, PO number, or vendor..."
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
                  <option value="under_inspection">Under Inspection</option>
                  <option value="partially_accepted">Partially Accepted</option>
                  <option value="accepted">Accepted</option>
                  <option value="rejected">Rejected</option>
                </select>
              </div>

              <div className="relative">
                <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <select
                  value={vendorFilter}
                  onChange={(e) => setVendorFilter(e.target.value)}
                  className="h-8 pl-8 pr-8 appearance-none cursor-pointer rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Vendors</option>
                  {uniqueVendors.map(vendor => (
                    <option key={vendor} value={vendor}>{vendor}</option>
                  ))}
                </select>
              </div>

              <Button
                onClick={handleCreateGRN}
              >
                <Plus />
                Create GRN
              </Button>
              <Button
                onClick={handleExport}
              >
                <Download />
                Export Report
              </Button>
            </div>
          </div>
        </div>

        {/* GRN Table */}
        <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-24rem)]">
            <DataGrid search={false}>
              <thead>
                <tr>
                  <th>
                    GRN Number
                  </th>
                  <th>
                    PO Number
                  </th>
                  <th>
                    Vendor Name
                  </th>
                  <th>
                    Receipt Date
                  </th>
                  <th>
                    Items Count
                  </th>
                  <th>
                    Ordered/Received/Accepted
                  </th>
                  <th>
                    Rejected Qty
                  </th>
                  <th>
                    Invoice Value
                  </th>
                  <th>
                    Status
                  </th>
                  <th>
                    Inspector
                  </th>
                  <th>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredGRNs.map((grn) => (
                  <tr key={grn.id}>
                    <td>
                      <div className="flex items-center">
                        <div className="font-semibold text-gray-900">{grn.grnNumber}</div>
                      </div>
                    </td>
                    <td>
                      <div className="text-gray-900">{grn.poNumber}</div>
                    </td>
                    <td>
                      <div className="text-gray-900">{grn.vendorName}</div>
                    </td>
                    <td>
                      <div className="text-gray-600">{grn.receiptDate}</div>
                    </td>
                    <td>
                      <div className="text-gray-900 text-center">{grn.itemsCount}</div>
                    </td>
                    <td>
                      <div>
                        <div className="flex items-center gap-1">
                          <span className="text-gray-600">{grn.orderedQty}</span>
                          <span className="text-gray-400">/</span>
                          <span className="text-blue-600 font-medium">{grn.receivedQty}</span>
                          <span className="text-gray-400">/</span>
                          <span className="text-green-600 font-semibold">{grn.acceptedQty}</span>
                        </div>
                        {grn.discrepancyNotes && (
                          <div className="text-xs text-yellow-600 mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" />
                            Discrepancy
                          </div>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className={`font-semibold text-center ${grn.rejectedQty > 0 ? 'text-red-600' : 'text-gray-400'}`}>
                        {grn.rejectedQty}
                      </div>
                    </td>
                    <td>
                      <div className="font-semibold text-gray-900">{formatCurrency(grn.invoiceValue)}</div>
                    </td>
                    <td>
                      <div className="space-y-1">
                        <span className={`px-1.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded border ${getStatusBadge(grn.status)}`}>
                          {formatStatus(grn.status)}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className={`px-2 py-0.5 text-xs font-medium rounded ${getQualityBadge(grn.qualityStatus)}`}>
                            QC: {(grn.qualityStatus ?? '').charAt(0).toUpperCase() + (grn.qualityStatus ?? '').slice(1)}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="text-gray-900">{grn.inspector}</div>
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleView(grn.id)}
                          className="h-7 w-7"
                          title="View Details"
                        >
                          <Eye />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleEdit(grn.id)}
                          className="h-7 w-7"
                          title="Edit GRN"
                        >
                          <Edit2 />
                        </Button>
                        {grn.status === 'under_inspection' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleInspection(grn.id)}
                            disabled={submitting}
                            className="h-7 w-7"
                            title="Quality Inspection"
                          >
                            <ClipboardCheck />
                          </Button>
                        )}
                        {(grn.status === 'under_inspection' || grn.status === 'partially_accepted') && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleAcceptReject(grn.id)}
                            disabled={submitting}
                            className="h-7 w-7"
                            title="Accept/Reject"
                          >
                            <CheckCircle />
                          </Button>
                        )}
                        {(grn.status === 'accepted' || grn.status === 'partially_accepted') && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handlePostToInventory(grn.id)}
                            disabled={submitting}
                            className="h-7 w-7"
                            title="Post to Inventory"
                          >
                            <Package />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handlePrint(grn.id)}
                          className="h-7 w-7"
                          title="Print GRN"
                        >
                          <Printer />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleHistory(grn.id)}
                          className="h-7 w-7"
                          title="View History"
                        >
                          <History />
                        </Button>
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

      {/* GRN Modals */}
      <CreateGRNModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={() => {
          // Full create flow (PO selection + line items) lives on the dedicated page.
          setIsCreateModalOpen(false)
          router.push('/procurement/grn/add')
        }}
      />

      <ViewGRNDetailsModal
        isOpen={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        grn={selectedGRN ? {
          id: selectedGRN.id,
          grnNumber: selectedGRN.grnNumber,
          poNumber: selectedGRN.poNumber,
          vendorName: selectedGRN.vendorName,
          receiptDate: selectedGRN.receiptDate,
          itemsCount: selectedGRN.itemsCount,
          orderedQty: selectedGRN.orderedQty,
          receivedQty: selectedGRN.receivedQty,
          acceptedQty: selectedGRN.acceptedQty,
          rejectedQty: selectedGRN.rejectedQty,
          invoiceValue: selectedGRN.invoiceValue,
          status: selectedGRN.status,
          inspector: selectedGRN.inspector,
          inspectionDate: selectedGRN.inspectionDate,
          qualityStatus: selectedGRN.qualityStatus,
          discrepancyNotes: selectedGRN.discrepancyNotes
        } as GRNData : null}
      />

      <EditGRNModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        grn={selectedGRN ? {
          id: selectedGRN.id,
          grnNumber: selectedGRN.grnNumber,
          poNumber: selectedGRN.poNumber,
          vendorName: selectedGRN.vendorName,
          receiptDate: selectedGRN.receiptDate,
          itemsCount: selectedGRN.itemsCount,
          orderedQty: selectedGRN.orderedQty,
          receivedQty: selectedGRN.receivedQty,
          acceptedQty: selectedGRN.acceptedQty,
          rejectedQty: selectedGRN.rejectedQty,
          invoiceValue: selectedGRN.invoiceValue,
          status: selectedGRN.status,
          inspector: selectedGRN.inspector,
          inspectionDate: selectedGRN.inspectionDate,
          qualityStatus: selectedGRN.qualityStatus,
          discrepancyNotes: selectedGRN.discrepancyNotes
        } as GRNData : null}
        onSubmit={() => {
          // Full edit flow (line items + QC) lives on the dedicated page.
          const id = selectedGRN?.id
          setIsEditModalOpen(false)
          if (id) router.push(`/procurement/grn/edit/${id}`)
        }}
      />

      <QualityInspectionModal
        isOpen={isInspectionModalOpen}
        onClose={() => setIsInspectionModalOpen(false)}
        grn={selectedGRN ? {
          id: selectedGRN.id,
          grnNumber: selectedGRN.grnNumber,
          poNumber: selectedGRN.poNumber,
          vendorName: selectedGRN.vendorName
        } as GRNData : null}
        onSubmit={(data) => handleInspectionSubmit(data.overallResult)}
      />

      <AcceptRejectGRNModal
        isOpen={isAcceptRejectModalOpen}
        onClose={() => setIsAcceptRejectModalOpen(false)}
        grn={selectedGRN ? {
          id: selectedGRN.id,
          grnNumber: selectedGRN.grnNumber,
          poNumber: selectedGRN.poNumber,
          vendorName: selectedGRN.vendorName,
          receivedQty: selectedGRN.receivedQty,
          acceptedQty: selectedGRN.acceptedQty,
          rejectedQty: selectedGRN.rejectedQty
        } as GRNData : null}
        action="accept"
        onSubmit={(action, data) => handleAcceptRejectSubmit(action, data?.reason ?? '')}
      />

      <PostToInventoryModal
        isOpen={isPostToInventoryModalOpen}
        onClose={() => setIsPostToInventoryModalOpen(false)}
        grn={selectedGRN ? {
          id: selectedGRN.id,
          grnNumber: selectedGRN.grnNumber,
          poNumber: selectedGRN.poNumber,
          vendorName: selectedGRN.vendorName,
          acceptedQty: selectedGRN.acceptedQty
        } as GRNData : null}
        onSubmit={() => handlePostToInventorySubmit()}
      />

      <PrintGRNModal
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        grn={selectedGRN ? {
          id: selectedGRN.id,
          grnNumber: selectedGRN.grnNumber,
          poNumber: selectedGRN.poNumber,
          vendorName: selectedGRN.vendorName,
          receiptDate: selectedGRN.receiptDate,
          itemsCount: selectedGRN.itemsCount,
          orderedQty: selectedGRN.orderedQty,
          receivedQty: selectedGRN.receivedQty,
          acceptedQty: selectedGRN.acceptedQty,
          rejectedQty: selectedGRN.rejectedQty,
          invoiceValue: selectedGRN.invoiceValue,
          status: selectedGRN.status
        } as GRNData : null}
      />

      <ExportGRNsModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        onSubmit={(_options: any) => {
          exportToCsv('goods-receipt-notes', filteredGRNs as unknown as Record<string, unknown>[])
          setIsExportModalOpen(false)
        }}
      />

      <GRNHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        grn={selectedGRN ? {
          id: selectedGRN.id,
          grnNumber: selectedGRN.grnNumber,
          poNumber: selectedGRN.poNumber,
          vendorName: selectedGRN.vendorName
        } as GRNData : null}
      />
    </div>
  )
}
