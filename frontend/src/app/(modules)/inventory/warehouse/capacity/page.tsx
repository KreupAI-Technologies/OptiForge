'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, CheckCircle, Download, Layers, Package, TrendingUp } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import {
  CapacitySummary,
  groupBy,
  STORAGE_LOCATION_TYPES,
  StockLocation,
  stockLocationService,
  summarizeCapacity,
  WarehouseOption,
} from '@/services/stock-location.service';
import { apiErrorMessage } from '@/services/warehouse-task.service';

const statusOf = (u: number) => (u >= 90 ? 'critical' : u >= 80 ? 'warning' : 'optimal');
const statusColor: Record<string, string> = {
  optimal: 'bg-green-100 text-green-700',
  warning: 'bg-yellow-100 text-yellow-700',
  critical: 'bg-red-100 text-red-700',
};

/** Capacity per warehouse and zone, from the storage locations' max and used capacity. */
export default function WarehouseCapacityPage() {
  const router = useRouter();
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [locations, setLocations] = useState<StockLocation[]>([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState('all');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([stockLocationService.warehouses(), stockLocationService.list()])
      .then(([w, l]) => {
        if (cancelled) return;
        setWarehouses(w);
        setLocations(l.filter((x) => STORAGE_LOCATION_TYPES.includes(x.locationType)));
      })
      .catch((err) => !cancelled && setLoadError(apiErrorMessage(err, 'Failed to load capacity data')))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const name = (id: string) => {
    const w = warehouses.find((x) => x.id === id);
    return w ? `${w.warehouseCode} - ${w.warehouseName}` : id;
  };

  const rows = useMemo(() => {
    const byWh = groupBy(
      locations.filter((l) => selectedWarehouse === 'all' || l.warehouseId === selectedWarehouse),
      (l) => l.warehouseId,
    );
    return [...byWh.entries()].map(([id, locs]) => ({
      ...summarizeCapacity(id, locs),
      zones: [...groupBy(locs, (l) => l.zone || '(no zone)').entries()].map(([z, zl]) => summarizeCapacity(z, zl)),
      zoneCount: new Set(locs.map((l) => l.zone || '')).size,
    }));
  }, [locations, selectedWarehouse]);

  const total = summarizeCapacity(
    'all',
    locations.filter((l) => selectedWarehouse === 'all' || l.warehouseId === selectedWarehouse),
  );

  const handleExport = () =>
    exportToCsv(
      'warehouse-capacity',
      rows.flatMap((w) =>
        (w.zones ?? []).map((z: CapacitySummary) => ({
          warehouse: name(w.key),
          zone: z.key,
          locations: z.locations,
          emptyLocations: z.freeLocations,
          capacity: z.capacity,
          used: z.used,
          available: z.available,
          utilizationPercent: z.utilization,
          status: statusOf(z.utilization),
        })),
      ),
    );

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2">
      <div className="mb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Warehouse Capacity</h1>
            <p className="text-sm text-gray-500 mt-1">Used and free capacity of storage locations, by warehouse and zone</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select value={selectedWarehouse} onChange={(e) => setSelectedWarehouse(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg">
            <option value="all">All Warehouses</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.warehouseCode} - {w.warehouseName}
              </option>
            ))}
          </select>
          <button onClick={handleExport} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2">
            <Download className="w-4 h-4" /> Export Report
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
        {[
          { label: 'Total Capacity', value: total.capacity, icon: Layers, c: 'blue' },
          { label: 'Used', value: total.used, icon: Package, c: 'purple' },
          { label: 'Available', value: total.available, icon: CheckCircle, c: 'green' },
          { label: 'Utilization', value: `${total.utilization}%`, icon: TrendingUp, c: 'orange' },
        ].map((s) => (
          <div key={s.label} className={`bg-${s.c}-50 rounded-xl p-3 border border-${s.c}-200`}>
            <div className="flex items-center justify-between">
              <div>
                <p className={`text-sm font-medium text-${s.c}-600`}>{s.label}</p>
                <p className={`text-3xl font-bold text-${s.c}-900 mt-1`}>{s.value}</p>
              </div>
              <s.icon className={`w-6 h-6 text-${s.c}-700`} />
            </div>
          </div>
        ))}
      </div>

      {isLoading && <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">Loading capacity…</div>}
      {loadError && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4" /> {loadError}
        </div>
      )}
      {!isLoading && !loadError && rows.length === 0 && (
        <div className="mb-3 rounded-lg border border-gray-200 bg-white px-4 py-3 text-sm text-gray-600">
          No storage locations yet. <Link href="/inventory/warehouse/locations" className="text-blue-600 underline">Add locations</Link> with a maximum capacity to see it here.
        </div>
      )}

      <div className="space-y-3">
        {rows.map((w) => {
          const st = statusOf(w.utilization);
          return (
            <div key={w.key} className="bg-white rounded-xl border border-gray-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">{name(w.key)}</h3>
                  <p className="text-sm text-gray-500">
                    {w.locations} locations ({w.freeLocations} empty) in {w.zoneCount} zone(s)
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm">
                    {w.used} / {w.capacity} used
                  </span>
                  <span className={`px-3 py-1 rounded-full text-xs font-medium ${statusColor[st]}`}>
                    {w.utilization}% {st}
                  </span>
                  <Link href={`/inventory/warehouse/view/${w.key}`} className="text-sm text-blue-600 hover:underline">
                    View warehouse
                  </Link>
                </div>
              </div>
              <div className="space-y-2">
                {(w.zones ?? []).map((z) => (
                  <div key={z.key}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-medium text-gray-700">Zone {z.key}</span>
                      <span className="text-gray-600">
                        {z.used} / {z.capacity || '-'} ({z.utilization}%)
                      </span>
                    </div>
                    <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${z.utilization >= 90 ? 'bg-red-500' : z.utilization >= 80 ? 'bg-yellow-500' : 'bg-green-500'}`}
                        style={{ width: `${Math.min(z.utilization, 100)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
