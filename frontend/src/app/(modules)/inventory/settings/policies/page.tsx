'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { FileText, Plus, Edit2, Eye, Search, DollarSign, Package, Calendar } from 'lucide-react';
import { inventoryService } from '@/services/InventoryService';

interface InventoryPolicy {
  id: string;
  policyCode: string;
  policyName: string;
  policyType: 'reorder' | 'valuation' | 'cycle-count' | 'shelf-life' | 'reservation';
  category: string;
  description: string;
  parameters: {
    reorderPoint?: number;
    reorderQuantity?: number;
    minLevel?: number;
    maxLevel?: number;
    safetyStock?: number;
    leadTimeDays?: number;
    valuationMethod?: 'FIFO' | 'LIFO' | 'Weighted Average' | 'Standard Cost';
    countFrequency?: 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly';
    abcClass?: 'A' | 'B' | 'C';
    shelfLifeDays?: number;
    expiryWarningDays?: number;
    autoReserve?: boolean;
    reservationPriority?: 'FIFO' | 'FEFO' | 'Manual';
  };
  applicableItems: number;
  status: 'active' | 'inactive' | 'draft';
  createdBy: string;
  createdDate: string;
  lastModified: string;
}

type PolicyType = InventoryPolicy['policyType'];

interface PolicyForm {
  policyName: string;
  policyType: PolicyType;
  category: string;
  description: string;
  status: InventoryPolicy['status'];
  parameters: Record<string, string>;
}

const EMPTY_FORM: PolicyForm = {
  policyName: '',
  policyType: 'reorder',
  category: '',
  description: '',
  status: 'active',
  parameters: {},
};

/** The parameters each policy type takes. */
const PARAMETER_FIELDS: Record<
  PolicyType,
  { key: string; label: string; kind: 'number' | 'select' | 'boolean'; options?: string[] }[]
> = {
  reorder: [
    { key: 'reorderPoint', label: 'Reorder Point', kind: 'number' },
    { key: 'reorderQuantity', label: 'Reorder Quantity', kind: 'number' },
    { key: 'minLevel', label: 'Min Level', kind: 'number' },
    { key: 'maxLevel', label: 'Max Level', kind: 'number' },
    { key: 'safetyStock', label: 'Safety Stock', kind: 'number' },
    { key: 'leadTimeDays', label: 'Lead Time (days)', kind: 'number' },
  ],
  valuation: [
    { key: 'valuationMethod', label: 'Valuation Method', kind: 'select', options: ['FIFO', 'LIFO', 'Weighted Average', 'Standard Cost'] },
  ],
  'cycle-count': [
    { key: 'countFrequency', label: 'Count Frequency', kind: 'select', options: ['Daily', 'Weekly', 'Monthly', 'Quarterly'] },
    { key: 'abcClass', label: 'ABC Class', kind: 'select', options: ['A', 'B', 'C'] },
  ],
  'shelf-life': [
    { key: 'shelfLifeDays', label: 'Shelf Life (days)', kind: 'number' },
    { key: 'expiryWarningDays', label: 'Expiry Warning (days)', kind: 'number' },
  ],
  reservation: [
    { key: 'reservationPriority', label: 'Reservation Priority', kind: 'select', options: ['FIFO', 'FEFO', 'Manual'] },
    { key: 'autoReserve', label: 'Auto Reserve', kind: 'boolean' },
  ],
};

export default function InventoryPoliciesPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');

  const [policies, setPolicies] = useState<InventoryPolicy[]>([]);

  const mapPolicy = (p: any): InventoryPolicy => ({
    id: String(p?.id ?? ''),
    policyCode: p?.policyCode ?? '',
    policyName: p?.policyName ?? '',
    policyType: (p?.policyType ?? 'reorder') as InventoryPolicy['policyType'],
    category: p?.category ?? '',
    description: p?.description ?? '',
    parameters: (p?.parameters ?? {}) as InventoryPolicy['parameters'],
    applicableItems: Number(p?.applicableItems ?? p?.applicableItemsCount ?? 0),
    status: (p?.status ?? 'draft') as InventoryPolicy['status'],
    createdBy: p?.createdBy ?? '',
    createdDate: p?.createdDate ?? p?.createdAt ?? '',
    lastModified: p?.lastModified ?? p?.updatedAt ?? '',
  });

  const loadPolicies = async () => {
    try {
      const rows = await inventoryService.getPolicies();
      setPolicies(Array.isArray(rows) ? rows.map(mapPolicy) : []);
    } catch (err) {
      console.error('Failed to load policies', err);
      setPolicies([]);
    }
  };

  useEffect(() => {
    loadPolicies();
  }, []);

  // Create / view / edit dialog.
  const [dialog, setDialog] = useState<{ mode: 'create' | 'view' | 'edit'; policy?: InventoryPolicy } | null>(null);
  const [form, setForm] = useState<PolicyForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const openDialog = (mode: 'create' | 'view' | 'edit', policy?: InventoryPolicy) => {
    setForm(
      policy
        ? {
            policyName: policy.policyName,
            policyType: policy.policyType,
            category: policy.category,
            description: policy.description,
            status: policy.status,
            parameters: Object.fromEntries(
              Object.entries(policy.parameters ?? {}).map(([k, v]) => [k, v == null ? '' : String(v)]),
            ),
          }
        : EMPTY_FORM,
    );
    setFormError(null);
    setDialog({ mode, policy });
  };

  const savePolicy = async () => {
    if (!form.policyName.trim()) {
      setFormError('Policy name is required.');
      return;
    }
    const parameters: Record<string, string | number | boolean> = {};
    for (const field of PARAMETER_FIELDS[form.policyType]) {
      const raw = form.parameters[field.key];
      if (raw === undefined || raw === '') continue;
      parameters[field.key] =
        field.kind === 'number' ? Number(raw) : field.kind === 'boolean' ? raw === 'true' : raw;
    }
    const payload = {
      policyName: (form.policyName ?? '').trim(),
      policyType: form.policyType,
      category: (form.category ?? '').trim() || null,
      description: (form.description ?? '').trim() || null,
      status: form.status,
      parameters,
    };
    setSaving(true);
    setFormError(null);
    try {
      if (dialog?.mode === 'edit' && dialog.policy) await inventoryService.updatePolicy(dialog.policy.id, payload);
      else await inventoryService.createPolicy(payload);
      setDialog(null);
      await loadPolicies();
    } catch (err) {
      setFormError((err as any)?.response?.data?.message ?? (err instanceof Error ? err.message : 'Failed to save policy'));
    } finally {
      setSaving(false);
    }
  };

  const deletePolicy = async (policy: InventoryPolicy) => {
    if (!confirm(`Delete policy ${policy.policyCode}?`)) return;
    try {
      await inventoryService.deletePolicy(policy.id);
      setDialog(null);
      await loadPolicies();
    } catch (err) {
      setFormError((err as any)?.response?.data?.message ?? (err instanceof Error ? err.message : 'Failed to delete policy'));
    }
  };

  const getTypeColor = (type: string) => {
    const colors: { [key: string]: string } = {
      'reorder': 'text-blue-600 bg-blue-50 border-blue-200',
      'valuation': 'text-green-600 bg-green-50 border-green-200',
      'cycle-count': 'text-purple-600 bg-purple-50 border-purple-200',
      'shelf-life': 'text-orange-600 bg-orange-50 border-orange-200',
      'reservation': 'text-pink-600 bg-pink-50 border-pink-200'
    };
    return colors[type] || 'text-gray-600 bg-gray-50 border-gray-200';
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'text-green-600 bg-green-50 border-green-200';
      case 'inactive':
        return 'text-gray-600 bg-gray-50 border-gray-200';
      case 'draft':
        return 'text-yellow-600 bg-yellow-50 border-yellow-200';
      default:
        return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  };

  const activePolicies = policies.filter(p => p.status === 'active').length;
  const totalApplicableItems = policies.filter(p => p.status === 'active').reduce((sum, p) => sum + (Number(p.applicableItems) || 0), 0);
  
  // Count valuation methods
  const valuationPolicies = policies.filter(p => p.policyType === 'valuation' && p.status === 'active');
  const defaultValuation = valuationPolicies.length > 0 ? valuationPolicies[0].parameters.valuationMethod : 'FIFO';

  const filteredPolicies = policies.filter(policy => {
    const matchesSearch = (policy.policyCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (policy.policyName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (policy.category ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = selectedType === 'all' || policy.policyType === selectedType;
    const matchesStatus = selectedStatus === 'all' || policy.status === selectedStatus;
    return matchesSearch && matchesType && matchesStatus;
  });

  const renderPolicyParameters = (policy: InventoryPolicy) => {
    const params = policy.parameters;
    switch (policy.policyType) {
      case 'reorder':
        return (
          <div className="text-xs text-gray-600 space-y-1">
            <div>Reorder Point: {params.reorderPoint} | Qty: {params.reorderQuantity}</div>
            <div>Min/Max: {params.minLevel}/{params.maxLevel} | Safety Stock: {params.safetyStock}</div>
            <div>Lead Time: {params.leadTimeDays} days</div>
          </div>
        );
      case 'valuation':
        return (
          <div className="text-xs text-gray-600">
            Method: <span className="font-medium">{params.valuationMethod}</span>
          </div>
        );
      case 'cycle-count':
        return (
          <div className="text-xs text-gray-600">
            Class {params.abcClass} - {params.countFrequency} Counting
          </div>
        );
      case 'shelf-life':
        return (
          <div className="text-xs text-gray-600">
            Shelf Life: {params.shelfLifeDays} days | Warning: {params.expiryWarningDays} days before expiry
          </div>
        );
      case 'reservation':
        return (
          <div className="text-xs text-gray-600">
            Auto Reserve: {params.autoReserve ? 'Yes' : 'No'} | Priority: {params.reservationPriority}
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div className="p-3 space-y-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-2">
            <span>Inventory Policies</span>
          </h1>
          <p className="text-gray-600 mt-1">Configure inventory management policies and business rules</p>
        </div>
        <div className="flex items-center space-x-3">
          <Button onClick={() => openDialog('create')}>
            <Plus />
            <span>Create Policy</span>
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <FileText className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{activePolicies}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Active Policies</div>
          <div className="text-xs text-gray-600 mt-1">In Operation</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <DollarSign className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{defaultValuation}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Default Valuation</div>
          <div className="text-xs text-gray-600 mt-1">Primary Method</div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Package className="h-4 w-4 text-gray-400" />
            <span className="text-xl font-semibold text-gray-900">{totalApplicableItems}</span>
          </div>
          <div className="text-sm font-medium text-gray-600">Items Covered</div>
          <div className="text-xs text-gray-600 mt-1">Under Active Policies</div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg p-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search policies..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>

          <select
            value={selectedType}
            onChange={(e) => setSelectedType(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Policy Types</option>
            <option value="reorder">Reorder Policies</option>
            <option value="valuation">Valuation Methods</option>
            <option value="cycle-count">Cycle Count Rules</option>
            <option value="shelf-life">Shelf Life Control</option>
            <option value="reservation">Reservation Rules</option>
          </select>

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="draft">Draft</option>
          </select>
        </div>
      </div>

      {/* Policies Table */}
      <div className="bg-white rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Policy Details</th>
                <th>Type</th>
                <th>Category</th>
                <th>Parameters</th>
                <th>Applicable Items</th>
                <th>Created By</th>
                <th>Last Modified</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPolicies.map((policy) => (
                <tr key={policy.id}>
                  <td>
                    <div className="font-medium text-gray-900">{policy.policyCode}</div>
                    <div className="text-gray-600">{policy.policyName}</div>
                    <div className="text-xs text-gray-500 mt-1">{policy.description}</div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getTypeColor(policy.policyType)}`}>
                      {(policy.policyType ?? '').replace('-', ' ').toUpperCase()}
                    </span>
                  </td>
                  <td className="text-gray-900">
                    {policy.category}
                  </td>
                  <td>
                    {renderPolicyParameters(policy)}
                  </td>
                  <td className="text-center">
                    <div className="flex items-center justify-center space-x-1">
                      <Package className="w-4 h-4 text-gray-400" />
                      <span className="font-medium text-gray-900">{policy.applicableItems}</span>
                    </div>
                  </td>
                  <td className="text-gray-600">
                    {policy.createdBy}
                  </td>
                  <td className="text-gray-600">
                    <div className="flex items-center space-x-1">
                      <Calendar className="w-4 h-4 text-gray-400" />
                      <span>{policy.lastModified}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(policy.status)}`}>
                      {(policy.status ?? '').toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-2">
                      <Button variant="outline" size="sm" onClick={() => openDialog('view', policy)}>
                        <Eye />
                        <span className="text-gray-700">View</span>
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => openDialog('edit', policy)}>
                        <Edit2 />
                        <span className="text-gray-700">Edit</span>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Policy Type Info Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center space-x-3 mb-2">
            <div className="flex-shrink-0 text-gray-400">
              <Package className="h-4 w-4" />
            </div>
            <h3 className="font-semibold text-gray-900">Reorder Policies</h3>
          </div>
          <p className="text-sm text-gray-600 mb-2">
            Define reorder points, quantities, min/max levels, and safety stock for automated replenishment.
          </p>
          <div className="text-xs text-gray-500">
            <div>• Reorder Point = Lead Time Demand + Safety Stock</div>
            <div>• Reorder Quantity = Economic Order Quantity (EOQ)</div>
            <div>• Safety Stock = Z-score × σ × √Lead Time</div>
          </div>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center space-x-3 mb-2">
            <div className="flex-shrink-0 text-gray-400">
              <DollarSign className="h-4 w-4" />
            </div>
            <h3 className="font-semibold text-gray-900">Valuation Methods</h3>
          </div>
          <p className="text-sm text-gray-600 mb-2">
            Control how inventory costs are calculated and tracked in financial statements.
          </p>
          <div className="text-xs text-gray-500">
            <div>• FIFO: First-In-First-Out</div>
            <div>• LIFO: Last-In-First-Out</div>
            <div>• Weighted Average: Average cost method</div>
            <div>• Standard Cost: Predetermined costing</div>
          </div>
        </div>

        <div className="bg-white rounded-lg p-3">
          <div className="flex items-center space-x-3 mb-2">
            <div className="flex-shrink-0 text-gray-400">
              <Calendar className="h-4 w-4" />
            </div>
            <h3 className="font-semibold text-gray-900">Cycle Count Rules</h3>
          </div>
          <p className="text-sm text-gray-600 mb-2">
            ABC classification-based counting frequency to maintain inventory accuracy.
          </p>
          <div className="text-xs text-gray-500">
            <div>• Class A (High Value): Weekly/Daily counts</div>
            <div>• Class B (Medium Value): Monthly counts</div>
            <div>• Class C (Low Value): Quarterly counts</div>
          </div>
        </div>
      </div>
      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40">
          <div className="mx-3 w-full max-w-xl rounded-lg bg-white p-3 space-y-3">
            <h3 className="text-sm font-semibold">
              {dialog.mode === 'create' ? 'Create Policy' : dialog.mode === 'edit' ? `Edit ${dialog.policy?.policyCode}` : dialog.policy?.policyCode}
            </h3>
            <fieldset disabled={dialog.mode === 'view'} className="grid grid-cols-2 gap-3">
              <label className="col-span-2 text-sm">
                <span className="mb-1 block font-medium text-gray-700">Policy Name</span>
                <input className="h-8 w-full rounded border border-gray-300 px-2 text-sm" value={form.policyName} onChange={(e) => setForm({ ...form, policyName: e.target.value })} />
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Type</span>
                <select
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  value={form.policyType}
                  onChange={(e) => setForm({ ...form, policyType: e.target.value as PolicyType, parameters: {} })}
                >
                  {(Object.keys(PARAMETER_FIELDS) as PolicyType[]).map((t) => (
                    <option key={t} value={t}>{t.replace('-', ' ')}</option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-gray-700">Status</span>
                <select
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as InventoryPolicy['status'] })}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="draft">Draft</option>
                </select>
              </label>
              <label className="col-span-2 text-sm">
                <span className="mb-1 block font-medium text-gray-700">Category</span>
                <input className="h-8 w-full rounded border border-gray-300 px-2 text-sm" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
              </label>
              <label className="col-span-2 text-sm">
                <span className="mb-1 block font-medium text-gray-700">Description</span>
                <textarea className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </label>
              {PARAMETER_FIELDS[form.policyType].map((field) => (
                <label key={field.key} className="text-sm">
                  <span className="mb-1 block font-medium text-gray-700">{field.label}</span>
                  {field.kind === 'number' ? (
                    <input
                      type="number"
                      min={0}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      value={form.parameters[field.key] ?? ''}
                      onChange={(e) => setForm({ ...form, parameters: { ...form.parameters, [field.key]: e.target.value } })}
                    />
                  ) : (
                    <select
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      value={form.parameters[field.key] ?? ''}
                      onChange={(e) => setForm({ ...form, parameters: { ...form.parameters, [field.key]: e.target.value } })}
                    >
                      <option value="">-</option>
                      {(field.kind === 'boolean' ? ['true', 'false'] : field.options ?? []).map((o) => (
                        <option key={o} value={o}>{field.kind === 'boolean' ? (o === 'true' ? 'Yes' : 'No') : o}</option>
                      ))}
                    </select>
                  )}
                </label>
              ))}
            </fieldset>
            {formError && <p className="text-sm text-red-600">{formError}</p>}
            <div className="flex justify-between pt-2">
              <div>
                {dialog.mode === 'edit' && dialog.policy && (
                  <Button variant="outline" onClick={() => deletePolicy(dialog.policy!)} className="text-red-700">
                    Delete
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setDialog(null)}>
                  {dialog.mode === 'view' ? 'Close' : 'Cancel'}
                </Button>
                {dialog.mode === 'view' ? (
                  <Button onClick={() => openDialog('edit', dialog.policy)}>
                    Edit
                  </Button>
                ) : (
                  <Button onClick={savePolicy} disabled={saving}>
                    {saving ? 'Saving...' : 'Save Policy'}
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
