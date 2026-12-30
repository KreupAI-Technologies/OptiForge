'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect, useRef } from 'react';
import {
  TrendingUp,
  Eye,
  Search,
  Banknote,
  AlertCircle,
  BarChart3,
  Activity,
  Percent,
} from 'lucide-react';
import { fleetPeriod, ratingOf, tripFigures } from '@/lib/logistics-view';
import { percentOf } from '@/lib/date-text';
import { LogisticsService } from '@/services/logistics.service';

import { RecordDialogHost, type DialogState } from '@/components/logistics/RecordDialogs';
import { VEHICLE_FIELDS } from '@/components/logistics/record-fields';
import { useRouter } from 'next/navigation';
import { compactMoney, currencySign, sharedCurrency } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
interface VehicleUtilization {
  id: number;
  vehicleId: string;
  vehicleNumber: string;
  vehicleType: string;
  make: string;
  model: string;
  totalDays: number; // days in period
  activeDays: number; // days vehicle was used
  idleDays: number; // days vehicle was idle
  utilizationPercentage: number; // (activeDays / totalDays) * 100
  totalTrips: number;
  totalDistance: number; // km
  avgTripDistance: number; // km
  totalRevenue: number; // ₹
  revenuePerKm: number; // ₹/km
  revenuePerDay: number; // ₹/day
  operatingCost: number; // ₹
  fuelCost: number; // ₹
  maintenanceCost: number; // ₹
  profitability: number; // revenue - operating cost
  profitMargin: number; // (profitability / revenue) * 100
  loadCapacityUtilization: number; // average load % per trip
  driverName: string;
  currentStatus: 'active' | 'idle' | 'maintenance' | 'offline';
  performanceRating: 'excellent' | 'good' | 'average' | 'poor';
  currency?: string;
}

export default function FleetUtilizationPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const rawOf = useRef(new WeakMap<object, Record<string, unknown>>());
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedType, setSelectedType] = useState('all');
  const [selectedPerformance, setSelectedPerformance] = useState('all');

  const [utilizationData, setUtilizationData] = useState<VehicleUtilization[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [raw, trips, shipments, drivers] = await Promise.all([
          LogisticsService.getVehicles(),
          LogisticsService.getTrips(),
          LogisticsService.getShipments(),
          LogisticsService.getDrivers(),
        ]);
        const period = fleetPeriod(trips);
        const list = Array.isArray(raw) ? raw : [];
        const mapped: VehicleUtilization[] = list.map((r, idx) => {
          const f = tripFigures(
            trips.filter((t) => t.vehicleId === r.id),
            shipments,
          );
          const down = r.status === 'Under Maintenance' || r.status === 'Breakdown';
          const utilization = percentOf(f.activeDays, period.days);
          const profit = f.revenue - f.cost;
          return {
            id: idx + 1,
            vehicleId: r.vehicleCode ?? '',
            vehicleNumber: r.registrationNumber ?? '',
            vehicleType: r.vehicleType ?? '',
            make: r.make ?? '',
            model: r.model ?? '',
            totalDays: period.days,
            activeDays: f.activeDays,
            idleDays: Math.max(0, period.days - f.activeDays),
            utilizationPercentage: utilization,
            totalTrips: f.trips,
            totalDistance: f.distance,
            avgTripDistance: f.averageDistance,
            totalRevenue: f.revenue,
            revenuePerKm: f.distance ? Math.round(f.revenue / f.distance) : 0,
            revenuePerDay: f.activeDays ? Math.round(f.revenue / f.activeDays) : 0,
            operatingCost: f.cost,
            fuelCost: f.fuelCost,
            maintenanceCost: f.maintenanceCost,
            profitability: profit,
            profitMargin: percentOf(profit, f.revenue),
            loadCapacityUtilization: percentOf(f.averageLoad, Number(r.loadCapacity) || 0),
            driverName: drivers.find((d) => d.currentVehicleId === r.id)?.fullName ?? '',
            currentStatus: down
              ? 'maintenance'
              : ['Inactive', 'Retired'].includes(r.status)
                ? 'offline'
                : f.active > 0
                  ? 'active'
                  : 'idle',
            performanceRating: ratingOf(utilization),
            currency: r.currency,
          };
        });
        mapped.forEach((m: object, i: number) => rawOf.current.set(m, list[i] as unknown as Record<string, unknown>));
        if (!cancelled) setUtilizationData(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load vehicles');
          setUtilizationData([]);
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
      'idle': 'text-yellow-600 bg-yellow-50 border-yellow-200',
      'maintenance': 'text-orange-600 bg-orange-50 border-orange-200',
      'offline': 'text-red-600 bg-red-50 border-red-200'
    };
    return colors[status] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const getPerformanceColor = (rating: string) => {
    const colors: { [key: string]: string } = {
      'excellent': 'text-green-600 bg-green-50 border-green-200',
      'good': 'text-blue-600 bg-blue-50 border-blue-200',
      'average': 'text-yellow-600 bg-yellow-50 border-yellow-200',
      'poor': 'text-red-600 bg-red-50 border-red-200'
    };
    return colors[rating] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const getUtilizationColor = (percentage: number) => {
    if (percentage >= 80) return 'text-green-600';
    if (percentage >= 60) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getProfitMarginColor = (margin: number) => {
    if (margin >= 25) return 'text-green-600';
    if (margin >= 15) return 'text-yellow-600';
    return 'text-red-600';
  };

  const totalVehicles = utilizationData.length;
  const avgUtilization = utilizationData.reduce((sum, v) => sum + (Number(v.utilizationPercentage) || 0), 0) / (totalVehicles || 1);
  const totalRevenue = utilizationData.reduce((sum, v) => sum + (Number(v.totalRevenue) || 0), 0);
  const totalProfitability = utilizationData.reduce((sum, v) => sum + (Number(v.profitability) || 0), 0);
  const avgProfitMargin = totalRevenue ? (totalProfitability / totalRevenue) * 100 : 0;

  const filteredData = utilizationData.filter(vehicle => {
    const matchesSearch = (vehicle.vehicleNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (vehicle.vehicleId ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (vehicle.driverName ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = selectedStatus === 'all' || vehicle.currentStatus === selectedStatus;
    const matchesType = selectedType === 'all' || vehicle.vehicleType === selectedType;
    const matchesPerformance = selectedPerformance === 'all' || vehicle.performanceRating === selectedPerformance;
    return matchesSearch && matchesStatus && matchesType && matchesPerformance;
  });

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Fleet Utilization</span>
          </h1>
          <p className="text-gray-600 mt-1">Analyze vehicle utilization, revenue, and profitability</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button onClick={() => router.push('/reports/logistics/fleet')}>
            <BarChart3 />
            <span>View Analytics</span>
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading vehicles…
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
            <Percent className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{avgUtilization.toFixed(1)}%</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Avg Utilization</div>
          <div className="text-xs text-gray-600 mt-1">Fleet Average</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Banknote className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{compactMoney(totalRevenue, sharedCurrency(utilizationData))}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Revenue</div>
          <div className="text-xs text-gray-600 mt-1">{currencySign()}{totalRevenue.toLocaleString()}</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{compactMoney(totalProfitability, sharedCurrency(utilizationData))}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Profit</div>
          <div className="text-xs text-gray-600 mt-1">{currencySign()}{totalProfitability.toLocaleString()}</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Activity className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{avgProfitMargin.toFixed(1)}%</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Avg Profit Margin</div>
          <div className="text-xs text-gray-600 mt-1">Fleet Average</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search vehicles..."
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
            <option value="idle">Idle</option>
            <option value="maintenance">Maintenance</option>
            <option value="offline">Offline</option>
          </select>

          <ListSelect list="logistics_utilization_type" keepEmpty
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Vehicle Types</option>
          </ListSelect>

          <ListSelect list="hr_allocation_condition" keepEmpty
            value={selectedPerformance}
            onChange={(e) => setSelectedPerformance(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Performance</option>
          </ListSelect>
        </div>
      </div>

      {/* Utilization Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Vehicle Details</th>
                <th>Utilization</th>
                <th>Days Breakdown</th>
                <th>Trips & Distance</th>
                <th>Revenue</th>
                <th>Costs</th>
                <th>Profitability</th>
                <th>Performance</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredData.map((vehicle) => (
                <tr key={vehicle.id}>
                  <td>
                    <div className="font-medium text-gray-900">{vehicle.vehicleNumber}</div>
                    <div className="text-gray-600">{vehicle.vehicleType}</div>
                    <div className="text-xs text-gray-500 mt-1">{vehicle.make} {vehicle.model}</div>
                    <div className="text-xs text-gray-500">{vehicle.driverName}</div>
                  </td>
                  <td>
                    <div className={`text-xl font-semibold ${getUtilizationColor(vehicle.utilizationPercentage)}`}>
                      {Number(vehicle.utilizationPercentage ?? 0).toFixed(1)}%
                    </div>
                    <div className="flex-1 bg-gray-200 rounded-full h-2 w-24 mt-2">
                      <div
                        className={`h-2 rounded-full ${
                          vehicle.utilizationPercentage >= 80 ? 'bg-green-500' :
                          vehicle.utilizationPercentage >= 60 ? 'bg-yellow-500' :
                          'bg-red-500'
                        }`}
                        style={{ width: `${vehicle.utilizationPercentage}%` }}
                      />
                    </div>
                    <div className="text-xs text-gray-500 mt-1">Load: {vehicle.loadCapacityUtilization}%</div>
                  </td>
                  <td>
                    <div className="text-green-600">Active: {vehicle.activeDays} days</div>
                    <div className="text-yellow-600">Idle: {vehicle.idleDays} days</div>
                    <div className="text-xs text-gray-500 mt-1">Total: {vehicle.totalDays} days</div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{vehicle.totalTrips} trips</div>
                    <div className="text-gray-600">{(vehicle.totalDistance ?? 0).toLocaleString()} km</div>
                    <div className="text-xs text-gray-500 mt-1">Avg: {vehicle.avgTripDistance} km/trip</div>
                  </td>
                  <td>
                    <div className="font-semibold text-gray-900">{currencySign(vehicle.currency)}{(vehicle.totalRevenue ?? 0).toLocaleString()}</div>
                    <div className="text-xs text-gray-600">{currencySign(vehicle.currency)}{vehicle.revenuePerKm}/km</div>
                    <div className="text-xs text-gray-600">{currencySign(vehicle.currency)}{vehicle.revenuePerDay}/day</div>
                  </td>
                  <td>
                    <div className="text-gray-900">{currencySign(vehicle.currency)}{(vehicle.operatingCost ?? 0).toLocaleString()}</div>
                    <div className="text-xs text-gray-600">Fuel: {currencySign(vehicle.currency)}{(vehicle.fuelCost ?? 0).toLocaleString()}</div>
                    <div className="text-xs text-gray-600">Maint: {currencySign(vehicle.currency)}{(vehicle.maintenanceCost ?? 0).toLocaleString()}</div>
                  </td>
                  <td>
                    <div className="font-semibold text-green-600">{currencySign(vehicle.currency)}{(vehicle.profitability ?? 0).toLocaleString()}</div>
                    <div className={`font-medium ${getProfitMarginColor(vehicle.profitMargin)}`}>
                      {Number(vehicle.profitMargin ?? 0).toFixed(1)}% margin
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getPerformanceColor(vehicle.performanceRating)}`}>
                      {(vehicle.performanceRating ?? '').toUpperCase()}
                    </span>
                    <div className="mt-2">
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(vehicle.currentStatus)}`}>
                        {(vehicle.currentStatus ?? '').toUpperCase()}
                      </span>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <Button variant="outline" size="sm" onClick={() => setDialog({ mode: 'view', record: rawOf.current.get(vehicle) })}>
                        <Eye />
                        <span className="text-gray-700">View</span>
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => router.push('/reports/logistics/fleet')}>
                        <BarChart3 />
                        <span className="text-gray-700">Analytics</span>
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
        resource="vehicles"
        noun="Vehicle"
        fields={VEHICLE_FIELDS}
      />
    </div>
  );
}
