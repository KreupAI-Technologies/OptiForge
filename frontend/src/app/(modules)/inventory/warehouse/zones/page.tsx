'use client';

import { DataGrid } from '@/components/data-grid';
import { cn } from '@/lib/utils';
import { Button, buttonVariants } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowLeft, Download, Grid, Layers, Package, Plus, Search, TrendingUp, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { exportToCsv } from '@/lib/export';
import {
  groupBy,
  num,
  STORAGE_LOCATION_TYPES,
  StockLocation,
  stockLocationService,
  StockLocationType,
  summarizeCapacity,
  WarehouseOption,
} from '@/services/stock-location.service';
import { apiErrorMessage } from '@/services/warehouse-task.service';

const NO_ZONE = '(no zone)';

interface ZoneRow {
  key: string;
  warehouseId: string;
  zone: string;
  locations: StockLocation[];
  capacity: number;
  used: number;
  available: number;
  utilization: number;
  freeLocations: number;
}

type BinForm = { warehouseId: string; zone: string; codes: string; type: StockLocationType; maxCapacity: string };

/**
 * Zones are the `zone` of a warehouse's storage locations; putaway prefers
 * free capacity in the zone where an item is already kept.
 */
export default function WarehouseZonesPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [locations, setLocations] = useState<StockLocation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterWarehouse, setFilterWarehouse] = useState('all');
  const [selected, setSelected] = useState<ZoneRow | null>(null);
  const [binForm, setBinForm] = useState<BinForm | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [w, l] = await Promise.all([stockLocationService.warehouses(), stockLocationService.list()]);
      setWarehouses(w);
      setLocations(l);
    } catch (err) {
      setLoadError(apiErrorMessage(err, 'Failed to load zones'));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const warehouseName = (id: string) => {
    const w = warehouses.find((x) => x.id === id);
    return w ? `${w.warehouseCode} - ${w.warehouseName}` : id;
  };

  const zones: ZoneRow[] = useMemo(() => {
    const storage = locations.filter((l) => STORAGE_LOCATION_TYPES.includes(l.locationType));
    return [...groupBy(storage, (l) => `${l.warehouseId}|${l.zone || NO_ZONE}`).entries()].map(([key, locs]) => {
      const s = summarizeCapacity(key, locs);
      return {
        key,
        warehouseId: locs[0].warehouseId,
        zone: locs[0].zone || NO_ZONE,
        locations: locs,
        capacity: s.capacity,
        used: s.used,
        available: s.available,
        utilization: s.utilization,
        freeLocations: s.freeLocations,
      };
    });
  }, [locations]);

  const filtered = zones.filter(
    (z) =>
      (filterWarehouse === 'all' || z.warehouseId === filterWarehouse) &&
      (!searchQuery || (z.zone ?? '').toLowerCase().includes(searchQuery.toLowerCase())),
  );

  const handleZoneClick = (zone: ZoneRow) => setSelected(zone);

  const handleCreateBins = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!binForm) return;
    const codes = binForm.codes
      .split(/[\s,]+/)
      .map((c) => c.trim())
      .filter(Boolean);
    if (!binForm.warehouseId || !binForm.zone.trim() || !codes.length) {
      toast({ title: 'Warehouse, zone and at least one location code are required', variant: 'destructive' });
      return;
    }
    setSaving(true);
    try {
      for (const code of codes) {
        await stockLocationService.create({
          warehouseId: binForm.warehouseId,
          locationCode: code,
          locationName: code,
          locationType: binForm.type,
          zone: (binForm.zone ?? '').trim(),
          bin: code,
          maxCapacity: binForm.maxCapacity ? Number(binForm.maxCapacity) : undefined,
        });
      }
      toast({ title: `${codes.length} location(s) added to zone ${binForm.zone}`, variant: 'success' });
      setBinForm(null);
      await load();
    } catch (err) {
      toast({ title: 'Could not add the locations', description: apiErrorMessage(err), variant: 'destructive' });
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () =>
    exportToCsv(
      'warehouse-zones',
      filtered.map((z) => ({
        warehouse: warehouseName(z.warehouseId),
        zone: z.zone,
        locations: (z.locations ?? []).length,
        emptyLocations: z.freeLocations,
        capacity: z.capacity,
        used: z.used,
        available: z.available,
        utilization: z.utilization,
      })),
    );

  const totalCap = filtered.reduce((s, z) => s + (Number(z.capacity) || 0), 0);
  const totalUsed = filtered.reduce((s, z) => s + (Number(z.used) || 0), 0);

  return (
    <div className="p-3">
      <div className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Warehouse Zones</h1>
            <p className="text-sm text-gray-500 mt-1">Storage locations grouped by zone, with capacity</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExport}>
            <Download /> Export
          </Button>
          <Button
            onClick={() =>
              setBinForm({
                warehouseId: filterWarehouse !== 'all' ? filterWarehouse : warehouses[0]?.id ?? '',
                zone: '',
                codes: '',
                type: 'Bin',
                maxCapacity: '',
              })
            }
          >
            <Plus /> Add Zone
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        {[
          { label: 'Zones', value: filtered.length, icon: Grid, c: 'blue' },
          { label: 'Storage Locations', value: filtered.reduce((s, z) => s + (z.locations ?? []).length, 0), icon: Package, c: 'green' },
          { label: 'Capacity (units)', value: totalCap, icon: Layers, c: 'purple' },
          { label: 'Utilization', value: `${totalCap ? percentOf(totalUsed, totalCap) : 0}%`, icon: TrendingUp, c: 'orange' },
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

      {isLoading && <div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading zones…</div>}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search zones..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select value={filterWarehouse} onChange={(e) => setFilterWarehouse(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
          <option value="all">All Warehouses</option>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.warehouseCode} - {w.warehouseName}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
        {filtered.map((zone) => (
          <div key={zone.key} onClick={() => handleZoneClick(zone)} className="bg-white rounded-lg border border-gray-200 p-3 cursor-pointer">
            <div className="flex items-start justify-between mb-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">Zone {zone.zone}</h3>
                <p className="text-sm text-gray-500">{warehouseName(zone.warehouseId)}</p>
              </div>
              <span className="text-sm font-semibold text-gray-700">{zone.utilization}%</span>
            </div>
            <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden mb-2">
              <div
                className={`h-full ${zone.utilization >= 90 ? 'bg-red-500' : zone.utilization >= 70 ? 'bg-yellow-500' : 'bg-green-500'}`}
                style={{ width: `${Math.min(zone.utilization, 100)}%` }}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 text-sm">
              <div>
                <p className="text-gray-500">Locations</p>
                <p className="font-semibold">{(zone.locations ?? []).length}</p>
              </div>
              <div>
                <p className="text-gray-500">Empty</p>
                <p className="font-semibold">{zone.freeLocations}</p>
              </div>
              <div>
                <p className="text-gray-500">Used / Cap.</p>
                <p className="font-semibold">
                  {zone.used} / {zone.capacity || '-'}
                </p>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <Button
                variant="outline"
                onClick={(e) => {
                  e.stopPropagation();
                  setBinForm({ warehouseId: zone.warehouseId, zone: zone.zone === NO_ZONE ? '' : zone.zone, codes: '', type: 'Bin', maxCapacity: '' });
                }}
                className="flex-1"
              >
                Add Bins
              </Button>
              <Link
                href="/inventory/warehouse/locations"
                onClick={(e) => e.stopPropagation()}
                className={cn(buttonVariants({ variant: 'outline' }), 'flex-1')}
              >
                Manage Locations
              </Link>
            </div>
          </div>
        ))}
      </div>
      {!isLoading && filtered.length === 0 && (
        <div className="text-center py-6 text-gray-500">No zones yet. Add a zone with its bins to start.</div>
      )}

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setSelected(null)}>
          <div className="w-full max-w-lg rounded-lg bg-white p-3 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-base font-semibold">
                Zone {selected.zone} <span className="text-sm font-normal text-gray-500">{warehouseName(selected.warehouseId)}</span>
              </h2>
              <button onClick={() => setSelected(null)} aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <DataGrid search={false} emptyText={null}>
              <thead>
                <tr className="text-gray-500">
                  <th>Location</th>
                  <th>Type</th>
                  <th className="text-right">Used / Cap.</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {(selected.locations ?? []).map((l) => (
                  <tr key={l.id} className="border-t">
                    <td className="font-mono">{l.locationCode}</td>
                    <td>{l.locationType}</td>
                    <td className="text-right">
                      {num(l.currentCapacity)} / {l.maxCapacity == null ? '-' : num(l.maxCapacity)}
                    </td>
                    <td>{l.status}</td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>
      )}

      {binForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <form onSubmit={handleCreateBins} className="w-full max-w-lg rounded-lg bg-white p-3">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-base font-semibold">Add locations to a zone</h2>
              <button type="button" onClick={() => setBinForm(null)} aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <label className="block text-sm">
                Warehouse
                <select value={binForm.warehouseId} onChange={(e) => setBinForm({ ...binForm, warehouseId: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="">Choose warehouse</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.warehouseCode} - {w.warehouseName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                Zone
                <input value={binForm.zone} onChange={(e) => setBinForm({ ...binForm, zone: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" placeholder="e.g. A" />
              </label>
              <label className="block text-sm">
                Location codes (separated by spaces or commas)
                <textarea value={binForm.codes} onChange={(e) => setBinForm({ ...binForm, codes: e.target.value })} className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm" rows={3} placeholder="A-01-01 A-01-02 A-01-03" />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block text-sm">
                  Type
                  <select value={binForm.type} onChange={(e) => setBinForm({ ...binForm, type: e.target.value as StockLocationType })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm">
                    {STORAGE_LOCATION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  Max capacity each
                  <input type="number" min="0" value={binForm.maxCapacity} onChange={(e) => setBinForm({ ...binForm, maxCapacity: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" placeholder="blank = unlimited" />
                </label>
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="outline" type="button" onClick={() => setBinForm(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Adding…' : 'Add'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
