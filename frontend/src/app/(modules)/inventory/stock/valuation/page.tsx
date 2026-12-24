'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { inventoryService } from '@/services/InventoryService';
import {
  Banknote,
  TrendingUp,
  Package,
  BarChart3,
  Download,
  RefreshCw,
  AlertCircle,
  FileText,
} from 'lucide-react';
import {
  ValuationReportModal,
  ValuationReportData
} from '@/components/inventory/InventoryAnalyticsModals';
import { exportToCsv } from '@/lib/export';
import { compactMoney, currencySign, sharedCurrency } from '@/lib/currency';

interface CategoryValuation {
  category: string;
  items: number;
  quantity: number;
  fifoValue: number;
  lifoValue: number;
  wavgValue: number;
  percentOfTotal: number; currency?: string;
}

interface ValuationHistory {
  date: string;
  fifo: number;
  lifo: number;
  wavg: number;
}

export default function StockValuationPage() {
  const [reloadKey, setReloadKey] = useState(0);
  const [valuationMethod, setValuationMethod] = useState<'FIFO' | 'LIFO' | 'WAVG'>('FIFO');
  const [selectedPeriod, setSelectedPeriod] = useState('current');

  // Modal state
  const [isValuationModalOpen, setIsValuationModalOpen] = useState(false);
  const [valuationResult, setValuationResult] = useState<ValuationReportData | null>(null);

  const [categoryData, setCategoryData] = useState<CategoryValuation[]>([]);
  const [valuationHistory, setValuationHistory] = useState<ValuationHistory[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const res = await inventoryService.getValuationReport();
        const total = res?.totalValue ?? 0;
        if (Array.isArray(res?.byCategory)) {
          setCategoryData((res.byCategory ?? []).map((cat: any) => {
            const value = cat.value ?? cat.totalValue ?? 0;
            return {
              category: cat.category ?? cat.name ?? '',
              items: cat.items ?? cat.itemCount ?? 0,
              quantity: cat.quantity ?? cat.totalQuantity ?? 0,
              fifoValue: cat.fifoValue ?? value,
              lifoValue: cat.lifoValue ?? value,
              wavgValue: cat.wavgValue ?? value,
              percentOfTotal: cat.percentage ?? cat.percentOfTotal ?? (total > 0 ? Number(percentText(value, total, 1)) : 0), currency: cat.currency
            };
          }));
        }
      } catch { /* keep empty */ }
    })();
  }, [reloadKey]);

  const getCurrentValue = (category: CategoryValuation) => {
    switch (valuationMethod) {
      case 'FIFO':
        return category.fifoValue;
      case 'LIFO':
        return category.lifoValue;
      case 'WAVG':
        return category.wavgValue;
      default:
        return category.fifoValue;
    }
  };

  const totalValuation = categoryData.reduce((sum, cat) => sum + getCurrentValue(cat), 0);
  const totalItems = categoryData.reduce((sum, cat) => sum + (Number(cat.items) || 0), 0);
  const totalQuantity = categoryData.reduce((sum, cat) => sum + (Number(cat.quantity) || 0), 0);

  const varianceFromFIFO = ((totalValuation - categoryData.reduce((sum, cat) => sum + (Number(cat.fifoValue) || 0), 0)) / (totalValuation || 1) * 100).toFixed(2);

  // Handler function
  const handleValuationGenerate = async (config: any) => {
    try {
      const res = await inventoryService.getValuationReport(config?.warehouse, config?.reportDate);
      const total = res?.totalValue ?? totalValuation;
      const byCategory = Array.isArray(res?.byCategory)
        ? (res.byCategory ?? []).map((cat: any) => {
            const value = cat.value ?? cat.totalValue ?? 0;
            return {
              category: cat.category ?? cat.name ?? '',
              value,
              percentage: cat.percentage ?? cat.percentOfTotal ?? (total > 0 ? Number(percentText(value, total, 1)) : 0)
            };
          })
        : categoryData.map(cat => ({
            category: cat.category,
            value: getCurrentValue(cat),
            percentage: cat.percentOfTotal
          }));
      setValuationResult({
        reportDate: config?.reportDate,
        warehouse: config?.warehouse,
        valuationMethod: config?.valuationMethod,
        items: [],
        summary: {
          totalItems: res?.itemCount ?? totalItems,
          totalQuantity: totalQuantity,
          totalValue: total,
          byCategory
        }
      });
    } catch {
      /* keep existing result */
    }
    setIsValuationModalOpen(false);
  };

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Stock Valuation</span>
          </h1>
          <p className="text-gray-600 mt-1">Inventory valuation using different costing methods</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button
            onClick={() => setIsValuationModalOpen(true)}
          >
            <FileText />
            <span>Generate Report</span>
          </Button>
          <Button variant="outline" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw />
            <span>Refresh</span>
          </Button>
          <Button variant="outline" onClick={() => exportToCsv('stock-valuation', categoryData)}>
            <Download />
            <span>Export Report</span>
          </Button>
        </div>
      </div>

      {/* Valuation Method Selector */}
      <div className="bg-white rounded-lg p-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Valuation Method</h3>
            <p className="text-sm text-gray-600 mt-1">Select the inventory costing method to apply</p>
          </div>
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setValuationMethod('FIFO')}
              className={`px-3 py-2 rounded-lg font-medium transition-colors ${
                valuationMethod === 'FIFO'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              FIFO
            </button>
            <button
              onClick={() => setValuationMethod('LIFO')}
              className={`px-3 py-2 rounded-lg font-medium transition-colors ${
                valuationMethod === 'LIFO'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              LIFO
            </button>
            <button
              onClick={() => setValuationMethod('WAVG')}
              className={`px-3 py-2 rounded-lg font-medium transition-colors ${
                valuationMethod === 'WAVG'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Weighted Average
            </button>
          </div>
        </div>

        {/* Method Description */}
        <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
          <div className="flex items-start space-x-2">
            <AlertCircle className="w-4 h-4 text-blue-600 mt-0.5" />
            <div>
              {valuationMethod === 'FIFO' && (
                <>
                  <h4 className="font-semibold text-blue-900">First In, First Out (FIFO)</h4>
                  <p className="text-sm text-blue-700 mt-1">
                    Assumes oldest inventory is sold first. Generally results in lower COGS during inflationary periods.
                  </p>
                </>
              )}
              {valuationMethod === 'LIFO' && (
                <>
                  <h4 className="font-semibold text-blue-900">Last In, First Out (LIFO)</h4>
                  <p className="text-sm text-blue-700 mt-1">
                    Assumes newest inventory is sold first. Results in higher COGS during inflationary periods.
                  </p>
                </>
              )}
              {valuationMethod === 'WAVG' && (
                <>
                  <h4 className="font-semibold text-blue-900">Weighted Average Cost</h4>
                  <p className="text-sm text-blue-700 mt-1">
                    Calculates average cost of all units available for sale. Smooths out price fluctuations.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Banknote className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{compactMoney(totalValuation, sharedCurrency(categoryData))}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Inventory Value</div>
          <div className="text-xs text-gray-600 mt-1">Using {valuationMethod} Method</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Package className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalItems}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Items</div>
          <div className="text-xs text-gray-600 mt-1">{totalQuantity.toLocaleString()} Units</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{varianceFromFIFO}%</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Variance from FIFO</div>
          <div className="text-xs text-gray-600 mt-1">Method Comparison</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <BarChart3 className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{currencySign(sharedCurrency(categoryData))}{(totalValuation / (totalQuantity || 1)).toFixed(0)}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Avg. Unit Value</div>
          <div className="text-xs text-gray-600 mt-1">Across All Stock</div>
        </div>
      </div>

      {/* Category-wise Valuation Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">Category-wise Valuation</h3>
          <p className="text-sm text-gray-600 mt-1">Inventory value breakdown by category</p>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Category</th>
                <th>Items</th>
                <th>Quantity</th>
                <th>FIFO Value</th>
                <th>LIFO Value</th>
                <th>WAVG Value</th>
                <th>Current Value</th>
                <th>% of Total</th>
              </tr>
            </thead>
            <tbody>
              {categoryData.map((category, index) => (
                <tr key={index}>
                  <td className="font-medium text-gray-900">{category.category}</td>
                  <td className="text-gray-600">{category.items}</td>
                  <td className="text-gray-600">{(category.quantity ?? 0).toLocaleString()}</td>
                  <td className="text-gray-900">{currencySign(category.currency)}{(category.fifoValue ?? 0).toLocaleString()}</td>
                  <td className="text-gray-900">{currencySign(category.currency)}{(category.lifoValue ?? 0).toLocaleString()}</td>
                  <td className="text-gray-900">{currencySign(category.currency)}{(category.wavgValue ?? 0).toLocaleString()}</td>
                  <td>
                    <span className="font-semibold text-green-600">
                      {currencySign()}{getCurrentValue(category).toLocaleString()}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center">
                      <div className="w-full bg-gray-200 rounded-full h-2 mr-2">
                        <div
                          className="bg-blue-600 h-2 rounded-full"
                          style={{ width: `${category.percentOfTotal}%` }}
                        ></div>
                      </div>
                      <span className="text-gray-600">{category.percentOfTotal}%</span>
                    </div>
                  </td>
                </tr>
              ))}
              <tr className="bg-gray-50 font-semibold">
                <td className="text-gray-900">TOTAL</td>
                <td className="text-gray-900">{totalItems}</td>
                <td className="text-gray-900">{totalQuantity.toLocaleString()}</td>
                <td className="text-gray-900">
                  {currencySign(sharedCurrency(categoryData))}{categoryData.reduce((sum, cat) => sum + (Number(cat.fifoValue) || 0), 0).toLocaleString()}
                </td>
                <td className="text-gray-900">
                  {currencySign(sharedCurrency(categoryData))}{categoryData.reduce((sum, cat) => sum + (Number(cat.lifoValue) || 0), 0).toLocaleString()}
                </td>
                <td className="text-gray-900">
                  {currencySign(sharedCurrency(categoryData))}{categoryData.reduce((sum, cat) => sum + (Number(cat.wavgValue) || 0), 0).toLocaleString()}
                </td>
                <td className="font-semibold text-green-600">
                  {currencySign()}{totalValuation.toLocaleString()}
                </td>
                <td className="text-gray-900">100%</td>
              </tr>
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Valuation Trend */}
      <div className="bg-white rounded-lg p-3">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Valuation Trend</h3>
            <p className="text-sm text-gray-600 mt-1">Historical inventory valuation comparison</p>
          </div>
          <select
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="current">Current Month</option>
            <option value="quarter">Last Quarter</option>
            <option value="year">Last Year</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Date</th>
                <th>FIFO</th>
                <th>LIFO</th>
                <th>Weighted Avg</th>
                <th>Change</th>
              </tr>
            </thead>
            <tbody>
              {valuationHistory.map((record, index) => {
                const prevRecord = index > 0 ? valuationHistory[index - 1] : null;
                const change = prevRecord
                  ? ((record.fifo - prevRecord.fifo) / prevRecord.fifo * 100).toFixed(2)
                  : '0.00';
                const isPositive = parseFloat(change) >= 0;

                return (
                  <tr key={index}>
                    <td className="text-gray-900">{record.date}</td>
                    <td className="text-gray-900">{currencySign()}{(record.fifo ?? 0).toLocaleString()}</td>
                    <td className="text-gray-900">{currencySign()}{(record.lifo ?? 0).toLocaleString()}</td>
                    <td className="text-gray-900">{currencySign()}{(record.wavg ?? 0).toLocaleString()}</td>
                    <td>
                      <span className={`flex items-center space-x-1 ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
                        {isPositive ? <TrendingUp className="w-4 h-4" /> : <TrendingUp className="w-4 h-4 rotate-180" />}
                        <span>{Math.abs(parseFloat(change))}%</span>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Method Comparison Summary */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <h4 className="font-semibold text-gray-900">FIFO Total</h4>
            <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">First In First Out</span>
          </div>
          <div className="text-xl font-semibold text-gray-900">
            {currencySign(sharedCurrency(categoryData))}{categoryData.reduce((sum, cat) => sum + (Number(cat.fifoValue) || 0), 0).toLocaleString()}
          </div>
          <div className="text-sm text-gray-600 mt-2">Highest valuation method</div>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <h4 className="font-semibold text-gray-900">LIFO Total</h4>
            <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">Last In First Out</span>
          </div>
          <div className="text-xl font-semibold text-gray-900">
            {currencySign(sharedCurrency(categoryData))}{categoryData.reduce((sum, cat) => sum + (Number(cat.lifoValue) || 0), 0).toLocaleString()}
          </div>
          <div className="text-sm text-gray-600 mt-2">Lowest valuation method</div>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <h4 className="font-semibold text-gray-900">WAVG Total</h4>
            <span className="text-xs text-gray-500 bg-gray-100 px-2 py-1 rounded">Weighted Average</span>
          </div>
          <div className="text-xl font-semibold text-gray-900">
            {currencySign(sharedCurrency(categoryData))}{categoryData.reduce((sum, cat) => sum + (Number(cat.wavgValue) || 0), 0).toLocaleString()}
          </div>
          <div className="text-sm text-gray-600 mt-2">Middle valuation method</div>
        </div>
      </div>

      {/* Valuation Modal */}
      <ValuationReportModal
        isOpen={isValuationModalOpen}
        onClose={() => setIsValuationModalOpen(false)}
        onGenerate={handleValuationGenerate}
      />
    </div>
  );
}
