'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useMemo, useEffect } from 'react';
import { Armchair, User, MapPin } from 'lucide-react';
import { HrAssetsService } from '@/services/hr-assets.service';
import { compactMoney, currencySign } from '@/lib/currency';

interface FurnitureAsset {
  id: string;
  assetTag: string;
  item: string;
  category: 'desk' | 'chair' | 'cabinet' | 'table' | 'storage' | 'other';
  brand: string;
  purchaseDate: string;
  cost: number;
  status: 'available' | 'allocated' | 'maintenance' | 'retired';
  condition: 'excellent' | 'good' | 'fair' | 'poor';
  assignedTo?: string;
  employeeCode?: string;
  department?: string;
  location: string;
}

export default function Page() {
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');


  const [loadedFurniture, setLoadedFurniture] = useState<FurnitureAsset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selected, setSelected] = useState<FurnitureAsset | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [allocateTarget, setAllocateTarget] = useState<FurnitureAsset | null>(null);
  const [addForm, setAddForm] = useState({ item: '', brand: '', cost: '', location: '', category: 'chair' as FurnitureAsset['category'] });
  const [allocForm, setAllocForm] = useState({ employeeName: '', employeeCode: '', department: '' });
  const [saving, setSaving] = useState(false);

  const handleAdd = async () => {
    setSaving(true);
    setLoadError(null);
    try {
      const asset = await HrAssetsService.createAssetItem('furniture', {
        item: addForm.item,
        category: addForm.category,
        brand: addForm.brand,
        cost: Number(addForm.cost) || 0,
        location: addForm.location,
      });
      const newRow: FurnitureAsset = {
        id: asset.id,
        assetTag: asset.assetTag ?? '',
        item: addForm.item,
        category: addForm.category,
        brand: addForm.brand,
        purchaseDate: new Date().toISOString().split('T')[0],
        cost: Number(addForm.cost) || 0,
        status: 'available',
        condition: 'good',
        location: addForm.location,
      };
      setLoadedFurniture((prev) => [newRow, ...prev]);
      setShowAdd(false);
      setAddForm({ item: '', brand: '', cost: '', location: '', category: 'chair' });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to add furniture');
    } finally {
      setSaving(false);
    }
  };

  const handleAllocate = async () => {
    if (!allocateTarget) return;
    setSaving(true);
    setLoadError(null);
    try {
      await HrAssetsService.allocateAssetItem(allocateTarget.id, {
        employeeName: allocForm.employeeName,
        employeeCode: allocForm.employeeCode || undefined,
        department: allocForm.department || undefined,
      });
      setLoadedFurniture((prev) =>
        prev.map((f) =>
          f.id === allocateTarget.id
            ? {
                ...f,
                status: 'allocated',
                assignedTo: allocForm.employeeName,
                employeeCode: allocForm.employeeCode,
                department: allocForm.department,
              }
            : f,
        ),
      );
      setAllocateTarget(null);
      setAllocForm({ employeeName: '', employeeCode: '', department: '' });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to allocate furniture');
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
        const rows = await HrAssetsService.getAssetItems('furniture');
        if (cancelled) return;
        setLoadedFurniture(
            rows.map((r) => ({
              id: r.id,
              assetTag: r.assetTag || '',
              item: r.item || '',
              category: (r.category as FurnitureAsset['category']) || 'other',
              brand: r.brand || '',
              purchaseDate: r.purchaseDate || '',
              cost: Number(r.cost ?? 0),
              status: (r.status as FurnitureAsset['status']) || 'available',
              condition: (r.condition as FurnitureAsset['condition']) || 'good',
              assignedTo: r.assignedTo || undefined,
              employeeCode: r.employeeCode || undefined,
              department: r.department || undefined,
              location: r.location || '',
            })),
          );
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load furniture');
          setLoadedFurniture([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredFurniture = loadedFurniture.filter(f => {
    if (selectedStatus !== 'all' && f.status !== selectedStatus) return false;
    if (selectedCategory !== 'all' && f.category !== selectedCategory) return false;
    return true;
  });

  const stats = useMemo(() => ({
    total: loadedFurniture.length,
    allocated: loadedFurniture.filter(f => f.status === 'allocated').length,
    available: loadedFurniture.filter(f => f.status === 'available').length,
    totalValue: loadedFurniture.reduce((sum, f) => sum + (Number(f.cost) || 0), 0)
  }), [loadedFurniture]);

  const statusColors = {
    available: 'bg-green-100 text-green-700',
    allocated: 'bg-blue-100 text-blue-700',
    maintenance: 'bg-orange-100 text-orange-700',
    retired: 'bg-gray-100 text-gray-700'
  };

  const categoryColors = {
    desk: 'bg-blue-100 text-blue-700',
    chair: 'bg-purple-100 text-purple-700',
    cabinet: 'bg-green-100 text-green-700',
    table: 'bg-orange-100 text-orange-700',
    storage: 'bg-yellow-100 text-yellow-700',
    other: 'bg-gray-100 text-gray-700'
  };

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Office Furniture</h1>
        <p className="text-sm text-gray-600 mt-1">Manage office furniture inventory and allocation</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading furniture…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Total Items</p>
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
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Total Value</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(stats.totalValue) || 0)}</p>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Status</option>
              <option value="available">Available</option>
              <option value="allocated">Allocated</option>
              <option value="maintenance">Maintenance</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Categories</option>
              <option value="desk">Desk</option>
              <option value="chair">Chair</option>
              <option value="cabinet">Cabinet</option>
              <option value="table">Table</option>
              <option value="storage">Storage</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button onClick={() => setShowAdd(true)} className="w-full">
              Add Furniture
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {filteredFurniture.map(furniture => (
          <div key={furniture.id} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex-shrink-0 text-gray-400">
                    <Armchair className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">{furniture.item}</h3>
                    <p className="text-sm text-gray-600">Asset: {furniture.assetTag} • {furniture.brand}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-1 text-xs font-semibold rounded ${categoryColors[furniture.category]}`}>
                    {(furniture.category ?? '').charAt(0).toUpperCase() + (furniture.category ?? '').slice(1)}
                  </span>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[furniture.status]}`}>
                    {(furniture.status ?? '').charAt(0).toUpperCase() + (furniture.status ?? '').slice(1)}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500 font-medium mb-1">Purchase Cost</p>
                <p className="text-xl font-semibold text-gray-900">{currencySign()}{(furniture.cost ?? 0).toLocaleString('en-IN')}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-2 py-3 border-y border-gray-200">
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Purchase Date</p>
                <p className="text-sm font-semibold text-gray-900">{dateText(furniture.purchaseDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Condition</p>
                <p className="text-sm font-semibold text-gray-900">{(furniture.condition ?? '').charAt(0).toUpperCase() + (furniture.condition ?? '').slice(1)}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1 flex items-center gap-1 capitalize">
                  <MapPin className="h-3 w-3" />
                  Location
                </p>
                <p className="text-sm font-semibold text-gray-900">{furniture.location}</p>
              </div>
            </div>

            {furniture.assignedTo && (
              <div className="bg-blue-50 rounded-lg p-3 mb-2">
                <p className="text-xs text-blue-600 font-medium mb-1">Assigned To</p>
                <p className="text-sm font-semibold text-blue-900 flex items-center gap-1">
                  <User className="h-4 w-4" />
                  {furniture.assignedTo} {furniture.employeeCode && `• ${furniture.employeeCode}`} {furniture.department && `• ${furniture.department}`}
                </p>
              </div>
            )}

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setSelected(furniture)}>
                View Details
              </Button>
              {furniture.status === 'available' && (
                <Button onClick={() => setAllocateTarget(furniture)}>
                  Allocate
                </Button>
              )}
            </div>
          </div>
        ))}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setSelected(null)}>
          <div className="bg-white rounded-lg max-w-lg w-full p-3 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-gray-900 mb-2">{selected.item}</h2>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div><p className="text-xs text-gray-500 font-medium">Asset Tag</p><p className="font-semibold text-gray-900">{selected.assetTag || '—'}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Brand</p><p className="font-semibold text-gray-900">{selected.brand || '—'}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Category</p><p className="font-semibold text-gray-900">{selected.category}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Status</p><p className="font-semibold text-gray-900">{selected.status}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Condition</p><p className="font-semibold text-gray-900">{selected.condition}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Cost</p><p className="font-semibold text-gray-900">{currencySign()}{(selected.cost ?? 0).toLocaleString('en-IN')}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Purchase Date</p><p className="font-semibold text-gray-900">{selected.purchaseDate || '—'}</p></div>
              <div><p className="text-xs text-gray-500 font-medium">Location</p><p className="font-semibold text-gray-900">{selected.location || '—'}</p></div>
              {selected.assignedTo && <div><p className="text-xs text-gray-500 font-medium">Assigned To</p><p className="font-semibold text-gray-900">{selected.assignedTo}</p></div>}
              {selected.employeeCode && <div><p className="text-xs text-gray-500 font-medium">Employee Code</p><p className="font-semibold text-gray-900">{selected.employeeCode}</p></div>}
              {selected.department && <div><p className="text-xs text-gray-500 font-medium">Department</p><p className="font-semibold text-gray-900">{selected.department}</p></div>}
            </div>
            <div className="flex justify-end mt-3">
              <Button variant="outline" onClick={() => setSelected(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setShowAdd(false)}>
          <div className="bg-white rounded-lg max-w-lg w-full p-3 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-gray-900 mb-2">Add Furniture</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Item</label>
                <input type="text" value={addForm.item} onChange={(e) => setAddForm({ ...addForm, item: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Brand</label>
                <input type="text" value={addForm.brand} onChange={(e) => setAddForm({ ...addForm, brand: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Cost</label>
                <input type="number" value={addForm.cost} onChange={(e) => setAddForm({ ...addForm, cost: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
                <input type="text" value={addForm.location} onChange={(e) => setAddForm({ ...addForm, location: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <select value={addForm.category} onChange={(e) => setAddForm({ ...addForm, category: e.target.value as FurnitureAsset['category'] })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="desk">Desk</option>
                  <option value="chair">Chair</option>
                  <option value="cabinet">Cabinet</option>
                  <option value="table">Table</option>
                  <option value="storage">Storage</option>
                  <option value="other">Other</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <Button variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
              <Button onClick={handleAdd} disabled={saving}>Save</Button>
            </div>
          </div>
        </div>
      )}

      {allocateTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setAllocateTarget(null)}>
          <div className="bg-white rounded-lg max-w-lg w-full p-3 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-gray-900 mb-2">Allocate {allocateTarget.item}</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Employee Name</label>
                <input type="text" value={allocForm.employeeName} onChange={(e) => setAllocForm({ ...allocForm, employeeName: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Employee Code</label>
                <input type="text" value={allocForm.employeeCode} onChange={(e) => setAllocForm({ ...allocForm, employeeCode: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Department</label>
                <input type="text" value={allocForm.department} onChange={(e) => setAllocForm({ ...allocForm, department: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <Button variant="outline" onClick={() => setAllocateTarget(null)}>Cancel</Button>
              <Button onClick={handleAllocate} disabled={saving}>Allocate</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
