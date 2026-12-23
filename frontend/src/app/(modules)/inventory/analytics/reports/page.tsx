'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import React, { useState } from 'react';
import {
  FileText,
  BarChart3,
  TrendingUp,
  Package,
  DollarSign,
  Calendar,
  Download,
  Eye,
  Filter,
  PieChart,
  AlertCircle,
  RefreshCw
} from 'lucide-react';
import {
  TurnoverAnalysisModal,
  ABCAnalysisModal,
  ValuationReportModal,
  StockAgingModal,
  ReorderAnalysisModal,
  TurnoverAnalysisData,
  ABCAnalysisData,
  ValuationReportData,
  StockAgingData,
  ReorderAnalysisData
} from '@/components/inventory/InventoryAnalyticsModals';
import { inventoryService } from '@/services/InventoryService';
import { useRouter } from 'next/navigation';
import { exportToCsv } from '@/lib/export';

/** Where each report type's data comes from and which screen shows it. */
const REPORT_SOURCES: Record<string, { href: string; fetch: () => Promise<unknown> }> = {
  Turnover: { href: '/inventory/analytics/turnover', fetch: () => inventoryService.getTurnover() },
  Velocity: { href: '/inventory/analytics/velocity', fetch: () => inventoryService.getVelocity() },
  'Dead Stock': { href: '/inventory/analytics/dead-stock', fetch: () => inventoryService.getDeadStock() },
  'Carrying Cost': { href: '/inventory/analytics/carrying-cost', fetch: () => inventoryService.getCarryingCost() },
  'ABC Analysis': { href: '/inventory/stock/levels', fetch: () => inventoryService.getABCAnalysis() },
  Valuation: { href: '/inventory/stock/valuation', fetch: () => inventoryService.getValuationReport() },
  Movements: { href: '/inventory/movements', fetch: () => inventoryService.getStockEntries() },
  Warehouse: { href: '/inventory/warehouse', fetch: () => inventoryService.getCapacityUtilization() },
  Aging: { href: '/inventory/stock/aging', fetch: () => inventoryService.getAgingItems() },
  Reorder: { href: '/inventory/stock/low-stock', fetch: () => inventoryService.getReorderAnalysis() },
};

/** The rows of a report response: the array itself, or its first array field. */
function toRows(data: unknown): object[] {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object') {
    const list = Object.values(data).find((v) => Array.isArray(v));
    return (list as object[] | undefined) ?? [data];
  }
  return [];
}

interface Report {
  id: number;
  reportName: string;
  reportType: string;
  category: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'on-demand';
  status: 'ready' | 'generating' | 'scheduled';
  format: 'PDF' | 'Excel' | 'CSV';
}

export default function AnalyticsReportsPage() {
  const router = useRouter();
  const [downloading, setDownloading] = useState<string | null>(null);

  /** Pulls the report's live data and saves it as CSV. */
  const downloadReport = async (report: Report) => {
    const source = REPORT_SOURCES[report.reportType];
    if (!source) return;
    setDownloading(report.reportType);
    try {
      const rows = toRows(await source.fetch());
      exportToCsv((report.reportName ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-'), rows);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to download ' + report.reportName);
    } finally {
      setDownloading(null);
    }
  };

  const downloadAll = async () => {
    for (const report of filteredReports) {
      await downloadReport(report);
    }
  };

  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedFrequency, setSelectedFrequency] = useState('all');

  // Modal states for quick analytics
  const [isTurnoverModalOpen, setIsTurnoverModalOpen] = useState(false);
  const [isABCModalOpen, setIsABCModalOpen] = useState(false);
  const [isValuationModalOpen, setIsValuationModalOpen] = useState(false);
  const [isAgingModalOpen, setIsAgingModalOpen] = useState(false);
  const [isReorderModalOpen, setIsReorderModalOpen] = useState(false);

  // Generated analysis results
  const [turnoverResult, setTurnoverResult] = useState<TurnoverAnalysisData | null>(null);
  const [abcResult, setABCResult] = useState<ABCAnalysisData | null>(null);
  const [valuationResult, setValuationResult] = useState<ValuationReportData | null>(null);
  const [agingResult, setAgingResult] = useState<StockAgingData | null>(null);
  const [reorderResult, setReorderResult] = useState<ReorderAnalysisData | null>(null);

  const [reports, setReports] = useState<Report[]>([
    {
      id: 1,
      reportName: 'Inventory Turnover Analysis',
      reportType: 'Turnover',
      category: 'Performance',
      frequency: 'monthly',
      status: 'ready',
      format: 'PDF'
    },
    {
      id: 2,
      reportName: 'Item Velocity Report',
      reportType: 'Velocity',
      category: 'Performance',
      frequency: 'weekly',
      status: 'ready',
      format: 'Excel'
    },
    {
      id: 3,
      reportName: 'Dead Stock Identification',
      reportType: 'Dead Stock',
      category: 'Optimization',
      frequency: 'monthly',
      status: 'ready',
      format: 'PDF'
    },
    {
      id: 4,
      reportName: 'Carrying Cost Analysis',
      reportType: 'Carrying Cost',
      category: 'Financial',
      frequency: 'quarterly',
      status: 'ready',
      format: 'Excel'
    },
    {
      id: 5,
      reportName: 'ABC Classification Report',
      reportType: 'ABC Analysis',
      category: 'Optimization',
      frequency: 'monthly',
      status: 'ready',
      format: 'PDF'
    },
    {
      id: 6,
      reportName: 'Stock Valuation Report',
      reportType: 'Valuation',
      category: 'Financial',
      frequency: 'monthly',
      status: 'ready',
      format: 'Excel'
    },
    {
      id: 7,
      reportName: 'Daily Stock Movement',
      reportType: 'Movements',
      category: 'Operational',
      frequency: 'daily',
      status: 'ready',
      format: 'CSV'
    },
    {
      id: 8,
      reportName: 'Warehouse Utilization Report',
      reportType: 'Warehouse',
      category: 'Operational',
      frequency: 'weekly',
      status: 'ready',
      format: 'PDF'
    },
    {
      id: 9,
      reportName: 'Aging Analysis Report',
      reportType: 'Aging',
      category: 'Optimization',
      frequency: 'monthly',
      status: 'ready',
      format: 'Excel'
    },
    {
      id: 10,
      reportName: 'Low Stock Alert Report',
      reportType: 'Reorder',
      category: 'Operational',
      frequency: 'daily',
      status: 'ready',
      format: 'PDF'
    }
  ]);

  const getFrequencyColor = (frequency: string) => {
    switch (frequency) {
      case 'daily':
        return 'text-purple-600 bg-purple-50 border-purple-200';
      case 'weekly':
        return 'text-blue-600 bg-blue-50 border-blue-200';
      case 'monthly':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'quarterly':
        return 'text-orange-600 bg-orange-50 border-orange-200';
      case 'on-demand':
        return 'text-gray-600 bg-gray-50 border-gray-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'ready':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'generating':
        return 'text-blue-600 bg-blue-50 border-blue-200';
      case 'scheduled':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const totalReports = reports.length;
  const readyReports = reports.filter(r => r.status === 'ready').length;
  const dailyReports = reports.filter(r => r.frequency === 'daily').length;
  const monthlyReports = reports.filter(r => r.frequency === 'monthly').length;

  const filteredReports = reports.filter(report => {
    const matchesCategory = selectedCategory === 'all' || report.category === selectedCategory;
    const matchesFrequency = selectedFrequency === 'all' || report.frequency === selectedFrequency;
    return matchesCategory && matchesFrequency;
  });

  // Handler functions for modal generate actions
  const handleTurnoverGenerate = async (config: any) => {
    try {
      const res = await inventoryService.getTurnover(config?.warehouse);
      const items = Array.isArray(res?.items) ? res.items : [];
      setTurnoverResult({
        period: config.period,
        startDate: config.startDate,
        endDate: config.endDate,
        warehouse: config.warehouse,
        category: config.category,
        items: [],
        summary: {
          avgTurnoverRatio: res?.avgTurnoverRatio ?? 0,
          fastMovingCount: items.filter((i: any) => i.classification === 'high').length,
          slowMovingCount: items.filter((i: any) => i.classification === 'medium').length,
          nonMovingCount: items.filter((i: any) => i.classification === 'low').length,
        },
      });
    } catch {
      /* leave prior result */
    } finally {
      setIsTurnoverModalOpen(false);
    }
  };

  const handleABCGenerate = async (config: any) => {
    try {
      const res = await inventoryService.getABCAnalysis(config?.warehouse);
      setABCResult({
        analysisDate: config.analysisDate,
        warehouse: config.warehouse,
        criteria: config.criteria,
        items: [],
        summary: {
          aClassCount: res?.aClass?.count ?? 0,
          bClassCount: res?.bClass?.count ?? 0,
          cClassCount: res?.cClass?.count ?? 0,
          aClassValue: res?.aClass?.value ?? 0,
          bClassValue: res?.bClass?.value ?? 0,
          cClassValue: res?.cClass?.value ?? 0,
        },
      });
    } catch {
      /* leave prior result */
    } finally {
      setIsABCModalOpen(false);
    }
  };

  const handleValuationGenerate = async (config: any) => {
    try {
      const res = await inventoryService.getValuationReport(config?.warehouse, config?.reportDate);
      setValuationResult({
        reportDate: config.reportDate,
        warehouse: config.warehouse,
        valuationMethod: config.valuationMethod,
        items: [],
        summary: {
          totalItems: res?.itemCount ?? 0,
          totalQuantity: 0,
          totalValue: res?.totalValue ?? 0,
          byCategory: Array.isArray(res?.byCategory) ? res.byCategory : [],
        },
      });
    } catch {
      /* leave prior result */
    } finally {
      setIsValuationModalOpen(false);
    }
  };

  const handleAgingGenerate = async (config: any) => {
    try {
      const res = await inventoryService.getAgingItems(config?.warehouse);
      const b = res?.summary?.buckets ?? {};
      const total = res?.summary?.totalValue ?? 0;
      const pct = (v: number) => (total > 0 ? Number(percentText(v, total, 1)) : 0);
      const mk = (bk: any) => ({ quantity: bk?.count ?? 0, value: bk?.value ?? 0, percentage: pct(bk?.value ?? 0) });
      setAgingResult({
        reportDate: config.reportDate,
        warehouse: config.warehouse,
        items: [],
        summary: {
          totalValue: total,
          bucket_0_30: mk(b['0-30']),
          bucket_31_60: mk(b['31-60']),
          bucket_61_90: mk(b['61-90']),
          bucket_91_180: mk(b['91-180']),
          bucket_180_plus: mk(b['180+']),
        },
      });
    } catch {
      /* leave prior result */
    } finally {
      setIsAgingModalOpen(false);
    }
  };

  const handleReorderGenerate = async (config: any) => {
    try {
      const res = await inventoryService.getReorderAnalysis(config?.warehouse);
      const items = Array.isArray(res?.itemsBelowReorder) ? res.itemsBelowReorder : [];
      const totalReorderValue = items.reduce(
        (s: number, i: any) => s + (i.shortage ?? 0) * (i.unitCost ?? 0),
        0,
      );
      setReorderResult({
        analysisDate: config.analysisDate,
        warehouse: config.warehouse,
        items: [],
        summary: {
          criticalItems: items.filter((i: any) => (i.currentQuantity ?? 0) <= 0).length,
          highPriorityItems: items.length,
          totalReorderValue,
        },
      });
    } catch {
      /* leave prior result */
    } finally {
      setIsReorderModalOpen(false);
    }
  };

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Inventory Analytics Reports</span>
          </h1>
          <p className="text-gray-600 mt-1">Access and generate inventory analysis reports</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button variant="outline" onClick={downloadAll} disabled={downloading !== null}>
            <Download />
            <span>Download All</span>
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <FileText className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalReports}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Reports</div>
          <div className="text-xs text-gray-600 mt-1">Available Reports</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <BarChart3 className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{readyReports}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Ready to Download</div>
          <div className="text-xs text-gray-600 mt-1">Latest Generated</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Calendar className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{dailyReports}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Daily Reports</div>
          <div className="text-xs text-gray-600 mt-1">Auto-Generated</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{monthlyReports}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Monthly Reports</div>
          <div className="text-xs text-gray-600 mt-1">Scheduled</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Categories</option>
            <option value="Performance">Performance</option>
            <option value="Financial">Financial</option>
            <option value="Optimization">Optimization</option>
            <option value="Operational">Operational</option>
          </select>

          <select
            value={selectedFrequency}
            onChange={(e) => setSelectedFrequency(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Frequencies</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
            <option value="quarterly">Quarterly</option>
            <option value="on-demand">On-Demand</option>
          </select>
        </div>
      </div>

      {/* Reports Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="px-3 py-2 border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">Available Reports</h3>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Report Name</th>
                <th>Category</th>
                <th>Frequency</th>
                <th>Format</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredReports.map((report) => (
                <tr key={report.id}>
                  <td>
                    <div className="font-medium text-gray-900">{report.reportName}</div>
                    <div className="text-xs text-gray-500">{report.reportType}</div>
                  </td>
                  <td className="text-gray-600">
                    {report.category}
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getFrequencyColor(report.frequency)}`}>
                      {(report.frequency ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <span className="px-2 py-1 bg-gray-100 rounded text-xs font-medium text-gray-700">
                      {report.format}
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(report.status)}`}>
                      {(report.status ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <Button variant="outline" size="sm" onClick={() => router.push(REPORT_SOURCES[report.reportType]?.href ?? '/inventory')}>
                        <Eye />
                        <span className="text-gray-700">View</span>
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => downloadReport(report)} disabled={downloading !== null}>
                        <Download />
                        <span className="text-gray-700">Download</span>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Quick Analytics Actions */}
      <div className="bg-white rounded-lg p-3 border border-indigo-200">
        <div className="flex items-center justify-between mb-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Quick Analytics</h3>
            <p className="text-sm text-gray-600 mt-1">Generate reports and analysis on-demand</p>
          </div>
          <BarChart3 className="w-5 h-5 text-indigo-600" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
          <button
            onClick={() => setIsTurnoverModalOpen(true)}
            className="flex flex-col items-center gap-2 p-3 bg-white rounded-lg border-2 border-blue-200 hover:border-blue-500"
          >
            <TrendingUp className="w-4 h-4 text-blue-600" />
            <span className="text-sm font-medium text-gray-900">Turnover Analysis</span>
          </button>
          <button
            onClick={() => setIsABCModalOpen(true)}
            className="flex flex-col items-center gap-2 p-3 bg-white rounded-lg border-2 border-purple-200 hover:border-purple-500"
          >
            <PieChart className="w-4 h-4 text-purple-600" />
            <span className="text-sm font-medium text-gray-900">ABC Analysis</span>
          </button>
          <button
            onClick={() => setIsValuationModalOpen(true)}
            className="flex flex-col items-center gap-2 p-3 bg-white rounded-lg border-2 border-green-200 hover:border-green-500"
          >
            <DollarSign className="w-4 h-4 text-green-600" />
            <span className="text-sm font-medium text-gray-900">Valuation Report</span>
          </button>
          <button
            onClick={() => setIsAgingModalOpen(true)}
            className="flex flex-col items-center gap-2 p-3 bg-white rounded-lg border-2 border-orange-200 hover:border-orange-500"
          >
            <Calendar className="w-4 h-4 text-orange-600" />
            <span className="text-sm font-medium text-gray-900">Stock Aging</span>
          </button>
          <button
            onClick={() => setIsReorderModalOpen(true)}
            className="flex flex-col items-center gap-2 p-3 bg-white rounded-lg border-2 border-red-200 hover:border-red-500"
          >
            <AlertCircle className="w-4 h-4 text-red-600" />
            <span className="text-sm font-medium text-gray-900">Reorder Analysis</span>
          </button>
        </div>
      </div>

      {/* Quick Access Report Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-gray-900">Performance Reports</h3>
            <TrendingUp className="w-4 h-4 text-blue-600" />
          </div>
          <ul className="space-y-2 text-sm text-gray-600">
            <li className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
              <span>Inventory Turnover Analysis</span>
            </li>
            <li className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
              <span>Item Velocity Report</span>
            </li>
          </ul>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-gray-900">Financial Reports</h3>
            <DollarSign className="w-4 h-4 text-green-600" />
          </div>
          <ul className="space-y-2 text-sm text-gray-600">
            <li className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-green-500 rounded-full"></div>
              <span>Carrying Cost Analysis</span>
            </li>
            <li className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-green-500 rounded-full"></div>
              <span>Stock Valuation Report</span>
            </li>
          </ul>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-gray-900">Optimization Reports</h3>
            <Package className="w-4 h-4 text-purple-600" />
          </div>
          <ul className="space-y-2 text-sm text-gray-600">
            <li className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-purple-500 rounded-full"></div>
              <span>Dead Stock Identification</span>
            </li>
            <li className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-purple-500 rounded-full"></div>
              <span>ABC Classification Report</span>
            </li>
          </ul>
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
      <ValuationReportModal
        isOpen={isValuationModalOpen}
        onClose={() => setIsValuationModalOpen(false)}
        onGenerate={handleValuationGenerate}
      />
      <StockAgingModal
        isOpen={isAgingModalOpen}
        onClose={() => setIsAgingModalOpen(false)}
        onGenerate={handleAgingGenerate}
      />
      <ReorderAnalysisModal
        isOpen={isReorderModalOpen}
        onClose={() => setIsReorderModalOpen(false)}
        onGenerate={handleReorderGenerate}
      />
    </div>
  );
}
