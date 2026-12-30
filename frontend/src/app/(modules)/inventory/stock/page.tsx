'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Edit, Package, AlertTriangle, TrendingUp, TrendingDown } from 'lucide-react';
import {
  ViewStockDetailsModal, AddStockItemModal, EditStockItemModal, QuickAdjustmentModal,
  StockItem as ModalStockItem, AddStockItemData, QuickAdjustmentData
} from '@/components/inventory/InventoryStockModals';
import { inventoryService } from '@/services/InventoryService';
import { addStockItem, loadStockItem, quickAdjustStock, updateStockItem } from '@/components/inventory/stock-item';
import { exportToCsv } from '@/lib/export';
import { dateText } from '@/lib/date-text';
import { compactMoney, currencySign } from '@/lib/currency';

interface StockItem {
  id: string;
  itemId: string;
  itemCode: string;
  itemName: string;
  category: string;
  currentStock: number;
  unit: string;
  reorderLevel: number;
  maxLevel: number;
  location: string;
  lastUpdated: string;
  status: 'in_stock' | 'low_stock' | 'out_of_stock' | 'overstock';
  unitCost: number;
  totalValue: number;
}

const statusColors = {
  in_stock: 'bg-green-100 text-green-700',
  low_stock: 'bg-yellow-100 text-yellow-700',
  out_of_stock: 'bg-red-100 text-red-700',
  overstock: 'bg-blue-100 text-blue-700',
};

const statusLabels = {
  in_stock: 'In Stock',
  low_stock: 'Low Stock',
  out_of_stock: 'Out of Stock',
  overstock: 'Overstock',
};

export default function StockPage() {
  const router = useRouter();
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Modal states
  const [isViewDetailsOpen, setIsViewDetailsOpen] = useState(false);
  const [isAddItemOpen, setIsAddItemOpen] = useState(false);
  const [isEditItemOpen, setIsEditItemOpen] = useState(false);
  const [isQuickAdjustOpen, setIsQuickAdjustOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<StockItem | null>(null);
  /** The item master record behind the selected row, for the dialogs. */
  const [dialogItem, setDialogItem] = useState<ModalStockItem | null>(null);
  const [balances, setBalances] = useState<any[]>([]);

  useEffect(() => {
    fetchStockData();
  }, []);

  const fetchStockData = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const balances = await inventoryService.getStockBalances();
      setBalances(balances);
      const mappedItems: StockItem[] = balances.map((balance) => {
        let status: StockItem['status'] = 'in_stock';
        if (balance.availableQuantity <= 0) status = 'out_of_stock';
        else if (balance.belowReorderLevel) status = 'low_stock';
        // Overstock logic would need maxLevel from somewhere, assuming derived or default for now

        return {
          id: balance.id,
          itemId: balance.itemId,
          itemCode: balance.itemCode,
          itemName: balance.itemName,
          category: balance.itemCategory || '',
          currentStock: balance.availableQuantity,
          unit: balance.uom,
          reorderLevel: balance.reorderLevel,
          maxLevel: 0, // Placeholder
          location: balance.locationName || balance.warehouseName,
          lastUpdated: balance.lastUpdated ? String(balance.lastUpdated).slice(0, 10) : '',
          status,
          unitCost: balance.availableQuantity > 0 ? balance.stockValue / balance.availableQuantity : 0,
          totalValue: balance.stockValue,
        };
      });
      setStockItems(mappedItems);
    } catch (error) {
      console.error('Failed to fetch stock data:', error);
      setLoadError(error instanceof Error ? error.message : 'Failed to load stock balances');
      setStockItems([]);
    } finally {
      setLoading(false);
    }
  };

  const filteredItems = stockItems.filter((item) => {
    const matchesSearch =
      (item.itemName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.itemCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.location ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
    const matchesCategory = categoryFilter === 'all' || item.category === categoryFilter;
    return matchesSearch && matchesStatus && matchesCategory;
  });


  const stats = {
    totalItems: stockItems.length,
    totalValue: stockItems.reduce((sum, item) => sum + (Number(item.totalValue) || 0), 0),
    lowStock: stockItems.filter((item) => item.status === 'low_stock').length,
    outOfStock: stockItems.filter((item) => item.status === 'out_of_stock').length,
  };

  const categories = Array.from(new Set(stockItems.map((item) => item.category)));

  // Handler functions
  const openDialog = async (item: StockItem, open: (value: boolean) => void) => {
    setActionError(null);
    setSelectedItem(item);
    try {
      setDialogItem(await loadStockItem(item.itemId, balances));
      open(true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : `Could not open ${item.itemCode}`);
    }
  };

  const handleViewItem = (item: StockItem) => openDialog(item, setIsViewDetailsOpen);

  const handleAddItem = () => {
    setIsAddItemOpen(true);
  };

  const handleAddItemSubmit = async (data: AddStockItemData, isDraft = false) => {
    setIsSubmitting(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const result = await addStockItem({
        itemCode: data.itemCode,
        itemName: data.itemName,
        description: data.description,
        category: data.category,
        uom: data.uom,
        barcode: data.barcode,
        reorderLevel: data.reorderPoint,
        reorderQuantity: data.reorderQuantity,
        safetyStock: data.safetyStock,
        maxLevel: data.maxLevel,
        leadTimeDays: data.leadTime,
        minOrderQty: data.minOrderQty,
        costPrice: data.costPrice,
        sellingPrice: data.sellingPrice,
        valuationMethod: data.valuationMethod,
        enableSerial: data.enableSerial,
        enableBatch: data.enableBatch,
        trackExpiry: data.trackExpiry,
        supplier: data.supplier,
        initialQuantity: Number(data.initialQuantity) || 0,
        warehouseId: data.warehouse,
      });
      setIsAddItemOpen(false);
      setActionSuccess(
        [
          result.created ? `Item ${result.item.code} added to the item master.` : `Item ${result.item.code} already exists.`,
          result.entryNumber ? `Opening stock entry ${result.entryNumber} is a draft: submit and post it from Movements.` : '',
        ].filter(Boolean).join(' '),
      );
      await fetchStockData(); // Refresh data
    } catch (err) {
      console.error('Failed to create stock item', err);
      setActionError(err instanceof Error ? err.message : 'Failed to add stock item.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEditItem = (item: StockItem) => openDialog(item, setIsEditItemOpen);

  const handleEditItemSubmit = async (data: Partial<AddStockItemData>) => {
    setIsSubmitting(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      if (selectedItem) await updateStockItem(selectedItem.itemId, data);
      setIsEditItemOpen(false);
      setActionSuccess('Stock item updated successfully.');
      await fetchStockData(); // Refresh data
    } catch (err) {
      console.error('Failed to update stock item', err);
      setActionError(err instanceof Error ? err.message : 'Failed to update stock item.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickAdjust = (item: StockItem) =>
    openDialog(item, setIsQuickAdjustOpen).then(() =>
      // The dialog counts the row it was opened from: one item in one warehouse.
      setDialogItem((d) => (d ? { ...d, currentQuantity: item.currentStock } : d)),
    );

  const handleQuickAdjustSubmit = async (data: QuickAdjustmentData) => {
    setIsSubmitting(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      if (!selectedItem) return;
      const balance = balances.find((b) => b.id === selectedItem.id);
      const number = await quickAdjustStock(balance, selectedItem.currentStock, data);
      setIsQuickAdjustOpen(false);
      setActionSuccess(`Adjustment ${number} saved as a draft. Stock changes once it is approved and posted under Adjustments.`);
      await fetchStockData(); // Refresh data
    } catch (err) {
      console.error('Failed to adjust stock', err);
      setActionError(err instanceof Error ? err.message : 'Failed to adjust stock.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Downloads the rows on screen (search and filters applied) as CSV.
  const handleExport = () => {
    exportToCsv('stock', filteredItems as unknown as Record<string, unknown>[]);
  };

  // Convert page StockItem to modal StockItem format
  if (loading) {
    return <div className="p-3 text-center">Loading stock data...</div>;
  }

  return (
    <div className="p-3">
      {loadError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}
      {actionError && (
        <div className="mb-2 flex items-center justify-between rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <span>{actionError}</span>
          <button onClick={() => setActionError(null)} className="text-red-500 hover:text-red-700">×</button>
        </div>
      )}
      {actionSuccess && (
        <div className="mb-2 flex items-center justify-between rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
          <span>{actionSuccess}</span>
          <button onClick={() => setActionSuccess(null)} className="text-green-500 hover:text-green-700">×</button>
        </div>
      )}
      {isSubmitting && (
        <div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          Saving…
        </div>
      )}
      {/* Stats */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Items</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalItems}</p>
              </div>
              <Package className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Value</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">
                  {compactMoney(Number(stats.totalValue) || 0)}
                </p>
              </div>
              <TrendingUp className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Low Stock</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.lowStock}</p>
              </div>
              <AlertTriangle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Out of Stock</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.outOfStock}</p>
              </div>
              <TrendingDown className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={handleAddItem}
          className="flex-shrink-0"
        >
          <Plus />
          <span>Add Stock</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by item name, code, or location..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Status</option>
          <option value="in_stock">In Stock</option>
          <option value="low_stock">Low Stock</option>
          <option value="out_of_stock">Out of Stock</option>
          <option value="overstock">Overstock</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <DataGrid search={false}>
          <thead>
            <tr>
              <th>Item Code</th>
              <th>Item Name</th>
              <th>Category</th>
              <th>Stock</th>
              <th>Levels</th>
              <th>Location</th>
              <th>Value</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredItems.map((item) => (
              <tr
                key={item.id}
                className="cursor-pointer"
                onClick={() => handleViewItem(item)}
              >
                <td className="font-medium text-gray-900">{item.itemCode}</td>
                <td>
                  <div className="font-medium text-gray-900">{item.itemName}</div>
                  {item.lastUpdated && <div className="text-gray-500">Updated: {dateText(item.lastUpdated)}</div>}
                </td>
                <td>{item.category}</td>
                <td>
                  <div className="font-semibold text-gray-900">
                    {item.currentStock} {item.unit}
                  </div>
                  <div className="text-xs text-gray-500">{currencySign()}{Number(item.unitCost ?? 0).toFixed(2)}/{item.unit}</div>
                </td>
                <td>
                  <div className="text-gray-700">Min: {item.reorderLevel || '—'}</div>
                  <div className="text-gray-700">Max: {item.maxLevel || '—'}</div>
                </td>
                <td className="font-mono text-gray-600">{item.location}</td>
                <td className="font-semibold text-green-700">{currencySign()}{(item.totalValue ?? 0).toLocaleString()}</td>
                <td>
                  <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[item.status]}`}>
                    {statusLabels[item.status]}
                  </span>
                </td>
                <td>
                  <div className="flex items-center space-x-1">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEditItem(item);
                      }}
                    >
                      <Edit />
                      <span>Edit</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleQuickAdjust(item);
                      }}
                    >
                      <TrendingUp />
                      <span>Adjust</span>
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>

        {/* Pagination */}
      </div>

      {/* Modals */}
      <ViewStockDetailsModal
        isOpen={isViewDetailsOpen}
        onClose={() => setIsViewDetailsOpen(false)}
        item={dialogItem}
        onEdit={() => {
          setIsViewDetailsOpen(false);
          if (selectedItem) handleEditItem(selectedItem);
        }}
        onAdjust={() => {
          setIsViewDetailsOpen(false);
          if (selectedItem) handleQuickAdjust(selectedItem);
        }}
        onExport={handleExport}
      />

      <AddStockItemModal
        isOpen={isAddItemOpen}
        onClose={() => setIsAddItemOpen(false)}
        onSubmit={handleAddItemSubmit}
      />

      <EditStockItemModal
        isOpen={isEditItemOpen}
        onClose={() => setIsEditItemOpen(false)}
        onSave={handleEditItemSubmit}
        item={dialogItem}
      />

      <QuickAdjustmentModal
        isOpen={isQuickAdjustOpen}
        onClose={() => setIsQuickAdjustOpen(false)}
        onAdjust={handleQuickAdjustSubmit}
        item={dialogItem}
      />

    </div>
  );
}
