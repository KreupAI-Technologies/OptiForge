'use client';

import { listStart } from '@/lib/option-lists';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import {
  Search,
  Banknote,
  TrendingUp,
  TrendingDown,
  Edit,
  Eye,
  Package,
  Plus,
} from 'lucide-react';
import { salesConfigService } from '@/services/sales-config.service';
import apiClient from '@/lib/api-client';
import { exportToCsv } from '@/lib/export';
import RecordDialog, { Field } from '@/components/sales/RecordDialog';
import ViewDialog, { DetailRows } from '@/components/sales/ViewDialog';
import { compactMoney, currencySign } from '@/lib/currency';

const ITEM_FIELDS = (editing: boolean): Field[] => [
  { key: 'productCode', label: 'Product code', required: true, readOnly: editing, help: 'The item code quotations and orders use' },
  { key: 'productName', label: 'Product name', required: true },
  { key: 'category', label: 'Category' },
  { key: 'unit', label: 'Unit', placeholder: 'Nos' },
  { key: 'basePrice', label: `Base (list) price ${currencySign()}`, type: 'number', min: 0 },
  { key: 'currentPrice', label: `Current price ${currencySign()}`, type: 'number', required: true, min: 0.01 },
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
    <div className="p-3">
      <div className="space-y-2">
        {/* Inline Header */}
        <div className="flex items-center gap-3 ml-auto justify-end">
          <Button
            variant="outline"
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
          >
            Export Price List
          </Button>
          <Button
            variant="outline"
            onClick={() => setDialog({})}
          >
            <Plus />
            Add Product Price
          </Button>
          <Button onClick={() => setBulkOpen(true)}>
            <TrendingUp />
            Update Prices
          </Button>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm font-medium">Total Products</p>
                <p className="text-xl font-semibold mt-2">{totalProducts}</p>
                <p className="text-gray-600 text-xs mt-1">In price list</p>
              </div>
              <div className="flex-shrink-0 text-gray-400">
                <Package className="h-4 w-4" />
              </div>
            </div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm font-medium">Average Price</p>
                <p className="text-xl font-semibold mt-2">{compactMoney(avgPrice)}</p>
                <p className="text-gray-600 text-xs mt-1">Across all products</p>
              </div>
              <div className="flex-shrink-0 text-gray-400">
                <Banknote className="h-4 w-4" />
              </div>
            </div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm font-medium">Price Increases</p>
                <p className="text-xl font-semibold mt-2">{priceIncreases}</p>
                <p className="text-gray-600 text-xs mt-1">Products</p>
              </div>
              <div className="flex-shrink-0 text-gray-400">
                <TrendingUp className="h-4 w-4" />
              </div>
            </div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-600 text-sm font-medium">Price Decreases</p>
                <p className="text-xl font-semibold mt-2">{priceDecreases}</p>
                <p className="text-gray-600 text-xs mt-1">Products</p>
              </div>
              <div className="flex-shrink-0 text-gray-400">
                <TrendingDown className="h-4 w-4" />
              </div>
            </div>
          </div>
        </div>

        {/* Search and Filter */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
              <input
                type="text"
                placeholder="Search by product code or name..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Categories</option>
              {categories.map(category => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Price List Table */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <DataGrid search={false} emptyText={null}>
              <thead className="bg-primary-600 text-white">
                <tr>
                  <th>Product Code</th>
                  <th>Product Name</th>
                  <th>Category</th>
                  <th className="text-right">Base Price</th>
                  <th className="text-right">Current Price</th>
                  <th className="text-center">Change</th>
                  <th className="text-center">MOQ</th>
                  <th className="text-center">Stock</th>
                  <th className="text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((product, index) => (
                  <tr key={product.id} className={index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}>
                    <td>
                      <span className="font-mono font-medium text-gray-900">{product.productCode}</span>
                    </td>
                    <td>
                      <div>
                        <p className="font-medium text-gray-900">{product.productName}</p>
                        <p className="text-xs text-gray-500">Unit: {product.unit}</p>
                      </div>
                    </td>
                    <td>
                      <span className="px-2 py-1 bg-indigo-100 text-indigo-700 rounded text-xs font-medium">
                        {product.category}
                      </span>
                    </td>
                    <td className="text-right">
                      <span className="text-gray-600">{currencySign()}{(product.basePrice ?? 0).toLocaleString('en-IN')}</span>
                    </td>
                    <td className="text-right">
                      <span className="font-semibold text-gray-900">{currencySign()}{(product.currentPrice ?? 0).toLocaleString('en-IN')}</span>
                    </td>
                    <td className="text-center">
                      {product.priceChange !== 0 ? (
                        <div className="flex items-center justify-center gap-1">
                          {product.priceChange > 0 ? (
                            <>
                              <TrendingUp className="w-4 h-4 text-green-500" />
                              <span className="text-green-600 font-medium">
                                +{product.priceChangePercent}%
                              </span>
                            </>
                          ) : (
                            <>
                              <TrendingDown className="w-4 h-4 text-red-500" />
                              <span className="text-red-600 font-medium">
                                {product.priceChangePercent}%
                              </span>
                            </>
                          )}
                        </div>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="text-center">
                      <span className="text-gray-700">{product.moq}</span>
                    </td>
                    <td className="text-center">
                      <span className={`font-medium ${product.stock < 100 ? 'text-red-600' : 'text-gray-700'}`}>
                        {product.stock}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center justify-center gap-2">
                        <Button variant="ghost" size="sm" onClick={() => openView(product)}>
                          <Eye />
                          <span className="text-gray-700">View</span>
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setDialog({ row: product })}>
                          <Edit />
                          <span className="text-indigo-700">Edit</span>
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>

        {filteredProducts.length === 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-3 text-center">
            <Package className="w-5 h-5 text-gray-400 mb-2" />
            <h3 className="text-sm font-semibold text-gray-900 mb-2">No Products Found</h3>
            <p className="text-gray-600">No products match your search criteria.</p>
          </div>
        )}
      </div>
      {dialog && (
        <RecordDialog
          title={dialog.row ? `Edit ${dialog.row.productName}` : 'New product price'}
          fields={ITEM_FIELDS(Boolean(dialog.row))}
          initial={dialog.row ?? { unit: listStart('units'), effectiveFrom: new Date().toISOString().slice(0, 10) }}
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
        <div className="fixed bottom-4 right-4 z-40 bg-green-600 text-white text-sm px-3 py-2 rounded-lg shadow-xl">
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
              ['Base price', `${currencySign()}${(viewing.basePrice ?? 0).toLocaleString('en-IN')}`],
              ['Current price', `${currencySign()}${(viewing.currentPrice ?? 0).toLocaleString('en-IN')}`],
              ['Last change', viewing.priceChange ? `${viewing.priceChange > 0 ? '+' : ''}${currencySign()}${(viewing.priceChange ?? 0).toLocaleString('en-IN')} (${viewing.priceChangePercent}%)` : 'None'],
              ['Effective from', viewing.effectiveFrom ? String(viewing.effectiveFrom).slice(0, 10) : ''],
              ['Minimum order qty', viewing.moq || ''],
            ]}
          />
          <h3 className="font-semibold text-gray-900 mt-3 mb-2">Quantity breaks</h3>
          {breaksError ? (
            <p className="text-red-600">{breaksError}</p>
          ) : breaks === null ? (
            <p className="text-gray-500">Loading…</p>
          ) : breaks.length === 0 ? (
            <p className="text-gray-500">No volume discounts apply to this product.</p>
          ) : (
            <DataGrid search={false} emptyText={null}>
              <thead>
                <tr className="text-gray-500">
                  <th>Quantity</th>
                  <th className="text-right">Discount</th>
                  <th className="text-right">Unit price</th>
                </tr>
              </thead>
              <tbody>
                {breaks.map((b, i) => (
                  <tr key={i} className="border-t">
                    <td>{b.minQuantity}{b.maxQuantity && b.maxQuantity < 1e9 ? `–${b.maxQuantity}` : '+'}</td>
                    <td className="text-right">{b.discountPercentage}%</td>
                    <td className="text-right">{b.pricePerUnit !== undefined ? `${currencySign()}${(b.pricePerUnit ?? 0).toLocaleString('en-IN')}` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          )}
        </ViewDialog>
      )}
    </div>
  );
}
