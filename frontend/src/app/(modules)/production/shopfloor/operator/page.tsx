'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Filter, Users, Award, CheckCircle, Package } from 'lucide-react';
import { OperatorDetailModal, OperatorDetail } from '@/components/shopfloor/ShopFloorDetailModals';
import { exportToCsv } from '@/lib/export';
import { OperatorExportModal, OperatorExportConfig } from '@/components/shopfloor/ShopFloorExportModals';
import { percentOf } from '@/lib/date-text';
import { HrPagesService } from '@/services/hr-pages.service';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { ListSelect } from '@/components/ui/ListSelect';
import { ColumnOptions } from '@/components/ui/RecordOptions';

interface Operator {
  id: string;
  employeeId: string;
  operatorName: string;
  department: string;
  shift: string;
  station: string | null;
  currentWO: string | null;
  currentProduct: string | null;
  status: 'active' | 'on-break' | 'idle' | 'offline';
  /** Grade of the person's designation, from the employee record. */
  skillLevel: string;
  todayProduced: number;
  todayEfficiency: number;
  /** Accepted share of the work order in hand. */
  qualityScore: number;
  certifications: string[];
  lastActivity: string;
}

const STATION_STATUS: Record<string, Operator['status']> = {
  active: 'active',
  occupied: 'active',
  idle: 'idle',
  available: 'idle',
  break: 'on-break',
};

interface ShiftSummary {
  shift: string;
  totalOperators: number;
  activeOperators: number;
  onBreak: number;
  idle: number;
  totalProduced: number;
  avgEfficiency: number;
}

export default function ShopFloorOperatorPage() {
  const router = useRouter();
  const [filterDepartment, setFilterDepartment] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterShift, setFilterShift] = useState<string>('all');

  // Modal states
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [selectedOperator, setSelectedOperator] = useState<OperatorDetail | null>(null);

  // Operators (live)
  const [operators, setOperators] = useState<Operator[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true); setLoadError(null);
      try {
        const [raw, employees, shifts, orders] = await Promise.all([
          ProductionOrphanService.getOperatorWorkstations(),
          HrPagesService.employees(),
          HrPagesService.shifts(),
          ProductionOrphanService.getWorkOrders(),
        ]);
        const employeeOf = new Map((employees as any[]).map((e) => [e.id, e]));
        const shiftOf = new Map((shifts as any[]).map((x) => [x.id, x.name]));
        const orderOf = new Map(orders.map((o) => [o.workOrderNumber, o]));
        // One row for each person at a workstation; a free station has no operator.
        const mapped: Operator[] = raw
          .filter((r) => r.currentOperatorName)
          .map((r) => {
            const employee = employeeOf.get(r.currentOperatorId);
            const order = orderOf.get(r.currentWorkOrderId);
            const figures = r.performanceMetrics ?? {};
            const accepted = Number(order?.acceptedQuantity ?? 0);
            const rejected = Number(order?.rejectedQuantity ?? 0);
            return {
              id: String(r.id ?? ''),
              employeeId: employee?.employeeCode ?? '',
              operatorName: r.currentOperatorName,
              department: employee?.department?.name ?? '',
              shift: shiftOf.get(employee?.shiftId) ?? '',
              station: r.workstationName ?? null,
              currentWO: r.currentWorkOrderId ?? null,
              currentProduct: order?.itemName ?? null,
              status: STATION_STATUS[r.status] ?? 'offline',
              skillLevel: employee?.designation?.level ?? '',
              todayProduced: Number(figures.todayOutput ?? figures.unitsProduced ?? 0),
              todayEfficiency: Number(figures.efficiencyPct ?? figures.efficiency ?? 0),
              qualityScore:
                figures.qualityRate != null ? Number(figures.qualityRate) : percentOf(accepted, accepted + rejected),
              certifications: Array.isArray(employee?.skills) ? employee.skills.map(String) : [],
              lastActivity: r.lastActivityAt ?? '',
            };
          });
        if (!cancelled) setOperators(mapped);
      } catch (err) {
        if (!cancelled) { setLoadError(err instanceof Error ? err.message : 'Failed to load'); setOperators([]); }
      } finally { if (!cancelled) setIsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, []);

  const filteredOperators = operators.filter(op => {
    const deptMatch = filterDepartment === 'all' || op.department === filterDepartment;
    const statusMatch = filterStatus === 'all' || op.status === filterStatus;
    const shiftMatch = filterShift === 'all' || op.shift === filterShift;
    return deptMatch && statusMatch && shiftMatch;
  });

  // Calculate shift summaries
  const shiftSummaries: ShiftSummary[] = [...new Set(operators.map((o) => o.shift))].map((shift) => {
    const own = operators.filter((o) => o.shift === shift);
    const active = own.filter((o) => o.status === 'active');
    return {
      shift: shift || 'No',
      totalOperators: own.length,
      activeOperators: active.length,
      onBreak: own.filter((o) => o.status === 'on-break').length,
      idle: own.filter((o) => o.status === 'idle').length,
      totalProduced: own.reduce((sum, o) => sum + o.todayProduced, 0),
      avgEfficiency: active.reduce((sum, o) => sum + o.todayEfficiency, 0) / (active.length || 1),
    };
  });

  const totalActiveOperators = operators.filter(o => o.status === 'active').length;
  const totalOperators = operators.length;
  const avgQualityScore = (() => {
    const judged = operators.filter((o) => o.qualityScore > 0);
    return judged.reduce((sum, o) => sum + o.qualityScore, 0) / (judged.length || 1);
  })();
  const totalTodayProduced = operators.reduce((sum, o) => sum + (Number(o.todayProduced) || 0), 0);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'text-green-700 bg-green-100';
      case 'on-break': return 'text-yellow-700 bg-yellow-100';
      case 'idle': return 'text-orange-700 bg-orange-100';
      case 'offline': return 'text-gray-700 bg-gray-100';
      default: return 'text-gray-700 bg-gray-100';
    }
  };

  const getSkillColor = (skill: string) => {
    switch (skill) {
      case 'management': return 'text-purple-700 bg-purple-100';
      case 'senior': return 'text-blue-700 bg-blue-100';
      case 'middle': return 'text-green-700 bg-green-100';
      case 'junior': return 'text-gray-700 bg-gray-100';
      default: return 'text-gray-700 bg-gray-100';
    }
  };

  const getEfficiencyColor = (efficiency: number) => {
    if (efficiency >= 100) return 'text-green-600';
    if (efficiency >= 85) return 'text-yellow-600';
    return 'text-red-600';
  };

  // Handler functions
  const handleViewOperator = (operator: Operator) => {
    // Convert operator data to OperatorDetail format
    const operatorDetail: OperatorDetail = {
      id: operator.id,
      name: operator.operatorName,
      employeeId: operator.employeeId,
      shift: operator.shift,
      station: operator.station || 'Not Assigned',
      department: operator.department,
      status: operator.status === 'active' ? 'active' : operator.status === 'on-break' ? 'break' : operator.status === 'idle' ? 'idle' : 'offline',
      currentWorkOrder: operator.currentWO || undefined,
      currentOperation: operator.currentProduct || undefined,
      efficiency: operator.todayEfficiency,
      targetParts: operator.todayEfficiency > 0 ? Math.round(operator.todayProduced / (operator.todayEfficiency / 100)) : 0,
      actualParts: operator.todayProduced,
      qualityRate: operator.qualityScore,
      totalPartsToday: operator.todayProduced,
      lastActivityTime: operator.lastActivity,
      skillLevel: operator.skillLevel,
      certifications: operator.certifications,
    };
    setSelectedOperator(operatorDetail);
    setIsDetailOpen(true);
  };

  const handleExport = () => {
    setIsExportOpen(true);
  };

  const handleExportSubmit = (config: OperatorExportConfig) => {
    exportToCsv('operators', filteredOperators as unknown as Record<string, unknown>[]);
    setIsExportOpen(false);
  };

  return (
    <div className="p-3">
      {isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading…</div>)}
      {loadError && !isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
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
            <h1 className="text-xl font-semibold text-gray-900">Operator Dashboard</h1>
            <p className="text-sm text-gray-500 mt-1">Monitor operator performance and assignments</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleExport}
          >
            <Download />
            <span>Export</span>
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Operators</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalOperators}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Users className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Active Now</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalActiveOperators}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <CheckCircle className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Avg Quality Score</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{avgQualityScore.toFixed(1)}%</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Award className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Today Produced</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalTodayProduced}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Package className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>

      {/* Shift Summaries */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
        {shiftSummaries.map((shift) => (
          <div key={shift.shift} className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">{shift.shift.replace(/ shift$/i, '')} shift</h3>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-sm text-gray-600">Total Operators</p>
                <p className="text-xl font-semibold text-gray-900">{shift.totalOperators}</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-sm text-gray-600">Active</p>
                <p className="text-xl font-semibold text-gray-900">{shift.activeOperators}</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-sm text-gray-600">On Break</p>
                <p className="text-xl font-semibold text-gray-900">{shift.onBreak}</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-sm text-gray-600">Idle</p>
                <p className="text-xl font-semibold text-gray-900">{shift.idle}</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-sm text-gray-600">Produced Today</p>
                <p className="text-xl font-semibold text-gray-900">{shift.totalProduced}</p>
              </div>
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <p className="text-sm text-gray-600">Avg Efficiency</p>
                <p className="text-xl font-semibold text-gray-900">{Number(shift.avgEfficiency ?? 0).toFixed(0)}%</p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-400" />
          <ListSelect list="departments" keepEmpty
            value={filterDepartment}
            onChange={(e) => setFilterDepartment(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Departments</option>
          </ListSelect>
          <select
            value={filterShift}
            onChange={(e) => setFilterShift(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Shifts</option>
            <ColumnOptions rows={operators} column="shift" />
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="on-break">On Break</option>
            <option value="idle">Idle</option>
            <option value="offline">Offline</option>
          </select>
        </div>
      </div>

      {/* Operators Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Operator</th>
                <th>Department</th>
                <th className="text-center">Shift</th>
                <th>Current Assignment</th>
                <th className="text-right">Today</th>
                <th className="text-center">Efficiency</th>
                <th className="text-center">Quality</th>
                <th className="text-center">Grade</th>
                <th className="text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredOperators.map((operator) => (
                <tr
                  key={operator.id}
                  className="cursor-pointer"
                  onClick={() => handleViewOperator(operator)}
                >
                  <td>
                    <div>
                      <div className="font-medium text-gray-900">{operator.operatorName}</div>
                      <div className="text-gray-500">{operator.employeeId}</div>
                    </div>
                  </td>
                  <td>
                    <span className="text-gray-700">{operator.department}</span>
                  </td>
                  <td className="text-center">
                    <span className="text-gray-700 capitalize">{operator.shift}</span>
                  </td>
                  <td>
                    {operator.status === 'active' && operator.currentWO ? (
                      <div>
                        <div className="font-medium text-blue-600">{operator.currentWO}</div>
                        <div className="text-gray-500">{operator.station}</div>
                        <div className="text-xs text-gray-400">{operator.currentProduct}</div>
                      </div>
                    ) : (
                      <span className="text-gray-400">Not assigned</span>
                    )}
                  </td>
                  <td className="text-right">
                    <div className="font-medium text-gray-900">{operator.todayProduced}</div>
                  </td>
                  <td className="text-center">
                    {operator.status === 'active' ? (
                      <span className={`font-semibold ${getEfficiencyColor(operator.todayEfficiency)}`}>
                        {operator.todayEfficiency}%
                      </span>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="text-center">
                    <div className="flex items-center justify-center gap-1">
                      <Award className={`w-4 h-4 ${operator.qualityScore >= 95 ? 'text-green-600' : 'text-yellow-600'}`} />
                      <span className="font-medium text-gray-900">{operator.qualityScore > 0 ? `${operator.qualityScore.toFixed(1)}%` : '-'}</span>
                    </div>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${getSkillColor(operator.skillLevel.toLowerCase())}`}>
                      {operator.skillLevel}
                    </span>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(operator.status)}`}>
                      {operator.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {/* Modals */}
      <OperatorDetailModal
        isOpen={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        operator={selectedOperator}
      />

      <OperatorExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        onExport={handleExportSubmit}
        operatorName={selectedOperator?.name}
      />
    </div>
  );
}
