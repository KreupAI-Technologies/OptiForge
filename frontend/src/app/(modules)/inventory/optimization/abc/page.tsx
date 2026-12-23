'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { exportToCsv } from '@/lib/export';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, BarChart3, Download, RefreshCw, TrendingUp, Package, DollarSign, Percent } from 'lucide-react';
import { inventoryService } from '@/services/InventoryService';

interface ABCItem {
  id: string;
  itemCode: string;
  itemName: string;
  category: string;
  annualUsageQty: number;
  unitCost: number;
  annualUsageValue: number;
  percentOfTotal: number;
  cumulativePercent: number;
  abcClass: 'A' | 'B' | 'C';
  uom: string;
  turnoverRate: number;
  currentStock: number;
  recommendedPolicy: string;
}

export default function ABCAnalysisPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterClass, setFilterClass] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');

  // Per-class summary from GET /inventory/stock-balances/abc-analysis.
  // The endpoint returns aggregate buckets (count/value/percentage) rather than
  // per-item rows, so the summary cards/chart are driven from this while the
  // item table is populated only when item-level rows are available.
  const [abcItems, setAbcItems] = useState<ABCItem[]>([]);
  const [classSummary, setClassSummary] = useState<Record<'A' | 'B' | 'C', { count: number; value: number; percent: number }>>({
    A: { count: 0, value: 0, percent: 0 },
    B: { count: 0, value: 0, percent: 0 },
    C: { count: 0, value: 0, percent: 0 },
  });
  const [isLoading, setIsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const res = (await inventoryService.getABCAnalysis()) as any;
        const summary = {
          A: { count: Number(res?.aClass?.count ?? 0), value: Number(res?.aClass?.value ?? 0), percent: Number(res?.aClass?.percentage ?? 0) },
          B: { count: Number(res?.bClass?.count ?? 0), value: Number(res?.bClass?.value ?? 0), percent: Number(res?.bClass?.percentage ?? 0) },
          C: { count: Number(res?.cClass?.count ?? 0), value: Number(res?.cClass?.value ?? 0), percent: Number(res?.cClass?.percentage ?? 0) },
        };
        // If the endpoint provides item rows, map them; otherwise keep table empty.
        const rawItems: any[] = Array.isArray(res?.items) ? res.items : [];
        const mapped: ABCItem[] = rawItems.map((it: any, i: number) => ({
          id: String(it.id ?? it.itemId ?? i),
          itemCode: it.itemCode ?? '',
          itemName: it.itemName ?? '',
          category: it.category ?? it.itemCategory ?? '',
          annualUsageQty: Number(it.annualUsageQty ?? it.usageQuantity ?? 0),
          unitCost: Number(it.unitCost ?? 0),
          annualUsageValue: Number(it.annualUsageValue ?? it.usageValue ?? 0),
          percentOfTotal: Number(it.percentOfTotal ?? 0),
          cumulativePercent: Number(it.cumulativePercent ?? 0),
          abcClass: (it.abcClass ?? it.class ?? 'C') as 'A' | 'B' | 'C',
          uom: it.uom ?? '',
          turnoverRate: Number(it.turnoverRate ?? 0),
          currentStock: Number(it.currentStock ?? 0),
          recommendedPolicy: it.recommendedPolicy ?? '',
        }));
        if (!cancelled) {
          setClassSummary(summary);
          setAbcItems(mapped);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load ABC analysis');
          setAbcItems([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const filteredItems = abcItems.filter(item => {
    const matchesSearch = (item.itemCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (item.itemName ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesClass = filterClass === 'all' || item.abcClass === filterClass;
    const matchesCategory = filterCategory === 'all' || item.category === filterCategory;
    return matchesSearch && matchesClass && matchesCategory;
  });

  const getClassColor = (abcClass: string) => {
    switch (abcClass) {
      case 'A': return 'bg-red-100 text-red-700 border-red-200';
      case 'B': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'C': return 'bg-green-100 text-green-700 border-green-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getTotalValue = () => {
    return classSummary.A.value + classSummary.B.value + classSummary.C.value;
  };

  const getClassStats = (abcClass: 'A' | 'B' | 'C') => {
    return classSummary[abcClass];
  };

  return (
    <div className="p-3">
      {loadError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}
      {isLoading && (
        <div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          Loading ABC analysis…
        </div>
      )}
      <div className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">ABC Analysis</h1>
            <p className="text-sm text-gray-500 mt-1">Classify inventory by value to prioritize management efforts</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setReloadKey((k) => k + 1)} disabled={isLoading}>
            <RefreshCw />
            <span>Recalculate</span>
          </Button>
          <Button onClick={() => exportToCsv('abc-analysis', filteredItems)}>
            <Download />
            <span>Export Report</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-sm font-medium text-gray-600">Class A Items</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{getClassStats('A').count}</p>
            </div>
            <BarChart3 className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xs text-gray-600">
            <p className="font-semibold">${(getClassStats('A').value / 1000).toFixed(1)}K value</p>
            <p>{getClassStats('A').percent.toFixed(1)}% of total " High control</p>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-sm font-medium text-gray-600">Class B Items</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{getClassStats('B').count}</p>
            </div>
            <Package className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xs text-gray-600">
            <p className="font-semibold">${(getClassStats('B').value / 1000).toFixed(1)}K value</p>
            <p>{getClassStats('B').percent.toFixed(1)}% of total " Moderate control</p>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-sm font-medium text-gray-600">Class C Items</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{getClassStats('C').count}</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xs text-gray-600">
            <p className="font-semibold">${(getClassStats('C').value / 1000).toFixed(1)}K value</p>
            <p>{getClassStats('C').percent.toFixed(1)}% of total " Simple control</p>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Value</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">${(getTotalValue() / 1000).toFixed(0)}K</p>
            </div>
            <DollarSign className="h-4 w-4 text-gray-400" />
          </div>
          <div className="text-xs text-gray-600">
            <p>Annual usage value</p>
            <p>{abcItems.length} total items analyzed</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">ABC Distribution Chart</h3>
        <div className="space-y-2">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-red-700">Class A (High Value)</span>
              <span className="text-sm font-semibold text-red-900">{getClassStats('A').percent.toFixed(1)}%</span>
            </div>
            <div className="w-full bg-red-100 rounded-full h-6">
              <div
                className="bg-red-600 h-6 rounded-full flex items-center justify-end pr-3"
                style={{ width: `${getClassStats('A').percent}%` }}
              >
                <span className="text-xs font-semibold text-white">${(getClassStats('A').value / 1000).toFixed(0)}K</span>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-yellow-700">Class B (Medium Value)</span>
              <span className="text-sm font-semibold text-yellow-900">{getClassStats('B').percent.toFixed(1)}%</span>
            </div>
            <div className="w-full bg-yellow-100 rounded-full h-6">
              <div
                className="bg-yellow-600 h-6 rounded-full flex items-center justify-end pr-3"
                style={{ width: `${getClassStats('B').percent}%` }}
              >
                <span className="text-xs font-semibold text-white">${(getClassStats('B').value / 1000).toFixed(0)}K</span>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-green-700">Class C (Low Value)</span>
              <span className="text-sm font-semibold text-green-900">{getClassStats('C').percent.toFixed(1)}%</span>
            </div>
            <div className="w-full bg-green-100 rounded-full h-6">
              <div
                className="bg-green-600 h-6 rounded-full flex items-center justify-end pr-3"
                style={{ width: `${getClassStats('C').percent}%` }}
              >
                <span className="text-xs font-semibold text-white">${(getClassStats('C').value / 1000).toFixed(0)}K</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by item code or name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <select
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Classes</option>
            <option value="A">Class A</option>
            <option value="B">Class B</option>
            <option value="C">Class C</option>
          </select>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Categories</option>
            <option value="Raw Material">Raw Material</option>
            <option value="Component">Component</option>
            <option value="Consumable">Consumable</option>
          </select>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Item</th>
                <th className="text-right">Annual Qty</th>
                <th className="text-right">Unit Cost</th>
                <th className="text-right">Annual Value</th>
                <th className="text-center">% of Total</th>
                <th className="text-center">Cumulative %</th>
                <th className="text-center">Turnover</th>
                <th className="text-center">Class</th>
                <th>Policy</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div className="font-semibold text-gray-900">{item.itemCode}</div>
                    <div className="text-xs text-gray-500">{item.itemName}</div>
                    <div className="text-xs text-gray-400 mt-1">{item.category}</div>
                  </td>
                  <td className="text-right">
                    <div className="font-semibold text-gray-900">
                      {(item.annualUsageQty ?? 0).toLocaleString()} {item.uom}
                    </div>
                  </td>
                  <td className="text-right">
                    <div className="font-semibold text-gray-900">${item.unitCost}</div>
                  </td>
                  <td className="text-right">
                    <div className="font-semibold text-blue-600">
                      ${(item.annualUsageValue ?? 0).toLocaleString()}
                    </div>
                  </td>
                  <td className="text-center">
                    <div className="font-semibold text-gray-900">{Number(item.percentOfTotal ?? 0).toFixed(1)}%</div>
                  </td>
                  <td className="text-center">
                    <div className="font-semibold text-purple-600">{Number(item.cumulativePercent ?? 0).toFixed(1)}%</div>
                  </td>
                  <td className="text-center">
                    <div className="font-semibold text-green-600">{Number(item.turnoverRate ?? 0).toFixed(1)}x</div>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-semibold border ${getClassColor(item.abcClass)}`}>
                      {item.abcClass}
                    </span>
                  </td>
                  <td>
                    <div className="text-xs text-gray-700">{item.recommendedPolicy}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {filteredItems.length === 0 && (
          <div className="text-center py-6">
            <p className="text-gray-500">No items found matching your criteria</p>
          </div>
        )}
      </div>

      <div className="mt-3 bg-blue-50 border border-blue-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-blue-900 mb-2">ABC Classification Guidelines:</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-sm text-blue-700">
          <div className="bg-white p-3 rounded border border-red-200">
            <h4 className="font-semibold text-red-700 mb-2">Class A (Top 20%)</h4>
            <ul className="space-y-1 list-disc list-inside text-xs">
              <li>~70-80% of annual value</li>
              <li>Daily monitoring required</li>
              <li>Tight inventory control</li>
              <li>Accurate demand forecasting</li>
              <li>Frequent review cycles</li>
              <li>JIT or low safety stock</li>
            </ul>
          </div>
          <div className="bg-white p-3 rounded border border-yellow-200">
            <h4 className="font-semibold text-yellow-700 mb-2">Class B (Next 30%)</h4>
            <ul className="space-y-1 list-disc list-inside text-xs">
              <li>~15-25% of annual value</li>
              <li>Weekly monitoring</li>
              <li>Moderate control levels</li>
              <li>Standard forecasting</li>
              <li>Periodic reviews</li>
              <li>Moderate safety stock</li>
            </ul>
          </div>
          <div className="bg-white p-3 rounded border border-green-200">
            <h4 className="font-semibold text-green-700 mb-2">Class C (Bottom 50%)</h4>
            <ul className="space-y-1 list-disc list-inside text-xs">
              <li>~5% of annual value</li>
              <li>Monthly or quarterly review</li>
              <li>Simple control methods</li>
              <li>Basic forecasting</li>
              <li>Bulk ordering acceptable</li>
              <li>Higher safety stock OK</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
