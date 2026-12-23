'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import {
  Package, Plus, Search, Filter, Edit3, Eye, Trash2, Upload,
  Download, Copy, MoreVertical, Barcode, DollarSign, Ruler,
  Tag, Star, ShoppingCart, Factory, Warehouse, Camera,
  FileText, CheckCircle, XCircle, AlertCircle, Save, X,
  Grid, List, Package2, Layers, Boxes, Calendar
} from 'lucide-react';
import { CoreService } from '@/services/core.service';
import { commonMastersService } from '@/services/common-masters.service';
import { exportReport } from '@/lib/report-export';


interface Item {
  id: string;
  itemCode: string;
  itemName: string;
  shortName: string;
  description: string;
  category: string;
  subCategory?: string;
  brand?: string;
  type: 'raw_material' | 'finished_good' | 'semi_finished' | 'service' | 'asset';
  status: 'active' | 'inactive' | 'discontinued' | 'blocked';

  // Classification
  hsn_sac_code?: string;
  barcode?: string;
  internalCode?: string;
  manufacturer?: string;
  model?: string;

  // Units & Measurements
  primaryUOM: string;
  secondaryUOM?: string;
  conversionFactor?: number;
  weight?: number;
  weightUOM?: string;
  dimensions?: {
    length?: number;
    width?: number;
    height?: number;
    unit: string;
  };

  // Inventory
  inventoryManaged: boolean;
  serialized: boolean;
  batchTracked: boolean;
  expiryTracked: boolean;
  shelfLife?: number;

  // Stock Levels
  minStock?: number;
  maxStock?: number;
  reorderLevel?: number;
  safetyStock?: number;

  // Pricing
  standardCost?: number;
  averageCost?: number;
  lastPurchasePrice?: number;
  standardSellingPrice?: number;

  // Quality & Specifications
  qualityInspectionRequired: boolean;
  specifications?: string;
  grade?: string;
  tolerance?: string;

  // Kitchen Manufacturing Specific
  materialType?: 'wood' | 'metal' | 'plastic' | 'glass' | 'stone' | 'fabric' | 'hardware';
  finish?: string;
  color?: string;
  size?: string;

  // System Fields
  createdBy: string;
  createdAt: string;
  updatedBy?: string;
  updatedAt?: string;
  images?: string[];
}

const ItemMaster: React.FC = () => {
  const [items, setItems] = useState<Item[]>([]);
  const [filteredItems, setFilteredItems] = useState<Item[]>([]);
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit' | 'view'>('create');
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [uomOptions, setUomOptions] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [categoryOptions, setCategoryOptions] = useState<Array<{ id: string; name: string }>>([]);
  const companyId = 'default-company-id';

  useEffect(() => {
    loadItems();
  }, [searchTerm, filterCategory, filterType, filterStatus]);

  useEffect(() => {
    // Load reference data used to resolve UOM/category ids when saving items.
    (async () => {
      try {
        const [uoms, cats] = await Promise.all([
          commonMastersService.getAllUoms(companyId),
          commonMastersService.getAllItemCategories(companyId),
        ]);
        setUomOptions((uoms ?? []).map((u: any) => ({ id: String(u.id), code: u.code ?? '', name: u.name ?? '' })));
        setCategoryOptions((cats ?? []).map((c: any) => ({ id: String(c.id), name: c.name ?? '' })));
      } catch (err) {
        console.error('Failed to load item reference data:', err);
      }
    })();
  }, []);

  const handleDeleteItem = async (item: Item) => {
    if (!confirm(`Are you sure you want to delete ${item.itemName}?`)) return;
    try {
      await commonMastersService.deleteItem(item.id);
      await loadItems();
    } catch (error) {
      console.error('Failed to delete item:', error);
      alert('Failed to delete item.');
    }
  };

  const handleSaveItem = async (formData: Partial<Item>): Promise<boolean> => {
    setSaveError(null);
    // Resolve the required uomId from the selected primary UOM code.
    const uomId = uomOptions.find(u => u.code === formData.primaryUOM)?.id;
    if (!uomId) {
      setSaveError('Please select a valid Primary UOM that exists in the UOM master.');
      return false;
    }
    const categoryId = categoryOptions.find(c => c.name === formData.category)?.id;
    const itemTypeMap: Record<string, string> = {
      raw_material: 'RAW_MATERIAL',
      finished_good: 'FINISHED_GOOD',
      semi_finished: 'SEMI_FINISHED',
      service: 'SERVICE',
      asset: 'ASSET',
    };
    const payload: any = {
      code: formData.itemCode,
      name: formData.itemName,
      itemType: itemTypeMap[formData.type ?? 'raw_material'] ?? 'RAW_MATERIAL',
      uomId,
      companyId,
      categoryId: categoryId || undefined,
      description: formData.description || undefined,
    };
    try {
      setIsSaving(true);
      if (modalMode === 'edit' && selectedItem) {
        await commonMastersService.updateItem(selectedItem.id, payload);
      } else {
        await commonMastersService.createItem(payload);
      }
      setIsModalOpen(false);
      await loadItems();
      return true;
    } catch (error) {
      console.error('Failed to save item:', error);
      setSaveError('Failed to save item. Please try again.');
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const loadItems = async () => {
    try {
      setIsLoading(true);
      const filters: any = {
        search: searchTerm,
        itemType: filterType !== 'all' ? filterType : undefined,
        categoryId: filterCategory !== 'all' ? filterCategory : undefined,
        status: filterStatus !== 'all' ? filterStatus : undefined
      };
      const data = await CoreService.getAllItems(filters);
      // Map API data if needed
      const mappedData: any[] = data.map(i => ({
        ...i,
        itemCode: i.code,
        itemName: i.name,
        category: i.category?.name || 'Uncategorized',
        primaryUOM: i.uom?.code || 'PCS',
        status: i.status === 'ACTIVE' ? 'active' : 'inactive',
        type: i.itemType ? (i.itemType ?? '').toLowerCase() : 'raw_material'
      }));
      setItems(mappedData);
      setFilteredItems(mappedData);
    } catch (error) {
      console.error('Failed to load items:', error);
    } finally {
      setIsLoading(false);
    }
  };


  useEffect(() => {
    let filtered = items;

    if (searchTerm) {
      filtered = filtered.filter(item =>
        (item.itemName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (item.itemCode ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (item.description ?? '').toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    if (filterCategory !== 'all') {
      filtered = filtered.filter(item => item.category === filterCategory);
    }

    if (filterType !== 'all') {
      filtered = filtered.filter(item => item.type === filterType);
    }

    if (filterStatus !== 'all') {
      filtered = filtered.filter(item => item.status === filterStatus);
    }

    setFilteredItems(filtered);
  }, [items, searchTerm, filterCategory, filterType, filterStatus]);

  const handleCreateItem = () => {
    setSelectedItem(null);
    setModalMode('create');
    setIsModalOpen(true);
  };

  const handleEditItem = (item: Item) => {
    setSelectedItem(item);
    setModalMode('edit');
    setIsModalOpen(true);
  };

  const handleViewItem = (item: Item) => {
    setSelectedItem(item);
    setModalMode('view');
    setIsModalOpen(true);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-800';
      case 'inactive': return 'bg-gray-100 text-gray-800';
      case 'discontinued': return 'bg-yellow-100 text-yellow-800';
      case 'blocked': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'raw_material': return 'bg-blue-100 text-blue-800';
      case 'finished_good': return 'bg-green-100 text-green-800';
      case 'semi_finished': return 'bg-yellow-100 text-yellow-800';
      case 'service': return 'bg-purple-100 text-purple-800';
      case 'asset': return 'bg-orange-100 text-orange-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const formatTypeLabel = (type: string) => {
    return type.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase());
  };

  const ItemModal = () => {
    const [formData, setFormData] = useState<Partial<Item>>(
      selectedItem || {
        itemCode: '',
        itemName: '',
        shortName: '',
        description: '',
        category: '',
        type: 'raw_material',
        status: 'active',
        primaryUOM: '',
        inventoryManaged: true,
        serialized: false,
        batchTracked: false,
        expiryTracked: false,
        qualityInspectionRequired: false
      }
    );

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      await handleSaveItem(formData);
    };

    const isViewMode = modalMode === 'view';

    return (
      <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
        <div className="bg-white rounded-lg w-full  max-h-[90vh] overflow-y-auto">
          <div className="flex justify-between items-center p-3 border-b">
            <h2 className="text-base font-semibold flex items-center gap-2">
              {modalMode === 'create' ? 'Create Item' : modalMode === 'edit' ? 'Edit Item' : 'Item Details'}
            </h2>
            <button
              onClick={() => setIsModalOpen(false)}
              className="text-gray-500 hover:text-gray-700"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-3 space-y-2">
            {/* Basic Information */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <div>
                <label className="block text-sm font-medium mb-1">Item Code *</label>
                <input
                  type="text"
                  value={formData.itemCode || ''}
                  onChange={(e) => setFormData({ ...formData, itemCode: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="AUTO-GENERATED"
                  disabled={isViewMode}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Item Type *</label>
                <select
                  value={formData.type || ''}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value as Item['type'] })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  disabled={isViewMode}
                  required
                >
                  <option value="raw_material">Raw Material</option>
                  <option value="finished_good">Finished Good</option>
                  <option value="semi_finished">Semi Finished</option>
                  <option value="service">Service</option>
                  <option value="asset">Asset</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Status</label>
                <select
                  value={formData.status || 'active'}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as Item['status'] })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  disabled={isViewMode}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="discontinued">Discontinued</option>
                  <option value="blocked">Blocked</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium mb-1">Item Name *</label>
                <input
                  type="text"
                  value={formData.itemName || ''}
                  onChange={(e) => setFormData({ ...formData, itemName: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Full item name"
                  disabled={isViewMode}
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Short Name</label>
                <input
                  type="text"
                  value={formData.shortName || ''}
                  onChange={(e) => setFormData({ ...formData, shortName: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Short display name"
                  disabled={isViewMode}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">Description</label>
              <textarea
                value={formData.description || ''}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                rows={3}
                placeholder="Detailed description"
                disabled={isViewMode}
              />
            </div>

            {/* Classification */}
            <div className="border-t pt-3">
              <h3 className="text-sm font-medium mb-2">Classification</h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <div>
                  <label className="block text-sm font-medium mb-1">Category</label>
                  <input
                    type="text"
                    value={formData.category || ''}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    disabled={isViewMode}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Sub Category</label>
                  <input
                    type="text"
                    value={formData.subCategory || ''}
                    onChange={(e) => setFormData({ ...formData, subCategory: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    disabled={isViewMode}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Brand</label>
                  <input
                    type="text"
                    value={formData.brand || ''}
                    onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    disabled={isViewMode}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">HSN/SAC Code</label>
                  <input
                    type="text"
                    value={formData.hsn_sac_code || ''}
                    onChange={(e) => setFormData({ ...formData, hsn_sac_code: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    disabled={isViewMode}
                  />
                </div>
              </div>
            </div>

            {/* Units & Measurements */}
            <div className="border-t pt-3">
              <h3 className="text-sm font-medium mb-2">Units & Measurements</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <div>
                  <label className="block text-sm font-medium mb-1">Primary UOM *</label>
                  <select
                    value={formData.primaryUOM || ''}
                    onChange={(e) => setFormData({ ...formData, primaryUOM: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    disabled={isViewMode}
                    required
                  >
                    <option value="">Select UOM</option>
                    {uomOptions.length > 0 ? (
                      uomOptions.map(u => (
                        <option key={u.id} value={u.code}>{u.name} ({u.code})</option>
                      ))
                    ) : (
                      <>
                        <option value="PCS">Pieces</option>
                        <option value="KG">Kilograms</option>
                        <option value="M">Meters</option>
                        <option value="SQM">Square Meters</option>
                        <option value="SET">Set</option>
                        <option value="LTR">Liters</option>
                      </>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Secondary UOM</label>
                  <select
                    value={formData.secondaryUOM || ''}
                    onChange={(e) => setFormData({ ...formData, secondaryUOM: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    disabled={isViewMode}
                  >
                    <option value="">Select UOM</option>
                    <option value="PCS">Pieces</option>
                    <option value="KG">Kilograms</option>
                    <option value="M">Meters</option>
                    <option value="SQM">Square Meters</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Conversion Factor</label>
                  <input
                    type="number"
                    step="0.01"
                    value={formData.conversionFactor || ''}
                    onChange={(e) => setFormData({ ...formData, conversionFactor: parseFloat(e.target.value) })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    disabled={isViewMode}
                  />
                </div>
              </div>
            </div>

            {/* Inventory Settings */}
            <div className="border-t pt-3">
              <h3 className="text-sm font-medium mb-2">Inventory Settings</h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <div className="space-y-2">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.inventoryManaged || false}
                      onChange={(e) => setFormData({ ...formData, inventoryManaged: e.target.checked })}
                      disabled={isViewMode}
                      className="rounded"
                    />
                    <span className="text-sm">Inventory Managed</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.serialized || false}
                      onChange={(e) => setFormData({ ...formData, serialized: e.target.checked })}
                      disabled={isViewMode}
                      className="rounded"
                    />
                    <span className="text-sm">Serialized</span>
                  </label>
                </div>
                <div className="space-y-2">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.batchTracked || false}
                      onChange={(e) => setFormData({ ...formData, batchTracked: e.target.checked })}
                      disabled={isViewMode}
                      className="rounded"
                    />
                    <span className="text-sm">Batch Tracked</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.expiryTracked || false}
                      onChange={(e) => setFormData({ ...formData, expiryTracked: e.target.checked })}
                      disabled={isViewMode}
                      className="rounded"
                    />
                    <span className="text-sm">Expiry Tracked</span>
                  </label>
                </div>
                <div className="space-y-2">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={formData.qualityInspectionRequired || false}
                      onChange={(e) => setFormData({ ...formData, qualityInspectionRequired: e.target.checked })}
                      disabled={isViewMode}
                      className="rounded"
                    />
                    <span className="text-sm">Quality Inspection Required</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Save error */}
            {!isViewMode && saveError && (
              <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                <AlertCircle className="h-4 w-4" />
                {saveError}
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex justify-end gap-3 pt-3 border-t">
              <Button
                variant="outline"
                type="button"
                onClick={() => setIsModalOpen(false)}
              >
                {isViewMode ? 'Close' : 'Cancel'}
              </Button>
              {!isViewMode && (
                <Button
                  type="submit"
                  disabled={isSaving}
                >
                  <Save />
                  {isSaving ? 'Saving…' : modalMode === 'create' ? 'Create Item' : 'Update Item'}
                </Button>
              )}
            </div>
          </form>
        </div>
      </div>
    );
  };

  return (
    <div className="p-3">
      {/* Header */}
      <div className="mb-2">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold mb-2 flex items-center gap-2">
              Item Master
            </h2>
            <p className="text-gray-600">Manage product catalog and inventory items</p>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
            >
              {viewMode === 'grid' ? <List className="h-4 w-4" /> : <Grid className="h-4 w-4" />}
              {viewMode === 'grid' ? 'List View' : 'Grid View'}
            </Button>
            <Button variant="outline" onClick={() => exportReport('Items', filteredItems)}>
              <Download />
              Export
            </Button>
            <Button
              onClick={handleCreateItem}
            >
              <Plus />
              Add Item
            </Button>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3 mb-3">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="flex items-center border rounded-lg px-3 py-2 flex-1 min-w-64">
            <Search className="h-4 w-4 text-gray-400 mr-2" />
            <input
              type="text"
              placeholder="Search items..."
              className="outline-none flex-1"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <select
            className="h-8 rounded border border-gray-300 px-2 text-sm"
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
          >
            <option value="all">All Categories</option>
            <option value="Raw Materials">Raw Materials</option>
            <option value="Hardware">Hardware</option>
            <option value="Finished Goods">Finished Goods</option>
          </select>
          <select
            className="h-8 rounded border border-gray-300 px-2 text-sm"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
          >
            <option value="all">All Types</option>
            <option value="raw_material">Raw Material</option>
            <option value="finished_good">Finished Good</option>
            <option value="semi_finished">Semi Finished</option>
            <option value="service">Service</option>
            <option value="asset">Asset</option>
          </select>
          <select
            className="h-8 rounded border border-gray-300 px-2 text-sm"
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="discontinued">Discontinued</option>
            <option value="blocked">Blocked</option>
          </select>
        </div>
      </div>

      {/* Items Display */}
      {isLoading ? (
        <div className="bg-white rounded-lg p-3">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mb-2"></div>
            <p className="text-gray-500">Loading items...</p>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-2">
          {filteredItems.map((item) => (
            <div key={item.id} className="bg-white rounded-lg">
              <div className="p-3">
                <div className="flex justify-between items-start mb-2">
                  <div className="flex items-center gap-3">
                    <div className="flex-shrink-0 text-gray-400">
                      <Package className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold">{item.shortName || item.itemName}</h3>
                      <p className="text-sm text-gray-600">{item.itemCode}</p>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className={`px-1.5 py-0.5 rounded text-xs ${getStatusColor(item.status)}`}>
                      {item.status}
                    </span>
                    <span className={`px-1.5 py-0.5 rounded text-xs ${getTypeColor(item.type)}`}>
                      {formatTypeLabel(item.type)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2 mb-2">
                  <p className="text-sm text-gray-700 line-clamp-2">{item.description}</p>
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <span>{item.category}</span>
                    <span>•</span>
                    <span>{item.primaryUOM}</span>
                  </div>
                  {item.standardSellingPrice && (
                    <div className="flex items-center gap-1 text-sm">
                      <DollarSign className="h-4 w-4 text-green-600" />
                      <span className="text-green-600 font-medium">${item.standardSellingPrice}</span>
                    </div>
                  )}
                </div>

                <div className="flex justify-between items-center pt-3 border-t">
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleViewItem(item)}
                      title="View Details"
                    >
                      <Eye />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleEditItem(item)}
                      title="Edit Item"
                    >
                      <Edit3 />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDeleteItem(item)}
                      title="Delete Item"
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-lg">
          <div className="overflow-x-auto">
            <DataGrid search={false} emptyText={null}>
              <thead>
                <tr>
                  <th>Item Code</th>
                  <th>Item Name</th>
                  <th>Category</th>
                  <th>Type</th>
                  <th>UOM</th>
                  <th>Price</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr key={item.id}>
                    <td className="font-medium">{item.itemCode}</td>
                    <td>{item.itemName}</td>
                    <td>{item.category}</td>
                    <td>
                      <span className={`px-1.5 py-0.5 rounded text-xs ${getTypeColor(item.type)}`}>
                        {formatTypeLabel(item.type)}
                      </span>
                    </td>
                    <td>{item.primaryUOM}</td>
                    <td>
                      {item.standardSellingPrice && `$${item.standardSellingPrice}`}
                    </td>
                    <td>
                      <span className={`px-1.5 py-0.5 rounded text-xs ${getStatusColor(item.status)}`}>
                        {item.status}
                      </span>
                    </td>
                    <td>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleViewItem(item)}
                          className="p-1 text-gray-600 hover:text-blue-600"
                          title="View"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleEditItem(item)}
                          className="p-1 text-gray-600 hover:text-green-600"
                          title="Edit"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteItem(item)}
                          className="p-1 text-gray-600 hover:text-red-600"
                          title="Delete"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>
      )}

      {filteredItems.length === 0 && !isLoading && (
        <div className="bg-white rounded-lg p-3">
          <div className="text-center">
            <Package className="h-5 w-5 text-gray-400 mb-2" />
            <h3 className="text-sm font-medium text-gray-900 mb-2">No items found</h3>
            <p className="text-gray-500 mb-2">
              {searchTerm || filterCategory !== 'all' || filterType !== 'all' || filterStatus !== 'all'
                ? 'Try adjusting your search or filters'
                : 'Get started by creating your first item'
              }
            </p>
            {!searchTerm && filterCategory === 'all' && filterType === 'all' && filterStatus === 'all' && (
              <Button
                onClick={handleCreateItem}
              >
                <Plus />
                Add Item
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Modal */}
      {isModalOpen && <ItemModal />}
    </div>
  );
};

export default ItemMaster;