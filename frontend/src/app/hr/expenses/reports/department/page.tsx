'use client';

import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import { useState, useMemo, useEffect } from 'react';
import { Building, Download, TrendingUp, Users, Banknote, AlertCircle } from 'lucide-react';
import * as XLSX from '@/lib/xlsx-export';
import { toast } from '@/hooks/use-toast';
import { HrPagesService } from '@/services/hr-pages.service';
import { compactMoney, currencySign } from '@/lib/currency';

interface DepartmentExpense {
  department: string;
  headCount: number;
  totalExpenses: number;
  travelExpenses: number;
  accommodationExpenses: number;
  mealsExpenses: number;
  suppliesExpenses: number;
  communicationExpenses: number;
  otherExpenses: number;
  avgPerEmployee: number;
  topSpender: string;
  topSpenderAmount: number; currency?: string;
}

export default function DepartmentExpensesPage() {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear.toString());
  const [selectedQuarter, setSelectedQuarter] = useState('all');
  const [sortBy, setSortBy] = useState<'total' | 'perEmployee'>('total');
  const [departmentData, setDepartmentData] = useState<DepartmentExpense[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await HrPagesService.expenseClaims()) as any[];
        const mapped: DepartmentExpense[] = (Array.isArray(raw) ? raw : []).map((r) => {
          const headCount = Number(r.headCount ?? r.employeeCount ?? 0);
          const totalExpenses = Number(r.totalExpenses ?? r.totalAmount ?? r.amount ?? 0);
          return {
            department: r.department ?? r.departmentName ?? r.name ?? '',
            headCount,
            totalExpenses,
            travelExpenses: Number(r.travelExpenses ?? r.travel ?? 0),
            accommodationExpenses: Number(r.accommodationExpenses ?? r.accommodation ?? 0),
            mealsExpenses: Number(r.mealsExpenses ?? r.meals ?? 0),
            suppliesExpenses: Number(r.suppliesExpenses ?? r.supplies ?? 0),
            communicationExpenses: Number(r.communicationExpenses ?? r.communication ?? 0),
            otherExpenses: Number(r.otherExpenses ?? r.other ?? 0),
            avgPerEmployee: Number(
              r.avgPerEmployee ?? (headCount > 0 ? Math.round(totalExpenses / headCount) : 0),
            ),
            topSpender: r.topSpender ?? '',
            topSpenderAmount: Number(r.topSpenderAmount ?? 0), currency: r.currency,
          };
        });
        if (!cancelled) setDepartmentData(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load department expenses');
          setDepartmentData([]);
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

  const sortedData = useMemo(() => {
    return [...departmentData].sort((a, b) => {
      if (sortBy === 'total') {
        return b.totalExpenses - a.totalExpenses;
      }
      return b.avgPerEmployee - a.avgPerEmployee;
    });
  }, [sortBy, departmentData]);

  const totals = useMemo(() => {
    return departmentData.reduce(
      (acc, dept) => ({
        headCount: acc.headCount + dept.headCount,
        totalExpenses: acc.totalExpenses + dept.totalExpenses,
        travelExpenses: acc.travelExpenses + dept.travelExpenses,
        accommodationExpenses: acc.accommodationExpenses + dept.accommodationExpenses,
        mealsExpenses: acc.mealsExpenses + dept.mealsExpenses,
        suppliesExpenses: acc.suppliesExpenses + dept.suppliesExpenses,
        communicationExpenses: acc.communicationExpenses + dept.communicationExpenses,
        otherExpenses: acc.otherExpenses + dept.otherExpenses
      }),
      {
        headCount: 0,
        totalExpenses: 0,
        travelExpenses: 0,
        accommodationExpenses: 0,
        mealsExpenses: 0,
        suppliesExpenses: 0,
        communicationExpenses: 0,
        otherExpenses: 0
      }
    );
  }, [departmentData]);

  const avgPerEmployee = totals.headCount > 0 ? Math.round(totals.totalExpenses / totals.headCount) : 0;

  const handleExportToExcel = () => {
    try {
      const exportData = sortedData.map(dept => ({
        'Department': dept.department,
        'Head Count': dept.headCount,
        'Total Expenses': dept.totalExpenses,
        'Travel': dept.travelExpenses,
        'Accommodation': dept.accommodationExpenses,
        'Meals': dept.mealsExpenses,
        'Supplies': dept.suppliesExpenses,
        'Communication': dept.communicationExpenses,
        'Other': dept.otherExpenses,
        'Avg Per Employee': dept.avgPerEmployee,
        'Top Spender': dept.topSpender,
        'Top Spender Amount': dept.topSpenderAmount
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(exportData);
      ws['!cols'] = [
        { wch: 18 }, { wch: 12 }, { wch: 15 }, { wch: 12 }, { wch: 15 },
        { wch: 12 }, { wch: 12 }, { wch: 15 }, { wch: 12 }, { wch: 18 },
        { wch: 20 }, { wch: 18 }
      ];

      XLSX.utils.book_append_sheet(wb, ws, 'Department Expenses');
      XLSX.writeFile(wb, `Department_Expenses_${selectedYear}_${new Date().toISOString().split('T')[0]}.xlsx`);

      toast({
        title: "Export Successful",
        description: `Department expenses for ${selectedYear} exported successfully`
      });
    } catch (error) {
      toast({
        title: "Export Failed",
        description: "Failed to export department expenses",
        variant: "destructive"
      });
    }
  };

  return (
    <div className="p-3">
      <div className="mb-2 flex justify-between items-start">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            Department Expenses
          </h1>
          <p className="text-sm text-gray-600 mt-1">Department-wise expense breakdown and analysis</p>
        </div>
        <Button
          onClick={handleExportToExcel}
        >
          <Download />
          Export Report
        </Button>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading department expenses…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm text-gray-600">Total Expenses</p>
            <Banknote className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xl font-semibold text-gray-900">{compactMoney(Number(totals.totalExpenses) || 0)}</p>
          <p className="text-xs text-gray-600 mt-1">All departments</p>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm text-gray-600">Departments</p>
            <Building className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xl font-semibold text-gray-900">{departmentData.length}</p>
          <p className="text-xs text-gray-600 mt-1">Active departments</p>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm text-gray-600">Total Employees</p>
            <Users className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xl font-semibold text-gray-900">{totals.headCount}</p>
          <p className="text-xs text-gray-600 mt-1">Across all departments</p>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm text-gray-600">Avg Per Employee</p>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
          <p className="text-xl font-semibold text-gray-900">{currencySign()}{(avgPerEmployee / 1000).toFixed(1)}k</p>
          <p className="text-xs text-gray-600 mt-1">Company average</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Year</label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value={currentYear}>{currentYear}</option>
              <option value={currentYear - 1}>{currentYear - 1}</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Quarter</label>
            <select
              value={selectedQuarter}
              onChange={(e) => setSelectedQuarter(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Quarters</option>
              <option value="q1">Q1 (Apr-Jun)</option>
              <option value="q2">Q2 (Jul-Sep)</option>
              <option value="q3">Q3 (Oct-Dec)</option>
              <option value="q4">Q4 (Jan-Mar)</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Sort By</label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'total' | 'perEmployee')}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="total">Total Expenses</option>
              <option value="perEmployee">Per Employee</option>
            </select>
          </div>
        </div>
      </div>

      {/* Department Cards */}
      <div className="space-y-2 mb-2">
        {sortedData.map((dept) => (
          <div key={dept.department} className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-3">
                <div className="flex-shrink-0 text-gray-400">
                  <Building className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">{dept.department}</h3>
                  <p className="text-sm text-gray-500">{dept.headCount} employees</p>
                </div>
              </div>
              <div className="text-right">
                <p className="text-xl font-semibold text-gray-900">{compactMoney(Number(dept.totalExpenses) || 0, dept.currency)}</p>
                <p className="text-sm text-gray-500">{currencySign(dept.currency)}{((Number(dept.avgPerEmployee) || 0) / 1000).toFixed(1)}k per employee</p>
              </div>
            </div>

            {/* Expense Breakdown */}
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2">
              <div className="bg-blue-50 rounded-lg p-3">
                <p className="text-xs text-blue-700 mb-1">Travel</p>
                <p className="text-sm font-semibold text-blue-900">{currencySign(dept.currency)}{((Number(dept.travelExpenses) || 0) / 1000).toFixed(0)}k</p>
                <p className="text-xs text-blue-600">{percentOf(dept.travelExpenses, dept.totalExpenses)}%</p>
              </div>
              <div className="bg-purple-50 rounded-lg p-3">
                <p className="text-xs text-purple-700 mb-1">Accommodation</p>
                <p className="text-sm font-semibold text-purple-900">{currencySign(dept.currency)}{((Number(dept.accommodationExpenses) || 0) / 1000).toFixed(0)}k</p>
                <p className="text-xs text-purple-600">{percentOf(dept.accommodationExpenses, dept.totalExpenses)}%</p>
              </div>
              <div className="bg-green-50 rounded-lg p-3">
                <p className="text-xs text-green-700 mb-1">Meals</p>
                <p className="text-sm font-semibold text-green-900">{currencySign(dept.currency)}{((Number(dept.mealsExpenses) || 0) / 1000).toFixed(0)}k</p>
                <p className="text-xs text-green-600">{percentOf(dept.mealsExpenses, dept.totalExpenses)}%</p>
              </div>
              <div className="bg-orange-50 rounded-lg p-3">
                <p className="text-xs text-orange-700 mb-1">Supplies</p>
                <p className="text-sm font-semibold text-orange-900">{currencySign(dept.currency)}{((Number(dept.suppliesExpenses) || 0) / 1000).toFixed(0)}k</p>
                <p className="text-xs text-orange-600">{percentOf(dept.suppliesExpenses, dept.totalExpenses)}%</p>
              </div>
              <div className="bg-indigo-50 rounded-lg p-3">
                <p className="text-xs text-indigo-700 mb-1">Communication</p>
                <p className="text-sm font-semibold text-indigo-900">{currencySign(dept.currency)}{((Number(dept.communicationExpenses) || 0) / 1000).toFixed(0)}k</p>
                <p className="text-xs text-indigo-600">{percentOf(dept.communicationExpenses, dept.totalExpenses)}%</p>
              </div>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-xs text-gray-700 mb-1">Other</p>
                <p className="text-sm font-semibold text-gray-900">{currencySign(dept.currency)}{((Number(dept.otherExpenses) || 0) / 1000).toFixed(0)}k</p>
                <p className="text-xs text-gray-600">{percentOf(dept.otherExpenses, dept.totalExpenses)}%</p>
              </div>
              <div className="bg-yellow-50 rounded-lg p-3">
                <p className="text-xs text-yellow-700 mb-1">Top Spender</p>
                <p className="text-xs font-medium text-yellow-900 truncate">{dept.topSpender}</p>
                <p className="text-xs text-yellow-600">{currencySign(dept.currency)}{((Number(dept.topSpenderAmount) || 0) / 1000).toFixed(0)}k</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Category Comparison */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
          Expense Category Comparison
        </h2>
        <div className="space-y-2">
          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm font-medium text-gray-700">Travel</span>
              <span className="text-sm font-semibold text-gray-900">{compactMoney(Number(totals.travelExpenses) || 0)}</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div
                className="bg-blue-500 h-3 rounded-full"
                style={{ width: `${(totals.travelExpenses / (totals.totalExpenses || 1)) * 100}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm font-medium text-gray-700">Accommodation</span>
              <span className="text-sm font-semibold text-gray-900">{compactMoney(Number(totals.accommodationExpenses) || 0)}</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div
                className="bg-purple-500 h-3 rounded-full"
                style={{ width: `${(totals.accommodationExpenses / (totals.totalExpenses || 1)) * 100}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm font-medium text-gray-700">Supplies</span>
              <span className="text-sm font-semibold text-gray-900">{compactMoney(Number(totals.suppliesExpenses) || 0)}</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div
                className="bg-orange-500 h-3 rounded-full"
                style={{ width: `${(totals.suppliesExpenses / (totals.totalExpenses || 1)) * 100}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm font-medium text-gray-700">Communication</span>
              <span className="text-sm font-semibold text-gray-900">{compactMoney(Number(totals.communicationExpenses) || 0)}</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div
                className="bg-indigo-500 h-3 rounded-full"
                style={{ width: `${(totals.communicationExpenses / (totals.totalExpenses || 1)) * 100}%` }}
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between items-center mb-2">
              <span className="text-sm font-medium text-gray-700">Meals</span>
              <span className="text-sm font-semibold text-gray-900">{compactMoney(Number(totals.mealsExpenses) || 0)}</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div
                className="bg-green-500 h-3 rounded-full"
                style={{ width: `${(totals.mealsExpenses / (totals.totalExpenses || 1)) * 100}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
