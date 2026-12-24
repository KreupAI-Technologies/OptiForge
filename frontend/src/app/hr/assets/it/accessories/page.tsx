'use client';

import { Button, buttonVariants } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { Headphones, AlertCircle } from 'lucide-react';
import { HrAssetsService } from '@/services/hr-assets.service';
import { currencySign } from '@/lib/currency';

interface AccessoryAsset {
  id: string;
  assetCode: string;
  name: string;
  category: 'keyboard' | 'mouse' | 'headset' | 'webcam' | 'docking_station' | 'other';
  brand: string;
  model: string;
  quantity: number;
  allocated: number;
  available: number;
  unitCost: number;
  location: string;
  status: 'in_stock' | 'low_stock' | 'out_of_stock';
}

export default function Page() {
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [accessories, setAccessories] = useState<AccessoryAsset[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [addForm, setAddForm] = useState({ name: '', brand: '', model: '', quantity: '', unitCost: '', location: '', category: 'keyboard' as AccessoryAsset['category'] });

  const handleAdd = async () => {
    setSaving(true);
    setLoadError(null);
    try {
      const qty = Number(addForm.quantity) || 0;
      const asset = await HrAssetsService.createInventoryItem({
        assetName: addForm.name,
        category: addForm.category,
        brand: addForm.brand,
        model: addForm.model,
        totalQuantity: qty,
        allocated: 0,
        available: qty,
        unitCost: Number(addForm.unitCost) || 0,
        totalValue: qty * (Number(addForm.unitCost) || 0),
        location: addForm.location,
      });
      const newRow: AccessoryAsset = {
        id: asset.id,
        assetCode: asset.assetCode ?? '',
        name: addForm.name,
        category: addForm.category,
        brand: addForm.brand,
        model: addForm.model,
        quantity: qty,
        allocated: 0,
        available: qty,
        unitCost: Number(addForm.unitCost) || 0,
        location: addForm.location,
        status: qty === 0 ? 'out_of_stock' : qty <= 5 ? 'low_stock' : 'in_stock',
      };
      setAccessories((prev) => [newRow, ...prev]);
      setShowAdd(false);
      setAddForm({ name: '', brand: '', model: '', quantity: '', unitCost: '', location: '', category: 'keyboard' });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to add accessory');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = await HrAssetsService.getAssetInventory();
        const categories: AccessoryAsset['category'][] = ['keyboard', 'mouse', 'headset', 'webcam', 'docking_station', 'other'];
        const mapped: AccessoryAsset[] = raw.map((r, idx) => {
          const rawCategory = (r.category ?? '').toLowerCase();
          const category = categories.includes(rawCategory as AccessoryAsset['category'])
            ? (rawCategory as AccessoryAsset['category'])
            : 'other';
          const available = Number(r.available ?? 0);
          const minStockLevel = Number(r.minStockLevel ?? 0) || 5;
          const status: AccessoryAsset['status'] =
            available === 0 ? 'out_of_stock' : available <= minStockLevel ? 'low_stock' : 'in_stock';
          return {
            id: String(r.id ?? idx),
            assetCode: r.assetCode ?? '',
            name: r.assetName ?? '',
            category,
            brand: r.brand ?? '',
            model: r.model ?? '',
            quantity: Number(r.totalQuantity ?? 0),
            allocated: Number(r.allocated ?? 0),
            available,
            unitCost: Number(r.unitCost ?? 0),
            location: r.location ?? '',
            status,
          };
        });
        if (!cancelled) setAccessories(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load accessories');
          setAccessories([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredAccessories = accessories.filter(a => selectedCategory === 'all' || a.category === selectedCategory);

  const stats = useMemo(() => ({
    totalItems: filteredAccessories.reduce((sum, a) => sum + (Number(a.quantity) || 0), 0),
    allocated: filteredAccessories.reduce((sum, a) => sum + (Number(a.allocated) || 0), 0),
    available: filteredAccessories.reduce((sum, a) => sum + (Number(a.available) || 0), 0),
    lowStock: filteredAccessories.filter(a => a.status === 'low_stock' || a.status === 'out_of_stock').length
  }), [filteredAccessories]);

  const statusColors = {
    in_stock: 'bg-green-100 text-green-700',
    low_stock: 'bg-yellow-100 text-yellow-700',
    out_of_stock: 'bg-red-100 text-red-700'
  };

  const categoryColors = {
    keyboard: 'bg-blue-100 text-blue-700',
    mouse: 'bg-purple-100 text-purple-700',
    headset: 'bg-green-100 text-green-700',
    webcam: 'bg-orange-100 text-orange-700',
    docking_station: 'bg-pink-100 text-pink-700',
    other: 'bg-gray-100 text-gray-700'
  };

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">IT Accessories</h1>
        <p className="text-sm text-gray-600 mt-1">Manage and track IT accessories inventory</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading accessories…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Total Items</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalItems}</p>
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
          <p className="text-sm font-medium text-gray-600">Low Stock</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.lowStock}</p>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <select value={selectedCategory} onChange={(e) => setSelectedCategory(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Categories</option>
              <option value="keyboard">Keyboard</option>
              <option value="mouse">Mouse</option>
              <option value="headset">Headset</option>
              <option value="webcam">Webcam</option>
              <option value="docking_station">Docking Station</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button onClick={() => setShowAdd(true)} className="w-full">
              Add Accessory
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {filteredAccessories.map(accessory => (
          <div key={accessory.id} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <div className="flex-shrink-0 text-gray-400">
                    <Headphones className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900">{accessory.name}</h3>
                    <p className="text-sm text-gray-600">Code: {accessory.assetCode} • {accessory.brand} {accessory.model}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className={`px-2 py-1 text-xs font-semibold rounded ${categoryColors[accessory.category]}`}>
                    {(accessory.category ?? '').replace('_', ' ').charAt(0).toUpperCase() + (accessory.category ?? '').replace('_', ' ').slice(1)}
                  </span>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[accessory.status]}`}>
                    {accessory.status === 'in_stock' ? 'In Stock' : accessory.status === 'low_stock' ? 'Low Stock' : 'Out of Stock'}
                  </span>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500 font-medium mb-1">Unit Cost</p>
                <p className="text-xl font-semibold text-gray-900">{currencySign()}{(accessory.unitCost ?? 0).toLocaleString('en-IN')}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-2 py-3 border-y border-gray-200">
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Total Quantity</p>
                <p className="text-xl font-semibold text-gray-900">{accessory.quantity}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Allocated</p>
                <p className="text-xl font-semibold text-orange-600">{accessory.allocated}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 font-medium mb-1">Available</p>
                <p className="text-xl font-semibold text-green-600">{accessory.available}</p>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex-1 mr-4">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500 font-medium">Stock Level:</span>
                  <div className="flex-1 bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${
                        accessory.available / accessory.quantity >= 0.3 ? 'bg-green-500' :
                        accessory.available > 0 ? 'bg-yellow-500' : 'bg-red-500'
                      }`}
                      style={{ width: `${(accessory.available / accessory.quantity) * 100}%` }}
                    ></div>
                  </div>
                  <span className="text-xs font-semibold text-gray-900">{percentOf(accessory.available, accessory.quantity)}%</span>
                </div>
              </div>
              <div className="flex gap-2">
                <Link
                  href="/hr/assets/inventory/stock"
                  className={buttonVariants({ variant: 'outline' })}
                >
                  View Details
                </Link>
                {(accessory.status === 'low_stock' || accessory.status === 'out_of_stock') && (
                  <Link
                    href="/procurement/requisitions/add"
                    className={buttonVariants()}
                    title="Raise a purchase requisition to restock"
                  >
                    Reorder
                  </Link>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3" onClick={() => setShowAdd(false)}>
          <div className="bg-white rounded-lg max-w-lg w-full p-3 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-base font-semibold text-gray-900 mb-2">Add Accessory</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Name</label>
                <input type="text" value={addForm.name} onChange={(e) => setAddForm({ ...addForm, name: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Category</label>
                <select value={addForm.category} onChange={(e) => setAddForm({ ...addForm, category: e.target.value as AccessoryAsset['category'] })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="keyboard">Keyboard</option>
                  <option value="mouse">Mouse</option>
                  <option value="headset">Headset</option>
                  <option value="webcam">Webcam</option>
                  <option value="docking_station">Docking Station</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Brand</label>
                <input type="text" value={addForm.brand} onChange={(e) => setAddForm({ ...addForm, brand: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Model</label>
                <input type="text" value={addForm.model} onChange={(e) => setAddForm({ ...addForm, model: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Quantity</label>
                <input type="number" value={addForm.quantity} onChange={(e) => setAddForm({ ...addForm, quantity: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Unit Cost</label>
                <input type="number" value={addForm.unitCost} onChange={(e) => setAddForm({ ...addForm, unitCost: e.target.value })} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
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
