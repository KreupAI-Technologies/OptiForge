'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react'
import { WarehouseOptions } from '@/components/ui/MasterOptions';
import {
  Search,
  Download,
  Eye,
  Edit,
  CheckCircle,
  Package,
  Truck,
  Banknote,
  Plus,
  Filter,
  Trash2,
} from 'lucide-react'
import {
  CreateTransferModal,
  ViewTransferDetailsModal,
  ApproveTransferModal,
  DispatchTransferModal,
  ReceiveTransferModal,
  TransferHistoryModal,
  CreateTransferData,
  Transfer,
  ApproveTransferData,
  DispatchTransferData,
  ReceiveTransferData
} from '@/components/inventory/InventoryTransferModals'
import { inventoryService } from '@/services/InventoryService'
import { exportToCsv, printCurrentView } from '@/lib/export'
import { compactMoney, companyCurrency } from '@/lib/currency';

interface StockTransfer {
  id: string
  transferId: string
  fromWarehouse: string
  toWarehouse: string
  itemsCount: number
  totalQuantity: number
  transferDate: string
  expectedDelivery: string
  status: 'draft' | 'approved' | 'in_transit' | 'received' | 'cancelled'
  initiatedBy: string
  approvedBy: string
  totalValue: number
  transportMode: string
  vehicleNumber: string
  driverName: string
}

const InventoryTransfersPage = () => {
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [locationFilter, setLocationFilter] = useState('all')

  // Modal state hooks
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isViewDetailsOpen, setIsViewDetailsOpen] = useState(false)
  const [isApproveOpen, setIsApproveOpen] = useState(false)
  const [isDispatchOpen, setIsDispatchOpen] = useState(false)
  const [isReceiveOpen, setIsReceiveOpen] = useState(false)
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const [selectedTransfer, setSelectedTransfer] = useState<Transfer | null>(null)

  // Loading and data states
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [transfers, setTransfers] = useState<StockTransfer[]>([])

  // Fetch transfers on mount
  useEffect(() => {
    fetchTransfers()
  }, [])

  // Map the raw backend TransferStatus (string enum: 'Draft', 'Submitted',
  // 'In Transit', 'Partially Received', 'Received', 'Cancelled', 'Rejected')
  // to the coarse status the table renders.
  const mapStatus = (raw: string): 'draft' | 'approved' | 'in_transit' | 'received' | 'cancelled' => {
    switch (raw) {
      case 'Draft':
        return 'draft'
      case 'Submitted':
        return 'approved'
      case 'In Transit':
        return 'in_transit'
      case 'Partially Received':
      case 'Received':
        return 'received'
      case 'Cancelled':
      case 'Rejected':
        return 'cancelled'
      default:
        return 'draft'
    }
  }

  const fetchTransfers = async () => {
    try {
      setLoading(true)
      setError(null)
      const transferData = await inventoryService.getStockTransfers()

      // Map raw ORM rows to the page's table format defensively.
      const mappedTransfers: StockTransfer[] = (transferData || []).map((t: any) => {
        const lines: any[] = Array.isArray(t.lines) ? t.lines : []
        const totalQuantity = lines.reduce(
          (sum, l) => sum + Number(l?.requestedQuantity ?? 0),
          0
        )
        return {
          id: t.id,
          transferId: t.transferNumber ?? '',
          fromWarehouse: t.fromWarehouseName ?? t.fromWarehouseId ?? '',
          toWarehouse: t.toWarehouseName ?? t.toWarehouseId ?? '',
          itemsCount: t.totalLines ?? lines.length,
          totalQuantity: t.totalQuantity ?? totalQuantity,
          transferDate: (t.transferDate ?? '').toString().split('T')[0],
          expectedDelivery: (t.expectedReceiptDate ?? '').toString().split('T')[0],
          status: mapStatus(t.status),
          initiatedBy: t.requestedByName ?? '',
          approvedBy: t.approvedByName ?? '',
          totalValue: Number(t.totalValue ?? 0),
          transportMode: t.transportMode ?? 'Road',
          vehicleNumber: t.vehicleNumber ?? '',
          driverName: t.driverName ?? ''
        }
      })

      setTransfers(mappedTransfers)
    } catch (err) {
      console.error('Failed to fetch transfers:', err)
      setError('Failed to load transfers. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  // Calculate stats from fetched data
  const pendingCount = transfers.filter(t => t.status === 'draft' || t.status === 'approved').length
  const inTransitCount = transfers.filter(t => t.status === 'in_transit').length
  const completedCount = transfers.filter(t => t.status === 'received').length
  const totalValue = transfers.reduce((sum, t) => sum + (Number(t.totalValue) || 0), 0)

  const stats = [
    {
      title: 'Pending Transfers',
      value: pendingCount.toString(),
      icon: Package,
      gradient: 'bg-orange-600'
    },
    {
      title: 'In Transit',
      value: inTransitCount.toString(),
      icon: Truck,
      gradient: 'bg-primary-600'
    },
    {
      title: 'Completed',
      value: completedCount.toString(),
      icon: CheckCircle,
      gradient: 'bg-green-600'
    },
    {
      title: 'Total Value',
      value: totalValue > 1000000 ? `${compactMoney(totalValue)}` : `${compactMoney(totalValue)}`,
      icon: Banknote,
      gradient: 'bg-primary-600'
    }
  ]

  const getStatusColor = (status: string) => {
    const colors = {
      draft: 'bg-gray-100 text-gray-800',
      approved: 'bg-blue-100 text-blue-800',
      in_transit: 'bg-yellow-100 text-yellow-800',
      received: 'bg-green-100 text-green-800',
      cancelled: 'bg-red-100 text-red-800'
    }
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800'
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      maximumFractionDigits: 0
    }).format(amount)
  }

  const filteredTransfers = transfers.filter(transfer => {
    const matchesSearch =
      (transfer.transferId ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (transfer.fromWarehouse ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (transfer.toWarehouse ?? '').toLowerCase().includes(searchQuery.toLowerCase())

    const matchesStatus = statusFilter === 'all' || transfer.status === statusFilter
    const matchesLocation = locationFilter === 'all' ||
      (transfer.fromWarehouse ?? '').toLowerCase().includes(locationFilter.toLowerCase())

    return matchesSearch && matchesStatus && matchesLocation
  })


  const historyTransfers: Transfer[] = transfers.map((t) => ({
    id: t.id,
    transferNumber: t.transferId,
    status: (t.status === 'in_transit' ? 'in-transit' : t.status) as Transfer['status'],
    priority: 'normal',
    transferType: t.transportMode || '',
    fromLocation: { warehouse: t.fromWarehouse },
    toLocation: { warehouse: t.toWarehouse },
    transferDate: t.transferDate,
    expectedDelivery: t.expectedDelivery,
    reason: '',
    items: [],
    timeline: [],
    createdBy: t.initiatedBy,
    createdDate: t.transferDate,
    approvedBy: t.approvedBy || undefined,
    value: t.totalValue,
  }))

  const handleExport = () => {
    exportToCsv('stock-transfers', filteredTransfers as unknown as Record<string, unknown>[])
  }

  const handleApprove = async (transferId: string) => {
    try {
      setSubmitting(true)
      setActionError(null)
      await inventoryService.approveStockTransfer(transferId)
      await fetchTransfers()
    } catch (err) {
      console.error('Failed to approve transfer:', err)
      setActionError('Failed to approve transfer. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  // No dedicated delete endpoint for a draft transfer — the backend exposes
  // /cancel as the way to void a transfer, so a "delete" maps to cancel.
  const handleDelete = async (transferId: string) => {
    try {
      setSubmitting(true)
      setActionError(null)
      await inventoryService.cancelStockTransfer(transferId)
      await fetchTransfers()
    } catch (err) {
      console.error('Failed to cancel transfer:', err)
      setActionError('Failed to cancel transfer. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  // Modal handler functions
  const handleCreateTransfer = () => {
    setIsCreateOpen(true)
  }

  const handleCreateTransferSubmit = async (data: CreateTransferData, _isDraft: boolean) => {
    try {
      setSubmitting(true)
      setActionError(null)
      // Map the modal form to the backend CreateStockTransferDto shape.
      await inventoryService.createStockTransfer({
        transferType: 'Warehouse to Warehouse',
        transferDate: data?.transferDate ?? new Date().toISOString().slice(0, 10),
        expectedReceiptDate: data?.expectedDelivery || undefined,
        fromWarehouseId: data?.fromWarehouse,
        toWarehouseId: data?.toWarehouse,
        purpose: data?.reason,
        lines: (data?.items ?? []).map((l, i) => ({
          lineNumber: i + 1,
          itemId: l?.itemId,
          itemCode: l?.itemCode ?? l?.itemId,
          itemName: l?.itemName,
          requestedQuantity: l?.transferQty ?? 0,
          uom: l?.uom,
          remarks: l?.batchNumber
            ? `Batch: ${l.batchNumber}`
            : undefined,
        })),
      })
      // Refresh the list after creating
      await fetchTransfers()
      setIsCreateOpen(false)
    } catch (err) {
      console.error('Failed to create transfer:', err)
      setActionError('Failed to create transfer. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleViewTransfer = (transfer: StockTransfer) => {
    // Convert StockTransfer to Transfer format
    const transferData: Transfer = {
      id: transfer.id,
      transferNumber: transfer.transferId,
      status: transfer.status === 'in_transit' ? 'in-transit' : transfer.status === 'received' ? 'completed' : transfer.status,
      priority: 'normal',
      transferType: 'warehouse',
      fromLocation: {
        warehouse: transfer.fromWarehouse,
        zone: '',
        bin: ''
      },
      toLocation: {
        warehouse: transfer.toWarehouse,
        zone: '',
        bin: ''
      },
      transferDate: transfer.transferDate,
      expectedDelivery: transfer.expectedDelivery,
      reason: 'Stock transfer',
      items: [],
      timeline: [
        {
          event: 'Transfer Created',
          date: transfer.transferDate,
          user: transfer.initiatedBy,
          notes: ''
        }
      ],
      createdBy: transfer.initiatedBy,
      createdDate: transfer.transferDate,
      approvedBy: transfer.approvedBy || undefined,
      value: transfer.totalValue
    }
    setSelectedTransfer(transferData)
    setIsViewDetailsOpen(true)
  }

  const handleApproveTransfer = () => {
    setIsViewDetailsOpen(false)
    setIsApproveOpen(true)
  }

  const handleApproveSubmit = async (data: ApproveTransferData) => {
    if (!selectedTransfer) {
      setIsApproveOpen(false)
      return
    }
    try {
      setSubmitting(true)
      setActionError(null)
      // No dedicated reject endpoint exists; a rejection voids the transfer
      // via /cancel. Approve uses /approve.
      if (data.decision === 'reject') {
        await inventoryService.cancelStockTransfer(selectedTransfer.id)
      } else {
        await inventoryService.approveStockTransfer(selectedTransfer.id)
      }
      await fetchTransfers()
    } catch (err) {
      console.error('Failed to process transfer approval:', err)
      setActionError('Failed to process transfer. Please try again.')
    } finally {
      setSubmitting(false)
      setIsApproveOpen(false)
    }
  }

  const handleDispatch = () => {
    setIsViewDetailsOpen(false)
    setIsDispatchOpen(true)
  }

  const handleDispatchSubmit = async (_data: DispatchTransferData) => {
    if (!selectedTransfer) {
      setIsDispatchOpen(false)
      return
    }
    try {
      setSubmitting(true)
      setActionError(null)
      await inventoryService.dispatchStockTransfer(selectedTransfer.id)
      await fetchTransfers()
    } catch (err) {
      console.error('Failed to dispatch transfer:', err)
      setActionError('Failed to dispatch transfer. Please try again.')
    } finally {
      setSubmitting(false)
      setIsDispatchOpen(false)
    }
  }

  const handleReceive = () => {
    setIsViewDetailsOpen(false)
    setIsReceiveOpen(true)
  }

  const handleReceiveSubmit = async (data: ReceiveTransferData) => {
    if (!selectedTransfer) {
      setIsReceiveOpen(false)
      return
    }
    try {
      setSubmitting(true)
      setActionError(null)
      // The API takes quantities per transfer line; lines the form did not
      // list are received in full. Damaged quantity is written off from transit.
      const full = await inventoryService.getStockTransfer(selectedTransfer.id)
      const lineByItem = new Map<string, any>((full?.lines ?? []).map((l: any) => [String(l.itemId), l]))
      await inventoryService.receiveStockTransfer(selectedTransfer.id, {
        lines: (data?.itemsReceived ?? [])
          .filter((item) => lineByItem.has(String(item?.itemId)))
          .map((item) => {
            const qty = Number(item?.receivedQuantity ?? 0)
            const lineId = lineByItem.get(String(item.itemId)).id
            return item?.condition === 'damaged'
              ? { lineId, receivedQuantity: 0, damageQuantity: qty }
              : { lineId, receivedQuantity: qty }
          }),
        remarks: data?.qcNotes || undefined,
      })
      await fetchTransfers()
    } catch (err) {
      console.error('Failed to receive transfer:', err)
      setActionError('Failed to receive transfer. Please try again.')
    } finally {
      setSubmitting(false)
      setIsReceiveOpen(false)
    }
  }

  // No reject-receipt endpoint exists; rejecting a receipt voids the transfer
  // via /cancel.
  const handleReceiveReject = async () => {
    if (selectedTransfer) {
      try {
        setSubmitting(true)
        setActionError(null)
        await inventoryService.cancelStockTransfer(selectedTransfer.id)
        await fetchTransfers()
      } catch (err) {
        console.error('Failed to reject transfer receipt:', err)
        setActionError('Failed to reject transfer. Please try again.')
      } finally {
        setSubmitting(false)
      }
    }
    setIsReceiveOpen(false)
    setIsViewDetailsOpen(true)
  }

  const handleViewHistory = () => {
    setIsHistoryOpen(true)
  }

  const handleHistoryViewDetails = (transfer: Transfer) => {
    // Convert Transfer type to StockTransfer for view handler
    const stockTransfer: StockTransfer = {
      id: transfer.id,
      transferId: transfer.transferNumber,
      fromWarehouse: transfer.fromLocation.warehouse,
      toWarehouse: transfer.toLocation.warehouse,
      itemsCount: transfer.items?.length || 0,
      totalQuantity: transfer.items?.reduce((sum, item) => sum + (item.quantity || 0), 0) || 0,
      transferDate: transfer.transferDate,
      expectedDelivery: transfer.expectedDelivery,
      status: (transfer.status === 'in-transit' ? 'in_transit' : transfer.status) as 'draft' | 'approved' | 'in_transit' | 'received' | 'cancelled',
      initiatedBy: transfer.createdBy,
      approvedBy: transfer.approvedBy || '',
      totalValue: transfer.value || 0,
      transportMode: 'Road',
      vehicleNumber: '',
      driverName: ''
    }
    handleViewTransfer(stockTransfer)
    setIsHistoryOpen(false)
  }

  const handleEdit = () => {
    setIsViewDetailsOpen(false)
    setIsCreateOpen(true)
  }

  const handleCancel = async () => {
    if (selectedTransfer) {
      try {
        setSubmitting(true)
        setActionError(null)
        await inventoryService.cancelStockTransfer(selectedTransfer.id)
        await fetchTransfers()
      } catch (err) {
        console.error('Failed to cancel transfer:', err)
        setActionError('Failed to cancel transfer. Please try again.')
      } finally {
        setSubmitting(false)
      }
    }
    setIsViewDetailsOpen(false)
  }

  if (loading) {
    return (
      <div className="w-full min-h-screen px-3 py-2 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          <p className="mt-3 text-gray-600">Loading transfers...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="w-full min-h-screen px-3 py-2 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-600 mb-2">{error}</p>
          <Button
            onClick={fetchTransfers}
          >
            Retry
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full min-h-screen px-3 py-2">
      <div className="max-w-[1600px] space-y-2">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          {stats.map((stat, index) => {
            return (
              <div
                key={index}
                className="rounded-lg border border-gray-200 bg-white p-3"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-600">{stat.title}</p>
                    <p className="mt-0.5 text-xl font-semibold tabular-nums text-gray-900">{stat.value}</p>
                  </div>
                  <stat.icon className="h-4 w-4 text-gray-400" />
                </div>
              </div>
            )
          })}
        </div>

        <div className="flex justify-between items-center">
          <h1 className="text-xl font-semibold text-gray-900">Inventory Transfers</h1>
          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={handleViewHistory}
            >
              <Filter />
              View History
            </Button>
            <Button
              variant="outline"
              onClick={handleExport}
            >
              <Download />
              Export Report
            </Button>
            <Button
              onClick={handleCreateTransfer}
              disabled={submitting}
            >
              <Plus />
              Create Transfer
            </Button>
          </div>
        </div>

        {actionError && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <span>{actionError}</span>
            <button
              onClick={() => setActionError(null)}
              className="text-red-600 hover:text-red-800 font-medium"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Filters and Search */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex flex-col lg:flex-row gap-2">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input
                type="text"
                placeholder="Search by transfer ID or warehouse..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Status</option>
                <option value="draft">Draft</option>
                <option value="approved">Approved</option>
                <option value="in_transit">In Transit</option>
                <option value="received">Received</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All From Locations</option>
                <WarehouseOptions valueKey="name" />
              </select>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-24rem)]">
            <DataGrid search={false}>
              <thead>
                <tr>
                  <th>
                    Transfer ID
                  </th>
                  <th>
                    From Warehouse
                  </th>
                  <th>
                    To Warehouse
                  </th>
                  <th>
                    Items Count
                  </th>
                  <th>
                    Total Quantity
                  </th>
                  <th>
                    Transfer Date
                  </th>
                  <th>
                    Expected Delivery
                  </th>
                  <th>
                    Status
                  </th>
                  <th>
                    Initiated By
                  </th>
                  <th>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredTransfers.map((transfer) => (
                  <tr
                    key={transfer.id}
                    className="cursor-pointer"
                    onClick={() => handleViewTransfer(transfer)}
                  >
                    <td>
                      <div className="font-medium text-gray-900">{transfer.transferId}</div>
                    </td>
                    <td>
                      <div className="text-gray-900">{transfer.fromWarehouse}</div>
                    </td>
                    <td>
                      <div className="text-gray-900">{transfer.toWarehouse}</div>
                    </td>
                    <td>
                      <div className="text-gray-900 font-medium">{transfer.itemsCount} items</div>
                    </td>
                    <td>
                      <div className="text-gray-900 font-medium">{(transfer.totalQuantity ?? 0).toLocaleString()}</div>
                    </td>
                    <td>
                      <div className="text-gray-600">{transfer.transferDate}</div>
                    </td>
                    <td>
                      <div className="text-gray-600">{transfer.expectedDelivery}</div>
                    </td>
                    <td>
                      <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(transfer.status)}`}>
                        {(transfer.status ?? '').replace('_', ' ').charAt(0).toUpperCase() + (transfer.status ?? '').replace('_', ' ').slice(1)}
                      </span>
                    </td>
                    <td>
                      <div className="text-gray-900">{transfer.initiatedBy}</div>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleViewTransfer(transfer)
                          }}
                          className="h-7 w-7"
                          title="View Details"
                        >
                          <Eye />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleViewTransfer(transfer)
                            setTimeout(() => handleEdit(), 100)
                          }}
                          className="h-7 w-7"
                          title="Edit Transfer"
                        >
                          <Edit />
                        </Button>
                        {transfer.status === 'draft' && (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleApprove(transfer.id)
                              }}
                              className="h-7 w-7"
                              title="Approve Transfer"
                            >
                              <CheckCircle />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation()
                                if (confirm(`Delete transfer ${transfer.transferId}? This action cannot be undone.`)) {
                                  handleDelete(transfer.id)
                                }
                              }}
                              className="text-red-700 h-7 w-7"
                              title="Delete Transfer"
                            >
                              <Trash2 />
                            </Button>
                          </>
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

        {/* Modal Components */}
        <CreateTransferModal
          isOpen={isCreateOpen}
          onClose={() => {
            setIsCreateOpen(false)
            setSelectedTransfer(null)
          }}
          onSubmit={handleCreateTransferSubmit}
        />

        <ViewTransferDetailsModal
          isOpen={isViewDetailsOpen}
          onClose={() => {
            setIsViewDetailsOpen(false)
            setSelectedTransfer(null)
          }}
          transfer={selectedTransfer}
          onEdit={handleEdit}
          onApprove={handleApproveTransfer}
          onReject={() => {
            setIsViewDetailsOpen(false)
            setIsApproveOpen(true)
          }}
          onDispatch={handleDispatch}
          onReceive={handleReceive}
          onCancel={handleCancel}
          onPrint={() => printCurrentView()}
        />

        <ApproveTransferModal
          isOpen={isApproveOpen}
          onClose={() => {
            setIsApproveOpen(false)
            setIsViewDetailsOpen(true)
          }}
          onSubmit={handleApproveSubmit}
          transfer={selectedTransfer}
        />

        <DispatchTransferModal
          isOpen={isDispatchOpen}
          onClose={() => {
            setIsDispatchOpen(false)
            setIsViewDetailsOpen(true)
          }}
          onSubmit={handleDispatchSubmit}
          transfer={selectedTransfer}
        />

        <ReceiveTransferModal
          isOpen={isReceiveOpen}
          onClose={() => {
            setIsReceiveOpen(false)
            setIsViewDetailsOpen(true)
          }}
          onSubmit={handleReceiveSubmit}
          onReject={handleReceiveReject}
          transfer={selectedTransfer}
        />

        <TransferHistoryModal
          isOpen={isHistoryOpen}
          onClose={() => setIsHistoryOpen(false)}
          transfers={historyTransfers}
          onViewDetails={handleHistoryViewDetails}
          onExport={() => exportToCsv('stock-transfer-history', filteredTransfers as unknown as Record<string, unknown>[])}
        />
      </div>
    </div>
  )
}

export default InventoryTransfersPage
