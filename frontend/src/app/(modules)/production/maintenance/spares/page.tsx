'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect, useCallback } from 'react';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { exportToCsv } from '@/lib/export';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Package,
  Search,
  Filter,
  Plus,
  AlertTriangle,
  CheckCircle,
  TrendingUp,
  Download,
  Edit,
  ShoppingCart,
  Eye
} from 'lucide-react';

interface SparePart {
  id: string;
  partNumber: string;
  partName: string;
  category: 'electrical' | 'mechanical' | 'hydraulic' | 'pneumatic' | 'electronics' | 'consumables';
  equipmentCompatibility: string[];
  quantityInStock: number;
  minimumStock: number;
  reorderPoint: number;
  unit: string;
  unitCost: number;
  location: string;
  supplier: string;
  leadTime: number; // days
  lastPurchaseDate: string;
  usageRate: number; // per month
  status: 'adequate' | 'low' | 'critical' | 'out-of-stock';
}

export default function SparePartsPage() {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedPart, setSelectedPart] = useState<SparePart | null>(null);

  const [spareParts, setSpareParts] = useState<SparePart[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [orderingId, setOrderingId] = useState<string | null>(null);
  const [editingPart, setEditingPart] = useState<SparePart | null>(null);
  const emptyForm = {
    partNumber: '',
    partName: '',
    category: 'mechanical',
    quantityInStock: 0,
    minimumStock: 0,
    reorderPoint: 0,
    unit: 'pcs',
    unitCost: 0,
    location: '',
    supplier: '',
    leadTime: 0,
    status: 'adequate',
  };
  const [form, setForm] = useState<Record<string, any>>(emptyForm);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const raw = (await ProductionOrphanService.getSpareParts()) as any[];
      const mapped = (Array.isArray(raw) ? raw : []).map((d: any, i: number) => ({
        ...d,
        id: String(d?.id ?? i),
      })) as unknown as SparePart[];
      setSpareParts(mapped);
    } catch (err: any) {
      setLoadError(err?.message ?? 'Failed to load data');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const filteredParts = spareParts.filter(part => {
    const matchesSearch =
      (part.partNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (part.partName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (part.supplier ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (part.equipmentCompatibility ?? []).some(eq => eq.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesCategory = filterCategory === 'all' || part.category === filterCategory;
    const matchesStatus = filterStatus === 'all' || part.status === filterStatus;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const totalParts = spareParts.length;
  const criticalStock = spareParts.filter(p => p.status === 'critical' || p.status === 'out-of-stock').length;
  const lowStock = spareParts.filter(p => p.status === 'low').length;
  const totalValue = spareParts.reduce((sum, p) => sum + (p.quantityInStock * p.unitCost), 0);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'adequate': return 'bg-green-100 text-green-800';
      case 'low': return 'bg-yellow-100 text-yellow-800';
      case 'critical': return 'bg-orange-100 text-orange-800';
      case 'out-of-stock': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case 'electrical': return '';
      case 'mechanical': return '⚙️';
      case 'hydraulic': return '';
      case 'pneumatic': return '';
      case 'electronics': return '';
      case 'consumables': return '';
      default: return '';
    }
  };

  const handleViewPart = (part: SparePart) => {
    setSelectedPart(part);
  };

  const handleEditPart = (part: SparePart) => {
    setEditingPart(part);
    setForm({
      partNumber: part.partNumber ?? '',
      partName: part.partName ?? '',
      category: part.category ?? 'mechanical',
      quantityInStock: part.quantityInStock ?? 0,
      minimumStock: part.minimumStock ?? 0,
      reorderPoint: part.reorderPoint ?? 0,
      unit: part.unit ?? 'pcs',
      unitCost: part.unitCost ?? 0,
      location: part.location ?? '',
      supplier: part.supplier ?? '',
      leadTime: part.leadTime ?? 0,
      status: part.status ?? 'adequate',
    });
    setActionError(null);
    setShowAddModal(true);
  };

  // Create a procurement Purchase Requisition (PO source) for a spare part.
  // Delegates to the Procurement module via production/spare-parts/:id/create-po.
  const handleOrderPart = async (part: SparePart) => {
    const reorderQty = Math.max(part.reorderPoint - part.quantityInStock, part.minimumStock, 1);
    if (!confirm(`Create purchase requisition for ${reorderQty} ${part.unit} of ${part.partName}?\n\nEstimated Cost: ₹${(reorderQty * part.unitCost).toLocaleString()}\nSupplier: ${part.supplier}\nLead Time: ${part.leadTime} days`)) {
      return;
    }
    setActionError(null);
    setActionSuccess(null);
    setOrderingId(part.id);
    try {
      const res = await ProductionOrphanService.createSparePartPurchaseOrder(part.id, {
        quantity: reorderQty,
      });
      const prNumber = res?.purchaseRequisition?.prNumber ?? res?.purchaseRequisition?.id ?? '';
      setActionSuccess(
        `Purchase requisition ${prNumber} created for ${part.partName}.`,
      );
      // Refresh so lastPurchaseDate / status reflect the raised order.
      await load();
    } catch (err: any) {
      setActionError(err?.message ?? 'Failed to create purchase requisition');
    } finally {
      setOrderingId(null);
    }
  };

  const handleExport = () => {
    exportToCsv(
      `spare-parts-${new Date().toISOString().slice(0, 10)}`,
      filteredParts,
      [
        { key: 'partNumber', label: 'Part Number' },
        { key: 'partName', label: 'Part Name' },
        { key: 'category', label: 'Category' },
        { key: 'quantityInStock', label: 'Stock' },
        { key: 'minimumStock', label: 'Min Stock' },
        { key: 'reorderPoint', label: 'Reorder Point' },
        { key: 'unit', label: 'Unit' },
        { key: 'unitCost', label: 'Unit Cost' },
        { key: 'location', label: 'Location' },
        { key: 'supplier', label: 'Supplier' },
        { key: 'leadTime', label: 'Lead Time (days)' },
        { key: 'status', label: 'Status' },
      ],
    );
  };

  const handleAddNew = () => {
    setEditingPart(null);
    setForm(emptyForm);
    setActionError(null);
    setShowAddModal(true);
  };

  const handleSubmitPart = async () => {
    if (!form.partNumber?.trim() || !form.partName?.trim()) {
      setActionError('Please fill part number and name.');
      return;
    }
    setSubmitting(true);
    setActionError(null);
    try {
      const payload = {
        ...form,
        quantityInStock: Number(form.quantityInStock) || 0,
        minimumStock: Number(form.minimumStock) || 0,
        reorderPoint: Number(form.reorderPoint) || 0,
        unitCost: Number(form.unitCost) || 0,
        leadTime: Number(form.leadTime) || 0,
      };
      if (editingPart) {
        await ProductionOrphanService.updateSparePart(editingPart.id, payload);
      } else {
        await ProductionOrphanService.createSparePart(payload);
      }
      setShowAddModal(false);
      setEditingPart(null);
      setForm(emptyForm);
      await load();
    } catch (err: any) {
      setActionError(err?.message ?? 'Failed to save spare part');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading spare parts…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {actionError && !showAddModal && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4" />
          {actionError}
        </div>
      )}
      {actionSuccess && !showAddModal && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
          {actionSuccess}
        </div>
      )}
      {/* Header */}
      <div className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Spare Parts Inventory</h1>
            <p className="text-sm text-gray-500 mt-1">Manage maintenance spare parts and consumables</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleExport}
          >
            <Download />
            Export
          </Button>
          <Button
            onClick={handleAddNew}
          >
            <Plus />
            Add Part
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Parts</p>
              <p className="text-xl font-semibold text-gray-900">{totalParts}</p>
            </div>
            <Package className="w-5 h-5 text-blue-600" />
          </div>
        </div>
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Critical/Out of Stock</p>
              <p className="text-xl font-semibold text-red-600">{criticalStock}</p>
            </div>
            <AlertTriangle className="w-5 h-5 text-red-600" />
          </div>
        </div>
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Low Stock</p>
              <p className="text-xl font-semibold text-yellow-600">{lowStock}</p>
            </div>
            <TrendingUp className="w-5 h-5 text-yellow-600" />
          </div>
        </div>
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Value</p>
              <p className="text-xl font-semibold text-green-600">₹{(totalValue / 1000).toFixed(0)}K</p>
            </div>
            <CheckCircle className="w-5 h-5 text-green-600" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search parts, equipment, supplier..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="h-8 w-full pl-8 appearance-none rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Categories</option>
              <option value="electrical">Electrical</option>
              <option value="mechanical">Mechanical</option>
              <option value="hydraulic">Hydraulic</option>
              <option value="pneumatic">Pneumatic</option>
              <option value="electronics">Electronics</option>
              <option value="consumables">Consumables</option>
            </select>
          </div>
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="h-8 w-full pl-8 appearance-none rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Status</option>
              <option value="adequate">Adequate</option>
              <option value="low">Low Stock</option>
              <option value="critical">Critical</option>
              <option value="out-of-stock">Out of Stock</option>
            </select>
          </div>
        </div>
      </div>

      {/* Parts Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Part Number</th>
                <th>Part Name</th>
                <th>Category</th>
                <th>Stock</th>
                <th>Min/Reorder</th>
                <th>Unit Cost</th>
                <th>Total Value</th>
                <th>Location</th>
                <th>Supplier</th>
                <th>Lead Time</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredParts.map((part) => (
                <tr key={part.id}>
                  <td>
                    <span className="font-medium text-gray-900">{part.partNumber}</span>
                  </td>
                  <td>
                    <span className="text-gray-900">{part.partName}</span>
                  </td>
                  <td>
                    <span className="text-gray-900">
                      {getCategoryIcon(part.category)} {part.category}
                    </span>
                  </td>
                  <td>
                    <span className={`font-semibold ${
                      part.quantityInStock === 0 ? 'text-red-600' :
                      part.quantityInStock < part.reorderPoint ? 'text-orange-600' :
                      'text-gray-900'
                    }`}>
                      {part.quantityInStock} {part.unit}
                    </span>
                  </td>
                  <td>
                    <span className="text-gray-600">
                      {part.minimumStock} / {part.reorderPoint}
                    </span>
                  </td>
                  <td>
                    <span className="text-gray-900">₹{(part.unitCost ?? 0).toLocaleString()}</span>
                  </td>
                  <td>
                    <span className="font-semibold text-gray-900">
                      ₹{(part.quantityInStock * part.unitCost).toLocaleString()}
                    </span>
                  </td>
                  <td>
                    <span className="text-gray-600">{part.location}</span>
                  </td>
                  <td>
                    <span className="text-gray-900">{part.supplier}</span>
                  </td>
                  <td>
                    <span className="text-gray-600">{part.leadTime} days</span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-medium rounded ${getStatusColor(part.status)}`}>
                      {part.status}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleViewPart(part)}
                        className="text-blue-600 hover:text-blue-900"
                        title="View Details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleEditPart(part)}
                        className="text-yellow-600 hover:text-yellow-900"
                        title="Edit Part"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      {(part.status === 'low' || part.status === 'critical' || part.status === 'out-of-stock') && (
                        <button
                          onClick={() => handleOrderPart(part)}
                          disabled={orderingId === part.id}
                          className="text-green-600 hover:text-green-900 disabled:opacity-50"
                          title="Create Purchase Requisition"
                        >
                          <ShoppingCart className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* View Part Modal */}
      {selectedPart && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg p-3 w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start mb-2">
              <h2 className="text-base font-semibold text-gray-900">Spare Part Details - {selectedPart.partNumber}</h2>
              <button
                onClick={() => setSelectedPart(null)}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-sm font-medium text-gray-700">Part Number</label>
                  <p className="text-gray-900 font-semibold">{selectedPart.partNumber}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Part Name</label>
                  <p className="text-gray-900">{selectedPart.partName}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Category</label>
                  <p className="text-gray-900 capitalize">{getCategoryIcon(selectedPart.category)} {selectedPart.category}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Status</label>
                  <span className={`inline-block px-1.5 py-0.5 text-xs font-medium rounded ${getStatusColor(selectedPart.status)}`}>
                    {selectedPart.status}
                  </span>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Quantity in Stock</label>
                  <p className="text-gray-900 font-semibold">{selectedPart.quantityInStock} {selectedPart.unit}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Minimum Stock</label>
                  <p className="text-gray-900">{selectedPart.minimumStock} {selectedPart.unit}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Reorder Point</label>
                  <p className="text-gray-900">{selectedPart.reorderPoint} {selectedPart.unit}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Unit Cost</label>
                  <p className="text-gray-900 font-semibold">₹{(selectedPart.unitCost ?? 0).toLocaleString()}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Total Value</label>
                  <p className="text-gray-900 font-semibold">₹{(selectedPart.quantityInStock * selectedPart.unitCost).toLocaleString()}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Location</label>
                  <p className="text-gray-900">{selectedPart.location}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Supplier</label>
                  <p className="text-gray-900">{selectedPart.supplier}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Lead Time</label>
                  <p className="text-gray-900">{selectedPart.leadTime} days</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Last Purchase Date</label>
                  <p className="text-gray-900">{selectedPart.lastPurchaseDate}</p>
                </div>
                <div>
                  <label className="text-sm font-medium text-gray-700">Usage Rate</label>
                  <p className="text-gray-900">{selectedPart.usageRate} {selectedPart.unit}/month</p>
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Compatible Equipment</label>
                <div className="mt-1 flex flex-wrap gap-2">
                  {(selectedPart.equipmentCompatibility ?? []).map((eq, idx) => (
                    <span key={idx} className="px-2 py-1 bg-blue-100 text-blue-800 text-xs rounded">
                      {eq}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setSelectedPart(null)}
              >
                Close
              </Button>
              {(selectedPart.status === 'low' || selectedPart.status === 'critical' || selectedPart.status === 'out-of-stock') && (
                <Button
                  onClick={() => {
                    const p = selectedPart;
                    setSelectedPart(null);
                    handleOrderPart(p);
                  }}
                  disabled={orderingId === selectedPart.id}
                >
                  Create Purchase Requisition
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg p-3 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <h2 className="text-base font-semibold text-gray-900 mb-2">
              {editingPart ? `Edit Spare Part ${editingPart.partNumber}` : 'Add New Spare Part'}
            </h2>
            {actionError && (
              <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {actionError}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-3">
              <div>
                <label className="text-sm font-medium text-gray-700">Part Number</label>
                <input type="text" value={form.partNumber}
                  onChange={(e) => setForm({ ...form, partNumber: e.target.value })}
                  className="h-8 w-full mt-1 rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Part Name</label>
                <input type="text" value={form.partName}
                  onChange={(e) => setForm({ ...form, partName: e.target.value })}
                  className="h-8 w-full mt-1 rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Category</label>
                <select value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="h-8 w-full mt-1 rounded border border-gray-300 px-2 text-sm">
                  <option value="electrical">Electrical</option>
                  <option value="mechanical">Mechanical</option>
                  <option value="hydraulic">Hydraulic</option>
                  <option value="pneumatic">Pneumatic</option>
                  <option value="electronics">Electronics</option>
                  <option value="consumables">Consumables</option>
                </select>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Unit</label>
                <input type="text" value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className="h-8 w-full mt-1 rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Quantity in Stock</label>
                <input type="number" min={0} value={form.quantityInStock}
                  onChange={(e) => setForm({ ...form, quantityInStock: e.target.value })}
                  className="h-8 w-full mt-1 rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Minimum Stock</label>
                <input type="number" min={0} value={form.minimumStock}
                  onChange={(e) => setForm({ ...form, minimumStock: e.target.value })}
                  className="h-8 w-full mt-1 rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Reorder Point</label>
                <input type="number" min={0} value={form.reorderPoint}
                  onChange={(e) => setForm({ ...form, reorderPoint: e.target.value })}
                  className="h-8 w-full mt-1 rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Unit Cost</label>
                <input type="number" min={0} value={form.unitCost}
                  onChange={(e) => setForm({ ...form, unitCost: e.target.value })}
                  className="h-8 w-full mt-1 rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Location</label>
                <input type="text" value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="h-8 w-full mt-1 rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Supplier</label>
                <input type="text" value={form.supplier}
                  onChange={(e) => setForm({ ...form, supplier: e.target.value })}
                  className="h-8 w-full mt-1 rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Lead Time (days)</label>
                <input type="number" min={0} value={form.leadTime}
                  onChange={(e) => setForm({ ...form, leadTime: e.target.value })}
                  className="h-8 w-full mt-1 rounded border border-gray-300 px-2 text-sm" />
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">Status</label>
                <select value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="h-8 w-full mt-1 rounded border border-gray-300 px-2 text-sm">
                  <option value="adequate">Adequate</option>
                  <option value="low">Low</option>
                  <option value="critical">Critical</option>
                  <option value="out-of-stock">Out of Stock</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => { setShowAddModal(false); setEditingPart(null); setActionError(null); }}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmitPart}
                disabled={submitting}
              >
                {submitting ? 'Saving…' : editingPart ? 'Save Changes' : 'Add Part'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
