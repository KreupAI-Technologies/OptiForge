'use client';

import React, { useState, useEffect } from 'react';
import {
  ArrowLeft,
  Search,
  IndianRupee,
  TrendingUp,
  TrendingDown,
  Edit,
  Eye,
  Package,
  Calendar,
  Tag,
  Plus
} from 'lucide-react';
import { salesConfigService } from '@/services/sales-config.service';
import apiClient from '@/lib/api-client';
import { exportToCsv } from '@/lib/export';
import RecordDialog, { Field } from '@/components/sales/RecordDialog';
import ViewDialog, { DetailRows } from '@/components/sales/ViewDialog';

const ITEM_FIELDS = (editing: boolean): Field[] => [
  { key: 'productCode', label: 'Product code', required: true, readOnly: editing, help: 'The item code quotations and orders use' },
  { key: 'productName', label: 'Product name', required: true },
  { key: 'category', label: 'Category' },
  { key: 'unit', label: 'Unit', placeholder: 'Nos' },
  { key: 'basePrice', label: 'Base (list) price ₹', type: 'number', min: 0 },
  { key: 'currentPrice', label: 'Current price ₹', type: 'number', required: true, min: 0.01 },
  { key: 'effectiveFrom', label: 'Effective from', type: 'date' },
  { key: 'moq', label: 'Minimum order qty', type: 'number', min: 0, step: 1 },
];

interface QuantityBreak {
  minQuantity: number;
  maxQuantity: number;
  discountPercentage: number;
  pricePerUnit?: number;
}

interface PriceListItem {
  id: string;
  productCode: string;
  productName: string;
  category: string;
  basePrice: number;
  currentPrice: number;
  unit: string;
  effectiveFrom: string;
  lastUpdated: string;
  priceChange: number;
  priceChangePercent: number;
  moq: number; // Minimum Order Quantity
  stock: number;
}

export default function PriceListsPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const [priceList, setPriceList] = useState<PriceListItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [dialog, setDialog] = useState<{ row?: PriceListItem } | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [viewing, setViewing] = useState<PriceListItem | null>(null);
  const [breaks, setBreaks] = useState<QuantityBreak[] | null>(null);
  const [breaksError, setBreaksError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const openView = async (p: PriceListItem) => {
    setViewing(p);
    setBreaks(null);
    setBreaksError(null);
    try {
      const res = await apiClient.get<QuantityBreak[]>(`/sales/orders/pricing/quantity-breaks/${encodeURIComponent(p.productCode || p.id)}`);
      setBreaks(Array.isArray(res.data) ? res.data : []);
    } catch (err: any) {
      setBreaksError(err?.response?.data?.message || err?.message || 'Could not load the quantity breaks');
    }
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const rows = await salesConfigService.getPriceListItems();
        const mapped: PriceListItem[] = (rows || []).map((r) => ({
          id: r.id,
          productCode: r.productCode || '',
          productName: r.productName,
          category: r.category || '',
          basePrice: Number(r.basePrice) || 0,
          currentPrice: Number(r.currentPrice) || 0,
          unit: r.unit || 'piece',
          effectiveFrom: r.effectiveFrom || '',
          lastUpdated: r.updatedAt || '',
          priceChange: Number(r.priceChange) || 0,
          priceChangePercent: Number(r.priceChangePercent) || 0,
          moq: Number(r.moq) || 0,
          stock: Number(r.stock) || 0,
        }));
        if (!cancelled) setPriceList(mapped);
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load price list');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [reloadKey]);

  const filteredProducts = priceList.filter(product => {
    const matchesSearch =
      (product.productCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (product.productName ?? '').toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCategory = selectedCategory === 'all' || product.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  const categories = Array.from(new Set(priceList.map(p => p.category)));
  const totalProducts = priceList.length;
  const priceIncreases = priceList.filter(p => p.priceChange > 0).length;
  const priceDecreases = priceList.filter(p => p.priceChange < 0).length;
  const avgPrice = priceList.length > 0 ? priceList.reduce((sum, p) => sum + (Number(p.currentPrice) || 0), 0) / (priceList.length || 1) : 0;

  return (
    <div className="w-full min-h-screen bg-gradient-to-br from-slate-50 via-indigo-50 to-purple-50 px-3 py-2">
      <div className="space-y-3">
        {/* Inline Header */}
        <div className="flex items-center gap-3 ml-auto justify-end">
          <button
            onClick={() =>
              exportToCsv(`price-list-${new Date().toISOString().slice(0, 10)}`, filteredProducts, [
                { key: 'productCode', label: 'Code' },
                { key: 'productName', label: 'Product' },
                { key: 'category', label: 'Category' },
                { key: 'unit', label: 'Unit' },
                { key: 'basePrice', label: 'Base price' },
                { key: 'currentPrice', label: 'Current price' },
                { key: 'priceChangePercent', label: 'Last change %' },
                { key: 'effectiveFrom', label: 'Effective from' },
                { key: 'moq', label: 'MOQ' },
              ])
            }
            disabled={filteredProducts.length === 0}
            className="px-4 py-2 text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 rounded-lg transition-colors disabled:opacity-50"
          >
            Export Price List
          </button>
          <button
            onClick={() => setDialog({})}
            className="px-4 py-2 text-gray-700 bg-white hover:bg-gray-50 border border-gray-200 rounded-lg transition-colors flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Add Product Price
          </button>
          <button onClick={() => setBulkOpen(true)} className="px-4 py-2 bg-gradient-to-r from-indigo-600 to-purple-600 text-white rounded-lg hover:from-indigo-700 hover:to-purple-700 transition-colors flex items-center gap-2">
            <TrendingUp className="w-4 h-4" />
            Update Prices
          </button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="bg-gradient-to-br from-indigo-500 to-purple-600 rounded-xl p-3 text-white shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-indigo-100 text-sm font-medium">Total Products</p>
                <p className="text-3xl font-bold mt-2">{totalProducts}</p>
                <p className="text-indigo-100 text-xs mt-1">In price list</p>
              </div>
              <div className="bg-white/20 p-3 rounded-lg">
                <Package className="w-8 h-8" />
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-br from-blue-500 to-cyan-600 rounded-xl p-3 text-white shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-blue-100 text-sm font-medium">Average Price</p>
                <p className="text-3xl font-bold mt-2">₹{(avgPrice / 1000).toFixed(1)}K</p>
                <p className="text-blue-100 text-xs mt-1">Across all products</p>
              </div>
              <div className="bg-white/20 p-3 rounded-lg">
                <IndianRupee className="w-8 h-8" />
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-br from-green-500 to-emerald-600 rounded-xl p-3 text-white shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-green-100 text-sm font-medium">Price Increases</p>
                <p className="text-3xl font-bold mt-2">{priceIncreases}</p>
                <p className="text-green-100 text-xs mt-1">Products</p>
              </div>
              <div className="bg-white/20 p-3 rounded-lg">
                <TrendingUp className="w-8 h-8" />
              </div>
            </div>
          </div>

          <div className="bg-gradient-to-br from-red-500 to-pink-600 rounded-xl p-3 text-white shadow-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-red-100 text-sm font-medium">Price Decreases</p>
                <p className="text-3xl font-bold mt-2">{priceDecreases}</p>
                <p className="text-red-100 text-xs mt-1">Products</p>
              </div>
              <div className="bg-white/20 p-3 rounded-lg">
                <TrendingDown className="w-8 h-8" />
              </div>
            </div>
          </div>
        </div>

        {/* Search and Filter */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <input
                type="text"
                placeholder="Search by product code or name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
              />
            </div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-transparent"
            >
              <option value="all">All Categories</option>
              {categories.map(category => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Price List Table */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white">
                <tr>
                  <th className="px-3 py-2 text-left text-sm font-semibold">Product Code</th>
                  <th className="px-3 py-2 text-left text-sm font-semibold">Product Name</th>
                  <th className="px-3 py-2 text-left text-sm font-semibold">Category</th>
                  <th className="px-3 py-2 text-right text-sm font-semibold">Base Price</th>
                  <th className="px-3 py-2 text-right text-sm font-semibold">Current Price</th>
                  <th className="px-3 py-2 text-center text-sm font-semibold">Change</th>
                  <th className="px-3 py-2 text-center text-sm font-semibold">MOQ</th>
                  <th className="px-3 py-2 text-center text-sm font-semibold">Stock</th>
                  <th className="px-3 py-2 text-center text-sm font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filteredProducts.map((product, index) => (
                  <tr key={product.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                    <td className="px-3 py-2">
                      <span className="font-mono text-sm font-medium text-gray-900">{product.productCode}</span>
                    </td>
                    <td className="px-3 py-2">
                      <div>
                        <p className="font-medium text-gray-900">{product.productName}</p>
                        <p className="text-xs text-gray-500">Unit: {product.unit}</p>
                      </div>
                    </td>
                    <td className="px-3 py-2">
                      <span className="px-2 py-1 bg-indigo-100 text-indigo-700 rounded text-xs font-medium">
                        {product.category}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <span className="text-gray-600">₹{(product.basePrice ?? 0).toLocaleString('en-IN')}</span>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <span className="font-semibold text-gray-900">₹{(product.currentPrice ?? 0).toLocaleString('en-IN')}</span>
                    </td>
                    <td className="px-3 py-2 text-center">
                      {product.priceChange !== 0 ? (
                        <div className="flex items-center justify-center gap-1">
                          {product.priceChange > 0 ? (
                            <>
                              <TrendingUp className="w-4 h-4 text-green-500" />
                              <span className="text-green-600 font-medium text-sm">
                                +{product.priceChangePercent}%
                              </span>
                            </>
                          ) : (
                            <>
                              <TrendingDown className="w-4 h-4 text-red-500" />
                              <span className="text-red-600 font-medium text-sm">
                                {product.priceChangePercent}%
                              </span>
                            </>
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-400 text-sm">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className="text-gray-700">{product.moq}</span>
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className={`font-medium ${product.stock < 100 ? 'text-red-600' : 'text-gray-700'}`}>
                        {product.stock}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => openView(product)} className="inline-flex items-center gap-1.5 px-3 py-2 hover:bg-gray-100 rounded-lg transition-colors text-sm">
                          <Eye className="w-4 h-4 text-gray-600" />
                          <span className="text-gray-700">View</span>
                        </button>
                        <button onClick={() => setDialog({ row: product })} className="inline-flex items-center gap-1.5 px-3 py-2 hover:bg-gray-100 rounded-lg transition-colors text-sm">
                          <Edit className="w-4 h-4 text-indigo-600" />
                          <span className="text-indigo-700">Edit</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {filteredProducts.length === 0 && (
          <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-12 text-center">
            <Package className="w-16 h-16 text-gray-400 mb-2" />
            <h3 className="text-lg font-semibold text-gray-900 mb-2">No Products Found</h3>
            <p className="text-gray-600">No products match your search criteria.</p>
          </div>
        )}
      </div>
      {dialog && (
        <RecordDialog
          title={dialog.row ? `Edit ${dialog.row.productName}` : 'New product price'}
          fields={ITEM_FIELDS(Boolean(dialog.row))}
          initial={dialog.row ?? { unit: 'Nos', effectiveFrom: new Date().toISOString().slice(0, 10) }}
          onClose={() => setDialog(null)}
          onSave={async (values) => {
            if (dialog.row) await salesConfigService.updatePriceListItem(dialog.row.id, values);
            else await salesConfigService.createPriceListItem({ ...values, status: 'active' });
            setDialog(null);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
      {bulkOpen && (
        <RecordDialog
          title="Update prices"
          subtitle="Moves the current price of every active product by a percentage"
          fields={[
            { key: 'percent', label: 'Change %', type: 'number', required: true, min: -99, max: 500, help: 'e.g. 5 to raise by 5%, -3 to lower by 3%' },
            { key: 'category', label: 'Category', type: 'select', options: categories.filter(Boolean).map((c) => ({ value: c, label: c })), help: 'Leave empty for all categories' },
            { key: 'effectiveFrom', label: 'Effective from', type: 'date', required: true },
          ]}
          initial={{ effectiveFrom: new Date().toISOString().slice(0, 10) }}
          submitLabel="Apply"
          onClose={() => setBulkOpen(false)}
          onSave={async (values) => {
            try {
              const res = await apiClient.post<{ updated: number }>('/sales/pricing/lists/bulk-update', values);
              setNotice(`${res.data.updated} prices updated`);
            } catch (err: any) {
              const m = err?.response?.data?.message;
              throw new Error(Array.isArray(m) ? m.join('; ') : m || err?.message || 'Could not update the prices');
            }
            setBulkOpen(false);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
      {notice && (
        <div className="fixed bottom-4 right-4 z-40 bg-green-600 text-white text-sm px-4 py-2 rounded-lg shadow-lg">
          {notice}
          <button onClick={() => setNotice(null)} className="ml-3 underline">OK</button>
        </div>
      )}
      {viewing && (
        <ViewDialog title={viewing.productName} subtitle={viewing.productCode} onClose={() => setViewing(null)}>
          <DetailRows
            rows={[
              ['Category', viewing.category],
              ['Unit', viewing.unit],
              ['Base price', `₹${(viewing.basePrice ?? 0).toLocaleString('en-IN')}`],
              ['Current price', `₹${(viewing.currentPrice ?? 0).toLocaleString('en-IN')}`],
              ['Last change', viewing.priceChange ? `${viewing.priceChange > 0 ? '+' : ''}₹${(viewing.priceChange ?? 0).toLocaleString('en-IN')} (${viewing.priceChangePercent}%)` : 'None'],
              ['Effective from', viewing.effectiveFrom ? String(viewing.effectiveFrom).slice(0, 10) : ''],
              ['Minimum order qty', viewing.moq || ''],
            ]}
          />
          <h3 className="font-semibold text-gray-900 mt-4 mb-2">Quantity breaks</h3>
          {breaksError ? (
            <p className="text-red-600">{breaksError}</p>
          ) : breaks === null ? (
            <p className="text-gray-500">Loading…</p>
          ) : breaks.length === 0 ? (
            <p className="text-gray-500">No volume discounts apply to this product.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500">
                  <th className="py-1">Quantity</th>
                  <th className="py-1 text-right">Discount</th>
                  <th className="py-1 text-right">Unit price</th>
                </tr>
              </thead>
              <tbody>
                {breaks.map((b, i) => (
                  <tr key={i} className="border-t">
                    <td className="py-1">{b.minQuantity}{b.maxQuantity && b.maxQuantity < 1e9 ? `–${b.maxQuantity}` : '+'}</td>
                    <td className="py-1 text-right">{b.discountPercentage}%</td>
                    <td className="py-1 text-right">{b.pricePerUnit !== undefined ? `₹${(b.pricePerUnit ?? 0).toLocaleString('en-IN')}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </ViewDialog>
      )}
    </div>
  );
}
