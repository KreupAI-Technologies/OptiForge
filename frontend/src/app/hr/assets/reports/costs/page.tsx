'use client';

import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import { exportToCsv } from '@/lib/export';
import { useState, useMemo, useEffect } from 'react';
import { Banknote, TrendingDown, TrendingUp } from 'lucide-react';
import { HrAssetsService } from '@/services/hr-assets.service';
import { compactMoney, currencySign } from '@/lib/currency';

interface CostSummary {
  category: string;
  purchaseCost: number;
  maintenanceCost: number;
  totalCost: number;
  monthlyAvg: number;
  trend: 'up' | 'down';
}

export default function Page() {
  const [selectedPeriod, setSelectedPeriod] = useState('monthly');
  const [reportData, setReportData] = useState<CostSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const rows = await HrAssetsService.getReportCosts();
        const mapped: CostSummary[] = rows.map((r) => ({
          category: r.category,
          purchaseCost: Number(r.purchaseCost),
          maintenanceCost: Number(r.maintenanceCost),
          totalCost: Number(r.totalCost),
          monthlyAvg: Number(r.monthlyAvg),
          trend: r.trend as CostSummary['trend'],
        }));
        if (!cancelled) setReportData(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load asset cost report');
          setReportData([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const stats = useMemo(() => {
    const totals = reportData.reduce((acc, item) => ({
      purchase: acc.purchase + item.purchaseCost,
      maintenance: acc.maintenance + item.maintenanceCost,
      total: acc.total + item.totalCost
    }), { purchase: 0, maintenance: 0, total: 0 });

    return {
      ...totals,
      monthlyAvg: reportData.reduce((sum, item) => sum + (Number(item.monthlyAvg) || 0), 0)
    };
  }, [reportData]);

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Asset Cost Report</h1>
        <p className="text-sm text-gray-600 mt-1">Overview of asset-related costs</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading asset cost report…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Purchase Cost</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(stats.purchase) || 0)}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Maintenance Cost</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(stats.maintenance) || 0)}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Total Cost</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(stats.total) || 0)}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Monthly Avg</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{currencySign()}{(stats.monthlyAvg ?? 0).toLocaleString('en-IN')}</p>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Period</label>
            <select value={selectedPeriod} onChange={(e) => setSelectedPeriod(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button
              type="button"
              onClick={() => exportToCsv('asset-cost-report.csv', reportData.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v !== null && typeof v === 'object' ? JSON.stringify(v) : v]))))}
              disabled={!reportData.length}
              className="w-full"
            >
              Export Report
            </Button>
          </div>
          <div className="flex items-end">
            <Button variant="outline" type="button" onClick={() => window.print()} className="w-full">
              Print Report
            </Button>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        {reportData.map((item, index) => (
          <div key={index} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 text-gray-400">
                  <Banknote className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">{item.category}</h3>
                  <p className="text-sm text-gray-600">Total Cost: {currencySign()}{(item.totalCost ?? 0).toLocaleString('en-IN')}</p>
                </div>
              </div>
              <div className="text-right">
                <div className="flex items-center gap-1 justify-end">
                  {item.trend === 'up' ? (
                    <TrendingUp className="h-4 w-4 text-red-600" />
                  ) : (
                    <TrendingDown className="h-4 w-4 text-green-600" />
                  )}
                  <span className={`text-sm font-semibold ${item.trend === 'up' ? 'text-red-600' : 'text-green-600'}`}>
                    {item.trend === 'up' ? 'Increasing' : 'Decreasing'}
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-2">
              <div className="bg-blue-50 rounded-lg p-3">
                <p className="text-xs text-blue-600 font-medium mb-1">Purchase Cost</p>
                <p className="text-base font-semibold text-blue-700">{compactMoney(Number(item.purchaseCost) || 0)}</p>
                <p className="text-xs text-blue-600 mt-1">{percentText(item.purchaseCost, item.totalCost, 1)}%</p>
              </div>
              <div className="bg-orange-50 rounded-lg p-3">
                <p className="text-xs text-orange-600 font-medium mb-1">Maintenance</p>
                <p className="text-base font-semibold text-orange-700">{currencySign()}{(item.maintenanceCost ?? 0).toLocaleString('en-IN')}</p>
                <p className="text-xs text-orange-600 mt-1">{percentText(item.maintenanceCost, item.totalCost, 1)}%</p>
              </div>
              <div className="bg-green-50 rounded-lg p-3">
                <p className="text-xs text-green-600 font-medium mb-1">Monthly Avg</p>
                <p className="text-base font-semibold text-green-700">{currencySign()}{(item.monthlyAvg ?? 0).toLocaleString('en-IN')}</p>
              </div>
            </div>

            <div className="mb-2">
              <div className="flex justify-between text-xs text-gray-600 mb-1">
                <span>Cost Breakdown</span>
                <span>Purchase vs Maintenance</span>
              </div>
              <div className="bg-gray-200 rounded-full h-3 overflow-hidden flex">
                <div
                  className="bg-blue-500"
                  style={{ width: `${(item.purchaseCost / (item.totalCost || 1)) * 100}%` }}
                  title={`Purchase: ${percentText(item.purchaseCost, item.totalCost, 1)}%`}
                ></div>
                <div
                  className="bg-orange-500"
                  style={{ width: `${(item.maintenanceCost / (item.totalCost || 1)) * 100}%` }}
                  title={`Maintenance: ${percentText(item.maintenanceCost, item.totalCost, 1)}%`}
                ></div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
