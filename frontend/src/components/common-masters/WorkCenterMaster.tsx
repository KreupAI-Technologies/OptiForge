'use client';

import React, { useState, useMemo, useEffect } from 'react';
import {
  Cpu, Plus, Search, Filter, Edit2, Trash2, MoreVertical,
  Factory, Gauge, Clock, Users, Wrench, Zap, Activity,
  TrendingUp, AlertTriangle, CheckCircle2, XCircle, AlertCircle,
  Calendar, DollarSign, Package, Settings, Shield, BarChart2
} from 'lucide-react';
import { manufacturingMastersService, WorkCenter as BackendWorkCenter } from '../../services/manufacturing-masters.service';
import { lookup } from '@/lib/lookup';
import { pick, useFormDraft, withSaved } from '@/lib/form-draft';

interface WorkCenter {
  id: string;
  code: string;
  name: string;
  type: string;
  department: string;
  location: string;
  capacity: {
    dailyCapacity: number;
    unitOfMeasure: string;
    shiftCapacity: number;
    efficiency: number;
    utilization: number;
  };
  operations: string[];
  resources: {
    machines: number;
    operators: number;
    helpers: number;
    supervisors: number;
  };
  performance: {
    oee: number;
    availability: number;
    performance: number;
    quality: number;
    mtbf: number;
    mttr: number;
  };
  costs: {
    hourlyRate: number;
    setupCost: number;
    maintenanceCost: number;
    overheadRate: number;
    currency: string;
  };
  schedule: {
    workingHours: string;
    shifts: string[];
    maintenanceWindow: string;
    plannedDowntime: number;
  };
  specifications: {
    maxWeight?: number;
    maxSize?: string;
    powerRequirement?: string;
    environmentControl?: string;
    certifications?: string[];
  };
  status: string;
  metadata: {
    createdAt: Date;
    updatedAt: Date;
    createdBy: string;
    updatedBy: string;
  };
}

// The parts of the form kept in the record's `details`.
const DETAIL_KEYS: Array<keyof WorkCenter> = [
  'operations', 'resources', 'performance', 'costs', 'schedule', 'specifications',
];

const emptyWorkCenter = (wc: Partial<BackendWorkCenter>): WorkCenter => ({
  id: wc.id ?? '',
  code: wc.code ?? '',
  name: wc.name ?? '',
  type: wc.type || 'Production',
  department: wc.department?.name || '',
  location: wc.location || '',
  capacity: {
    dailyCapacity: wc.dailyCapacity || 0,
    unitOfMeasure: wc.uom?.code || 'pcs',
    shiftCapacity: (wc.dailyCapacity || 0) / 2,
    efficiency: wc.efficiency || 0,
    utilization: 0
  },
  operations: (wc as any).operations?.map((op: any) => op.name) || [],
  resources: {
    machines: (wc as any).machines?.length || 0,
    operators: 0,
    helpers: 0,
    supervisors: 0
  },
  performance: {
    oee: 0,
    availability: 0,
    performance: 0,
    quality: 0,
    mtbf: 0,
    mttr: 0
  },
  costs: {
    hourlyRate: 0,
    setupCost: 0,
    maintenanceCost: 0,
    overheadRate: 0,
    currency: 'INR'
  },
  schedule: {
    workingHours: '',
    shifts: [],
    maintenanceWindow: '',
    plannedDowntime: 0
  },
  specifications: {},
  status: wc.status || 'Active',
  metadata: {
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: '',
    updatedBy: ''
  }
});

// An API work centre as the form and list show it: its own columns, the saved
// details, and empty values for whatever was never filled in.
const toWorkCenter = (wc: Partial<BackendWorkCenter>): WorkCenter =>
  withSaved(emptyWorkCenter(wc), wc.details);

export default function WorkCenterMaster() {
  const [workCenters, setWorkCenters] = useState<WorkCenter[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchWorkCenters();
  }, []);

  const fetchWorkCenters = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await manufacturingMastersService.getAllWorkCenters('1');

      setWorkCenters(data.map(toWorkCenter));
    } catch (err) {
      console.error('Error fetching work centers:', err);
      setError('Failed to load work centers. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const [selectedWorkCenter, setSelectedWorkCenter] = useState<WorkCenter | null>(null);
  const { draft, setDraft, onFieldChange } = useFormDraft<WorkCenter>();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<string>('All');
  const [filterStatus, setFilterStatus] = useState<string>('All');
  const [currentTab, setCurrentTab] = useState('basic');
  const [isSaving, setIsSaving] = useState(false);
  const [form, setForm] = useState<{
    code: string; name: string; type: string; status: string;
    department: string; location: string; dailyCapacity: number; unitOfMeasure: string; efficiency: number;
  }>({ code: '', name: '', type: 'Production', status: 'Active', department: '', location: '', dailyCapacity: 0, unitOfMeasure: 'pcs', efficiency: 0 });

  const openCreateModal = () => {
    setSelectedWorkCenter(null);
    setDraft(emptyWorkCenter({}));
    setForm({ code: '', name: '', type: 'Production', status: 'Active', department: '', location: '', dailyCapacity: 0, unitOfMeasure: 'pcs', efficiency: 0 });
    setIsModalOpen(true);
    setCurrentTab('basic');
  };

  const handleEdit = (workCenter: WorkCenter) => {
    setSelectedWorkCenter(workCenter);
    setDraft(workCenter);
    setForm({
      code: workCenter.code,
      name: workCenter.name,
      type: workCenter.type,
      status: workCenter.status,
      department: workCenter.department,
      location: workCenter.location,
      dailyCapacity: workCenter.capacity.dailyCapacity,
      unitOfMeasure: workCenter.capacity.unitOfMeasure,
      efficiency: workCenter.capacity.efficiency,
    });
    setIsModalOpen(true);
    setCurrentTab('basic');
  };

  const handleSave = async () => {
    if (!form.code.trim() || !form.name.trim()) {
      setError('Work Center Code and Name are required.');
      return;
    }
    try {
      setIsSaving(true);
      setError(null);
      const payload = {
        code: form.code,
        name: form.name,
        type: form.type,
        status: form.status,
        location: form.location,
        dailyCapacity: Number(form.dailyCapacity) || 0,
        efficiency: Number(form.efficiency) || 0,
        companyId: '1',
        details: {
          ...(draft ? pick(draft, DETAIL_KEYS) : {}),
          department: form.department,
          capacity: {
            unitOfMeasure: form.unitOfMeasure,
            shiftCapacity: draft?.capacity.shiftCapacity ?? 0,
            utilization: draft?.capacity.utilization ?? 0,
          },
        },
      };
      if (selectedWorkCenter) {
        await manufacturingMastersService.updateWorkCenter(selectedWorkCenter.id, payload);
      } else {
        await manufacturingMastersService.createWorkCenter(payload);
      }
      setIsModalOpen(false);
      await fetchWorkCenters();
    } catch (err) {
      console.error('Error saving work center:', err);
      setError(err instanceof Error ? err.message : 'Failed to save work center. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this work center?')) {
      try {
        await manufacturingMastersService.deleteWorkCenter(id);
        setWorkCenters(workCenters.filter(wc => wc.id !== id));
      } catch (err) {
        console.error('Error deleting work center:', err);
        alert('Failed to delete work center. Please try again.');
      }
    }
  };

  const getStatusBadge = (status: string) => {
    const statusConfig = {
      'Active': { bg: 'bg-green-100', text: 'text-green-800', icon: CheckCircle2 },
      'Inactive': { bg: 'bg-gray-100', text: 'text-gray-800', icon: XCircle },
      'Maintenance': { bg: 'bg-yellow-100', text: 'text-yellow-800', icon: Wrench },
      'Breakdown': { bg: 'bg-red-100', text: 'text-red-800', icon: AlertTriangle }
    };
    const config = lookup(statusConfig, status);
    const Icon = config.icon;
    return (
      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${config.bg} ${config.text}`}>
        <Icon className="h-3 w-3" />
        {status}
      </span>
    );
  };

  const getTypeBadge = (type: string) => {
    const typeConfig = {
      'Production': { bg: 'bg-blue-100', text: 'text-blue-800', icon: Factory },
      'Assembly': { bg: 'bg-purple-100', text: 'text-purple-800', icon: Cpu },
      'Quality': { bg: 'bg-green-100', text: 'text-green-800', icon: Shield },
      'Packaging': { bg: 'bg-orange-100', text: 'text-orange-800', icon: Package },
      'Maintenance': { bg: 'bg-yellow-100', text: 'text-yellow-800', icon: Wrench }
    };
    const config = lookup(typeConfig, type);
    const Icon = config.icon;
    return (
      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${config.bg} ${config.text}`}>
        <Icon className="h-3 w-3" />
        {type}
      </span>
    );
  };

  const getOEEColor = (oee: number) => {
    if (oee >= 85) return 'text-green-600';
    if (oee >= 60) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getUtilizationBar = (utilization: number) => {
    const color = utilization >= 80 ? 'bg-green-500' : utilization >= 60 ? 'bg-yellow-500' : 'bg-red-500';
    return (
      <div className="w-full bg-gray-200 rounded-full h-2">
        <div className={`${color} h-2 rounded-full`} style={{ width: `${utilization}%` }} />
      </div>
    );
  };

  const filteredWorkCenters = useMemo(() => {
    return workCenters.filter(wc => {
      const matchesSearch = (wc.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (wc.code ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
        (wc.department ?? '').toLowerCase().includes(searchTerm.toLowerCase());
      const matchesType = filterType === 'All' || wc.type === filterType;
      const matchesStatus = filterStatus === 'All' || wc.status === filterStatus;
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [workCenters, searchTerm, filterType, filterStatus]);

  if (isLoading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-[300px]">
        <div className="flex items-center gap-3 text-gray-500">
          <Clock className="h-5 w-5 animate-spin" />
          <span>Loading work centers...</span>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-center gap-3 text-red-700">
          <AlertCircle className="h-5 w-5" />
          <span>{error}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 ">
      <div className="mb-3">
        <h2 className="text-2xl font-bold mb-2">Work Center Master</h2>
        <p className="text-gray-600">Manage production work centers and resources</p>
      </div>

      {workCenters.length === 0 && (
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-3 flex items-center gap-3 text-blue-700">
          <Factory className="h-5 w-5" />
          <span>No work centers found.</span>
        </div>
      )}

      <div className="bg-white rounded-lg shadow">
        <div className="p-4 border-b border-gray-200">
          <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-between">
            <div className="flex flex-1 gap-2">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search work centers..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10 pr-4 py-2 w-full border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="All">All Types</option>
                <option value="Production">Production</option>
                <option value="Assembly">Assembly</option>
                <option value="Quality">Quality</option>
                <option value="Packaging">Packaging</option>
                <option value="Maintenance">Maintenance</option>
              </select>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="All">All Status</option>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Breakdown">Breakdown</option>
              </select>
            </div>
            <button
              onClick={openCreateModal}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Add Work Center
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Work Center
                </th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Type & Location
                </th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Capacity
                </th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Performance
                </th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Resources
                </th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {filteredWorkCenters.map((wc) => (
                <tr key={wc.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2">
                    <div>
                      <div className="text-sm font-medium text-gray-900">{wc.name}</div>
                      <div className="text-sm text-gray-500">{wc.code}</div>
                      <div className="text-xs text-gray-400">{wc.department}</div>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="space-y-1">
                      {getTypeBadge(wc.type)}
                      <div className="text-sm text-gray-600">{wc.location}</div>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="text-sm">
                      <div className="flex items-center gap-1">
                        <Gauge className="h-3 w-3 text-gray-400" />
                        <span>{wc.capacity.dailyCapacity} {wc.capacity.unitOfMeasure}/day</span>
                      </div>
                      <div className="mt-1 space-y-1">
                        <div className="text-xs text-gray-500">
                          Utilization: {wc.capacity.utilization}%
                        </div>
                        {getUtilizationBar(wc.capacity.utilization)}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="text-sm">
                      <div className={`font-medium ${getOEEColor(wc.performance.oee)}`}>
                        OEE: {wc.performance.oee}%
                      </div>
                      <div className="text-xs text-gray-500 mt-1">
                        A: {wc.performance.availability}% | P: {wc.performance.performance}% | Q: {wc.performance.quality}%
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <div className="text-sm">
                      <div className="flex items-center gap-1">
                        <Users className="h-3 w-3 text-gray-400" />
                        <span>{wc.resources.operators} operators</span>
                      </div>
                      <div className="flex items-center gap-1 text-xs text-gray-500">
                        <Factory className="h-3 w-3" />
                        <span>{wc.resources.machines} machines</span>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    {getStatusBadge(wc.status)}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleEdit(wc)}
                        className="text-blue-600 hover:text-blue-800"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(wc.id)}
                        className="text-red-600 hover:text-red-800"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full  max-h-[90vh] overflow-hidden">
            <div className="p-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold">
                {selectedWorkCenter ? 'Edit Work Center' : 'Add New Work Center'}
              </h3>
            </div>

            <div className="flex border-b border-gray-200">
              {['basic', 'capacity', 'resources', 'performance', 'costs', 'schedule'].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setCurrentTab(tab)}
                  className={`px-4 py-2 font-medium capitalize ${currentTab === tab
                      ? 'text-blue-600 border-b-2 border-blue-600'
                      : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                  {tab === 'basic' ? 'Basic Info' : tab}
                </button>
              ))}
            </div>

            <div className="p-6 overflow-y-auto max-h-[calc(90vh-180px)]" onChange={onFieldChange}>
              {currentTab === 'basic' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Work Center Code *
                      </label>
                      <input
                        type="text"
                        value={form.code}
                        onChange={(e) => setForm({ ...form, code: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        placeholder="WC-XXX-000"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Work Center Name *
                      </label>
                      <input
                        type="text"
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        placeholder="Enter work center name"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Type *
                      </label>
                      <select value={form.type}
                        onChange={(e) => setForm({ ...form, type: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500">
                        <option value="Production">Production</option>
                        <option value="Assembly">Assembly</option>
                        <option value="Quality">Quality</option>
                        <option value="Packaging">Packaging</option>
                        <option value="Maintenance">Maintenance</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Status
                      </label>
                      <select value={form.status}
                        onChange={(e) => setForm({ ...form, status: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500">
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                        <option value="Maintenance">Maintenance</option>
                        <option value="Breakdown">Breakdown</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Department *
                      </label>
                      <input
                        type="text"
                        value={form.department}
                        onChange={(e) => setForm({ ...form, department: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        placeholder="e.g., Manufacturing"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Location *
                      </label>
                      <input
                        type="text"
                        value={form.location}
                        onChange={(e) => setForm({ ...form, location: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        placeholder="e.g., Factory Floor - Zone A"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Operations
                    </label>
                    <textarea
                      data-field="operations" data-list
                      defaultValue={draft?.operations.join(', ')}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      rows={2}
                      placeholder="Enter operations (comma-separated)"
                    />
                  </div>
                </div>
              )}

              {currentTab === 'capacity' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Daily Capacity *
                      </label>
                      <input
                        type="number"
                        value={form.dailyCapacity}
                        onChange={(e) => setForm({ ...form, dailyCapacity: Number(e.target.value) })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Unit of Measure *
                      </label>
                      <input
                        type="text"
                        value={form.unitOfMeasure}
                        onChange={(e) => setForm({ ...form, unitOfMeasure: e.target.value })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        placeholder="e.g., pieces, units, kg"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Shift Capacity
                      </label>
                      <input
                        type="number"
                        data-field="capacity.shiftCapacity"
                        defaultValue={draft?.capacity.shiftCapacity}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Efficiency (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={form.efficiency}
                        onChange={(e) => setForm({ ...form, efficiency: Number(e.target.value) })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Utilization (%)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      data-field="capacity.utilization"
                      defaultValue={draft?.capacity.utilization}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              )}

              {currentTab === 'resources' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Number of Machines
                      </label>
                      <input
                        type="number"
                        data-field="resources.machines"
                        defaultValue={draft?.resources.machines}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Number of Operators
                      </label>
                      <input
                        type="number"
                        data-field="resources.operators"
                        defaultValue={draft?.resources.operators}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Number of Helpers
                      </label>
                      <input
                        type="number"
                        data-field="resources.helpers"
                        defaultValue={draft?.resources.helpers}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Number of Supervisors
                      </label>
                      <input
                        type="number"
                        data-field="resources.supervisors"
                        defaultValue={draft?.resources.supervisors}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                </div>
              )}

              {currentTab === 'performance' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        OEE (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        data-field="performance.oee"
                        defaultValue={draft?.performance.oee}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Availability (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        data-field="performance.availability"
                        defaultValue={draft?.performance.availability}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Performance Rate (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        data-field="performance.performance"
                        defaultValue={draft?.performance.performance}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Quality Rate (%)
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        data-field="performance.quality"
                        defaultValue={draft?.performance.quality}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        MTBF (hours)
                      </label>
                      <input
                        type="number"
                        data-field="performance.mtbf"
                        defaultValue={draft?.performance.mtbf}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        placeholder="Mean Time Between Failures"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        MTTR (hours)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        data-field="performance.mttr"
                        defaultValue={draft?.performance.mttr}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        placeholder="Mean Time To Repair"
                      />
                    </div>
                  </div>
                </div>
              )}

              {currentTab === 'costs' && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Hourly Rate
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        data-field="costs.hourlyRate"
                        defaultValue={draft?.costs.hourlyRate}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Currency
                      </label>
                      <select data-field="costs.currency" defaultValue={draft?.costs.currency || 'INR'}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500">
                        <option value="USD">USD</option>
                        <option value="EUR">EUR</option>
                        <option value="GBP">GBP</option>
                        <option value="INR">INR</option>
                        <option value="CNY">CNY</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Setup Cost
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        data-field="costs.setupCost"
                        defaultValue={draft?.costs.setupCost}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Maintenance Cost
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        data-field="costs.maintenanceCost"
                        defaultValue={draft?.costs.maintenanceCost}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Overhead Rate (%)
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      data-field="costs.overheadRate"
                      defaultValue={draft?.costs.overheadRate}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              )}

              {currentTab === 'schedule' && (
                <div className="space-y-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Working Hours
                    </label>
                    <input
                      type="text"
                      data-field="schedule.workingHours"
                      defaultValue={draft?.schedule.workingHours}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      placeholder="e.g., 24/7, 8 hours, 16 hours"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Shifts
                    </label>
                    <div className="flex gap-3">
                      {['Morning', 'Evening', 'Night'].map(shift => (
                        <label key={shift} className="flex items-center">
                          <input
                            type="checkbox"
                            data-field="schedule.shifts" data-option={shift}
                            defaultChecked={draft?.schedule.shifts?.includes(shift)}
                            className="mr-2"
                          />
                          <span className="text-sm">{shift}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Maintenance Window
                    </label>
                    <input
                      type="text"
                      data-field="schedule.maintenanceWindow"
                      defaultValue={draft?.schedule.maintenanceWindow}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      placeholder="e.g., Sunday 06:00-12:00"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Planned Downtime (hours/week)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      data-field="schedule.plannedDowntime"
                      defaultValue={draft?.schedule.plannedDowntime}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div className="border-t pt-4">
                    <h4 className="font-medium mb-3">Specifications</h4>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Max Weight (kg)
                        </label>
                        <input
                          type="number"
                          data-field="specifications.maxWeight"
                          defaultValue={draft?.specifications?.maxWeight}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          Max Size
                        </label>
                        <input
                          type="text"
                          data-field="specifications.maxSize"
                          defaultValue={draft?.specifications?.maxSize}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                          placeholder="e.g., 2000x1000x800mm"
                        />
                      </div>
                    </div>

                    <div className="mt-4">
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Power Requirement
                      </label>
                      <input
                        type="text"
                        data-field="specifications.powerRequirement"
                        defaultValue={draft?.specifications?.powerRequirement}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                        placeholder="e.g., 415V, 3-phase, 50Hz"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-gray-200 flex justify-end gap-2">
              <button
                onClick={() => setIsModalOpen(false)}
                className="px-4 py-2 text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                disabled={isSaving}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
              >
                {isSaving ? 'Saving...' : `${selectedWorkCenter ? 'Update' : 'Create'} Work Center`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}