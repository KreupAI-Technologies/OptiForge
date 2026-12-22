'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  Ban,
  CheckCircle,
  Download,
  Edit2,
  Grid,
  Layers,
  MapPin,
  Package,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { exportToCsv } from '@/lib/export';
import {
  num,
  STOCK_LOCATION_TYPES,
  StockLocation,
  StockLocationInput,
  stockLocationService,
  StockLocationType,
  WarehouseOption,
} from '@/services/stock-location.service';
import { apiErrorMessage, BinStockRow, warehouseTaskService } from '@/services/warehouse-task.service';

type FormState = {
  id?: string;
  warehouseId: string;
  locationCode: string;
  locationName: string;
  locationType: StockLocationType;
  zone: string;
  aisle: string;
  rack: string;
  shelf: string;
  bin: string;
  maxCapacity: string;
  putawaySequence: string;
  pickingSequence: string;
  isMixedItemAllowed: boolean;
  isFixedLocation: boolean;
  fixedItemId: string;
  fixedItemName: string;
};

const emptyForm = (warehouseId: string): FormState => ({
  warehouseId,
  locationCode: '',
  locationName: '',
  locationType: 'Bin',
  zone: '',
  aisle: '',
  rack: '',
  shelf: '',
  bin: '',
  maxCapacity: '',
  putawaySequence: '0',
  pickingSequence: '0',
  isMixedItemAllowed: false,
  isFixedLocation: false,
  fixedItemId: '',
  fixedItemName: '',
});

const statusColor: Record<string, string> = {
  Active: 'bg-green-100 text-green-700',
  Full: 'bg-blue-100 text-blue-700',
  Blocked: 'bg-red-100 text-red-700',
  Inactive: 'bg-gray-100 text-gray-700',
  'Under Maintenance': 'bg-yellow-100 text-yellow-700',
};

const utilColor = (u: number) =>
  u >= 90 ? 'text-red-600' : u >= 70 ? 'text-yellow-600' : u >= 50 ? 'text-blue-600' : 'text-green-600';

export default function WarehouseLocationsPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [warehouses, setWarehouses] = useState<WarehouseOption[]>([]);
  const [locations, setLocations] = useState<StockLocation[]>([]);
  const [binSummary, setBinSummary] = useState<Record<string, number>>({});
  // Contents of the location being viewed, fetched for that location only.
  const [contents, setContents] = useState<{ locationId: string; rows: BinStockRow[] | null; error?: string } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterWarehouse, setFilterWarehouse] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [form, setForm] = useState<FormState | null>(null);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<StockLocation | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [w, l, s] = await Promise.all([
        stockLocationService.warehouses(),
        stockLocationService.list(),
        warehouseTaskService.binStockSummary(),
      ]);
      setWarehouses(w);
      setLocations(l);
      setBinSummary(Object.fromEntries(s.map((r) => [r.locationId, r.items])));
    } catch (err) {
      setLoadError(apiErrorMessage(err, 'Failed to load warehouse locations'));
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
  const itemCount = (locationId: string) => binSummary[locationId] ?? 0;

  useEffect(() => {
    if (!selected) {
      setContents(null);
      return;
    }
    let cancelled = false;
    setContents({ locationId: selected.id, rows: null });
    warehouseTaskService
      .binStock({ locationId: selected.id })
      .then((rows) => !cancelled && setContents({ locationId: selected.id, rows }))
      .catch((err) => !cancelled && setContents({ locationId: selected.id, rows: [], error: apiErrorMessage(err, 'Could not load the stock') }));
    return () => {
      cancelled = true;
    };
  }, [selected]);

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase();
    return locations.filter(
      (l) =>
        (!q ||
          (l.locationCode ?? '').toLowerCase().includes(q) ||
          (l.locationName ?? '').toLowerCase().includes(q) ||
          (l.zone ?? '').toLowerCase().includes(q)) &&
        (filterWarehouse === 'all' || l.warehouseId === filterWarehouse) &&
        (filterType === 'all' || l.locationType === filterType) &&
        (filterStatus === 'all' || l.status === filterStatus),
    );
  }, [locations, searchQuery, filterWarehouse, filterType, filterStatus]);

  const avgUtil = filtered.length
    ? filtered.reduce((s, l) => s + num(l.utilizationPercentage), 0) / (filtered.length || 1)
    : 0;

  const openEdit = (l: StockLocation) =>
    setForm({
      id: l.id,
      warehouseId: l.warehouseId,
      locationCode: l.locationCode,
      locationName: l.locationName ?? '',
      locationType: l.locationType,
      zone: l.zone ?? '',
      aisle: l.aisle ?? '',
      rack: l.rack ?? '',
      shelf: l.shelf ?? '',
      bin: l.bin ?? '',
      maxCapacity: l.maxCapacity == null ? '' : String(num(l.maxCapacity)),
      putawaySequence: String(l.putawaySequence ?? 0),
      pickingSequence: String(l.pickingSequence ?? 0),
      isMixedItemAllowed: !!l.isMixedItemAllowed,
      isFixedLocation: !!l.isFixedLocation,
      fixedItemId: l.fixedItemId ?? '',
      fixedItemName: l.fixedItemName ?? '',
    });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    if (!form.warehouseId || !form.locationCode.trim()) {
      toast({ title: 'Warehouse and location code are required', variant: 'destructive' });
      return;
    }
    // A field left empty is sent as null so an edit clears it.
    const opt = (v: string) => (v.trim() ? v.trim() : null);
    const body: StockLocationInput = {
      warehouseId: form.warehouseId,
      locationCode: (form.locationCode ?? '').trim(),
      locationName: (form.locationName ?? '').trim() || (form.locationCode ?? '').trim(),
      locationType: form.locationType,
      zone: opt(form.zone),
      aisle: opt(form.aisle),
      rack: opt(form.rack),
      shelf: opt(form.shelf),
      bin: opt(form.bin),
      maxCapacity: (form.maxCapacity ?? '').trim() ? Number(form.maxCapacity) : null,
      putawaySequence: Number(form.putawaySequence) || 0,
      pickingSequence: Number(form.pickingSequence) || 0,
      isMixedItemAllowed: form.isMixedItemAllowed,
      isFixedLocation: form.isFixedLocation,
      fixedItemId: form.isFixedLocation ? opt(form.fixedItemId) : null,
      fixedItemName: form.isFixedLocation ? opt(form.fixedItemName) : null,
    };
    setSaving(true);
    try {
      if (form.id) await stockLocationService.update(form.id, body);
      else await stockLocationService.create(body);
      toast({ title: `Location ${body.locationCode} saved`, variant: 'success' });
      setForm(null);
      await load();
    } catch (err) {
      toast({ title: 'Could not save the location', description: apiErrorMessage(err), variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const act = async (label: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      toast({ title: label, variant: 'success' });
      if (selected) setSelected(null);
      await load();
    } catch (err) {
      toast({ title: `${label} failed`, description: apiErrorMessage(err), variant: 'destructive' });
    }
  };

  const handleDelete = (l: StockLocation) => {
    if (!window.confirm(`Delete location ${l.locationCode}?`)) return;
    return act(`Location ${l.locationCode} deleted`, () => stockLocationService.remove(l.id));
  };

  const handleExport = () =>
    exportToCsv(
      'warehouse-locations',
      filtered.map((l) => ({
        code: l.locationCode,
        name: l.locationName,
        warehouse: warehouseName(l.warehouseId),
        type: l.locationType,
        zone: l.zone ?? '',
        aisle: l.aisle ?? '',
        rack: l.rack ?? '',
        shelf: l.shelf ?? '',
        bin: l.bin ?? '',
        capacity: l.maxCapacity == null ? '' : num(l.maxCapacity),
        used: num(l.currentCapacity),
        utilization: num(l.utilizationPercentage),
        items: itemCount(l.id),
        status: l.status,
      })),
    );

  const field = (label: string, key: keyof FormState, type = 'text') => (
    <label className="block text-sm">
      <span className="text-gray-700">{label}</span>
      <input
        type={type}
        value={String(form?.[key] ?? '')}
        onChange={(e) => form && setForm({ ...form, [key]: e.target.value })}
        className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
      />
    </label>
  );

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2">
      <div className="mb-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg transition-colors">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Warehouse Locations</h1>
            <p className="text-sm text-gray-500 mt-1">Bins, racks and handling areas, with capacity and putaway rules</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleExport}
            className="px-4 py-2 border border-gray-300 bg-white rounded-lg hover:bg-gray-50 flex items-center gap-2"
          >
            <Download className="w-4 h-4" /> Export
          </button>
          <button
            onClick={() => setForm(emptyForm(filterWarehouse !== 'all' ? filterWarehouse : warehouses[0]?.id ?? ''))}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            <span>Add Location</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
        {[
          { label: 'Total Locations', value: filtered.length, icon: MapPin, c: 'blue' },
          { label: 'Empty', value: filtered.filter((l) => num(l.currentCapacity) <= 0).length, icon: Grid, c: 'green' },
          { label: 'Holding Stock', value: filtered.filter((l) => num(l.currentCapacity) > 0).length, icon: Package, c: 'purple' },
          { label: 'Avg Utilization', value: `${avgUtil.toFixed(0)}%`, icon: Layers, c: 'orange' },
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

      {isLoading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading warehouse locations…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          <div className="relative">
            <Search className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search code, name, zone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg"
            />
          </div>
          <select value={filterWarehouse} onChange={(e) => setFilterWarehouse(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg">
            <option value="all">All Warehouses</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.warehouseCode} - {w.warehouseName}
              </option>
            ))}
          </select>
          <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg">
            <option value="all">All Types</option>
            {STOCK_LOCATION_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} className="px-4 py-2 border border-gray-300 rounded-lg">
            <option value="all">All Status</option>
            {['Active', 'Full', 'Blocked', 'Inactive', 'Under Maintenance'].map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-3">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                {['Location Code', 'Warehouse', 'Zone/Aisle', 'Rack/Shelf/Bin', 'Type', 'Capacity', 'Used', 'Utilization', 'Items', 'Status', 'Actions'].map((h) => (
                  <th key={h} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filtered.map((l) => {
                const util = num(l.utilizationPercentage);
                return (
                  <tr key={l.id} className="hover:bg-gray-100 cursor-pointer" onClick={() => setSelected(l)}>
                    <td className="px-4 py-3">
                      <div className="text-sm font-mono font-bold text-gray-900">{l.locationCode}</div>
                      <div className="text-xs text-gray-500">{l.locationName}</div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-700">{warehouseName(l.warehouseId)}</td>
                    <td className="px-4 py-3 text-sm">
                      <div className="font-semibold text-gray-900">{l.zone ?? '-'}</div>
                      <div className="text-xs text-gray-500">{l.aisle ?? '-'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600">
                      {l.rack ?? '-'} / {l.shelf ?? '-'} / {l.bin ?? '-'}
                    </td>
                    <td className="px-4 py-3 text-xs">{l.locationType}</td>
                    <td className="px-4 py-3 text-sm text-right font-semibold">{l.maxCapacity == null ? '-' : num(l.maxCapacity)}</td>
                    <td className="px-4 py-3 text-sm text-right">{num(l.currentCapacity)}</td>
                    <td className={`px-4 py-3 text-sm font-bold ${utilColor(util)}`}>{l.maxCapacity == null ? '-' : `${util}%`}</td>
                    <td className="px-4 py-3 text-sm text-center">{itemCount(l.id)}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${statusColor[l.status] ?? 'bg-gray-100'}`}>{l.status}</span>
                    </td>
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <div className="flex items-center gap-1">
                        <button onClick={() => openEdit(l)} className="p-2 border border-gray-300 rounded-lg hover:bg-gray-50" title="Edit">
                          <Edit2 className="w-4 h-4 text-gray-600" />
                        </button>
                        {l.status === 'Blocked' ? (
                          <button
                            onClick={() => act(`${l.locationCode} unblocked`, () => stockLocationService.unblock(l.id))}
                            className="p-2 border border-green-300 rounded-lg hover:bg-green-50"
                            title="Unblock"
                          >
                            <CheckCircle className="w-4 h-4 text-green-600" />
                          </button>
                        ) : (
                          <button
                            onClick={() => act(`${l.locationCode} blocked`, () => stockLocationService.block(l.id))}
                            className="p-2 border border-yellow-300 rounded-lg hover:bg-yellow-50"
                            title="Block (no putaway or picking)"
                          >
                            <Ban className="w-4 h-4 text-yellow-600" />
                          </button>
                        )}
                        <button onClick={() => handleDelete(l)} className="p-2 border border-red-300 rounded-lg hover:bg-red-50" title="Delete">
                          <Trash2 className="w-4 h-4 text-red-600" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!isLoading && filtered.length === 0 && (
          <div className="text-center py-12 text-gray-500">No locations found. Add bins, a receiving area and a staging area to start putaway.</div>
        )}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3" onClick={() => setSelected(null)}>
          <div className="w-full max-w-lg rounded-xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">
                {selected.locationCode} <span className="text-sm font-normal text-gray-500">{selected.locationType}</span>
              </h2>
              <button onClick={() => setSelected(null)} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-2 text-sm text-gray-600">
              {warehouseName(selected.warehouseId)} - zone {selected.zone ?? '-'} - used {num(selected.currentCapacity)}
              {selected.maxCapacity == null ? '' : ` of ${num(selected.maxCapacity)}`}
              {selected.isFixedLocation ? ` - dedicated to ${selected.fixedItemName ?? selected.fixedItemId}` : ''}
              {selected.isMixedItemAllowed ? ' - mixed items allowed' : ''}
            </p>
            <h3 className="mb-1 text-sm font-semibold">Stock in this location</h3>
            {!contents?.rows ? (
              <p className="text-sm text-gray-500">Loading…</p>
            ) : contents.error ? (
              <p className="text-sm text-red-600">{contents.error}</p>
            ) : (contents.rows ?? []).length === 0 ? (
              <p className="text-sm text-gray-500">Empty.</p>
            ) : (
              <table className="w-full text-sm">
                <tbody>
                  {(contents.rows ?? []).map((r) => (
                    <tr key={r.id} className="border-t">
                      <td className="py-1">{r.itemCode ?? r.itemId}</td>
                      <td className="py-1">{r.itemName}</td>
                      <td className="py-1 text-right">
                        {num(r.quantity)} {r.uom ?? ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {form && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3">
          <form onSubmit={handleSave} className="w-full max-w-2xl rounded-xl bg-white p-4 max-h-[90vh] overflow-y-auto">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">{form.id ? `Edit ${form.locationCode}` : 'Add Location'}</h2>
              <button type="button" onClick={() => setForm(null)} aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-sm">
                <span className="text-gray-700">Warehouse</span>
                <select
                  value={form.warehouseId}
                  disabled={!!form.id}
                  onChange={(e) => setForm({ ...form, warehouseId: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                >
                  <option value="">Choose warehouse</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.warehouseCode} - {w.warehouseName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="text-gray-700">Type</span>
                <select
                  value={form.locationType}
                  onChange={(e) => setForm({ ...form, locationType: e.target.value as StockLocationType })}
                  className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"
                >
                  {STOCK_LOCATION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              {field('Location code', 'locationCode')}
              {field('Name', 'locationName')}
              {field('Zone', 'zone')}
              {field('Aisle', 'aisle')}
              {field('Rack', 'rack')}
              {field('Shelf', 'shelf')}
              {field('Bin', 'bin')}
              {field('Max capacity (units, blank = unlimited)', 'maxCapacity', 'number')}
              {field('Putaway sequence (lower first)', 'putawaySequence', 'number')}
              {field('Picking sequence (lower first)', 'pickingSequence', 'number')}
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.isMixedItemAllowed} onChange={(e) => setForm({ ...form, isMixedItemAllowed: e.target.checked })} />
                Allow mixed items
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.isFixedLocation} onChange={(e) => setForm({ ...form, isFixedLocation: e.target.checked })} />
                Dedicated to one item
              </label>
              {form.isFixedLocation && field('Dedicated item ID', 'fixedItemId')}
              {form.isFixedLocation && field('Dedicated item name', 'fixedItemName')}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setForm(null)} className="px-4 py-2 border border-gray-300 rounded-lg">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50">
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
