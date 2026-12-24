'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Calendar,
  Download,
  ArrowUpRight,
  ArrowDownRight,
  Percent,
  PieChart,
  RefreshCw,
} from 'lucide-react';
import {
  TurnoverAnalysisModal,
  ABCAnalysisModal,
  TurnoverAnalysisData,
  ABCAnalysisData
} from '@/components/inventory/InventoryAnalyticsModals';
import { inventoryService } from '@/services/InventoryService';
import { exportToCsv } from '@/lib/export';
import { currencySign } from '@/lib/currency';

interface ItemTurnover {
  itemCode: string;
  itemName: string;
  category: string;
  avgInventory: number;
  cogs: number;
  turnoverRatio: number;
  turnoverDays: number;
  trend: 'up' | 'down' | 'stable';
  salesValue: number; currency?: string;
}

export default function InventoryTurnoverPage() {
  const [selectedPeriod, setSelectedPeriod] = useState('this-year');
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Modal states
  const [isTurnoverModalOpen, setIsTurnoverModalOpen] = useState(false);
  const [isABCModalOpen, setIsABCModalOpen] = useState(false);
  const [turnoverResult, setTurnoverResult] = useState<TurnoverAnalysisData | null>(null);
  const [abcResult, setABCResult] = useState<ABCAnalysisData | null>(null);

  const [turnoverData, setTurnoverData] = useState<ItemTurnover[]>([]);

  // Map a raw turnover item from the API into the page's ItemTurnover shape.
  const mapTurnoverItem = (raw: any): ItemTurnover => {
    const ratio = Number(raw?.turnoverRatio) || 0;
    return {
      itemCode: raw?.itemCode ?? '',
      itemName: raw?.itemName ?? '',
      category: raw?.category ?? '',
      avgInventory: Number(raw?.value) || 0,
      cogs: Number(raw?.cogs) || 0,
      turnoverRatio: ratio,
      turnoverDays: Number(raw?.daysInStock) || (ratio > 0 ? Math.round(365 / ratio) : 0),
      trend: (raw?.trend as ItemTurnover['trend']) ?? 'stable',
      salesValue: Number(raw?.salesValue) || 0, currency: raw?.currency
    };
  };

  useEffect(() => {
    (async () => {
      try {
        const res = await inventoryService.getTurnover();
        const items: any[] = Array.isArray(res?.items) ? res.items : [];
        setTurnoverData(items.map(mapTurnoverItem));
      } catch (err) {
        console.error('Failed to load turnover analysis', err);
        setTurnoverData([]);
      }
    })();
  }, []);

  const getTurnoverColor = (ratio: number) => {
    if (ratio >= 8) return 'text-green-600 bg-green-50 border-green-200';
    if (ratio >= 4) return 'text-yellow-600 bg-yellow-50 border-yellow-200';
    return 'text-red-600 bg-red-50 border-red-200';
  };

  const getTurnoverLabel = (ratio: number) => {
    if (ratio >= 8) return 'Fast Moving';
    if (ratio >= 4) return 'Medium Moving';
    return 'Slow Moving';
  };

  const avgTurnoverRatio = (turnoverData.length ? turnoverData.reduce((sum, item) => sum + (Number(item.turnoverRatio) || 0), 0) / (turnoverData.length || 1) : 0).toFixed(1);
  const avgTurnoverDays = turnoverData.length ? Math.round(turnoverData.reduce((sum, item) => sum + (Number(item.turnoverDays) || 0), 0) / (turnoverData.length || 1)) : 0;
  const fastMovingCount = turnoverData.filter(item => item.turnoverRatio >= 8).length;
  const slowMovingCount = turnoverData.filter(item => item.turnoverRatio < 4).length;

  const filteredData = turnoverData.filter(item => {
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    return matchesCategory;
  });

  // Handler functions
  const handleTurnoverGenerate = async (config: any) => {
    try {
      const res = await inventoryService.getTurnover(config?.warehouse);
      const items: any[] = Array.isArray(res?.items) ? res.items : [];
      const mapped: ItemTurnover[] = items.map(mapTurnoverItem);
      setTurnoverData(mapped);

      const fastMoving = mapped.filter((i) => i.turnoverRatio >= 8).length;
      const slowMoving = mapped.filter((i) => i.turnoverRatio > 0 && i.turnoverRatio < 4).length;
      const nonMoving = mapped.filter((i) => i.turnoverRatio === 0).length;

      const classify = (ratio: number): TurnoverAnalysisData['items'][number]['classification'] => {
        if (ratio === 0) return 'non-moving';
        if (ratio >= 8) return 'fast-moving';
        if (ratio >= 4) return 'medium-moving';
        return 'slow-moving';
      };

      setTurnoverResult({
        period: config?.period,
        startDate: config?.startDate,
        endDate: config?.endDate,
        warehouse: config?.warehouse,
        category: config?.category,
        items: mapped.map((i) => ({
          itemCode: i.itemCode,
          itemName: i.itemName,
          category: i.category,
          avgInventory: i.avgInventory,
          costOfGoodsSold: i.cogs,
          turnoverRatio: i.turnoverRatio,
          daysInInventory: i.turnoverDays,
          classification: classify(i.turnoverRatio)
        })),
        summary: {
          avgTurnoverRatio: Number(res?.avgTurnoverRatio) || 0,
          fastMovingCount: fastMoving,
          slowMovingCount: slowMoving,
          nonMovingCount: nonMoving
        }
      });
      setIsTurnoverModalOpen(false);
    } catch (err) {
      console.error('Failed to generate turnover analysis', err);
    }
  };

  const handleABCGenerate = async (config: any) => {
    try {
      const res = await inventoryService.getABCAnalysis(config?.warehouse);
      const items: any[] = Array.isArray((res as any)?.items) ? (res as any).items : [];

      setABCResult({
        analysisDate: config?.analysisDate,
        warehouse: config?.warehouse,
        criteria: config?.criteria,
        items: items.map((i: any) => ({
          itemCode: i.itemCode,
          itemName: i.itemName,
          annualUsage: Number(i.annualUsage) || 0,
          unitCost: Number(i.unitCost) || 0,
          annualValue: Number(i.annualValue) || 0,
          cumulativeValue: Number(i.cumulativeValue) || 0,
          cumulativePercentage: Number(i.cumulativePercentage) || 0,
          classification: i.classification
        })),
        summary: {
          aClassCount: Number(res?.aClass?.count) || 0,
          bClassCount: Number(res?.bClass?.count) || 0,
          cClassCount: Number(res?.cClass?.count) || 0,
          aClassValue: Number(res?.aClass?.value) || 0,
          bClassValue: Number(res?.bClass?.value) || 0,
          cClassValue: Number(res?.cClass?.value) || 0
        }
      });
      setIsABCModalOpen(false);
    } catch (err) {
      console.error('Failed to generate ABC analysis', err);
    }
  };

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Inventory Turnover Analysis</span>
          </h1>
          <p className="text-gray-600 mt-1">Track inventory turnover ratios and stock rotation efficiency</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button
            onClick={() => setIsTurnoverModalOpen(true)}
          >
            <RefreshCw />
            <span>Generate Analysis</span>
          </Button>
          <Button
            variant="outline"
            onClick={() => setIsABCModalOpen(true)}
          >
            <PieChart />
            <span>ABC Analysis</span>
          </Button>
          <Button variant="outline" onClick={() => exportToCsv('inventory-turnover', filteredData)}>
            <Download />
            <span>Export Report</span>
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{avgTurnoverRatio}x</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Avg Turnover Ratio</div>
          <div className="text-xs text-gray-600 mt-1">Annual Average</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Calendar className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{avgTurnoverDays}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Avg Turnover Days</div>
          <div className="text-xs text-gray-600 mt-1">Days in Inventory</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <ArrowUpRight className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{fastMovingCount}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Fast Moving Items</div>
          <div className="text-xs text-gray-600 mt-1">Turnover ≥ 8x</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <ArrowDownRight className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{slowMovingCount}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Slow Moving Items</div>
          <div className="text-xs text-gray-600 mt-1">Turnover &lt; 4x</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="this-quarter">This Quarter</option>
            <option value="this-year">This Year</option>
            <option value="last-year">Last Year</option>
            <option value="ytd">Year to Date</option>
          </select>

          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Categories</option>
            <option value="Hydraulics">Hydraulics</option>
            <option value="Electronics">Electronics</option>
            <option value="Raw Materials">Raw Materials</option>
            <option value="Components">Components</option>
            <option value="Finished Goods">Finished Goods</option>
            <option value="Spares">Spares</option>
            <option value="Consumables">Consumables</option>
            <option value="Sub-Assembly">Sub-Assembly</option>
          </select>
        </div>
      </div>

      {/* Turnover Analysis Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">Item-wise Turnover Analysis</h3>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Item Details</th>
                <th>Category</th>
                <th>Avg Inventory</th>
                <th>COGS</th>
                <th>Turnover Ratio</th>
                <th>Turnover Days</th>
                <th>Classification</th>
                <th>Trend</th>
              </tr>
            </thead>
            <tbody>
              {filteredData.map((item, index) => (
                <tr key={index}>
                  <td>
                    <div className="font-medium text-gray-900">{item.itemCode}</div>
                    <div className="text-xs text-gray-500">{item.itemName}</div>
                  </td>
                  <td className="text-gray-600">
                    {item.category}
                  </td>
                  <td className="font-medium text-gray-900">
                    {currencySign(item.currency)}{(item.avgInventory ?? 0).toLocaleString()}
                  </td>
                  <td className="font-medium text-gray-900">
                    {currencySign(item.currency)}{(item.cogs ?? 0).toLocaleString()}
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Percent className="w-4 h-4 text-blue-500" />
                      <span className="text-base font-semibold text-blue-600">{Number(item.turnoverRatio ?? 0).toFixed(1)}x</span>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <span className="font-medium text-gray-900">{item.turnoverDays} days</span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getTurnoverColor(item.turnoverRatio)}`}>
                      {getTurnoverLabel(item.turnoverRatio)}
                    </span>
                  </td>
                  <td>
                    {item.trend === 'up' && (
                      <div className="flex items-center space-x-1 text-green-600">
                        <ArrowUpRight className="w-4 h-4" />
                        <span className="text-xs font-medium">Improving</span>
                      </div>
                    )}
                    {item.trend === 'down' && (
                      <div className="flex items-center space-x-1 text-red-600">
                        <ArrowDownRight className="w-4 h-4" />
                        <span className="text-xs font-medium">Declining</span>
                      </div>
                    )}
                    {item.trend === 'stable' && (
                      <span className="text-xs text-gray-500">Stable</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Formula Reference */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-blue-900 mb-2 flex items-center space-x-2">
          <span>Turnover Calculation Formula</span>
        </h3>
        <div className="space-y-2 text-sm text-blue-800">
          <p><strong>Inventory Turnover Ratio</strong> = Cost of Goods Sold (COGS) ÷ Average Inventory</p>
          <p><strong>Turnover Days</strong> = 365 ÷ Inventory Turnover Ratio</p>
          <p className="mt-3 text-blue-700">
            <strong>Interpretation:</strong> Higher turnover ratio indicates faster inventory movement and better efficiency. 
            Lower turnover days mean stock is sold/used quickly, reducing holding costs.
          </p>
        </div>
      </div>

      {/* Analytics Modals */}
      <TurnoverAnalysisModal
        isOpen={isTurnoverModalOpen}
        onClose={() => setIsTurnoverModalOpen(false)}
        onGenerate={handleTurnoverGenerate}
      />
      <ABCAnalysisModal
        isOpen={isABCModalOpen}
        onClose={() => setIsABCModalOpen(false)}
        onGenerate={handleABCGenerate}
      />
    </div>
  );
}
