'use client';

import { Button } from '@/components/ui/button';
import { exportToCsv } from '@/lib/export';
import { useState, useMemo, useEffect } from 'react';
import { Building, Laptop, Monitor, Smartphone } from 'lucide-react';
import { HrAssetsService } from '@/services/hr-assets.service';
import { compactMoney } from '@/lib/currency';

interface DepartmentAssets {
  department: string;
  employees: number;
  laptops: number;
  desktops: number;
  mobiles: number;
  monitors: number;
  furniture: number;
  totalValue: number;
  assetsPerEmployee: number;
}

export default function Page() {
  const [sortBy, setSortBy] = useState('department');
  const [reportData, setReportData] = useState<DepartmentAssets[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const rows = await HrAssetsService.getReportDepartment();
        const mapped: DepartmentAssets[] = rows.map((r) => ({
          department: r.department,
          employees: Number(r.employees),
          laptops: Number(r.laptops),
          desktops: Number(r.desktops),
          mobiles: Number(r.mobiles),
          monitors: Number(r.monitors),
          furniture: Number(r.furniture),
          totalValue: Number(r.totalValue),
          assetsPerEmployee: Number(r.assetsPerEmployee),
        }));
        if (!cancelled) setReportData(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load department assets report');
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

  const sortedRows = useMemo(
    () =>
      [...reportData].sort((a, b) =>
        sortBy === 'employees'
          ? b.employees - a.employees
          : sortBy === 'value'
            ? b.totalValue - a.totalValue
            : a.department.localeCompare(b.department),
      ),
    [reportData, sortBy],
  );

  const stats = useMemo(() => {
    const totals = reportData.reduce((acc, dept) => ({
      employees: acc.employees + dept.employees,
      laptops: acc.laptops + dept.laptops,
      desktops: acc.desktops + dept.desktops,
      mobiles: acc.mobiles + dept.mobiles,
      monitors: acc.monitors + dept.monitors,
      furniture: acc.furniture + dept.furniture,
      totalValue: acc.totalValue + dept.totalValue
    }), { employees: 0, laptops: 0, desktops: 0, mobiles: 0, monitors: 0, furniture: 0, totalValue: 0 });

    return {
      ...totals,
      departments: reportData.length,
      avgAssetsPerEmployee: (totals.laptops + totals.desktops + totals.mobiles + totals.monitors + totals.furniture) / (totals.employees || 1)
    };
  }, [reportData]);

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Department-wise Assets Report</h1>
        <p className="text-sm text-gray-600 mt-1">Asset distribution across departments</p>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading department assets report…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Departments</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.departments}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Total Employees</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.employees}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">IT Assets</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{stats.laptops + stats.desktops}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Total Value</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(stats.totalValue) || 0)}</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <p className="text-sm font-medium text-gray-600">Avg/Employee</p>
          <p className="text-xl font-semibold text-gray-900 mt-1">{Number(stats.avgAssetsPerEmployee ?? 0).toFixed(1)}</p>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Sort By</label>
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="h-8 w-full rounded border border-gray-300 px-2 text-sm">
              <option value="department">Department Name</option>
              <option value="employees">Employee Count</option>
              <option value="value">Total Value</option>
            </select>
          </div>
          <div className="flex items-end">
            <Button
              type="button"
              onClick={() => exportToCsv('asset-department-report.csv', sortedRows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v !== null && typeof v === 'object' ? JSON.stringify(v) : v]))))}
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
        {sortedRows.map((dept, index) => (
          <div key={index} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 text-gray-400">
                  <Building className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">{dept.department}</h3>
                  <p className="text-sm text-gray-600">{dept.employees} Employees • {Number(dept.assetsPerEmployee ?? 0).toFixed(1)} assets per employee</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-500 font-medium mb-1">Department Value</p>
                <p className="text-xl font-semibold text-gray-900">{compactMoney(Number(dept.totalValue) || 0)}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center gap-2 mb-1">
                  <Laptop className="h-4 w-4 text-gray-400" />
                  <p className="text-xs text-gray-600 font-medium">Laptops</p>
                </div>
                <p className="text-xl font-semibold text-gray-900">{dept.laptops}</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center gap-2 mb-1">
                  <Monitor className="h-4 w-4 text-gray-400" />
                  <p className="text-xs text-gray-600 font-medium">Desktops</p>
                </div>
                <p className="text-xl font-semibold text-gray-900">{dept.desktops}</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center gap-2 mb-1">
                  <Smartphone className="h-4 w-4 text-gray-400" />
                  <p className="text-xs text-gray-600 font-medium">Mobiles</p>
                </div>
                <p className="text-xl font-semibold text-gray-900">{dept.mobiles}</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-xs text-gray-600 font-medium mb-1">Monitors</p>
                <p className="text-xl font-semibold text-gray-900">{dept.monitors}</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-600 font-medium mb-1">Furniture</p>
                <p className="text-xl font-semibold text-gray-700">{dept.furniture}</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
