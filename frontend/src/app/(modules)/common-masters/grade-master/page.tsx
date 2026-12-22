'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { Plus, Search, Download, Filter, X, TrendingUp, Award, DollarSign, Users, Calendar, Shield, CheckCircle, XCircle, AlertCircle } from 'lucide-react';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import type { Grade } from '@/data/common-masters/grades';
import { exportToCsv } from '@/lib/export';
import { commonMastersService } from '@/services/common-masters.service';

export default function GradeMasterPage() {
  const [grades, setGrades] = useState<Grade[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = await commonMastersService.getAllHrGrades();
        const mapped: Grade[] = raw.map((g: any) => ({
          id: g.id,
          gradeCode: g.gradeCode,
          gradeName: g.gradeName,
          level: g.level ?? 1,
          category: (g.category ?? 'staff') as any,
          salaryRange: {
            minSalary: g.minSalary ?? 0,
            maxSalary: g.maxSalary ?? 0,
            currency: g.currency ?? 'INR',
          },
          benefits: g.benefits ?? {
            pfApplicable: false,
            esiApplicable: false,
            gratuityApplicable: false,
            bonusApplicable: false,
            medicalInsurance: false,
          },
          leaveEntitlement: g.leaveEntitlement ?? {
            earnedLeave: 0,
            casualLeave: 0,
            sickLeave: 0,
          },
          perks: g.perks ?? [],
          probationPeriod: g.probationPeriod ?? 0,
          noticePeriod: g.noticePeriod ?? 0,
          appraisalCycle: (g.appraisalCycle ?? 'annual') as any,
          eligibleDesignations: g.eligibleDesignations ?? [],
          description: g.description ?? '',
          isActive: g.isActive ?? true,
          createdAt: g.createdAt ?? '',
          updatedAt: g.updatedAt ?? '',
        }));
        if (!cancelled) setGrades(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load grades');
          setGrades([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ message, type });
  };

  const handleEditGrade = (grade: Grade) => {
    showToast(`Editing grade: ${grade.gradeName}`, 'info');
  };

  const handleExport = () => {
    exportToCsv('grade-master', filteredData as unknown as Record<string, unknown>[]);
    showToast('Exporting grades...', 'success');
  };

  const handleAddGrade = () => {
    showToast('Opening Add Grade form...', 'info');
  };

  // Filtered data
  const filteredData = useMemo(() => {
    return grades.filter(grade => {
      const matchesSearch =
        (grade.gradeName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (grade.gradeCode ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (grade.description ?? '').toLowerCase().includes(searchTerm.toLowerCase());

      const matchesCategory = filterCategory === 'all' || grade.category === filterCategory;

      return matchesSearch && matchesCategory;
    });
  }, [grades, searchTerm, filterCategory]);

  const getCategoryColor = (category: string) => {
    const colors = {
      executive: 'bg-purple-100 text-purple-800',
      management: 'bg-blue-100 text-blue-800',
      supervisory: 'bg-green-100 text-green-800',
      staff: 'bg-yellow-100 text-yellow-800',
      worker: 'bg-orange-100 text-orange-800'
    };
    return colors[category as keyof typeof colors] || 'bg-gray-100 text-gray-800';
  };

  // Table columns
  const columns: Column<Grade>[] = [
    {
      id: 'code',
      header: 'Grade Code',
      accessor: 'gradeCode',
      sortable: true,
      width: 'w-28',
      render: (value) => <span className="font-mono font-semibold text-blue-600">{value}</span>
    },
    {
      id: 'name',
      header: 'Grade Name',
      accessor: 'gradeName',
      sortable: true,
      render: (value, row) => (
        <div>
          <div className="font-medium">{value}</div>
          <div className="text-xs text-gray-500">Level {row.level}</div>
        </div>
      )
    },
    {
      id: 'category',
      header: 'Category',
      accessor: 'category',
      sortable: true,
      render: (value) => (
        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getCategoryColor(value)} capitalize`}>
          {value}
        </span>
      )
    },
    {
      id: 'salary',
      header: 'Salary Range (Annual)',
      accessor: 'salaryRange',
      sortable: false,
      render: (value) => (
        <div className="text-sm">
          <div className="font-mono font-medium text-gray-900">
            ₹{((Number(value.minSalary) || 0) / 100000).toFixed(1)}L - ₹{((Number(value.maxSalary) || 0) / 100000).toFixed(1)}L
          </div>
          <div className="text-xs text-gray-500">
            Mid: ₹{((value.minSalary + value.maxSalary) / 200000).toFixed(1)}L
          </div>
        </div>
      )
    },
    {
      id: 'leaves',
      header: 'Leave Entitlement',
      accessor: 'leaveEntitlement',
      sortable: false,
      render: (value) => (
        <div className="text-xs text-gray-600">
          <div>EL: {value.earnedLeave} days</div>
          <div>CL: {value.casualLeave} days</div>
          <div>SL: {value.sickLeave} days</div>
        </div>
      )
    },
    {
      id: 'benefits',
      header: 'Benefits',
      accessor: 'benefits',
      sortable: false,
      render: (value) => (
        <div className="flex flex-wrap gap-1">
          {value.pfApplicable && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-green-100 text-green-800">
              PF
            </span>
          )}
          {value.esiApplicable && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-800">
              ESI
            </span>
          )}
          {value.gratuityApplicable && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-800">
              Gratuity
            </span>
          )}
          {value.medicalInsurance && (
            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-red-100 text-red-800">
              Medical
            </span>
          )}
        </div>
      )
    },
    {
      id: 'terms',
      header: 'Terms',
      accessor: 'probationPeriod',
      sortable: false,
      render: (_, row) => (
        <div className="text-xs text-gray-600">
          <div>Probation: {row.probationPeriod} mo</div>
          <div>Notice: {row.noticePeriod} mo</div>
          <div className="capitalize">Review: {row.appraisalCycle}</div>
        </div>
      )
    },
    {
      id: 'status',
      header: 'Status',
      accessor: 'isActive',
      sortable: true,
      render: (value) => (
        <StatusBadge
          status={value ? 'active' : 'inactive'}
          text={value ? 'Active' : 'Inactive'}
        />
      )
    },
    {
      id: 'actions',
      header: 'Actions',
      accessor: 'id',
      sortable: false,
      align: 'right',
      render: (_, row) => (
        <div className="flex items-center justify-end gap-2">
          <button
            className="text-blue-600 hover:text-blue-800 text-sm font-medium"
            onClick={(e) => {
              e.stopPropagation();
              handleEditGrade(row);
            }}
          >
            Edit
          </button>
          <button
            className="text-red-600 hover:text-red-800 text-sm font-medium"
            onClick={(e) => {
              e.stopPropagation();
              if (confirm(`Delete grade ${row.gradeName}?`)) {
                setGrades(prev => prev.filter(g => g.id !== row.id));
                showToast(`Deleted grade: ${row.gradeName}`, 'success');
              }
            }}
          >
            Delete
          </button>
        </div>
      )
    }
  ];

  const clearFilters = () => {
    setSearchTerm('');
    setFilterCategory('all');
  };

  const activeFilterCount = [
    filterCategory !== 'all',
    searchTerm !== ''
  ].filter(Boolean).length;

  // Statistics
  const stats = useMemo(() => {
    const totalPositions = grades.reduce((sum, g) => sum + (g.eligibleDesignations ?? []).length, 0);
    const avgSalary = grades.reduce((sum, g) =>
      sum + (g.salaryRange.minSalary + g.salaryRange.maxSalary) / 2, 0) / (grades.length || 1);

    return {
      totalGrades: grades.length,
      activeGrades: grades.filter(g => g.isActive).length,
      categories: Array.from(new Set(grades.map(g => g.category))).length,
      totalPositions,
      avgSalary: Math.round(avgSalary / 100000),
      withInsurance: grades.filter(g => g.benefits.medicalInsurance).length
    };
  }, [grades]);

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-gradient-to-br from-gray-50 via-purple-50 to-indigo-50">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 flex items-center gap-2 bg-white px-4 py-3 rounded-lg shadow-lg border-l-4 animate-slide-in"
             style={{ 
               borderLeftColor: toast.type === 'success' ? '#10b981' : toast.type === 'error' ? '#ef4444' : '#3b82f6',
               minWidth: '300px'
             }}>
          {toast.type === 'success' && <CheckCircle className="w-5 h-5 text-green-500" />}
          {toast.type === 'error' && <XCircle className="w-5 h-5 text-red-500" />}
          {toast.type === 'info' && <AlertCircle className="w-5 h-5 text-blue-500" />}
          <span className="text-sm text-gray-700">{toast.message}</span>
        </div>
      )}

      {isLoading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading grades…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="flex-none p-3 pb-4 space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Award className="w-7 h-7 text-purple-600" />
              Grade Master
            </h1>
            <p className="text-gray-600 mt-1">Manage employee grades, salary bands, and benefits structure</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={handleExport}
              className="inline-flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
            <Download className="w-4 h-4" />
            <span>Export</span>
          </button>
          <button
            onClick={handleAddGrade}
            className="inline-flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Add Grade</span>
          </button>
        </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-6 gap-2">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="text-sm text-gray-600 mb-1 flex items-center gap-1">
              <Award className="w-4 h-4" /> Total Grades
            </div>
            <div className="text-2xl font-bold text-gray-900">{stats.totalGrades}</div>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="text-sm text-gray-600 mb-1">Active Grades</div>
            <div className="text-2xl font-bold text-green-600">{stats.activeGrades}</div>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="text-sm text-gray-600 mb-1">Categories</div>
            <div className="text-2xl font-bold text-purple-600">{stats.categories}</div>
          </div>
          <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="text-sm text-gray-600 mb-1 flex items-center gap-1">
            <Users className="w-4 h-4" /> Designations
          </div>
          <div className="text-2xl font-bold text-blue-600">{stats.totalPositions}</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="text-sm text-gray-600 mb-1 flex items-center gap-1">
            <DollarSign className="w-4 h-4" /> Avg Salary
          </div>
          <div className="text-2xl font-bold text-orange-600">₹{stats.avgSalary}L</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="text-sm text-gray-600 mb-1 flex items-center gap-1">
            <Shield className="w-4 h-4" /> Insurance
          </div>
          <div className="text-2xl font-bold text-red-600">{stats.withInsurance}</div>
        </div>
      </div>
      </div>

      <div className="flex-1 overflow-hidden px-6">
        <div className="h-full flex flex-col bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="flex-none p-3 border-b border-gray-200">
            <div className="flex items-center gap-2">
              <div className="flex-1 relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search grades by name, code, or description..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                />
          </div>
              <button
                onClick={() => setShowFilters(!showFilters)}
                className={`inline-flex items-center gap-2 px-4 py-2 border rounded-lg transition-colors ${
                  showFilters ? 'bg-purple-50 border-purple-300 text-purple-700' : 'border-gray-300 hover:bg-gray-50'
                }`}
              >
                <Filter className="w-4 h-4" />
                <span>Filters</span>
                {activeFilterCount > 0 && (
                  <span className="inline-flex items-center justify-center w-5 h-5 text-xs font-bold text-white bg-purple-600 rounded-full">
                    {activeFilterCount}
                  </span>
                )}
              </button>
              {activeFilterCount > 0 && (
                <button
                  onClick={clearFilters}
                  className="inline-flex items-center gap-2 px-4 py-2 text-gray-600 hover:text-gray-900 transition-colors"
                >
                  <X className="w-4 h-4" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            {showFilters && (
              <div className="mt-4 pt-4 border-t border-gray-200 grid grid-cols-1 md:grid-cols-1 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Category
                  </label>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                >
                  <option value="all">All Categories</option>
                  <option value="executive">Executive</option>
                  <option value="management">Management</option>
                  <option value="supervisory">Supervisory</option>
                  <option value="staff">Staff</option>
                  <option value="worker">Worker</option>
                </select>
              </div>
            </div>
            )}
          </div>

          <div className="flex-1 overflow-auto">
            <DataTable
              data={filteredData}
              columns={columns}
              pagination={{
                enabled: true,
                pageSize: 12
              }}
              sorting={{
                enabled: true,
                defaultSort: { column: 'code', direction: 'asc' }
              }}
              emptyMessage="No grades found"
              emptyDescription="Try adjusting your search or filters to find what you're looking for."
            />
          </div>
        </div>
      </div>
    </div>
  );
}
