'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Search, Edit2, Trash2, Clock, Calendar, Users, Moon, Sun, Sunset, AlertTriangle } from 'lucide-react';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { ProductionPlanningWiring } from '@/services/production/production-planning-wiring.service';
import RecordFormModal, { RecordField } from '../_components/RecordFormModal';

const FORM_FIELDS: RecordField[] = [
  { name: 'code', label: 'Shift Code', required: true },
  { name: 'name', label: 'Shift Name', required: true },
  { name: 'shiftType', label: 'Shift Type', type: 'select', options: ['day', 'evening', 'night'].map((v) => ({ value: v, label: v })) },
  { name: 'startTime', label: 'Start Time', type: 'time' },
  { name: 'endTime', label: 'End Time', type: 'time' },
  { name: 'duration', label: 'Duration (hours)', type: 'number' },
  { name: 'breakTime', label: 'Break (minutes)', type: 'number' },
  { name: 'workingDays', label: 'Working Days (comma separated)', placeholder: 'Mon, Tue, Wed, Thu, Fri' },
  { name: 'effectiveFrom', label: 'Effective From', type: 'date' },
  { name: 'effectiveTo', label: 'Effective To', type: 'date' },
  { name: 'assignedWorkers', label: 'Assigned Workers', type: 'number' },
  { name: 'allowOvertimeAfter', label: 'Overtime After (hours)', type: 'number' },
  { name: 'shiftPremium', label: 'Shift Premium (%)', type: 'number' },
  { name: 'status', label: 'Status', type: 'select', options: ['active', 'inactive', 'scheduled'].map((v) => ({ value: v, label: v })) },
];

interface Shift {
  id: string;
  code: string;
  name: string;
  shiftType: 'day' | 'evening' | 'night';
  startTime: string;
  endTime: string;
  duration: number;
  breakTime: number;
  workingDays: string[];
  effectiveFrom: string;
  effectiveTo: string;
  assignedWorkers: number;
  status: 'active' | 'inactive' | 'scheduled';
  allowOvertimeAfter: number;
  shiftPremium: number;
}

export default function ShiftsSettingsPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterType, setFilterType] = useState<string>('all');

  // Shift definitions loaded from the NestJS backend (production/shift-definitions).
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState<Shift | 'new' | null>(null);

  const saveRecord = async (values: Record<string, any>) => {
    if (typeof values.workingDays === 'string') {
      values.workingDays = (values.workingDays ?? '').split(',').map((d: string) => d.trim()).filter(Boolean);
    }
    if (editing && editing !== 'new') await ProductionPlanningWiring.shiftDefinitions.update(editing.id, values);
    else await ProductionPlanningWiring.shiftDefinitions.create(values);
    setReloadKey((k) => k + 1);
  };

  const deleteRecord = async (r: Shift) => {
    if (!window.confirm(`Delete Shift ${r.code}?`)) return;
    try {
      await ProductionPlanningWiring.shiftDefinitions.remove(r.id);
      setReloadKey((k) => k + 1);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        // Backend returns raw ORM shape (id/code/name/shiftType/startTime/endTime/
        // duration/breakTime/workingDays/effectiveFrom/effectiveTo/assignedWorkers/
        // status/allowOvertimeAfter/shiftPremium...).
        const raw = (await ProductionOrphanService.getShiftDefinitions()) as any[];
        const mapped: Shift[] = (Array.isArray(raw) ? raw : []).map((d: any, i: number) => ({
          id: String(d?.id ?? i),
          code: d?.code ?? '',
          name: d?.name ?? '',
          shiftType: d?.shiftType ?? 'day',
          startTime: d?.startTime ?? '',
          endTime: d?.endTime ?? '',
          duration: Number(d?.duration ?? 0),
          breakTime: Number(d?.breakTime ?? 0),
          workingDays: Array.isArray(d?.workingDays) ? d.workingDays : [],
          effectiveFrom: d?.effectiveFrom ?? '',
          effectiveTo: d?.effectiveTo ?? '',
          assignedWorkers: Number(d?.assignedWorkers ?? 0),
          status: d?.status ?? 'active',
          allowOvertimeAfter: Number(d?.allowOvertimeAfter ?? 0),
          shiftPremium: Number(d?.shiftPremium ?? 0),
        }));
        if (!cancelled) setShifts(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load shift definitions');
          setShifts([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const filteredShifts = shifts.filter(shift => {
    const matchesSearch = (shift.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (shift.code ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = filterType === 'all' || shift.shiftType === filterType;
    return matchesSearch && matchesType;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-700';
      case 'inactive': return 'bg-gray-100 text-gray-700';
      case 'scheduled': return 'bg-blue-100 text-blue-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getShiftIcon = (shiftType: string) => {
    switch (shiftType) {
      case 'day': return <Sun className="w-4 h-4" />;
      case 'evening': return <Sunset className="w-4 h-4" />;
      case 'night': return <Moon className="w-4 h-4" />;
      default: return <Clock className="w-4 h-4" />;
    }
  };

  const getShiftTypeColor = (shiftType: string) => {
    switch (shiftType) {
      case 'day': return 'bg-yellow-100 text-yellow-700';
      case 'evening': return 'bg-orange-100 text-orange-700';
      case 'night': return 'bg-indigo-100 text-indigo-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading shifts…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && shifts.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No shifts found.
        </div>
      )}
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
            <h1 className="text-xl font-semibold text-gray-900">Shift Management</h1>
            <p className="text-sm text-gray-500 mt-1">Configure and manage production shifts</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setEditing('new')}>
            <Plus />
            <span>Add Shift</span>
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Shifts</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{shifts.length}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Clock className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Shifts</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {shifts.filter(shift => shift.status === 'active').length}
              </p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Calendar className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Workers</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {shifts.filter(s => s.status === 'active').reduce((sum, shift) => sum + (Number(shift.assignedWorkers) || 0), 0)}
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
              <p className="text-sm font-medium text-gray-600">Shift Types</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {new Set(shifts.map(s => s.shiftType)).size}
              </p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Sunset className="h-4 w-4" />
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
              placeholder="Search by name or code..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Shift Types</option>
            <option value="day">Day Shift</option>
            <option value="evening">Evening Shift</option>
            <option value="night">Night Shift</option>
          </select>
        </div>
      </div>

      {/* Shifts List */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Type</th>
                <th>Time</th>
                <th className="text-center">Duration</th>
                <th className="text-center">Break</th>
                <th>Working Days</th>
                <th className="text-center">Workers</th>
                <th className="text-center">Premium</th>
                <th className="text-center">Status</th>
                <th className="text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredShifts.map((shift) => (
                <tr key={shift.id}>
                  <td className="font-mono font-semibold text-gray-900">{shift.code}</td>
                  <td>
                    <div className="font-semibold text-gray-900">{shift.name}</div>
                    <div className="text-xs text-gray-500">
                      Overtime after {shift.allowOvertimeAfter}h
                    </div>
                  </td>
                  <td>
                    <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${getShiftTypeColor(shift.shiftType)}`}>
                      {getShiftIcon(shift.shiftType)}
                      {shift.shiftType}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center gap-1 font-medium text-gray-900">
                      <Clock className="w-3 h-3 text-gray-400" />
                      {shift.startTime} - {shift.endTime}
                    </div>
                  </td>
                  <td className="font-semibold text-gray-900 text-center">{shift.duration}h</td>
                  <td className="text-gray-600 text-center">{shift.breakTime}m</td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      {(shift.workingDays ?? []).map((day, idx) => (
                        <span key={idx} className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-700">
                          {day}
                        </span>
                      ))}
                    </div>
                  </td>
                  <td className="text-center">
                    <div className="flex items-center justify-center gap-1 font-semibold text-gray-900">
                      <Users className="w-3 h-3 text-gray-400" />
                      {shift.assignedWorkers}
                    </div>
                  </td>
                  <td className="text-center">
                    {shift.shiftPremium > 0 ? (
                      <span className="font-semibold text-green-600">+{shift.shiftPremium}%</span>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(shift.status)}`}>
                      {shift.status}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center justify-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => setEditing(shift)}>
                        <Edit2 />
                        <span className="text-gray-700">Edit</span>
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => deleteRecord(shift)}>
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

        {filteredShifts.length === 0 && (
          <div className="text-center py-6">
            <p className="text-gray-500">No shifts found matching your criteria</p>
          </div>
        )}
      </div>
      <RecordFormModal
        open={editing !== null}
        title={editing && editing !== 'new' ? `Edit ${editing.code}` : 'Add Shift'}
        fields={FORM_FIELDS}
        initial={editing && editing !== 'new' ? { ...editing, workingDays: (editing.workingDays ?? []).join(', ') } : null}
        onClose={() => setEditing(null)}
        onSubmit={saveRecord}
      />
    </div>
  );
}
