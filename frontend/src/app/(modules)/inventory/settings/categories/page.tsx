'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import {
  FolderTree,
  Plus,
  Edit2,
  Trash2,
  Eye,
  Search,
  Package
} from 'lucide-react';
import { commonMastersService } from '@/services/common-masters.service';

const COMPANY_ID = 'default-company-id';

interface Category {
  id: number | string;
  code: string;
  name: string;
  parentCategory?: string;
  description: string;
  itemCount: number;
  status: 'active' | 'inactive';
  createdDate: string;
  lastModified: string;
}

export default function InventoryCategoriesPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('active');

  const [categories, setCategories] = useState<Category[]>([]);

  // Create/edit modal state (replaces the interim window.prompt flow).
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [modalName, setModalName] = useState('');
  const [modalTargetId, setModalTargetId] = useState<number | string | null>(null);
  const [saving, setSaving] = useState(false);

  const mapCategory = (row: any): Category => ({
    id: row?.id ?? row?._id ?? '',
    code: row?.code ?? '',
    name: row?.name ?? '',
    parentCategory: row?.parentCategory ?? row?.parent?.name ?? undefined,
    description: row?.description ?? '',
    itemCount: row?.itemCount ?? 0,
    status: (row?.status ?? (row?.isActive === false ? 'inactive' : 'active')) as Category['status'],
    createdDate: row?.createdDate ?? row?.createdAt ?? '',
    lastModified: row?.lastModified ?? row?.updatedAt ?? '',
  });

  const fetchCategories = async () => {
    try {
      const rows = await commonMastersService.getAllItemCategories(COMPANY_ID);
      setCategories(Array.isArray(rows) ? rows.map(mapCategory) : []);
    } catch (error) {
      console.error('Failed to load categories', error);
      setCategories([]);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  const openCreateModal = () => {
    setModalMode('create');
    setModalTargetId(null);
    setModalName('');
  };

  const openEditModal = (category: Category) => {
    setModalMode('edit');
    setModalTargetId(category.id);
    setModalName(category.name);
  };

  const handleModalSubmit = async () => {
    const name = modalName.trim();
    if (!name) return;
    setSaving(true);
    try {
      if (modalMode === 'create') {
        await commonMastersService.createItemCategory({ name, companyId: COMPANY_ID });
      } else if (modalMode === 'edit' && modalTargetId !== null) {
        await commonMastersService.updateItemCategory(String(modalTargetId), { name });
      }
      setModalMode(null);
      await fetchCategories();
    } catch (error) {
      console.error('Failed to save category', error);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteCategory = async (id: number | string) => {
    try {
      await commonMastersService.deleteItemCategory(String(id));
      await fetchCategories();
    } catch (error) {
      console.error('Failed to delete category', error);
    }
  };

  const getStatusColor = (status: string) => {
    return status === 'active'
      ? 'text-green-600 bg-green-50 border-green-200'
      : 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const activeCategories = categories.filter(c => c.status === 'active').length;
  const totalItems = categories.reduce((sum, c) => sum + (Number(c.itemCount) || 0), 0);
  const parentCategories = categories.filter(c => !c.parentCategory).length;

  const filteredCategories = categories.filter(category => {
    const matchesSearch = (category.code ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (category.name ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = selectedStatus === 'all' || category.status === selectedStatus;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Inventory Categories</span>
          </h1>
          <p className="text-gray-600 mt-1">Manage inventory classification hierarchy</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button
            onClick={openCreateModal}
          >
            <Plus />
            <span>Add Category</span>
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <FolderTree className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{activeCategories}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Active Categories</div>
          <div className="text-xs text-gray-600 mt-1">Currently in Use</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Package className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalItems}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Items</div>
          <div className="text-xs text-gray-600 mt-1">Across All Categories</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <FolderTree className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{parentCategories}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Parent Categories</div>
          <div className="text-xs text-gray-600 mt-1">Top Level</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search categories..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
        </div>
      </div>

      {/* Categories Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Code</th>
                <th>Category Name</th>
                <th>Parent Category</th>
                <th>Description</th>
                <th>Item Count</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredCategories.map((category) => (
                <tr key={category.id}>
                  <td className="font-medium text-gray-900">
                    {category.code}
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{category.name}</div>
                  </td>
                  <td className="text-gray-600">
                    {category.parentCategory || '-'}
                  </td>
                  <td className="text-gray-600">
                    {category.description}
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Package className="w-4 h-4 text-gray-400" />
                      <span className="font-medium text-gray-900">{category.itemCount}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(category.status)}`}>
                      {(category.status ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <Button variant="outline" size="sm" onClick={() => openEditModal(category)}>
                        <Eye />
                        <span className="text-gray-700">View</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditModal(category)}
                      >
                        <Edit2 />
                        <span className="text-gray-700">Edit</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (window.confirm(`Delete category "${category.name}"?`)) handleDeleteCategory(category.id);
                        }}
                      >
                        <Trash2 />
                        <span className="text-red-600">Delete</span>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Create / Edit Category Modal */}
      {modalMode !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-md bg-white rounded-lg">
            <div className="flex items-center justify-between border-b p-3">
              <h3 className="text-sm font-semibold text-gray-900">
                {modalMode === 'create' ? 'Add Category' : 'Edit Category'}
              </h3>
              <button
                onClick={() => setModalMode(null)}
                className="text-gray-400 hover:text-gray-600"
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleModalSubmit();
              }}
              className="space-y-3 p-3"
            >
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Category name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={modalName}
                  onChange={(e) => setModalName(e.target.value)}
                  autoFocus
                  required
                  placeholder="Enter category name"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  variant="outline"
                  type="button"
                  onClick={() => setModalMode(null)}
                  disabled={saving}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={saving || !modalName.trim()}
                >
                  {saving ? 'Saving…' : modalMode === 'create' ? 'Add Category' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
