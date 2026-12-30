'use client';

export const dynamic = 'force-dynamic';

import { Button } from '@/components/ui/button';
import { useRouter } from 'next/navigation';
import React, { useState, useMemo, useEffect } from 'react';
import {
  Plus,
  Search,
  Download,
  Filter,
  X,
  CheckCircle,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import { DataTable, Column } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { commonMastersService } from '@/services/common-masters.service';
import { exportToCsv } from '@/lib/export';

const DEFAULT_COMPANY_ID = '1';

interface VendorCategory {
  id: string;
  categoryName: string;
  description: string;
  vendorsCount: number;
  isActive: boolean;
}

const toCategory = (c: any): VendorCategory => ({
  id: String(c.id ?? ''),
  categoryName: c.name ?? '',
  description: c.description ?? '',
  vendorsCount: Number(c.vendorsCount ?? 0),
  isActive: c.isActive ?? true,
});

export default function VendorCategoryMasterPage() {
  const router = useRouter();
  const [categories, setCategories] = useState<VendorCategory[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('all');
  const [showFilters, setShowFilters] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' | 'info' } | null>(null);

  // Fetch vendor categories from the live backend, mapping the raw API shape into the page's model.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await commonMastersService.getAllVendorCategories(DEFAULT_COMPANY_ID)) as any[];
        const mapped = raw.map(toCategory);
        if (!cancelled) setCategories(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load vendor categories');
          setCategories([]);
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

  // Auto-dismiss toast after 3 seconds
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 3000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  const showToast = (message: string, type: 'success' | 'error' | 'info') => {
    setToast({ message, type });
  };

  const reloadCategories = async () => {
    try {
      const raw = (await commonMastersService.getAllVendorCategories(DEFAULT_COMPANY_ID)) as any[];
      const mapped = raw.map(toCategory);
      setCategories(mapped);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reload vendor categories', 'error');
    }
  };

  const handleEditCategory = async (category: VendorCategory) => {
    const newName = window.prompt('Update category name', category.categoryName);
    if (newName === null) return;
    const trimmed = newName.trim();
    if (!trimmed) {
      showToast('Category name is required', 'error');
      return;
    }
    const description = window.prompt('Description', category.description) ?? category.description;
    try {
      await commonMastersService.updateVendorCategory(category.id, { name: trimmed, description });
      await reloadCategories();
      showToast(`Updated category: ${trimmed}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update category', 'error');
    }
  };

  const handleExport = () => {
    exportToCsv('vendor-category-master', filteredData);
    showToast('Exporting vendor categories data...', 'success');
  };

  const handleAddCategory = async () => {
    const name = window.prompt('New vendor category name', '');
    if (name === null) return;
    const trimmed = name.trim();
    if (!trimmed) {
      showToast('Category name is required', 'error');
      return;
    }
    const description = window.prompt('Description', '') ?? '';
    try {
      await commonMastersService.createVendorCategory({ name: trimmed, description, companyId: DEFAULT_COMPANY_ID });
      await reloadCategories();
      showToast(`Created category: ${trimmed}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create category', 'error');
    }
  };

  const handleDeleteCategory = async (category: VendorCategory) => {
    if (!confirm(`Delete ${category.categoryName}? This affects ${category.vendorsCount} vendors.`)) return;
    try {
      await commonMastersService.deleteVendorCategory(category.id);
      await reloadCategories();
      showToast(`Deleted category: ${category.categoryName}`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete category', 'error');
    }
  };

  const filteredData = useMemo(() => {
    return categories.filter(category => {
      const matchesSearch =
        (category.categoryName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (category.description ?? '').toLowerCase().includes(searchTerm.toLowerCase());

      const matchesType = filterType === 'all' || (category.isActive ? 'active' : 'inactive') === filterType;

      return matchesSearch && matchesType;
    });
  }, [categories, searchTerm, filterType]);

  const columns: Column<VendorCategory>[] = [
    {
      id: 'category',
      header: 'Category',
      accessor: 'categoryName',
      sortable: true,
      render: (value, row) => (
        <div>
          <div className="font-medium text-gray-900">{value}</div>
          <div className="text-xs text-gray-500">{row.description}</div>
        </div>
      )
    },
    {
      id: 'usage',
      header: 'Vendors',
      accessor: 'vendorsCount',
      sortable: true,
      render: (value) => `${value} ${value === 1 ? 'vendor' : 'vendors'}`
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
              handleEditCategory(row);
            }}
          >
            Edit
          </button>
          <button
            className="text-green-600 hover:text-green-800 text-sm font-medium"
            onClick={(e) => {
              e.stopPropagation();
              router.push('/common-masters/vendor-master');
            }}
          >
            Vendors
          </button>
          <button
            className="text-red-600 hover:text-red-800 text-sm font-medium"
            onClick={(e) => {
              e.stopPropagation();
              handleDeleteCategory(row);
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
    setFilterType('all');
  };

  const activeFilterCount = [
    filterType !== 'all',
    searchTerm !== ''
  ].filter(Boolean).length;

  const stats = {
    total: categories.length,
    active: categories.filter((c) => c.isActive).length,
    vendors: categories.reduce((sum, c) => sum + c.vendorsCount, 0),
    empty: categories.filter((c) => !c.vendorsCount).length,
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-white border border-gray-200">
      <div className="flex-1 overflow-y-auto">
        <div className="px-3 py-2 space-y-3">
          {/* Toast Notification */}
          {toast && (
            <div className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-3 py-2 rounded-lg shadow-xl ${
              toast.type === 'success' ? 'bg-green-50 text-green-800 border border-green-200' :
              toast.type === 'error' ? 'bg-red-50 text-red-800 border border-red-200' :
              'bg-blue-50 text-blue-800 border border-blue-200'
            }`}>
              {toast.type === 'success' && <CheckCircle className="w-4 h-4" />}
              {toast.type === 'error' && <XCircle className="w-4 h-4" />}
              {toast.type === 'info' && <AlertCircle className="w-4 h-4" />}
              <span className="font-medium">{toast.message}</span>
            </div>
          )}

          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
                Vendor Category Master
              </h1>
              <p className="text-gray-600 mt-1">Group vendors by what they supply</p>
            </div>
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            onClick={handleExport}
          >
            <Download />
            <span>Export</span>
          </Button>
          <Button
            onClick={handleAddCategory}
          >
            <Plus />
            <span>Add Category</span>
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="text-sm text-gray-600 mb-1">Total Categories</div>
          <div className="text-xl font-semibold text-gray-900">{stats.total}</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="text-sm text-gray-600 mb-1">Active</div>
          <div className="text-xl font-semibold text-gray-900">{stats.active}</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="text-sm text-gray-600 mb-1">Vendors in a Category</div>
          <div className="text-xl font-semibold text-gray-900">{stats.vendors}</div>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="text-sm text-gray-600 mb-1">Categories without Vendors</div>
          <div className="text-xl font-semibold text-gray-900">{stats.empty}</div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <div className="flex items-center gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search vendor categories by name or description..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`inline-flex items-center gap-2 px-4 py-2 border rounded-lg transition-colors ${
              showFilters ? 'bg-blue-50 border-blue-300 text-blue-700' : 'border-gray-300 hover:bg-gray-50'
            }`}
          >
            <Filter className="w-4 h-4" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex items-center justify-center w-5 h-5 text-xs font-semibold text-white bg-blue-600 rounded-full">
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
          <div className="mt-3 pt-3 border-t border-gray-200 grid grid-cols-1 md:grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Status
              </label>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>
        )}
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading vendor categories…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && categories.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No vendor categories found.
        </div>
      )}

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <DataTable
          importer="vendor-categories"
          data={filteredData}
          columns={columns}
          pagination={{
            enabled: true,
            pageSize: 10
          }}
          sorting={{
            enabled: true,
            defaultSort: { column: 'category', direction: 'asc' }
          }}
          emptyMessage="No vendor categories found"
          emptyDescription="Try adjusting your search or filters to find what you're looking for."
        />
      </div>
        </div>
      </div>
    </div>
  );
}
