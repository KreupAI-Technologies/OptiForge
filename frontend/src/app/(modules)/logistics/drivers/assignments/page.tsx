'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText, dateTimeText } from '@/lib/date-text';
import React, { useState, useEffect, useRef } from 'react';
import {
  User,
  Plus,
  Edit2,
  Eye,
  Search,
  Truck,
  Clock,
  MapPin,
  CheckCircle,
  AlertCircle,
  Phone,
} from 'lucide-react';
import { tripFigures } from '@/lib/logistics-view';
import { LogisticsService } from '@/services/logistics.service';

import { RecordDialogHost, type DialogState } from '@/components/logistics/RecordDialogs';
import { TRIP_FIELDS } from '@/components/logistics/record-fields';
import { compactMoney } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
interface DriverAssignment {
  id: number;
  assignmentId: string;
  driverId: string;
  driverName: string;
  driverPhone: string;
  licenseNumber: string;
  licenseExpiry: string;
  vehicleId: string;
  vehicleNumber: string;
  vehicleType: string;
  assignmentType: 'permanent' | 'temporary' | 'relief' | 'shared';
  validFrom: string;
  currentTrip: string | null;
  currentLoad: string | null;
  currentLocation: string;
  tripStatus: 'available' | 'on-trip' | 'resting' | 'on-leave' | 'inactive';
  totalTripsAssigned: number;
  completedTrips: number;
  totalDistance: number; // km
  totalRevenue: number; // ₹
  nextAvailableTime: string | null;
  status: 'active' | 'inactive' | 'suspended' | 'on-leave';
  currency?: string;
}

const ASSIGNMENT_TYPE: Record<string, DriverAssignment['assignmentType']> = {
  Permanent: 'permanent',
  Contract: 'temporary',
  Temporary: 'temporary',
};

const DRIVER_STATUS: Record<string, DriverAssignment['status']> = {
  Active: 'active',
  'On Trip': 'active',
  'On Leave': 'on-leave',
  Suspended: 'suspended',
};

export default function DriverAssignmentsPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const rawOf = useRef(new WeakMap<object, Record<string, unknown>>());
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedTripStatus, setSelectedTripStatus] = useState('all');
  const [selectedAssignmentType, setSelectedAssignmentType] = useState('all');

  const [assignments, setAssignments] = useState<DriverAssignment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [raw, trips, shipments, vehicles] = await Promise.all([
          LogisticsService.getDrivers(),
          LogisticsService.getTrips(),
          LogisticsService.getShipments(),
          LogisticsService.getVehicles(),
        ]);
        const vehicleById = new Map(vehicles.map((v) => [v.id, v]));
        const list = Array.isArray(raw) ? raw : [];
        const mapped: DriverAssignment[] = list.map((r, idx) => {
          const own = trips.filter((t) => t.driverId === r.id);
          const running = own.find((t) => ['In Progress', 'Delayed'].includes(t.status) && !t.actualEndTime);
          const f = tripFigures(own, shipments);
          const vehicle = vehicleById.get(r.currentVehicleId);
          return {
            id: idx + 1,
            assignmentId: r.driverCode ?? '',
            driverId: r.driverCode ?? '',
            driverName: r.fullName ?? '',
            driverPhone: r.mobileNumber ?? '',
            licenseNumber: r.licenseNumber ?? '',
            licenseExpiry: r.licenseExpiryDate ?? '',
            vehicleId: vehicle?.vehicleCode ?? '',
            vehicleNumber: r.currentVehicleNumber ?? '',
            vehicleType: vehicle?.vehicleType ?? '',
            assignmentType: ASSIGNMENT_TYPE[r.employmentType] ?? 'temporary',
            validFrom: r.joiningDate ?? '',
            currentTrip: running?.tripNumber ?? null,
            currentLoad: running ? `${Number(running.loadWeight ?? 0).toLocaleString()} ${running.weightUnit ?? ''}`.trim() : null,
            currentLocation: running
              ? `${running.originCity ?? running.originName ?? ''} to ${running.destinationCity ?? running.destinationName ?? ''}`
              : (r.city ?? ''),
            tripStatus: running
              ? 'on-trip'
              : r.status === 'On Leave'
                ? 'on-leave'
                : r.isAvailable && ['Active', 'On Trip'].includes(r.status)
                  ? 'available'
                  : 'inactive',
            totalTripsAssigned: f.trips,
            completedTrips: f.completed,
            totalDistance: f.distance,
            totalRevenue: f.revenue,
            nextAvailableTime: running?.plannedEndTime ?? null,
            status: DRIVER_STATUS[r.status] ?? 'inactive',
            currency: r.currency,
          };
        });
        mapped.forEach((m: object, i: number) => rawOf.current.set(m, list[i] as unknown as Record<string, unknown>));
        if (!cancelled) setAssignments(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load drivers');
          setAssignments([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const getStatusColor = (status: string) => {
    const colors: { [key: string]: string } = {
      'active': 'text-green-600 bg-green-50 border-green-200',
      'inactive': 'text-gray-600 bg-gray-50 border-gray-200',
      'suspended': 'text-red-600 bg-red-50 border-red-200',
      'on-leave': 'text-yellow-600 bg-yellow-50 border-yellow-200'
    };
    return colors[status] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const getTripStatusColor = (status: string) => {
    const colors: { [key: string]: string } = {
      'available': 'text-green-600 bg-green-50 border-green-200',
      'on-trip': 'text-blue-600 bg-blue-50 border-blue-200',
      'resting': 'text-yellow-600 bg-yellow-50 border-yellow-200',
      'on-leave': 'text-orange-600 bg-orange-50 border-orange-200',
      'inactive': 'text-gray-600 bg-gray-50 border-gray-200'
    };
    return colors[status] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const getAssignmentTypeColor = (type: string) => {
    const colors: { [key: string]: string } = {
      'permanent': 'text-green-600 bg-green-50',
      'temporary': 'text-blue-600 bg-blue-50',
      'relief': 'text-orange-600 bg-orange-50',
      'shared': 'text-purple-600 bg-purple-50'
    };
    return colors[type] || 'text-gray-600 bg-gray-50';
  };

  const totalAssignments = assignments.length;
  const activeAssignments = assignments.filter(a => a.status === 'active').length;
  const onTripDrivers = assignments.filter(a => a.tripStatus === 'on-trip').length;
  const availableDrivers = assignments.filter(a => a.tripStatus === 'available').length;

  const filteredAssignments = assignments.filter(assignment => {
    const matchesSearch = (assignment.assignmentId ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (assignment.driverName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (assignment.vehicleNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (assignment.driverId ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = selectedStatus === 'all' || assignment.status === selectedStatus;
    const matchesTripStatus = selectedTripStatus === 'all' || assignment.tripStatus === selectedTripStatus;
    const matchesAssignmentType = selectedAssignmentType === 'all' || assignment.assignmentType === selectedAssignmentType;
    return matchesSearch && matchesStatus && matchesTripStatus && matchesAssignmentType;
  });

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Driver Assignments</span>
          </h1>
          <p className="text-gray-600 mt-1">Manage driver-vehicle assignments and availability</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button onClick={() => setDialog({ mode: 'create' })}>
            <Plus />
            <span>New Assignment</span>
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading drivers…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <User className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalAssignments}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Assignments</div>
          <div className="text-xs text-gray-600 mt-1">All Driver-Vehicle Pairs</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{activeAssignments}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Active Assignments</div>
          <div className="text-xs text-gray-600 mt-1">Currently Operational</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Truck className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{onTripDrivers}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">On Trip</div>
          <div className="text-xs text-gray-600 mt-1">Currently Driving</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Clock className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{availableDrivers}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Available</div>
          <div className="text-xs text-gray-600 mt-1">Ready for Assignment</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search assignments..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="suspended">Suspended</option>
            <option value="on-leave">On Leave</option>
          </select>

          <select
            value={selectedTripStatus}
            onChange={(e) => setSelectedTripStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Trip Status</option>
            <option value="available">Available</option>
            <option value="on-trip">On Trip</option>
            <option value="resting">Resting</option>
            <option value="on-leave">On Leave</option>
            <option value="inactive">Inactive</option>
          </select>

          <ListSelect list="logistics_assignments_assignment_type" keepEmpty
            value={selectedAssignmentType}
            onChange={(e) => setSelectedAssignmentType(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Assignment Types</option>
          </ListSelect>
        </div>
      </div>

      {/* Assignments Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Assignment ID</th>
                <th>Driver Details</th>
                <th>Vehicle Assigned</th>
                <th>Assignment Type</th>
                <th>Current Status</th>
                <th>Performance</th>
                <th>Availability</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredAssignments.map((assignment) => (
                <tr key={assignment.id}>
                  <td>
                    <div className="font-medium text-gray-900">{assignment.assignmentId}</div>
                    <div className="text-xs text-gray-500">
                      From: {dateText(assignment.validFrom)}
                    </div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{assignment.driverName}</div>
                    <div className="text-gray-600">{assignment.driverId}</div>
                    <div className="flex items-center space-x-1 text-xs text-gray-500 mt-1">
                      <Phone className="w-3 h-3" />
                      <span>{assignment.driverPhone}</span>
                    </div>
                    <div className="text-xs text-gray-500">
                      License: {assignment.licenseNumber}
                    </div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{assignment.vehicleNumber}</div>
                    <div className="text-gray-600">{assignment.vehicleType}</div>
                    <div className="text-xs text-gray-500">{assignment.vehicleId}</div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getAssignmentTypeColor(assignment.assignmentType)}`}>
                      {(assignment.assignmentType ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    {assignment.currentTrip ? (
                      <>
                        <div className="font-medium text-blue-600">{assignment.currentTrip}</div>
                        <div className="text-xs text-gray-600">Load: {assignment.currentLoad}</div>
                        <div className="flex items-center space-x-1 text-xs text-gray-500 mt-1">
                          <MapPin className="w-3 h-3" />
                          <span>{assignment.currentLocation}</span>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-gray-600">No active trip</div>
                        <div className="flex items-center space-x-1 text-xs text-gray-500 mt-1">
                          <MapPin className="w-3 h-3" />
                          <span>{assignment.currentLocation}</span>
                        </div>
                        {assignment.nextAvailableTime && (
                          <div className="text-xs text-blue-600 mt-1">
                            Next: {dateTimeText(assignment.nextAvailableTime)}
                          </div>
                        )}
                      </>
                    )}
                  </td>
                  <td>
                    <div className="text-gray-900">{assignment.totalTripsAssigned} trips</div>
                    <div className="text-xs text-green-600">✓ {assignment.completedTrips} completed</div>
                    <div className="text-xs text-gray-600">{(assignment.totalDistance ?? 0).toLocaleString()} km</div>
                    <div className="text-xs text-blue-600">{compactMoney(Number(assignment.totalRevenue) || 0, assignment.currency)} revenue</div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getTripStatusColor(assignment.tripStatus)}`}>
                      {(assignment.tripStatus ?? '').replace('-', ' ').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(assignment.status)}`}>
                      {(assignment.status ?? '').replace('-', ' ').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <Button variant="outline" size="sm" onClick={() => setDialog({ mode: 'view', record: rawOf.current.get(assignment) })}>
                        <Eye />
                        <span className="text-gray-700">View</span>
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => setDialog({ mode: 'edit', record: rawOf.current.get(assignment) })}>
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
      <RecordDialogHost
        state={dialog}
        setState={setDialog}
        onSaved={() => setReloadKey((k) => k + 1)}
        resource="trips"
        noun="Assignment"
        fields={TRIP_FIELDS}
      />
    </div>
  );
}
