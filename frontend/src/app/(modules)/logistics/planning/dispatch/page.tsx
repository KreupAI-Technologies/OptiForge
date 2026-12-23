'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText, percentText, timeText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { LogisticsService } from '@/services/logistics.service';
import { RecordDialogHost, errorMessage, type DialogState } from '@/components/logistics/RecordDialogs';
import { TRIP_FIELDS } from '@/components/logistics/record-fields';
import {
  Send,
  Plus,
  Edit2,
  Eye,
  Search,
  Truck,
  User,
  MapPin,
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle
} from 'lucide-react';

interface DispatchDetails {
  id: number;
  tripId: string;
  rawStatus: string;
  raw: Record<string, unknown>;
  dispatchId: string;
  loadId: string;
  vehicleNumber: string;
  driverName: string;
  driverPhone: string;
  origin: string;
  destination: string;
  routeCode: string;
  distance: number; // in km
  estimatedTime: number; // in hours
  scheduledDeparture: string;
  actualDeparture: string | null;
  estimatedArrival: string;
  actualArrival: string | null;
  shipments: number;
  totalWeight: number; // in kg
  priority: 'urgent' | 'high' | 'normal' | 'low';
  status: 'scheduled' | 'departed' | 'in-transit' | 'delayed' | 'arrived' | 'cancelled';
  currentLocation: string;
  completionPercentage: number;
  dispatchedBy: string;
  remarks: string;
  fuelCost: number;
  tollCost: number;
}

export default function DispatchManagementPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedPriority, setSelectedPriority] = useState('all');

  const [dispatches, setDispatches] = useState<DispatchDetails[]>([]);

  const [dialog, setDialog] = useState<DialogState>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // A dispatch is a trip: planned -> scheduled (released) -> in progress (dispatched) -> completed.
  useEffect(() => {
    const loadDispatches = async () => {
      try {
        const [rows, vehicles, drivers] = await Promise.all([
          LogisticsService.getTrips(),
          LogisticsService.getVehicles().catch(() => []),
          LogisticsService.getDrivers().catch(() => []),
        ]);
        const vehicleBy = new Map((vehicles || []).map((v: any) => [String(v.id), v]));
        const driverBy = new Map((drivers || []).map((d: any) => [String(d.id), d]));
        const statusOf = (r: any): DispatchDetails['status'] => {
          switch (r.status) {
            case 'In Progress': return 'in-transit';
            case 'Completed': return 'arrived';
            case 'Cancelled': return 'cancelled';
            case 'Delayed': return 'delayed';
            default: return 'scheduled';
          }
        };
        const mapped: DispatchDetails[] = (rows || []).map((row: any, index: number) => {
          const v: any = vehicleBy.get(String(row.vehicleId)) ?? {};
          const d: any = driverBy.get(String(row.driverId)) ?? {};
          const plannedEnd = row.plannedEndTime ?? '';
          const late = row.status === 'In Progress' && plannedEnd && new Date(plannedEnd) < new Date();
          return {
            id: index + 1,
            tripId: String(row.id),
            rawStatus: String(row.status ?? ''),
            raw: row,
            dispatchId: row.tripNumber ?? String(row.id ?? ''),
            loadId: row.referenceNumber ?? '',
            vehicleNumber: v.registrationNumber ?? v.vehicleCode ?? '',
            driverName: d.fullName ?? [d.firstName, d.lastName].filter(Boolean).join(' '),
            driverPhone: d.mobileNumber ?? '',
            origin: row.originName ?? '',
            destination: row.destinationName ?? '',
            routeCode: row.tripType ?? '',
            distance: Number(row.plannedDistance ?? 0),
            estimatedTime: Math.round(Number(row.estimatedDurationMinutes ?? 0) / 6) / 10,
            scheduledDeparture: row.plannedStartTime ?? '',
            actualDeparture: row.actualStartTime ?? null,
            estimatedArrival: plannedEnd,
            actualArrival: row.actualEndTime ?? null,
            shipments: Number(row.numberOfShipments ?? 0),
            totalWeight: Number(row.loadWeight ?? 0),
            priority: 'normal',
            status: late ? 'delayed' : statusOf(row),
            currentLocation: row.lastLocationUpdateAt
              ? `${Number(row.currentLatitude).toFixed(3)}, ${Number(row.currentLongitude).toFixed(3)}`
              : row.status === 'Completed' ? row.destinationName ?? '' : row.originName ?? '',
            completionPercentage: Number(row.completionPercentage ?? (row.status === 'Completed' ? 100 : 0)),
            dispatchedBy: row.createdBy ?? '',
            remarks: row.notes ?? '',
            fuelCost: Number(row.fuelCost ?? 0),
            tollCost: Number(row.tollCharges ?? 0),
          };
        });
        setDispatches(mapped);
      } catch (error) {
        setMessage({ ok: false, text: errorMessage(error) });
        setDispatches([]);
      }
    };
    loadDispatches();
  }, [reloadKey]);

  /** The next step a dispatch can take, by its trip status. */
  const nextStep = (d: DispatchDetails): { action: string; label: string } | null => {
    switch (d.rawStatus) {
      case 'Planned':
      case 'On Hold': return { action: 'schedule', label: 'Release' };
      case 'Scheduled': return { action: 'start', label: 'Dispatch' };
      case 'In Progress':
      case 'Delayed': return { action: 'complete', label: 'Mark arrived' };
      default: return null;
    }
  };

  const act = async (d: DispatchDetails, action: string) => {
    let body: unknown;
    if (action === 'cancel') {
      const reason = window.prompt(`Reason for cancelling ${d.dispatchId}?`);
      if (!reason?.trim()) return;
      body = { reason: reason.trim() };
    }
    setBusyId(d.tripId);
    try {
      await LogisticsService.recordAction('trips', d.tripId, action, body ?? {});
      setMessage({ ok: true, text: `${d.dispatchId}: ${action === 'start' ? 'dispatched' : action === 'schedule' ? 'released for dispatch' : action === 'complete' ? 'arrived' : 'cancelled'}` });
      setReloadKey((k) => k + 1);
    } catch (e) {
      setMessage({ ok: false, text: errorMessage(e) });
    } finally {
      setBusyId(null);
    }
  };

  const getStatusColor = (status: string) => {
    const colors: { [key: string]: string } = {
      'scheduled': 'text-blue-600 bg-blue-50 border-blue-200',
      'departed': 'text-purple-600 bg-purple-50 border-purple-200',
      'in-transit': 'text-green-600 bg-green-50 border-green-200',
      'delayed': 'text-orange-600 bg-orange-50 border-orange-200',
      'arrived': 'text-gray-600 bg-gray-50 border-gray-200',
      'cancelled': 'text-red-600 bg-red-50 border-red-200'
    };
    return colors[status] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const getPriorityColor = (priority: string) => {
    const colors: { [key: string]: string } = {
      'urgent': 'text-red-600 bg-red-50 border-red-200',
      'high': 'text-orange-600 bg-orange-50 border-orange-200',
      'normal': 'text-blue-600 bg-blue-50 border-blue-200',
      'low': 'text-gray-600 bg-gray-50 border-gray-200'
    };
    return colors[priority] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'arrived':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'cancelled':
        return <XCircle className="w-4 h-4 text-red-500" />;
      case 'delayed':
        return <AlertCircle className="w-4 h-4 text-orange-500" />;
      default:
        return <Clock className="w-4 h-4 text-blue-500" />;
    }
  };

  const totalDispatches = dispatches.length;
  const inTransit = dispatches.filter(d => d.status === 'in-transit' || d.status === 'departed').length;
  const onTimeDeliveries = dispatches.filter(d => d.status === 'arrived' && d.actualArrival && d.actualArrival <= d.estimatedArrival).length;
  const totalArrived = dispatches.filter(d => d.status === 'arrived').length;
  const onTimePercentage = totalArrived > 0 ? percentText(onTimeDeliveries, totalArrived, 1) : '0';

  const filteredDispatches = dispatches.filter(dispatch => {
    const matchesSearch = (dispatch.dispatchId ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (dispatch.loadId ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (dispatch.vehicleNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (dispatch.driverName ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = selectedStatus === 'all' || dispatch.status === selectedStatus;
    const matchesPriority = selectedPriority === 'all' || dispatch.priority === selectedPriority;
    return matchesSearch && matchesStatus && matchesPriority;
  });

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Dispatch Management</span>
          </h1>
          <p className="text-gray-600 mt-1">Track and manage vehicle dispatches and deliveries</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button onClick={() => setDialog({ mode: 'create' })}>
            <Plus />
            <span>Create Dispatch</span>
          </Button>
        </div>
      </div>
      {message && (
        <div className={`px-3 py-2 rounded-lg text-sm flex justify-between border ${message.ok ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-700'}`}>
          <span>{message.text}</span>
          <button onClick={() => setMessage(null)}>×</button>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Send className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalDispatches}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Dispatches</div>
          <div className="text-xs text-gray-600 mt-1">Active & Completed</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Truck className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{inTransit}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">In Transit</div>
          <div className="text-xs text-gray-600 mt-1">Currently Moving</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{onTimePercentage}%</span>
          </div>
          <div className="text-sm font-medium text-gray-600">On-Time Delivery</div>
          <div className="text-xs text-gray-600 mt-1">Performance Rate</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <AlertCircle className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{dispatches.filter(d => d.status === 'delayed').length}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Delayed</div>
          <div className="text-xs text-gray-600 mt-1">Requires Attention</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search dispatches..."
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
            <option value="scheduled">Scheduled</option>
            <option value="departed">Departed</option>
            <option value="in-transit">In Transit</option>
            <option value="delayed">Delayed</option>
            <option value="arrived">Arrived</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <select
            value={selectedPriority}
            onChange={(e) => setSelectedPriority(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Priorities</option>
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>
        </div>
      </div>

      {/* Dispatches Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Dispatch Details</th>
                <th>Vehicle & Driver</th>
                <th>Route</th>
                <th>Schedule</th>
                <th>Current Location</th>
                <th>Progress</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredDispatches.map((dispatch) => (
                <tr key={dispatch.id}>
                  <td>
                    <div className="font-medium text-gray-900">{dispatch.dispatchId}</div>
                    <div className="text-gray-600">Load: {dispatch.loadId}</div>
                    <div className="text-xs text-gray-500 mt-1">{dispatch.shipments} shipments • {((Number(dispatch.totalWeight) || 0) / 1000).toFixed(1)}T</div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2 font-medium text-gray-900">
                      <Truck className="w-4 h-4 text-gray-400" />
                      <span>{dispatch.vehicleNumber}</span>
                    </div>
                    <div className="flex items-center space-x-2 text-gray-600 mt-1">
                      <User className="w-4 h-4 text-gray-400" />
                      <span>{dispatch.driverName}</span>
                    </div>
                    <div className="text-xs text-gray-500 mt-1">{dispatch.driverPhone}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">{dispatch.origin}</div>
                    <div className="text-gray-600">→ {dispatch.destination}</div>
                    <div className="text-xs text-gray-500 mt-1">{dispatch.routeCode} • {dispatch.distance}km</div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1 text-gray-900">
                      <Calendar className="w-3 h-3 text-gray-400" />
                      <span>{dateText(dispatch.scheduledDeparture)}</span>
                    </div>
                    <div className="flex items-center space-x-1 text-gray-600 mt-1">
                      <Clock className="w-3 h-3 text-gray-400" />
                      <span>{timeText(dispatch.scheduledDeparture, [], { hour: '2-digit', minute: '2-digit' })}</span>
                    </div>
                    {dispatch.actualDeparture && (
                      <div className="text-xs text-green-600 mt-1">
                        Departed: {timeText(dispatch.actualDeparture, [], { hour: '2-digit', minute: '2-digit' })}
                      </div>
                    )}
                  </td>
                  <td>
                    <div className="flex items-center space-x-2 text-gray-900">
                      <MapPin className="w-4 h-4 text-blue-500" />
                      <span>{dispatch.currentLocation}</span>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <div className="flex-1 bg-gray-200 rounded-full h-2 w-20">
                        <div
                          className="h-2 rounded-full bg-purple-500"
                          style={{ width: `${dispatch.completionPercentage}%` }}
                        />
                      </div>
                      <span className="font-semibold text-gray-900">
                        {dispatch.completionPercentage}%
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getPriorityColor(dispatch.priority)}`}>
                      {(dispatch.priority ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      {getStatusIcon(dispatch.status)}
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(dispatch.status)}`}>
                        {(dispatch.status ?? '').replace('-', ' ').toUpperCase()}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <Button variant="outline" size="sm" onClick={() => setDialog({ mode: 'view', record: dispatch.raw })}>
                        <Eye />
                        <span className="text-gray-700">View</span>
                      </Button>
                      {(dispatch.rawStatus === 'Planned' || dispatch.rawStatus === 'On Hold') && (
                        <Button variant="outline" size="sm" onClick={() => setDialog({ mode: 'edit', record: dispatch.raw })}>
                          <Edit2 />
                          <span className="text-gray-700">Edit</span>
                        </Button>
                      )}
                      {nextStep(dispatch) && (
                        <Button size="sm" disabled={busyId === dispatch.tripId} onClick={() => act(dispatch, nextStep(dispatch)!.action)}>
                          <Send />
                          <span>{nextStep(dispatch)!.label}</span>
                        </Button>
                      )}
                      {['Planned', 'On Hold', 'Scheduled'].includes(dispatch.rawStatus) && (
                        <Button variant="ghost" size="sm" disabled={busyId === dispatch.tripId} onClick={() => act(dispatch, 'cancel')} title="Cancel dispatch" className="text-red-700">
                          <XCircle />
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Dispatch Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center space-x-3 mb-2">
            <div className="flex-shrink-0 text-gray-400">
              <Send className="h-4 w-4" />
            </div>
            <h3 className="font-semibold text-gray-900">Dispatch Process</h3>
          </div>
          <p className="text-sm text-gray-600 mb-2">
            Manage the complete dispatch lifecycle from scheduling to delivery confirmation.
          </p>
          <div className="text-xs text-gray-500 space-y-1">
            <div>• Schedule dispatches with load assignments</div>
            <div>• Track real-time vehicle locations</div>
            <div>• Monitor delivery progress and ETAs</div>
          </div>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center space-x-3 mb-2">
            <div className="flex-shrink-0 text-gray-400">
              <Truck className="h-4 w-4" />
            </div>
            <h3 className="font-semibold text-gray-900">Vehicle & Driver Tracking</h3>
          </div>
          <p className="text-sm text-gray-600 mb-2">
            Monitor vehicle assignments, driver details, and real-time location updates.
          </p>
          <div className="text-xs text-gray-500 space-y-1">
            <div>• Vehicle allocation and availability</div>
            <div>• Driver contact information</div>
            <div>• GPS tracking and route adherence</div>
          </div>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center space-x-3 mb-2">
            <div className="flex-shrink-0 text-gray-400">
              <AlertCircle className="h-4 w-4" />
            </div>
            <h3 className="font-semibold text-gray-900">Exception Management</h3>
          </div>
          <p className="text-sm text-gray-600 mb-2">
            Handle delays, route deviations, and delivery exceptions proactively.
          </p>
          <div className="text-xs text-gray-500 space-y-1">
            <div>• Real-time delay notifications</div>
            <div>• Route deviation alerts</div>
            <div>• Alternate route recommendations</div>
          </div>
        </div>
      </div>
      <RecordDialogHost
        state={dialog}
        setState={setDialog}
        onSaved={() => setReloadKey((k) => k + 1)}
        resource="trips"
        noun="Dispatch"
        fields={TRIP_FIELDS}
      />
    </div>
  );
}
