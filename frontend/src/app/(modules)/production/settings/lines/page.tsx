'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, Search, Edit2, Trash2, Factory, MapPin, Users, Activity, TrendingUp, AlertTriangle } from 'lucide-react';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { ProductionPlanningWiring } from '@/services/production/production-planning-wiring.service';
import RecordFormModal, { RecordField } from '../_components/RecordFormModal';

const LINE_FIELDS: RecordField[] = [
  { name: 'code', label: 'Line Code', required: true },
  { name: 'name', label: 'Line Name', required: true },
  { name: 'department', label: 'Department' },
  { name: 'location', label: 'Location' },
  { name: 'lineType', label: 'Line Type' },
  { name: 'workCenters', label: 'Work Centers', type: 'number' },
  { name: 'operators', label: 'Operators', type: 'number' },
  { name: 'capacity', label: 'Capacity (units/day)', type: 'number' },
  { name: 'shiftSchedule', label: 'Shift Schedule' },
  { name: 'supervisor', label: 'Supervisor' },
  {
    name: 'status',
    label: 'Status',
    type: 'select',
    options: ['operational', 'idle', 'maintenance', 'offline'].map((v) => ({ value: v, label: v })),
  },
];

interface ProductionLine {
  id: string;
  code: string;
  name: string;
  department: string;
  location: string;
  lineType: string;
  workCenters: number;
  operators: number;
  capacity: number;
  efficiency: number;
  utilization: number;
  status: 'operational' | 'idle' | 'maintenance' | 'offline';
  shiftSchedule: string;
  supervisor: string;
}

export default function LinesSettingsPage() {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('all');

  // Production lines loaded from the backend (production/line-configs).
  const [productionLines, setProductionLines] = useState<ProductionLine[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [editing, setEditing] = useState<ProductionLine | 'new' | null>(null);

  const saveLine = async (values: Record<string, any>) => {
    if (editing && editing !== 'new') await ProductionPlanningWiring.lineConfigs.update(editing.id, values);
    else await ProductionPlanningWiring.lineConfigs.create(values);
    setReloadKey((k) => k + 1);
  };

  const deleteLine = async (line: ProductionLine) => {
    if (!window.confirm(`Delete production line ${line.code}?`)) return;
    try {
      await ProductionPlanningWiring.lineConfigs.remove(line.id);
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
        // Backend returns raw ORM shape (id/code/name/department/location/lineType/
        // workCenters/operators/capacity/efficiency/utilization/status/shiftSchedule/supervisor).
        const raw = (await ProductionOrphanService.getLineConfigs()) as any[];
        const mapped: ProductionLine[] = (Array.isArray(raw) ? raw : []).map((d: any, i: number) => ({
          id: String(d?.id ?? i),
          code: d?.code ?? '',
          name: d?.name ?? '',
          department: d?.department ?? '',
          location: d?.location ?? '',
          lineType: d?.lineType ?? '',
          workCenters: Number(d?.workCenters ?? 0),
          operators: Number(d?.operators ?? 0),
          capacity: Number(d?.capacity ?? 0),
          efficiency: Number(d?.efficiency ?? 0),
          utilization: Number(d?.utilization ?? 0),
          status: d?.status ?? 'operational',
          shiftSchedule: d?.shiftSchedule ?? '',
          supervisor: d?.supervisor ?? '',
        }));
        if (!cancelled) setProductionLines(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load production lines');
          setProductionLines([]);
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

  const filteredLines = productionLines.filter(line => {
    const matchesSearch = (line.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (line.code ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (line.department ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                         (line.supervisor ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = filterStatus === 'all' || line.status === filterStatus;
    return matchesSearch && matchesStatus;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'operational': return 'bg-green-100 text-green-700';
      case 'idle': return 'bg-gray-100 text-gray-700';
      case 'maintenance': return 'bg-orange-100 text-orange-700';
      case 'offline': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getEfficiencyColor = (efficiency: number) => {
    if (efficiency >= 90) return 'text-green-600';
    if (efficiency >= 80) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getUtilizationColor = (utilization: number) => {
    if (utilization >= 85) return 'text-green-600';
    if (utilization >= 70) return 'text-yellow-600';
    return 'text-red-600';
  };

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading production lines…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && productionLines.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No production lines found.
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
            <h1 className="text-xl font-semibold text-gray-900">Production Lines</h1>
            <p className="text-sm text-gray-500 mt-1">Manage production lines and configurations</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => setEditing('new')}>
            <Plus />
            <span>Add Production Line</span>
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Lines</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{productionLines.length}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Factory className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Operational</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {productionLines.filter(line => line.status === 'operational').length}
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
                {productionLines.reduce((sum, line) => sum + (Number(line.operators) || 0), 0)}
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
                {productionLines.length
                  ? (productionLines.reduce((sum, line) => sum + (Number(line.efficiency) || 0), 0) / (productionLines.length || 1)).toFixed(1)
                  : '0.0'}%
              </p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <TrendingUp className="h-4 w-4" />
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
              placeholder="Search by name, code, department, or supervisor..."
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
            <option value="operational">Operational</option>
            <option value="idle">Idle</option>
            <option value="maintenance">Maintenance</option>
            <option value="offline">Offline</option>
          </select>
        </div>
      </div>

      {/* Production Lines List */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Type</th>
                <th>Location</th>
                <th className="text-center">Work Centers</th>
                <th className="text-center">Operators</th>
                <th className="text-center">Capacity</th>
                <th className="text-center">Efficiency</th>
                <th className="text-center">Utilization</th>
                <th>Supervisor</th>
                <th className="text-center">Status</th>
                <th className="text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLines.map((line) => (
                <tr key={line.id}>
                  <td className="font-mono font-semibold text-gray-900">{line.code}</td>
                  <td>
                    <div className="font-semibold text-gray-900">{line.name}</div>
                    <div className="text-xs text-gray-500">{line.department}</div>
                  </td>
                  <td>
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-blue-100 text-blue-700">
                      {line.lineType}
                    </span>
                  </td>
                  <td className="text-gray-600">
                    <div className="flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-gray-400" />
                      {line.location}
                    </div>
                  </td>
                  <td className="font-semibold text-gray-900 text-center">{line.workCenters}</td>
                  <td className="text-gray-900 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <Users className="w-3 h-3 text-gray-400" />
                      {line.operators}
                    </div>
                  </td>
                  <td className="font-semibold text-gray-900 text-center">{line.capacity}</td>
                  <td className="text-center">
                    <span className={`font-semibold ${getEfficiencyColor(line.efficiency)}`}>{line.efficiency}%</span>
                  </td>
                  <td className="text-center">
                    <span className={`font-semibold ${getUtilizationColor(line.utilization)}`}>{line.utilization}%</span>
                  </td>
                  <td>
                    <div className="text-gray-900">{line.supervisor}</div>
                    <div className="text-xs text-gray-500">{line.shiftSchedule}</div>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(line.status)}`}>
                      {line.status}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center justify-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => setEditing(line)}>
                        <Edit2 />
                        <span className="text-gray-700">Edit</span>
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => deleteLine(line)}>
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

        {!isLoading && !loadError && filteredLines.length === 0 && productionLines.length > 0 && (
          <div className="text-center py-6">
            <p className="text-gray-500">No production lines found matching your criteria</p>
          </div>
        )}
      </div>
      <RecordFormModal
        open={editing !== null}
        title={editing && editing !== 'new' ? `Edit ${editing.code}` : 'Add Production Line'}
        fields={LINE_FIELDS}
        initial={editing && editing !== 'new' ? editing : null}
        onClose={() => setEditing(null)}
        onSubmit={saveLine}
      />
    </div>
  );
}
