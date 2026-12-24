'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { inventoryService } from '@/services/InventoryService';
import { Banknote, TrendingUp, Package, Warehouse, Download, Percent } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { compactMoney, currencySign, sharedCurrency } from '@/lib/currency';

interface CarryingCostItem {
  itemCode: string;
  itemName: string;
  category: string;
  avgInventoryValue: number;
  storageCost: number;
  capitalCost: number;
  insuranceCost: number;
  obsolescenceCost: number;
  totalCarryingCost: number;
  carryingCostRate: number;
  annualTurnover: number; currency?: string;
}

export default function CarryingCostPage() {
  const [selectedPeriod, setSelectedPeriod] = useState('this-year');
  const [selectedCategory, setSelectedCategory] = useState('all');

  const [costData, setCostData] = useState<CarryingCostItem[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const res = await inventoryService.getCarryingCost();
        const rawItems = Array.isArray(res?.items) ? res.items : [];
        const mapped: CarryingCostItem[] = rawItems.map((it: any) => {
          const avgInventoryValue = Number(it?.stockValue ?? 0);
          const storageCost = Number(it?.storageCost ?? 0);
          const capitalCost = Number(it?.capitalCost ?? 0);
          const totalCarryingCost = Number(it?.annualCarryingCost ?? 0);
          // Derive remaining components from the total (insurance + obsolescence)
          const remainder = Math.max(totalCarryingCost - storageCost - capitalCost, 0);
          const obsolescenceCost = Number(it?.obsolescenceRisk ?? remainder);
          const insuranceCost = Math.max(remainder - obsolescenceCost, 0);
          const carryingCostRate = avgInventoryValue > 0
            ? (totalCarryingCost / avgInventoryValue) * 100
            : 0;
          return {
            itemCode: it?.itemCode ?? '',
            itemName: it?.itemName ?? '',
            category: it?.category ?? '',
            avgInventoryValue,
            storageCost,
            capitalCost,
            insuranceCost,
            obsolescenceCost,
            totalCarryingCost,
            carryingCostRate,
            annualTurnover: Number(it?.annualTurnover ?? 0), currency: it?.currency,
          };
        });
        setCostData(mapped);
      } catch (err) {
        console.error('Failed to load carrying cost data', err);
      }
    })();
  }, []);

  const totalInventoryValue = costData.reduce((sum, item) => sum + (Number(item.avgInventoryValue) || 0), 0);
  const totalCarryingCost = costData.reduce((sum, item) => sum + (Number(item.totalCarryingCost) || 0), 0);
  const avgCarryingCostRate = totalInventoryValue > 0
    ? percentText(totalCarryingCost, totalInventoryValue, 1)
    : '0.0';
  const highestCostItem = costData.length > 0
    ? costData.reduce((max, item) => item.totalCarryingCost > max.totalCarryingCost ? item : max, costData[0])
    : { itemCode: '-', totalCarryingCost: 0 } as CarryingCostItem;

  const filteredData = costData.filter(item => {
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    return matchesCategory;
  });

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Inventory Carrying Cost Analysis</span>
          </h1>
          <p className="text-gray-600 mt-1">Analyze inventory holding costs and cost optimization opportunities</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button variant="outline" onClick={() => exportToCsv('carrying-cost', filteredData)}>
            <Download />
            <span>Export Report</span>
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Package className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{compactMoney(totalInventoryValue, sharedCurrency(costData))}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Inventory Value</div>
          <div className="text-xs text-gray-600 mt-1">Average Annual</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Banknote className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{compactMoney(totalCarryingCost, sharedCurrency(costData))}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Carrying Cost</div>
          <div className="text-xs text-gray-600 mt-1">Annual</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Percent className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{avgCarryingCostRate}%</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Avg Carrying Cost Rate</div>
          <div className="text-xs text-gray-600 mt-1">% of Inventory Value</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{compactMoney(Number(highestCostItem.totalCarryingCost) || 0, highestCostItem.currency)}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Highest Cost Item</div>
          <div className="text-xs text-gray-600 mt-1 truncate">{highestCostItem.itemCode}</div>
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
            <option value="Finished Goods">Finished Goods</option>
            <option value="Sub-Assembly">Sub-Assembly</option>
            <option value="Raw Materials">Raw Materials</option>
            <option value="Hydraulics">Hydraulics</option>
            <option value="Electronics">Electronics</option>
            <option value="Components">Components</option>
            <option value="Spares">Spares</option>
            <option value="Consumables">Consumables</option>
          </select>
        </div>
      </div>

      {/* Carrying Cost Analysis Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">Item-wise Carrying Cost Breakdown</h3>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Item Details</th>
                <th>Category</th>
                <th>Avg Inventory Value</th>
                <th>Storage Cost</th>
                <th>Capital Cost</th>
                <th>Insurance</th>
                <th>Obsolescence</th>
                <th>Total Cost</th>
                <th>Cost Rate</th>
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
                    {currencySign(item.currency)}{(item.avgInventoryValue ?? 0).toLocaleString()}
                  </td>
                  <td className="text-gray-700">
                    {currencySign(item.currency)}{(item.storageCost ?? 0).toLocaleString()}
                  </td>
                  <td className="text-gray-700">
                    {currencySign(item.currency)}{(item.capitalCost ?? 0).toLocaleString()}
                  </td>
                  <td className="text-gray-700">
                    {currencySign(item.currency)}{(item.insuranceCost ?? 0).toLocaleString()}
                  </td>
                  <td className="text-gray-700">
                    {currencySign(item.currency)}{(item.obsolescenceCost ?? 0).toLocaleString()}
                  </td>
                  <td className="font-semibold text-red-600">
                    {currencySign(item.currency)}{(item.totalCarryingCost ?? 0).toLocaleString()}
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Percent className="w-4 h-4 text-purple-500" />
                      <span className="font-semibold text-purple-600">{Number(item.carryingCostRate ?? 0).toFixed(1)}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-gray-50">
              <tr>
                <td colSpan={2} className="font-semibold text-gray-900">
                  Total
                </td>
                <td className="font-semibold text-gray-900">
                  {currencySign()}{totalInventoryValue.toLocaleString()}
                </td>
                <td className="font-semibold text-gray-900">
                  {currencySign(sharedCurrency(costData))}{costData.reduce((sum, item) => sum + (Number(item.storageCost) || 0), 0).toLocaleString()}
                </td>
                <td className="font-semibold text-gray-900">
                  {currencySign(sharedCurrency(costData))}{costData.reduce((sum, item) => sum + (Number(item.capitalCost) || 0), 0).toLocaleString()}
                </td>
                <td className="font-semibold text-gray-900">
                  {currencySign(sharedCurrency(costData))}{costData.reduce((sum, item) => sum + (Number(item.insuranceCost) || 0), 0).toLocaleString()}
                </td>
                <td className="font-semibold text-gray-900">
                  {currencySign(sharedCurrency(costData))}{costData.reduce((sum, item) => sum + (Number(item.obsolescenceCost) || 0), 0).toLocaleString()}
                </td>
                <td className="font-semibold text-red-600">
                  {currencySign()}{totalCarryingCost.toLocaleString()}
                </td>
                <td className="font-semibold text-purple-600">
                  {avgCarryingCostRate}%
                </td>
              </tr>
            </tfoot>
          </DataGrid>
        </div>
      </div>

      {/* Cost Components Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-gray-900">Storage Cost</h3>
            <Warehouse className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-semibold text-gray-900 mb-2">
            {currencySign(sharedCurrency(costData))}{costData.reduce((sum, item) => sum + (Number(item.storageCost) || 0), 0).toLocaleString()}
          </div>
          <div className="text-sm text-gray-600">Warehouse space, utilities, handling</div>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-gray-900">Capital Cost</h3>
            <Banknote className="w-4 h-4 text-green-600" />
          </div>
          <div className="text-xl font-semibold text-green-600 mb-2">
            {currencySign(sharedCurrency(costData))}{costData.reduce((sum, item) => sum + (Number(item.capitalCost) || 0), 0).toLocaleString()}
          </div>
          <div className="text-sm text-gray-600">Opportunity cost of tied-up capital</div>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-gray-900">Insurance Cost</h3>
            <Package className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-semibold text-gray-900 mb-2">
            {currencySign(sharedCurrency(costData))}{costData.reduce((sum, item) => sum + (Number(item.insuranceCost) || 0), 0).toLocaleString()}
          </div>
          <div className="text-sm text-gray-600">Coverage for inventory risks</div>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-gray-900">Obsolescence</h3>
            <TrendingUp className="w-4 h-4 text-orange-600" />
          </div>
          <div className="text-xl font-semibold text-orange-600 mb-2">
            {currencySign(sharedCurrency(costData))}{costData.reduce((sum, item) => sum + (Number(item.obsolescenceCost) || 0), 0).toLocaleString()}
          </div>
          <div className="text-sm text-gray-600">Depreciation, expiry, damage</div>
        </div>
      </div>

      {/* Formula Reference */}
      <div className="bg-green-50 border border-green-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-green-900 mb-2 flex items-center space-x-2">
          <span>Carrying Cost Calculation</span>
        </h3>
        <div className="space-y-2 text-sm text-green-800">
          <p><strong>Total Carrying Cost</strong> = Storage Cost + Capital Cost + Insurance + Obsolescence</p>
          <p><strong>Carrying Cost Rate</strong> = (Total Carrying Cost ÷ Average Inventory Value) × 100</p>
          <p className="mt-3 text-green-700">
            <strong>Industry Benchmark:</strong> Typical carrying costs range from 15-25% of inventory value annually. 
            Higher turnover items have lower carrying costs per unit sold.
          </p>
        </div>
      </div>
    </div>
  );
}
