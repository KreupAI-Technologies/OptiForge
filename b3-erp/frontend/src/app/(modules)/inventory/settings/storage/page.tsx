'use client';

import React, { useState, useEffect } from 'react';
import {
  Warehouse,
  Plus,
  Edit2,
  Eye,
  Search,
  MapPin,
  Package,
  Percent
} from 'lucide-react';
import { inventoryService } from '@/services/InventoryService';

interface StorageLocation {
  id: string;
  locationCode: string;
  locationName: string;
  warehouse: string;
  zone: string;
  aisle?: string;
  rack?: string;
  bin?: string;
  locationType: 'storage' | 'picking' | 'receiving' | 'shipping' | 'quarantine';
  capacity: number;
  currentOccupancy: number;
  status: 'active' | 'inactive' | 'maintenance';
  itemsStored: number;
  /** The record as the backend returned it, for the edit form. */
  raw?: any;
}

const LOCATION_TYPES = [
  'Bin', 'Rack', 'Shelf', 'Pallet', 'Floor', 'Zone', 'Aisle',
  'Receiving Area', 'Dispatch Area', 'Quarantine', 'Staging Area',
];

interface LocationForm {
  warehouseId: string;
  locationCode: string;
  locationName: string;
  locationType: string;
  zone: string;
  aisle: string;
  rack: string;
  bin: string;
  maxCapacity: string;
}

const EMPTY_LOCATION: LocationForm = {
  warehouseId: '', locationCode: '', locationName: '', locationType: 'Bin',
  zone: '', aisle: '', rack: '', bin: '', maxCapacity: '',
};

export default function StorageLocationsPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWarehouse, setSelectedWarehouse] = useState('all');
  const [selectedType, setSelectedType] = useState('all');

  const [locations, setLocations] = useState<StorageLocation[]>([]);

  const mapLocation = (l: any): StorageLocation => ({
    id: String(l?.id ?? ''),
    locationCode: l?.locationCode ?? l?.code ?? '',
    locationName: l?.locationName ?? l?.name ?? '',
    warehouse: l?.warehouseName ?? l?.warehouse ?? l?.warehouse?.name ?? '',
    zone: l?.zone ?? '',
    aisle: l?.aisle ?? undefined,
    rack: l?.rack ?? undefined,
    bin: l?.bin ?? undefined,
    locationType: (l?.locationType ?? 'storage') as StorageLocation['locationType'],
    capacity: Number(l?.capacity ?? 0),
    currentOccupancy: Number(l?.currentOccupancy ?? l?.occupancy ?? 0),
    status: (l?.status ?? 'active') as StorageLocation['status'],
    itemsStored: Number(l?.itemsStored ?? l?.itemsCount ?? 0),
    raw: l,
  });

  const loadLocations = async () => {
    try {
      const rows = await inventoryService.getStockLocations();
      setLocations(Array.isArray(rows) ? rows.map(mapLocation) : []);
    } catch (err) {
      console.error('Failed to load storage locations', err);
      setLocations([]);
    }
  };

  useEffect(() => {
    loadLocations();
  }, []);

  const [warehouses, setWarehouses] = useState<any[]>([]);
  useEffect(() => {
    inventoryService.getWarehouses().then((w) => setWarehouses(Array.isArray(w) ? w : [])).catch(() => setWarehouses([]));
  }, []);

  const [dialog, setDialog] = useState<{ mode: 'create' | 'view' | 'edit'; location?: StorageLocation } | null>(null);
  const [form, setForm] = useState<LocationForm>(EMPTY_LOCATION);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const apiError = (err: unknown, fallback: string) =>
    (err as any)?.response?.data?.message ?? (err instanceof Error ? err.message : fallback);

  const openDialog = (mode: 'create' | 'view' | 'edit', location?: StorageLocation) => {
    const r = location?.raw ?? {};
    setForm(
      location
        ? {
            warehouseId: String(r.warehouseId ?? ''),
            locationCode: location.locationCode,
            locationName: location.locationName,
            locationType: r.locationType ?? 'Bin',
            zone: location.zone ?? '',
            aisle: location.aisle ?? '',
            rack: location.rack ?? '',
            bin: location.bin ?? '',
            maxCapacity: r.maxCapacity != null ? String(r.maxCapacity) : '',
          }
        : { ...EMPTY_LOCATION, warehouseId: warehouses[0]?.id ? String(warehouses[0].id) : '' },
    );
    setFormError(null);
    setDialog({ mode, location });
  };

  const saveLocation = async () => {
    if (!form.warehouseId || !form.locationCode.trim() || !form.locationName.trim()) {
      setFormError('Warehouse, code and name are required.');
      return;
    }
    const payload: Record<string, unknown> = {
      warehouseId: form.warehouseId,
      locationCode: form.locationCode.trim(),
      locationName: form.locationName.trim(),
      locationType: form.locationType,
    };
    for (const k of ['zone', 'aisle', 'rack', 'bin'] as const) if (form[k].trim()) payload[k] = form[k].trim();
    if (form.maxCapacity !== '') payload.maxCapacity = Number(form.maxCapacity);
    setSaving(true);
    setFormError(null);
    try {
      if (dialog?.mode === 'edit' && dialog.location) await inventoryService.updateStockLocation(dialog.location.id, payload);
      else await inventoryService.createStockLocation(payload);
      setDialog(null);
      await loadLocations();
    } catch (err) {
      setFormError(apiError(err, 'Failed to save the location'));
    } finally {
      setSaving(false);
    }
  };

  const deleteLocation = async (location: StorageLocation) => {
    if (!confirm(`Delete location ${location.locationCode}?`)) return;
    try {
      await inventoryService.deleteStockLocation(location.id);
      setDialog(null);
      await loadLocations();
    } catch (err) {
      setFormError(apiError(err, 'Failed to delete the location'));
    }
  };

  const getTypeColor = (type: string) => {
    const colors: { [key: string]: string } = {
      'storage': 'text-blue-600 bg-blue-50 border-blue-200',
      'picking': 'text-green-600 bg-green-50 border-green-200',
      'receiving': 'text-purple-600 bg-purple-50 border-purple-200',
      'shipping': 'text-orange-600 bg-orange-50 border-orange-200',
      'quarantine': 'text-red-600 bg-red-50 border-red-200'
    };
    return colors[type] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'inactive':
        return 'text-gray-600 bg-gray-50 border-gray-200';
      case 'maintenance':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getOccupancyColor = (percentage: number) => {
    if (percentage >= 90) return 'text-red-600';
    if (percentage >= 70) return 'text-orange-600';
    return 'text-green-600';
  };

  const activeLocations = locations.filter(l => l.status === 'active').length;
  const totalCapacity = locations.reduce((sum, l) => sum + l.capacity, 0);
  const totalOccupancy = locations.reduce((sum, l) => sum + l.currentOccupancy, 0);
  const avgUtilization = totalCapacity > 0 ? ((totalOccupancy / totalCapacity) * 100).toFixed(1) : '0.0';

  const filteredLocations = locations.filter(location => {
    const matchesSearch = location.locationCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         location.locationName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesWarehouse = selectedWarehouse === 'all' || location.warehouse === selectedWarehouse;
    const matchesType = selectedType === 'all' || location.locationType === selectedType;
    return matchesSearch && matchesWarehouse && matchesType;
  });

  return (
    <div className="p-6 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center space-x-2">
            <MapPin className="w-8 h-8 text-blue-600" />
            <span>Storage Locations</span>
          </h1>
          <p className="text-gray-600 mt-1">Manage warehouse storage location hierarchy</p>
        </div>
        <div className="flex items-center space-x-3">
          <button onClick={() => openDialog('create')} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center space-x-2">
            <Plus className="w-4 h-4" />
            <span>Add Location</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-3 border border-blue-200">
          <div className="flex items-center justify-between mb-2">
            <MapPin className="w-8 h-8 text-blue-600" />
            <span className="text-2xl font-bold text-blue-900">{activeLocations}</span>
          </div>
          <div className="text-sm font-medium text-blue-700">Active Locations</div>
          <div className="text-xs text-blue-600 mt-1">In Operation</div>
        </div>

        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-3 border border-purple-200">
          <div className="flex items-center justify-between mb-2">
            <Warehouse className="w-8 h-8 text-purple-600" />
            <span className="text-2xl font-bold text-purple-900">{totalCapacity}</span>
          </div>
          <div className="text-sm font-medium text-purple-700">Total Capacity</div>
          <div className="text-xs text-purple-600 mt-1">Cubic Meters</div>
        </div>

        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-3 border border-orange-200">
          <div className="flex items-center justify-between mb-2">
            <Package className="w-8 h-8 text-orange-600" />
            <span className="text-2xl font-bold text-orange-900">{totalOccupancy}</span>
          </div>
          <div className="text-sm font-medium text-orange-700">Current Occupancy</div>
          <div className="text-xs text-orange-600 mt-1">Cubic Meters Used</div>
        </div>

        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-3 border border-green-200">
          <div className="flex items-center justify-between mb-2">
            <Percent className="w-8 h-8 text-green-600" />
            <span className="text-2xl font-bold text-green-900">{avgUtilization}%</span>
          </div>
          <div className="text-sm font-medium text-green-700">Avg Utilization</div>
          <div className="text-xs text-green-600 mt-1">Space Efficiency</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search locations..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <select
            value={selectedWarehouse}
            onChange={(e) => setSelectedWarehouse(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="all">All Warehouses</option>
            <option value="Main Warehouse">Main Warehouse</option>
            <option value="RM Store">RM Store</option>
            <option value="FG Store">FG Store</option>
            <option value="Assembly Plant">Assembly Plant</option>
            <option value="Spares Store">Spares Store</option>
          </select>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="all">All Types</option>
            <option value="storage">Storage</option>
            <option value="picking">Picking</option>
            <option value="receiving">Receiving</option>
            <option value="shipping">Shipping</option>
            <option value="quarantine">Quarantine</option>
          </select>
        </div>
      </div>

      {/* Locations Table */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Location Code</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Warehouse</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Zone</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Capacity</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Occupancy</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Utilization</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Items Stored</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredLocations.map((location) => {
                const utilization = location.capacity > 0 ? ((location.currentOccupancy / location.capacity) * 100).toFixed(1) : '0.0';
                return (
                  <tr key={location.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 text-sm">
                      <div className="font-medium text-gray-900">{location.locationCode}</div>
                      <div className="text-xs text-gray-500">{location.aisle && `Aisle ${location.aisle} - `}{location.rack && `Rack ${location.rack} - `}{location.bin && `Bin ${location.bin}`}</div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
                      <div className="flex items-center space-x-1">
                        <Warehouse className="w-4 h-4 text-gray-400" />
                        <span>{location.warehouse}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-600">
                      {location.zone}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={`px-3 py-1 rounded-full text-xs font-medium border ${getTypeColor(location.locationType)}`}>
                        {location.locationType.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                      {location.capacity} m³
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                      {location.currentOccupancy} m³
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm">
                      <div className="flex items-center space-x-2">
                        <div className="flex-1 bg-gray-200 rounded-full h-2 w-20">
                          <div
                            className={`h-2 rounded-full ${
                              parseFloat(utilization) >= 90 ? 'bg-red-500' :
                              parseFloat(utilization) >= 70 ? 'bg-orange-500' :
                              'bg-green-500'
                            }`}
                            style={{ width: `${utilization}%` }}
                          />
                        </div>
                        <span className={`font-bold ${getOccupancyColor(parseFloat(utilization))}`}>
                          {utilization}%
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                      {location.itemsStored}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={`px-3 py-1 rounded-full text-xs font-medium border ${getStatusColor(location.status)}`}>
                        {location.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm">
                      <div className="flex items-center space-x-2">
                        <button onClick={() => openDialog('view', location)} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm">
                          <Eye className="w-4 h-4 text-gray-600" />
                          <span className="text-gray-700">View</span>
                        </button>
                        <button onClick={() => openDialog('edit', location)} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm">
                          <Edit2 className="w-4 h-4 text-gray-600" />
                          <span className="text-gray-700">Edit</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
          <div className="mx-4 w-full max-w-xl rounded-lg bg-white p-4 space-y-3">
            <h3 className="text-lg font-semibold">
              {dialog.mode === 'create' ? 'Add Location' : dialog.mode === 'edit' ? `Edit ${dialog.location?.locationCode}` : dialog.location?.locationCode}
            </h3>
            <fieldset disabled={dialog.mode === 'view'} className="grid grid-cols-2 gap-3">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Warehouse</span>
                <select className="w-full rounded-lg border px-3 py-2" value={form.warehouseId} onChange={(e) => setForm({ ...form, warehouseId: e.target.value })}>
                  <option value="">Select...</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>{w.warehouseName ?? w.name ?? w.warehouseCode ?? w.id}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Type</span>
                <select className="w-full rounded-lg border px-3 py-2" value={form.locationType} onChange={(e) => setForm({ ...form, locationType: e.target.value })}>
                  {LOCATION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Code</span>
                <input className="w-full rounded-lg border px-3 py-2" value={form.locationCode} onChange={(e) => setForm({ ...form, locationCode: e.target.value })} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Name</span>
                <input className="w-full rounded-lg border px-3 py-2" value={form.locationName} onChange={(e) => setForm({ ...form, locationName: e.target.value })} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Zone</span>
                <input className="w-full rounded-lg border px-3 py-2" value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Aisle</span>
                <input className="w-full rounded-lg border px-3 py-2" value={form.aisle} onChange={(e) => setForm({ ...form, aisle: e.target.value })} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Rack</span>
                <input className="w-full rounded-lg border px-3 py-2" value={form.rack} onChange={(e) => setForm({ ...form, rack: e.target.value })} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Bin</span>
                <input className="w-full rounded-lg border px-3 py-2" value={form.bin} onChange={(e) => setForm({ ...form, bin: e.target.value })} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Max Capacity</span>
                <input type="number" min={0} className="w-full rounded-lg border px-3 py-2" value={form.maxCapacity} onChange={(e) => setForm({ ...form, maxCapacity: e.target.value })} />
              </label>
            </fieldset>
            {formError && <p className="text-sm text-red-600">{formError}</p>}
            <div className="flex justify-between pt-2">
              <div>
                {dialog.mode === 'edit' && dialog.location && (
                  <button onClick={() => deleteLocation(dialog.location!)} className="rounded-lg border border-red-300 px-4 py-2 text-red-700 hover:bg-red-50">
                    Delete
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button onClick={() => setDialog(null)} className="rounded-lg border px-4 py-2 hover:bg-gray-50">
                  {dialog.mode === 'view' ? 'Close' : 'Cancel'}
                </button>
                {dialog.mode === 'view' ? (
                  <button onClick={() => openDialog('edit', dialog.location)} className="rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700">
                    Edit
                  </button>
                ) : (
                  <button onClick={saveLocation} disabled={saving} className="rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50">
                    {saving ? 'Saving...' : 'Save Location'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
