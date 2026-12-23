'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect, useMemo } from 'react';
import { Barcode, Plus, Search, Edit3, Trash2, CheckCircle, Scan, Download, X } from 'lucide-react';
import { commonMastersService, Barcode as ApiBarcode } from '@/services/common-masters.service';

const DEFAULT_COMPANY_ID = 'default-company-id';

const BARCODE_TYPES = ['EAN13', 'UPC', 'CODE128', 'CODE39', 'QR', 'DATAMATRIX'];

interface BarcodeEntry {
  id: string;
  barcodeNumber: string;
  barcodeType: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  status: 'active' | 'inactive';
  description?: string;
}

interface ItemOption {
  id: string;
  code: string;
  name: string;
}

interface FormState {
  code: string;
  itemId: string;
  barcodeType: string;
  description: string;
}

const EMPTY_FORM: FormState = { code: '', itemId: '', barcodeType: 'EAN13', description: '' };

const mapApiBarcode = (b: ApiBarcode): BarcodeEntry => ({
  id: b.id,
  barcodeNumber: b.code,
  barcodeType: b.barcodeType || 'EAN13',
  itemId: b.itemId,
  itemCode: b.item?.code || '',
  itemName: b.item?.name || '',
  status: b.isActive ? 'active' : 'inactive',
  description: b.description || undefined,
});

const BarcodeMaster: React.FC = () => {
  const [barcodes, setBarcodes] = useState<BarcodeEntry[]>([]);
  const [items, setItems] = useState<ItemOption[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);

  const loadBarcodes = async () => {
    try {
      setIsLoading(true);
      const data = await commonMastersService.getAllBarcodes(DEFAULT_COMPANY_ID);
      setBarcodes(data.map(mapApiBarcode));
    } catch (e) {
      console.error('Failed to load barcodes:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const loadItems = async () => {
    try {
      setItems(await commonMastersService.getItems(DEFAULT_COMPANY_ID));
    } catch (e) {
      console.error('Failed to load items:', e);
    }
  };

  useEffect(() => {
    loadBarcodes();
    loadItems();
  }, []);

  const filteredBarcodes = useMemo(() => {
    const q = searchTerm.toLowerCase();
    return barcodes.filter(b =>
      (b.barcodeNumber ?? '').toLowerCase().includes(q) ||
      (b.itemName ?? '').toLowerCase().includes(q) ||
      (b.itemCode ?? '').toLowerCase().includes(q)
    );
  }, [barcodes, searchTerm]);

  const getTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      EAN13: 'bg-blue-100 text-blue-800',
      UPC: 'bg-green-100 text-green-800',
      CODE128: 'bg-purple-100 text-purple-800',
      CODE39: 'bg-yellow-100 text-yellow-800',
      QR: 'bg-pink-100 text-pink-800',
      DATAMATRIX: 'bg-indigo-100 text-indigo-800',
    };
    return colors[type] || 'bg-gray-100 text-gray-800';
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setIsModalOpen(true);
  };

  const openEdit = (b: BarcodeEntry) => {
    setEditingId(b.id);
    setForm({ code: b.barcodeNumber, itemId: b.itemId, barcodeType: b.barcodeType, description: b.description || '' });
    setError(null);
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.code.trim()) { setError('Barcode value is required.'); return; }
    if (!editingId && !form.itemId) { setError('Please select an item to link.'); return; }
    try {
      if (editingId) {
        await commonMastersService.updateBarcode(editingId, {
          code: (form.code ?? '').trim(),
          barcodeType: form.barcodeType,
          description: form.description || undefined,
        });
      } else {
        await commonMastersService.createBarcode({
          code: (form.code ?? '').trim(),
          itemId: form.itemId,
          companyId: DEFAULT_COMPANY_ID,
          barcodeType: form.barcodeType,
          description: form.description || undefined,
        });
      }
      setIsModalOpen(false);
      await loadBarcodes();
    } catch (e: any) {
      console.error('Failed to save barcode:', e);
      setError(e?.message || 'Failed to save barcode.');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this barcode?')) return;
    try {
      await commonMastersService.deleteBarcode(id);
      await loadBarcodes();
    } catch (e) {
      console.error('Failed to delete barcode:', e);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-3">
      <div className="">
        <div className="bg-white rounded-lg p-3 mb-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
                Barcode Master
              </h1>
              <p className="text-gray-600 mt-2">Manage product barcodes and QR codes</p>
            </div>
            <div className="flex gap-3">
              <Button onClick={openCreate}>
                <Plus />
                Generate Barcode
              </Button>
            </div>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
            <input
              type="text"
              placeholder="Search by barcode, item code, or item name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
        </div>

        {/* Statistics */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
          <div className="bg-white p-3 rounded-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Barcodes</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{barcodes.length}</p>
              </div>
              <Barcode className="w-5 h-5 text-blue-600 opacity-20" />
            </div>
          </div>
          <div className="bg-white p-3 rounded-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Active Barcodes</p>
                <p className="text-xl font-semibold text-green-600 mt-1">
                  {barcodes.filter(b => b.status === 'active').length}
                </p>
              </div>
              <CheckCircle className="w-5 h-5 text-green-600 opacity-20" />
            </div>
          </div>
          <div className="bg-white p-3 rounded-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Linked Items</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">
                  {new Set(barcodes.map(b => b.itemId)).size}
                </p>
              </div>
              <Scan className="w-5 h-5 text-purple-600 opacity-20" />
            </div>
          </div>
        </div>

        {/* Barcodes List */}
        <div className="bg-white rounded-lg overflow-hidden">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Barcode</th>
                <th>Type</th>
                <th>Item</th>
                <th>Description</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={6} className="text-center text-gray-400">Loading…</td></tr>
              ) : filteredBarcodes.length === 0 ? (
                <tr><td colSpan={6} className="text-center text-gray-400">No barcodes found.</td></tr>
              ) : filteredBarcodes.map(barcode => (
                <tr key={barcode.id}>
                  <td>
                    <div className="flex items-center gap-3">
                      <Barcode className="w-5 h-5 text-gray-400" />
                      <div className="font-mono font-medium text-gray-900">{barcode.barcodeNumber}</div>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getTypeColor(barcode.barcodeType)}`}>
                      {barcode.barcodeType}
                    </span>
                  </td>
                  <td>
                    <div className="text-gray-900">{barcode.itemName || '—'}</div>
                    <div className="text-xs text-gray-500">{barcode.itemCode}</div>
                  </td>
                  <td className="text-gray-500">{barcode.description || '—'}</td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                      barcode.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'
                    }`}>
                      {barcode.status}
                    </span>
                  </td>
                  <td>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => openEdit(barcode)}>
                        <Edit3 />
                        <span className="text-gray-700">Edit</span>
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => handleDelete(barcode.id)}>
                        <Trash2 />
                        <span className="text-red-700">Delete</span>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-md rounded-lg bg-white">
            <div className="flex items-center justify-between border-b px-3 py-3">
              <h3 className="text-sm font-semibold">{editingId ? 'Edit Barcode' : 'Generate Barcode'}</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 px-3 py-3">
              {error && <div className="rounded bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Barcode Value *</label>
                <input
                  value={form.code}
                  onChange={(e) => setForm({ ...form, code: e.target.value })}
                  className="h-8 w-full font-mono rounded border border-gray-300 px-2 text-sm"
                  placeholder="e.g. 8901234567890"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Type</label>
                <select
                  value={form.barcodeType}
                  onChange={(e) => setForm({ ...form, barcodeType: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  {BARCODE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Linked Item {editingId ? '' : '*'}</label>
                <select
                  value={form.itemId}
                  onChange={(e) => setForm({ ...form, itemId: e.target.value })}
                  disabled={!!editingId}
                  className="h-8 w-full disabled:bg-gray-100 rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="">Select an item…</option>
                  {items.map((it) => <option key={it.id} value={it.id}>{it.code} — {it.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Description</label>
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  rows={2}
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Optional notes"
                />
              </div>
            </div>
            <div className="flex justify-end gap-3 border-t px-3 py-3">
              <Button variant="outline" onClick={() => setIsModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleSave}>
                {editingId ? 'Save Changes' : 'Generate'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BarcodeMaster;
