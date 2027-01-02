'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useMemo, useEffect } from 'react';
import {
  GitBranch,
  Plus,
  Search,
  Edit2,
  Trash2,
  Copy,
  Clock,
  AlertCircle,
  CheckCircle2,
  Banknote,
  ArrowRight,
  ArrowDown,
  Layers,
  FileText,
} from 'lucide-react';
import { ItemOptions } from '@/components/ui/MasterOptions';
import { manufacturingMastersService, Routing as BackendRouting, RoutingStep as BackendRoutingStep } from '../../services/manufacturing-masters.service';
import { lookup } from '@/lib/lookup';
import { currencySign } from '@/lib/currency';

interface RoutingStep {
  stepNumber: number;
  operation: string;
  workCenter: string;
  setupTime: number;
  runTime: number;
  machineHours: number;
  laborHours: number;
  setupCost: number;
  runCost: number;
  description: string;
}

interface Routing {
  id: string;
  details: Record<string, any>;
  code: string;
  name: string;
  item: string;
  itemCode: string;
  itemId: string;
  version: string;
  effectiveFrom: Date;
  effectiveTo?: Date;
  steps: RoutingStep[];
  totalLeadTime: number;
  totalCost: number;
  defaultRouting: boolean;
  status: string;
  approvedBy?: string;
  approvedDate?: Date;
  notes: string;
  metadata: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
    updatedBy: string;
  };
}

export default function RoutingMaster() {
  const [routings, setRoutings] = useState<Routing[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchRoutings();
  }, []);

  const fetchRoutings = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await manufacturingMastersService.getAllRoutings('1');
      const mapped: Routing[] = data.map((r: BackendRouting) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        item: r.item?.name || 'N/A',
        itemCode: r.item?.code || 'N/A',
        itemId: r.itemId ?? r.item?.id ?? '',
        details: r.details ?? {},
        version: r.details?.version ?? 'V1.0',
        effectiveFrom: new Date(),
        steps: r.steps?.map((s: BackendRoutingStep) => ({
          stepNumber: s.stepNumber,
          operation: s.operation?.name || 'N/A',
          workCenter: s.workCenter?.name || 'N/A',
          setupTime: (s as any).operation?.setupTime || 0,
          runTime: (s as any).operation?.runTime || 0,
          machineHours: 0,
          laborHours: 0,
          setupCost: 0,
          runCost: 0,
          description: s.description || ''
        })) || [],
        totalLeadTime: r.steps?.reduce((sum, s) => sum + ((s as any).operation?.runTime || 0), 0) || 0,
        totalCost: 0,
        defaultRouting: r.isDefault,
        status: r.details?.status ?? 'Active',
        notes: r.details?.notes ?? '',
        metadata: {
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: 'admin',
          updatedBy: 'admin'
        }
      }));
      setRoutings(mapped);
    } catch (err) {
      console.error('Error fetching routings:', err);
      setError('Failed to load routings. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const [selectedRouting, setSelectedRouting] = useState<Routing | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [expandedRouting, setExpandedRouting] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [form, setForm] = useState({
    code: '',
    name: '',
    itemId: '',
    version: 'V1.0',
    status: 'Draft',
    defaultRouting: false,
    notes: ''
  });

  const openCreateModal = () => {
    setSelectedRouting(null);
    setFormError(null);
    setForm({
      code: '',
      name: '',
      itemId: '',
      version: 'V1.0',
      status: 'Draft',
      defaultRouting: false,
      notes: ''
    });
    setIsModalOpen(true);
  };

  const handleEdit = (routing: Routing) => {
    setSelectedRouting(routing);
    setFormError(null);
    setForm({
      code: routing.code,
      name: routing.name,
      itemId: routing.itemId,
      version: routing.version,
      status: routing.status,
      defaultRouting: routing.defaultRouting,
      notes: routing.notes
    });
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!form.code.trim() || !form.name.trim() || !form.itemId) {
      setFormError('Routing Code, Routing Name and Item are required.');
      return;
    }
    try {
      setIsSaving(true);
      setFormError(null);
      const payload = {
        code: form.code,
        name: form.name,
        itemId: form.itemId,
        isDefault: form.defaultRouting,
        details: {
          ...selectedRouting?.details,
          version: form.version,
          status: form.status,
          notes: form.notes,
        },
        companyId: '1'
      };
      if (selectedRouting) {
        await manufacturingMastersService.updateRouting(selectedRouting.id, payload);
      } else {
        await manufacturingMastersService.createRouting(payload);
      }
      setIsModalOpen(false);
      await fetchRoutings();
    } catch (err) {
      console.error('Error saving routing:', err);
      setFormError('Failed to save routing. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this routing?')) {
      try {
        await manufacturingMastersService.deleteRouting(id);
        setRoutings(routings.filter(r => r.id !== id));
      } catch (err) {
        console.error('Error deleting routing:', err);
        alert('Failed to delete routing. Please try again.');
      }
    }
  };

  const handleCopy = async (routing: Routing) => {
    const newRouting = {
      ...routing,
      id: Date.now().toString(),
      code: `${routing.code}-COPY`,
      version: `V${((parseFloat(routing.version.replace(/^v/i, '')) || 1) + 0.1).toFixed(1)}`,
      status: 'Draft' as const,
      defaultRouting: false
    };
    setRoutings([...routings, newRouting]);
    try {
      await manufacturingMastersService.createRouting({
        code: newRouting.code,
        name: newRouting.name,
        itemId: routing.itemId,
        isDefault: false,
        details: { ...routing.details, version: newRouting.version, status: newRouting.status, notes: routing.notes },
        companyId: '1'
      });
      await fetchRoutings();
    } catch (err) {
      console.error('Error persisting copied routing:', err);
    }
  };

  const getStatusBadge = (status: string) => {
    const statusConfig = {
      'Active': { bg: 'bg-green-100', text: 'text-green-800', icon: CheckCircle2 },
      'Inactive': { bg: 'bg-gray-100', text: 'text-gray-800', icon: AlertCircle },
      'Draft': { bg: 'bg-yellow-100', text: 'text-yellow-800', icon: FileText },
      'Obsolete': { bg: 'bg-red-100', text: 'text-red-800', icon: AlertCircle }
    };
    const config = lookup(statusConfig, status);
    const Icon = config.icon;
    return (
      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${config.bg} ${config.text}`}>
        <Icon className="h-3 w-3" />
        {status}
      </span>
    );
  };

  const filteredRoutings = useMemo(() => {
    return routings.filter(routing => {
      const matchesSearch = (routing.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (routing.code ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (routing.item ?? '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesStatus = filterStatus === 'All' || routing.status === filterStatus;
      return matchesSearch && matchesStatus;
    });
  }, [routings, searchTerm, filterStatus]);

  if (isLoading) {
    return (
      <div className="p-3 flex items-center justify-center min-h-[300px]">
        <div className="flex items-center gap-3 text-gray-500">
          <Clock className="h-4 w-4 animate-spin" />
          <span>Loading routings...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-3">
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-center gap-3 text-red-700">
          <AlertCircle className="h-4 w-4" />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3">
      <div className="mb-2">
        <h1 className="text-xl font-semibold text-gray-900">Routing Master</h1>
        <p className="text-gray-600">Manage manufacturing process sequences and operations</p>
      </div>

      {routings.length === 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mb-2 flex items-center gap-3 text-blue-700">
          <GitBranch className="h-4 w-4" />
          <span>No routings found.</span>
        </div>
      )}

      <div className="bg-white rounded-lg">
        <div className="p-3 border-b border-gray-200">
          <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-between">
            <div className="flex flex-1 gap-2">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search routings..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 pl-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="All">All Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Draft">Draft</option>
                <option value="Obsolete">Obsolete</option>
              </select>
            </div>
            <Button
              onClick={openCreateModal}
            >
              <Plus />
              Add Routing
            </Button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {filteredRoutings.map((routing) => (
            <div key={routing.id} className="border-b border-gray-200">
              <div
                className="p-3 hover:bg-gray-50 cursor-pointer"
                onClick={() => setExpandedRouting(expandedRouting === routing.id ? null : routing.id)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex-1 grid grid-cols-5 gap-2">
                    <div>
                      <div className="text-sm font-medium text-gray-900">{routing.name}</div>
                      <div className="text-xs text-gray-500">{routing.code} • {routing.version}</div>
                      {routing.defaultRouting && (
                        <span className="inline-block mt-1 text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded">Default</span>
                      )}
                    </div>
                    <div>
                      <div className="text-sm text-gray-600">{routing.item}</div>
                      <div className="text-xs text-gray-500">{routing.itemCode}</div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-sm">
                        <Layers className="h-3 w-3 text-gray-400" />
                        <span>{(routing.steps ?? []).length} Steps</span>
                      </div>
                      <div className="flex items-center gap-1 text-xs text-gray-500">
                        <Clock className="h-3 w-3" />
                        <span>{routing.totalLeadTime} min</span>
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-sm">
                        <Banknote className="h-3 w-3 text-gray-400" />
                        <span>{currencySign()}{Number(routing.totalCost ?? 0).toFixed(2)}</span>
                      </div>
                      <div className="text-xs text-gray-500">Total Cost</div>
                    </div>
                    <div>
                      {getStatusBadge(routing.status)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 ml-4">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopy(routing);
                      }}
                      className="text-purple-600 hover:text-purple-800"
                      title="Copy Routing"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEdit(routing);
                      }}
                      className="text-blue-600 hover:text-blue-800"
                    >
                      <Edit2 className="h-4 w-4" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(routing.id);
                      }}
                      className="text-red-600 hover:text-red-800"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                    <ArrowDown
                      className={`h-4 w-4 text-gray-400 ${expandedRouting === routing.id ? 'rotate-180' : ''
                        }`}
                    />
                  </div>
                </div>
              </div>

              {expandedRouting === routing.id && (
                <div className="bg-gray-50 p-3 border-t border-gray-200">
                  <h4 className="font-medium text-sm mb-2 flex items-center gap-2">
                    <GitBranch className="h-4 w-4" />
                    Process Steps
                  </h4>
                  <div className="space-y-2">
                    {(routing.steps ?? []).map((step, index) => (
                      <div key={index} className="bg-white p-3 rounded border border-gray-200">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="bg-blue-100 text-blue-800 text-xs font-medium px-2 py-0.5 rounded">
                                Step {step.stepNumber}
                              </span>
                              <span className="text-sm font-medium">{step.operation}</span>
                            </div>
                            <div className="text-xs text-gray-600 mb-2">{step.description}</div>
                            <div className="grid grid-cols-4 gap-2 text-xs">
                              <div>
                                <span className="text-gray-500">Work Center:</span>
                                <div className="font-medium">{step.workCenter}</div>
                              </div>
                              <div>
                                <span className="text-gray-500">Setup/Run Time:</span>
                                <div className="font-medium">{step.setupTime}m / {step.runTime}m</div>
                              </div>
                              <div>
                                <span className="text-gray-500">Hours:</span>
                                <div className="font-medium">M:{step.machineHours} L:{step.laborHours}</div>
                              </div>
                              <div>
                                <span className="text-gray-500">Cost:</span>
                                <div className="font-medium">{currencySign()}{(step.setupCost + step.runCost).toFixed(2)}</div>
                              </div>
                            </div>
                          </div>
                          {index < (routing.steps ?? []).length - 1 && (
                            <ArrowRight className="h-4 w-4 text-gray-400 mt-2 ml-2" />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  {routing.notes && (
                    <div className="mt-3 p-2 bg-blue-50 border border-blue-200 rounded text-xs">
                      <span className="font-medium">Notes:</span> {routing.notes}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full max-w-5xl max-h-[90vh] overflow-hidden">
            <div className="p-3 border-b border-gray-200 flex justify-between items-center">
              <h3 className="text-sm font-semibold">
                {selectedRouting ? 'Edit Routing' : 'Add New Routing'}
              </h3>
              <button onClick={() => setIsModalOpen(false)} className="text-gray-500 hover:text-gray-700">
                ✕
              </button>
            </div>

            <div className="p-3 overflow-y-auto max-h-[calc(90vh-140px)]">
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Routing Code *
                    </label>
                    <input
                      type="text"
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="RTG-XXX"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Routing Name *
                    </label>
                    <input
                      type="text"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="Enter routing name"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Item *
                    </label>
                    <select
                      value={form.itemId}
                      onChange={(e) => setForm({ ...form, itemId: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="">Select item</option>
                      <ItemOptions />
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Version *
                    </label>
                    <input
                      type="text"
                      value={form.version}
                      onChange={(e) => setForm({ ...form, version: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="V1.0"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Status
                    </label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm({ ...form, status: e.target.value })}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                      <option value="Draft">Draft</option>
                      <option value="Obsolete">Obsolete</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="defaultRouting"
                    checked={form.defaultRouting}
                    onChange={(e) => setForm({ ...form, defaultRouting: e.target.checked })}
                    className="rounded border-gray-300 text-blue-600"
                  />
                  <label htmlFor="defaultRouting" className="text-sm text-gray-700">
                    Set as default routing for this item
                  </label>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Notes
                  </label>
                  <textarea
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                    rows={3}
                    placeholder="Additional notes about this routing"
                  />
                </div>
              </div>
            </div>

            <div className="p-3 border-t border-gray-200 flex justify-end items-center gap-2">
              {formError && (
                <span className="text-sm text-red-600 mr-auto">{formError}</span>
              )}
              <Button
                variant="outline"
                onClick={() => setIsModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={isSaving}
              >
                {isSaving ? 'Saving...' : 'Save Routing'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
