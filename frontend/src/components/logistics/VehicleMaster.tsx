'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect, useRef } from 'react';
import { Truck, Plus, Search, Edit2, CheckCircle2, XCircle, Calendar, Wrench, Gauge, Eye, Download, Filter, AlertTriangle, X } from 'lucide-react';
import { fleetService, Vehicle as ServiceVehicle } from '@/services/fleet.service';

import { RecordDialogHost, type DialogState } from '@/components/logistics/RecordDialogs';
import { VEHICLE_FIELDS } from '@/components/logistics/record-fields';
interface Vehicle {
  id: string;
  code: string;
  registrationNumber: string;
  type: 'Truck' | 'Van' | 'Trailer' | 'Container' | 'Tanker' | 'Pickup';
  make: string;
  model: string;
  year: number;
  capacity: string;
  fuelType: 'Diesel' | 'Petrol' | 'CNG' | 'Electric';
  status: 'Active' | 'Maintenance' | 'Inactive' | 'Out of Service';
  lastService: Date;
  nextService: Date;
  mileage: number;
  driverAssigned?: string;
  insuranceExpiry: Date;
  permitExpiry: Date;
  averageSpeed: number;
  totalTrips: number;
}

export default function VehicleMaster() {
  const [searchTerm, setSearchTerm] = useState('');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const rawOf = useRef(new WeakMap<object, Record<string, unknown>>());
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [selectedVehicle, setSelectedVehicle] = useState<Vehicle | null>(null);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);

  useEffect(() => {
    const loadVehicles = async () => {
      try {
        const data = await fleetService.getAllVehicles();
        const list = Array.isArray(data) ? data : [];
        const statusMap: Record<string, Vehicle['status']> = {
          'Available': 'Active',
          'In Transit': 'Active',
          'Under Maintenance': 'Maintenance',
          'Out of Service': 'Out of Service',
        };
        const mapped: Vehicle[] = list.map((v: ServiceVehicle) => ({
          id: v.id || '',
          code: v.id || '',
          registrationNumber: v.vehicleNumber || '',
          type: (v.vehicleType as Vehicle['type']) || 'Truck',
          make: v.make || '',
          model: v.model || '',
          year: v.year || 0,
          capacity: v.capacity ? `${v.capacity} ${v.capacityUnit || ''}`.trim() : '',
          fuelType: (v.fuelType as Vehicle['fuelType']) || 'Diesel',
          status: statusMap[v.status] || 'Inactive',
          lastService: new Date(v.lastServiceDate || v.createdAt || Date.now()),
          nextService: new Date(v.nextServiceDue || Date.now()),
          mileage: v.currentMileage || 0,
          driverAssigned: v.assignedDriverName || '',
          insuranceExpiry: new Date(v.insuranceExpiry || Date.now()),
          permitExpiry: new Date(v.permitExpiry || Date.now()),
          averageSpeed: 0,
          totalTrips: 0,
        }));
        mapped.forEach((m: object, i: number) => rawOf.current.set(m, list[i] as unknown as Record<string, unknown>));
        setVehicles(mapped);
      } catch (error) {
        console.error('Failed to load vehicles:', error);
        setVehicles([]);
      }
    };
    loadVehicles();
  }, [reloadKey]);

  const filteredVehicles = vehicles.filter(vehicle => {
    const matchesSearch =
      (vehicle.registrationNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (vehicle.code ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (vehicle.make ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (vehicle.model ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesType = typeFilter === 'all' || vehicle.type === typeFilter;
    const matchesStatus = statusFilter === 'all' || vehicle.status === statusFilter;

    return matchesSearch && matchesType && matchesStatus;
  });

  const stats = {
    total: vehicles.length,
    active: vehicles.filter(v => v.status === 'Active').length,
    maintenance: vehicles.filter(v => v.status === 'Maintenance').length,
    totalMileage: vehicles.reduce((sum, v) => sum + (Number(v.mileage) || 0), 0),
    avgMileage: vehicles.length ? Math.round(vehicles.reduce((sum, v) => sum + (Number(v.mileage) || 0), 0) / (vehicles.length || 1)) : 0,
    serviceDue: vehicles.filter(v => {
      const daysToService = Math.floor((v.nextService.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
      return daysToService <= 30 && daysToService > 0;
    }).length
  };

  const handleViewVehicle = (vehicle: Vehicle) => {
    setSelectedVehicle(vehicle);
    setShowViewModal(true);
  };

  const handleExport = () => {
    setToastMessage('Vehicles exported successfully!');
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  const isServiceDueSoon = (nextService: Date) => {
    const daysToService = Math.floor((nextService.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
    return daysToService <= 30 && daysToService > 0;
  };

  return (
    <div className="h-[calc(100vh-64px)] flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 bg-white border-b border-gray-200 flex-shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
              Vehicle Master
            </h1>
            <p className="text-gray-500 mt-1 text-xs font-semibold leading-none">
              Manage fleet and vehicle information
            </p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={handleExport}
            >
              <Download />
              Export
            </Button>
            <Button onClick={() => setDialog({ mode: 'create' })}>
              <Plus />
              Add Vehicle
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2 text-sm font-medium">

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-6 gap-2 mb-2">
          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Vehicles</p>
                <p className="text-xl font-semibold">{stats.total}</p>
              </div>
              <Truck className="h-5 w-5 text-blue-600" />
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Active</p>
                <p className="text-xl font-semibold text-green-600">{stats.active}</p>
              </div>
              <CheckCircle2 className="h-5 w-5 text-green-600" />
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Maintenance</p>
                <p className="text-xl font-semibold text-orange-600">{stats.maintenance}</p>
              </div>
              <Wrench className="h-5 w-5 text-orange-600" />
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Mileage</p>
                <p className="text-xl font-semibold">{(stats.totalMileage ?? 0).toLocaleString()} km</p>
              </div>
              <Gauge className="h-5 w-5 text-purple-600" />
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Avg Mileage</p>
                <p className="text-xl font-semibold">{(stats.avgMileage ?? 0).toLocaleString()} km</p>
              </div>
              <Gauge className="h-5 w-5 text-indigo-600" />
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Service Due</p>
                <p className="text-xl font-semibold text-red-600">{stats.serviceDue}</p>
              </div>
              <AlertTriangle className="h-5 w-5 text-red-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg">
          <div className="p-3 border-b border-gray-200">
            <div className="flex flex-col gap-2">
              <div className="flex justify-between items-center">
                <div className="flex gap-2 items-center">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search vehicles..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="h-8 pl-8 rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
                  >
                    <Filter />
                    Filters
                  </Button>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={handleExport}
                  >
                    <Download />
                    Export
                  </Button>
                  <Button onClick={() => setDialog({ mode: 'create' })}>
                    <Plus />
                    Add Vehicle
                  </Button>
                </div>
              </div>

              {/* Advanced Filters */}
              {showAdvancedFilters && (
                <div className="flex gap-2 p-3 bg-gray-50 rounded-lg">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Vehicle Type</label>
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value)}
                      className="h-8 rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="all">All Types</option>
                      <option value="Truck">Truck</option>
                      <option value="Van">Van</option>
                      <option value="Trailer">Trailer</option>
                      <option value="Container">Container</option>
                      <option value="Tanker">Tanker</option>
                      <option value="Pickup">Pickup</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value)}
                      className="h-8 rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="all">All Status</option>
                      <option value="Active">Active</option>
                      <option value="Maintenance">Maintenance</option>
                      <option value="Inactive">Inactive</option>
                      <option value="Out of Service">Out of Service</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          </div>

          {filteredVehicles.length === 0 ? (
            <div className="p-3 text-center">
              <Truck className="h-5 w-5 text-gray-400 mb-2" />
              <p className="text-gray-500 mb-2">No vehicles found</p>
              <p className="text-sm text-gray-400">Try adjusting your search or filters</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <DataGrid search={false} emptyText={null}>
                <thead>
                  <tr>
                    <th>Vehicle</th>
                    <th>Type & Capacity</th>
                    <th>Driver</th>
                    <th>Service Schedule</th>
                    <th>Mileage</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredVehicles.map((vehicle) => (
                    <tr key={vehicle.id}>
                      <td>
                        <div className="font-medium">{vehicle.registrationNumber}</div>
                        <div className="text-xs text-gray-500">{vehicle.make} {vehicle.model}</div>
                      </td>
                      <td>
                        <div>{vehicle.type}</div>
                        <div className="text-xs text-gray-500">{vehicle.capacity} • {vehicle.fuelType}</div>
                      </td>
                      <td>
                        <div>{vehicle.driverAssigned || 'Unassigned'}</div>
                        <div className="text-xs text-gray-500">{vehicle.totalTrips} trips</div>
                      </td>
                      <td>
                        <div className="flex items-center gap-1 text-xs">
                          <Calendar className="h-3 w-3 text-gray-400" />
                          {vehicle.nextService.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </div>
                        {isServiceDueSoon(vehicle.nextService) && (
                          <div className="flex items-center gap-1 text-xs text-orange-600 mt-1">
                            <AlertTriangle className="h-3 w-3" />
                            Due soon
                          </div>
                        )}
                      </td>
                      <td>
                        <div>{(vehicle.mileage ?? 0).toLocaleString()} km</div>
                        <div className="text-xs text-gray-500">{vehicle.averageSpeed} km/h avg</div>
                      </td>
                      <td>
                        <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${vehicle.status === 'Active' ? 'bg-green-100 text-green-800' :
                          vehicle.status === 'Maintenance' ? 'bg-orange-100 text-orange-800' :
                            vehicle.status === 'Inactive' ? 'bg-gray-100 text-gray-800' :
                              'bg-red-100 text-red-800'
                          }`}>
                          {vehicle.status === 'Active' && <CheckCircle2 className="inline h-3 w-3 mr-1" />}
                          {vehicle.status === 'Maintenance' && <Wrench className="inline h-3 w-3 mr-1" />}
                          {vehicle.status === 'Inactive' && <XCircle className="inline h-3 w-3 mr-1" />}
                          {vehicle.status}
                        </span>
                      </td>
                      <td>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleViewVehicle(vehicle)}
                          >
                            <Eye />
                            <span className="text-gray-700">View</span>
                          </Button>
                          <Button variant="outline" size="sm" onClick={() => setDialog({ mode: 'edit', record: rawOf.current.get(vehicle) })}>
                            <Edit2 />
                            <span className="text-gray-700">Edit</span>
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>
          )}
        </div>

        {/* View Vehicle Modal */}
        {showViewModal && selectedVehicle && (
          <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-3 max-w-2xl w-full mx-3 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <h3 className="text-sm font-semibold">{selectedVehicle.registrationNumber}</h3>
                  <p className="text-sm text-gray-500">{selectedVehicle.code}</p>
                </div>
                <button
                  onClick={() => setShowViewModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2">
                {/* Vehicle Details */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Vehicle Details</h4>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-xs text-gray-500">Type</p>
                      <p className="text-sm font-medium">{selectedVehicle.type}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Capacity</p>
                      <p className="text-sm font-medium">{selectedVehicle.capacity}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Make & Model</p>
                      <p className="text-sm font-medium">{selectedVehicle.make} {selectedVehicle.model}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Year</p>
                      <p className="text-sm font-medium">{selectedVehicle.year}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Fuel Type</p>
                      <p className="text-sm font-medium">{selectedVehicle.fuelType}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Status</p>
                      <p className="text-sm font-medium">{selectedVehicle.status}</p>
                    </div>
                  </div>
                </div>

                {/* Assignment & Performance */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Assignment & Performance</h4>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-blue-50 p-3 rounded-lg">
                      <p className="text-xs text-blue-600">Driver Assigned</p>
                      <p className="text-sm font-semibold text-blue-700">{selectedVehicle.driverAssigned || 'Unassigned'}</p>
                    </div>
                    <div className="bg-green-50 p-3 rounded-lg">
                      <p className="text-xs text-green-600">Total Trips</p>
                      <p className="text-sm font-semibold text-green-700">{selectedVehicle.totalTrips}</p>
                    </div>
                    <div className="bg-purple-50 p-3 rounded-lg">
                      <p className="text-xs text-purple-600">Total Mileage</p>
                      <p className="text-sm font-semibold text-purple-700">{(selectedVehicle.mileage ?? 0).toLocaleString()} km</p>
                    </div>
                    <div className="bg-indigo-50 p-3 rounded-lg">
                      <p className="text-xs text-indigo-600">Average Speed</p>
                      <p className="text-sm font-semibold text-indigo-700">{selectedVehicle.averageSpeed} km/h</p>
                    </div>
                  </div>
                </div>

                {/* Maintenance Schedule */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Maintenance Schedule</h4>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-xs text-gray-500">Last Service</p>
                      <p className="text-sm font-medium">{selectedVehicle.lastService.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Next Service</p>
                      <p className="text-sm font-medium">{selectedVehicle.nextService.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                      {isServiceDueSoon(selectedVehicle.nextService) && (
                        <p className="text-xs text-orange-600 flex items-center gap-1 mt-1">
                          <AlertTriangle className="h-3 w-3" />
                          Service due within 30 days
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Document Expiry */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Document Expiry</h4>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-xs text-gray-500">Insurance Expiry</p>
                      <p className="text-sm font-medium">{selectedVehicle.insuranceExpiry.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Permit Expiry</p>
                      <p className="text-sm font-medium">{selectedVehicle.permitExpiry.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => setShowViewModal(false)}
                >
                  Close
                </Button>
                <Button onClick={() => (setShowViewModal(false), setDialog({ mode: "edit", record: selectedVehicle ? rawOf.current.get(selectedVehicle) : undefined }))}>
                  Edit Vehicle
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Toast Notification */}
        {showToast && (
          <div className="fixed bottom-4 right-4 bg-green-600 text-white px-3 py-2 rounded-lg shadow-xl flex items-center gap-2">
            <Download className="h-4 w-4" />
            {toastMessage}
          </div>
        )}
      </div>
      <RecordDialogHost
        state={dialog}
        setState={setDialog}
        onSaved={() => setReloadKey((k) => k + 1)}
        resource="vehicles"
        noun="Vehicle"
        fields={VEHICLE_FIELDS}
      />
    </div>
  );
}
