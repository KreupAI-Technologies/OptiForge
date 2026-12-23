'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ExportReportModal, RequestResourcesModal, WorkCenterConfigModal } from '@/components/production/CapacityPlanningModals';
import { exportToCsv } from '@/lib/export';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import {
  Factory,
  Users,
  Clock,
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  Settings,
  Download,
  Plus,
  Edit,
  Eye,
  Calendar,
  BarChart3,
  Activity,
  Zap,
  Target,
  DollarSign,
  RefreshCw,
  Filter,
  ChevronRight,
  ChevronDown,
  Info,
  AlertCircle,
  TrendingDown,
  MinusCircle,
  PlusCircle,
  Clock3,
  Sun,
  Moon,
  Sunrise,
  Sunset,
  Package,
  Wrench,
  Save,
  Play,
  ExternalLink,
  FileText,
  Send,
  Truck,
  ShoppingCart,
  Box,
  Layers,
  Maximize2,
  Minimize2,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';

// TypeScript Interfaces
interface WorkCenterCapacity {
  id: string;
  workCenterCode: string;
  workCenterName: string;
  department: string;
  numberOfMachines: number;
  shiftsPerDay: 1 | 2 | 3;
  hoursPerShift: number;
  workingDaysPerWeek: number;
  efficiencyFactor: number;
  availableCapacityHours: number;
  status: 'active' | 'inactive' | 'maintenance';
  costPerHour: number;
}

// Calculate Capacity for Work Center
const calculateCapacity = (wc: WorkCenterCapacity): number => {
  // Capacity = Machines × Shifts × Hours/Shift × Days/Week × Efficiency
  return wc.numberOfMachines * wc.shiftsPerDay * wc.hoursPerShift * wc.workingDaysPerWeek * wc.efficiencyFactor;
};

const CapacityPlanningPage = () => {
  // State Management
  const router = useRouter();
  const [viewMode, setViewMode] = useState<'weekly' | 'monthly'>('weekly');
  const [selectedWorkCenter, setSelectedWorkCenter] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'capacity' | 'bottlenecks' | 'leveling' | 'overtime' | 'scenarios' | 'machine-labor'>('capacity');
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());

  // Modal states
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isResourceRequestModalOpen, setIsResourceRequestModalOpen] = useState(false);
  const [isWorkCenterConfigModalOpen, setIsWorkCenterConfigModalOpen] = useState(false);
  const [selectedWorkCenterForConfig, setSelectedWorkCenterForConfig] = useState<any | null>(null);
  const [editMode, setEditMode] = useState(false);
  const [filterDepartment, setFilterDepartment] = useState<string>('all');
  const [planningStrategy, setPlanningStrategy] = useState<'chase' | 'level' | 'mixed'>('mixed');
  const [scenarioName, setScenarioName] = useState('');

  // Work center capacity — loaded live from the backend (no mock fallback).
  const [workCenters, setWorkCenters] = useState<WorkCenterCapacity[]>([]);
  const [capacityLoadError, setCapacityLoadError] = useState<string | null>(null);
  const [capacityActionMessage, setCapacityActionMessage] = useState<string | null>(null);
  const [capacityActionBusy, setCapacityActionBusy] = useState(false);


  // Raw capacity plans, used for the summary tiles (utilization, bottlenecks, overtime).
  const [rawPlans, setRawPlans] = useState<any[]>([]);

  const mapWorkCenter = (r: any): WorkCenterCapacity => {
    const hoursPerDay = Number(r?.workingHoursPerDay) || 8;
    const shiftsPerDay = Math.min(3, Math.max(1, Math.round(hoursPerDay / 8))) as 1 | 2 | 3;
    const wc: WorkCenterCapacity = {
      id: String(r?.id ?? ''),
      workCenterCode: r?.workCenterCode ?? '',
      workCenterName: r?.workCenterName ?? '',
      department: r?.department ?? '',
      numberOfMachines: Number(r?.numberOfStations) || 1,
      shiftsPerDay,
      hoursPerShift: hoursPerDay / shiftsPerDay,
      workingDaysPerWeek: Number(r?.workingDaysPerWeek) || 5,
      efficiencyFactor: (Number(r?.efficiency) || 100) / 100,
      availableCapacityHours: 0,
      status: String(r?.status ?? 'active').toLowerCase() as WorkCenterCapacity['status'],
      costPerHour: Number(r?.totalCostPerHour) || 0,
    };
    return { ...wc, availableCapacityHours: calculateCapacity(wc) };
  };

  const loadCapacity = useCallback(async () => {
    setCapacityLoadError(null);
    try {
      const [centers, plans] = await Promise.all([
        ProductionOrphanService.getWorkCenters(),
        ProductionOrphanService.getCapacityPlans(),
      ]);
      const rows = (res: any): any[] => (Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : []);
      setWorkCenters(rows(centers).map(mapWorkCenter));
      setRawPlans(rows(plans));
    } catch (err) {
      setCapacityLoadError(err instanceof Error ? err.message : 'Failed to load capacity.');
      setWorkCenters([]);
      setRawPlans([]);
    }
  }, []);

  useEffect(() => {
    loadCapacity();
  }, [loadCapacity]);

  // Calculate Summary Statistics
  const calculateStats = () => {
    const totalWorkCenters = workCenters.length;
    const totalCapacity = workCenters.reduce((sum, wc) => sum + (Number(wc.availableCapacityHours) || 0), 0);

    // Average utilization, bottlenecks and overtime come from the live capacity plans.
    const utils = rawPlans
      .map((p) => Number(p?.utilizationPercentage ?? (Number(p?.availableCapacity) > 0 ? (Number(p?.requiredCapacity) / Number(p?.availableCapacity)) * 100 : NaN)))
      .filter((n) => Number.isFinite(n));
    const avgUtilization = utils.length > 0 ? utils.reduce((t, n) => t + n, 0) / (utils.length || 1) : 0;

    const bottleneckCenters = new Set(
      rawPlans
        .filter((p) => p?.isBottleneck || Number(p?.utilizationPercentage ?? 0) >= 100)
        .map((p) => p?.workCenterId ?? p?.id),
    ).size;
    const totalOvertimeHours = rawPlans.reduce((sum, p) => sum + (Number(p?.totalOvertimeHours) || 0), 0);

    return { totalWorkCenters, totalCapacity, avgUtilization, bottleneckCenters, totalOvertimeHours };
  };

  const stats = calculateStats();

  // Update Work Center
  const updateWorkCenter = (id: string, updates: Partial<WorkCenterCapacity>) => {
    setWorkCenters((prev) =>
      prev.map((wc) => {
        if (wc.id === id) {
          const updated = { ...wc, ...updates };
          updated.availableCapacityHours = calculateCapacity(updated);
          return updated;
        }
        return wc;
      })
    );
  };

  // Toggle row expansion
  const toggleRowExpansion = (id: string) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedRows(newExpanded);
  };

  // Get status color
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'ok':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'tight':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'moderate-overload':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'severe-overload':
        return 'bg-red-100 text-red-800 border-red-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  // Get utilization color
  const getUtilizationColor = (utilization: number) => {
    if (utilization < 85) return 'text-green-600';
    if (utilization < 100) return 'text-yellow-600';
    if (utilization < 110) return 'text-orange-600';
    return 'text-red-600';
  };

  // Optimize Schedule — runs the deterministic level-load pass for every loaded
  // capacity plan via POST /production/capacity-plans/:id/optimize.
  const optimizeSchedule = async () => {
    const ids = rawPlans.map((p) => p.id).filter(Boolean);
    if (ids.length === 0) {
      setCapacityActionMessage('No capacity plans available to optimize.');
      return;
    }
    setCapacityActionBusy(true);
    setCapacityActionMessage(null);
    try {
      await Promise.all(ids.map((id) => ProductionOrphanService.optimizeCapacityPlan(id)));
      setCapacityActionMessage(`Optimized ${ids.length} capacity plan(s).`);
      await loadCapacity();
    } catch (err) {
      setCapacityActionMessage(
        err instanceof Error ? err.message : 'Failed to optimize schedule.',
      );
    } finally {
      setCapacityActionBusy(false);
    }
  };

  // Plan Overtime — persists overtime allocations covering the shortfall for each
  // loaded capacity plan via POST /production/capacity-plans/:id/plan-overtime.
  const planOvertime = async () => {
    const ids = rawPlans.map((p) => p.id).filter(Boolean);
    if (ids.length === 0) {
      setCapacityActionMessage('No capacity plans available for overtime planning.');
      return;
    }
    setCapacityActionBusy(true);
    setCapacityActionMessage(null);
    try {
      await Promise.all(ids.map((id) => ProductionOrphanService.planCapacityOvertime(id)));
      setCapacityActionMessage(`Overtime planned for ${ids.length} capacity plan(s).`);
      await loadCapacity();
    } catch (err) {
      setCapacityActionMessage(
        err instanceof Error ? err.message : 'Failed to plan overtime.',
      );
    } finally {
      setCapacityActionBusy(false);
    }
  };

  // Export Report
  const exportReport = () => {
    setIsExportModalOpen(true);
  };

  // Handler functions
  const handleExport = (format: string, options: any) => {
    exportToCsv('capacity-planning', workCenters as unknown as Record<string, unknown>[]);
  };

  const handleResourceRequest = async (request: any) => {
    const center = workCenters.find((wc) => wc.id === request.workCenter);
    const quantity = Number(request.quantity) || 1;
    const today = new Date().toISOString().slice(0, 10);
    try {
      await ProductionOrphanService.createCapacityPlan({
        planNumber: `RES-${Date.now()}`,
        name: `${quantity} x ${request.resourceType} for ${center?.workCenterName ?? 'work center'}`,
        description: request.justification,
        planType: 'rough_cut',
        startDate: today,
        endDate: request.requiredBy < today ? today : request.requiredBy,
        workCenterId: center?.id ?? null,
        availableCapacity: center?.availableCapacityHours ?? 0,
        requiredCapacity: (center?.availableCapacityHours ?? 0) + quantity * 40,
        constraints: [
          {
            type: `${request.resourceType} (${request.duration})`,
            description: request.justification,
            impact: [request.priority, request.estimatedCost && `estimated cost ${request.estimatedCost}`]
              .filter(Boolean)
              .join(', '),
          },
        ],
      });
      await loadCapacity();
      setCapacityActionMessage('Resource request saved as a draft capacity plan.');
    } catch (err) {
      setCapacityLoadError(err instanceof Error ? err.message : 'Could not save the resource request.');
    }
  };

  const handleWorkCenterConfigSave = async (config: any) => {
    if (!selectedWorkCenterForConfig) return;
    try {
      await ProductionOrphanService.updateWorkCenter(selectedWorkCenterForConfig.id, {
        workCenterName: config.workCenterName,
        numberOfStations: config.numberOfMachines,
        workingHoursPerDay: Math.round(config.shiftsPerDay * config.hoursPerShift),
        workingDaysPerWeek: config.workingDaysPerWeek,
        efficiency: config.efficiencyFactor,
      });
      await loadCapacity();
      setCapacityActionMessage(`${config.workCenterName} was updated.`);
    } catch (err) {
      setCapacityLoadError(err instanceof Error ? err.message : 'Could not save the work center.');
    }
  };

  return (
    <div className="p-6 space-y-3 bg-gray-50 min-h-screen">
      {capacityLoadError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{capacityLoadError}</div>
      )}
      {capacityActionMessage && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <span>{capacityActionMessage}</span>
          <button onClick={() => setCapacityActionMessage(null)} className="text-blue-500 hover:text-blue-800">Dismiss</button>
        </div>
      )}
      {/* Header Section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
              <Factory className="h-8 w-8 text-blue-600" />
              Capacity Planning & Analysis
            </h1>
            <p className="text-gray-600 mt-1">
              Balance production load with available capacity across work centers
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setEditMode(!editMode)}
              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium flex items-center gap-2"
            >
              {editMode ? <Eye className="h-4 w-4" /> : <Edit className="h-4 w-4" />}
              {editMode ? 'View Mode' : 'Edit Mode'}
            </button>
            <button
              onClick={optimizeSchedule}
              disabled={capacityActionBusy}
              className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Settings className="h-4 w-4" />
              {capacityActionBusy ? 'Working…' : 'Optimize Schedule'}
            </button>
            <button
              onClick={planOvertime}
              disabled={capacityActionBusy}
              className="px-4 py-2 bg-orange-600 text-white rounded-lg hover:bg-orange-700 font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Clock className="h-4 w-4" />
              {capacityActionBusy ? 'Working…' : 'Plan Overtime'}
            </button>
            <button
              onClick={() => router.push('/production/settings/work-centers')}
              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium flex items-center gap-2"
            >
              <Settings className="h-4 w-4" />
              Settings
            </button>
          </div>
        </div>

        {/* View Mode Selector */}
        <div className="flex items-center gap-2 mb-2">
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-700">Planning Period:</label>
            <div className="flex bg-gray-100 rounded-lg p-1">
              <button
                onClick={() => setViewMode('weekly')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  viewMode === 'weekly'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Weekly
              </button>
              <button
                onClick={() => setViewMode('monthly')}
                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                  viewMode === 'monthly'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Monthly
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-gray-700">Planning Strategy:</label>
            <select
              value={planningStrategy}
              onChange={(e) => setPlanningStrategy(e.target.value as any)}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
            >
              <option value="chase">Chase Demand (Vary Capacity)</option>
              <option value="level">Level Production (Constant Capacity)</option>
              <option value="mixed">Mixed Strategy</option>
            </select>
          </div>

          <button
            onClick={async () => {
              await loadCapacity();
              setCapacityActionMessage('Capacity recalculated from the latest plans.');
            }}
            disabled={capacityActionBusy}
            className="ml-auto px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium flex items-center gap-2">
            <RefreshCw className="h-4 w-4" />
            Recalculate
          </button>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-4 gap-2">
          <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-blue-600">Total Work Centers</p>
                <p className="text-2xl font-bold text-blue-900 mt-1">{stats.totalWorkCenters}</p>
                <p className="text-xs text-blue-600 mt-1">Active production centers</p>
              </div>
              <Factory className="h-10 w-10 text-blue-400" />
            </div>
          </div>

          <div className="bg-green-50 rounded-lg p-3 border border-green-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-green-600">Avg Utilization</p>
                <p className="text-2xl font-bold text-green-900 mt-1">{Number(stats.avgUtilization ?? 0).toFixed(1)}%</p>
                <p className="text-xs text-green-600 mt-1">Across all centers</p>
              </div>
              <BarChart3 className="h-10 w-10 text-green-400" />
            </div>
          </div>

          <div className="bg-orange-50 rounded-lg p-3 border border-orange-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-orange-600">Bottleneck Centers</p>
                <p className="text-2xl font-bold text-orange-900 mt-1">{stats.bottleneckCenters}</p>
                <p className="text-xs text-orange-600 mt-1">Require attention</p>
              </div>
              <AlertTriangle className="h-10 w-10 text-orange-400" />
            </div>
          </div>

          <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-purple-600">Overtime Hours</p>
                <p className="text-2xl font-bold text-purple-900 mt-1">{stats.totalOvertimeHours}</p>
                <p className="text-xs text-purple-600 mt-1">Planned for next 4 weeks</p>
              </div>
              <Clock className="h-10 w-10 text-purple-400" />
            </div>
          </div>
        </div>
      </div>

      {/* Planning Strategy Info */}
      <div className={`rounded-lg p-3 border ${
        planningStrategy === 'chase' ? 'bg-blue-50 border-blue-200' :
        planningStrategy === 'level' ? 'bg-green-50 border-green-200' :
        'bg-purple-50 border-purple-200'
      }`}>
        <div className="flex items-start gap-3">
          <Info className={`h-5 w-5 flex-shrink-0 mt-0.5 ${
            planningStrategy === 'chase' ? 'text-blue-600' :
            planningStrategy === 'level' ? 'text-green-600' :
            'text-purple-600'
          }`} />
          <div>
            <h3 className={`font-semibold ${
              planningStrategy === 'chase' ? 'text-blue-900' :
              planningStrategy === 'level' ? 'text-green-900' :
              'text-purple-900'
            }`}>
              {planningStrategy === 'chase' ? 'Chase Demand Strategy' :
               planningStrategy === 'level' ? 'Level Production Strategy' :
               'Mixed Strategy'}
            </h3>
            <p className={`text-sm mt-1 ${
              planningStrategy === 'chase' ? 'text-blue-700' :
              planningStrategy === 'level' ? 'text-green-700' :
              'text-purple-700'
            }`}>
              {planningStrategy === 'chase'
                ? 'Vary capacity (overtime, shifts, temporary workers) to match demand fluctuations. Higher flexibility, variable costs.'
                : planningStrategy === 'level'
                ? 'Maintain constant capacity and production rate. Build inventory during low demand, use it during peaks. Stable workforce, carrying costs.'
                : 'Combination of capacity variation and inventory management. Balance flexibility with stability and cost optimization.'}
            </p>
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center justify-between bg-white rounded-lg shadow-sm border border-gray-200 p-3">
        <div className="text-sm text-gray-600" suppressHydrationWarning>
          Last updated: {new Date().toLocaleString()}
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={exportReport}
            className="px-3 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 font-medium flex items-center gap-2"
          >
            <Download className="h-5 w-5" />
            Export Report
          </button>
          <button
            onClick={() => setIsResourceRequestModalOpen(true)}
            className="px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium flex items-center gap-2"
          >
            <Send className="h-5 w-5" />
            Request Additional Resources
          </button>
        </div>
      </div>

      {/* Modals */}
      <ExportReportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        onExport={handleExport}
      />
      <RequestResourcesModal
        isOpen={isResourceRequestModalOpen}
        onClose={() => setIsResourceRequestModalOpen(false)}
        workCenters={workCenters}
        onSubmit={handleResourceRequest}
      />
      <WorkCenterConfigModal
        isOpen={isWorkCenterConfigModalOpen}
        onClose={() => {
          setIsWorkCenterConfigModalOpen(false);
          setSelectedWorkCenterForConfig(null);
        }}
        key={selectedWorkCenterForConfig?.id ?? 'none'}
        workCenter={
          selectedWorkCenterForConfig && {
            ...selectedWorkCenterForConfig,
            efficiencyFactor: Math.round(selectedWorkCenterForConfig.efficiencyFactor * 100),
          }
        }
        onSave={handleWorkCenterConfigSave}
      />
    </div>
  );
};

export default CapacityPlanningPage;
