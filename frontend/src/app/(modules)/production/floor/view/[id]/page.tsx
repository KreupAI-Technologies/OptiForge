'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { exportToJson } from '@/lib/export';
import {
  ArrowLeft,
  Activity,
  Users,
  Package,
  Wrench,
  Download,
  Edit,
  Play,
  Pause,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Target,
  CircleDot,
  User,
  BookOpen,
  Box,
  AlertCircle,
  PackageCheck,
  TrendingDown,
  Banknote,
  Settings,
  RefreshCw,
  Calendar,
  Radio,
  Gauge,
  Factory,
  ClipboardList,
} from 'lucide-react';
import { currencySign } from '@/lib/currency';

// TypeScript Interfaces
interface FloorActivity {
  id: string;
  workCenter: string;
  status: 'running' | 'idle' | 'setup' | 'breakdown';
  statusColor: string;
  currentWO: string;
  product: string;
  targetQuantity: number;
  producedQuantity: number;
  progress: number;
  plannedCycleTime: number; // seconds
  actualCycleTime: number; // seconds
  operator: string;
  operatorId: string;
  startTime: string;
  elapsedTime: string; // HH:MM
  machineStatus: 'running' | 'idle' | 'breakdown' | 'setup';
  machineHealth: number; // 0-100
  temperature: number; // celsius
  speed: number; // rpm or units/hr
  lastUpdate: string;
}

interface OperatorPerformance {
  id: string;
  operatorName: string;
  operatorId: string;
  photo: string;
  workCenter: string;
  operationsCompleted: number;
  quantityProduced: number;
  targetQuantity: number;
  efficiency: number; // percentage
  qualityScore: number; // percentage
  loginTime: string;
  hoursWorked: number;
  skills: string[];
  certifications: string[];
  trainingNeeded: string[];
  performanceRating: 'excellent' | 'good' | 'average' | 'poor';
  attendanceStreak: number; // days
}

interface MaterialConsumption {
  id: string;
  materialCode: string;
  materialDescription: string;
  requiredQuantity: number;
  issuedQuantity: number;
  consumedQuantity: number;
  balanceQuantity: number;
  variance: number; // positive = over consumption
  variancePercent: number;
  scrapQuantity: number;
  scrapPercent: number;
  storageLocation: string;
  batchNumber: string;
  lotNumber: string;
  expiryDate: string;
  unitCost: number;
  totalCost: number;
  status: 'adequate' | 'low' | 'critical' | 'excess';
}

interface ToolTracking {
  id: string;
  toolId: string;
  toolDescription: string;
  toolType: 'cutting' | 'die' | 'mold' | 'fixture' | 'gauge';
  workCenter: string;
  toolLife: number; // remaining percentage
  totalLifeCapacity: number; // shots or hours
  usedLife: number;
  remainingLife: number;
  usageCountToday: number;
  status: 'active' | 'due_for_maintenance' | 'replacement_due' | 'broken';
  lastMaintenanceDate: string;
  nextMaintenanceDue: string;
  maintenanceInterval: number; // shots or hours
  costPerPart: number;
  toolLocation: string;
  assignedOperator: string;
}

interface DowntimeAlert {
  id: string;
  workCenter: string;
  reason: string;
  category: 'breakdown' | 'material' | 'quality' | 'setup' | 'tool' | 'other';
  startTime: string;
  duration: string; // HH:MM
  severity: 'high' | 'medium' | 'low';
  status: 'ongoing' | 'resolved';
  actionTaken?: string;
}

interface MaterialRequest {
  id: string;
  workCenter: string;
  materialCode: string;
  materialName: string;
  requestedQuantity: number;
  urgency: 'normal' | 'urgent' | 'critical';
  requestedBy: string;
  requestedAt: string;
  status: 'pending' | 'approved' | 'issued' | 'rejected';
}

interface QualityAlert {
  id: string;
  workCenter: string;
  woNumber: string;
  product: string;
  defectType: string;
  defectCount: number;
  severity: 'critical' | 'major' | 'minor';
  reportedBy: string;
  reportedAt: string;
  status: 'open' | 'under_investigation' | 'resolved';
}

interface ShiftHandoverNote {
  id: string;
  fromShift: string;
  toShift: string;
  date: string;
  notes: string;
  pendingIssues: string[];
  completedWOs: number;
  ongoingWOs: number;
  handoverBy: string;
  acknowledgedBy?: string;
  acknowledgedAt?: string;
}

interface ActivityTimelineItem {
  id: string;
  timestamp: string;
  type: 'production' | 'downtime' | 'material' | 'quality' | 'tool' | 'operator';
  workCenter: string;
  description: string;
  details: string;
  severity?: 'info' | 'warning' | 'error' | 'success';
}

interface ProductionFloorData {
  id: string;
  floorName: string;
  workCenterName: string;
  shift: string;
  shiftStartTime: string;
  shiftEndTime: string;
  date: string;
  status: 'active' | 'idle' | 'breakdown' | 'maintenance';
  activeWorkOrders: number;
  outputToday: number;
  outputTarget: number;
  oee: number; // Overall Equipment Effectiveness %
  availability: number; // %
  performance: number; // %
  quality: number; // %
  downtimeHours: number;
  plannedDowntime: number;
  unplannedDowntime: number;
  supervisor: string;
  totalOperators: number;
  activeOperators: number;
  floorActivities: FloorActivity[];
  operatorPerformance: OperatorPerformance[];
  materialConsumption: MaterialConsumption[];
  toolTracking: ToolTracking[];
  downtimeAlerts: DowntimeAlert[];
  materialRequests: MaterialRequest[];
  qualityAlerts: QualityAlert[];
  shiftHandoverNotes: ShiftHandoverNote[];
  activityTimeline: ActivityTimelineItem[];
}

/** What the production entry recorded, in the shape this screen shows. */
function fromEntry(details: any, workCenter: string) {
  if (!details) return {};
  const downtime: any[] = details.downtimeEntries ?? [];
  const hours = (type?: string) =>
    Math.round((downtime.filter((d) => !type || d.downtimeType === type).reduce((t, d) => t + (Number(d.duration) || 0), 0) / 60) * 100) / 100;
  const made = (Number(details.okQuantity) || 0) + (Number(details.rejectionQuantity) || 0) + (Number(details.reworkQuantity) || 0);
  return {
    downtimeHours: hours(),
    plannedDowntime: hours('planned'),
    unplannedDowntime: hours('unplanned'),
    ...(made > 0 && { quality: Math.round((Number(details.okQuantity) / made) * 1000) / 10 }),
    downtimeAlerts: downtime.map((d) => ({
      id: d.id,
      workCenter,
      reason: d.reason,
      startTime: d.startTime,
      duration: `${Number(d.duration) || 0} min`,
      severity: d.downtimeType === 'unplanned' ? 'high' : 'low',
      status: d.endTime ? 'resolved' : 'ongoing',
    })),
    materialConsumption: (details.materialEntries ?? []).map((m: any) => {
      const required = Number(m.requiredQuantity) || 0;
      const consumed = Number(m.consumedQuantity) || 0;
      const scrap = Number(m.scrapQuantity) || 0;
      const share = (part: number, whole: number) => (whole ? Math.round((part / whole) * 1000) / 10 : 0);
      return {
        id: m.id,
        materialCode: m.materialCode,
        materialDescription: m.materialName,
        requiredQuantity: required,
        issuedQuantity: consumed,
        consumedQuantity: consumed,
        balanceQuantity: 0,
        variance: consumed - required,
        variancePercent: share(consumed - required, required),
        scrapQuantity: scrap,
        scrapPercent: share(scrap, consumed),
        storageLocation: '',
        batchNumber: m.batchNumber,
        lotNumber: m.lotNumber,
        expiryDate: '',
        unitCost: 0,
        totalCost: 0,
        status: 'adequate',
      };
    }),
  };
}

export default function ProductionFloorViewPage() {
  const params = useParams();
  const router = useRouter();
  const floorId = params.id as string;

  const [activeTab, setActiveTab] = useState<'floor' | 'operators' | 'materials' | 'tools'>('floor');
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastRefreshTime, setLastRefreshTime] = useState<string>('');

  // Filled from the floor-activity record loaded below; empty until it arrives.
  const [floorData, setFloorData] = useState<ProductionFloorData>({
    id: floorId,
    floorName: '',
    workCenterName: '',
    shift: '',
    shiftStartTime: '',
    shiftEndTime: '',
    date: '',
    status: 'idle',
    activeWorkOrders: 0,
    outputToday: 0,
    outputTarget: 0,
    oee: 0,
    availability: 0,
    performance: 0,
    quality: 0,
    downtimeHours: 0,
    plannedDowntime: 0,
    unplannedDowntime: 0,
    supervisor: '',
    totalOperators: 0,
    activeOperators: 0,
    floorActivities: [],
    operatorPerformance: [],
    materialConsumption: [],
    toolTracking: [],
    downtimeAlerts: [],
    materialRequests: [],
    qualityAlerts: [],
    shiftHandoverNotes: [],
    activityTimeline: [],
  });

  // Fields the record does not have keep their empty starting value.
  useEffect(() => {
    let cancelled = false;

    const loadFloorData = async () => {
      try {
        let raw: any = null;
        if (floorId) {
          try {
            raw = await ProductionOrphanService.getFloorActivity(floorId);
          } catch {
            // Fall through to list fetch below if single-record fetch fails.
          }
        }
        if (!raw) {
          const list = await ProductionOrphanService.getFloorActivities();
          if (Array.isArray(list)) {
            raw = list.find((a: any) => String(a?.id) === String(floorId)) ?? null;
          }
        }

        if (!cancelled && raw && typeof raw === 'object') {
          raw = { ...raw, ...fromEntry(raw.details, raw.workCenter) };
          setFloorData((prev) => {
            const num = (v: any, fallback: number) =>
              v === null || v === undefined || Number.isNaN(Number(v))
                ? fallback
                : Number(v);
            const str = (v: any, fallback: string) =>
              v === null || v === undefined ? fallback : String(v);
            const arr = <T,>(v: any, fallback: T[]): T[] =>
              Array.isArray(v) ? v : fallback;

            return {
              ...prev,
              id: str(raw.id, prev.id),
              floorName: str(raw.floorName ?? raw.name ?? raw.workCenter, prev.floorName),
              workCenterName: str(
                raw.workCenterName ?? raw.workCenter,
                prev.workCenterName
              ),
              shift: str(raw.shift, prev.shift),
              shiftStartTime: str(raw.shiftStartTime, prev.shiftStartTime),
              shiftEndTime: str(raw.shiftEndTime, prev.shiftEndTime),
              date: str(raw.date, prev.date),
              status: str(raw.status, prev.status) as ProductionFloorData['status'],
              activeWorkOrders: num(raw.activeWorkOrders, prev.activeWorkOrders),
              outputToday: num(raw.outputToday ?? raw.producedQuantity ?? raw.outputQty, prev.outputToday),
              outputTarget: num(raw.outputTarget ?? raw.targetQuantity ?? raw.targetQty, prev.outputTarget),
              oee: num(raw.oee, prev.oee),
              availability: num(raw.availability, prev.availability),
              performance: num(raw.performance ?? raw.efficiencyPercent, prev.performance),
              quality: num(raw.quality, prev.quality),
              downtimeHours: num(raw.downtimeHours, prev.downtimeHours),
              plannedDowntime: num(raw.plannedDowntime, prev.plannedDowntime),
              unplannedDowntime: num(raw.unplannedDowntime, prev.unplannedDowntime),
              supervisor: str(raw.supervisor ?? raw.operatorName, prev.supervisor),
              totalOperators: num(raw.totalOperators, prev.totalOperators),
              activeOperators: num(raw.activeOperators, prev.activeOperators),
              floorActivities: arr(raw.floorActivities, prev.floorActivities),
              operatorPerformance: arr(raw.operatorPerformance, prev.operatorPerformance),
              materialConsumption: arr(raw.materialConsumption, prev.materialConsumption),
              toolTracking: arr(raw.toolTracking, prev.toolTracking),
              downtimeAlerts: arr(raw.downtimeAlerts, prev.downtimeAlerts),
              materialRequests: arr(raw.materialRequests, prev.materialRequests),
              qualityAlerts: arr(raw.qualityAlerts, prev.qualityAlerts),
              shiftHandoverNotes: arr(raw.shiftHandoverNotes, prev.shiftHandoverNotes),
              activityTimeline: arr(raw.activityTimeline, prev.activityTimeline),
            };
          });
        }
      } catch (err) {
        console.error('Failed to load floor activity', err);
      } finally {
        if (!cancelled) {
          setLoading(false);
          setLastRefreshTime(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
        }
      }
    };

    loadFloorData();

    // Auto-refresh every minute
    if (autoRefresh) {
      const interval = setInterval(() => {
        setLastRefreshTime(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
        loadFloorData();
      }, 60000);

      return () => {
        cancelled = true;
        clearInterval(interval);
      };
    }

    return () => {
      cancelled = true;
    };
  }, [autoRefresh, floorId]);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'running':
      case 'active':
        return 'bg-green-100 text-green-800 border-green-300';
      case 'idle':
        return 'bg-yellow-100 text-yellow-800 border-yellow-300';
      case 'setup':
        return 'bg-blue-100 text-blue-800 border-blue-300';
      case 'breakdown':
        return 'bg-red-100 text-red-800 border-red-300';
      case 'maintenance':
        return 'bg-purple-100 text-purple-800 border-purple-300';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-300';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'running':
        return <Play className="w-4 h-4" />;
      case 'idle':
        return <Pause className="w-4 h-4" />;
      case 'setup':
        return <Settings className="w-4 h-4" />;
      case 'breakdown':
        return <AlertTriangle className="w-4 h-4" />;
      default:
        return <CircleDot className="w-4 h-4" />;
    }
  };

  const getMachineStatusColor = (status: string) => {
    switch (status) {
      case 'running':
        return 'bg-green-500';
      case 'idle':
        return 'bg-yellow-500';
      case 'breakdown':
        return 'bg-red-500';
      case 'setup':
        return 'bg-blue-500';
      default:
        return 'bg-gray-500';
    }
  };

  const getPerformanceRatingColor = (rating: string) => {
    switch (rating) {
      case 'excellent':
        return 'bg-green-100 text-green-800';
      case 'good':
        return 'bg-blue-100 text-blue-800';
      case 'average':
        return 'bg-yellow-100 text-yellow-800';
      case 'poor':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getMaterialStatusColor = (status: string) => {
    switch (status) {
      case 'adequate':
        return 'bg-green-100 text-green-800';
      case 'low':
        return 'bg-yellow-100 text-yellow-800';
      case 'critical':
        return 'bg-red-100 text-red-800';
      case 'excess':
        return 'bg-blue-100 text-blue-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getToolStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'bg-green-100 text-green-800';
      case 'due_for_maintenance':
        return 'bg-yellow-100 text-yellow-800';
      case 'replacement_due':
        return 'bg-red-100 text-red-800';
      case 'broken':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getUrgencyColor = (urgency: string) => {
    switch (urgency) {
      case 'critical':
        return 'bg-red-100 text-red-800';
      case 'urgent':
        return 'bg-orange-100 text-orange-800';
      case 'normal':
        return 'bg-blue-100 text-blue-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical':
      case 'high':
        return 'bg-red-100 text-red-800';
      case 'major':
      case 'medium':
        return 'bg-orange-100 text-orange-800';
      case 'minor':
      case 'low':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getTimelineSeverityColor = (severity?: string) => {
    switch (severity) {
      case 'success':
        return 'bg-green-500';
      case 'warning':
        return 'bg-yellow-500';
      case 'error':
        return 'bg-red-500';
      case 'info':
      default:
        return 'bg-blue-500';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          <p className="mt-3 text-gray-600">Loading production floor data...</p>
        </div>
      </div>
    );
  }

  const handleExportReport = () => {
    const { floorActivities, operatorPerformance, materialConsumption, toolTracking, downtimeAlerts, materialRequests, qualityAlerts, shiftHandoverNotes, activityTimeline, ...summary } = floorData;
    exportToJson(`floor-report-${floorData.floorName || floorId}-${new Date().toISOString().slice(0, 10)}`, {
      summary,
      floorActivities,
      operatorPerformance,
      materialConsumption,
      toolTracking,
      downtimeAlerts,
      materialRequests,
      qualityAlerts,
      shiftHandoverNotes,
      activityTimeline,
      exportedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="p-3">
      {/* Header */}
      <div className="mb-2">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center space-x-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.push('/production/floor')}
            >
              <ArrowLeft />
            </Button>
            <div>
              <h1 className="text-xl font-semibold text-gray-900">{floorData.floorName}</h1>
              <p className="text-gray-600">{floorData.workCenterName}</p>
            </div>
          </div>
          <div className="flex items-center space-x-3">
            <button
              onClick={() => setAutoRefresh(!autoRefresh)}
              className={`flex items-center space-x-2 px-4 py-2 rounded-lg border transition-colors ${
                autoRefresh
                  ? 'bg-green-50 text-green-700 border-green-300'
                  : 'bg-gray-50 text-gray-700 border-gray-300'
              }`}
            >
              <Radio className="w-4 h-4" />
              <span className="text-sm font-medium">
                {autoRefresh ? 'Auto-Refresh ON' : 'Auto-Refresh OFF'}
              </span>
            </button>
            <Button
              onClick={() => router.push(`/production/floor/edit/${floorId}`)}
            >
              <Edit />
              <span>Record Production</span>
            </Button>
            <Button variant="outline" onClick={handleExportReport}>
              <Download />
              <span>Export Report</span>
            </Button>
          </div>
        </div>

        {/* Floor Info */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
          <div className="bg-white p-3 rounded-lg border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Shift</p>
                <p className="text-base font-semibold text-gray-900">{floorData.shift}</p>
                <p className="text-xs text-gray-500">
                  {floorData.shiftStartTime} - {floorData.shiftEndTime}
                </p>
              </div>
              <Clock className="w-5 h-5 text-blue-600" />
            </div>
          </div>
          <div className="bg-white p-3 rounded-lg border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Date</p>
                <p className="text-base font-semibold text-gray-900">{floorData.date}</p>
                <p className="text-xs text-gray-500">Supervisor: {floorData.supervisor}</p>
              </div>
              <Calendar className="w-5 h-5 text-purple-600" />
            </div>
          </div>
          <div className="bg-white p-3 rounded-lg border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Status</p>
                <div className="flex items-center space-x-2 mt-1">
                  <span
                    className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(
                      floorData.status
                    )}`}
                  >
                    {(floorData.status ?? '').toUpperCase()}
                  </span>
                </div>
              </div>
              <Activity className="w-5 h-5 text-green-600" />
            </div>
          </div>
          <div className="bg-white p-3 rounded-lg border">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Operators</p>
                <p className="text-base font-semibold text-gray-900">
                  {floorData.activeOperators}/{floorData.totalOperators}
                </p>
                <p className="text-xs text-gray-500">Active on floor</p>
              </div>
              <Users className="w-5 h-5 text-orange-600" />
            </div>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Active Work Orders</p>
                <p className="text-xl font-semibold">{floorData.activeWorkOrders}</p>
              </div>
              <ClipboardList className="w-5 h-5 text-gray-400" />
            </div>
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Output Today</p>
                <p className="text-xl font-semibold">{floorData.outputToday}</p>
                <p className="text-xs text-gray-600">
                  Target: {floorData.outputTarget} ({percentText(floorData.outputToday, floorData.outputTarget, 1)}%)
                </p>
              </div>
              <Target className="w-5 h-5 text-gray-400" />
            </div>
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">OEE %</p>
                <p className="text-xl font-semibold">{floorData.oee}%</p>
                <div className="text-xs text-gray-600 mt-1">
                  <div>A: {floorData.availability}% | P: {floorData.performance}%</div>
                  <div>Q: {floorData.quality}%</div>
                </div>
              </div>
              <Gauge className="w-5 h-5 text-gray-400" />
            </div>
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Downtime Hours</p>
                <p className="text-xl font-semibold">{floorData.downtimeHours}</p>
                <p className="text-xs text-gray-600">
                  Planned: {floorData.plannedDowntime}h | Unplanned: {floorData.unplannedDowntime}h
                </p>
              </div>
              <AlertTriangle className="w-5 h-5 text-gray-400" />
            </div>
          </div>
        </div>

        {/* Last Refresh */}
        {lastRefreshTime && (
          <div className="mt-3 text-sm text-gray-600 flex items-center space-x-2">
            <RefreshCw className="w-4 h-4" />
            <span>Last updated: {lastRefreshTime}</span>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-lg border mb-2">
        <div className="border-b">
          <div className="flex space-x-1 p-1">
            <button
              onClick={() => setActiveTab('floor')}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg font-medium transition-colors ${
                activeTab === 'floor'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <Factory className="w-4 h-4" />
              <span>Floor Status</span>
            </button>
            <button
              onClick={() => setActiveTab('operators')}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg font-medium transition-colors ${
                activeTab === 'operators'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Operator Performance</span>
            </button>
            <button
              onClick={() => setActiveTab('materials')}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg font-medium transition-colors ${
                activeTab === 'materials'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <Package className="w-4 h-4" />
              <span>Material Consumption</span>
            </button>
            <button
              onClick={() => setActiveTab('tools')}
              className={`flex items-center space-x-2 px-3 py-2 rounded-lg font-medium transition-colors ${
                activeTab === 'tools'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <Wrench className="w-4 h-4" />
              <span>Wrench & Die Tracking</span>
            </button>
          </div>
        </div>

        {/* Tab Content */}
        <div className="p-3">
          {/* Floor Status Tab */}
          {activeTab === 'floor' && (
            <div className="space-y-2">
              {/* Work Center Cards */}
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Live Work Center Status</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {(floorData.floorActivities ?? []).map((activity) => (
                    <div
                      key={activity.id}
                      className={`bg-white border-2 rounded-lg p-3 ${
                        activity.status === 'breakdown'
                          ? 'border-red-300 animate-pulse'
                          : 'border-gray-200'
                      }`}
                    >
                      {/* Header */}
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="font-semibold text-gray-900">{activity.workCenter}</h4>
                        <div
                          className={`w-4 h-4 rounded-full ${getMachineStatusColor(
                            activity.machineStatus
                          )} animate-pulse`}
                        ></div>
                      </div>

                      {/* Status Badge */}
                      <div className="flex items-center space-x-2 mb-2">
                        <span
                          className={`flex items-center space-x-1 px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(
                            activity.status
                          )}`}
                        >
                          {getStatusIcon(activity.status)}
                          <span>{(activity.status ?? '').toUpperCase()}</span>
                        </span>
                        <span className="text-xs text-gray-500">{activity.lastUpdate}</span>
                      </div>

                      {/* WO and Product */}
                      <div className="mb-2">
                        <p className="text-sm text-gray-600">WO: {activity.currentWO}</p>
                        <p className="font-medium text-gray-900">{activity.product}</p>
                      </div>

                      {/* Progress */}
                      <div className="mb-2">
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className="text-gray-600">Progress</span>
                          <span className="font-semibold text-gray-900">
                            {activity.producedQuantity}/{activity.targetQuantity}
                          </span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div
                            className={`h-2 rounded-full ${
                              activity.progress >= 90
                                ? 'bg-green-500'
                                : activity.progress >= 50
                                ? 'bg-blue-500'
                                : 'bg-yellow-500'
                            }`}
                            style={{ width: `${activity.progress}%` }}
                          ></div>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">{Number(activity.progress ?? 0).toFixed(1)}% completed</p>
                      </div>

                      {/* Cycle Time */}
                      <div className="mb-2 grid grid-cols-2 gap-2">
                        <div className="bg-blue-50 p-2 rounded">
                          <p className="text-xs text-blue-600">Planned Cycle</p>
                          <p className="text-sm font-semibold text-blue-900">
                            {Math.floor(activity.plannedCycleTime / 60)}:{String(activity.plannedCycleTime % 60).padStart(2, '0')}
                          </p>
                        </div>
                        <div
                          className={`p-2 rounded ${
                            activity.actualCycleTime <= activity.plannedCycleTime
                              ? 'bg-green-50'
                              : 'bg-red-50'
                          }`}
                        >
                          <p
                            className={`text-xs ${
                              activity.actualCycleTime <= activity.plannedCycleTime
                                ? 'text-green-600'
                                : 'text-red-600'
                            }`}
                          >
                            Actual Cycle
                          </p>
                          <p
                            className={`text-sm font-semibold ${
                              activity.actualCycleTime <= activity.plannedCycleTime
                                ? 'text-green-900'
                                : 'text-red-900'
                            }`}
                          >
                            {Math.floor(activity.actualCycleTime / 60)}:{String(activity.actualCycleTime % 60).padStart(2, '0')}
                          </p>
                        </div>
                      </div>

                      {/* Operator */}
                      <div className="mb-2">
                        <div className="flex items-center space-x-2">
                          <User className="w-4 h-4 text-gray-400" />
                          <div>
                            <p className="text-sm font-medium text-gray-900">{activity.operator}</p>
                            <p className="text-xs text-gray-500">{activity.operatorId}</p>
                          </div>
                        </div>
                      </div>

                      {/* Time Info */}
                      <div className="grid grid-cols-2 gap-2 mb-2">
                        <div>
                          <p className="text-xs text-gray-600">Start Time</p>
                          <p className="text-sm font-medium text-gray-900">{activity.startTime}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600">Elapsed</p>
                          <p className="text-sm font-medium text-gray-900">{activity.elapsedTime}</p>
                        </div>
                      </div>

                      {/* Machine Metrics */}
                      <div className="grid grid-cols-3 gap-2 pt-3 border-t">
                        <div className="text-center">
                          <p className="text-xs text-gray-600">Health</p>
                          <p className="text-sm font-semibold text-gray-900">{activity.machineHealth}%</p>
                        </div>
                        <div className="text-center">
                          <p className="text-xs text-gray-600">Temp</p>
                          <p className="text-sm font-semibold text-gray-900">{activity.temperature}°C</p>
                        </div>
                        <div className="text-center">
                          <p className="text-xs text-gray-600">Speed</p>
                          <p className="text-sm font-semibold text-gray-900">{activity.speed}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Alerts Section */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {/* Downtime Alerts */}
                <div>
                  <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
                    <AlertTriangle className="w-4 h-4 text-red-600" />
                    <span>Downtime Alerts</span>
                  </h3>
                  <div className="space-y-2">
                    {(floorData.downtimeAlerts ?? []).map((alert) => (
                      <div
                        key={alert.id}
                        className={`bg-white border-l-4 rounded-lg p-3 ${
                          alert.status === 'ongoing' ? 'border-red-500' : 'border-gray-300'
                        }`}
                      >
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <p className="font-semibold text-gray-900">{alert.workCenter}</p>
                            <p className="text-sm text-gray-600">{alert.reason}</p>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded text-xs font-medium ${getSeverityColor(
                              alert.severity
                            )}`}
                          >
                            {(alert.severity ?? '').toUpperCase()}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-gray-600">Started: {alert.startTime}</span>
                          <span className="font-semibold text-gray-900">Duration: {alert.duration}</span>
                        </div>
                        {alert.actionTaken && (
                          <div className="mt-2 text-xs text-green-700 bg-green-50 p-2 rounded">
                            {alert.actionTaken}
                          </div>
                        )}
                        <div className="mt-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                              alert.status === 'ongoing'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-green-100 text-green-800'
                            }`}
                          >
                            {(alert.status ?? '').toUpperCase()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Material Requests */}
                <div>
                  <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
                    <PackageCheck className="w-4 h-4 text-orange-600" />
                    <span>Material Call-off Requests</span>
                  </h3>
                  <div className="space-y-2">
                    {(floorData.materialRequests ?? []).map((request) => (
                      <div key={request.id} className="bg-white border rounded-lg p-3">
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <p className="font-semibold text-gray-900">{request.workCenter}</p>
                            <p className="text-sm text-gray-600">{request.materialName}</p>
                            <p className="text-xs text-gray-500">{request.materialCode}</p>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded text-xs font-medium ${getUrgencyColor(
                              request.urgency
                            )}`}
                          >
                            {(request.urgency ?? '').toUpperCase()}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-sm mb-2">
                          <span className="text-gray-600">Qty: {request.requestedQuantity}</span>
                          <span className="text-gray-600">Time: {request.requestedAt}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <p className="text-xs text-gray-500">By: {request.requestedBy}</p>
                          <span
                            className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                              request.status === 'pending'
                                ? 'bg-yellow-100 text-yellow-800'
                                : request.status === 'approved'
                                ? 'bg-blue-100 text-blue-800'
                                : request.status === 'issued'
                                ? 'bg-green-100 text-green-800'
                                : 'bg-red-100 text-red-800'
                            }`}
                          >
                            {(request.status ?? '').toUpperCase()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quality Alerts & Shift Handover */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {/* Quality Alerts */}
                <div>
                  <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
                    <span>Quality Alerts</span>
                  </h3>
                  <div className="space-y-2">
                    {(floorData.qualityAlerts ?? []).map((alert) => (
                      <div key={alert.id} className="bg-white border border-gray-200 rounded-lg p-3">
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <p className="font-semibold text-gray-900">{alert.workCenter}</p>
                            <p className="text-sm text-gray-600">{alert.product}</p>
                            <p className="text-xs text-gray-500">WO: {alert.woNumber}</p>
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded text-xs font-medium ${getSeverityColor(
                              alert.severity
                            )}`}
                          >
                            {(alert.severity ?? '').toUpperCase()}
                          </span>
                        </div>
                        <div className="mb-2">
                          <p className="text-sm font-medium text-gray-900">{alert.defectType}</p>
                          <p className="text-sm text-gray-600">Defect Count: {alert.defectCount}</p>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-gray-500">Reported by: {alert.reportedBy}</span>
                          <span className="text-gray-500">{alert.reportedAt}</span>
                        </div>
                        <div className="mt-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                              alert.status === 'open'
                                ? 'bg-red-100 text-red-800'
                                : alert.status === 'under_investigation'
                                ? 'bg-yellow-100 text-yellow-800'
                                : 'bg-green-100 text-green-800'
                            }`}
                          >
                            {(alert.status ?? '').replace('_', ' ').toUpperCase()}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Shift Handover Notes */}
                <div>
                  <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
                    <span>Shift Handover Notes</span>
                  </h3>
                  {(floorData.shiftHandoverNotes ?? []).map((note) => (
                    <div key={note.id} className="bg-white border rounded-lg p-3">
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <p className="font-semibold text-gray-900">
                            {note.fromShift} → {note.toShift}
                          </p>
                          <p className="text-sm text-gray-600">{note.date}</p>
                        </div>
                        {note.acknowledgedBy && (
                          <CheckCircle2 className="w-4 h-4 text-green-600" />
                        )}
                      </div>
                      <div className="mb-2">
                        <p className="text-sm text-gray-700">{note.notes}</p>
                      </div>
                      <div className="mb-2">
                        <p className="text-sm font-medium text-gray-900 mb-2">Pending Issues:</p>
                        <ul className="space-y-1">
                          {(note.pendingIssues ?? []).map((issue, index) => (
                            <li key={index} className="text-sm text-gray-600 flex items-start space-x-2">
                              <AlertCircle className="w-4 h-4 text-orange-500 mt-0.5 flex-shrink-0" />
                              <span>{issue}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="grid grid-cols-2 gap-2 mb-2">
                        <div className="bg-green-50 p-2 rounded">
                          <p className="text-xs text-green-600">Completed WOs</p>
                          <p className="text-base font-semibold text-green-900">{note.completedWOs}</p>
                        </div>
                        <div className="bg-blue-50 p-2 rounded">
                          <p className="text-xs text-blue-600">Ongoing WOs</p>
                          <p className="text-base font-semibold text-blue-900">{note.ongoingWOs}</p>
                        </div>
                      </div>
                      <div className="text-xs text-gray-500 space-y-1">
                        <p>Handover by: {note.handoverBy}</p>
                        {note.acknowledgedBy && (
                          <>
                            <p>Acknowledged by: {note.acknowledgedBy}</p>
                            <p>Acknowledged at: {note.acknowledgedAt}</p>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Activity Timeline */}
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
                  <span>Activity Timeline</span>
                </h3>
                <div className="bg-white border rounded-lg p-3">
                  <div className="space-y-2">
                    {(floorData.activityTimeline ?? []).map((activity, index) => (
                      <div key={activity.id} className="flex items-start space-x-3">
                        <div className="flex flex-col items-center">
                          <div
                            className={`w-3 h-3 rounded-full ${getTimelineSeverityColor(
                              activity.severity
                            )}`}
                          ></div>
                          {index < (floorData.activityTimeline ?? []).length - 1 && (
                            <div className="w-0.5 h-12 bg-gray-300 my-1"></div>
                          )}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-start justify-between">
                            <div>
                              <p className="font-medium text-gray-900">{activity.description}</p>
                              <p className="text-sm text-gray-600">{activity.workCenter}</p>
                              <p className="text-sm text-gray-500">{activity.details}</p>
                            </div>
                            <span className="text-xs text-gray-500 whitespace-nowrap ml-4">
                              {activity.timestamp}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Operator Performance Tab */}
          {activeTab === 'operators' && (
            <div className="space-y-2">
              {/* Top Performers */}
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center space-x-2">
                  <span>Top Performers Today</span>
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                  {floorData.operatorPerformance
                    .sort((a, b) => b.efficiency - a.efficiency)
                    .slice(0, 3)
                    .map((operator, index) => (
                      <div
                        key={operator.id}
                        className={` ${
                          index === 0
                            ? 'bg-amber-50 border-yellow-400'
                            : index === 1
                            ? 'bg-gray-50 border-gray-400'
                            : 'bg-orange-50 border-orange-400'
                        } border-2 rounded-lg p-3`}
                      >
                        <div className="flex items-center space-x-3 mb-2">
                          <div
                            className={`w-12 h-12 rounded-full ${
                              index === 0
                                ? 'bg-yellow-500'
                                : index === 1
                                ? 'bg-gray-500'
                                : 'bg-orange-500'
                            } flex items-center justify-center text-white font-semibold text-xl`}
                          >
                            #{index + 1}
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900">{operator.operatorName}</p>
                            <p className="text-sm text-gray-600">{operator.operatorId}</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="text-center bg-white rounded p-2">
                            <p className="text-xs text-gray-600">Efficiency</p>
                            <p className="text-base font-semibold text-gray-900">{operator.efficiency}%</p>
                          </div>
                          <div className="text-center bg-white rounded p-2">
                            <p className="text-xs text-gray-600">Quality</p>
                            <p className="text-base font-semibold text-gray-900">{operator.qualityScore}%</p>
                          </div>
                        </div>
                        <div className="mt-2 text-center bg-white rounded p-2">
                          <p className="text-xs text-gray-600">Produced Today</p>
                          <p className="text-base font-semibold text-gray-900">{operator.quantityProduced}</p>
                        </div>
                      </div>
                    ))}
                </div>
              </div>

              {/* Operator Performance Cards */}
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2">All Operators</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {(floorData.operatorPerformance ?? []).map((operator) => (
                    <div key={operator.id} className="bg-white border rounded-lg p-3">
                      {/* Header */}
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center space-x-3">
                          <div className="flex-shrink-0 text-gray-400">
                            <User className="h-4 w-4" />
                          </div>
                          <div>
                            <p className="font-semibold text-gray-900">{operator.operatorName}</p>
                            <p className="text-sm text-gray-600">{operator.operatorId}</p>
                            <p className="text-xs text-gray-500">{operator.workCenter}</p>
                          </div>
                        </div>
                        <span
                          className={`px-1.5 py-0.5 rounded text-xs font-medium ${getPerformanceRatingColor(
                            operator.performanceRating
                          )}`}
                        >
                          {(operator.performanceRating ?? '').toUpperCase()}
                        </span>
                      </div>

                      {/* Performance Metrics */}
                      <div className="grid grid-cols-3 gap-2 mb-2">
                        <div className="bg-blue-50 p-3 rounded text-center">
                          <p className="text-xs text-blue-600 mb-1">Operations</p>
                          <p className="text-base font-semibold text-blue-900">{operator.operationsCompleted}</p>
                        </div>
                        <div className="bg-green-50 p-3 rounded text-center">
                          <p className="text-xs text-green-600 mb-1">Efficiency</p>
                          <p className="text-base font-semibold text-green-900">{operator.efficiency}%</p>
                        </div>
                        <div className="bg-purple-50 p-3 rounded text-center">
                          <p className="text-xs text-purple-600 mb-1">Quality</p>
                          <p className="text-base font-semibold text-purple-900">{operator.qualityScore}%</p>
                        </div>
                      </div>

                      {/* Production Progress */}
                      <div className="mb-2">
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className="text-gray-600">Production Target</span>
                          <span className="font-semibold text-gray-900">
                            {operator.quantityProduced}/{operator.targetQuantity}
                          </span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div
                            className="bg-blue-500 h-2 rounded-full"
                            style={{
                              width: `${Math.min(
                                (operator.quantityProduced / operator.targetQuantity) * 100,
                                100
                              )}%`,
                            }}
                          ></div>
                        </div>
                      </div>

                      {/* Time Info */}
                      <div className="grid grid-cols-2 gap-2 mb-2">
                        <div>
                          <p className="text-xs text-gray-600">Login Time</p>
                          <p className="text-sm font-medium text-gray-900">{operator.loginTime}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600">Hours Worked</p>
                          <p className="text-sm font-medium text-gray-900">
                            {Number(operator.hoursWorked ?? 0).toFixed(2)}h
                          </p>
                        </div>
                      </div>

                      {/* Attendance Streak */}
                      <div className="mb-2">
                        <div className="flex items-center space-x-2 bg-orange-50 p-2 rounded">
                          <Calendar className="w-4 h-4 text-orange-600" />
                          <span className="text-sm text-orange-900">
                            Attendance Streak: <strong>{operator.attendanceStreak} days</strong>
                          </span>
                        </div>
                      </div>

                      {/* Skills */}
                      <div className="mb-2">
                        <p className="text-xs font-medium text-gray-700 mb-2">Skills:</p>
                        <div className="flex flex-wrap gap-1">
                          {(operator.skills ?? []).map((skill, index) => (
                            <span
                              key={index}
                              className="px-2 py-1 bg-blue-100 text-blue-800 rounded text-xs"
                            >
                              {skill}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Certifications */}
                      <div className="mb-2">
                        <p className="text-xs font-medium text-gray-700 mb-2">Certifications:</p>
                        <div className="flex flex-wrap gap-1">
                          {(operator.certifications ?? []).map((cert, index) => (
                            <span
                              key={index}
                              className="px-2 py-1 bg-green-100 text-green-800 rounded text-xs"
                            >
                              {cert}
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Training Needed */}
                      {(operator.trainingNeeded ?? []).length > 0 && (
                        <div>
                          <p className="text-xs font-medium text-gray-700 mb-2 flex items-center space-x-1">
                            <BookOpen className="w-3 h-3" />
                            <span>Training Needed:</span>
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {(operator.trainingNeeded ?? []).map((training, index) => (
                              <span
                                key={index}
                                className="px-2 py-1 bg-yellow-100 text-yellow-800 rounded text-xs"
                              >
                                {training}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Material Consumption Tab */}
          {activeTab === 'materials' && (
            <div className="space-y-2">
              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Total Materials</p>
                      <p className="text-xl font-semibold text-gray-900">
                        {(floorData.materialConsumption ?? []).length}
                      </p>
                    </div>
                    <Box className="h-4 w-4 text-gray-400" />
                  </div>
                </div>
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Total Cost</p>
                      <p className="text-xl font-semibold text-gray-900">
                        {currencySign()}
                        {floorData.materialConsumption
                          .reduce((sum, mat) => sum + (Number(mat.totalCost) || 0), 0)
                          .toLocaleString()}
                      </p>
                    </div>
                    <Banknote className="h-4 w-4 text-gray-400" />
                  </div>
                </div>
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Avg Scrap %</p>
                      <p className="text-xl font-semibold text-gray-900">
                        {(
                          (floorData.materialConsumption ?? []).reduce(
                            (sum, mat) => sum + mat.scrapPercent,
                            0
                          ) / ((floorData.materialConsumption ?? []).length || 1)
                        ).toFixed(1)}
                        %
                      </p>
                    </div>
                    <TrendingDown className="h-4 w-4 text-gray-400" />
                  </div>
                </div>
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Critical Items</p>
                      <p className="text-xl font-semibold text-gray-900">
                        {(floorData.materialConsumption ?? []).filter((mat) => mat.status === 'critical').length}
                      </p>
                    </div>
                    <AlertCircle className="h-4 w-4 text-gray-400" />
                  </div>
                </div>
              </div>

              {/* Material Consumption Table */}
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Material Consumption Details</h3>
                <div className="bg-white border rounded-lg overflow-hidden">
                  <div className="overflow-x-auto">
                    <DataGrid emptyText={null}>
                      <thead>
                        <tr>
                          <th>
                            Material
                          </th>
                          <th className="text-center">
                            Required
                          </th>
                          <th className="text-center">
                            Issued
                          </th>
                          <th className="text-center">
                            Consumed
                          </th>
                          <th className="text-center">
                            Balance
                          </th>
                          <th className="text-center">
                            Variance
                          </th>
                          <th className="text-center">
                            Scrap
                          </th>
                          <th>
                            Batch/Lot
                          </th>
                          <th className="text-center">
                            Total Cost
                          </th>
                          <th className="text-center">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {(floorData.materialConsumption ?? []).map((material) => (
                          <tr key={material.id}>
                            <td>
                              <div>
                                <p className="font-medium text-gray-900">{material.materialCode}</p>
                                <p className="text-gray-600">{material.materialDescription}</p>
                                <p className="text-xs text-gray-500">{material.storageLocation}</p>
                              </div>
                            </td>
                            <td className="text-center">
                              <p className="font-medium text-gray-900">{material.requiredQuantity}</p>
                            </td>
                            <td className="text-center">
                              <p className="font-medium text-gray-900">{material.issuedQuantity}</p>
                            </td>
                            <td className="text-center">
                              <p className="font-medium text-gray-900">{material.consumedQuantity}</p>
                            </td>
                            <td className="text-center">
                              <p className="font-medium text-gray-900">{material.balanceQuantity}</p>
                            </td>
                            <td className="text-center">
                              <div>
                                <p
                                  className={`font-medium ${
                                    material.variance > 0
                                      ? 'text-gray-900'
                                      : material.variance < 0
                                      ? 'text-gray-900'
                                      : 'text-gray-900'
                                  }`}
                                >
                                  {material.variance > 0 ? '+' : ''}
                                  {material.variance}
                                </p>
                                <p
                                  className={`text-xs ${
                                    material.variance > 0
                                      ? 'text-red-600'
                                      : material.variance < 0
                                      ? 'text-green-600'
                                      : 'text-gray-600'
                                  }`}
                                >
                                  ({material.variancePercent > 0 ? '+' : ''}
                                  {Number(material.variancePercent ?? 0).toFixed(1)}%)
                                </p>
                              </div>
                            </td>
                            <td className="text-center">
                              <div>
                                <p className="font-medium text-gray-900">{material.scrapQuantity}</p>
                                <p className="text-xs text-gray-600">({Number(material.scrapPercent ?? 0).toFixed(1)}%)</p>
                              </div>
                            </td>
                            <td>
                              <div>
                                <p className="text-gray-900">{material.batchNumber}</p>
                                <p className="text-gray-600">{material.lotNumber}</p>
                                {material.expiryDate !== 'N/A' && (
                                  <p className="text-xs text-orange-600">Exp: {material.expiryDate}</p>
                                )}
                              </div>
                            </td>
                            <td className="text-center">
                              <p className="font-medium text-gray-900">
                                {currencySign()}{(material.totalCost ?? 0).toLocaleString()}
                              </p>
                              <p className="text-xs text-gray-600">
                                @{currencySign()}{material.unitCost}/unit
                              </p>
                            </td>
                            <td className="text-center">
                              <span
                                className={`px-1.5 py-0.5 rounded text-xs font-medium ${getMaterialStatusColor(
                                  material.status
                                )}`}
                              >
                                {(material.status ?? '').toUpperCase()}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </DataGrid>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Wrench & Die Tracking Tab */}
          {activeTab === 'tools' && (
            <div className="space-y-2">
              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Active Tools</p>
                      <p className="text-xl font-semibold text-gray-900">
                        {(floorData.toolTracking ?? []).filter((tool) => tool.status === 'active').length}
                      </p>
                    </div>
                    <CheckCircle2 className="h-4 w-4 text-gray-400" />
                  </div>
                </div>
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Due for Maintenance</p>
                      <p className="text-xl font-semibold text-gray-900">
                        {
                          (floorData.toolTracking ?? []).filter((tool) => tool.status === 'due_for_maintenance')
                            .length
                        }
                      </p>
                    </div>
                    <Settings className="h-4 w-4 text-gray-400" />
                  </div>
                </div>
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Replacement Due</p>
                      <p className="text-xl font-semibold text-gray-900">
                        {(floorData.toolTracking ?? []).filter((tool) => tool.status === 'replacement_due').length}
                      </p>
                    </div>
                    <AlertTriangle className="h-4 w-4 text-gray-400" />
                  </div>
                </div>
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-600">Total Tools</p>
                      <p className="text-xl font-semibold text-gray-900">
                        {(floorData.toolTracking ?? []).length}
                      </p>
                    </div>
                    <Wrench className="h-4 w-4 text-gray-400" />
                  </div>
                </div>
              </div>

              {/* Wrench Cards */}
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Active Tools & Dies</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {(floorData.toolTracking ?? []).map((tool) => (
                    <div
                      key={tool.id}
                      className={`bg-white border-2 rounded-lg p-3 ${
                        tool.status === 'replacement_due'
                          ? 'border-red-300'
                          : tool.status === 'due_for_maintenance'
                          ? 'border-yellow-300'
                          : 'border-gray-200'
                      }`}
                    >
                      {/* Header */}
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <p className="font-semibold text-gray-900">{tool.toolId}</p>
                          <p className="text-sm text-gray-600">{tool.toolDescription}</p>
                        </div>
                        <Wrench className="w-4 h-4 text-gray-400" />
                      </div>

                      {/* Status Badge */}
                      <div className="mb-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-xs font-medium ${getToolStatusColor(
                            tool.status
                          )}`}
                        >
                          {(tool.status ?? '').replace('_', ' ').toUpperCase()}
                        </span>
                        <span className="ml-2 px-1.5 py-0.5 rounded text-xs font-medium bg-gray-100 text-gray-800">
                          {(tool.toolType ?? '').toUpperCase()}
                        </span>
                      </div>

                      {/* Work Center */}
                      <div className="mb-2">
                        <p className="text-sm text-gray-600">Work Center</p>
                        <p className="font-medium text-gray-900">{tool.workCenter}</p>
                      </div>

                      {/* Wrench Life Progress */}
                      <div className="mb-2">
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className="text-gray-600">Wrench Life Remaining</span>
                          <span className="font-semibold text-gray-900">{tool.toolLife}%</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div
                            className={`h-2 rounded-full ${
                              tool.toolLife >= 70
                                ? 'bg-green-500'
                                : tool.toolLife >= 40
                                ? 'bg-yellow-500'
                                : 'bg-red-500'
                            }`}
                            style={{ width: `${tool.toolLife}%` }}
                          ></div>
                        </div>
                        <p className="text-xs text-gray-500 mt-1">
                          {(tool.remainingLife ?? 0).toLocaleString()} / {(tool.totalLifeCapacity ?? 0).toLocaleString()}{' '}
                          remaining
                        </p>
                      </div>

                      {/* Usage Stats */}
                      <div className="grid grid-cols-2 gap-2 mb-2">
                        <div className="bg-blue-50 p-2 rounded">
                          <p className="text-xs text-blue-600">Used Life</p>
                          <p className="text-sm font-semibold text-blue-900">
                            {(tool.usedLife ?? 0).toLocaleString()}
                          </p>
                        </div>
                        <div className="bg-purple-50 p-2 rounded">
                          <p className="text-xs text-purple-600">Usage Today</p>
                          <p className="text-sm font-semibold text-purple-900">{tool.usageCountToday}</p>
                        </div>
                      </div>

                      {/* Maintenance Info */}
                      <div className="mb-2 text-sm">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-gray-600">Last Maintenance:</span>
                          <span className="text-gray-900">{tool.lastMaintenanceDate}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-gray-600">Next Due:</span>
                          <span className="font-medium text-gray-900">{tool.nextMaintenanceDue}</span>
                        </div>
                      </div>

                      {/* Cost & Location */}
                      <div className="pt-3 border-t">
                        <div className="flex items-center justify-between text-sm mb-2">
                          <span className="text-gray-600">Cost per Part:</span>
                          <span className="font-medium text-gray-900">{currencySign()}{tool.costPerPart}</span>
                        </div>
                        <div className="text-xs text-gray-600">
                          <p>Location: {tool.toolLocation}</p>
                          <p>Assigned: {tool.assignedOperator}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
