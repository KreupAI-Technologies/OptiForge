'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { LogisticsService } from '@/services/logistics.service';
import apiClient from '@/lib/api-client';
import { useToast } from '@/hooks/use-toast';
import { apiErrorMessage } from '@/services/warehouse-task.service';
import { ArrowLeft, Search, Truck, MapPin, Clock, AlertTriangle, CheckCircle, Package, Filter, Eye } from 'lucide-react';

import { RecordDetailsDialog } from '@/components/logistics/RecordDialogs';
interface YardVehicle {
  id: string;
  vehicleNo: string;
  carrierName: string;
  driverName: string;
  driverPhone: string;
  checkInTime: string;
  parkingSpot: string;
  vehicleType: 'truck' | 'trailer' | 'container';
  status: 'checked-in' | 'waiting' | 'at-dock' | 'loading' | 'departed';
  appointmentNo: string;
  dockAssigned: string;
  estimatedDeparture: string;
  waitTime: number;
  trailerNo: string;
  sealNo: string;
  notes: string;
}

export default function YardManagementPage() {
  const router = useRouter();
  const [details, setDetails] = useState<Record<string, unknown> | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [yardVehicles, setYardVehicles] = useState<YardVehicle[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const { toast } = useToast();
  const [assigning, setAssigning] = useState<{ vehicle: YardVehicle; doors: { doorNo: string; doorName: string | null; type: string }[]; doorNo: string } | null>(null);

  const openAssign = async (vehicle: YardVehicle) => {
    try {
      const doors = (await LogisticsService.getDockDoors({ status: 'available' })) as any[];
      setAssigning({ vehicle, doors, doorNo: doors[0]?.doorNo ?? '' });
    } catch (err) {
      toast({ title: 'Could not load dock doors', description: apiErrorMessage(err), variant: 'destructive' });
    }
  };

  /** Sends the vehicle to the chosen dock door (the door becomes occupied). */
  const handleAssignDock = async () => {
    if (!assigning?.doorNo) return;
    try {
      await apiClient.post(`/logistics/yard-vehicles/${assigning.vehicle.id}/assign-dock`, { doorNo: assigning.doorNo });
      toast({ title: `${assigning.vehicle.vehicleNo} sent to dock ${assigning.doorNo}`, variant: 'success' });
      setAssigning(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      toast({ title: 'Could not assign the dock', description: apiErrorMessage(err), variant: 'destructive' });
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await LogisticsService.getYardVehicles();
        const list = Array.isArray(res) ? res : ((res as any)?.data ?? (res as any)?.items ?? []);
        if (cancelled) return;
        setYardVehicles((list as any[]).map((r, i) => ({
          id: String(r.id ?? i),
          vehicleNo: r.vehicleNo ?? '',
          carrierName: r.carrierName ?? '',
          driverName: r.driverName ?? '',
          driverPhone: r.driverPhone ?? '',
          checkInTime: r.checkInTime ?? '',
          parkingSpot: r.parkingSpot ?? '',
          vehicleType: (r.vehicleType ?? 'truck') as YardVehicle['vehicleType'],
          status: (r.status ?? 'checked-in') as YardVehicle['status'],
          appointmentNo: r.appointmentNo ?? '',
          dockAssigned: r.dockAssigned ?? '',
          estimatedDeparture: r.estimatedDeparture ?? '',
          waitTime: Number(r.waitTime ?? 0),
          trailerNo: r.trailerNo ?? '',
          sealNo: r.sealNo ?? '',
          notes: r.notes ?? '',
        })));
      } catch (e) {
        if (!cancelled) setLoadError(e instanceof Error ? e.message : 'Failed to load yard vehicles');
      }
    })();
    return () => { cancelled = true; };
  }, [reloadKey]);

  const yardStats = {
    total: yardVehicles.length,
    checkedIn: yardVehicles.filter(v => v.status === 'checked-in').length,
    waiting: yardVehicles.filter(v => v.status === 'waiting').length,
    atDock: yardVehicles.filter(v => v.status === 'at-dock').length,
    loading: yardVehicles.filter(v => v.status === 'loading').length,
    avgWaitTime: Math.round(yardVehicles.reduce((sum, v) => sum + (Number(v.waitTime) || 0), 0) / (yardVehicles.length || 1)),
    longWait: yardVehicles.filter(v => v.waitTime > 30).length
  };

  const filteredVehicles = yardVehicles.filter(vehicle => {
    const matchesSearch =
      (vehicle.vehicleNo ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (vehicle.carrierName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (vehicle.driverName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (vehicle.parkingSpot ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'all' || vehicle.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'checked-in': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'waiting': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'at-dock': return 'bg-purple-100 text-purple-700 border-purple-200';
      case 'loading': return 'bg-green-100 text-green-700 border-green-200';
      case 'departed': return 'bg-gray-100 text-gray-700 border-gray-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  return (
    <div className="p-3">
      {loadError && (
        <div className="mb-2 bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg text-sm">
          {loadError}
        </div>
      )}
      <div className="mb-2 flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft />
        </Button>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Yard Management</h1>
          <p className="text-sm text-gray-500 mt-1">Track vehicles and parking in warehouse yard</p>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2 mb-2">
        <div className="bg-primary-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <Truck className="w-4 h-4 opacity-80" />
            <span className="text-xl font-semibold">{yardStats.total}</span>
          </div>
          <p className="text-xs font-medium opacity-90">Total Vehicles</p>
        </div>

        <div className="bg-primary-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="w-4 h-4 opacity-80" />
            <span className="text-xl font-semibold">{yardStats.checkedIn}</span>
          </div>
          <p className="text-xs font-medium opacity-90">Checked In</p>
        </div>

        <div className="bg-amber-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <Clock className="w-4 h-4 opacity-80" />
            <span className="text-xl font-semibold">{yardStats.waiting}</span>
          </div>
          <p className="text-xs font-medium opacity-90">Waiting</p>
        </div>

        <div className="bg-primary-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <MapPin className="w-4 h-4 opacity-80" />
            <span className="text-xl font-semibold">{yardStats.atDock}</span>
          </div>
          <p className="text-xs font-medium opacity-90">At Dock</p>
        </div>

        <div className="bg-green-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <Package className="w-4 h-4 opacity-80" />
            <span className="text-xl font-semibold">{yardStats.loading}</span>
          </div>
          <p className="text-xs font-medium opacity-90">Loading</p>
        </div>

        <div className="bg-orange-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <Clock className="w-4 h-4 opacity-80" />
            <span className="text-xl font-semibold">{yardStats.avgWaitTime}</span>
          </div>
          <p className="text-xs font-medium opacity-90">Avg Wait (mins)</p>
        </div>

        <div className="bg-red-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <AlertTriangle className="w-4 h-4 opacity-80" />
            <span className="text-xl font-semibold">{yardStats.longWait}</span>
          </div>
          <p className="text-xs font-medium opacity-90">Long Wait</p>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col md:flex-row gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by vehicle no, carrier, driver, or parking spot..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="checked-in">Checked In</option>
            <option value="waiting">Waiting</option>
            <option value="at-dock">At Dock</option>
            <option value="loading">Loading</option>
            <option value="departed">Departed</option>
          </select>
        </div>

        <div className="mt-3 flex items-center gap-2 text-sm text-gray-600">
          <Filter className="w-4 h-4" />
          <span>Showing {filteredVehicles.length} of {yardStats.total} vehicles</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {filteredVehicles.map((vehicle) => (
          <div key={vehicle.id} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-start justify-between mb-2">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="text-sm font-semibold text-gray-900">{vehicle.vehicleNo}</h3>
                  <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(vehicle.status)}`}>
                    {vehicle.status}
                  </span>
                  <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-gray-100 text-gray-700">
                    {vehicle.vehicleType}
                  </span>
                </div>
                <p className="text-sm font-semibold text-blue-600">{vehicle.carrierName}</p>
              </div>

              {vehicle.waitTime > 30 && (
                <div className="flex-shrink-0 text-gray-400">
                  <AlertTriangle className="h-4 w-4" />
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 mb-2">
              <div className="bg-blue-50 rounded-lg p-3">
                <p className="text-xs text-blue-600 font-medium mb-1">Driver</p>
                <p className="text-sm font-semibold text-blue-900">{vehicle.driverName}</p>
                <p className="text-xs text-blue-700 mt-0.5">{vehicle.driverPhone}</p>
              </div>

              <div className="bg-green-50 rounded-lg p-3">
                <p className="text-xs text-green-600 font-medium mb-1">Parking Spot</p>
                <p className="text-base font-semibold text-green-900">{vehicle.parkingSpot}</p>
                <p className="text-xs text-green-700 mt-0.5">Checked in: {(vehicle.checkInTime ?? '').split(' ')[1]}</p>
              </div>
            </div>

            <div className="bg-gray-50 rounded-lg p-3 mb-2">
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <p className="text-gray-500">Appointment</p>
                  <p className="font-medium text-gray-900">{vehicle.appointmentNo}</p>
                </div>
                <div>
                  <p className="text-gray-500">Dock Assigned</p>
                  <p className="font-medium text-gray-900">{vehicle.dockAssigned}</p>
                </div>
                <div>
                  <p className="text-gray-500">Est. Departure</p>
                  <p className="font-medium text-gray-900">{(vehicle.estimatedDeparture ?? '').split(' ')[1]}</p>
                </div>
                <div>
                  <p className="text-gray-500">Wait Time</p>
                  <p className={`font-medium ${vehicle.waitTime > 30 ? 'text-red-600' : vehicle.waitTime > 0 ? 'text-yellow-600' : 'text-green-600'}`}>
                    {vehicle.waitTime} mins
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 mb-2">
              {vehicle.trailerNo && (
                <div className="bg-purple-50 rounded-lg p-2">
                  <p className="text-xs text-purple-600 font-medium">Trailer</p>
                  <p className="text-sm font-semibold text-purple-900">{vehicle.trailerNo}</p>
                </div>
              )}
              <div className="bg-orange-50 rounded-lg p-2">
                <p className="text-xs text-orange-600 font-medium">Seal No</p>
                <p className="text-sm font-semibold text-orange-900">{vehicle.sealNo}</p>
              </div>
            </div>

            {vehicle.notes && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-2">
                <p className="text-xs text-yellow-600 font-medium mb-1">Notes</p>
                <p className="text-sm text-yellow-900">{vehicle.notes}</p>
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={() => setDetails(vehicle as unknown as Record<string, unknown>)} className="flex-1">
                <Eye />
                View Details
              </Button>
              {(vehicle.status === 'waiting' || vehicle.status === 'checked-in') && (
                <Button variant="outline" onClick={() => openAssign(vehicle)}>
                  Assign Dock
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      {filteredVehicles.length === 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-3 text-center">
          <Truck className="w-5 h-5 text-gray-400 mb-2" />
          <p className="text-gray-500 text-base mb-2">No vehicles found</p>
          <p className="text-sm text-gray-400">Try adjusting your search or filter criteria</p>
        </div>
      )}

      <div className="mt-3 bg-blue-50 border border-blue-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-blue-900 mb-2">Yard Status Guide:</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm text-blue-700">
          <div><span className="font-medium">Checked In:</span> Vehicle entered yard, parking assigned</div>
          <div><span className="font-medium">Waiting:</span> Waiting for dock assignment or availability</div>
          <div><span className="font-medium">At Dock:</span> Vehicle moved to assigned dock door</div>
          <div><span className="font-medium">Loading:</span> Loading/unloading operation in progress</div>
        </div>
      </div>
      {details && <RecordDetailsDialog title="Yard vehicle" record={details} onClose={() => setDetails(null)} />}
        {assigning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-md rounded-lg bg-white p-3">
            <h2 className="text-base font-semibold mb-2">Assign a dock to {assigning.vehicle.vehicleNo}</h2>
            {(assigning.doors ?? []).length === 0 ? (
              <p className="text-sm text-gray-600">No dock door is available right now.</p>
            ) : (
              <select
                value={assigning.doorNo}
                onChange={(e) => setAssigning({ ...assigning, doorNo: e.target.value })}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                aria-label="Dock door"
              >
                {(assigning.doors ?? []).map((d) => (
                  <option key={d.doorNo} value={d.doorNo}>
                    {d.doorNo} {d.doorName ? `- ${d.doorName}` : ''} ({d.type})
                  </option>
                ))}
              </select>
            )}
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAssigning(null)}>Cancel</Button>
              <Button onClick={handleAssignDock} disabled={!assigning.doorNo}>
                Assign
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
