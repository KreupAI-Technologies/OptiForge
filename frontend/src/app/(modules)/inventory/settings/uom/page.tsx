'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import {
  Scale,
  Plus,
  Edit2,
  Trash2,
  Eye,
  Search,
  RefreshCw
} from 'lucide-react';
import { commonMastersService } from '@/services/common-masters.service';
import { ListSelect } from '@/components/ui/ListSelect';

const COMPANY_ID = 'default-company-id';

interface UnitOfMeasure {
  id: number | string;
  code: string;
  name: string;
  uomType: 'quantity' | 'weight' | 'length' | 'volume' | 'area' | 'time';
  baseUnit?: string;
  conversionFactor?: number;
  decimalPlaces: number;
  status: 'active' | 'inactive';
  usageCount: number;
}

export default function UOMPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('all');

  const [uoms, setUoms] = useState<UnitOfMeasure[]>([]);

  // Create/edit modal state (replaces the interim window.prompt flow).
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [modalCode, setModalCode] = useState('');
  const [modalName, setModalName] = useState('');
  const [modalTargetId, setModalTargetId] = useState<number | string | null>(null);
  const [saving, setSaving] = useState(false);

  const mapUom = (row: any, conversions: any[]): UnitOfMeasure => {
    const conversion = conversions.find((c) => c?.fromUomId === row?.id);
    return {
    id: row?.id ?? row?._id ?? '',
    code: row?.code ?? row?.symbol ?? row?.abbreviation ?? '',
    name: row?.name ?? '',
    uomType: (row?.details?.uomType === 'count' ? 'quantity' : row?.details?.uomType ?? 'quantity') as UnitOfMeasure['uomType'],
    baseUnit: conversion?.toUom?.code,
    conversionFactor: conversion ? Number(conversion.factor) : undefined,
    decimalPlaces: row?.details?.displaySettings?.decimalPlaces ?? 0,
    status: (row?.status ?? (row?.isActive === false ? 'inactive' : 'active')) as UnitOfMeasure['status'],
    usageCount: row?.itemCount ?? 0,
    };
  };

  const fetchUoms = async () => {
    try {
      const [rows, conversions] = await Promise.all([
        commonMastersService.getAllUoms(COMPANY_ID),
        commonMastersService.getAllUomConversions(COMPANY_ID),
      ]);
      setUoms(rows.map((row) => mapUom(row, conversions)));
    } catch (error) {
      console.error('Failed to load UOMs', error);
      setUoms([]);
    }
  };

  useEffect(() => {
    fetchUoms();
  }, []);

  const openCreateModal = () => {
    setModalMode('create');
    setModalTargetId(null);
    setModalCode('');
    setModalName('');
  };

  const openEditModal = (uom: UnitOfMeasure) => {
    setModalMode('edit');
    setModalTargetId(uom.id);
    setModalCode(uom.code);
    setModalName(uom.name);
  };

  const handleModalSubmit = async () => {
    let payload: { create?: { code: string; name: string }; edit?: { id: string; name: string } };
    if (modalMode === 'create') {
      const code = modalCode.trim();
      if (!code) return;
      payload = { create: { code, name: modalName.trim() || code } };
    } else if (modalMode === 'edit' && modalTargetId !== null) {
      const name = modalName.trim();
      if (!name) return;
      payload = { edit: { id: String(modalTargetId), name } };
    } else {
      return;
    }
    setSaving(true);
    try {
      if (payload.create) {
        await commonMastersService.createUom({ ...payload.create, companyId: COMPANY_ID });
      } else if (payload.edit) {
        await commonMastersService.updateUom(payload.edit.id, { name: payload.edit.name });
      }
      setModalMode(null);
      await fetchUoms();
    } catch (error) {
      console.error('Failed to save UOM', error);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUom = async (id: number | string) => {
    try {
      await commonMastersService.deleteUom(String(id));
      await fetchUoms();
    } catch (error) {
      console.error('Failed to delete UOM', error);
    }
  };

  const getTypeColor = (type: string) => {
    const colors: { [key: string]: string } = {
      'quantity': 'text-blue-600 bg-blue-50 border-blue-200',
      'weight': 'text-green-600 bg-green-50 border-green-200',
      'length': 'text-purple-600 bg-purple-50 border-purple-200',
      'volume': 'text-orange-600 bg-orange-50 border-orange-200',
      'area': 'text-pink-600 bg-pink-50 border-pink-200',
      'time': 'text-cyan-600 bg-cyan-50 border-cyan-200'
    };
    return colors[type] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const getStatusColor = (status: string) => {
    return status === 'active'
      ? 'text-green-600 bg-green-50 border-green-200'
      : 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const activeUOMs = uoms.filter(u => u.status === 'active').length;
  const totalUsage = uoms.reduce((sum, u) => sum + (Number(u.usageCount) || 0), 0);
  const derivedUnits = uoms.filter(u => u.baseUnit).length;

  const filteredUOMs = uoms.filter(uom => {
    const matchesSearch = (uom.code ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (uom.name ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = selectedType === 'all' || uom.uomType === selectedType;
    return matchesSearch && matchesType;
  });

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Units of Measure</span>
          </h1>
          <p className="text-gray-600 mt-1">Manage measurement units and conversions</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button
            onClick={openCreateModal}
          >
            <Plus />
            <span>Add UOM</span>
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Scale className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{activeUOMs}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Active UOMs</div>
          <div className="text-xs text-gray-600 mt-1">Available for Use</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <RefreshCw className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{derivedUnits}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Derived Units</div>
          <div className="text-xs text-gray-600 mt-1">With Conversion</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Scale className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalUsage}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Total Usage</div>
          <div className="text-xs text-gray-600 mt-1">Items Using UOMs</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search UOMs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <ListSelect list="uom_type" keepEmpty
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Types</option>
          </ListSelect>
        </div>
      </div>

      {/* UOM Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Type</th>
                <th>Base Unit</th>
                <th>Conversion Factor</th>
                <th>Decimal Places</th>
                <th>Usage Count</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredUOMs.map((uom) => (
                <tr key={uom.id}>
                  <td className="font-medium text-gray-900">
                    {uom.code}
                  </td>
                  <td className="text-gray-900">
                    {uom.name}
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getTypeColor(uom.uomType)}`}>
                      {(uom.uomType ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td className="text-gray-600">
                    {uom.baseUnit || '-'}
                  </td>
                  <td className="text-gray-900">
                    {uom.conversionFactor ? (
                      <span className="font-medium">{uom.conversionFactor}</span>
                    ) : '-'}
                  </td>
                  <td className="text-gray-900 text-center">
                    {uom.decimalPlaces}
                  </td>
                  <td className="font-medium text-gray-900">
                    {uom.usageCount}
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(uom.status)}`}>
                      {(uom.status ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <Button variant="outline" size="sm" onClick={() => openEditModal(uom)}>
                        <Eye />
                        <span className="text-gray-700">View</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditModal(uom)}
                      >
                        <Edit2 />
                        <span className="text-gray-700">Edit</span>
                      </Button>
                      {uom.usageCount === 0 && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            if (window.confirm(`Delete UOM "${uom.name}"?`)) handleDeleteUom(uom.id);
                          }}
                        >
                          <Trash2 />
                          <span className="text-red-600">Delete</span>
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Conversion Formula Info */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-blue-900 mb-2 flex items-center space-x-2">
          <span>Unit Conversion Formula</span>
        </h3>
        <div className="text-sm text-blue-800">
          <p><strong>Derived Unit Value</strong> = Base Unit Value × Conversion Factor</p>
          <p className="mt-2">Example: 1 MT = 1 KG × 1000 = 1000 KG</p>
          <p className="mt-2">Example: 1 MM = 1 MTR × 0.001 = 0.001 MTR</p>
        </div>
      </div>

      {/* Create / Edit UOM Modal */}
      {modalMode !== null && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-md bg-white rounded-lg">
            <div className="flex items-center justify-between border-b p-3">
              <h3 className="text-sm font-semibold text-gray-900">
                {modalMode === 'create' ? 'Add Unit of Measure' : 'Edit Unit of Measure'}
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
              {modalMode === 'create' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    UOM code <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={modalCode}
                    onChange={(e) => setModalCode(e.target.value)}
                    autoFocus
                    required
                    placeholder="e.g. KG, MTR, PC"
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  UOM name{modalMode === 'edit' ? <span className="text-red-500"> *</span> : (
                    <span className="text-gray-400"> (defaults to code)</span>
                  )}
                </label>
                <input
                  type="text"
                  value={modalName}
                  onChange={(e) => setModalName(e.target.value)}
                  autoFocus={modalMode === 'edit'}
                  required={modalMode === 'edit'}
                  placeholder="e.g. Kilogram"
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
                  disabled={
                    saving ||
                    (modalMode === 'create' ? !modalCode.trim() : !modalName.trim())
                  }
                >
                  {saving ? 'Saving…' : modalMode === 'create' ? 'Add UOM' : 'Save Changes'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
