'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText, percentText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import {
  Target,
  TrendingUp,
  TrendingDown,
  AlertCircle,
  Plus,
  Search,
  Filter,
  Download,
  Edit,
  Eye,
  Copy,
  Lock,
  Unlock,
  CheckCircle,
  XCircle,
  X
} from 'lucide-react';
import { FinanceService } from '@/services/finance.service';
import { neutralizeCsvFormulas } from '@/lib/csv';
import { lookup } from '@/lib/lookup';

interface Budget {
  id: string;
  budgetCode: string;
  budgetName: string;
  fiscalYear: string;
  department: string;
  costCenter: string;
  budgetType: 'Operating' | 'Capital' | 'Cash' | 'Master';
  totalBudget: number;
  allocated: number;
  spent: number;
  remaining: number;
  variance: number;
  variancePercent: number;
  status: 'Draft' | 'Approved' | 'Active' | 'Locked' | 'Closed';
  startDate: string;
  endDate: string;
  approvedBy?: string;
  approvedDate?: string;
  revisions: number;
}

export default function BudgetsPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [isExporting, setIsExporting] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const [budgets, setBudgets] = useState<Budget[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Create / edit modal state
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionInfo, setActionInfo] = useState<string | null>(null);
  const [viewBudget, setViewBudget] = useState<Budget | null>(null);
  const [form, setForm] = useState({
    budgetName: '',
    budgetCode: '',
    fiscalYear: '',
    department: '',
    costCenter: '',
    budgetType: 'Operating' as Budget['budgetType'],
    totalBudget: '',
    startDate: '',
    endDate: '',
  });

  const load = React.useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const raw = (await FinanceService.getBudgets()) as any[];
      const typeMap: Record<string, Budget['budgetType']> = {
        'Operating Budget': 'Operating',
        'Capital Budget': 'Capital',
        'Cash Budget': 'Cash',
        'Master Budget': 'Master',
      };
      const statusMap: Record<string, Budget['status']> = {
        Draft: 'Draft',
        Submitted: 'Draft',
        Approved: 'Approved',
        Active: 'Active',
        Locked: 'Locked',
        Closed: 'Closed',
        Revised: 'Active',
      };
      const mapped: Budget[] = raw.map((b) => ({
        id: b.id,
        budgetCode: b.budgetCode,
        budgetName: b.budgetName,
        fiscalYear: b.fiscalYear ?? '',
        department: b.department ?? '',
        costCenter: b.costCenter ?? '',
        budgetType: typeMap[b.budgetType] ?? 'Operating',
        totalBudget: Number(b.totalBudget ?? 0),
        allocated: Number(b.allocated ?? b.totalBudget ?? 0),
        spent: Number(b.spent ?? 0),
        remaining: Number(b.remaining ?? 0),
        variance: Number(b.variance ?? 0),
        variancePercent: Number(b.variancePercent ?? 0),
        status: statusMap[b.status] ?? 'Draft',
        startDate: b.startDate ?? '',
        endDate: b.endDate ?? '',
        approvedBy: b.approvedBy ?? undefined,
        approvedDate: b.approvedDate ?? undefined,
        revisions: Number(b.revisions ?? 0),
      }));
      setBudgets(mapped);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load budgets');
      setBudgets([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Handler Functions
  const resetForm = () => {
    setForm({
      budgetName: '',
      budgetCode: '',
      fiscalYear: '',
      department: '',
      costCenter: '',
      budgetType: 'Operating',
      totalBudget: '',
      startDate: '',
      endDate: '',
    });
  };

  const handleCreateBudget = () => {
    setEditingId(null);
    resetForm();
    setFormError(null);
    setShowModal(true);
  };

  // Multi-year planning links here with ?new=1 to start a budget directly.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('year')) setYearFilter(params.get('year') ?? '');
    if (params.get('new') === '1') handleCreateBudget();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmitBudget = async () => {
    if (!form.budgetName.trim() || !form.totalBudget) {
      setFormError('Budget name and total budget are required.');
      return;
    }
    const payload: any = {
      budgetName: (form.budgetName ?? '').trim(),
      budgetCode: (form.budgetCode ?? '').trim() || undefined,
      fiscalYear: (form.fiscalYear ?? '').trim() || undefined,
      department: (form.department ?? '').trim() || undefined,
      costCenter: (form.costCenter ?? '').trim() || undefined,
      budgetType: `${form.budgetType} Budget`,
      totalBudgetedAmount: Number(form.totalBudget),
      startDate: form.startDate || undefined,
      endDate: form.endDate || undefined,
    };
    setSubmitting(true);
    setFormError(null);
    try {
      if (editingId) {
        await FinanceService.updateBudget(editingId, payload);
      } else {
        await FinanceService.createBudget(payload);
      }
      setShowModal(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save budget');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteBudget = async (budget: Budget) => {
    if (!window.confirm(`Delete budget "${budget.budgetName}"? This cannot be undone.`)) return;
    setActionError(null);
    try {
      await FinanceService.deleteBudget(budget.id);
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete budget');
    }
  };

  const handleExportBudgets = () => {
    setIsExporting(true);
    setTimeout(() => {
      // Prepare CSV data with all budget fields
      const csvHeaders = [
        'Budget Code',
        'Budget Name',
        'Fiscal Year',
        'Department',
        'Cost Center',
        'Budget Type',
        'Total Budget',
        'Allocated',
        'Spent',
        'Remaining',
        'Variance',
        'Variance %',
        'Status',
        'Start Date',
        'End Date',
        'Approved By',
        'Approved Date',
        'Revisions',
        'Utilization %'
      ].join(',');

      const csvRows = filteredBudgets.map(budget => [
        budget.budgetCode,
        `"${budget.budgetName}"`,
        budget.fiscalYear,
        `"${budget.department}"`,
        budget.costCenter,
        budget.budgetType,
        budget.totalBudget,
        budget.allocated,
        budget.spent,
        budget.remaining,
        budget.variance,
        budget.variancePercent,
        budget.status,
        budget.startDate,
        budget.endDate,
        budget.approvedBy || 'N/A',
        budget.approvedDate || 'N/A',
        budget.revisions,
        percentText(budget.spent, budget.totalBudget, 2)
      ].join(','));

      const csvContent = [csvHeaders, ...csvRows].join('\n');

      // Create and download the CSV file
      const blob = new Blob([neutralizeCsvFormulas(csvContent)], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', `budgets_export_${new Date().toISOString().split('T')[0]}.csv`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setIsExporting(false);
      setActionInfo(`Successfully exported ${filteredBudgets.length} budget(s) to CSV.`);
      setTimeout(() => setActionInfo(null), 3500);
    }, 500);
  };

  const handleViewBudget = (budget: Budget) => {
    setViewBudget(budget);
  };

  const handleEditBudget = (budget: Budget) => {
    if (budget.status === 'Locked' || budget.status === 'Closed') {
      setActionError(
        `Budget "${budget.budgetName}" is ${(budget.status ?? '').toLowerCase()} and cannot be edited. Unlock it first.`,
      );
      return;
    }
    setEditingId(budget.id);
    setForm({
      budgetName: budget.budgetName,
      budgetCode: budget.budgetCode,
      fiscalYear: budget.fiscalYear,
      department: budget.department,
      costCenter: budget.costCenter,
      budgetType: budget.budgetType,
      totalBudget: String(budget.totalBudget),
      startDate: budget.startDate ? String(budget.startDate).slice(0, 10) : '',
      endDate: budget.endDate ? String(budget.endDate).slice(0, 10) : '',
    });
    setFormError(null);
    setShowModal(true);
  };

  const handleCopyBudget = async (budget: Budget) => {
    if (!window.confirm(`Create a copy of "${budget.budgetName}" as a new Draft budget?`)) return;
    setActionError(null);
    try {
      await FinanceService.createBudget({
        budgetName: `${budget.budgetName} (Copy)`,
        fiscalYear: budget.fiscalYear || undefined,
        department: budget.department || undefined,
        costCenter: budget.costCenter || undefined,
        budgetType: budget.budgetType,
        totalBudget: budget.totalBudget,
        startDate: budget.startDate || undefined,
        endDate: budget.endDate || undefined,
        status: 'Draft',
      });
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to copy budget');
    }
  };

  const handleLockBudget = async (budget: Budget) => {
    if (!window.confirm(`Lock budget "${budget.budgetName}"? It will become read-only.`)) return;
    setActionError(null);
    try {
      await FinanceService.updateBudget(budget.id, { status: 'Locked' });
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to lock budget');
    }
  };

  const handleUnlockBudget = async (budget: Budget) => {
    if (!window.confirm(`Unlock budget "${budget.budgetName}"?`)) return;
    setActionError(null);
    try {
      await FinanceService.updateBudget(budget.id, { status: 'Active' });
      await load();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to unlock budget');
    }
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePreviousPage = () => {
    if (currentPage > 1) {
      handlePageChange(currentPage - 1);
    }
  };

  const handleNextPage = () => {
    const totalPages = Math.ceil(filteredBudgets.length / itemsPerPage);
    if (currentPage < totalPages) {
      handlePageChange(currentPage + 1);
    }
  };

  const filteredBudgets = budgets.filter(budget => {
    const matchesSearch =
      (budget.budgetName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (budget.budgetCode ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (budget.department ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesType = (typeFilter === 'all' || budget.budgetType === typeFilter) && (!yearFilter || budget.fiscalYear === yearFilter);
    const matchesStatus = statusFilter === 'all' || budget.status === statusFilter;
    const matchesDepartment = departmentFilter === 'all' || budget.department === departmentFilter;

    return matchesSearch && matchesType && matchesStatus && matchesDepartment;
  });

  // Calculate statistics
  const totalBudgeted = budgets
    .filter(b => b.status === 'Active')
    .reduce((sum, b) => sum + (Number(b.totalBudget) || 0), 0);

  const totalSpent = budgets
    .filter(b => b.status === 'Active')
    .reduce((sum, b) => sum + (Number(b.spent) || 0), 0);

  const totalRemaining = budgets
    .filter(b => b.status === 'Active')
    .reduce((sum, b) => sum + (Number(b.remaining) || 0), 0);

  const overBudgetCount = budgets.filter(b => b.remaining < 0).length;

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(Math.abs(amount));
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      Draft: 'bg-gray-500/20 text-gray-400 border-gray-500/50',
      Approved: 'bg-blue-500/20 text-blue-400 border-blue-500/50',
      Active: 'bg-green-500/20 text-green-400 border-green-500/50',
      Locked: 'bg-orange-500/20 text-orange-400 border-orange-500/50',
      Closed: 'bg-red-500/20 text-red-400 border-red-500/50'
    };
    const icons = {
      Draft: Edit,
      Approved: CheckCircle,
      Active: Target,
      Locked: Lock,
      Closed: XCircle
    };
    const Icon = lookup(icons, status);

    return (
      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium border ${styles[status as keyof typeof styles]}`}>
        <Icon className="w-3 h-3" />
        {status}
      </span>
    );
  };

  const getBudgetTypeBadge = (type: string) => {
    const colors = {
      Operating: 'bg-blue-500/20 text-blue-400',
      Capital: 'bg-purple-500/20 text-purple-400',
      Cash: 'bg-green-500/20 text-green-400',
      Master: 'bg-orange-500/20 text-orange-400'
    };

    return (
      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${colors[type as keyof typeof colors]}`}>
        {type}
      </span>
    );
  };

  const getUtilizationPercentage = (spent: number, total: number) => {
    return percentText(spent, total, 1);
  };

  const getUtilizationColor = (spent: number, total: number) => {
    const percent = (spent / total) * 100;
    if (percent > 100) return 'bg-red-500';
    if (percent > 90) return 'bg-orange-500';
    if (percent > 75) return 'bg-yellow-500';
    return 'bg-green-500';
  };

  return (
    <div className="p-3 bg-gray-900">
      <div className="w-full space-y-2">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-white mb-2">Budget Management</h1>
            <p className="text-gray-400">Create, track, and manage organizational budgets</p>
          </div>
          <Button
            onClick={handleCreateBudget}
          >
            <Plus />
            Create Budget
          </Button>
        </div>

        {isLoading && (
          <div className="flex items-center gap-2 rounded-lg border border-blue-500/40 bg-blue-500/10 px-3 py-2 text-sm text-blue-300">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-400 border-t-transparent" />
            Loading budgets…
          </div>
        )}
        {loadError && !isLoading && (
          <div className="flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            <AlertCircle className="h-4 w-4" />
            {loadError}
          </div>
        )}
        {actionError && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
            <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4" />{actionError}</span>
            <button onClick={() => setActionError(null)} className="text-red-300 hover:text-red-100">✕</button>
          </div>
        )}
        {actionInfo && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-green-500/40 bg-green-500/10 px-3 py-2 text-sm text-green-300">
            <span className="flex items-center gap-2"><CheckCircle className="h-4 w-4" />{actionInfo}</span>
            <button onClick={() => setActionInfo(null)} className="text-green-300 hover:text-green-100">✕</button>
          </div>
        )}

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="bg-primary-600 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between mb-2">
              <Target className="w-5 h-5 opacity-80" />
              <TrendingUp className="w-4 h-4" />
            </div>
            <div className="text-xl font-semibold mb-1">{formatCurrency(totalBudgeted)}</div>
            <div className="text-blue-100 text-sm">Total Budgeted</div>
            <div className="mt-2 text-xs text-blue-100">
              {budgets.filter(b => b.status === 'Active').length} active budgets
            </div>
          </div>

          <div className="bg-orange-600 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between mb-2">
              <TrendingDown className="w-5 h-5 opacity-80" />
              <AlertCircle className="w-4 h-4" />
            </div>
            <div className="text-xl font-semibold mb-1">{formatCurrency(totalSpent)}</div>
            <div className="text-orange-100 text-sm">Total Spent</div>
            <div className="mt-2 text-xs text-orange-100">
              {percentText(totalSpent, totalBudgeted, 1)}% utilized
            </div>
          </div>

          <div className="bg-green-600 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between mb-2">
              <CheckCircle className="w-5 h-5 opacity-80" />
              <TrendingUp className="w-4 h-4" />
            </div>
            <div className="text-xl font-semibold mb-1">{formatCurrency(totalRemaining)}</div>
            <div className="text-green-100 text-sm">Total Remaining</div>
            <div className="mt-2 text-xs text-green-100">Available for allocation</div>
          </div>

          <div className="bg-red-600 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between mb-2">
              <AlertCircle className="w-5 h-5 opacity-80" />
              <XCircle className="w-4 h-4" />
            </div>
            <div className="text-xl font-semibold mb-1">{overBudgetCount}</div>
            <div className="text-red-100 text-sm">Over Budget</div>
            <div className="mt-2 text-xs text-red-100">Requires attention</div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[300px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search by budget name, code, or department..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-full pl-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              {yearFilter && (
                <button onClick={() => setYearFilter('')} className="mt-2 text-xs text-green-400 hover:underline">
                  Showing fiscal year {yearFilter} only. Show all years
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-gray-400" />
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Types</option>
                <option value="Operating">Operating</option>
                <option value="Capital">Capital</option>
                <option value="Cash">Cash</option>
                <option value="Master">Master</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-gray-400" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Status</option>
                <option value="Draft">Draft</option>
                <option value="Approved">Approved</option>
                <option value="Active">Active</option>
                <option value="Locked">Locked</option>
                <option value="Closed">Closed</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-gray-400" />
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Departments</option>
                <option value="Operations">Operations</option>
                <option value="Finance">Finance</option>
                <option value="Marketing">Marketing</option>
                <option value="IT">IT</option>
                <option value="Sales">Sales</option>
                <option value="Human Resources">Human Resources</option>
                <option value="Engineering">Engineering</option>
                <option value="Facilities">Facilities</option>
              </select>
            </div>

            <Button
              variant="outline"
              onClick={handleExportBudgets}
              disabled={isExporting}
            >
              <Download />
              {isExporting ? 'Exporting...' : 'Export'}
            </Button>
          </div>
        </div>

        {/* Budgets Table */}
        <div className="bg-gray-800/50 rounded-lg border border-gray-700 overflow-hidden">
          <div className="overflow-x-auto">
            <DataGrid search={false} emptyText={null}>
              <thead>
                <tr>
                  <th>Budget Details</th>
                  <th>Type</th>
                  <th>Department</th>
                  <th className="text-right">Total Budget</th>
                  <th className="text-right">Spent</th>
                  <th className="text-right">Remaining</th>
                  <th className="text-center">Utilization</th>
                  <th className="text-center">Status</th>
                  <th className="text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredBudgets.map((budget) => {
                  const utilizationPercent = parseFloat(getUtilizationPercentage(budget.spent, budget.totalBudget));
                  const isOverBudget = budget.remaining < 0;

                  return (
                    <tr key={budget.id} className="hover:bg-gray-800/50">
                      <td>
                        <div>
                          <div className="font-medium text-white">{budget.budgetName}</div>
                          <div className="text-gray-400 font-mono">{budget.budgetCode}</div>
                          <div className="text-xs text-gray-500 mt-1">
                            {dateText(budget.startDate)} - {dateText(budget.endDate)}
                          </div>
                        </div>
                      </td>
                      <td>
                        {getBudgetTypeBadge(budget.budgetType)}
                      </td>
                      <td>
                        <div className="text-white">{budget.department}</div>
                        <div className="text-xs text-gray-400">{budget.costCenter}</div>
                      </td>
                      <td className="text-right text-white font-medium">
                        {formatCurrency(budget.totalBudget)}
                      </td>
                      <td className="text-right">
                        <div className={`font-medium ${isOverBudget ? 'text-red-400' : 'text-orange-400'}`}>
                          {formatCurrency(budget.spent)}
                        </div>
                      </td>
                      <td className="text-right">
                        <div className={`font-medium ${isOverBudget ? 'text-red-400' : 'text-green-400'}`}>
                          {isOverBudget && '('}{formatCurrency(budget.remaining)}{isOverBudget && ')'}
                        </div>
                        {budget.variance !== 0 && (
                          <div className={`text-xs mt-1 ${budget.variance > 0 ? 'text-green-400' : 'text-red-400'}`}>
                            Variance: {budget.variance > 0 && '+'}{formatCurrency(budget.variance)}
                          </div>
                        )}
                      </td>
                      <td>
                        <div className="flex flex-col items-center">
                          <span className={`font-medium mb-1 ${utilizationPercent > 100 ? 'text-red-400' :
                              utilizationPercent > 90 ? 'text-orange-400' :
                                utilizationPercent > 75 ? 'text-yellow-400' :
                                  'text-green-400'
                            }`}>
                            {utilizationPercent.toFixed(1)}%
                          </span>
                          <div className="w-full bg-gray-700 rounded-full h-2">
                            <div
                              className={`h-2 rounded-full ${getUtilizationColor(budget.spent, budget.totalBudget)}`}
                              style={{ width: `${Math.min(utilizationPercent, 100)}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="text-center">
                        {getStatusBadge(budget.status)}
                        {budget.revisions > 0 && (
                          <div className="text-xs text-gray-400 mt-1">Rev {budget.revisions}</div>
                        )}
                      </td>
                      <td>
                        <div className="flex items-center justify-center gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleViewBudget(budget)}
                            className="h-7 w-7"
                            title="View Budget Details"
                          >
                            <Eye />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditBudget(budget)}
                            className="h-7 w-7"
                            title="Edit Budget"
                          >
                            <Edit />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleCopyBudget(budget)}
                            className="h-7 w-7"
                            title="Copy Budget"
                          >
                            <Copy />
                          </Button>
                          {budget.status === 'Active' ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleLockBudget(budget)}
                              className="h-7 w-7"
                              title="Lock Budget"
                            >
                              <Unlock />
                            </Button>
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleUnlockBudget(budget)}
                              className="h-7 w-7"
                              title="Unlock Budget"
                            >
                              <Lock />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteBudget(budget)}
                            className="h-7 w-7"
                            title="Delete Budget"
                          >
                            <XCircle />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </DataGrid>
          </div>

          {filteredBudgets.length === 0 && (
            <div className="text-center py-6">
              <Target className="w-5 h-5 text-gray-600 mb-2" />
              <p className="text-gray-400 text-base">No budgets found</p>
              <p className="text-gray-500 text-sm mt-2">Try adjusting your search or filters</p>
            </div>
          )}
        </div>

        {/* Pagination */}
        {filteredBudgets.length > 0 && (
          <div className="flex items-center justify-between bg-gray-800/50 rounded-lg p-3 border border-gray-700">
            <div className="text-gray-400 text-sm">
              Showing {Math.min((currentPage - 1) * itemsPerPage + 1, filteredBudgets.length)} - {Math.min(currentPage * itemsPerPage, filteredBudgets.length)} of {filteredBudgets.length} budgets
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={handlePreviousPage}
                disabled={currentPage === 1}
              >
                Previous
              </Button>
              {Array.from({ length: Math.ceil(filteredBudgets.length / itemsPerPage) }, (_, i) => i + 1).map(page => (
                <button
                  key={page}
                  onClick={() => handlePageChange(page)}
                  className={`px-4 py-2 rounded-lg transition-colors ${currentPage === page
                      ? 'bg-green-600 text-white'
                      : 'bg-gray-700 hover:bg-gray-600 text-white'
                    }`}
                >
                  {page}
                </button>
              ))}
              <Button
                variant="outline"
                onClick={handleNextPage}
                disabled={currentPage === Math.ceil(filteredBudgets.length / itemsPerPage)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-lg rounded-lg border border-gray-700 bg-gray-800 p-3">
            <h3 className="mb-2 text-sm font-semibold text-white">
              {editingId ? 'Edit Budget' : 'Create Budget'}
            </h3>
            {formError && (
              <div className="mb-2 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {formError}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-medium text-gray-400">Budget Name *</label>
                <input
                  type="text"
                  value={form.budgetName}
                  onChange={(e) => setForm({ ...form, budgetName: e.target.value })}
                  className="h-8 w-full bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Budget Code</label>
                <input
                  type="text"
                  value={form.budgetCode}
                  onChange={(e) => setForm({ ...form, budgetCode: e.target.value })}
                  placeholder="Auto if blank"
                  className="h-8 w-full bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Fiscal Year</label>
                <input
                  type="text"
                  value={form.fiscalYear}
                  onChange={(e) => setForm({ ...form, fiscalYear: e.target.value })}
                  placeholder="2025-26"
                  className="h-8 w-full bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Department</label>
                <input
                  type="text"
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="h-8 w-full bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Cost Center</label>
                <input
                  type="text"
                  value={form.costCenter}
                  onChange={(e) => setForm({ ...form, costCenter: e.target.value })}
                  className="h-8 w-full bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Budget Type</label>
                <select
                  value={form.budgetType}
                  onChange={(e) => setForm({ ...form, budgetType: e.target.value as Budget['budgetType'] })}
                  className="h-8 w-full bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="Operating">Operating</option>
                  <option value="Capital">Capital</option>
                  <option value="Cash">Cash</option>
                  <option value="Master">Master</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Total Budget *</label>
                <input
                  type="number"
                  value={form.totalBudget}
                  onChange={(e) => setForm({ ...form, totalBudget: e.target.value })}
                  className="h-8 w-full bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">Start Date</label>
                <input
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  className="h-8 w-full bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-gray-400">End Date</label>
                <input
                  type="date"
                  value={form.endDate}
                  onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                  className="h-8 w-full bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setShowModal(false)}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmitBudget}
                disabled={submitting}
              >
                {submitting ? 'Saving...' : editingId ? 'Update Budget' : 'Create Budget'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* View Budget Modal (from already-fetched data) */}
      {viewBudget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg border border-gray-700 bg-gray-800">
            <div className="flex items-center justify-between border-b border-gray-700 px-3 py-2">
              <div>
                <h2 className="text-base font-semibold text-white">{viewBudget.budgetName}</h2>
                <p className="text-sm text-gray-400 font-mono">{viewBudget.budgetCode}</p>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setViewBudget(null)} title="Close">
                <X />
              </Button>
            </div>
            <div className="px-3 py-3 grid grid-cols-2 gap-2 text-sm">
              {[
                ['Type', viewBudget.budgetType],
                ['Fiscal Year', viewBudget.fiscalYear || '-'],
                ['Department', viewBudget.department || '-'],
                ['Cost Center', viewBudget.costCenter || '-'],
                ['Status', viewBudget.status],
                ['Revisions', String(viewBudget.revisions)],
                ['Total Budget', formatCurrency(viewBudget.totalBudget)],
                ['Allocated', formatCurrency(viewBudget.allocated)],
                ['Spent', formatCurrency(viewBudget.spent)],
                ['Remaining', formatCurrency(viewBudget.remaining)],
                ['Variance', `${formatCurrency(viewBudget.variance)} (${viewBudget.variancePercent}%)`],
                ['Period', `${viewBudget.startDate ? dateText(viewBudget.startDate) : '-'} – ${viewBudget.endDate ? dateText(viewBudget.endDate) : '-'}`],
                ['Approved By', viewBudget.approvedBy || 'Pending'],
              ].map(([label, value]) => (
                <div key={label}>
                  <div className="text-gray-400">{label}</div>
                  <div className="font-medium text-white">{value}</div>
                </div>
              ))}
            </div>
            <div className="flex justify-end border-t border-gray-700 px-3 py-2">
              <Button variant="outline" onClick={() => setViewBudget(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
