'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import {
  Route,
  Plus,
  Edit2,
  Eye,
  Search,
  MapPin,
  Navigation,
  Clock,
  DollarSign,
  TrendingUp,
  Calendar,
  Truck,
  AlertCircle,
  Loader2,
  RefreshCw
} from 'lucide-react';
import { routeService, Route as ServiceRoute, Trip, CreateRouteDto } from '@/services/route.service';
import { toast } from '@/hooks/use-toast';

interface RouteDetails {
  id: number;
  routeCode: string;
  routeName: string;
  origin: string;
  destination: string;
  waypoints: string[];
  distance: number; // in km
  estimatedTime: number; // in hours
  routeType: 'primary' | 'alternate' | 'emergency';
  transportMode: 'road' | 'rail' | 'air' | 'sea';
  routeCost: number;
  fuelCost: number;
  tollCost: number;
  frequency: 'daily' | 'weekly' | 'bi-weekly' | 'monthly' | 'on-demand';
  activeTrips: number;
  avgDelay: number; // in minutes
  reliability: number | null; // on-time share of completed trips; null without completed trips
  completedTrips: number;
  status: 'active' | 'inactive' | 'under-review';
  lastUsed: string;
  createdDate: string;
}

// Helper function to map service route to UI format
const mapServiceRouteToUI = (route: ServiceRoute, trips: Trip[]): RouteDetails => {
  const routeTrips = trips.filter(t => t.routeId === route.id);
  const activeTrips = routeTrips.filter(t => t.status === 'In Progress' || t.status === 'Planned').length;
  const completedTrips = routeTrips.filter(t => t.status === 'Completed');
  const delayedTrips = routeTrips.filter(t => t.status === 'Delayed' || (t.delays && (t.delays ?? []).length > 0));

  const avgDelay = delayedTrips.length > 0
    ? delayedTrips.reduce((sum, t) => sum + (t.delays?.reduce((s, d) => s + (Number(d.duration) || 0), 0) || 0), 0) / (delayedTrips.length || 1)
    : 0;

  const onTime = completedTrips.filter(t => !(t.delays && (t.delays ?? []).length > 0)).length;
  const reliability = completedTrips.length > 0 ? percentOf(onTime, completedTrips.length) : null;

  const routeTypeMap: Record<ServiceRoute['routeType'], RouteDetails['routeType']> = {
    'Direct': 'primary',
    'Multi-stop': 'primary',
    'Circular': 'alternate',
    'Scheduled': 'primary'
  };

  const statusMap: Record<ServiceRoute['status'], RouteDetails['status']> = {
    'Active': 'active',
    'Inactive': 'inactive',
    'Under Construction': 'under-review',
    'Blocked': 'inactive'
  };

  return {
    id: parseInt((route.id ?? '').replace(/\D/g, '')) || Date.now(),
    routeCode: route.routeCode,
    routeName: route.routeName,
    origin: route.origin,
    destination: route.destination,
    waypoints: (route.stops ?? []).map(s => s.locationName),
    distance: route.totalDistance,
    estimatedTime: Math.round(route.estimatedDuration / 60), // Convert minutes to hours
    routeType: routeTypeMap[route.routeType] || 'primary',
    transportMode: 'road', // Default to road
    routeCost: (route.tollCost || 0) + (route.fuelCostEstimate || 0),
    fuelCost: route.fuelCostEstimate || 0,
    tollCost: route.tollCost || 0,
    frequency: activeTrips > 5 ? 'daily' : activeTrips > 2 ? 'weekly' : 'on-demand',
    activeTrips,
    avgDelay: Math.round(avgDelay),
    reliability,
    completedTrips: completedTrips.length,
    status: statusMap[route.status] || 'active',
    lastUsed: routeTrips.length > 0 ? routeTrips[0].createdAt.split('T')[0] : (route.updatedAt ?? '').split('T')[0],
    createdDate: (route.createdAt ?? '').split('T')[0]
  };
};

export default function RoutePlanningPage() {
  const [viewingRoute, setViewingRoute] = useState<RouteDetails | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('all');
  const [selectedMode, setSelectedMode] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');

  // State for routes loaded from service
  const [routes, setRoutes] = useState<RouteDetails[]>([]);
  // Keep the raw service routes so edit can map a UI row back to its service id
  const [serviceRoutes, setServiceRoutes] = useState<ServiceRoute[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Create / Edit form modal state
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const emptyForm = {
    routeCode: '',
    routeName: '',
    description: '',
    origin: '',
    originCity: '',
    originState: '',
    destination: '',
    destinationCity: '',
    destinationState: '',
    totalDistance: 0,
    estimatedDuration: 0,
    routeType: 'Direct' as ServiceRoute['routeType'],
    tollCost: 0,
    fuelCostEstimate: 0,
  };
  const [formData, setFormData] = useState({ ...emptyForm });

  // Load routes from service
  useEffect(() => {
    loadRouteData();
  }, []);

  const loadRouteData = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      // Fetch routes and trips in parallel
      const [routesResult, tripsResult] = await Promise.all([
        routeService.getAllRoutes(),
        routeService.getAllTrips()
      ]);

      // Map service data to UI format
      setServiceRoutes(routesResult);
      const mappedRoutes = routesResult.map(r => mapServiceRouteToUI(r, tripsResult.data));
      setRoutes(mappedRoutes);
    } catch (error) {
      console.error('Error loading route data:', error);
      setLoadError('Failed to load route data. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefresh = async () => {
    await loadRouteData();
  };

  const handleCreateRoute = () => {
    setEditingRouteId(null);
    setFormData({ ...emptyForm });
    setShowFormModal(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const payload: CreateRouteDto = {
        routeCode: formData.routeCode,
        routeName: formData.routeName,
        description: formData.description || undefined,
        origin: formData.origin,
        originCity: formData.originCity,
        originState: formData.originState,
        destination: formData.destination,
        destinationCity: formData.destinationCity,
        destinationState: formData.destinationState,
        totalDistance: Number(formData.totalDistance) || 0,
        estimatedDuration: Number(formData.estimatedDuration) || 0,
        routeType: formData.routeType,
        tollCost: Number(formData.tollCost) || 0,
        fuelCostEstimate: Number(formData.fuelCostEstimate) || 0,
      };

      if (editingRouteId) {
        await routeService.updateRoute(editingRouteId, payload);
        toast({ title: 'Route updated', description: `${formData.routeCode} was updated successfully.`, variant: 'success' });
      } else {
        await routeService.createRoute(payload);
        toast({ title: 'Route created', description: `${formData.routeCode} was created successfully.`, variant: 'success' });
      }

      setShowFormModal(false);
      await loadRouteData();
    } catch (error) {
      console.error('Error saving route:', error);
      toast({ title: 'Error', description: 'Failed to save the route. Please try again.', variant: 'destructive' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleViewRoute = (route: RouteDetails) => setViewingRoute(route);

  const handleEditRoute = (route: RouteDetails) => {
    // Find the raw service route matching this UI row (match on routeCode which is stable)
    const svc = serviceRoutes.find(r => r.routeCode === route.routeCode);
    if (!svc) {
      toast({ title: 'Cannot edit', description: 'Original route record not found. Please refresh.', variant: 'destructive' });
      return;
    }
    setEditingRouteId(svc.id);
    setFormData({
      routeCode: svc.routeCode,
      routeName: svc.routeName,
      description: svc.description || '',
      origin: svc.origin,
      originCity: svc.originCity,
      originState: svc.originState,
      destination: svc.destination,
      destinationCity: svc.destinationCity,
      destinationState: svc.destinationState,
      totalDistance: svc.totalDistance,
      estimatedDuration: svc.estimatedDuration,
      routeType: svc.routeType,
      tollCost: svc.tollCost || 0,
      fuelCostEstimate: svc.fuelCostEstimate || 0,
    });
    setShowFormModal(true);
  };


  const getTypeColor = (type: string) => {
    const colors: { [key: string]: string } = {
      'primary': 'text-blue-600 bg-blue-50 border-blue-200',
      'alternate': 'text-orange-600 bg-orange-50 border-orange-200',
      'emergency': 'text-red-600 bg-red-50 border-red-200'
    };
    return colors[type] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const getModeColor = (mode: string) => {
    const colors: { [key: string]: string } = {
      'road': 'text-green-600 bg-green-50 border-green-200',
      'rail': 'text-purple-600 bg-purple-50 border-purple-200',
      'air': 'text-blue-600 bg-blue-50 border-blue-200',
      'sea': 'text-teal-600 bg-teal-50 border-teal-200'
    };
    return colors[mode] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'inactive':
        return 'text-gray-600 bg-gray-50 border-gray-200';
      case 'under-review':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getReliabilityColor = (reliability: number) => {
    if (reliability >= 95) return 'text-green-600';
    if (reliability >= 90) return 'text-yellow-600';
    return 'text-red-600';
  };

  const activeRoutes = routes.filter(r => r.status === 'active').length;
  const totalActiveTrips = routes.filter(r => r.status === 'active').reduce((sum, r) => sum + (Number(r.activeTrips) || 0), 0);
  const measured = routes.filter(r => r.status === 'active' && r.reliability !== null);
  const avgReliability = measured.length
    ? (measured.reduce((sum, r) => sum + (r.reliability ?? 0), 0) / (measured.length || 1)).toFixed(1)
    : null;
  const totalDistance = routes.filter(r => r.status === 'active').reduce((sum, r) => sum + (Number(r.distance) || 0), 0);

  const filteredRoutes = routes.filter(route => {
    const matchesSearch = (route.routeCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (route.routeName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (route.origin ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (route.destination ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = selectedType === 'all' || route.routeType === selectedType;
    const matchesMode = selectedMode === 'all' || route.transportMode === selectedMode;
    const matchesStatus = selectedStatus === 'all' || route.status === selectedStatus;
    return matchesSearch && matchesType && matchesMode && matchesStatus;
  });

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Route Planning</span>
          </h1>
          <p className="text-gray-600 mt-1">Manage transportation routes and optimize delivery paths</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button
            variant="outline"
            onClick={handleRefresh}
            disabled={isLoading}
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            <span>{isLoading ? 'Loading...' : 'Refresh'}</span>
          </Button>
          <Button
            onClick={handleCreateRoute}
          >
            <Plus />
            <span>Create Route</span>
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Route className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{activeRoutes}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Active Routes</div>
          <div className="text-xs text-gray-600 mt-1">In Operation</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Truck className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalActiveTrips}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Active Trips</div>
          <div className="text-xs text-gray-600 mt-1">In Transit</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{avgReliability === null ? '—' : `${avgReliability}%`}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Avg Reliability</div>
          <div className="text-xs text-gray-600 mt-1">On-Time Performance</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Navigation className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalDistance.toLocaleString()}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Network</div>
          <div className="text-xs text-gray-600 mt-1">Kilometers</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search routes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Route Types</option>
            <option value="primary">Primary Routes</option>
            <option value="alternate">Alternate Routes</option>
            <option value="emergency">Emergency Routes</option>
          </select>

          <select
            value={selectedMode}
            onChange={(e) => setSelectedMode(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Transport Modes</option>
            <option value="road">Road</option>
            <option value="rail">Rail</option>
            <option value="air">Air</option>
            <option value="sea">Sea</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="under-review">Under Review</option>
          </select>
        </div>
      </div>

      {/* Routes Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Route Details</th>
                <th>Origin → Destination</th>
                <th>Type</th>
                <th>Mode</th>
                <th>Distance</th>
                <th>Est. Time</th>
                <th>Cost</th>
                <th>Active Trips</th>
                <th>Reliability</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan={11} className="text-center">
                    <div className="flex flex-col items-center justify-center">
                      <Loader2 className="w-5 h-5 text-blue-600 animate-spin mb-2" />
                      <span className="text-gray-500">Loading routes...</span>
                    </div>
                  </td>
                </tr>
              ) : loadError ? (
                <tr>
                  <td colSpan={11} className="text-center">
                    <div className="flex flex-col items-center justify-center">
                      <AlertCircle className="w-5 h-5 text-red-500 mb-2" />
                      <span className="text-red-500">{loadError}</span>
                      <button
                        onClick={handleRefresh}
                        className="mt-2 text-blue-600 hover:text-blue-700"
                      >
                        Try again
                      </button>
                    </div>
                  </td>
                </tr>
              ) : filteredRoutes.length === 0 ? (
                <tr>
                  <td colSpan={11} className="text-center">
                    <div className="flex flex-col items-center justify-center">
                      <Route className="w-5 h-5 text-gray-400 mb-2" />
                      <span className="text-gray-500">No routes found</span>
                    </div>
                  </td>
                </tr>
              ) : filteredRoutes.map((route) => (
                <tr key={route.id}>
                  <td>
                    <div className="font-medium text-gray-900">{route.routeCode}</div>
                    <div className="text-gray-600">{route.routeName}</div>
                    <div className="text-xs text-gray-500 mt-1">
                      {(route.waypoints ?? []).length > 0 && `Via: ${route.waypoints.slice(0, 2).join(', ')}${(route.waypoints ?? []).length > 2 ? '...' : ''}`}
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <MapPin className="w-4 h-4 text-green-500" />
                      <span className="text-gray-900">{route.origin}</span>
                    </div>
                    <div className="flex items-center space-x-2 mt-1">
                      <MapPin className="w-4 h-4 text-red-500" />
                      <span className="text-gray-900">{route.destination}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getTypeColor(route.routeType)}`}>
                      {(route.routeType ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getModeColor(route.transportMode)}`}>
                      {(route.transportMode ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td className="font-medium text-gray-900">
                    {(route.distance ?? 0).toLocaleString()} km
                  </td>
                  <td className="text-gray-900">
                    <div className="flex items-center space-x-1">
                      <Clock className="w-4 h-4 text-gray-400" />
                      <span>{route.estimatedTime}h</span>
                    </div>
                    {route.avgDelay > 0 && (
                      <div className="text-xs text-orange-600 flex items-center space-x-1 mt-1">
                        <AlertCircle className="w-3 h-3" />
                        <span>+{route.avgDelay}m avg delay</span>
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center space-x-1 font-medium text-gray-900">
                      <DollarSign className="w-4 h-4 text-gray-400" />
                      <span>₹{((Number(route.routeCost) || 0) / 1000).toFixed(1)}K</span>
                    </div>
                    <div className="text-xs text-gray-500 mt-1">
                      Fuel: ₹{((Number(route.fuelCost) || 0) / 1000).toFixed(1)}K | Toll: ₹{((Number(route.tollCost) || 0) / 1000).toFixed(1)}K
                    </div>
                  </td>
                  <td className="text-center">
                    <div className="flex items-center justify-center space-x-1">
                      <Truck className="w-4 h-4 text-gray-400" />
                      <span className="font-semibold text-gray-900">{route.activeTrips}</span>
                    </div>
                  </td>
                  <td>
                    {route.reliability === null ? (
                      <span className="text-xs text-gray-500">No completed trips</span>
                    ) : (
                    <div className="flex items-center space-x-2">
                      <div className="flex-1 bg-gray-200 rounded-full h-2 w-16">
                        <div
                          className={`h-2 rounded-full ${
                            route.reliability >= 95 ? 'bg-green-500' :
                            route.reliability >= 90 ? 'bg-yellow-500' :
                            'bg-red-500'
                          }`}
                          style={{ width: `${route.reliability}%` }}
                        />
                      </div>
                      <span className={`font-semibold ${getReliabilityColor(route.reliability)}`}>
                        {route.reliability}%
                      </span>
                    </div>
                    )}
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(route.status)}`}>
                      {(route.status ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleViewRoute(route)}
                      >
                        <Eye />
                        <span className="text-gray-700">View</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEditRoute(route)}
                      >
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
      </div>

      {/* Route Performance Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center space-x-3 mb-2">
            <div className="flex-shrink-0 text-gray-400">
              <Route className="h-4 w-4" />
            </div>
            <h3 className="font-semibold text-gray-900">Route Optimization</h3>
          </div>
          <p className="text-sm text-gray-600 mb-2">
            Use AI-powered route planning to minimize distance, fuel costs, and delivery time.
          </p>
          <div className="text-xs text-gray-500 space-y-1">
            <div>• Primary routes for regular shipments</div>
            <div>• Alternate routes for contingency</div>
            <div>• Emergency routes for urgent deliveries</div>
          </div>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center space-x-3 mb-2">
            <div className="flex-shrink-0 text-gray-400">
              <TrendingUp className="h-4 w-4" />
            </div>
            <h3 className="font-semibold text-gray-900">Performance Tracking</h3>
          </div>
          <p className="text-sm text-gray-600 mb-2">
            Monitor route reliability, average delays, and on-time delivery performance.
          </p>
          <div className="text-xs text-gray-500 space-y-1">
            <div>• Reliability: % of on-time deliveries</div>
            <div>• Avg Delay: Minutes behind schedule</div>
            <div>• Active Trips: Current shipments in transit</div>
          </div>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center space-x-3 mb-2">
            <div className="flex-shrink-0 text-gray-400">
              <DollarSign className="h-4 w-4" />
            </div>
            <h3 className="font-semibold text-gray-900">Cost Analysis</h3>
          </div>
          <p className="text-sm text-gray-600 mb-2">
            Track total route costs including fuel, tolls, driver wages, and vehicle maintenance.
          </p>
          <div className="text-xs text-gray-500 space-y-1">
            <div>• Fuel Cost: Major expense component</div>
            <div>• Toll Cost: Highway and bridge fees</div>
            <div>• Total Cost: Per trip or per kilometer</div>
          </div>
        </div>
      </div>

      {/* Create / Edit Route Modal */}
      {showFormModal && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 px-3 py-2 flex items-center justify-between rounded-t-lg z-10 bg-white border-b border-gray-200 text-gray-900">
              <div className="flex items-center gap-2">
                <Route className="h-4 w-4" />
                <h2 className="text-base font-semibold">{editingRouteId ? 'Edit Route' : 'Create New Route'}</h2>
              </div>
              <button onClick={() => setShowFormModal(false)} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
                <span className="text-xl leading-none">&times;</span>
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-3 space-y-2">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Route Code <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={formData.routeCode}
                    onChange={(e) => setFormData({ ...formData, routeCode: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    placeholder="e.g., MUM-BLR-01"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Route Name <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={formData.routeName}
                    onChange={(e) => setFormData({ ...formData, routeName: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    placeholder="e.g., Mumbai to Bangalore Express"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                  rows={2}
                  placeholder="Optional route description"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Origin <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={formData.origin}
                    onChange={(e) => setFormData({ ...formData, origin: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    placeholder="Origin location"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Origin City <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={formData.originCity}
                    onChange={(e) => setFormData({ ...formData, originCity: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Origin State <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={formData.originState}
                    onChange={(e) => setFormData({ ...formData, originState: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Destination <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={formData.destination}
                    onChange={(e) => setFormData({ ...formData, destination: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    placeholder="Destination location"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Destination City <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={formData.destinationCity}
                    onChange={(e) => setFormData({ ...formData, destinationCity: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Destination State <span className="text-red-500">*</span></label>
                  <input
                    type="text"
                    value={formData.destinationState}
                    onChange={(e) => setFormData({ ...formData, destinationState: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Total Distance (km) <span className="text-red-500">*</span></label>
                  <input
                    type="number"
                    min={0}
                    value={formData.totalDistance}
                    onChange={(e) => setFormData({ ...formData, totalDistance: parseFloat(e.target.value) || 0 })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Est. Duration (min) <span className="text-red-500">*</span></label>
                  <input
                    type="number"
                    min={0}
                    value={formData.estimatedDuration}
                    onChange={(e) => setFormData({ ...formData, estimatedDuration: parseFloat(e.target.value) || 0 })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Route Type</label>
                  <select
                    value={formData.routeType}
                    onChange={(e) => setFormData({ ...formData, routeType: e.target.value as ServiceRoute['routeType'] })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="Direct">Direct</option>
                    <option value="Multi-stop">Multi-stop</option>
                    <option value="Circular">Circular</option>
                    <option value="Scheduled">Scheduled</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Toll Cost (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.tollCost}
                    onChange={(e) => setFormData({ ...formData, tollCost: parseFloat(e.target.value) || 0 })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Fuel Cost Estimate (₹)</label>
                  <input
                    type="number"
                    min={0}
                    value={formData.fuelCostEstimate}
                    onChange={(e) => setFormData({ ...formData, fuelCostEstimate: parseFloat(e.target.value) || 0 })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex-1 bg-blue-600 text-white py-2.5 rounded-lg hover:bg-blue-700 font-semibold flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {isSubmitting ? 'Saving...' : editingRouteId ? 'Save Changes' : 'Create Route'}
                </button>
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setShowFormModal(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingRoute && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setViewingRoute(null)}>
          <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="px-3 py-2 border-b border-gray-200 flex items-center justify-between">
              <h2 className="text-base font-semibold text-gray-900">{viewingRoute.routeCode}, {viewingRoute.routeName}</h2>
              <button onClick={() => setViewingRoute(null)} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
            </div>
            <dl className="p-3 grid grid-cols-3 gap-x-3 gap-y-1.5 text-sm">
              {([
                ['Status', (viewingRoute.status ?? '').replace('-', ' ')],
                ['Origin', viewingRoute.origin],
                ['Destination', viewingRoute.destination],
                ['Stops', (viewingRoute.waypoints ?? []).length ? (viewingRoute.waypoints ?? []).join(', ') : 'None'],
                ['Distance', `${(viewingRoute.distance ?? 0).toLocaleString('en-IN')} km`],
                ['Estimated time', `${viewingRoute.estimatedTime} h`],
                ['Fuel estimate', `₹${(viewingRoute.fuelCost ?? 0).toLocaleString('en-IN')}`],
                ['Tolls', `₹${(viewingRoute.tollCost ?? 0).toLocaleString('en-IN')}`],
                ['Cost per km', viewingRoute.distance ? `₹${(viewingRoute.routeCost / viewingRoute.distance).toFixed(2)}` : '—'],
                ['Open trips', String(viewingRoute.activeTrips)],
                ['Completed trips', String(viewingRoute.completedTrips)],
                ['On time', viewingRoute.reliability === null ? 'No completed trips yet' : `${viewingRoute.reliability}% of completed trips`],
                ['Average delay', `${viewingRoute.avgDelay} min (delayed trips)`],
                ['Last used', viewingRoute.lastUsed || '—'],
                ['Created', viewingRoute.createdDate],
              ] as [string, string][]).map(([k, v]) => (
                <React.Fragment key={k}>
                  <dt className="text-gray-500">{k}</dt>
                  <dd className="col-span-2 text-gray-900">{v}</dd>
                </React.Fragment>
              ))}
            </dl>
          </div>
        </div>
      )}
    </div>
  );
}
