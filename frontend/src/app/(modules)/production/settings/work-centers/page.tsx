'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Search, Edit2, Settings, MapPin, Users, Clock, Activity, Loader2, AlertCircle, X, BarChart3, Wrench } from 'lucide-react';
import { workCenterService, WorkCenter as ServiceWorkCenter } from '@/services/work-center.service';
import { ShiftManager } from '@/components/production/ShiftManager';
import { MaintenanceLogList } from '@/components/production/MaintenanceLogList';
import { ProductionPlanningWiring } from '@/services/production/production-planning-wiring.service';
import RecordFormModal, { RecordField } from '../_components/RecordFormModal';
import { currencySign } from '@/lib/currency';

const WC_FIELDS: RecordField[] = [
  { name: 'workCenterCode', label: 'Work Center Code', required: true },
  { name: 'workCenterName', label: 'Work Center Name', required: true },
  {
    name: 'workCenterType',
    label: 'Type',
    type: 'select',
    options: ['Machine', 'Manual', 'Assembly Line', 'Inspection', 'Packaging', 'Warehouse', 'Testing', 'Maintenance'].map(
      (v) => ({ value: v, label: v }),
    ),
  },
  { name: 'department', label: 'Department' },
  { name: 'location', label: 'Location' },
  { name: 'numberOfStations', label: 'Stations', type: 'number' },
  { name: 'workingHoursPerDay', label: 'Working Hours / Day', type: 'number' },
  { name: 'requiredOperators', label: 'Required Operators', type: 'number' },
  { name: 'efficiency', label: 'Efficiency (%)', type: 'number' },
  { name: 'laborCostPerHour', label: 'Labour Cost / Hour', type: 'number' },
  { name: 'overheadCostPerHour', label: 'Overhead Cost / Hour', type: 'number' },
];

interface WorkCenter {
  id: string;
  code: string;
  name: string;
  department: string;
  location: string;
  type: string;
  capacity: number;
  operators: number;
  efficiency: number;
  status: 'active' | 'inactive' | 'maintenance';
  costPerHour: number;
  workingHours: string;
}

// Map service work center to local display format
function mapServiceWorkCenterToLocal(wc: ServiceWorkCenter): WorkCenter {
  const statusMap: Record<string, WorkCenter['status']> = {
    'Active': 'active',
    'Inactive': 'inactive',
    'Maintenance': 'maintenance',
    'Decommissioned': 'inactive',
  };


  // Derive operating hours from schedule if available
  const workingDay = wc.schedule?.find(s => s.isWorkingDay);
  const operatingHours = workingDay?.startTime
    ? `${workingDay.startTime} - ${workingDay.endTime}`
    : 'No shifts set';

  return {
    id: wc.id,
    code: wc.workCenterCode,
    name: wc.workCenterName,
    department: wc.departmentName || '-',
    location: wc.locationName || '-',
    type: wc.type,
    capacity: wc.capacity.capacityPerDay,
    operators: wc.operators?.length ?? 0,
    efficiency: wc.capacity.efficiency,
    status: statusMap[wc.status] || 'inactive',
    costPerHour: wc.costs.laborRate + wc.costs.overheadRate,
    workingHours: operatingHours,
  };
}

export default function WorkCentersSettingsPage() {
  const router = useRouter();
  const [workCenters, setWorkCenters] = useState<WorkCenter[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [selectedWC, setSelectedWC] = useState<ServiceWorkCenter | null>(null);
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [editing, setEditing] = useState<Record<string, any> | 'new' | null>(null);

  const openEdit = async (id: string) => {
    try {
      setEditing(await ProductionPlanningWiring.workCenters.get(id));
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Could not load work center');
    }
  };

  const saveWorkCenter = async (values: Record<string, any>) => {
    if (editing && editing !== 'new') await ProductionPlanningWiring.workCenters.update(editing.id, values);
    else await ProductionPlanningWiring.workCenters.create(values);
    await fetchWorkCenters();
  };

  // Fetch work centers from service
  const fetchWorkCenters = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await workCenterService.getAllWorkCenters();
      setWorkCenters(data.map(mapServiceWorkCenterToLocal));
    } catch (err) {
      console.error('Error fetching work centers:', err);
      setError('Failed to load work centers. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkCenters();
  }, []);

  const handleSaveShifts = async (shifts: any[]) => {
    if (!selectedWC) return;
    await workCenterService.updateWorkCenterShifts(selectedWC.id, shifts);
    await fetchWorkCenters();
  };


  const filteredWorkCenters = workCenters.filter(wc => {
    const matchesSearch = (wc.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (wc.code ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (wc.department ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filterStatus === 'all' || wc.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-700';
      case 'inactive': return 'bg-gray-100 text-gray-700';
      case 'maintenance': return 'bg-orange-100 text-orange-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getEfficiencyColor = (efficiency: number) => {
    if (efficiency >= 90) return 'text-green-600';
    if (efficiency >= 80) return 'text-yellow-600';
    return 'text-red-600';
  };

  // Show loading state
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-5 h-5 text-blue-600 animate-spin mb-2" />
          <p className="text-gray-600">Loading work centers...</p>
        </div>
      </div>
    );
  }

  // Show error state
  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-5 h-5 text-red-600 mb-2" />
          <p className="text-gray-900 font-semibold mb-2">Error Loading Work Centers</p>
          <p className="text-gray-600">{error}</p>
          <Button
            onClick={() => window.location.reload()}
            className="mt-3"
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3">
      {/* Inline Header */}
      <div className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Work Centers</h1>
            <p className="text-sm text-gray-500 mt-1">Manage production work centers and stations</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setEditing('new')}>
            <Plus />
            <span>Add Work Center</span>
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Work Centers</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{workCenters.length}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Settings className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Centers</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {workCenters.filter(wc => wc.status === 'active').length}
              </p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Activity className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Operators</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {workCenters.reduce((sum, wc) => sum + (Number(wc.operators) || 0), 0)}
              </p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Users className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Efficiency</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {workCenters.length > 0 ? (workCenters.reduce((sum, wc) => sum + (Number(wc.efficiency) || 0), 0) / (workCenters.length || 1)).toFixed(1) : 0}%
              </p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Activity className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by name, code, or department..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
            <option value="maintenance">Maintenance</option>
          </select>
        </div>
      </div>

      {/* Work Centers List */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Department</th>
                <th>Type</th>
                <th>Location</th>
                <th className="text-center">Capacity</th>
                <th className="text-center">Operators</th>
                <th className="text-center">Efficiency</th>
                <th className="text-right">Cost/Hour</th>
                <th className="text-center">Status</th>
                <th className="text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredWorkCenters.map((wc) => (
                <tr key={wc.id}>
                  <td className="font-mono font-semibold text-gray-900">{wc.code}</td>
                  <td>
                    <div className="font-semibold text-gray-900">{wc.name}</div>
                    <div className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                      <Clock className="w-3 h-3" />
                      {wc.workingHours}
                    </div>
                  </td>
                  <td className="text-gray-700">{wc.department}</td>
                  <td>
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-700">
                      {wc.type}
                    </span>
                  </td>
                  <td className="text-gray-600">
                    <div className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-gray-400" />
                      {wc.location}
                    </div>
                  </td>
                  <td className="font-semibold text-gray-900 text-center">{wc.capacity}</td>
                  <td className="text-gray-900 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <Users className="w-3 h-3 text-gray-400" />
                      {wc.operators}
                    </div>
                  </td>
                  <td className="text-center">
                    <span className={`font-semibold ${getEfficiencyColor(wc.efficiency)}`}>{wc.efficiency}%</span>
                  </td>
                  <td className="text-gray-900 text-right font-semibold">
                    {currencySign()}{wc.costPerHour}
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(wc.status)}`}>
                      {wc.status}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center justify-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={async () => {
                          const data = await workCenterService.getWorkCenterById(wc.id);
                          setSelectedWC(data);
                          setIsPanelOpen(true);
                        }}
                      >
                        <Wrench />
                        Manage
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.push(`/production/analytics/work-centers/${wc.id}`)}
                        className="h-7 w-7"
                        title="Analytics"
                      >
                        <BarChart3 />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEdit(wc.id)}
                        title="Edit"
                        className="h-7 w-7"
                      >
                        <Edit2 />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {filteredWorkCenters.length === 0 && (
          <div className="text-center py-6">
            <p className="text-gray-500">No work centers found matching your criteria</p>
          </div>
        )}
      </div>

      {/* Side Management Panel */}
      {isPanelOpen && selectedWC && (
        <>
          <div className="fixed inset-0 bg-gray-950/40 z-40 transition-opacity" onClick={() => setIsPanelOpen(false)} />
          <div className="fixed right-0 top-0 h-full w-full max-w-2xl bg-white shadow-xl z-50 overflow-y-auto animate-in slide-in-from-right duration-300">
            <div className="p-3">
              <div className="flex items-center justify-between mb-2 border-b pb-3">
                <div>
                  <h2 className="text-base font-semibold text-gray-900">{selectedWC.workCenterCode}</h2>
                  <p className="text-gray-500 font-medium">{selectedWC.workCenterName}</p>
                </div>
                <button
                  onClick={() => setIsPanelOpen(false)}
                  className="p-2 hover:bg-gray-100 rounded-full transition-colors"
                >
                  <X className="w-4 h-4 text-gray-400" />
                </button>
              </div>

              <div className="space-y-2">
                <section>
                  <ShiftManager
                    initialShifts={(selectedWC as any).shifts}
                    onSave={handleSaveShifts}
                  />
                </section>

                <section>
                  <MaintenanceLogList workCenterId={selectedWC.id} />
                </section>
              </div>
            </div>
          </div>
        </>
      )}
      <RecordFormModal
        open={editing !== null}
        title={editing && editing !== 'new' ? `Edit ${editing.workCenterCode}` : 'Add Work Center'}
        fields={WC_FIELDS}
        initial={editing && editing !== 'new' ? editing : null}
        onClose={() => setEditing(null)}
        onSubmit={saveWorkCenter}
      />
    </div>
  );
}
