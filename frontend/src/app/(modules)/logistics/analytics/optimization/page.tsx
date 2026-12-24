'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Download, Play } from 'lucide-react';
import { LogisticsService } from '@/services/logistics.service';
import { routeService } from '@/services/route.service';
import { toast } from '@/hooks/use-toast';
import { exportToCsv } from '@/lib/export';
import { dateText, percentOf } from '@/lib/date-text';
import { currencySign } from '@/lib/currency';

interface RouteRow {
  id: string;
  name: string;
  from: string;
  to: string;
  distance: number;
  hours: number;
  stops: number;
  cost: number;
  currency?: string;
  trips: number;
  optimizedOn: string | null;
}

interface VehicleRow {
  id: string;
  name: string;
  type: string;
  capacity: number;
  trips: number;
  averageLoad: number;
  utilization: number | null;
}

interface DriverRow {
  id: string;
  name: string;
  trips: number;
  onTime: number;
  finished: number;
  distance: number;
  rating: number | null;
}

const num = (v: unknown): number => Number(v) || 0;
const rowsOf = (raw: unknown): any[] => (Array.isArray(raw) ? raw : ((raw as any)?.data ?? []));

export default function OptimizationAnalyticsPage() {
  const [routes, setRoutes] = useState<any[]>([]);
  const [trips, setTrips] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [r, t, v, d] = await Promise.all([
        LogisticsService.getRoutes(),
        LogisticsService.getTrips(),
        LogisticsService.getVehicles(),
        LogisticsService.getDrivers(),
      ]);
      setRoutes(rowsOf(r));
      setTrips(rowsOf(t));
      setVehicles(rowsOf(v));
      setDrivers(rowsOf(d));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load the logistics records');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const routeRows: RouteRow[] = useMemo(
    () =>
      routes.map((r) => ({
        id: String(r.id),
        name: r.routeName ?? r.routeCode ?? '',
        from: r.originCity ?? r.originName ?? '',
        to: r.destinationCity ?? r.destinationName ?? '',
        distance: num(r.totalDistance),
        hours: Math.round((num(r.estimatedDurationMinutes) / 60) * 10) / 10,
        stops: num(r.numberOfStops),
        cost: num(r.estimatedTotalCost),
        currency: r.currency,
        trips: num(r.totalTripsCompleted),
        optimizedOn: r.isOptimized ? (r.lastOptimizedAt ?? r.updatedAt ?? null) : null,
      })),
    [routes],
  );

  const vehicleRows: VehicleRow[] = useMemo(
    () =>
      vehicles.map((v) => {
        const loads = trips.filter((t) => t.vehicleId === v.id && num(t.loadWeight) > 0).map((t) => num(t.loadWeight));
        const averageLoad = loads.length ? Math.round(loads.reduce((a, b) => a + b, 0) / loads.length) : 0;
        const capacity = num(v.loadCapacity);
        return {
          id: String(v.id),
          name: v.vehicleName ?? v.registrationNumber ?? '',
          type: v.vehicleType ?? '',
          capacity,
          trips: loads.length,
          averageLoad,
          utilization: loads.length && capacity > 0 ? percentOf(averageLoad, capacity) : null,
        };
      }),
    [vehicles, trips],
  );

  const driverRows: DriverRow[] = useMemo(
    () =>
      drivers.map((d) => {
        const own = trips.filter((t) => t.driverId === d.id);
        const finished = own.filter((t) => String(t.status).toLowerCase() === 'completed');
        return {
          id: String(d.id),
          name: d.fullName ?? [d.firstName, d.lastName].filter(Boolean).join(' '),
          trips: num(d.totalTrips),
          finished: finished.length,
          onTime: finished.filter((t) => t.isOnTime).length,
          distance: num(d.totalDistanceCovered),
          rating: d.safetyRating == null ? null : num(d.safetyRating),
        };
      }),
    [drivers, trips],
  );

  const finishedTrips = trips.filter((t) => String(t.status).toLowerCase() === 'completed');
  const onTimeTrips = finishedTrips.filter((t) => t.isOnTime).length;
  const usedVehicles = vehicleRows.filter((v) => v.utilization !== null);
  const averageUtilization = usedVehicles.length
    ? Math.round(usedVehicles.reduce((sum, v) => sum + (v.utilization ?? 0), 0) / usedVehicles.length)
    : null;
  const multiStop = routeRows.filter((r) => r.stops > 1);

  const optimize = async (route?: RouteRow) => {
    setBusy(route?.id ?? 'all');
    try {
      if (route) {
        await routeService.optimizeRoute(route.id);
        toast({ title: 'Route optimised', description: `The stops of ${route.name} were put in the shortest order.` });
      } else {
        const result = await routeService.optimizeAllRoutes();
        toast({
          title: 'Routes optimised',
          description: `${result.routesOptimized} of ${result.routesConsidered} active routes were put in a new order (${result.stopsReordered} stops moved).`,
        });
      }
      await load();
    } catch (err) {
      toast({
        title: 'Not optimised',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setBusy(null);
    }
  };

  const tiles = [
    { label: 'Active routes', value: String(routeRows.length), note: `${multiStop.length} with more than one stop` },
    {
      label: 'Routes optimised',
      value: String(routeRows.filter((r) => r.optimizedOn).length),
      note: 'Stops in the shortest order',
    },
    {
      label: 'Average load',
      value: averageUtilization === null ? '-' : `${averageUtilization}%`,
      note: 'Of vehicle capacity, on recorded trips',
    },
    {
      label: 'Trips on time',
      value: finishedTrips.length ? `${percentOf(onTimeTrips, finishedTrips.length)}%` : '-',
      note: `${onTimeTrips} of ${finishedTrips.length} completed trips`,
    },
  ];

  return (
    <div className="p-3 space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Logistics Optimization</h1>
          <p className="text-sm text-gray-600 mt-1">Routes, vehicle loads and driver performance from the recorded trips</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => exportToCsv('logistics-routes', routeRows as unknown as Record<string, unknown>[])}>
            <Download />
            Export
          </Button>
          <Button onClick={() => optimize()} disabled={busy !== null || routeRows.length === 0}>
            <Play />
            {busy === 'all' ? 'Optimising…' : 'Optimise all routes'}
          </Button>
        </div>
      </div>

      {isLoading && <p className="text-sm text-gray-500">Loading routes and trips…</p>}
      {loadError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {tiles.map((tile) => (
          <div key={tile.label} className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <p className="text-sm font-medium text-gray-600">{tile.label}</p>
            <p className="text-xl font-semibold text-gray-900">{tile.value}</p>
            <p className="text-xs text-gray-500 mt-1">{tile.note}</p>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <h2 className="text-base font-semibold text-gray-900 mb-2">Routes</h2>
        <DataGrid emptyText="No routes yet.">
          <thead>
            <tr>
              <th>Route</th>
              <th>From</th>
              <th>To</th>
              <th className="text-right">Distance (km)</th>
              <th className="text-right">Time (h)</th>
              <th className="text-right">Stops</th>
              <th className="text-right">Cost per trip</th>
              <th className="text-right">Trips done</th>
              <th>Optimised</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {routeRows.map((r) => (
              <tr key={r.id}>
                <td className="font-medium text-gray-900">{r.name}</td>
                <td>{r.from}</td>
                <td>{r.to}</td>
                <td className="text-right">{r.distance.toLocaleString()}</td>
                <td className="text-right">{r.hours}</td>
                <td className="text-right">{r.stops}</td>
                <td className="text-right">
                  {currencySign(r.currency)}
                  {r.cost.toLocaleString()}
                </td>
                <td className="text-right">{r.trips}</td>
                <td>{r.optimizedOn ? dateText(r.optimizedOn) : 'Not yet'}</td>
                <td>
                  {r.stops > 1 ? (
                    <Button size="sm" variant="outline" onClick={() => optimize(r)} disabled={busy !== null}>
                      {busy === r.id ? 'Optimising…' : 'Optimise'}
                    </Button>
                  ) : (
                    <span className="text-xs text-gray-500">Direct route</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Vehicle loads</h2>
          <DataGrid emptyText="No vehicles yet.">
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Type</th>
                <th className="text-right">Capacity (kg)</th>
                <th className="text-right">Trips</th>
                <th className="text-right">Average load (kg)</th>
                <th className="text-right">Used</th>
              </tr>
            </thead>
            <tbody>
              {vehicleRows.map((v) => (
                <tr key={v.id}>
                  <td className="font-medium text-gray-900">{v.name}</td>
                  <td>{v.type}</td>
                  <td className="text-right">{v.capacity.toLocaleString()}</td>
                  <td className="text-right">{v.trips}</td>
                  <td className="text-right">{v.trips ? v.averageLoad.toLocaleString() : '-'}</td>
                  <td className="text-right">{v.utilization === null ? '-' : `${v.utilization}%`}</td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Drivers</h2>
          <DataGrid emptyText="No drivers yet.">
            <thead>
              <tr>
                <th>Driver</th>
                <th className="text-right">Total trips</th>
                <th className="text-right">Distance (km)</th>
                <th className="text-right">On time</th>
                <th className="text-right">Safety rating</th>
              </tr>
            </thead>
            <tbody>
              {driverRows.map((d) => (
                <tr key={d.id}>
                  <td className="font-medium text-gray-900">{d.name}</td>
                  <td className="text-right">{d.trips}</td>
                  <td className="text-right">{d.distance.toLocaleString()}</td>
                  <td className="text-right">{d.finished ? `${d.onTime} of ${d.finished}` : '-'}</td>
                  <td className="text-right">{d.rating === null ? '-' : d.rating.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>
    </div>
  );
}
