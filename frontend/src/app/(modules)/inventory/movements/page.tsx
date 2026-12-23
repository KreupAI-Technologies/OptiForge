'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect, useMemo } from 'react'
import { WarehouseOptions } from '@/components/ui/MasterOptions';
import { inventoryService } from '@/services/InventoryService'
import { groupByWarehouse } from '@/components/inventory/StockPickers'
import {
  Search,
  Filter,
  Download,
  Eye,
  Edit,
  TrendingUp,
  TrendingDown,
  RefreshCw,
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Package,
  Send,
  RotateCcw,
  History
} from 'lucide-react'
import {
  ReceiveStockModal,
  IssueStockModal,
  RecordReturnModal,
  ViewMovementDetailsModal,
  MovementHistoryModal,
  ReceiveStockData,
  IssueStockData,
  ReturnStockData,
  Movement
} from '@/components/inventory/InventoryMovementModals'
import { dateText } from '@/lib/date-text'
import { exportToCsv } from '@/lib/export'
import { EmptyState } from '@/components/ui/EmptyState'

interface InventoryMovement {
  id: string
  movementId: string
  itemCode: string
  itemName: string
  movementType: 'inbound' | 'outbound' | 'adjustment' | 'transfer'
  quantity: number
  fromLocation: string
  toLocation: string
  date: string
  referenceDoc: string
  status: 'completed' | 'pending' | 'cancelled'
  initiatedBy: string
  remarks: string
  unitOfMeasure: string
  cost: number
}

/** Which way a stock entry moves goods. Reconciliation, opening stock and repacking are adjustments. */
const movementTypeOf = (entry: any): InventoryMovement['movementType'] => {
  if (/transfer/i.test(entry.entryType ?? '')) return 'transfer'
  if (/reconciliation|opening|repack/i.test(entry.entryType ?? '')) return 'adjustment'
  if (entry.movementDirection === 'In') return 'inbound'
  if (entry.movementDirection === 'Out') return 'outbound'
  return 'adjustment'
}

/** A stock entry holds its items on lines; the list shows the first and says how many follow. */
const lineSummary = (lines: any[]) => ({
  itemCode: lines[0]?.itemCode ?? '',
  itemName: lines.length > 1 ? `${lines[0].itemName ?? ''} + ${lines.length - 1} more` : (lines[0]?.itemName ?? ''),
  quantity: lines.reduce((sum, l) => sum + (Number(l.quantity) || 0), 0),
  unitOfMeasure: new Set(lines.map((l) => l.uom)).size === 1 ? (lines[0].uom ?? '') : '',
})

const InventoryMovementsPage = () => {
  const [searchQuery, setSearchQuery] = useState('')
  // Deep links (e.g. an item's "Movement History") pre-fill the search: ?search=CODE
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('search')
    if (q) setSearchQuery(q)
  }, [])
  const [movementTypeFilter, setMovementTypeFilter] = useState('all')
  const [locationFilter, setLocationFilter] = useState('all')

  // Modal states
  const [isReceiveOpen, setIsReceiveOpen] = useState(false)
  const [isIssueOpen, setIsIssueOpen] = useState(false)
  const [isReturnOpen, setIsReturnOpen] = useState(false)
  const [isViewDetailsOpen, setIsViewDetailsOpen] = useState(false)
  const [isHistoryOpen, setIsHistoryOpen] = useState(false)
  const [selectedMovement, setSelectedMovement] = useState<Movement | null>(null)

  const [movements, setMovements] = useState<InventoryMovement[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)

  // Write-action feedback (submitting / success / error) shared across the
  // receive / issue / return / edit handlers.
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [actionSuccess, setActionSuccess] = useState<string | null>(null)

  // Edit-remarks modal state (replaces the interim window.prompt flow).
  const [editMovement, setEditMovement] = useState<InventoryMovement | null>(null)
  const [editRemarks, setEditRemarks] = useState('')

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setIsLoading(true)
      setLoadError(null)
      try {
        // GET /inventory/stock-entries -> stock movements (bare array).
        const raw = (await inventoryService.getStockEntries()) as any[]
        const statusMap: Record<string, InventoryMovement['status']> = {
          Completed: 'completed', Posted: 'completed', Approved: 'completed', Done: 'completed',
          Pending: 'pending', Draft: 'pending', Submitted: 'pending',
          Cancelled: 'cancelled', Canceled: 'cancelled', Rejected: 'cancelled',
        }
        const mapped: InventoryMovement[] = (raw || []).map((e: any, i: number) => ({
          id: String(e.id ?? i),
          movementId: e.entryNumber ?? e.movementId ?? e.documentNumber ?? e.id ?? '',
          ...lineSummary(e.lines ?? []),
          movementType: movementTypeOf(e),
          fromLocation: e.fromLocation ?? e.sourceLocation ?? e.fromWarehouseName ?? '',
          toLocation: e.toLocation ?? e.destinationLocation ?? e.toWarehouseName ?? e.warehouseName ?? '',
          date: dateText(e.postingDate ?? e.createdAt),
          referenceDoc: e.referenceNumber ?? e.referenceDoc ?? e.reference ?? '',
          status: statusMap[e.status] ?? 'pending',
          initiatedBy: e.createdBy ?? e.initiatedBy ?? e.createdByName ?? '',
          remarks: e.remarks ?? e.notes ?? '',
          cost: Number(e.totalValue ?? e.totalCost ?? e.unitCost ?? e.cost ?? e.valuationRate ?? 0),
        }))
        if (!cancelled) setMovements(mapped)
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load stock movements')
          setMovements([])
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey])

  // Derive summary stat cards from the loaded movements list.
  const stats = useMemo(() => {
    const count = (t: InventoryMovement['movementType']) =>
      movements.filter((m) => m.movementType === t).length
    return [
      {
        title: 'Total Movements',
        value: (movements.length ?? 0).toLocaleString(),
        change: '',
        trend: 'up',
        gradient: 'bg-primary-600'
      },
      {
        title: 'Inbound',
        value: count('inbound').toLocaleString(),
        change: '',
        trend: 'up',
        gradient: 'bg-green-600'
      },
      {
        title: 'Outbound',
        value: count('outbound').toLocaleString(),
        change: '',
        trend: 'up',
        gradient: 'bg-primary-600'
      },
      {
        title: 'Adjusted',
        value: count('adjustment').toLocaleString(),
        change: '',
        trend: 'down',
        gradient: 'bg-orange-600'
      }
    ]
  }, [movements])

  const getMovementTypeColor = (type: string) => {
    const colors = {
      inbound: 'bg-green-100 text-green-800',
      outbound: 'bg-blue-100 text-blue-800',
      adjustment: 'bg-yellow-100 text-yellow-800',
      transfer: 'bg-purple-100 text-purple-800'
    }
    return colors[type as keyof typeof colors] || 'bg-gray-100 text-gray-800'
  }

  const getMovementTypeIcon = (type: string) => {
    switch (type) {
      case 'inbound':
        return <TrendingUp className="w-4 h-4" />
      case 'outbound':
        return <TrendingDown className="w-4 h-4" />
      case 'adjustment':
        return <RefreshCw className="w-4 h-4" />
      case 'transfer':
        return <ArrowRightLeft className="w-4 h-4" />
      default:
        return null
    }
  }

  const getStatusColor = (status: string) => {
    const colors = {
      completed: 'bg-green-100 text-green-800',
      pending: 'bg-yellow-100 text-yellow-800',
      cancelled: 'bg-red-100 text-red-800'
    }
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800'
  }

  const filteredMovements = movements.filter(movement => {
    const matchesSearch =
      (movement.movementId ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (movement.itemCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (movement.itemName ?? '').toLowerCase().includes(searchQuery.toLowerCase())

    const matchesType = movementTypeFilter === 'all' || movement.movementType === movementTypeFilter
    const matchesLocation = locationFilter === 'all' ||
      (movement.fromLocation ?? '').toLowerCase().includes(locationFilter.toLowerCase()) ||
      (movement.toLocation ?? '').toLowerCase().includes(locationFilter.toLowerCase())

    return matchesSearch && matchesType && matchesLocation
  })


  const handleExport = () => {
    exportToCsv('inventory-movements', filteredMovements)
  }

  // Modal handlers
  const handleReceiveStock = () => {
    setIsReceiveOpen(true)
  }

  const handleReceiveStockSubmit = async (data: any) => {
    setIsSubmitting(true)
    setActionError(null)
    setActionSuccess(null)
    try {
      const today = new Date().toISOString().slice(0, 10)
      const items: any[] = data.items ?? []
      // One entry per target warehouse (an entry has one target warehouse).
      for (const group of groupByWarehouse(items, (l: any) => l.warehouse)) {
        await inventoryService.createStockEntry({
          entryType: 'Material Receipt',
          postingDate: data.receiptDate || today,
          toWarehouseId: group.warehouseId,
          supplierName: data.supplier || undefined,
          referenceNumber: data.deliveryNoteNumber || data.poReference || undefined,
          remarks: [data.notes, data.poReference ? `PO ${data.poReference}` : ''].filter(Boolean).join(' · ') || undefined,
          lines: (group.lines ?? []).map((l: any, i: number) => ({
            lineNumber: i + 1,
            itemId: l.itemId,
            itemCode: l.itemCode,
            itemName: l.itemName,
            quantity: Number(l.receivedQuantity) || 0,
            uom: l.uom,
            batchNumber: l.batchNumber || undefined,
          })),
        })
      }
      setIsReceiveOpen(false)
      setActionSuccess('Stock receipt recorded successfully.')
      setRefreshKey((k) => k + 1)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to receive stock.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleIssueStock = () => {
    setIsIssueOpen(true)
  }

  const handleIssueStockSubmit = async (data: any) => {
    setIsSubmitting(true)
    setActionError(null)
    setActionSuccess(null)
    try {
      const today = new Date().toISOString().slice(0, 10)
      const items: any[] = data.items ?? []
      for (const group of groupByWarehouse(items, (l: any) => l.fromWarehouse)) {
        await inventoryService.createStockEntry({
          entryType: data.issueType === 'production' ? 'Production Issue' : 'Material Issue',
          postingDate: data.issueDate || today,
          fromWarehouseId: group.warehouseId,
          referenceNumber: data.departmentWorkOrder || undefined,
          remarks: [`Issued to ${data.issuedTo}`, data.notes].filter(Boolean).join(' · '),
          lines: (group.lines ?? []).map((l: any, i: number) => ({
            lineNumber: i + 1,
            itemId: l.itemId,
            itemCode: l.itemCode,
            itemName: l.itemName,
            quantity: Number(l.issueQuantity) || 0,
            uom: l.uom,
            batchNumber: l.batchNumber || undefined,
          })),
        })
      }
      setIsIssueOpen(false)
      setActionSuccess('Stock issue recorded successfully.')
      setRefreshKey((k) => k + 1)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to issue stock.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleRecordReturn = () => {
    setIsReturnOpen(true)
  }

  const handleRecordReturnSubmit = async (data: any) => {
    setIsSubmitting(true)
    setActionError(null)
    setActionSuccess(null)
    try {
      const today = new Date().toISOString().slice(0, 10)
      // Material coming back from an issue goes back in as a receipt that
      // points at the original issue entry.
      const items: any[] = (data.items ?? []).filter((l: any) => Number(l.returnQuantity) > 0)
      for (const group of groupByWarehouse(items, (l: any) => l.toWarehouse)) {
        await inventoryService.createStockEntry({
          entryType: 'Material Receipt',
          postingDate: data.returnDate || today,
          toWarehouseId: group.warehouseId,
          referenceType: 'Material Return',
          referenceNumber: data.originalIssueRef || undefined,
          remarks: [
            `Returned by ${data.returnedBy}`,
            data.returnReason,
            data.notes,
            ...(group.lines ?? []).map((l: any) => {
              const about = [l.condition, l.notes].filter(Boolean).join(', ')
              return about && `${l.itemCode}: ${about}`
            }),
          ].filter(Boolean).join(' · '),
          lines: (group.lines ?? []).map((l: any, i: number) => ({
            lineNumber: i + 1,
            itemId: l.itemId,
            itemCode: l.itemCode,
            itemName: l.itemName,
            quantity: Number(l.returnQuantity) || 0,
            uom: l.uom || 'PCS',
          })),
        })
      }
      setIsReturnOpen(false)
      setActionSuccess('Stock return recorded successfully.')
      setRefreshKey((k) => k + 1)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to record return.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const convertToMovement = (movement: InventoryMovement): Movement => {
    return {
      id: movement.id,
      movementNumber: movement.movementId,
      type: movement.movementType === 'inbound' ? 'receipt' :
        movement.movementType === 'outbound' ? 'issue' :
          movement.movementType === 'adjustment' ? 'transfer' : 'transfer',
      date: movement.date,
      status: movement.status === 'completed' ? 'completed' :
        movement.status === 'pending' ? 'draft' : 'cancelled',
      fromLocation: movement.fromLocation,
      toLocation: movement.toLocation,
      supplier: movement.fromLocation.includes('Supplier') ? movement.fromLocation : undefined,
      reference: movement.referenceDoc,
      items: [{
        itemCode: movement.itemCode,
        itemName: movement.itemName,
        quantity: movement.quantity,
        uom: movement.unitOfMeasure,
        location: movement.toLocation,
        cost: movement.cost
      }],
      createdBy: movement.initiatedBy,
      createdDate: movement.date
    }
  }

  const handleViewMovement = (movement: InventoryMovement) => {
    const movementData = convertToMovement(movement)
    setSelectedMovement(movementData)
    setIsViewDetailsOpen(true)
  }

  const handleViewMovementFromHistory = (movement: Movement) => {
    setSelectedMovement(movement)
    setIsViewDetailsOpen(true)
  }

  const handleViewHistory = () => {
    setIsHistoryOpen(true)
  }

  // Edit is limited to the mutable remarks field: the create modals have no
  // edit/initialData mode, so a full edit form is out of scope for this phase.
  // Persists via the existing PUT /inventory/stock-entries/:id endpoint.
  const handleEditMovement = (movement: InventoryMovement) => {
    setEditRemarks(movement.remarks)
    setEditMovement(movement)
  }

  const handleEditRemarksSubmit = async () => {
    if (!editMovement) return
    const nextRemarks = editRemarks
    if (nextRemarks === editMovement.remarks) {
      setEditMovement(null)
      return
    }
    setIsSubmitting(true)
    setActionError(null)
    setActionSuccess(null)
    try {
      await inventoryService.updateStockEntry(editMovement.id, { remarks: nextRemarks })
      setEditMovement(null)
      setActionSuccess('Movement updated successfully.')
      setRefreshKey((k) => k + 1)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to update movement.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="w-full min-h-screen px-3 py-2">
      <div className="max-w-[1600px] space-y-2">
        {loadError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {loadError}
          </div>
        )}
        {actionError && (
          <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <span>{actionError}</span>
            <button onClick={() => setActionError(null)} className="text-red-500 hover:text-red-700">×</button>
          </div>
        )}
        {actionSuccess && (
          <div className="flex items-center justify-between rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
            <span>{actionSuccess}</span>
            <button onClick={() => setActionSuccess(null)} className="text-green-500 hover:text-green-700">×</button>
          </div>
        )}
        {isSubmitting && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
            Saving movement…
          </div>
        )}
        {isLoading && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
            Loading movements…
          </div>
        )}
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
                </div>
              </div>
            )
          })}
        </div>

        <div className="flex justify-between items-center">
          <div className="flex gap-3">
            <Button
              onClick={handleReceiveStock}
              disabled={isSubmitting}
            >
              <Package />
              Receive Stock
            </Button>
            <Button
              onClick={handleIssueStock}
              disabled={isSubmitting}
            >
              <Send />
              Issue Stock
            </Button>
            <Button
              onClick={handleRecordReturn}
              disabled={isSubmitting}
            >
              <RotateCcw />
              Record Return
            </Button>
            <Button
              onClick={handleViewHistory}
            >
              <History />
              View History
            </Button>
          </div>
          <Button
            variant="outline"
            onClick={handleExport}
          >
            <Download />
            Export Report
          </Button>
        </div>

        {/* Filters and Search */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex flex-col lg:flex-row gap-2">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input
                type="text"
                placeholder="Search by movement ID, item code, or item name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={movementTypeFilter}
                onChange={(e) => setMovementTypeFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Movement Types</option>
                <option value="inbound">Inbound</option>
                <option value="outbound">Outbound</option>
                <option value="adjustment">Adjustment</option>
                <option value="transfer">Transfer</option>
              </select>
              <select
                value={locationFilter}
                onChange={(e) => setLocationFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Locations</option>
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
                    Movement ID
                  </th>
                  <th>
                    Item Code
                  </th>
                  <th>
                    Item Name
                  </th>
                  <th>
                    Movement Type
                  </th>
                  <th>
                    Quantity
                  </th>
                  <th>
                    From Location
                  </th>
                  <th>
                    To Location
                  </th>
                  <th>
                    Date
                  </th>
                  <th>
                    Reference Doc
                  </th>
                  <th>
                    Status
                  </th>
                  <th>
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredMovements.map((movement) => (
                  <tr
                    key={movement.id}
                    className="cursor-pointer"
                    onClick={() => handleViewMovement(movement)}
                  >
                    <td>
                      <div className="font-medium text-gray-900">{movement.movementId}</div>
                    </td>
                    <td>
                      <div className="text-gray-900">{movement.itemCode}</div>
                    </td>
                    <td>
                      <div className="text-gray-900">{movement.itemName}</div>
                    </td>
                    <td>
                      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${getMovementTypeColor(movement.movementType)}`}>
                        {getMovementTypeIcon(movement.movementType)}
                        {(movement.movementType ?? '').charAt(0).toUpperCase() + (movement.movementType ?? '').slice(1)}
                      </span>
                    </td>
                    <td>
                      <div className="text-gray-900 font-medium">
                        {movement.movementType === 'inbound' ? '+' : movement.movementType === 'outbound' ? '-' : ''}{movement.quantity} {movement.unitOfMeasure}
                      </div>
                    </td>
                    <td>
                      <div className="text-gray-600">{movement.fromLocation}</div>
                    </td>
                    <td>
                      <div className="text-gray-600">{movement.toLocation}</div>
                    </td>
                    <td>
                      <div className="text-gray-600">{movement.date}</div>
                    </td>
                    <td>
                      <div className="text-gray-900">{movement.referenceDoc}</div>
                    </td>
                    <td>
                      <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(movement.status)}`}>
                        {(movement.status ?? '').charAt(0).toUpperCase() + (movement.status ?? '').slice(1)}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleViewMovement(movement)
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
                            handleEditMovement(movement)
                          }}
                          className="h-7 w-7"
                          title="Edit Movement"
                        >
                          <Edit />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!isLoading && filteredMovements.length === 0 && (
                  <tr>
                    <td colSpan={11}>
                      <EmptyState
                        icon={ArrowRightLeft}
                        title="No stock movements found"
                        description={
                          movements.length === 0
                            ? 'No inventory movements have been recorded yet. Use Receive, Issue, or Record Return to create one.'
                            : 'No movements match your current search and filters.'
                        }
                      />
                    </td>
                  </tr>
                )}
              </tbody>
            </DataGrid>
          </div>

          {/* Pagination */}
        </div>
      </div>

      {/* Modals */}
      <ReceiveStockModal
        isOpen={isReceiveOpen}
        onClose={() => setIsReceiveOpen(false)}
        onSubmit={handleReceiveStockSubmit}
      />

      <IssueStockModal
        isOpen={isIssueOpen}
        onClose={() => setIsIssueOpen(false)}
        onSubmit={handleIssueStockSubmit}
      />

      <RecordReturnModal
        isOpen={isReturnOpen}
        onClose={() => setIsReturnOpen(false)}
        onSubmit={handleRecordReturnSubmit}
      />

      <ViewMovementDetailsModal
        isOpen={isViewDetailsOpen}
        onClose={() => setIsViewDetailsOpen(false)}
        movement={selectedMovement}
      />

      <MovementHistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        movements={movements.map(m => convertToMovement(m))}
        onViewDetails={handleViewMovementFromHistory}
      />

      {/* Edit Remarks Modal */}
      {editMovement && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-md bg-white rounded-lg">
            <div className="flex items-center justify-between border-b border-gray-200 p-3">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Edit Movement Remarks</h3>
                <p className="text-sm text-gray-500">{editMovement.movementId}</p>
              </div>
              <button
                onClick={() => setEditMovement(null)}
                className="text-gray-400 hover:text-gray-600"
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                handleEditRemarksSubmit()
              }}
              className="space-y-3 p-3"
            >
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Remarks</label>
                <textarea
                  value={editRemarks}
                  onChange={(e) => setEditRemarks(e.target.value)}
                  autoFocus
                  rows={4}
                  placeholder="Update remarks for this movement…"
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setEditMovement(null)}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Saving…' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}

export default InventoryMovementsPage
