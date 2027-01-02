'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { Plus, Search, Edit, Trash2, Eye, Warehouse, MapPin, Phone, Package, Truck, Grid, List, BarChart3, ThermometerSun } from 'lucide-react';
import { inventoryService } from '@/services/InventoryService';
import { commonMastersService } from '@/services/common-masters.service';
import { RecordDetailsDialog } from '@/components/logistics/RecordDialogs';
import { currencySign } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';

interface WarehouseLocation {
  id: string;
  warehouseCode: string;
  warehouseName: string;
  warehouseType: 'main' | 'distribution' | 'transit' | 'cold_storage' | 'bonded';
  status: 'active' | 'inactive' | 'under_maintenance';
  address: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    country: string;
    postalCode: string;
    latitude?: number;
    longitude?: number;
  };
  contact: {
    manager: string;
    phone: string;
    email: string;
    alternatePhone?: string;
  };
  capacity: {
    totalArea: number;
    areaUnit: 'sqft' | 'sqm';
    storageCapacity: number;
    capacityUnit: 'cubic_ft' | 'cubic_m' | 'pallets';
    currentUtilization: number;
    rackingSystem: boolean;
    numberOfBays: number;
    numberOfDocks: number;
  };
  operations: {
    operatingHours: string;
    workingDays: string[];
    shiftPattern: string;
    staffCount: number;
    pickingMethod: 'fifo' | 'lifo' | 'fefo' | 'manual';
    allowNegativeStock: boolean;
  };
  zones: {
    receivingArea: boolean;
    quarantineArea: boolean;
    qualityCheckArea: boolean;
    packingArea: boolean;
    shippingArea: boolean;
    returnArea: boolean;
  };
  facilities: {
    temperatureControlled: boolean;
    temperatureRange?: {
      min: number;
      max: number;
      unit: 'C' | 'F';
    };
    humidityControlled: boolean;
    securitySystem: boolean;
    fireProtection: boolean;
    hasLoadingDock: boolean;
    forkliftsAvailable: number;
  };
  inventory: {
    totalItems: number;
    totalValue: number;
    lastStockCount: string;
    cycleCountFrequency: 'daily' | 'weekly' | 'monthly' | 'quarterly';
  };
  costCenter: {
    code: string;
    budgetAllocated: number;
    operatingCost: number;
    costPerSqft: number;
  };
  integration: {
    wmsIntegrated: boolean;
    barcodeEnabled: boolean;
    rfidEnabled: boolean;
    automationLevel: 'manual' | 'semi_automated' | 'fully_automated';
  };
  createdAt: string;
  updatedAt: string;
}
const pickingMethods = ['fifo', 'lifo', 'fefo', 'manual'];
const automationLevels = ['manual', 'semi_automated', 'fully_automated'];

export default function WarehouseMaster() {
  const [viewingRecord, setViewingRecord] = useState<Record<string, unknown> | null>(null);
  const [warehouses, setWarehouses] = useState<WarehouseLocation[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [showModal, setShowModal] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState<WarehouseLocation | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');
  const [activeTab, setActiveTab] = useState('basic');

  const loadWarehouses = async () => {
    try {
      const [data, balances] = await Promise.all([
        commonMastersService.getAllWarehouses(),
        inventoryService.getStockBalances().catch(() => []),
      ]);
      // What is in the store comes from the stock itself, not from the master record.
      const stockOf = (id: string) => {
        const rows = balances.filter((b) => b.warehouseId === id && Number(b.availableQuantity) > 0);
        return {
          totalItems: new Set(rows.map((b) => b.itemId)).size,
          totalValue: Math.round(rows.reduce((sum, b) => sum + (Number(b.stockValue) || 0), 0)),
        };
      };
      const mapped: WarehouseLocation[] = data.map((w) => ({
        id: w.id,
        warehouseCode: w.warehouseCode,
        warehouseName: w.warehouseName,
        warehouseType: (w.warehouseType as WarehouseLocation['warehouseType']) || 'main',
        status: w.isActive === false ? 'inactive' : ((w.status || 'active').toLowerCase().replace(/ /g, '_') as WarehouseLocation['status']),
        address: {
          line1: w.addressLine1 || w.address || '',
          line2: w.addressLine2 || '',
          city: w.city || '',
          state: w.state || '',
          country: w.country || '',
          postalCode: w.postalCode || ''
        },
        contact: {
          manager: w.managerName || w.contactPerson || '',
          phone: w.phone || '',
          email: w.email || '',
          ...(w.details?.contact as object)
        },
        capacity: {
          totalArea: w.totalArea || 0,
          areaUnit: (w.areaUnit as WarehouseLocation['capacity']['areaUnit']) || 'sqft',
          storageCapacity: w.storageCapacity || 0,
          capacityUnit: (w.capacityUnit as WarehouseLocation['capacity']['capacityUnit']) || 'pallets',
          currentUtilization: w.currentUtilization || 0,
          rackingSystem: false,
          numberOfBays: 0,
          numberOfDocks: 0,
          ...(w.details?.capacity as object)
        },
        operations: {
          operatingHours: '',
          workingDays: [],
          shiftPattern: '',
          staffCount: 0,
          pickingMethod: 'fifo',
          allowNegativeStock: false,
          ...(w.details?.operations as object)
        },
        zones: {
          receivingArea: false,
          quarantineArea: false,
          qualityCheckArea: false,
          packingArea: false,
          shippingArea: false,
          returnArea: false,
          ...(w.details?.zones as object)
        },
        facilities: {
          temperatureControlled: false,
          humidityControlled: false,
          securitySystem: false,
          fireProtection: false,
          hasLoadingDock: false,
          forkliftsAvailable: 0,
          ...(w.details?.facilities as object)
        },
        inventory: {
          lastStockCount: '',
          cycleCountFrequency: 'monthly',
          ...(w.details?.inventory as object),
          ...stockOf(w.id)
        },
        costCenter: {
          code: '',
          budgetAllocated: 0,
          operatingCost: 0,
          costPerSqft: 0,
          ...(w.details?.costCenter as object)
        },
        integration: {
          wmsIntegrated: false,
          barcodeEnabled: false,
          rfidEnabled: false,
          automationLevel: 'manual',
          ...(w.details?.integration as object)
        },
        createdAt: w.createdAt || '',
        updatedAt: w.updatedAt || ''
      }));
      setWarehouses(mapped);
    } catch (error) {
      console.error('Failed to load warehouses:', error);
    }
  };

  useEffect(() => {
    loadWarehouses();
  }, []);

  const filteredWarehouses = warehouses.filter(warehouse => {
    const matchesSearch = (warehouse.warehouseName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (warehouse.warehouseCode ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (warehouse.address.city ?? '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesType = filterType === 'all' || warehouse.warehouseType === filterType;
    const matchesStatus = filterStatus === 'all' || warehouse.status === filterStatus;

    return matchesSearch && matchesType && matchesStatus;
  });

  const handleAddWarehouse = () => {
    setEditingWarehouse(null);
    setShowModal(true);
    setActiveTab('basic');
  };

  const handleEditWarehouse = (warehouse: WarehouseLocation) => {
    setEditingWarehouse(warehouse);
    setShowModal(true);
    setActiveTab('basic');
  };

  const handleDeleteWarehouse = async (id: string) => {
    if (confirm('Are you sure you want to delete this warehouse?')) {
      try {
        await commonMastersService.deleteWarehouse(id);
        await loadWarehouses();
      } catch (error) {
        console.error('Failed to delete warehouse:', error);
      }
    }
  };

  const handleSaveWarehouse = async (warehouseData: any) => {
    const addressParts = [
      warehouseData.address?.line1,
      warehouseData.address?.line2,
      warehouseData.address?.city,
      warehouseData.address?.state,
      warehouseData.address?.postalCode,
      warehouseData.address?.country
    ].filter(Boolean);
    const address = addressParts.join(', ');
    const { address: parts, contact, capacity } = warehouseData;
    const body = {
      code: warehouseData.warehouseCode,
      name: warehouseData.warehouseName,
      address,
      isActive: warehouseData.status !== 'inactive',
      status: { inactive: 'Inactive', under_maintenance: 'Under Maintenance' }[warehouseData.status as string] ?? 'Active',
      warehouseType: warehouseData.warehouseType,
      addressLine1: parts?.line1,
      addressLine2: parts?.line2,
      city: parts?.city,
      state: parts?.state,
      country: parts?.country,
      postalCode: parts?.postalCode,
      managerName: contact?.manager,
      phone: contact?.phone,
      email: contact?.email,
      totalArea: capacity?.totalArea,
      areaUnit: capacity?.areaUnit,
      storageCapacity: capacity?.storageCapacity,
      capacityUnit: capacity?.capacityUnit,
      currentUtilization: capacity?.currentUtilization,
      allowNegativeStock: warehouseData.operations?.allowNegativeStock,
      details: Object.fromEntries(
        ['contact', 'capacity', 'operations', 'zones', 'facilities', 'inventory', 'costCenter', 'integration'].map((k) => [k, warehouseData[k]]),
      ),
    };

    try {
      if (editingWarehouse) {
        await commonMastersService.updateWarehouse(editingWarehouse.id, body as any);
      } else {
        await commonMastersService.createWarehouse({ ...body, companyId: 'default-company-id' } as any);
      }
      await loadWarehouses();
    } catch (error) {
      console.error('Failed to save warehouse:', error);
      alert(error instanceof Error ? error.message : 'Failed to save warehouse.');
      return;
    }
    setShowModal(false);
  };

  const getStatusBadge = (status: string) => {
    const colors = {
      active: 'bg-green-100 text-green-800',
      inactive: 'bg-yellow-100 text-yellow-800',
      under_maintenance: 'bg-red-100 text-red-800'
    };
    return `px-2 py-1 rounded-full text-xs font-medium ${colors[status as keyof typeof colors]}`;
  };

  const getTypeBadge = (type: string) => {
    const colors = {
      main: 'bg-blue-100 text-blue-800',
      distribution: 'bg-purple-100 text-purple-800',
      transit: 'bg-yellow-100 text-yellow-800',
      cold_storage: 'bg-cyan-100 text-cyan-800',
      bonded: 'bg-gray-100 text-gray-800'
    };
    return `px-2 py-1 rounded-full text-xs font-medium ${colors[type as keyof typeof colors]}`;
  };

  const getUtilizationColor = (utilization: number) => {
    if (utilization < 50) return 'text-green-600';
    if (utilization < 80) return 'text-yellow-600';
    return 'text-red-600';
  };

  return (
    <div className="p-3">
      {viewingRecord && (
        <RecordDetailsDialog title={String(viewingRecord.warehouseName ?? 'Warehouse')} record={viewingRecord} onClose={() => setViewingRecord(null)} />
      )}
      <div className="mb-3">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
              Warehouse Master
            </h1>
            <p className="text-gray-600">Manage warehouse locations and facilities</p>
          </div>
          <div className="flex gap-2">
            <Button
              onClick={handleAddWarehouse}
            >
              <Plus />
              Add Warehouse
            </Button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 mb-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search warehouses..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <select
            aria-label="Warehouse type"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Types</option>
            {[...new Set(warehouses.map((w) => w.warehouseType))].sort().map((type) => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="under_maintenance">Under Maintenance</option>
          </select>
          <div className="flex border border-gray-300 rounded-lg">
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-2 ${viewMode === 'list' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
            >
              <List className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('grid')}
              className={`px-3 py-2 ${viewMode === 'grid' ? 'bg-blue-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
            >
              <Grid className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'list' ? (
        <div className="bg-white rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <DataGrid importer="warehouses" search={false}>
              <thead>
                <tr>
                  <th>Warehouse</th>
                  <th>Location</th>
                  <th>Capacity</th>
                  <th>Operations</th>
                  <th>Inventory</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredWarehouses.map((warehouse) => (
                  <tr key={warehouse.id}>
                    <td>
                      <div>
                        <div className="font-medium text-gray-900">{warehouse.warehouseName}</div>
                        <div className="text-gray-500">{warehouse.warehouseCode}</div>
                        <span className={getTypeBadge(warehouse.warehouseType)}>
                          {(warehouse.warehouseType ?? '').replace('_', ' ')}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div className="text-gray-900">{warehouse.address.city}, {warehouse.address.state}</div>
                      <div className="text-gray-500">{warehouse.address.country}</div>
                      <div className="text-gray-500 flex items-center gap-1">
                        <Phone className="w-3 h-3" />
                        {warehouse.contact.phone}
                      </div>
                    </td>
                    <td>
                      <div className="text-gray-900">
                        {(warehouse.capacity.totalArea ?? 0).toLocaleString()} {warehouse.capacity.areaUnit}
                      </div>
                      <div className="text-gray-500">
                        {(warehouse.capacity.storageCapacity ?? 0).toLocaleString()} {warehouse.capacity.capacityUnit}
                      </div>
                      <div className={`font-medium ${getUtilizationColor(warehouse.capacity.currentUtilization)}`}>
                        {warehouse.capacity.currentUtilization}% utilized
                      </div>
                    </td>
                    <td>
                      <div className="text-gray-900">{warehouse.operations.operatingHours}</div>
                      <div className="text-gray-500">{warehouse.operations.staffCount} staff</div>
                      <div className="text-gray-500">{(warehouse.operations.pickingMethod ?? '').toUpperCase()}</div>
                    </td>
                    <td>
                      <div className="text-gray-900">{(warehouse.inventory.totalItems ?? 0).toLocaleString()} items</div>
                      <div className="text-gray-500">{currencySign()}{(warehouse.inventory.totalValue ?? 0).toLocaleString()}</div>
                      <div className="text-gray-500">Count: {warehouse.inventory.cycleCountFrequency}</div>
                    </td>
                    <td>
                      <span className={getStatusBadge(warehouse.status)}>
                        {(warehouse.status ?? '').replace('_', ' ')}
                      </span>
                    </td>
                    <td className="font-medium">
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleEditWarehouse(warehouse)}
                        >
                          <Edit />
                          <span className="text-gray-700">Edit</span>
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => setViewingRecord(warehouse as unknown as Record<string, unknown>)}>
                          <Eye />
                          <span className="text-gray-700">View</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDeleteWarehouse(warehouse.id)}
                        >
                          <Trash2 />
                          <span className="text-red-600">Delete</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          {filteredWarehouses.map((warehouse) => (
            <div key={warehouse.id} className="bg-white rounded-lg p-3">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">{warehouse.warehouseName}</h3>
                  <p className="text-sm text-gray-500">{warehouse.warehouseCode}</p>
                  <span className={getTypeBadge(warehouse.warehouseType)}>
                    {(warehouse.warehouseType ?? '').replace('_', ' ')}
                  </span>
                </div>
                <div className="flex gap-1">
                  <button
                    onClick={() => handleEditWarehouse(warehouse)}
                    className="text-blue-600 hover:text-blue-800"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteWarehouse(warehouse.id)}
                    className="text-red-600 hover:text-red-800"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="space-y-2 mb-2">
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <MapPin className="w-4 h-4" />
                  {warehouse.address.city}, {warehouse.address.state}
                </div>
                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Package className="w-4 h-4" />
                  {(warehouse.capacity.totalArea ?? 0).toLocaleString()} {warehouse.capacity.areaUnit}
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <BarChart3 className="w-4 h-4" />
                  <span className={getUtilizationColor(warehouse.capacity.currentUtilization)}>
                    {warehouse.capacity.currentUtilization}% utilized
                  </span>
                </div>
                {warehouse.facilities.temperatureControlled && (
                  <div className="flex items-center gap-2 text-sm text-blue-600">
                    <ThermometerSun className="w-4 h-4" />
                    Temperature Controlled
                  </div>
                )}
              </div>
              <div className="flex justify-between items-center">
                <span className={getStatusBadge(warehouse.status)}>
                  {(warehouse.status ?? '').replace('_', ' ')}
                </span>
                <span className="text-sm text-gray-600">
                  {(warehouse.inventory.totalItems ?? 0).toLocaleString()} items
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <WarehouseModal
          warehouse={editingWarehouse}
          onSave={handleSaveWarehouse}
          onClose={() => setShowModal(false)}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
        />
      )}
    </div>
  );
}

interface WarehouseModalProps {
  warehouse: WarehouseLocation | null;
  onSave: (warehouse: any) => void;
  onClose: () => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

function WarehouseModal({ warehouse, onSave, onClose, activeTab, setActiveTab }: WarehouseModalProps) {
  const [formData, setFormData] = useState({
    warehouseCode: warehouse?.warehouseCode || '',
    warehouseName: warehouse?.warehouseName || '',
    warehouseType: warehouse?.warehouseType || 'main',
    status: warehouse?.status || 'active',
    address: warehouse?.address || {
      line1: '',
      line2: '',
      city: '',
      state: '',
      country: '',
      postalCode: '',
      latitude: 0,
      longitude: 0
    },
    contact: warehouse?.contact || {
      manager: '',
      phone: '',
      email: '',
      alternatePhone: ''
    },
    capacity: warehouse?.capacity || {
      totalArea: 0,
      areaUnit: 'sqft',
      storageCapacity: 0,
      capacityUnit: 'pallets',
      currentUtilization: 0,
      rackingSystem: false,
      numberOfBays: 0,
      numberOfDocks: 0
    },
    operations: warehouse?.operations || {
      operatingHours: '',
      workingDays: [],
      shiftPattern: '',
      staffCount: 0,
      pickingMethod: 'fifo',
      allowNegativeStock: false
    },
    zones: warehouse?.zones || {
      receivingArea: false,
      quarantineArea: false,
      qualityCheckArea: false,
      packingArea: false,
      shippingArea: false,
      returnArea: false
    },
    facilities: warehouse?.facilities || {
      temperatureControlled: false,
      temperatureRange: {
        min: 0,
        max: 0,
        unit: 'C'
      },
      humidityControlled: false,
      securitySystem: false,
      fireProtection: false,
      hasLoadingDock: false,
      forkliftsAvailable: 0
    },
    inventory: warehouse?.inventory || {
      totalItems: 0,
      totalValue: 0,
      lastStockCount: new Date().toISOString().split('T')[0],
      cycleCountFrequency: 'monthly'
    },
    costCenter: warehouse?.costCenter || {
      code: '',
      budgetAllocated: 0,
      operatingCost: 0,
      costPerSqft: 0
    },
    integration: warehouse?.integration || {
      wmsIntegrated: false,
      barcodeEnabled: false,
      rfidEnabled: false,
      automationLevel: 'manual'
    }
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
  };

  const tabs = [
    { id: 'basic', label: 'Basic Info', icon: Warehouse },
    { id: 'address', label: 'Location', icon: MapPin },
    { id: 'capacity', label: 'Capacity', icon: Package },
    { id: 'operations', label: 'Operations', icon: Truck },
    { id: 'facilities', label: 'Facilities', icon: ThermometerSun },
    { id: 'integration', label: 'Integration', icon: BarChart3 }
  ];

  const weekDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200">
          <h2 className="text-base font-semibold text-gray-900">
            {warehouse ? 'Edit Warehouse' : 'Add New Warehouse'}
          </h2>
        </div>

        <div className="flex border-b border-gray-200 overflow-x-auto">
          {tabs.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className="w-4 h-4" />
                  {tab.label}
                </div>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto max-h-96">
          <div className="px-3 py-2">
            {activeTab === 'basic' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Warehouse Code</label>
                  <input
                    type="text"
                    value={formData.warehouseCode}
                    onChange={(e) => setFormData({...formData, warehouseCode: e.target.value})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Warehouse Name</label>
                  <input
                    type="text"
                    value={formData.warehouseName}
                    onChange={(e) => setFormData({...formData, warehouseName: e.target.value})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Warehouse Type</label>
                  <ListSelect list="masters_warehouse_type"
                    value={formData.warehouseType}
                    onChange={(e) => setFormData({...formData, warehouseType: e.target.value as any})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => setFormData({...formData, status: e.target.value as any})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="under_maintenance">Under Maintenance</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Manager</label>
                  <input
                    type="text"
                    value={formData.contact.manager}
                    onChange={(e) => setFormData({...formData, contact: {...formData.contact, manager: e.target.value}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Contact Email</label>
                  <input
                    type="email"
                    value={formData.contact.email}
                    onChange={(e) => setFormData({...formData, contact: {...formData.contact, email: e.target.value}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                  <input
                    type="tel"
                    value={formData.contact.phone}
                    onChange={(e) => setFormData({...formData, contact: {...formData.contact, phone: e.target.value}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Alternate Phone</label>
                  <input
                    type="tel"
                    value={formData.contact.alternatePhone}
                    onChange={(e) => setFormData({...formData, contact: {...formData.contact, alternatePhone: e.target.value}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              </div>
            )}

            {activeTab === 'address' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Address Line 1</label>
                  <input
                    type="text"
                    value={formData.address.line1}
                    onChange={(e) => setFormData({...formData, address: {...formData.address, line1: e.target.value}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Address Line 2</label>
                  <input
                    type="text"
                    value={formData.address.line2}
                    onChange={(e) => setFormData({...formData, address: {...formData.address, line2: e.target.value}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">City</label>
                  <input
                    type="text"
                    value={formData.address.city}
                    onChange={(e) => setFormData({...formData, address: {...formData.address, city: e.target.value}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">State</label>
                  <input
                    type="text"
                    value={formData.address.state}
                    onChange={(e) => setFormData({...formData, address: {...formData.address, state: e.target.value}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Country</label>
                  <ListSelect list="countries" keepEmpty
                    value={formData.address.country}
                    onChange={(e) => setFormData({...formData, address: {...formData.address, country: e.target.value}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Postal Code</label>
                  <input
                    type="text"
                    value={formData.address.postalCode}
                    onChange={(e) => setFormData({...formData, address: {...formData.address, postalCode: e.target.value}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              </div>
            )}

            {activeTab === 'capacity' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Total Area</label>
                  <input
                    type="number"
                    value={formData.capacity.totalArea}
                    onChange={(e) => setFormData({...formData, capacity: {...formData.capacity, totalArea: Number(e.target.value)}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Area Unit</label>
                  <ListSelect list="area_unit"
                    value={formData.capacity.areaUnit}
                    onChange={(e) => setFormData({...formData, capacity: {...formData.capacity, areaUnit: e.target.value as any}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Storage Capacity</label>
                  <input
                    type="number"
                    value={formData.capacity.storageCapacity}
                    onChange={(e) => setFormData({...formData, capacity: {...formData.capacity, storageCapacity: Number(e.target.value)}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Capacity Unit</label>
                  <ListSelect list="capacity_unit"
                    value={formData.capacity.capacityUnit}
                    onChange={(e) => setFormData({...formData, capacity: {...formData.capacity, capacityUnit: e.target.value as any}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Current Utilization (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={formData.capacity.currentUtilization}
                    onChange={(e) => setFormData({...formData, capacity: {...formData.capacity, currentUtilization: Number(e.target.value)}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Number of Bays</label>
                  <input
                    type="number"
                    value={formData.capacity.numberOfBays}
                    onChange={(e) => setFormData({...formData, capacity: {...formData.capacity, numberOfBays: Number(e.target.value)}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Number of Docks</label>
                  <input
                    type="number"
                    value={formData.capacity.numberOfDocks}
                    onChange={(e) => setFormData({...formData, capacity: {...formData.capacity, numberOfDocks: Number(e.target.value)}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={formData.capacity.rackingSystem}
                      onChange={(e) => setFormData({...formData, capacity: {...formData.capacity, rackingSystem: e.target.checked}})}
                      className="mr-2"
                    />
                    Has Racking System
                  </label>
                </div>
              </div>
            )}

            {activeTab === 'operations' && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Operating Hours</label>
                    <input
                      type="text"
                      value={formData.operations.operatingHours}
                      onChange={(e) => setFormData({...formData, operations: {...formData.operations, operatingHours: e.target.value}})}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="e.g., 8:00 AM - 6:00 PM"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Shift Pattern</label>
                    <input
                      type="text"
                      value={formData.operations.shiftPattern}
                      onChange={(e) => setFormData({...formData, operations: {...formData.operations, shiftPattern: e.target.value}})}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="e.g., 2 Shifts"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Staff Count</label>
                    <input
                      type="number"
                      value={formData.operations.staffCount}
                      onChange={(e) => setFormData({...formData, operations: {...formData.operations, staffCount: Number(e.target.value)}})}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Picking Method</label>
                    <select
                      value={formData.operations.pickingMethod}
                      onChange={(e) => setFormData({...formData, operations: {...formData.operations, pickingMethod: e.target.value as any}})}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      {pickingMethods.map(method => (
                        <option key={method} value={method}>{method.toUpperCase()}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Working Days</label>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    {weekDays.map(day => (
                      <label key={day} className="flex items-center">
                        <input
                          type="checkbox"
                          checked={formData.operations.workingDays.includes(day)}
                          onChange={(e) => {
                            const days = e.target.checked
                              ? [...formData.operations.workingDays, day]
                              : (formData.operations.workingDays ?? []).filter(d => d !== day);
                            setFormData({...formData, operations: {...formData.operations, workingDays: days}});
                          }}
                          className="mr-2"
                        />
                        {day}
                      </label>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={formData.operations.allowNegativeStock}
                      onChange={(e) => setFormData({...formData, operations: {...formData.operations, allowNegativeStock: e.target.checked}})}
                      className="mr-2"
                    />
                    Allow Negative Stock
                  </label>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Warehouse Zones</label>
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(formData.zones).map(([zone, enabled]) => (
                      <label key={zone} className="flex items-center">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => setFormData({...formData, zones: {...formData.zones, [zone]: e.target.checked}})}
                          className="mr-2"
                        />
                        {zone.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'facilities' && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={formData.facilities.temperatureControlled}
                      onChange={(e) => setFormData({...formData, facilities: {...formData.facilities, temperatureControlled: e.target.checked}})}
                      className="mr-2"
                    />
                    Temperature Controlled
                  </label>
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={formData.facilities.humidityControlled}
                      onChange={(e) => setFormData({...formData, facilities: {...formData.facilities, humidityControlled: e.target.checked}})}
                      className="mr-2"
                    />
                    Humidity Controlled
                  </label>
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={formData.facilities.securitySystem}
                      onChange={(e) => setFormData({...formData, facilities: {...formData.facilities, securitySystem: e.target.checked}})}
                      className="mr-2"
                    />
                    Security System
                  </label>
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={formData.facilities.fireProtection}
                      onChange={(e) => setFormData({...formData, facilities: {...formData.facilities, fireProtection: e.target.checked}})}
                      className="mr-2"
                    />
                    Fire Protection
                  </label>
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={formData.facilities.hasLoadingDock}
                      onChange={(e) => setFormData({...formData, facilities: {...formData.facilities, hasLoadingDock: e.target.checked}})}
                      className="mr-2"
                    />
                    Has Loading Dock
                  </label>
                </div>

                {formData.facilities.temperatureControlled && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Min Temperature</label>
                      <input
                        type="number"
                        value={formData.facilities.temperatureRange?.min}
                        onChange={(e) => setFormData({...formData, facilities: {...formData.facilities, temperatureRange: {...formData.facilities.temperatureRange!, min: Number(e.target.value)}}})}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Max Temperature</label>
                      <input
                        type="number"
                        value={formData.facilities.temperatureRange?.max}
                        onChange={(e) => setFormData({...formData, facilities: {...formData.facilities, temperatureRange: {...formData.facilities.temperatureRange!, max: Number(e.target.value)}}})}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">Unit</label>
                      <select
                        value={formData.facilities.temperatureRange?.unit}
                        onChange={(e) => setFormData({...formData, facilities: {...formData.facilities, temperatureRange: {...formData.facilities.temperatureRange!, unit: e.target.value as any}}})}
                        className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      >
                        <option value="C">Celsius</option>
                        <option value="F">Fahrenheit</option>
                      </select>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Available Forklifts</label>
                  <input
                    type="number"
                    value={formData.facilities.forkliftsAvailable}
                    onChange={(e) => setFormData({...formData, facilities: {...formData.facilities, forkliftsAvailable: Number(e.target.value)}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              </div>
            )}

            {activeTab === 'integration' && (
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={formData.integration.wmsIntegrated}
                      onChange={(e) => setFormData({...formData, integration: {...formData.integration, wmsIntegrated: e.target.checked}})}
                      className="mr-2"
                    />
                    WMS Integrated
                  </label>
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={formData.integration.barcodeEnabled}
                      onChange={(e) => setFormData({...formData, integration: {...formData.integration, barcodeEnabled: e.target.checked}})}
                      className="mr-2"
                    />
                    Barcode Enabled
                  </label>
                  <label className="flex items-center">
                    <input
                      type="checkbox"
                      checked={formData.integration.rfidEnabled}
                      onChange={(e) => setFormData({...formData, integration: {...formData.integration, rfidEnabled: e.target.checked}})}
                      className="mr-2"
                    />
                    RFID Enabled
                  </label>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Automation Level</label>
                  <select
                    value={formData.integration.automationLevel}
                    onChange={(e) => setFormData({...formData, integration: {...formData.integration, automationLevel: e.target.value as any}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    {automationLevels.map(level => (
                      <option key={level} value={level}>{level.replace('_', ' ')}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Cycle Count Frequency</label>
                  <ListSelect list="cycle_count_frequency"
                    value={formData.inventory.cycleCountFrequency}
                    onChange={(e) => setFormData({...formData, inventory: {...formData.inventory, cycleCountFrequency: e.target.value as any}})}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Cost Center Code</label>
                    <input
                      type="text"
                      value={formData.costCenter.code}
                      onChange={(e) => setFormData({...formData, costCenter: {...formData.costCenter, code: e.target.value}})}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Budget Allocated</label>
                    <input
                      type="number"
                      value={formData.costCenter.budgetAllocated}
                      onChange={(e) => setFormData({...formData, costCenter: {...formData.costCenter, budgetAllocated: Number(e.target.value)}})}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        </form>

        <div className="px-3 py-2 border-t border-gray-200 flex justify-end gap-3">
          <Button
            variant="outline"
            onClick={onClose}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
          >
            {warehouse ? 'Update Warehouse' : 'Create Warehouse'}
          </Button>
        </div>
      </div>
    </div>
  );
}