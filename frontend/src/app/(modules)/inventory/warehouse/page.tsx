'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import React, { useState, useEffect } from 'react'
import {
  Search,
  Download,
  Eye,
  Edit,
  Warehouse as WarehouseIcon,
  MapPin,
  Package,
  TrendingUp,
  Plus,
} from 'lucide-react'
import {
  CreateWarehouseModal,
  ViewWarehouseDetailsModal,
  CreateZoneModal,
  WarehouseData,
  ZoneData
} from '@/components/inventory/InventoryWarehouseModals'
import {
  warehouseService,
  Warehouse as ServiceWarehouse,
  WarehouseStatus,
  WarehouseType,
  CapacityUtilization
} from '@/services/warehouse.service'
import { inventoryService } from '@/services/InventoryService'
import { exportToCsv } from '@/lib/export'
import { companyCurrency } from '@/lib/currency';

interface Warehouse {
  id: string
  warehouseId: string
  name: string
  location: string
  type: 'main' | 'regional' | 'factory' | 'distribution'
  capacity: number
  currentStockValue: number
  utilizationPercent: number
  manager: string
  status: 'active' | 'inactive' | 'maintenance'
  address: string
  contactNumber: string
  establishedDate: string
  totalItems: number
  city: string
}

const InventoryWarehousePage = () => {
  const [searchQuery, setSearchQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')

  // Modal states
  const [isCreateWarehouseOpen, setIsCreateWarehouseOpen] = useState(false)
  const [isViewWarehouseOpen, setIsViewWarehouseOpen] = useState(false)
  const [isCreateZoneOpen, setIsCreateZoneOpen] = useState(false)
  const [selectedWarehouse, setSelectedWarehouse] = useState<WarehouseData | null>(null)
  const [warehouseList, setWarehouseList] = useState<Warehouse[]>([])
  const [selectedWarehouseIdForZone, setSelectedWarehouseIdForZone] = useState<string>('')

  // Loading and data states
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [actionError, setActionError] = useState<string | null>(null)
  const errText = (err: unknown, fallback: string) =>
    ((err as any)?.response?.data?.message && [].concat((err as any).response.data.message).join('; ')) ||
    (err instanceof Error ? err.message : fallback)

  // Fetch warehouses on mount
  useEffect(() => {
    fetchWarehouses()
  }, [])

  const fetchWarehouses = async () => {
    try {
      setLoading(true)
      setError(null)
      const [warehouseData, capacityData] = await Promise.all([
        warehouseService.getAllWarehouses(),
        warehouseService.getCapacityUtilization()
      ])

      // Stock held per warehouse (items with a balance, stock value)
      const summaries = await Promise.all(
        warehouseData.map((wh) => warehouseService.getWarehouseStockSummary(wh.id).catch(() => null)),
      )
      const summaryMap = new Map<string, any>()
      summaries.forEach((sm: any) => sm && summaryMap.set(sm.warehouseId, sm))

      // Create a map for quick capacity lookup
      const capacityMap = new Map<string, CapacityUtilization>()
      capacityData.forEach(cap => capacityMap.set(cap.warehouseId, cap))

      // Map service warehouses to page format
      const mappedWarehouses: Warehouse[] = warehouseData.map(wh => {
        const capacity = capacityMap.get(wh.id)
        const typeMapping: Record<string, 'main' | 'regional' | 'factory' | 'distribution'> = {
          [WarehouseType.MAIN]: 'main',
          [WarehouseType.BRANCH]: 'regional',
          [WarehouseType.TRANSIT]: 'distribution',
          [WarehouseType.VENDOR]: 'distribution',
          [WarehouseType.CUSTOMER]: 'distribution',
          [WarehouseType.QUARANTINE]: 'factory',
          [WarehouseType.SCRAP]: 'factory',
        }
        const statusMapping: Record<string, 'active' | 'inactive' | 'maintenance'> = {
          [WarehouseStatus.ACTIVE]: 'active',
          [WarehouseStatus.INACTIVE]: 'inactive',
          [WarehouseStatus.CLOSED]: 'inactive',
          [WarehouseStatus.MAINTENANCE]: 'maintenance',
        }
        const summary = summaryMap.get(wh.id)

        return {
          id: wh.id,
          warehouseId: wh.code,
          name: wh.name,
          location: [wh.address.street, wh.address.city].filter(Boolean).join(', ') || '—',
          type: typeMapping[wh.type] || 'regional',
          capacity: wh.totalCapacity,
          currentStockValue: Number(summary?.totalValue ?? 0),
          utilizationPercent: capacity
            ? Math.round(capacity.utilizationPercentage)
            : wh.totalCapacity > 0 ? percentOf(wh.usedCapacity, wh.totalCapacity) : 0,
          manager: wh.managerName || wh.contactPerson || 'Unassigned',
          status: statusMapping[wh.status] || 'inactive',
          address: wh.address.street,
          contactNumber: wh.contactPhone || '',
          establishedDate: wh.createdAt ? wh.createdAt.slice(0, 10) : '',
          totalItems: Number(summary?.totalItems ?? 0),
          city: wh.address.city
        }
      })

      setWarehouses(mappedWarehouses)
    } catch (err) {
      console.error('Failed to fetch warehouses:', err)
      setError('Failed to load warehouses. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const totalCapacity = warehouses.reduce((sum, wh) => sum + (Number(wh.capacity) || 0), 0)
  const activeWarehouses = warehouses.filter(wh => wh.status === 'active').length
  const totalStockValue = warehouses.reduce((sum, wh) => sum + (Number(wh.currentStockValue) || 0), 0)
  const usedCapacity = warehouses.reduce((sum, wh) => sum + (wh.capacity * wh.utilizationPercent / 100), 0)
  const avgUtilization = totalCapacity > 0 ? percentOf(usedCapacity, totalCapacity) : 0

  const stats = [
    {
      title: 'Total Warehouses',
      value: warehouses.length.toString(),
      icon: WarehouseIcon,
      gradient: 'bg-primary-600'
    },
    {
      title: 'Active Locations',
      value: activeWarehouses.toString(),
      icon: MapPin,
      gradient: 'bg-green-600'
    },
    {
      title: 'Total Capacity',
      value: `${(totalCapacity / 1000).toFixed(0)}K m³`,
      icon: Package,
      gradient: 'bg-primary-600'
    },
    {
      title: 'Utilization %',
      value: `${avgUtilization}%`,
      icon: TrendingUp,
      gradient: 'bg-orange-600'
    }
  ]

  const getTypeColor = (type: string) => {
    const colors = {
      main: 'bg-blue-100 text-blue-800',
      regional: 'bg-purple-100 text-purple-800',
      factory: 'bg-green-100 text-green-800',
      distribution: 'bg-orange-100 text-orange-800'
    }
    return colors[type as keyof typeof colors] || 'bg-gray-100 text-gray-800'
  }

  const getStatusColor = (status: string) => {
    const colors = {
      active: 'bg-green-100 text-green-800',
      inactive: 'bg-gray-100 text-gray-800',
      maintenance: 'bg-yellow-100 text-yellow-800'
    }
    return colors[status as keyof typeof colors] || 'bg-gray-100 text-gray-800'
  }

  const getUtilizationColor = (utilization: number) => {
    if (utilization > 90) return 'text-red-600 font-bold'
    if (utilization >= 70) return 'text-yellow-600 font-semibold'
    return 'text-green-600 font-medium'
  }

  const getUtilizationBgColor = (utilization: number) => {
    if (utilization > 90) return 'bg-red-100'
    if (utilization >= 70) return 'bg-yellow-100'
    return 'bg-green-100'
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      maximumFractionDigits: 0
    }).format(amount)
  }

  const filteredWarehouses = warehouses.filter(warehouse => {
    const matchesSearch =
      (warehouse.warehouseId ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (warehouse.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (warehouse.location ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (warehouse.city ?? '').toLowerCase().includes(searchQuery.toLowerCase())

    const matchesStatus = statusFilter === 'all' || warehouse.status === statusFilter
    const matchesType = typeFilter === 'all' || warehouse.type === typeFilter

    return matchesSearch && matchesStatus && matchesType
  })


  const handleExport = () => {
    exportToCsv('warehouses', filteredWarehouses as unknown as Record<string, unknown>[])
  }

  // Convert Warehouse to WarehouseData
  const convertToWarehouseData = (warehouse: Warehouse): WarehouseData => {
    return {
      warehouseId: warehouse.warehouseId,
      warehouseName: warehouse.name,
      warehouseCode: warehouse.warehouseId,
      warehouseType: warehouse.type === 'factory' ? 'production' : warehouse.type === 'regional' ? 'distribution' : warehouse.type,
      location: {
        address: warehouse.address,
        city: warehouse.city,
        state: '',
        zipCode: '',
        country: 'India'
      },
      contact: {
        managerName: warehouse.manager,
        phone: warehouse.contactNumber,
        email: `${(warehouse.manager ?? '').toLowerCase().replace(' ', '.')}@company.com`
      },
      capacity: {
        totalArea: warehouse.capacity,
        usedArea: Math.round(warehouse.capacity * warehouse.utilizationPercent / 100),
        unit: 'sqft'
      },
      status: warehouse.status,
      zones: [],
      features: []
    }
  }

  // Handle warehouse creation
  const handleCreateWarehouse = async (data: WarehouseData) => {
    try {
      const typeMapping: Record<string, WarehouseType> = {
        'main': WarehouseType.MAIN,
        'production': WarehouseType.BRANCH,
        'distribution': WarehouseType.TRANSIT,
        'regional': WarehouseType.BRANCH,
      }

      await warehouseService.createWarehouse({
        code: data.warehouseId,
        name: data.warehouseName,
        type: typeMapping[data.warehouseType] || WarehouseType.BRANCH,
        address: {
          street: data.location.address,
          city: data.location.city,
          state: data.location.state,
          country: data.location.country,
          postalCode: data.location.zipCode,
        },
        contactPerson: data.contact.managerName,
        contactPhone: data.contact.phone,
        contactEmail: data.contact.email,
        totalCapacity: data.capacity.totalArea,
        capacityUom: data.capacity.unit,
      })

      // Refresh the list after creating
      await fetchWarehouses()
      setIsCreateWarehouseOpen(false)
    } catch (err) {
      setActionError(errText(err, 'Failed to create the warehouse'))
    }
  }

  // Handle warehouse view
  const handleViewWarehouse = (warehouse: Warehouse) => {
    const warehouseData = convertToWarehouseData(warehouse)
    setSelectedWarehouse(warehouseData)
    setIsViewWarehouseOpen(true)
  }

  // Handle warehouse edit
  const handleEditWarehouse = async () => {
    if (!selectedWarehouse) return
    const matched = warehouses.find(w => w.warehouseId === selectedWarehouse.warehouseCode)
    if (!matched?.id) return
    try {
      const typeMapping: Record<string, WarehouseType> = {
        'main': WarehouseType.MAIN,
        'production': WarehouseType.BRANCH,
        'distribution': WarehouseType.TRANSIT,
        'regional': WarehouseType.BRANCH,
      }
      await warehouseService.updateWarehouse(matched.id, {
        code: selectedWarehouse.warehouseCode,
        name: selectedWarehouse.warehouseName,
        type: typeMapping[selectedWarehouse.warehouseType] || WarehouseType.BRANCH,
        address: {
          street: selectedWarehouse.location?.address,
          city: selectedWarehouse.location?.city,
          state: selectedWarehouse.location?.state,
          country: selectedWarehouse.location?.country,
          postalCode: selectedWarehouse.location?.zipCode,
        } as ServiceWarehouse['address'],
        contactPerson: selectedWarehouse.contact?.managerName,
        contactPhone: selectedWarehouse.contact?.phone,
        contactEmail: selectedWarehouse.contact?.email,
        totalCapacity: selectedWarehouse.capacity?.totalArea,
        capacityUom: selectedWarehouse.capacity?.unit,
      })
      await fetchWarehouses()
      setIsViewWarehouseOpen(false)
    } catch (err) {
      setActionError(errText(err, 'Failed to update the warehouse'))
    }
  }

  // Handle add zone from warehouse details
  const handleAddZoneFromWarehouse = () => {
    if (selectedWarehouse) {
      setSelectedWarehouseIdForZone(selectedWarehouse.warehouseId)
      setIsViewWarehouseOpen(false)
      setIsCreateZoneOpen(true)
    }
  }

  // Handle zone creation
  const handleCreateZone = async (data: ZoneData) => {
    const zoneCode = data?.zoneCode
    const zoneName = data?.zoneName
    if (!zoneCode && !zoneName) return
    try {
      await inventoryService.createStockLocation({
        locationCode: zoneCode ?? zoneName,
        locationName: zoneName ?? zoneCode,
        warehouseId: data?.warehouseId ?? selectedWarehouse?.warehouseId,
        locationType: 'storage',
        zone: zoneName ?? zoneCode,
        status: 'Active',
      })

      // Update local warehouse zones
      if (selectedWarehouse) {
        const updatedWarehouse = {
          ...selectedWarehouse,
          zones: [...selectedWarehouse.zones, data.zoneName]
        }
        setSelectedWarehouse(updatedWarehouse)
      }

      setIsCreateZoneOpen(false)
      setSelectedWarehouseIdForZone('')
      await fetchWarehouses()
    } catch (err) {
      setActionError(errText(err, 'Failed to create the zone'))
    }
  }

  if (loading) {
    return (
      <div className="w-full min-h-screen px-3 py-2 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          <p className="mt-3 text-gray-600">Loading warehouses...</p>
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
            onClick={fetchWarehouses}
          >
            Retry
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full min-h-screen px-3 py-2">
      <div className="w-full h-full space-y-2">
        {actionError && (
          <div className="flex items-start justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <span>{actionError}</span>
            <button onClick={() => setActionError(null)} className="text-red-500 hover:text-red-700">✕</button>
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
                  <stat.icon className="h-4 w-4 text-gray-400" />
                </div>
              </div>
            )
          })}
        </div>

        <div className="flex justify-between">
          <Button
            onClick={() => setIsCreateWarehouseOpen(true)}
          >
            <Plus />
            Create Warehouse
          </Button>
          <Button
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
                placeholder="Search by warehouse ID, name, location, or city..."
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
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="maintenance">Maintenance</option>
              </select>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Types</option>
                <option value="main">Main</option>
                <option value="regional">Regional</option>
                <option value="factory">Factory</option>
                <option value="distribution">Distribution</option>
              </select>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto overflow-y-auto max-h-[calc(100vh-24rem)]">
            <DataGrid importer="stock-warehouses" search={false}>
              <thead>
                <tr>
                  <th>
                    Warehouse ID
                  </th>
                  <th>
                    Name
                  </th>
                  <th>
                    Location
                  </th>
                  <th>
                    Type
                  </th>
                  <th>
                    Capacity (m³)
                  </th>
                  <th>
                    Stock Value
                  </th>
                  <th>
                    Utilization %
                  </th>
                  <th>
                    Manager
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
                {filteredWarehouses.map((warehouse) => (
                  <tr
                    key={warehouse.id}
                    className="cursor-pointer"
                    onClick={() => handleViewWarehouse(warehouse)}
                  >
                    <td>
                      <div className="font-medium text-gray-900">{warehouse.warehouseId}</div>
                    </td>
                    <td>
                      <div className="font-medium text-gray-900">{warehouse.name}</div>
                      <div className="text-gray-500">{warehouse.city}</div>
                    </td>
                    <td>
                      <div className="text-gray-600">{warehouse.location}</div>
                    </td>
                    <td>
                      <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${getTypeColor(warehouse.type)}`}>
                        {(warehouse.type ?? '').charAt(0).toUpperCase() + (warehouse.type ?? '').slice(1)}
                      </span>
                    </td>
                    <td>
                      <div className="text-gray-900 font-medium">
                        {(warehouse.capacity ?? 0).toLocaleString()} m³
                      </div>
                    </td>
                    <td>
                      <div className="text-gray-900 font-medium">
                        {formatCurrency(warehouse.currentStockValue)}
                      </div>
                    </td>
                    <td>
                      <div className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getUtilizationBgColor(warehouse.utilizationPercent)}`}>
                        <span className={getUtilizationColor(warehouse.utilizationPercent)}>
                          {warehouse.utilizationPercent}%
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="text-gray-900">{warehouse.manager}</div>
                    </td>
                    <td>
                      <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(warehouse.status)}`}>
                        {(warehouse.status ?? '').charAt(0).toUpperCase() + (warehouse.status ?? '').slice(1)}
                      </span>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => handleViewWarehouse(warehouse)}
                          title="View Details"
                        >
                          <Eye />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => handleViewWarehouse(warehouse)}
                          title="Edit"
                        >
                          <Edit />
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

      {/* Modals */}
      <CreateWarehouseModal
        isOpen={isCreateWarehouseOpen}
        onClose={() => setIsCreateWarehouseOpen(false)}
        onSubmit={handleCreateWarehouse}
      />

      <ViewWarehouseDetailsModal
        isOpen={isViewWarehouseOpen}
        onClose={() => setIsViewWarehouseOpen(false)}
        warehouse={selectedWarehouse}
        onEdit={handleEditWarehouse}
        onAddZone={handleAddZoneFromWarehouse}
      />

      <CreateZoneModal
        isOpen={isCreateZoneOpen}
        onClose={() => {
          setIsCreateZoneOpen(false)
          setSelectedWarehouseIdForZone('')
        }}
        onSubmit={handleCreateZone}
        warehouseId={selectedWarehouseIdForZone}
      />
    </div>
  )
}

export default InventoryWarehousePage
