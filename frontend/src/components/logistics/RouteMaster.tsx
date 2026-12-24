'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect, useRef } from 'react';
import { MapPin, Plus, Search, Edit2, Navigation, Clock, Eye, Download, Filter, Truck, Train, Plane, Ship, X } from 'lucide-react';
import { routeService } from '@/services/route.service';

import { RecordDialogHost, type DialogState } from '@/components/logistics/RecordDialogs';
import { ROUTE_FIELDS } from '@/components/logistics/record-fields';
import { lookup } from '@/lib/lookup';
import { currencySign } from '@/lib/currency';
interface RouteData {
  id: string;
  code: string;
  name: string;
  origin: string;
  destination: string;
  distance: number;
  estimatedTime: string;
  stops: string[];
  mode: 'Road' | 'Rail' | 'Air' | 'Sea';
  tollCharges: number;
  fuelCost: number;
  status: 'Active' | 'Inactive' | 'Under Review';
}

export default function RouteMaster() {
  const [searchTerm, setSearchTerm] = useState('');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const rawOf = useRef(new WeakMap<object, Record<string, unknown>>());
  const [modeFilter, setModeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [selectedRoute, setSelectedRoute] = useState<RouteData | null>(null);
  const [showViewModal, setShowViewModal] = useState(false);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [routes, setRoutes] = useState<RouteData[]>([]);

  useEffect(() => {
    const loadRoutes = async () => {
      try {
        const data = await routeService.getAllRoutes();
        const list = Array.isArray(data) ? data : [];
        const mapped: RouteData[] = list.map((r) => {
          const durationMinutes = r.estimatedDuration || 0;
          const estimatedTime = durationMinutes
            ? `${Math.round(durationMinutes / 60)} hours`
            : '';
          const status = (r.status || 'Active') as RouteData['status'];
          return {
            id: r.id || '',
            code: r.routeCode || '',
            name: r.routeName || '',
            origin: r.origin || '',
            destination: r.destination || '',
            distance: r.totalDistance || 0,
            estimatedTime,
            stops: Array.isArray(r.stops)
              ? (r.stops ?? []).map((s) => s.locationName || '')
              : [],
            mode: 'Road',
            tollCharges: r.tollCost || 0,
            fuelCost: r.fuelCostEstimate || 0,
            status,
          };
        });
        mapped.forEach((m: object, i: number) => rawOf.current.set(m, list[i] as unknown as Record<string, unknown>));
        setRoutes(mapped);
      } catch (error) {
        console.error('Error loading routes:', error);
        setRoutes([]);
      }
    };
    loadRoutes();
  }, [reloadKey]);

  const filteredRoutes = routes.filter(route => {
    const matchesSearch =
      (route.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (route.code ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (route.origin ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (route.destination ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesMode = modeFilter === 'all' || route.mode === modeFilter;
    const matchesStatus = statusFilter === 'all' || route.status === statusFilter;

    return matchesSearch && matchesMode && matchesStatus;
  });

  const stats = {
    total: routes.length,
    active: routes.filter(r => r.status === 'Active').length,
    totalDistance: routes.reduce((sum, r) => sum + (Number(r.distance) || 0), 0),
    avgDistance: routes.length ? Math.round(routes.reduce((sum, r) => sum + (Number(r.distance) || 0), 0) / (routes.length || 1)) : 0,
    totalToll: routes.reduce((sum, r) => sum + (Number(r.tollCharges) || 0), 0),
    totalFuelCost: routes.reduce((sum, r) => sum + (Number(r.fuelCost) || 0), 0)
  };

  const modeIcons = {
    'Road': Truck,
    'Rail': Train,
    'Air': Plane,
    'Sea': Ship
  };

  const handleViewRoute = (route: RouteData) => {
    setSelectedRoute(route);
    setShowViewModal(true);
  };

  const handleExport = () => {
    setToastMessage('Routes exported successfully!');
    setShowToast(true);
    setTimeout(() => setShowToast(false), 3000);
  };

  return (
    <div className="h-[calc(100vh-64px)] flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 bg-white border-b border-gray-200 flex-shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
              Route Master
            </h1>
            <p className="text-gray-500 mt-1 text-xs font-semibold leading-none">
              Manage transportation routes and waypoints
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
              Add Route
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
                <p className="text-sm text-gray-600">Total Routes</p>
                <p className="text-xl font-semibold">{stats.total}</p>
              </div>
              <Navigation className="h-5 w-5 text-blue-600" />
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Active</p>
                <p className="text-xl font-semibold text-green-600">{stats.active}</p>
              </div>
              <MapPin className="h-5 w-5 text-green-600" />
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Distance</p>
                <p className="text-xl font-semibold">{(stats.totalDistance ?? 0).toLocaleString()} km</p>
              </div>
              <Navigation className="h-5 w-5 text-purple-600" />
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Avg Distance</p>
                <p className="text-xl font-semibold">{stats.avgDistance} km</p>
              </div>
              <MapPin className="h-5 w-5 text-orange-600" />
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Toll</p>
                <p className="text-xl font-semibold">{currencySign()}{(stats.totalToll ?? 0).toLocaleString()}</p>
              </div>
              <Truck className="h-5 w-5 text-indigo-600" />
            </div>
          </div>

          <div className="bg-white p-3 rounded-lg border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Fuel Cost</p>
                <p className="text-xl font-semibold">{currencySign()}{(stats.totalFuelCost ?? 0).toLocaleString()}</p>
              </div>
              <Truck className="h-5 w-5 text-red-600" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg">
          <div className="p-3 border-b">
            <div className="flex flex-col gap-2">
              <div className="flex justify-between items-center">
                <div className="flex gap-2 items-center">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                      type="text"
                      placeholder="Search routes..."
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
              </div>

              {/* Advanced Filters */}
              {showAdvancedFilters && (
                <div className="flex gap-2 p-3 bg-gray-50 rounded-lg">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Transport Mode</label>
                    <select
                      value={modeFilter}
                      onChange={(e) => setModeFilter(e.target.value)}
                      className="h-8 rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="all">All Modes</option>
                      <option value="Road">Road</option>
                      <option value="Rail">Rail</option>
                      <option value="Air">Air</option>
                      <option value="Sea">Sea</option>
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
                      <option value="Inactive">Inactive</option>
                      <option value="Under Review">Under Review</option>
                    </select>
                  </div>
                </div>
              )}
            </div>
          </div>

          {filteredRoutes.length === 0 ? (
            <div className="p-3 text-center">
              <Navigation className="h-5 w-5 text-gray-400 mb-2" />
              <p className="text-gray-500 mb-2">No routes found</p>
              <p className="text-sm text-gray-400">Try adjusting your search or filters</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <DataGrid search={false} emptyText={null}>
                <thead>
                  <tr>
                    <th>Route</th>
                    <th>Origin - Destination</th>
                    <th>Mode</th>
                    <th>Distance</th>
                    <th>Est. Time</th>
                    <th>Stops</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRoutes.map((route) => {
                    const ModeIcon = lookup(modeIcons, route.mode);
                    return (
                      <tr key={route.id}>
                        <td>
                          <div className="font-medium">{route.name}</div>
                          <div className="text-xs text-gray-500">{route.code}</div>
                        </td>
                        <td>
                          <div className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 text-green-600" />
                            {route.origin}
                            <Navigation className="h-3 w-3 text-gray-400" />
                            <MapPin className="h-4 w-4 text-red-600" />
                            {route.destination}
                          </div>
                        </td>
                        <td>
                          <div className="flex items-center gap-2">
                            <ModeIcon className="h-4 w-4 text-blue-600" />
                            <span>{route.mode}</span>
                          </div>
                        </td>
                        <td>{route.distance} km</td>
                        <td>
                          <div className="flex items-center gap-1 text-gray-600">
                            <Clock className="h-3 w-3" />
                            {route.estimatedTime}
                          </div>
                        </td>
                        <td className="text-gray-600">
                          {(route.stops ?? []).length > 0 ? `${(route.stops ?? []).length} stops` : 'Direct'}
                        </td>
                        <td>
                          <span className={`px-1.5 py-0.5 rounded text-xs ${route.status === 'Active' ? 'bg-green-100 text-green-800' :
                              route.status === 'Inactive' ? 'bg-gray-100 text-gray-800' :
                                'bg-yellow-100 text-yellow-800'
                            }`}>
                            {route.status}
                          </span>
                        </td>
                        <td>
                          <div className="flex gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleViewRoute(route)}
                            >
                              <Eye />
                              <span className="text-gray-700">View</span>
                            </Button>
                            <Button variant="outline" size="sm" onClick={() => setDialog({ mode: 'edit', record: rawOf.current.get(route) })}>
                              <Edit2 />
                              <span className="text-gray-700">Edit</span>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataGrid>
            </div>
          )}
        </div>

        {/* View Route Modal */}
        {showViewModal && selectedRoute && (
          <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-3 max-w-2xl w-full mx-3 max-h-[90vh] overflow-y-auto">
              <div className="flex justify-between items-start mb-2">
                <div>
                  <h3 className="text-sm font-semibold">{selectedRoute.name}</h3>
                  <p className="text-sm text-gray-500">{selectedRoute.code}</p>
                </div>
                <button
                  onClick={() => setShowViewModal(false)}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2">
                {/* Route Details */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Route Details</h4>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <p className="text-xs text-gray-500">Origin</p>
                      <p className="text-sm font-medium">{selectedRoute.origin}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Destination</p>
                      <p className="text-sm font-medium">{selectedRoute.destination}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Distance</p>
                      <p className="text-sm font-medium">{selectedRoute.distance} km</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Estimated Time</p>
                      <p className="text-sm font-medium">{selectedRoute.estimatedTime}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Transport Mode</p>
                      <p className="text-sm font-medium">{selectedRoute.mode}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500">Status</p>
                      <p className="text-sm font-medium">{selectedRoute.status}</p>
                    </div>
                  </div>
                </div>

                {/* Cost Breakdown */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Cost Breakdown</h4>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-blue-50 p-3 rounded-lg">
                      <p className="text-xs text-blue-600">Toll Charges</p>
                      <p className="text-base font-semibold text-blue-700">{currencySign()}{(selectedRoute.tollCharges ?? 0).toLocaleString()}</p>
                    </div>
                    <div className="bg-green-50 p-3 rounded-lg">
                      <p className="text-xs text-green-600">Fuel Cost</p>
                      <p className="text-base font-semibold text-green-700">{currencySign()}{(selectedRoute.fuelCost ?? 0).toLocaleString()}</p>
                    </div>
                  </div>
                  <div className="mt-3 rounded-lg px-3 py-2 bg-white border border-gray-200">
                    <p className="text-xs text-gray-600">Total Estimated Cost</p>
                    <p className="text-xl font-semibold text-gray-900">{currencySign()}{(selectedRoute.tollCharges + selectedRoute.fuelCost).toLocaleString()}</p>
                  </div>
                </div>

                {/* Stops */}
                <div>
                  <h4 className="text-sm font-semibold text-gray-700 mb-2">Route Stops</h4>
                  {(selectedRoute.stops ?? []).length > 0 ? (
                    <div className="space-y-2">
                      {(selectedRoute.stops ?? []).map((stop, index) => (
                        <div key={index} className="flex items-center gap-3 p-2 bg-gray-50 rounded">
                          <div className="flex items-center justify-center w-6 h-6 bg-blue-100 text-blue-700 rounded-full text-xs font-semibold">
                            {index + 1}
                          </div>
                          <p className="text-sm">{stop}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-500 italic">No intermediate stops - Direct route</p>
                  )}
                </div>
              </div>

              <div className="mt-3 flex justify-end gap-2">
                <Button
                  variant="outline"
                  onClick={() => setShowViewModal(false)}
                >
                  Close
                </Button>
                <Button onClick={() => (setShowViewModal(false), setDialog({ mode: "edit", record: selectedRoute ? rawOf.current.get(selectedRoute) : undefined }))}>
                  Edit Route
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
        resource="routes"
        noun="Route"
        fields={ROUTE_FIELDS}
      />
    </div>
  );
}
