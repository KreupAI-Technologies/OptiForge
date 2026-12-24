'use client';

import { Button } from '@/components/ui/button';
import { useState, useMemo, useEffect } from 'react';
import { Smartphone, User } from 'lucide-react';
import { HrAssetsService } from '@/services/hr-assets.service';
import AssetCustodyActions from '@/components/hr/AssetCustodyActions';
import { currencySign } from '@/lib/currency';

interface MobileAsset {
  id: string;
  assetTag: string;
  brand: string;
  model: string;
  imei: string;
  simNumber?: string;
  os: string;
  storage: string;
  purchaseDate: string;
  cost: number;
  status: 'available' | 'allocated' | 'maintenance' | 'lost';
  assignedTo?: string;
  employeeCode?: string;
  department?: string;
  location: string;
}

export default function Page() {
  const [selectedStatus, setSelectedStatus] = useState('all');


  const [loadedMobiles, setLoadedMobiles] = useState<MobileAsset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [addForm, setAddForm] = useState({ brand: '', model: '', imei: '', cost: '', location: '' });

  const handleAdd = async () => {
    setSaving(true);
    setLoadError(null);
    try {
      const asset = await HrAssetsService.createAssetItem('mobile', {
        brand: addForm.brand,
        model: addForm.model,
        imei: addForm.imei,
        cost: Number(addForm.cost) || 0,
        location: addForm.location,
      });
      const newRow: MobileAsset = {
        id: asset.id,
        assetTag: asset.assetTag ?? '',
        brand: addForm.brand,
        model: addForm.model,
        imei: addForm.imei,
        os: '',
        storage: '',
        purchaseDate: new Date().toISOString().split('T')[0],
        cost: Number(addForm.cost) || 0,
        status: 'available',
        location: addForm.location,
      };
      setLoadedMobiles((prev) => [newRow, ...prev]);
      setShowAdd(false);
      setAddForm({ brand: '', model: '', imei: '', cost: '', location: '' });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to add mobile');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const rows = await HrAssetsService.getAssetItems('mobile');
        if (cancelled) return;
        {
          setLoadedMobiles(
            rows.map((r) => ({
              id: r.id,
              assetTag: r.assetTag || '',
              brand: r.brand || '',
              model: r.model || '',
              imei: r.imei || '',
              simNumber: r.simNumber || undefined,
              os: r.os || '',
              storage: r.storage || '',
              purchaseDate: r.purchaseDate || '',
              cost: Number(r.cost ?? 0),
              status: (r.status as MobileAsset['status']) || 'available',
              assignedTo: r.assignedTo || undefined,
              employeeCode: r.employeeCode || undefined,
              department: r.department || undefined,
              location: r.location || '',
            })),
          );
        }
      } catch (err) {
        if (!cancelled)
          setLoadError(err instanceof Error ? err.message : 'Failed to load mobiles');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredMobiles = loadedMobiles.filter(m => selectedStatus === 'all' || m.status === selectedStatus);

  const stats = useMemo(() => ({
    total: loadedMobiles.length,
    allocated: loadedMobiles.filter(m => m.status === 'allocated').length,
    available: loadedMobiles.filter(m => m.status === 'available').length
  }), [loadedMobiles]);

  const statusColors = {
    available: 'bg-green-100 text-green-700',
    allocated: 'bg-blue-100 text-blue-700',
    maintenance: 'bg-orange-100 text-orange-700',
    lost: 'bg-red-100 text-red-700'
  };

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Mobile Assets</h1>
        <p className="text-sm text-gray-600 mt-1">Manage and track mobile device inventory</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading mobiles…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Total Mobiles</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Allocated</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.allocated}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Available</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.available}</p>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Status</option>
              <option value="available">Available</option>
              <option value="allocated">Allocated</option>
              <option value="maintenance">Maintenance</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button onClick={() => setShowAdd(true)} className="w-full">
              Add Mobile
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {filteredMobiles.map(mobile => (
          <div key={mobile.id} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex-shrink-0 text-gray-400">
                    <Smartphone className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">{mobile.brand} {mobile.model}</h3>
                    <p className="text-sm text-gray-600">Asset Tag: {mobile.assetTag} • IMEI: {mobile.imei}</p>
                  </div>
                </div>
                <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[mobile.status]}`}>
                  {(mobile.status ?? '').charAt(0).toUpperCase() + (mobile.status ?? '').slice(1)}
                </span>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500 font-medium mb-1">Purchase Cost</p>
                <p className="text-xl font-semibold text-gray-900">{currencySign()}{(mobile.cost ?? 0).toLocaleString('en-IN')}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2 py-3 border-y border-gray-200">
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">OS</p>
                <p className="text-sm font-semibold text-gray-900">{mobile.os}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Storage</p>
                <p className="text-sm font-semibold text-gray-900">{mobile.storage}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">SIM Number</p>
                <p className="text-sm font-semibold text-gray-900">{mobile.simNumber || 'N/A'}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Location</p>
                <p className="text-sm font-semibold text-gray-900">{mobile.location}</p>
              </div>
            </div>

            {mobile.assignedTo && (
              <div className="bg-blue-50 rounded-lg p-3 mb-2">
                <p className="text-xs text-blue-600 font-medium mb-1">Assigned To</p>
                <p className="text-sm font-semibold text-blue-900 flex items-center gap-1">
                  <User className="h-4 w-4" />
                  {mobile.assignedTo} • {mobile.employeeCode} • {mobile.department}
                </p>
              </div>
            )}

            <AssetCustodyActions
              item={{ id: mobile.id, status: mobile.status, assignedTo: mobile.assignedTo ?? null }}
              label={[mobile.assetTag, ((mobile as any).brand ?? ''), ((mobile as any).model ?? '')].filter(Boolean).join(' ')}
              onChanged={(it) =>
                setLoadedMobiles((prev) =>
                  prev.map((x) =>
                    x.id === it.id
                      ? { ...x, status: it.status as any, condition: (it.condition ?? (x as any).condition) as any, assignedTo: it.assignedTo ?? undefined, employeeCode: it.employeeCode ?? undefined }
                      : x,
                  ),
                )
              }
            />
          </div>
        ))}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setShowAdd(false)}>
          <div className="bg-white rounded-lg max-w-lg w-full p-3 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-gray-900 mb-2">Add Mobile</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Brand</label>
                <input type="text" value={addForm.brand} onChange={(e) => setAddForm({ ...addForm, brand: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Model</label>
                <input type="text" value={addForm.model} onChange={(e) => setAddForm({ ...addForm, model: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">IMEI</label>
                <input type="text" value={addForm.imei} onChange={(e) => setAddForm({ ...addForm, imei: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Cost</label>
                <input type="number" value={addForm.cost} onChange={(e) => setAddForm({ ...addForm, cost: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
                <input type="text" value={addForm.location} onChange={(e) => setAddForm({ ...addForm, location: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <Button variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button onClick={handleAdd} disabled={saving}>Save</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
