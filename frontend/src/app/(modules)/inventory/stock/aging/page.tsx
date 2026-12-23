'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { inventoryService } from '@/services/InventoryService';
import {
  Package,
  AlertCircle,
  TrendingDown,
  Search,
  Download,
  RefreshCw,
  Filter,
  BarChart3,
  Archive,
  DollarSign,
  Calendar,
  FileText,
} from 'lucide-react';
import {
  StockAgingModal,
  StockAgingData
} from '@/components/inventory/InventoryAnalyticsModals';
import { exportToCsv } from '@/lib/export';

interface AgingItem {
  id: number;
  itemCode: string;
  itemName: string;
  category: string;
  warehouse: string;
  quantity: number;
  uom: string;
  unitValue: number;
  totalValue: number;
  lastMovementDate: string;
  agingDays: number;
  agingBucket: '0-30' | '31-60' | '61-90' | '91-180' | '180+';
  movementVelocity: 'fast' | 'medium' | 'slow' | 'dead';
  recommendation: string;
}

export default function StockAgingPage() {
  const [reloadKey, setReloadKey] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBucket, setSelectedBucket] = useState('all');
  const [selectedVelocity, setSelectedVelocity] = useState('all');

  // Modal state
  const [isAgingModalOpen, setIsAgingModalOpen] = useState(false);
  const [agingResult, setAgingResult] = useState<StockAgingData | null>(null);

  const [agingItems, setAgingItems] = useState<AgingItem[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const res = await inventoryService.getAgingItems();
        if (res?.items) {
          setAgingItems((res.items ?? []).map((it: any, idx: number) => ({
            id: it.id ?? idx,
            itemCode: it.itemCode,
            itemName: it.itemName,
            category: it.category,
            warehouse: it.warehouse,
            quantity: it.quantity ?? 0,
            uom: it.uom ?? '',
            unitValue: it.unitValue ?? 0,
            totalValue: it.totalValue ?? 0,
            lastMovementDate: it.lastMovementDate ?? '',
            agingDays: it.agingDays ?? 0,
            agingBucket: it.agingBucket,
            movementVelocity: it.movementVelocity,
            recommendation: it.recommendation ?? ''
          })));
        }
      } catch { /* keep empty */ }
    })();
  }, [reloadKey]);

  const getVelocityColor = (velocity: string) => {
    switch (velocity) {
      case 'fast':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'medium':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      case 'slow':
        return 'text-orange-600 bg-orange-50 border-orange-200';
      case 'dead':
        return 'text-red-600 bg-red-50 border-red-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getBucketColor = (bucket: string) => {
    switch (bucket) {
      case '0-30':
        return 'text-green-600 bg-green-50';
      case '31-60':
        return 'text-blue-600 bg-blue-50';
      case '61-90':
        return 'text-yellow-600 bg-yellow-50';
      case '91-180':
        return 'text-orange-600 bg-orange-50';
      case '180+':
        return 'text-red-600 bg-red-50';
      default:
        return 'text-gray-600 bg-gray-50';
    }
  };

  const totalValue = agingItems.reduce((sum, item) => sum + (Number(item.totalValue) || 0), 0);
  const deadStockValue = agingItems
    .filter(item => item.movementVelocity === 'dead')
    .reduce((sum, item) => sum + (Number(item.totalValue) || 0), 0);
  const slowMovingValue = agingItems
    .filter(item => item.movementVelocity === 'slow')
    .reduce((sum, item) => sum + (Number(item.totalValue) || 0), 0);
  const over180DaysValue = agingItems
    .filter(item => item.agingBucket === '180+')
    .reduce((sum, item) => sum + (Number(item.totalValue) || 0), 0);

  const bucketDistribution = {
    '0-30': agingItems.filter(item => item.agingBucket === '0-30').length,
    '31-60': agingItems.filter(item => item.agingBucket === '31-60').length,
    '61-90': agingItems.filter(item => item.agingBucket === '61-90').length,
    '91-180': agingItems.filter(item => item.agingBucket === '91-180').length,
    '180+': agingItems.filter(item => item.agingBucket === '180+').length
  };

  const filteredItems = agingItems.filter(item => {
    const matchesSearch = (item.itemName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (item.itemCode ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesBucket = selectedBucket === 'all' || item.agingBucket === selectedBucket;
    const matchesVelocity = selectedVelocity === 'all' || item.movementVelocity === selectedVelocity;

    return matchesSearch && matchesBucket && matchesVelocity;
  });

  // Handler function
  const handleAgingGenerate = async (config: any) => {
    try {
      const res = await inventoryService.getAgingItems(config?.warehouse);
      if (res?.summary) {
        setAgingResult({
          reportDate: config?.reportDate,
          warehouse: config?.warehouse,
          items: res.items ?? [],
          summary: res.summary
        });
      } else {
        setAgingResult({
          reportDate: config?.reportDate,
          warehouse: config?.warehouse,
          items: [],
          summary: {
            totalValue: totalValue,
            bucket_0_30: { quantity: 0, value: 0, percentage: 0 },
            bucket_31_60: { quantity: 0, value: 0, percentage: 0 },
            bucket_61_90: { quantity: 0, value: 0, percentage: 0 },
            bucket_91_180: { quantity: 0, value: 0, percentage: 0 },
            bucket_180_plus: { quantity: 0, value: 0, percentage: 0 }
          }
        });
      }
    } catch {
      /* keep existing result */
    }
    setIsAgingModalOpen(false);
  };

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Stock Aging Analysis</span>
          </h1>
          <p className="text-gray-600 mt-1">Inventory aging and movement velocity tracking</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button
            onClick={() => setIsAgingModalOpen(true)}
          >
            <FileText />
            <span>Generate Analysis</span>
          </Button>
          <Button variant="outline" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw />
            <span>Refresh</span>
          </Button>
          <Button variant="outline" onClick={() => exportToCsv('stock-aging', filteredItems)}>
            <Download />
            <span>Export</span>
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Package className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">₹{(totalValue / 100000).toFixed(1)}L</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Aging Stock Value</div>
          <div className="text-xs text-gray-600 mt-1">{agingItems.length} Items</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Archive className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">₹{(deadStockValue / 100000).toFixed(1)}L</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Dead Stock Value</div>
          <div className="text-xs text-gray-600 mt-1">No Movement {'>'} 180 Days</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingDown className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">₹{(slowMovingValue / 100000).toFixed(1)}L</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Slow Moving</div>
          <div className="text-xs text-gray-600 mt-1">Requires Attention</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <AlertCircle className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">₹{(over180DaysValue / 100000).toFixed(1)}L</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Over 180 Days</div>
          <div className="text-xs text-gray-600 mt-1">Critical Action Needed</div>
        </div>
      </div>

      {/* Aging Buckets Distribution */}
      <div className="bg-white rounded-lg p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Aging Buckets Distribution</h3>
        <div className="grid grid-cols-5 gap-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="text-xl font-semibold text-gray-900">{bucketDistribution['0-30']}</div>
            <div className="text-sm text-gray-600 font-medium mt-1">0-30 Days</div>
            <div className="text-xs text-gray-600 mt-1">Fresh Stock</div>
          </div>
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="text-xl font-semibold text-gray-900">{bucketDistribution['31-60']}</div>
            <div className="text-sm text-gray-600 font-medium mt-1">31-60 Days</div>
            <div className="text-xs text-gray-600 mt-1">Normal</div>
          </div>
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="text-xl font-semibold text-gray-900">{bucketDistribution['61-90']}</div>
            <div className="text-sm text-gray-600 font-medium mt-1">61-90 Days</div>
            <div className="text-xs text-gray-600 mt-1">Watch List</div>
          </div>
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="text-xl font-semibold text-gray-900">{bucketDistribution['91-180']}</div>
            <div className="text-sm text-gray-600 font-medium mt-1">91-180 Days</div>
            <div className="text-xs text-gray-600 mt-1">Slow Moving</div>
          </div>
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="text-xl font-semibold text-gray-900">{bucketDistribution['180+']}</div>
            <div className="text-sm text-gray-600 font-medium mt-1">180+ Days</div>
            <div className="text-xs text-gray-600 mt-1">Dead Stock</div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search items..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <select
            value={selectedBucket}
            onChange={(e) => setSelectedBucket(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Aging Buckets</option>
            <option value="0-30">0-30 Days</option>
            <option value="31-60">31-60 Days</option>
            <option value="61-90">61-90 Days</option>
            <option value="91-180">91-180 Days</option>
            <option value="180+">180+ Days</option>
          </select>

          <select
            value={selectedVelocity}
            onChange={(e) => setSelectedVelocity(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Movement Velocity</option>
            <option value="fast">Fast Moving</option>
            <option value="medium">Medium Moving</option>
            <option value="slow">Slow Moving</option>
            <option value="dead">Dead Stock</option>
          </select>
        </div>
      </div>

      {/* Aging Items Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Item Code</th>
                <th>Item Name</th>
                <th>Category</th>
                <th>Quantity</th>
                <th>Total Value</th>
                <th>Last Movement</th>
                <th>Aging Days</th>
                <th>Aging Bucket</th>
                <th>Velocity</th>
                <th>Recommendation</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr key={item.id}>
                  <td className="font-medium text-gray-900">{item.itemCode}</td>
                  <td className="text-gray-900">{item.itemName}</td>
                  <td className="text-gray-600">{item.category}</td>
                  <td className="text-gray-900">
                    {item.quantity} {item.uom}
                  </td>
                  <td className="font-semibold text-gray-900">
                    ₹{(item.totalValue ?? 0).toLocaleString()}
                  </td>
                  <td className="text-gray-600">
                    <div className="flex items-center space-x-1">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <span>{item.lastMovementDate}</span>
                    </div>
                  </td>
                  <td>
                    <span className="font-semibold text-orange-600">{item.agingDays} days</span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getBucketColor(item.agingBucket)}`}>
                      {item.agingBucket} days
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getVelocityColor(item.movementVelocity)}`}>
                      <span className="capitalize">{item.movementVelocity}</span>
                    </span>
                  </td>
                  <td className="text-gray-700">{item.recommendation}</td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {filteredItems.length === 0 && (
          <div className="text-center py-6">
            <Package className="w-5 h-5 text-gray-400 mb-2" />
            <p className="text-gray-500">No aging items found matching your filters</p>
          </div>
        )}
      </div>

      {/* Action Recommendations */}
      <div className="bg-white rounded-lg p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Recommended Actions</h3>
        <div className="space-y-2">
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start space-x-3">
            <Archive className="w-4 h-4 text-red-600 mt-0.5" />
            <div>
              <h4 className="font-semibold text-red-900">Dead Stock (180+ days)</h4>
              <p className="text-sm text-red-700 mt-1">
                Consider liquidation, return to supplier, or scrapping for {bucketDistribution['180+']} items worth ₹{(over180DaysValue / 100000).toFixed(1)}L
              </p>
            </div>
          </div>

          <div className="bg-orange-50 border border-orange-200 rounded-lg p-3 flex items-start space-x-3">
            <TrendingDown className="w-4 h-4 text-orange-600 mt-0.5" />
            <div>
              <h4 className="font-semibold text-orange-900">Slow Moving Items (91-180 days)</h4>
              <p className="text-sm text-orange-700 mt-1">
                Review usage forecast and consider promotional offers for {bucketDistribution['91-180']} items
              </p>
            </div>
          </div>

          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 flex items-start space-x-3">
            <AlertCircle className="w-4 h-4 text-yellow-600 mt-0.5" />
            <div>
              <h4 className="font-semibold text-yellow-900">Watch List (61-90 days)</h4>
              <p className="text-sm text-yellow-700 mt-1">
                Monitor consumption patterns for {bucketDistribution['61-90']} items before they become slow-moving
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Stock Aging Modal */}
      <StockAgingModal
        isOpen={isAgingModalOpen}
        onClose={() => setIsAgingModalOpen(false)}
        onGenerate={handleAgingGenerate}
      />
    </div>
  );
}
