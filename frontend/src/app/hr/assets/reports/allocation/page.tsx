'use client';

import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import { exportToCsv } from '@/lib/export';
import { useState, useMemo, useEffect } from 'react';
import { TrendingUp, Package } from 'lucide-react';
import { HrAssetsService } from '@/services/hr-assets.service';

interface AllocationSummary {
  category: string;
  total: number;
  allocated: number;
  available: number;
  maintenance: number;
  utilization: number;
}

export default function Page() {
  const [selectedLocation, setSelectedLocation] = useState('all');
  const [reportData, setReportData] = useState<AllocationSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const rows = await HrAssetsService.getReportAllocation();
        const mapped: AllocationSummary[] = rows.map((r) => ({
          category: r.category,
          total: Number(r.total),
          allocated: Number(r.allocated),
          available: Number(r.available),
          maintenance: Number(r.maintenance),
          utilization: Number(r.utilization),
        }));
        if (!cancelled) setReportData(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load asset allocation report');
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
      total: acc.total + item.total,
      allocated: acc.allocated + item.allocated,
      available: acc.available + item.available,
      maintenance: acc.maintenance + item.maintenance
    }), { total: 0, allocated: 0, available: 0, maintenance: 0 });

    return {
      ...totals,
      utilizationRate: percentText(totals.allocated, totals.total, 1)
    };
  }, [reportData]);

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Asset Allocation Report</h1>
        <p className="text-sm text-gray-600 mt-1">Overview of asset allocation across categories</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading asset allocation report…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Total Assets</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.total}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Allocated</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.allocated}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Available</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.available}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Utilization</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.utilizationRate}%</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
            <select value={selectedLocation} onChange={(e) => setSelectedLocation(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="all">All Locations</option>
              <option value="mumbai">Mumbai Office</option>
              <option value="delhi">Delhi Office</option>
              <option value="bangalore">Bangalore Office</option>
              <option value="pune">Pune Office</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button
              type="button"
              onClick={() => exportToCsv('asset-allocation-report.csv', reportData.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v !== null && typeof v === 'object' ? JSON.stringify(v) : v]))))}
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
                  <Package className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">{item.category}</h3>
                  <p className="text-sm text-gray-600">Total: {item.total} units</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500 font-medium mb-1">Utilization</p>
                <p className="text-xl font-semibold text-gray-900">{item.utilization}%</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-2">
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-xs text-gray-600 font-medium mb-1">Allocated</p>
                <p className="text-xl font-semibold text-gray-900">{item.allocated}</p>
                <p className="text-xs text-gray-600 mt-1">{percentText(item.allocated, item.total, 1)}%</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-xs text-gray-600 font-medium mb-1">Available</p>
                <p className="text-xl font-semibold text-gray-900">{item.available}</p>
                <p className="text-xs text-gray-600 mt-1">{percentText(item.available, item.total, 1)}%</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-xs text-gray-600 font-medium mb-1">Maintenance</p>
                <p className="text-xl font-semibold text-gray-900">{item.maintenance}</p>
                <p className="text-xs text-gray-600 mt-1">{percentText(item.maintenance, item.total, 1)}%</p>
              </div>
            </div>

            <div className="mb-2">
              <div className="flex justify-between text-xs text-gray-600 mb-1">
                <span>Allocation Progress</span>
                <span>{item.allocated} / {item.total}</span>
              </div>
              <div className="bg-gray-200 rounded-full h-3 overflow-hidden flex">
                <div
                  className="bg-green-500"
                  style={{ width: `${(item.allocated / (item.total || 1)) * 100}%` }}
                ></div>
                <div
                  className="bg-yellow-500"
                  style={{ width: `${(item.available / (item.total || 1)) * 100}%` }}
                ></div>
                <div
                  className="bg-orange-500"
                  style={{ width: `${(item.maintenance / (item.total || 1)) * 100}%` }}
                ></div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
