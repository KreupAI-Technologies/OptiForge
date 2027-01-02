'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { ProductionPlanningWiring } from '@/services/production/production-planning-wiring.service';
import { exportToCsv } from '@/lib/export';
import { dateText } from '@/lib/date-text';
import { scheduleFigures } from '@/lib/schedule-sequence';
import {
  Calendar,
  Clock,
  Users,
  TrendingUp,
  Settings,
  Edit,
  CheckCircle,
  RotateCw,
  Download,
  Printer,
  ArrowLeft,
  Activity,
  AlertTriangle,
  Zap,
  Layers,
  BarChart3,
  Play,
  CheckCircle2,
  Circle,
  Wrench,
  UserCheck,
  Sunrise,
  Sun,
  Moon,
  AlertCircle,
  Flag,
} from 'lucide-react';

// TypeScript Interfaces
interface ScheduledWorkOrder {
  id: string;
  woNumber: string;
  productCode: string;
  productName: string;
  quantity: number;
  plannedStartDate: string;
  plannedEndDate: string;
  actualStartDate: string | null;
  actualEndDate: string | null;
  status: 'scheduled' | 'in_progress' | 'completed' | 'delayed';
  workCenter: string;
  estimatedHours: number;
  actualHours: number | null;
  priority: number;
  dependencies: string[];
  isCriticalPath: boolean;
  /** Hours the order can slip; null when it has no dates. */
  slackTime: number | null;
}

interface ResourceAllocation {
  workCenter: string;
  workCenterCode: string;
  allocatedHours: number;
  availableHours: number;
  utilization: number;
  machineAssignments: MachineAssignment[];
  laborAssignments: LaborAssignment[];
  shiftAllocation: ShiftAllocation;
  conflicts: string[];
  overloaded: boolean;
}

interface MachineAssignment {
  machineId: string;
  machineName: string;
  workOrders: string[];
  utilizationPercent: number;
  status: 'available' | 'allocated' | 'overloaded';
}

interface LaborAssignment {
  employeeId: string;
  employeeName: string;
  role: string;
  assignedHours: number;
  workOrders: string[];
  shift: string;
}

interface ShiftAllocation {
  morning: { hours: number; workOrders: number };
  afternoon: { hours: number; workOrders: number };
  night: { hours: number; workOrders: number };
}

interface GanttBar {
  id: string;
  woNumber: string;
  productName: string;
  startDate: Date;
  endDate: Date;
  progress: number;
  color: string;
  workCenter: string;
  isCriticalPath: boolean;
  dependencies: string[];
  status: string;
}

interface Constraint {
  type: string;
  description: string;
  applied: boolean;
}

interface Schedule {
  id: string;
  scheduleNumber: string;
  name: string;
  startDate: string;
  endDate: string;
  status: 'draft' | 'confirmed' | 'in_progress' | 'completed';
  createdBy: string;
  createdDate: string;
  planningHorizon: number;
  schedulingMethod: string;
  capacityType: string;
  optimizationCriteria: string[];
  totalWorkOrders: number;
  scheduledHours: number;
  /** Share of the period the work centres are booked; null when nothing says. */
  resourceUtilization: number | null;
  criticalPathDuration: number;
  workOrders: ScheduledWorkOrder[];
  constraints: Constraint[];
  completionDate: string;
}

export default function ProductionSchedulingViewPage() {
  const params = useParams();
  const router = useRouter();
  const scheduleId = params?.id as string;

  const [activeTab, setActiveTab] = useState<'details' | 'resources' | 'timeline'>('details');
  const [selectedWorkCenter, setSelectedWorkCenter] = useState<string>('all');
  const [ganttZoom, setGanttZoom] = useState<'day' | 'week' | 'month'>('week');
  const [showCriticalPath, setShowCriticalPath] = useState(true);

  // Schedule header + work orders, loaded from the backend. The id is either a
  // production schedule (from the optimizer) or a schedule line (from the list).
  const emptySchedule: Schedule = {
    id: scheduleId, scheduleNumber: '', name: '', startDate: '', endDate: '', status: 'draft',
    createdBy: '', createdDate: '', planningHorizon: 0, schedulingMethod: '', capacityType: '',
    optimizationCriteria: [], totalWorkOrders: 0, scheduledHours: 0, resourceUtilization: null,
    criticalPathDuration: 0, workOrders: [], constraints: [], completionDate: '', 
  };
  const [schedule, setSchedule] = useState<Schedule>(emptySchedule);
  const [scheduleSource, setScheduleSource] = useState<'schedule' | 'line' | null>(null);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [scheduleReload, setScheduleReload] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const hoursBetween = (a?: string | null, b?: string | null) =>
      a && b ? Math.max(0, Math.round(((new Date(b).getTime() - new Date(a).getTime()) / 3600000) * 10) / 10) : 0;
    const woStatus = (st?: string): ScheduledWorkOrder['status'] => {
      const v = String(st ?? '').toLowerCase();
      if (v.includes('progress') || v === 'started') return 'in_progress';
      if (v.includes('complete') || v === 'done') return 'completed';
      if (v.includes('delay') || v === 'late') return 'delayed';
      return 'scheduled';
    };
    const headerStatus = (st?: string): Schedule['status'] => {
      const v = String(st ?? '').toLowerCase();
      if (v === 'published' || v === 'confirmed') return 'confirmed';
      if (v.includes('progress')) return 'in_progress';
      if (v.includes('complete')) return 'completed';
      return 'draft';
    };
    const finish = (sch: Schedule, source: 'schedule' | 'line') => {
      const wos = sch.workOrders;
      const starts = wos.map((w) => w.plannedStartDate).filter(Boolean).sort();
      const ends = wos.map((w) => w.plannedEndDate).filter(Boolean).sort();
      const startDate = sch.startDate || starts[0] || '';
      const endDate = sch.endDate || ends[ends.length - 1] || '';
      const scheduledHours = sch.scheduledHours || wos.reduce((t, w) => t + (Number(w.estimatedHours) || 0), 0);
      const figures = scheduleFigures(wos);
      setSchedule({
        ...sch,
        workOrders: wos.map((w) => ({
          ...w,
          slackTime: figures.slack.get(w.id) ?? null,
          isCriticalPath: figures.slack.get(w.id) === 0,
        })),
        resourceUtilization: sch.resourceUtilization ?? figures.utilization,
        startDate,
        endDate,
        completionDate: ends[ends.length - 1] || endDate,
        planningHorizon: startDate && endDate ? Math.max(1, Math.ceil(hoursBetween(startDate, endDate) / 24)) : 0,
        totalWorkOrders: sch.totalWorkOrders || wos.length,
        scheduledHours,
        criticalPathDuration: figures.spanHours,
      });
      setScheduleSource(source);
    };
    (async () => {
      setScheduleError(null);
      try {
        let ps: any = null;
        try {
          ps = await ProductionPlanningWiring.productionSchedules.get(scheduleId);
        } catch {
          ps = null;
        }
        if (cancelled) return;
        if (ps && ps.id) {
          const items: any[] = Array.isArray(ps.scheduleItems) ? ps.scheduleItems : [];
          const orders = await ProductionOrphanService.getWorkOrders().catch(() => []);
          if (cancelled) return;
          const byNumber = new Map(orders.map((o) => [o.workOrderNumber, o]));
          const orderOf = (it: any) => byNumber.get(it.workOrderNumber ?? it.workOrder);
          finish(
            {
              ...emptySchedule,
              scheduleNumber: ps.scheduleNumber ?? '',
              name: ps.name ?? ps.scheduleNumber ?? '',
              startDate: ps.startDate ? String(ps.startDate) : '',
              endDate: ps.endDate ? String(ps.endDate) : '',
              status: headerStatus(ps.status),
              createdBy: ps.createdBy ?? '',
              createdDate: ps.createdAt ?? '',
              schedulingMethod: ps.isOptimized ? 'Optimized sequence' : 'Manual sequence',
              capacityType: ps.scheduleType ? `${ps.scheduleType} schedule` : '',
              optimizationCriteria: ps.isOptimized ? ['Minimize average completion time'] : [],
              totalWorkOrders: Number(ps.totalWorkOrders ?? 0),
              scheduledHours: Number(ps.totalScheduledHours ?? 0),
              resourceUtilization: Number(ps.utilizationPercentage) || null,
              workOrders: items
                .slice()
                .sort((x, y) => (x.sequence ?? 0) - (y.sequence ?? 0))
                .map((it, idx) => ({
                  id: String(it.itemId ?? it.workOrderId ?? idx),
                  woNumber: it.workOrderNumber ?? it.workOrder ?? '',
                  productCode: it.itemCode ?? orderOf(it)?.itemCode ?? '',
                  productName: it.itemName ?? orderOf(it)?.itemName ?? '',
                  quantity: Number(it.quantity ?? orderOf(it)?.plannedQuantity ?? 0),
                  plannedStartDate: it.startTime ?? orderOf(it)?.plannedStartDate ?? '',
                  plannedEndDate: it.endTime ?? orderOf(it)?.plannedEndDate ?? '',
                  actualStartDate: null,
                  actualEndDate: null,
                  status: woStatus(it.status),
                  workCenter: it.resourceId ?? it.workCenter ?? '',
                  estimatedHours: Number(it.duration ?? hoursBetween(it.startTime, it.endTime)),
                  actualHours: null,
                  priority: Number(it.sequence ?? idx + 1),
                  dependencies: [],
                  isCriticalPath: false,
                  slackTime: 0,
                })),
              constraints: (Array.isArray(ps.conflicts) ? ps.conflicts : []).map((c: any) => ({
                type: c.type ?? 'Conflict',
                description: [c.description, c.resolution].filter(Boolean).join(' — '),
                applied: Boolean(c.resolution),
              })),
            },
            'schedule',
          );
          return;
        }
        const line: any = await ProductionOrphanService.getScheduleLine(scheduleId);
        if (cancelled) return;
        let lines: any[] = [line];
        if (line?.scheduleCode) {
          const all: any = await ProductionOrphanService.getScheduleLines().catch(() => []);
          const rows: any[] = Array.isArray(all) ? all : all?.data ?? [];
          const same = rows.filter((r) => r.scheduleCode === line.scheduleCode);
          if (same.length) lines = same;
        }
        if (cancelled) return;
        const prio: Record<string, number> = { urgent: 1, high: 1, medium: 2, normal: 2, low: 3 };
        finish(
          {
            ...emptySchedule,
            scheduleNumber: line?.scheduleCode ?? '',
            name: line?.scheduleCode ? `Schedule ${line.scheduleCode}` : `${line?.productName ?? 'Schedule line'}`,
            status: headerStatus(line?.publishedAt ? 'published' : line?.status),
            createdDate: line?.createdAt ?? '',
            schedulingMethod: 'Schedule lines',
            workOrders: lines
              .slice()
              .sort((x, y) => (x.sequenceNo ?? 0) - (y.sequenceNo ?? 0))
              .map((r) => ({
                id: String(r.id),
                woNumber: r.workOrderId ?? '',
                productCode: r.productCode ?? '',
                productName: r.productName ?? '',
                quantity: Number(r.quantity ?? 0),
                plannedStartDate: r.plannedStart ?? '',
                plannedEndDate: r.plannedEnd ?? '',
                actualStartDate: r.actualStart ?? null,
                actualEndDate: r.actualEnd ?? null,
                status: woStatus(r.status),
                workCenter: r.workCenter ?? '',
                estimatedHours: hoursBetween(r.plannedStart, r.plannedEnd),
                actualHours: r.actualStart ? hoursBetween(r.actualStart, r.actualEnd ?? new Date().toISOString()) : null,
                priority: prio[String(r.priority ?? '').toLowerCase()] ?? 2,
                dependencies: [],
                isCriticalPath: false,
                slackTime: 0,
              })),
          },
          'line',
        );
      } catch (err) {
        if (!cancelled) setScheduleError(err instanceof Error ? err.message : 'Failed to load the schedule');
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheduleId, scheduleReload]);

  // Resource allocations — primary table, wired to production/resource-allocations
  const [resourceAllocations, setResourceAllocations] = useState<ResourceAllocation[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const res: any = await ProductionOrphanService.getResourceAllocations();
        const raw: any[] = Array.isArray(res) ? res : (res?.data ?? res?.items ?? []);
        const mapped: ResourceAllocation[] = raw.map((r) => {
          const allocatedHours = Number(r.allocatedHours ?? r.allocated ?? 0);
          const availableHours = Number(r.availableHours ?? r.available ?? r.capacityHours ?? 0);
          const utilization = Number(
            r.utilization ?? (availableHours > 0 ? (allocatedHours / availableHours) * 100 : 0),
          );
          const shift = r.shiftAllocation ?? {};
          return {
            workCenter: r.workCenter ?? r.workCenterName ?? r.resourceName ?? r.name ?? '-',
            workCenterCode: r.workCenterCode ?? r.code ?? r.resourceCode ?? '-',
            allocatedHours,
            availableHours,
            utilization,
            overloaded: Boolean(r.overloaded ?? utilization > 100),
            conflicts: Array.isArray(r.conflicts) ? r.conflicts : [],
            machineAssignments: Array.isArray(r.machineAssignments) ? r.machineAssignments : [],
            laborAssignments: Array.isArray(r.laborAssignments) ? r.laborAssignments : [],
            shiftAllocation: {
              morning: {
                hours: Number(shift.morning?.hours ?? 0),
                workOrders: Number(shift.morning?.workOrders ?? 0),
              },
              afternoon: {
                hours: Number(shift.afternoon?.hours ?? 0),
                workOrders: Number(shift.afternoon?.workOrders ?? 0),
              },
              night: {
                hours: Number(shift.night?.hours ?? 0),
                workOrders: Number(shift.night?.workOrders ?? 0),
              },
            },
          };
        });
        if (!cancelled) setResourceAllocations(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load resource allocations');
          setResourceAllocations([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-800 border-green-200';
      case 'in_progress':
        return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'scheduled':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'delayed':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'draft':
        return 'bg-gray-100 text-gray-800 border-gray-200';
      case 'confirmed':
        return 'bg-purple-100 text-purple-800 border-purple-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="w-4 h-4" />;
      case 'in_progress':
        return <Play className="w-4 h-4" />;
      case 'scheduled':
        return <Clock className="w-4 h-4" />;
      case 'delayed':
        return <AlertTriangle className="w-4 h-4" />;
      default:
        return <Circle className="w-4 h-4" />;
    }
  };

  const getShiftIcon = (shift: string) => {
    switch (shift) {
      case 'Morning':
        return <Sunrise className="w-4 h-4 text-yellow-600" />;
      case 'Afternoon':
        return <Sun className="w-4 h-4 text-orange-600" />;
      case 'Night':
        return <Moon className="w-4 h-4 text-indigo-600" />;
      default:
        return <Clock className="w-4 h-4" />;
    }
  };

  // Gantt Chart Generation
  const generateGanttData = (): GanttBar[] => {
    return (schedule.workOrders ?? []).map((wo) => ({
      id: wo.id,
      woNumber: wo.woNumber,
      productName: wo.productName,
      startDate: new Date(wo.plannedStartDate),
      endDate: new Date(wo.plannedEndDate),
      progress: wo.actualHours ? (wo.actualHours / wo.estimatedHours) * 100 : 0,
      color: wo.isCriticalPath
        ? 'bg-blue-500'
        : wo.status === 'completed'
        ? 'bg-green-500'
        : wo.status === 'in_progress'
        ? 'bg-yellow-500'
        : wo.status === 'delayed'
        ? 'bg-red-500'
        : 'bg-gray-400',
      workCenter: wo.workCenter,
      isCriticalPath: wo.isCriticalPath,
      dependencies: wo.dependencies,
      status: wo.status,
    }));
  };

  const ganttData = generateGanttData();

  const inStatus = (status: ScheduledWorkOrder['status']) => schedule.workOrders.filter((w) => w.status === status);
  const completedOrders = inStatus('completed');
  const activeOrders = inStatus('in_progress');
  const lastCompletion = completedOrders.map((w) => w.actualEndDate ?? '').filter(Boolean).sort().pop();
  const milestones = [
    {
      title: 'Completed',
      detail: `${completedOrders.length} of ${schedule.totalWorkOrders} work orders completed`,
      date: lastCompletion ? `Last on ${dateText(lastCompletion)}` : '',
      icon: CheckCircle2,
      tone: 'text-green-600',
    },
    {
      title: 'In progress',
      detail: `${activeOrders.length} work orders active`,
      date: '',
      icon: Activity,
      tone: 'text-blue-600',
    },
    {
      title: 'Planned completion',
      detail: `${schedule.totalWorkOrders} work orders in this schedule`,
      date: schedule.completionDate ? dateText(schedule.completionDate) : '',
      icon: Circle,
      tone: 'text-gray-400',
    },
  ];
  const lateOrders = schedule.workOrders.filter(
    (w) => w.status !== 'completed' && w.plannedEndDate && new Date(w.plannedEndDate) < new Date(),
  );
  const bottlenecks = [
    ...resourceAllocations
      .filter((r) => r.overloaded)
      .map((r) => ({
        title: `${r.workCenter} overloaded`,
        detail: `${Math.round(r.utilization * 10) / 10}% of capacity: ${r.allocatedHours} h allocated, ${r.availableHours} h available`,
      })),
    ...(lateOrders.length > 0
      ? [{ title: 'Late work orders', detail: `${lateOrders.length} past the planned end date: ${lateOrders.slice(0, 5).map((w) => w.woNumber || w.productName).join(', ')}` }]
      : []),
  ];

  // Calculate Gantt timeline
  const getGanttTimeline = () => {
    const startDate = new Date(schedule.startDate);
    const endDate = new Date(schedule.endDate);
    const days: Date[] = [];

    for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
      days.push(new Date(d));
    }

    return days;
  };

  const timeline = getGanttTimeline();
  // Width of one day, and how many days share a heading, at each zoom level.
  const dayWidth = { day: 90, week: 24, month: 8 }[ganttZoom];
  const headings = timeline.reduce<Date[][]>((groups, date) => {
    const last = groups[groups.length - 1];
    const starts = ganttZoom === 'day' || !last || (ganttZoom === 'week' ? date.getDay() === 1 : date.getDate() === 1);
    if (starts) groups.push([date]);
    else last.push(date);
    return groups;
  }, []);
  const ganttWidth = 256 + timeline.length * dayWidth;

  const formatDate = (date: string | Date) => {
    if (!date) return '—';
    const d = new Date(date);
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  };

  const formatDateTime = (date: string | Date) => {
    if (!date) return '—';
    const d = new Date(date);
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const calculateBarPosition = (startDate: Date, endDate: Date) => {
    const scheduleStart = new Date(schedule.startDate);
    const scheduleEnd = new Date(schedule.endDate);
    const totalDuration = scheduleEnd.getTime() - scheduleStart.getTime();

    const barStart = startDate.getTime() - scheduleStart.getTime();
    const barDuration = endDate.getTime() - startDate.getTime();

    const left = (barStart / (totalDuration || 1)) * 100;
    const width = (barDuration / (totalDuration || 1)) * 100;

    return { left: `${Math.max(0, left)}%`, width: `${Math.min(100 - left, width)}%` };
  };

  const [actionSubmitting, setActionSubmitting] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleConfirmSchedule = async () => {
    try {
      setActionSubmitting(true);
      setActionMessage(null);
      if (scheduleSource === 'schedule') {
        await ProductionOrphanService.publishProductionSchedule(scheduleId);
      } else {
        await ProductionOrphanService.publishScheduleLines((schedule.workOrders ?? []).map((w) => w.id));
      }
      setActionMessage({ type: 'success', text: 'Schedule confirmed and published for execution.' });
      setScheduleReload((k) => k + 1);
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to confirm schedule.',
      });
    } finally {
      setActionSubmitting(false);
    }
  };

  const handleReschedule = () => {
    router.push(`/production/scheduling/edit/${scheduleId}`);
  };

  const handleExport = () => {
    exportToCsv(
      `schedule-${schedule.scheduleNumber}`,
      schedule.workOrders as unknown as Record<string, unknown>[],
    );
  };

  const handlePrintGantt = () => {
    window.print();
  };

  const isToday = (date: Date) => {
    const today = new Date();
    return (
      date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear()
    );
  };

  return (
    <div className="p-3">
      {scheduleError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{scheduleError}</div>
      )}
      {actionMessage && (
        <div
          className={`mb-2 rounded-lg border px-3 py-2 text-sm ${
            actionMessage.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-700'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {actionMessage.text}
        </div>
      )}
      {/* Header */}
      <div className="mb-2">
        <button
          onClick={() => router.push('/production/scheduling')}
          className="flex items-center text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Back to Schedules
        </button>

        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <h1 className="text-xl font-semibold text-gray-900">{schedule.scheduleNumber}</h1>
              <span
                className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(
                  schedule.status
                )}`}
              >
                {(schedule.status ?? '').replace('_', ' ').toUpperCase()}
              </span>
            </div>
            <p className="text-gray-600 text-base mb-1">{schedule.name}</p>
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <span className="flex items-center gap-1">
                <Calendar className="w-4 h-4" />
                {formatDate(schedule.startDate)} - {formatDate(schedule.endDate)}
              </span>
              <span className="flex items-center gap-1">
                <Users className="w-4 h-4" />
                Created by {schedule.createdBy}
              </span>
              <span className="flex items-center gap-1">
                <Clock className="w-4 h-4" />
                {formatDateTime(schedule.createdDate)}
              </span>
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => router.push(`/production/scheduling/edit/${scheduleId}`)}
            >
              <Edit />
              Edit Schedule
            </Button>
            {schedule.status === 'draft' && (
              <Button
                onClick={handleConfirmSchedule}
                disabled={actionSubmitting}
              >
                <CheckCircle />
                {actionSubmitting ? 'Confirming…' : 'Confirm'}
              </Button>
            )}
            <Button
              onClick={handleReschedule}
            >
              <RotateCw />
              Reschedule
            </Button>
            <Button
              variant="outline"
              onClick={handleExport}
            >
              <Download />
              Export
            </Button>
            <Button
              variant="outline"
              onClick={handlePrintGantt}
            >
              <Printer />
              Print Gantt
            </Button>
          </div>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-4 gap-2 mb-2">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-gray-600 text-sm">Total Work Orders</span>
            <Layers className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{schedule.totalWorkOrders}</div>
          <div className="text-sm text-gray-500 mt-1">On {new Set(schedule.workOrders.map((w) => w.workCenter).filter(Boolean)).size} work centers</div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-gray-600 text-sm">Scheduled Hours</span>
            <Clock className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{(schedule.scheduledHours ?? 0).toLocaleString()}</div>
          <div className="text-sm text-gray-500 mt-1">Total production time</div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-gray-600 text-sm">Resource Utilization</span>
            <TrendingUp className="w-4 h-4 text-green-600" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{schedule.resourceUtilization === null ? '—' : `${schedule.resourceUtilization}%`}</div>
          <div className="text-sm text-gray-500 mt-1">Share of the period the work centres are booked</div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <span className="text-gray-600 text-sm">Critical Path Duration</span>
            <Zap className="w-4 h-4 text-orange-600" />
          </div>
          <div className="text-xl font-semibold text-gray-900">{schedule.criticalPathDuration} hrs</div>
          <div className="text-sm text-gray-500 mt-1">First start to last finish</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="border-b border-gray-200">
          <div className="flex gap-1 p-1">
            <button
              onClick={() => setActiveTab('details')}
              className={`flex-1 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                activeTab === 'details'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center justify-center gap-2">
                <Settings className="w-4 h-4" />
                Schedule Details
              </div>
            </button>
            <button
              onClick={() => setActiveTab('resources')}
              className={`flex-1 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                activeTab === 'resources'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center justify-center gap-2">
                <Users className="w-4 h-4" />
                Resource Allocation
              </div>
            </button>
            <button
              onClick={() => setActiveTab('timeline')}
              className={`flex-1 px-3 py-2 text-sm font-medium rounded-lg transition-colors ${
                activeTab === 'timeline'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center justify-center gap-2">
                <BarChart3 className="w-4 h-4" />
                Timeline View
              </div>
            </button>
          </div>
        </div>

        <div className="p-3">
          {/* Schedule Details Tab */}
          {activeTab === 'details' && (
            <div className="space-y-2">
              {/* Schedule Information */}
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                  Schedule Information
                </h3>
                <div className="grid grid-cols-3 gap-2 bg-gray-50 rounded-lg p-3">
                  <div>
                    <label className="text-sm text-gray-600">Schedule ID</label>
                    <p className="text-gray-900 font-medium mt-1">{schedule.scheduleNumber}</p>
                  </div>
                  <div>
                    <label className="text-sm text-gray-600">Created By</label>
                    <p className="text-gray-900 font-medium mt-1">{schedule.createdBy}</p>
                  </div>
                  <div>
                    <label className="text-sm text-gray-600">Planning Horizon</label>
                    <p className="text-gray-900 font-medium mt-1">{schedule.planningHorizon} days</p>
                  </div>
                  <div>
                    <label className="text-sm text-gray-600">Date Range</label>
                    <p className="text-gray-900 font-medium mt-1">
                      {formatDate(schedule.startDate)} - {formatDate(schedule.endDate)}
                    </p>
                  </div>
                  <div>
                    <label className="text-sm text-gray-600">Scheduling Method</label>
                    <p className="text-gray-900 font-medium mt-1">{schedule.schedulingMethod}</p>
                  </div>
                  <div>
                    <label className="text-sm text-gray-600">Capacity Type</label>
                    <p className="text-gray-900 font-medium mt-1">{schedule.capacityType}</p>
                  </div>
                  <div className="col-span-3">
                    <label className="text-sm text-gray-600">Optimization Criteria</label>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {(schedule.optimizationCriteria ?? []).map((criteria, idx) => (
                        <span
                          key={idx}
                          className="px-1.5 py-0.5 bg-blue-100 text-blue-800 rounded text-xs font-medium"
                        >
                          {criteria}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Work Orders Included */}
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                  Work Orders Included ({(schedule.workOrders ?? []).length})
                </h3>
                <div className="overflow-x-auto">
                  <DataGrid emptyText={null}>
                    <thead>
                      <tr className="bg-gray-50">
                        <th>
                          WO Number
                        </th>
                        <th>
                          Product
                        </th>
                        <th>
                          Quantity
                        </th>
                        <th>
                          Work Center
                        </th>
                        <th>
                          Planned Start
                        </th>
                        <th>
                          Planned End
                        </th>
                        <th>
                          Actual Start
                        </th>
                        <th>
                          Status
                        </th>
                        <th>
                          Slack
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {(schedule.workOrders ?? []).map((wo) => (
                        <tr
                          key={wo.id}
                          className={`hover:bg-gray-50 ${wo.isCriticalPath ? 'bg-blue-50' : ''}`}
                        >
                          <td>
                            <div className="flex items-center gap-2">
                              {wo.isCriticalPath && (
                                <Zap className="w-4 h-4 text-blue-600" />
                              )}
                              <span className="font-medium text-gray-900">{wo.woNumber}</span>
                            </div>
                          </td>
                          <td>
                            <div>
                              <div className="font-medium text-gray-900">{wo.productName}</div>
                              <div className="text-gray-500">{wo.productCode}</div>
                            </div>
                          </td>
                          <td className="text-gray-900">{(wo.quantity ?? 0).toLocaleString()}</td>
                          <td className="text-gray-900">{wo.workCenter}</td>
                          <td className="text-gray-600">
                            {formatDateTime(wo.plannedStartDate)}
                          </td>
                          <td className="text-gray-600">
                            {formatDateTime(wo.plannedEndDate)}
                          </td>
                          <td className="text-gray-600">
                            {wo.actualStartDate ? formatDateTime(wo.actualStartDate) : '-'}
                          </td>
                          <td>
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(
                                wo.status
                              )}`}
                            >
                              {getStatusIcon(wo.status)}
                              {(wo.status ?? '').replace('_', ' ')}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`px-2 py-1 rounded font-medium ${
                                wo.slackTime === null
                                  ? 'bg-gray-100 text-gray-600'
                                  : wo.slackTime === 0
                                  ? 'bg-red-100 text-red-800'
                                  : wo.slackTime < 8
                                  ? 'bg-yellow-100 text-yellow-800'
                                  : 'bg-green-100 text-green-800'
                              }`}
                            >
                              {wo.slackTime === null ? '—' : `${wo.slackTime}h`}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </DataGrid>
                </div>
              </div>

              {/* Constraints Applied */}
              {(schedule.constraints ?? []).length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                  Constraints Applied
                </h3>
                <div className="grid grid-cols-2 gap-2">
                  {(schedule.constraints ?? []).map((constraint, idx) => (
                    <div
                      key={idx}
                      className={`p-3 rounded-lg border-2 ${
                        constraint.applied
                          ? 'bg-green-50 border-green-200'
                          : 'bg-gray-50 border-gray-200'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        {constraint.applied ? (
                          <CheckCircle2 className="w-4 h-4 text-green-600 mt-0.5" />
                        ) : (
                          <Circle className="w-4 h-4 text-gray-400 mt-0.5" />
                        )}
                        <div>
                          <h4 className="font-medium text-gray-900">{constraint.type}</h4>
                          <p className="text-sm text-gray-600 mt-1">{constraint.description}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              )}
            </div>
          )}

          {/* Resource Allocation Tab */}
          {activeTab === 'resources' && (
            <div className="space-y-2">
              {/* Resource Allocation Summary */}
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                  Work Center Allocation
                </h3>

                {isLoading && (
                  <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
                    Loading resource allocations…
                  </div>
                )}
                {loadError && !isLoading && (
                  <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    <AlertCircle className="h-4 w-4" />
                    {loadError}
                  </div>
                )}
                {!isLoading && !loadError && resourceAllocations.length === 0 && (
                  <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
                    No resource allocations found.
                  </div>
                )}

                {resourceAllocations.map((resource, idx) => (
                  <div key={idx} className="mb-2 bg-white border border-gray-200 rounded-lg overflow-hidden">
                    {/* Work Center Header */}
                    <div
                      className={`p-3 ${
                        resource.overloaded ? 'bg-red-50 border-b border-red-200' : 'bg-gray-50 border-b border-gray-200'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <h4 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                            {resource.workCenter}
                            <span className="text-sm font-normal text-gray-500">({resource.workCenterCode})</span>
                          </h4>
                          {resource.overloaded && (
                            <div className="flex items-center gap-1 text-sm text-red-600 mt-1">
                              <AlertCircle className="w-4 h-4" />
                              Overloaded - Immediate action required
                            </div>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="text-xl font-semibold text-gray-900">
                            {Number(resource.utilization ?? 0).toFixed(1)}%
                          </div>
                          <div className="text-sm text-gray-500">
                            {resource.allocatedHours}h / {resource.availableHours}h
                          </div>
                        </div>
                      </div>

                      {/* Utilization Bar */}
                      <div className="mt-3">
                        <div className="w-full bg-gray-200 rounded-full h-3 overflow-hidden">
                          <div
                            className={`h-full ${
                              resource.utilization > 100
                                ? 'bg-red-600'
                                : resource.utilization >= 90
                                ? 'bg-orange-500'
                                : resource.utilization >= 75
                                ? 'bg-green-500'
                                : 'bg-blue-500'
                            }`}
                            style={{ width: `${Math.min(resource.utilization, 100)}%` }}
                          />
                        </div>
                      </div>

                      {/* Conflicts */}
                      {(resource.conflicts ?? []).length > 0 && (
                        <div className="mt-3 space-y-1">
                          {(resource.conflicts ?? []).map((conflict, cIdx) => (
                            <div key={cIdx} className="flex items-center gap-2 text-sm text-red-700 bg-red-100 px-3 py-2 rounded">
                              <AlertTriangle className="w-4 h-4" />
                              {conflict}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Machine Assignments */}
                    <div className="p-3 border-b border-gray-200">
                      <h5 className="font-medium text-gray-900 mb-3 flex items-center gap-2">
                        <Wrench className="w-4 h-4 text-gray-600" />
                        Machine Assignments
                      </h5>
                      <div className="space-y-2">
                        {(resource.machineAssignments ?? []).map((machine, mIdx) => (
                          <div key={mIdx} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                            <div className="flex-1">
                              <div className="font-medium text-gray-900">{machine.machineName}</div>
                              <div className="text-sm text-gray-600 mt-1">
                                {(machine.workOrders ?? []).length} work order(s): {(machine.workOrders ?? []).join(', ')}
                              </div>
                            </div>
                            <div className="flex items-center gap-3">
                              <span
                                className={`px-1.5 py-0.5 rounded text-xs font-medium ${
                                  machine.status === 'overloaded'
                                    ? 'bg-red-100 text-red-800'
                                    : machine.status === 'allocated'
                                    ? 'bg-green-100 text-green-800'
                                    : 'bg-gray-100 text-gray-800'
                                }`}
                              >
                                {machine.utilizationPercent}%
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Labor Assignments */}
                    <div className="p-3 border-b border-gray-200">
                      <h5 className="font-medium text-gray-900 mb-3 flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-gray-600" />
                        Labor Assignments
                      </h5>
                      <div className="overflow-x-auto">
                        <DataGrid emptyText={null}>
                          <thead>
                            <tr>
                              <th>
                                Employee
                              </th>
                              <th>
                                Role
                              </th>
                              <th>
                                Shift
                              </th>
                              <th>
                                Hours
                              </th>
                              <th>
                                Work Orders
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {(resource.laborAssignments ?? []).map((labor, lIdx) => (
                              <tr key={lIdx}>
                                <td className="text-gray-900">{labor.employeeName}</td>
                                <td className="text-gray-600">{labor.role}</td>
                                <td>
                                  <div className="flex items-center gap-1">
                                    {getShiftIcon(labor.shift)}
                                    <span className="text-gray-700">{labor.shift}</span>
                                  </div>
                                </td>
                                <td className="text-gray-900 font-medium">{labor.assignedHours}h</td>
                                <td className="text-gray-600">
                                  {(labor.workOrders ?? []).join(', ')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </DataGrid>
                      </div>
                    </div>

                    {/* Shift Allocation */}
                    <div className="p-3">
                      <h5 className="font-medium text-gray-900 mb-3 flex items-center gap-2">
                        <Clock className="w-4 h-4 text-gray-600" />
                        Shift Allocation
                      </h5>
                      <div className="grid grid-cols-3 gap-2">
                        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                          <div className="flex items-center gap-2 mb-2">
                            <Sunrise className="h-4 w-4 text-gray-400" />
                            <span className="font-medium text-gray-900">Morning Shift</span>
                          </div>
                          <div className="text-xl font-semibold text-gray-900">
                            {resource.shiftAllocation.morning.hours}h
                          </div>
                          <div className="text-sm text-gray-600 mt-1">
                            {resource.shiftAllocation.morning.workOrders} work orders
                          </div>
                        </div>

                        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                          <div className="flex items-center gap-2 mb-2">
                            <Sun className="h-4 w-4 text-gray-400" />
                            <span className="font-medium text-gray-900">Afternoon Shift</span>
                          </div>
                          <div className="text-xl font-semibold text-gray-900">
                            {resource.shiftAllocation.afternoon.hours}h
                          </div>
                          <div className="text-sm text-gray-600 mt-1">
                            {resource.shiftAllocation.afternoon.workOrders} work orders
                          </div>
                        </div>

                        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                          <div className="flex items-center gap-2 mb-2">
                            <Moon className="h-4 w-4 text-gray-400" />
                            <span className="font-medium text-gray-900">Night Shift</span>
                          </div>
                          <div className="text-xl font-semibold text-gray-900">
                            {resource.shiftAllocation.night.hours}h
                          </div>
                          <div className="text-sm text-gray-600 mt-1">
                            {resource.shiftAllocation.night.workOrders} work orders
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Timeline View Tab */}
          {activeTab === 'timeline' && (
            <div className="space-y-2">
              {/* Gantt Controls */}
              <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="showCriticalPath"
                      checked={showCriticalPath}
                      onChange={(e) => setShowCriticalPath(e.target.checked)}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    <label htmlFor="showCriticalPath" className="text-sm text-gray-700">
                      Highlight Critical Path
                    </label>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-sm text-gray-700">Zoom:</label>
                  <select
                    value={ganttZoom}
                    onChange={(e) => setGanttZoom(e.target.value as 'day' | 'week' | 'month')}
                    className="h-8 rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="day">Day</option>
                    <option value="week">Week</option>
                    <option value="month">Month</option>
                  </select>
                </div>
              </div>

              {/* Legend */}
              <div className="flex items-center gap-3 p-3 bg-white border border-gray-200 rounded-lg">
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-blue-500 rounded"></div>
                  <span className="text-sm text-gray-700">Critical Path</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-yellow-500 rounded"></div>
                  <span className="text-sm text-gray-700">In Progress</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-green-500 rounded"></div>
                  <span className="text-sm text-gray-700">Completed</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-gray-400 rounded"></div>
                  <span className="text-sm text-gray-700">Scheduled</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="w-4 h-4 bg-red-500 rounded"></div>
                  <span className="text-sm text-gray-700">Delayed</span>
                </div>
              </div>

              {/* Gantt Chart */}
              <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  {/* Timeline Header */}
                  <div className="flex border-b border-gray-200" style={{ minWidth: ganttWidth }}>
                    <div className="w-64 flex-shrink-0 p-3 bg-gray-50 border-r border-gray-200">
                      <span className="text-sm font-medium text-gray-700">Work Order</span>
                    </div>
                    <div className="flex-1 flex">
                      {headings.map((days) => (
                        <div
                          key={days[0].toISOString()}
                          style={{ flex: days.length }}
                          className={`min-w-0 overflow-hidden whitespace-nowrap py-3 text-center border-r border-gray-200 ${
                            days.some(isToday) ? 'bg-blue-50' : 'bg-gray-50'
                          }`}
                        >
                          <div className="text-xs font-medium text-gray-700">
                            {ganttZoom === 'month'
                              ? days[0].toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
                              : days[0].toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}
                          </div>
                          {ganttZoom !== 'month' && (
                            <div className="text-xs text-gray-600 mt-1">
                              {ganttZoom === 'day'
                                ? days[0].toLocaleDateString('en-IN', { weekday: 'short' })
                                : `to ${days[days.length - 1].toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}`}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Gantt Bars */}
                  <div className="divide-y divide-gray-200" style={{ minWidth: ganttWidth }}>
                    {ganttData.map((bar) => {
                      const position = calculateBarPosition(bar.startDate, bar.endDate);
                      return (
                        <div key={bar.id} className="flex hover:bg-gray-50">
                          <div className="w-64 flex-shrink-0 p-3 border-r border-gray-200">
                            <div className="flex items-center gap-2">
                              {bar.isCriticalPath && showCriticalPath && (
                                <Zap className="w-4 h-4 text-blue-600" />
                              )}
                              <div>
                                <div className="font-medium text-gray-900 text-sm">{bar.woNumber}</div>
                                <div className="text-xs text-gray-600">{bar.productName}</div>
                                <div className="text-xs text-gray-500 mt-1">{bar.workCenter}</div>
                              </div>
                            </div>
                          </div>
                          <div className="flex-1 relative p-3">
                            <div className="relative h-8">
                              <div
                                className={`absolute top-0 h-full ${bar.color} rounded ${
                                  bar.isCriticalPath && showCriticalPath ? 'ring-2 ring-blue-600 ring-offset-2' : ''
                                }`}
                                style={position}
                              >
                                <div className="h-full relative">
                                  {bar.progress > 0 && (
                                    <div
                                      className="h-full bg-white bg-opacity-40 rounded-l"
                                      style={{ width: `${bar.progress}%` }}
                                    ></div>
                                  )}
                                  <div className="absolute inset-0 flex items-center justify-center px-2">
                                    <span className="text-xs font-medium text-white truncate">
                                      {bar.progress > 0 ? `${Math.round(bar.progress)}%` : ''}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Today Marker */}
                  <div className="relative pointer-events-none" style={{ minWidth: ganttWidth }}>
                    {timeline.map((date, idx) => {
                      if (isToday(date)) {
                        const left = idx / timeline.length;
                        return (
                          <div
                            key={idx}
                            className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-10"
                            style={{ left: `calc(16rem + (100% - 16rem) * ${left})` }}
                          >
                            <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-red-500 text-white px-2 py-0.5 rounded text-xs font-medium whitespace-nowrap">
                              Today
                            </div>
                          </div>
                        );
                      }
                      return null;
                    })}
                  </div>
                </div>
              </div>

              {/* Milestones & Bottlenecks */}
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <h4 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <Flag className="w-4 h-4 text-green-600" />
                    Key Milestones
                  </h4>
                  <div className="space-y-2">
                    {milestones.map((m) => (
                      <div key={m.title} className="flex items-start gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                        <m.icon className={`w-4 h-4 mt-0.5 ${m.tone}`} />
                        <div>
                          <div className="font-medium text-gray-900">{m.title}</div>
                          <div className="text-sm text-gray-600">{m.detail}</div>
                          {m.date && <div className="text-xs text-gray-500 mt-1">{m.date}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white border border-gray-200 rounded-lg p-3">
                  <h4 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-orange-600" />
                    Bottleneck Identification
                  </h4>
                  <div className="space-y-2">
                    {bottlenecks.length === 0 && (
                      <p className="text-sm text-gray-500">No overloaded work centre or late work order.</p>
                    )}
                    {bottlenecks.map((b) => (
                      <div key={b.title} className="flex items-start gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                        <AlertCircle className="w-4 h-4 mt-0.5 text-orange-600" />
                        <div>
                          <div className="font-medium text-gray-900">{b.title}</div>
                          <div className="text-sm text-gray-600">{b.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
