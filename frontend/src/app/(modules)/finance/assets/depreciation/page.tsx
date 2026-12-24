'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText, percentText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import {
  TrendingDown,
  Calendar,
  Banknote,
  BarChart3,
  Plus,
  Search,
  Filter,
  Download,
  Play,
  Pause,
  CheckCircle,
  AlertTriangle,
  Eye,
  ChevronDown,
  ChevronRight,
  X
} from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { FinanceService } from '@/services/finance.service';
import { companyCurrency, currencySign } from '@/lib/currency';

interface DepreciationSchedule {
  id: string;
  assetId: string;
  assetName: string;
  assetCode: string;
  category: string;
  depreciationMethod: string;
  purchaseValue: number;
  salvageValue: number;
  usefulLife: number;
  startDate: string;
  endDate: string;
  annualDepreciation: number;
  monthlyDepreciation: number;
  accumulatedDepreciation: number;
  netBookValue: number;
  remainingLife: number;
  status: 'Active' | 'Completed' | 'Paused';
}

interface DepreciationEntry {
  id: string;
  date: string;
  assetId: string;
  assetName: string;
  period: string;
  depreciationAmount: number;
  accumulatedDepreciation: number;
  netBookValue: number;
  journalEntryId?: string;
  posted: boolean;
}

export default function DepreciationPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [methodFilter, setMethodFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [activeTab, setActiveTab] = useState<'schedule' | 'entries'>('schedule');
  const [expandedAsset, setExpandedAsset] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [scheduleModal, setScheduleModal] = useState<DepreciationSchedule | null>(null);
  const [pausingId, setPausingId] = useState<string | null>(null);
  const [manualEntryOpen, setManualEntryOpen] = useState(false);
  const [manualForm, setManualForm] = useState({ assetCode: '', amount: '' });
  const [manualSaving, setManualSaving] = useState(false);

  // Toast notification handler
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  // Action handlers
  const handleRunDepreciation = async () => {
    const confirmed = confirm("Book this month's depreciation for all active assets and post it to the ledger?");
    if (!confirmed) return;
    showToast('Running depreciation process...', 'info');
    try {
      const res = await FinanceService.runDepreciation();
      showToast(
        `${res.periodName}: depreciation posted for ${res.processed} asset(s), ${currencySign()}${Number(res.totalDepreciation).toLocaleString('en-IN')}` +
          (res.alreadyDone ? `; ${res.alreadyDone} already done for this period` : '') +
          (res.skipped ? `; ${res.skipped} fully depreciated.` : '.'),
        'success',
      );
      setRefreshKey((k) => k + 1);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to run depreciation', 'error');
    }
  };

  const handleManualEntry = () => {
    setManualForm({ assetCode: '', amount: '' });
    setManualEntryOpen(true);
  };

  const submitManualEntry = async () => {
    const { assetCode, amount } = manualForm;
    if (!assetCode.trim()) {
      showToast('Asset code is required', 'error');
      return;
    }
    if (!(Number(amount) > 0)) {
      showToast('Enter a valid depreciation amount', 'error');
      return;
    }
    setManualSaving(true);
    try {
      await FinanceService.manualDepreciationEntry(assetCode, Number(amount), 'Manual adjustment');
      showToast(
        `Depreciation adjustment of ${currencySign()}${Number(amount).toLocaleString('en-IN')} recorded for ${assetCode}`,
        'success',
      );
      setManualEntryOpen(false);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to record manual entry', 'error');
    } finally {
      setManualSaving(false);
    }
  };

  const handleExport = () => {
    exportToCsv('depreciation-schedules', filteredSchedules as unknown as Record<string, unknown>[]);
  };

  const handleViewSchedule = (schedule: DepreciationSchedule) => {
    setScheduleModal(schedule);
  };

  const handlePauseSchedule = async (schedule: DepreciationSchedule) => {
    const confirmed = confirm(`Pause automatic depreciation for ${schedule.assetName}?`);
    if (!confirmed) return;
    setPausingId(schedule.assetId);
    try {
      await FinanceService.updateFixedAsset(schedule.assetId, { isDepreciable: false });
      showToast(`Depreciation paused for: ${schedule.assetName}`, 'success');
      setRefreshKey((k) => k + 1);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to pause depreciation', 'error');
    } finally {
      setPausingId(null);
    }
  };

  // Build a month-by-month depreciation breakdown from an already-fetched schedule row.
  const buildMonthlyBreakdown = (s: DepreciationSchedule) => {
    const rows: {
      period: string;
      depreciation: number;
      accumulated: number;
      netBookValue: number;
    }[] = [];
    const monthly = s.monthlyDepreciation;
    const depreciableBase = Math.max(0, s.purchaseValue - s.salvageValue);
    const totalMonths = monthly > 0 ? Math.ceil(depreciableBase / monthly) : 0;
    const start = s.startDate ? new Date(s.startDate) : new Date();
    let accumulated = 0;
    for (let i = 0; i < totalMonths && i < 600; i++) {
      const remainingBase = depreciableBase - accumulated;
      const dep = Math.min(monthly, remainingBase);
      accumulated += dep;
      const d = new Date(start.getFullYear(), start.getMonth() + i, 1);
      rows.push({
        period: d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }),
        depreciation: dep,
        accumulated,
        netBookValue: s.purchaseValue - accumulated,
      });
    }
    return rows;
  };

  // Depreciation schedules (derived from fixed assets) + entries, loaded from backend
  const [depreciationSchedules, setDepreciationSchedules] = useState<DepreciationSchedule[]>([]);
  const [depreciationEntries, setDepreciationEntries] = useState<DepreciationEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await FinanceService.getFixedAssets()) as any[];
        const methodMap: Record<string, string> = {
          STRAIGHT_LINE: 'Straight Line',
          WRITTEN_DOWN_VALUE: 'Written Down Value',
          DOUBLE_DECLINING: 'Double Declining',
          UNITS_OF_PRODUCTION: 'Units of Production',
        };
        const schedules: DepreciationSchedule[] = raw.map((a) => {
          const purchaseValue = Number(a.acquisitionCost ?? 0);
          const accumulated = Number(a.accumulatedDepreciation ?? 0);
          const netBookValue = Number(a.netBookValue ?? purchaseValue - accumulated);
          const usefulLife = Number(a.usefulLifeYears ?? 0);
          const rate = Number(a.depreciationRate ?? 0);
          const annualDepreciation =
            rate > 0
              ? (purchaseValue * rate) / 100
              : usefulLife > 0
                ? (purchaseValue - Number(a.salvageValue ?? 0)) / usefulLife
                : 0;
          const statusRaw = String(a.status ?? '').toUpperCase();
          const status: DepreciationSchedule['status'] =
            statusRaw === 'DISPOSED' || statusRaw === 'COMPLETED'
              ? 'Completed'
              : statusRaw === 'INACTIVE' || a.isDepreciable === false
                ? 'Paused'
                : 'Active';
          return {
            id: a.id,
            assetId: a.id,
            assetName: a.assetName ?? '-',
            assetCode: a.assetCode ?? '-',
            category: a.assetCategory ?? '-',
            depreciationMethod: methodMap[a.depreciationMethod] ?? String(a.depreciationMethod ?? '-'),
            purchaseValue,
            salvageValue: Number(a.salvageValue ?? 0),
            usefulLife,
            startDate: a.depreciationStartDate ?? a.acquisitionDate ?? '',
            endDate: a.nextDepreciationDate ?? '',
            annualDepreciation,
            monthlyDepreciation: annualDepreciation / 12,
            accumulatedDepreciation: accumulated,
            netBookValue,
            remainingLife:
              annualDepreciation > 0 ? Math.max(0, netBookValue / annualDepreciation) : 0,
            status,
          };
        });
        const entries: DepreciationEntry[] = raw
          .filter((a) => Number(a.accumulatedDepreciation ?? 0) > 0)
          .map((a) => ({
            id: `DE-${a.id}`,
            date: a.lastDepreciationDate ?? a.depreciationStartDate ?? '',
            assetId: a.id,
            assetName: a.assetName ?? '-',
            period: a.lastDepreciationDate
              ? dateText(a.lastDepreciationDate, 'en-IN', {
                  month: 'short',
                  year: 'numeric',
                })
              : '-',
            depreciationAmount:
              (Number(a.depreciationRate ?? 0) > 0
                ? (Number(a.acquisitionCost ?? 0) * Number(a.depreciationRate)) / 100
                : 0) / 12,
            accumulatedDepreciation: Number(a.accumulatedDepreciation ?? 0),
            netBookValue: Number(a.netBookValue ?? 0),
            posted: Boolean(a.lastDepreciationDate),
          }));
        if (!cancelled) {
          setDepreciationSchedules(schedules);
          setDepreciationEntries(entries);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load depreciation data');
          setDepreciationSchedules([]);
          setDepreciationEntries([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const filteredSchedules = depreciationSchedules.filter(schedule => {
    const matchesSearch =
      (schedule.assetName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (schedule.assetCode ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesMethod = methodFilter === 'all' || schedule.depreciationMethod === methodFilter;
    const matchesStatus = statusFilter === 'all' || schedule.status === statusFilter;

    return matchesSearch && matchesMethod && matchesStatus;
  });

  const filteredEntries = depreciationEntries.filter(entry => {
    const matchesSearch =
      (entry.assetName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (entry.period ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    return matchesSearch;
  });

  // Calculate statistics
  const totalMonthlyDepreciation = depreciationSchedules
    .filter(s => s.status === 'Active')
    .reduce((sum, s) => sum + (Number(s.monthlyDepreciation) || 0), 0);

  const totalAnnualDepreciation = depreciationSchedules
    .filter(s => s.status === 'Active')
    .reduce((sum, s) => sum + (Number(s.annualDepreciation) || 0), 0);

  const totalAccumulatedDepreciation = depreciationSchedules
    .reduce((sum, s) => sum + (Number(s.accumulatedDepreciation) || 0), 0);

  const pendingPostings = depreciationEntries.filter(e => !e.posted).length;

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      Active: 'bg-green-500/20 text-green-400',
      Completed: 'bg-blue-500/20 text-blue-400',
      Paused: 'bg-orange-500/20 text-orange-400'
    };

    return (
      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${styles[status as keyof typeof styles]}`}>
        {status}
      </span>
    );
  };

  const toggleAssetExpansion = (assetId: string) => {
    setExpandedAsset(expandedAsset === assetId ? null : assetId);
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-white border border-gray-200">
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full p-3">
          <div className="w-full space-y-2">
            {/* Toast Notification */}
            {toast && (
              <div className={`fixed top-4 right-4 z-50 px-3 py-2 rounded-lg shadow-xl border-l-4 animate-slide-in ${toast.type === 'success' ? 'bg-green-50 border-green-500 text-green-800' :
                  toast.type === 'error' ? 'bg-red-50 border-red-500 text-red-800' :
                    'bg-blue-50 border-blue-500 text-blue-800'
                }`}>
                <div className="flex items-center gap-3">
                  {toast.type === 'success' && <CheckCircle className="w-4 h-4 text-green-600" />}
                  {toast.type === 'error' && <AlertTriangle className="w-4 h-4 text-red-600" />}
                  {toast.type === 'info' && <Play className="w-4 h-4 text-blue-600" />}
                  <span className="font-medium">{toast.message}</span>
                </div>
              </div>
            )}

            {isLoading && (
              <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
                Loading depreciation data…
              </div>
            )}
            {loadError && !isLoading && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {loadError}
              </div>
            )}

            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-semibold text-gray-900 mb-2">Depreciation Management</h1>
                <p className="text-gray-600">Track and process asset depreciation</p>
              </div>
              <div className="flex gap-3">
                <Button
                  onClick={handleRunDepreciation}>
                  <Play />
                  Run Depreciation
                </Button>
                <Button
                  onClick={handleManualEntry}>
                  <Plus />
                  Manual Entry
                </Button>
                <Button
                  variant="outline"
                  onClick={handleExport}>
                  <Download />
                  Export
                </Button>
              </div>
            </div>

            {/* Statistics Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <div className="rounded-lg p-3 border border-gray-200 bg-white">
                <div className="flex items-center justify-between mb-2">
                  <TrendingDown className="w-5 h-5" />
                  <Calendar className="w-4 h-4" />
                </div>
                <div className="text-xl font-semibold mb-1">{formatCurrency(totalMonthlyDepreciation)}</div>
                <div className="text-gray-600 text-sm">Monthly Depreciation</div>
                <div className="mt-2 text-xs text-gray-600">Current month charge</div>
              </div>

              <div className="rounded-lg p-3 border border-gray-200 bg-white">
                <div className="flex items-center justify-between mb-2">
                  <BarChart3 className="w-5 h-5" />
                  <TrendingDown className="w-4 h-4" />
                </div>
                <div className="text-xl font-semibold mb-1">{formatCurrency(totalAnnualDepreciation)}</div>
                <div className="text-gray-600 text-sm">Annual Depreciation</div>
                <div className="mt-2 text-xs text-gray-600">Projected for current year</div>
              </div>

              <div className="rounded-lg p-3 border border-gray-200 bg-white">
                <div className="flex items-center justify-between mb-2">
                  <Banknote className="w-5 h-5" />
                  <TrendingDown className="w-4 h-4" />
                </div>
                <div className="text-xl font-semibold mb-1">{formatCurrency(totalAccumulatedDepreciation)}</div>
                <div className="text-gray-600 text-sm">Total Accumulated</div>
                <div className="mt-2 text-xs text-gray-600">All assets to date</div>
              </div>

              <div className="rounded-lg p-3 border border-gray-200 bg-white">
                <div className="flex items-center justify-between mb-2">
                  <AlertTriangle className="w-5 h-5" />
                  <CheckCircle className="w-4 h-4" />
                </div>
                <div className="text-xl font-semibold mb-1">{pendingPostings}</div>
                <div className="text-gray-600 text-sm">Pending Postings</div>
                <div className="mt-2 text-xs text-gray-600">Awaiting journal entry</div>
              </div>
            </div>

            {/* Filters */}
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex-1 min-w-[300px]">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                      type="text"
                      placeholder="Search by asset name or code..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="h-8 w-full pl-8 text-gray-900 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-gray-400" />
                  <select
                    value={methodFilter}
                    onChange={(e) => setMethodFilter(e.target.value)}
                    className="h-8 text-gray-900 rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="all">All Methods</option>
                    <option value="Straight Line">Straight Line</option>
                    <option value="Written Down Value">Written Down Value</option>
                    <option value="Double Declining">Double Declining</option>
                    <option value="Units of Production">Units of Production</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <Filter className="w-4 h-4 text-gray-400" />
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-8 text-gray-900 rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="all">All Status</option>
                    <option value="Active">Active</option>
                    <option value="Completed">Completed</option>
                    <option value="Paused">Paused</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
              <div className="flex border-b border-gray-200">
                <button
                  onClick={() => setActiveTab('schedule')}
                  className={`flex-1 px-3 py-2 font-medium transition-colors ${activeTab === 'schedule'
                      ? 'bg-orange-600 text-white'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                    }`}
                >
                  <div className="flex items-center justify-center gap-2">
                    <Calendar className="w-4 h-4" />
                    Depreciation Schedules ({filteredSchedules.length})
                  </div>
                </button>
                <button
                  onClick={() => setActiveTab('entries')}
                  className={`flex-1 px-3 py-2 font-medium transition-colors ${activeTab === 'entries'
                      ? 'bg-orange-600 text-white'
                      : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                    }`}
                >
                  <div className="flex items-center justify-center gap-2">
                    <TrendingDown className="w-4 h-4" />
                    Depreciation Entries ({filteredEntries.length})
                  </div>
                </button>
              </div>

              {/* Schedules Tab */}
              {activeTab === 'schedule' && (
                <div className="overflow-x-auto">
                  <DataGrid search={false}>
                    <thead>
                      <tr>
                        <th>Asset Details</th>
                        <th>Method</th>
                        <th className="text-right">Purchase Value</th>
                        <th className="text-right">Monthly Depreciation</th>
                        <th className="text-right">Accumulated</th>
                        <th className="text-right">Net Book Value</th>
                        <th className="text-center">Remaining Life</th>
                        <th className="text-center">Status</th>
                        <th className="text-center">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredSchedules.map((schedule) => (
                        <React.Fragment key={schedule.id}>
                          <tr>
                            <td>
                              <div className="flex items-center gap-2">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => toggleAssetExpansion(schedule.assetId)}
                                >
                                  {expandedAsset === schedule.assetId ? (
                                    <ChevronDown className="w-4 h-4 text-gray-600" />
                                  ) : (
                                    <ChevronRight className="w-4 h-4 text-gray-600" />
                                  )}
                                </Button>
                                <div>
                                  <div className="font-medium text-gray-900">{schedule.assetName}</div>
                                  <div className="text-gray-600 font-mono">{schedule.assetCode}</div>
                                  <div className="text-xs text-gray-500">{schedule.category}</div>
                                </div>
                              </div>
                            </td>
                            <td>
                              <div className="text-gray-900">{schedule.depreciationMethod}</div>
                              <div className="text-xs text-gray-600">{schedule.usefulLife} years</div>
                            </td>
                            <td className="text-right text-gray-900 font-medium">
                              {formatCurrency(schedule.purchaseValue)}
                            </td>
                            <td className="text-right text-orange-600 font-medium">
                              {formatCurrency(schedule.monthlyDepreciation)}
                            </td>
                            <td className="text-right text-red-600 font-medium">
                              {formatCurrency(schedule.accumulatedDepreciation)}
                            </td>
                            <td className="text-right text-green-600 font-medium">
                              {formatCurrency(schedule.netBookValue)}
                            </td>
                            <td className="text-center text-gray-900">
                              {Number(schedule.remainingLife ?? 0).toFixed(1)} years
                            </td>
                            <td className="text-center">
                              {getStatusBadge(schedule.status)}
                            </td>
                            <td>
                              <div className="flex items-center justify-center gap-2">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleViewSchedule(schedule)}
                                  className="h-7 w-7"
                                  title="View Schedule">
                                  <Eye />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handlePauseSchedule(schedule)}
                                  disabled={pausingId === schedule.assetId || schedule.status !== 'Active'}
                                  className="h-7 w-7"
                                  title="Pause Depreciation">
                                  <Pause />
                                </Button>
                              </div>
                            </td>
                          </tr>
                          {expandedAsset === schedule.assetId && (
                            <tr className="bg-gray-50">
                              <td colSpan={9}>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                                  <div className="space-y-2">
                                    <div className="font-semibold text-gray-700">Schedule Details</div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-600">Start Date:</span>
                                      <span className="text-gray-900">{dateText(schedule.startDate)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-600">End Date:</span>
                                      <span className="text-gray-900">{dateText(schedule.endDate)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-600">Salvage Value:</span>
                                      <span className="text-gray-900">{formatCurrency(schedule.salvageValue)}</span>
                                    </div>
                                  </div>
                                  <div className="space-y-2">
                                    <div className="font-semibold text-gray-700">Depreciation Rates</div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-600">Annual:</span>
                                      <span className="text-gray-900">{formatCurrency(schedule.annualDepreciation)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-600">Monthly:</span>
                                      <span className="text-gray-900">{formatCurrency(schedule.monthlyDepreciation)}</span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-600">Rate:</span>
                                      <span className="text-gray-900">
                                        {percentText(schedule.annualDepreciation, schedule.purchaseValue, 2)}%
                                      </span>
                                    </div>
                                  </div>
                                  <div className="space-y-2">
                                    <div className="font-semibold text-gray-700">Current Status</div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-600">Depreciated:</span>
                                      <span className="text-gray-900">
                                        {percentText(schedule.accumulatedDepreciation, schedule.purchaseValue, 1)}%
                                      </span>
                                    </div>
                                    <div className="flex justify-between">
                                      <span className="text-gray-600">Remaining:</span>
                                      <span className="text-gray-900">
                                        {percentText(schedule.purchaseValue - schedule.accumulatedDepreciation, schedule.purchaseValue, 1)}%
                                      </span>
                                    </div>
                                    <div className="w-full bg-gray-200 rounded-full h-2 mt-2">
                                      <div
                                        className="bg-orange-500 h-2 rounded-full"
                                        style={{
                                          width: `${percentText(schedule.accumulatedDepreciation, schedule.purchaseValue, 1)}%`
                                        }}
                                      />
                                    </div>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </DataGrid>
                </div>
              )}

              {/* Entries Tab */}
              {activeTab === 'entries' && (
                <div className="overflow-x-auto">
                  <DataGrid search={false} emptyText={null}>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Asset Name</th>
                        <th>Period</th>
                        <th className="text-right">Depreciation Amount</th>
                        <th className="text-right">Accumulated</th>
                        <th className="text-right">Net Book Value</th>
                        <th className="text-center">Journal Entry</th>
                        <th className="text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEntries.map((entry) => (
                        <tr key={entry.id}>
                          <td className="text-gray-900">
                            {dateText(entry.date)}
                          </td>
                          <td className="text-gray-700">{entry.assetName}</td>
                          <td className="text-gray-600">{entry.period}</td>
                          <td className="text-right text-orange-600 font-medium">
                            {formatCurrency(entry.depreciationAmount)}
                          </td>
                          <td className="text-right text-red-600 font-medium">
                            {formatCurrency(entry.accumulatedDepreciation)}
                          </td>
                          <td className="text-right text-green-600 font-medium">
                            {formatCurrency(entry.netBookValue)}
                          </td>
                          <td className="text-center text-gray-600 font-mono">
                            {entry.journalEntryId || '-'}
                          </td>
                          <td className="text-center">
                            {entry.posted ? (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-green-100 text-green-700 rounded text-xs">
                                <CheckCircle className="w-3 h-3" />
                                Posted
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-yellow-100 text-yellow-700 rounded text-xs">
                                <AlertTriangle className="w-3 h-3" />
                                Pending
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </DataGrid>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Manual Depreciation Entry Modal */}
      {manualEntryOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="bg-white rounded-lg w-full max-w-md">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200">
              <h2 className="text-base font-semibold text-gray-900">Manual Depreciation Entry</h2>
              <Button variant="ghost" size="icon" onClick={() => setManualEntryOpen(false)}>
                <X />
              </Button>
            </div>
            <div className="p-3 space-y-3">
              <label className="block text-sm">
                <span className="text-gray-700">Asset Code *</span>
                <input
                  value={manualForm.assetCode}
                  onChange={(e) => setManualForm({ ...manualForm, assetCode: e.target.value })}
                  placeholder="e.g. FA-0012"
                  className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="block text-sm">
                <span className="text-gray-700">Depreciation Amount ({currencySign()}) *</span>
                <input
                  type="number"
                  value={manualForm.amount}
                  onChange={(e) => setManualForm({ ...manualForm, amount: e.target.value })}
                  placeholder="0"
                  className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
            </div>
            <div className="flex justify-end gap-2 px-3 py-2 border-t border-gray-200">
              <Button variant="outline" onClick={() => setManualEntryOpen(false)}>
                Cancel
              </Button>
              <Button onClick={submitManualEntry} disabled={manualSaving}>
                {manualSaving ? 'Recording…' : 'Record Entry'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* View Schedule Modal — month-by-month breakdown derived from fetched asset data */}
      {scheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="bg-white rounded-lg w-full max-w-3xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200">
              <div>
                <h2 className="text-base font-semibold text-gray-900">
                  Depreciation Schedule — {scheduleModal.assetName}
                </h2>
                <p className="text-sm text-gray-600 font-mono">{scheduleModal.assetCode}</p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setScheduleModal(null)}>
                <X />
              </Button>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 px-3 py-2 border-b border-gray-200 text-sm">
              <div>
                <div className="text-gray-500">Method</div>
                <div className="font-medium text-gray-900">{scheduleModal.depreciationMethod}</div>
              </div>
              <div>
                <div className="text-gray-500">Purchase Value</div>
                <div className="font-medium text-gray-900">{formatCurrency(scheduleModal.purchaseValue)}</div>
              </div>
              <div>
                <div className="text-gray-500">Salvage Value</div>
                <div className="font-medium text-gray-900">{formatCurrency(scheduleModal.salvageValue)}</div>
              </div>
              <div>
                <div className="text-gray-500">Monthly Depreciation</div>
                <div className="font-medium text-gray-900">{formatCurrency(scheduleModal.monthlyDepreciation)}</div>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto">
              <DataGrid search={false}>
                <thead className="sticky top-0">
                  <tr>
                    <th>Period</th>
                    <th className="text-right">Depreciation</th>
                    <th className="text-right">Accumulated</th>
                    <th className="text-right">Net Book Value</th>
                  </tr>
                </thead>
                <tbody>
                  {buildMonthlyBreakdown(scheduleModal).map((row, idx) => (
                    <tr key={idx}>
                      <td className="text-gray-900">{row.period}</td>
                      <td className="text-right text-orange-600">{formatCurrency(row.depreciation)}</td>
                      <td className="text-right text-red-600">{formatCurrency(row.accumulated)}</td>
                      <td className="text-right text-green-600">{formatCurrency(row.netBookValue)}</td>
                    </tr>
                  ))}
                  {buildMonthlyBreakdown(scheduleModal).length === 0 && (
                    <tr>
                      <td colSpan={4} className="text-center text-gray-500">
                        No depreciation schedule can be derived (missing monthly rate or life).
                      </td>
                    </tr>
                  )}
                </tbody>
              </DataGrid>
            </div>
            <div className="flex justify-end gap-2 px-3 py-2 border-t border-gray-200">
              <Button
                variant="outline"
                onClick={() =>
                  exportToCsv(
                    `depreciation-schedule-${scheduleModal.assetCode}`,
                    buildMonthlyBreakdown(scheduleModal) as unknown as Record<string, unknown>[],
                  )
                }>
                <Download />
                Export
              </Button>
              <Button
                variant="outline"
                onClick={() => setScheduleModal(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
