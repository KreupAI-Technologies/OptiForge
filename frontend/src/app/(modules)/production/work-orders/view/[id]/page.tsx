'use client';

import { dateText, timeText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { ProductionPlanningWiring } from '@/services/production/production-planning-wiring.service';
import { mapWorkOrder, runWorkOrderAction, WorkOrderRow } from '../../_lib/work-order-api';
import WorkOrderActions from '../../_lib/WorkOrderActions';
import {
  ArrowLeft,
  Edit,
  Play,
  Pause,
  CheckCircle,
  XCircle,
  Clock,
  Package,
  ClipboardList,
  TrendingUp,
  AlertCircle,
  FileText,
  Settings,
  Users,
  Calendar,
  Factory,
  Wrench,
  Activity,
  BarChart3,
  PieChart,
  Target,
  Zap,
  ShoppingCart,
  User,
  MapPin,
  IndianRupee,
  Hash,
  FileCheck,
  Download,
  Printer,
  Share2,
  MoreVertical,
  PauseCircle,
  PlayCircle,
  StopCircle,
  ListChecks,
  Layers,
  Timer,
  Gauge,
  TrendingDown,
  AlertTriangle,
  CheckCircle2,
  Box,
  Truck,
} from 'lucide-react';

// TypeScript Interfaces
interface WorkOrder {
  id: string;
  woNumber: string;
  productCode: string;
  productName: string;
  productDescription: string;
  drawingNumber: string;
  revision: string;
  status: 'draft' | 'released' | 'in_progress' | 'on_hold' | 'completed' | 'closed' | 'cancelled';
  plannedQty: number;
  completedQty: number;
  rejectedQty: number;
  reworkQty: number;
  uom: string;
  completionPercentage: number;
  plannedStartDate: string;
  plannedEndDate: string;
  actualStartDate: string;
  actualEndDate: string;
  plannedDuration: number;
  actualDuration: number;
  salesOrderRef: string;
  customerName: string;
  dueDate: string;
  priority: 'Low' | 'Medium' | 'High' | 'Critical';
  workCenter: string;
  secondaryWorkCenters: string[];
  shift: string;
  supervisor: string;
  foreman: string;
  bomRef: string;
  routingRef: string;
  specialInstructions: string;
  materialCost: number;
  laborCost: number;
  overheadCost: number;
  totalCost: number;
}

interface MaterialRequirement {
  id: string;
  itemCode: string;
  description: string;
  requiredQty: number;
  issuedQty: number;
  consumedQty: number;
  variance: number;
  uom: string;
  stockAvailable: number;
  stockStatus: 'available' | 'shortage' | 'critical';
}

interface Operation {
  id: string;
  sequence: number;
  operationName: string;
  workCenter: string;
  setupTime: number;
  runTime: number;
  plannedStart: string;
  actualStart: string;
  plannedEnd: string;
  actualEnd: string;
  status: 'pending' | 'in_progress' | 'completed' | 'on_hold';
  operator: string;
  completionPercentage: number;
}

interface ProgressTracking {
  id: string;
  date: string;
  shift: string;
  quantityProduced: number;
  quantityRejected: number;
  quantityRework: number;
  operator: string;
  remarks: string;
}

interface DowntimeRecord {
  id: string;
  date: string;
  shift: string;
  reason: 'breakdown' | 'material_shortage' | 'power_cut' | 'change_over' | 'quality_issue' | 'other';
  duration: number;
  description: string;
  actionTaken: string;
}

interface QualityRecord {
  id: string;
  inspectionType: 'in_process' | 'final';
  date: string;
  inspector: string;
  parameter: string;
  specification: string;
  actualValue: string;
  result: 'pass' | 'fail';
  remarks: string;
}

interface RejectionDetail {
  id: string;
  date: string;
  quantity: number;
  reason: string;
  disposition: 'rework' | 'scrap' | 'use_as_is';
  approvedBy: string;
}

interface ActivityLog {
  id: string;
  date: string;
  time: string;
  action: string;
  performedBy: string;
  details: string;
}

const emptyWorkOrder: WorkOrder = {
  id: '',
  woNumber: '',
  productCode: '',
  productName: '',
  productDescription: '',
  drawingNumber: '',
  revision: '',
  status: 'draft',
  plannedQty: 0,
  completedQty: 0,
  rejectedQty: 0,
  reworkQty: 0,
  uom: '',
  completionPercentage: 0,
  plannedStartDate: '',
  plannedEndDate: '',
  actualStartDate: '',
  actualEndDate: '',
  plannedDuration: 0,
  actualDuration: 0,
  salesOrderRef: '',
  customerName: '',
  dueDate: '',
  priority: 'Medium',
  workCenter: '',
  secondaryWorkCenters: [],
  shift: '',
  supervisor: '',
  foreman: '',
  bomRef: '',
  routingRef: '',
  specialInstructions: '',
  materialCost: 0,
  laborCost: 0,
  overheadCost: 0,
  totalCost: 0,
};

const statusColors = {
  draft: 'bg-gray-100 text-gray-700 border-gray-300',
  released: 'bg-blue-100 text-blue-700 border-blue-300',
  in_progress: 'bg-yellow-100 text-yellow-700 border-yellow-300',
  on_hold: 'bg-orange-100 text-orange-700 border-orange-300',
  completed: 'bg-green-100 text-green-700 border-green-300',
  closed: 'bg-purple-100 text-purple-700 border-purple-300',
  cancelled: 'bg-red-100 text-red-700 border-red-300',
};

const priorityColors = {
  Low: 'bg-gray-100 text-gray-700',
  Medium: 'bg-blue-100 text-blue-700',
  High: 'bg-orange-100 text-orange-700',
  Critical: 'bg-red-100 text-red-700',
};

const stockStatusColors = {
  available: 'bg-green-100 text-green-700',
  shortage: 'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
};

const operationStatusColors = {
  pending: 'bg-gray-100 text-gray-700',
  in_progress: 'bg-yellow-100 text-yellow-700',
  completed: 'bg-green-100 text-green-700',
  on_hold: 'bg-orange-100 text-orange-700',
};

const downtimeReasonColors = {
  breakdown: 'bg-red-100 text-red-700',
  material_shortage: 'bg-orange-100 text-orange-700',
  power_cut: 'bg-purple-100 text-purple-700',
  change_over: 'bg-blue-100 text-blue-700',
  quality_issue: 'bg-yellow-100 text-yellow-700',
  other: 'bg-gray-100 text-gray-700',
};

export default function ViewWorkOrderPage() {
  const router = useRouter();
  const params = useParams();
  const workOrderId = params.id as string;
  const [workOrder, setWorkOrder] = useState<WorkOrder>(emptyWorkOrder);
  const [materials, setMaterials] = useState<MaterialRequirement[]>([]);
  const [row, setRow] = useState<WorkOrderRow | null>(null);
  const [raw, setRaw] = useState<any>(null);
  const [reloadKey, setReloadKey] = useState(0);
  // What happened on the floor: GET production/work-order/:id/execution.
  const [exec, setExec] = useState<any>(null);
  useEffect(() => {
    let cancelled = false;
    ProductionOrphanService.getWorkOrderExecution(workOrderId)
      .then((x) => !cancelled && setExec(x))
      .catch(() => !cancelled && setExec(null));
    return () => {
      cancelled = true;
    };
  }, [workOrderId, reloadKey]);
  const day = (v?: string | null) => (v ? dateText(v, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
  const DOWNTIME_REASON: Record<string, DowntimeRecord['reason']> = {
    breakdown: 'breakdown',
    material_shortage: 'material_shortage',
    setup: 'change_over',
    changeover: 'change_over',
    quality_issue: 'quality_issue',
  };
  const operations: Operation[] = (exec?.operations ?? []).map((o: any) => ({
    id: o.id,
    sequence: o.sequence,
    operationName: o.operationName,
    workCenter: o.workCenter,
    setupTime: o.setupMinutes,
    runTime: Math.round(o.runMinutesPerUnit * (workOrder.plannedQty || 0)),
    plannedStart: `${o.plannedMinutes} min`,
    actualStart: o.actualMinutes ? `${o.actualMinutes} min` : '',
    plannedEnd: '',
    actualEnd: day(o.lastEntry),
    status: o.status,
    operator: (o.operators ?? []).join(', ') || '—',
    completionPercentage: o.completionPercentage,
  }));
  const progressTracking: ProgressTracking[] = (exec?.progress ?? []).map((p: any) => ({
    id: p.id,
    date: day(p.date),
    shift: p.shift || '—',
    quantityProduced: p.quantityProduced,
    quantityRejected: p.quantityRejected,
    quantityRework: p.quantityScrap,
    operator: p.operator || '—',
    remarks: [p.entryNumber, p.operation, p.status].filter(Boolean).join(' · '),
  }));
  const downtimeRecords: DowntimeRecord[] = (exec?.downtime ?? []).map((d: any) => ({
    id: d.id,
    date: day(d.date),
    shift: d.shift || d.number,
    reason: DOWNTIME_REASON[d.category] ?? 'other',
    duration: d.durationMinutes,
    description: [d.reason, d.description].filter(Boolean).join(': '),
    actionTaken: d.actionTaken || 'Not recorded yet',
  }));
  const qualityRecords: QualityRecord[] = (exec?.inspections ?? []).map((i: any) => ({
    id: i.id,
    inspectionType: i.type as QualityRecord['inspectionType'],
    date: day(i.date),
    inspector: i.inspector || '—',
    parameter: i.number,
    specification: i.parametersChecked ? `${i.parametersPassed} of ${i.parametersChecked} passed` : '—',
    actualValue: `${i.accepted} accepted, ${i.rejected} rejected`,
    result: (/pass|accept/i.test(i.result) ? 'pass' : /fail|reject/i.test(i.result) ? 'fail' : i.result) as QualityRecord['result'],
    remarks: i.remarks,
  }));
  const rejectionDetails: RejectionDetail[] = (exec?.rejections ?? []).map((r: any) => ({
    id: `${r.source}-${r.id}`,
    date: `${day(r.date)} · ${r.reference}`,
    quantity: r.quantity,
    reason: r.reason || 'No reason recorded',
    disposition: (String(r.disposition || 'pending').toLowerCase().replace(/ /g, '_')) as RejectionDetail['disposition'],
    approvedBy: r.approvedBy || '—',
  }));
  const activityLog: ActivityLog[] = (exec?.activity ?? []).map((a: any, i: number) => ({
    id: String(i),
    date: day(a.at),
    time: timeText(a.at, 'en-IN', { hour: '2-digit', minute: '2-digit' }),
    action: a.action,
    performedBy: a.by || 'system',
    details: a.details,
  }));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'overview' | 'materials' | 'progress' | 'quality'>('overview');
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [actionBusy, setActionBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    ProductionOrphanService.getWorkOrder(workOrderId)
      .then(async (data) => {
        if (cancelled) return;
        const r = data || {};
        const wo = mapWorkOrder(r);
        setRaw(r);
        setRow(wo);
        const DAY = 86400000;
        const span = (a: string, b: string) =>
          a && b ? Math.max(0, Math.ceil((new Date(b).getTime() - new Date(a).getTime()) / DAY)) : 0;
        setWorkOrder((prev) => ({
          ...prev,
          id: wo.id,
          woNumber: wo.woNumber,
          productCode: wo.productCode,
          productName: wo.productName,
          productDescription: r.description ?? '',
          status: (wo.rawStatus === 'Closed'
            ? 'closed'
            : wo.rawStatus === 'Submitted'
              ? 'draft'
              : wo.status === 'planned'
                ? 'draft'
                : wo.status) as WorkOrder['status'],
          plannedQty: wo.quantity,
          completedQty: wo.producedQuantity,
          rejectedQty: wo.rejectedQuantity,
          reworkQty: 0,
          uom: wo.unit,
          completionPercentage: wo.completionPercentage,
          plannedStartDate: wo.startDate,
          plannedEndDate: wo.dueDate,
          actualStartDate: wo.actualStartDate,
          actualEndDate: wo.completionDate,
          plannedDuration: span(wo.startDate, wo.dueDate),
          actualDuration: span(wo.actualStartDate, wo.completionDate || (wo.actualStartDate ? new Date().toISOString() : '')),
          salesOrderRef: wo.salesOrder,
          customerName: wo.customer,
          dueDate: r.requiredByDate ? String(r.requiredByDate).slice(0, 10) : wo.dueDate,
          priority: (wo.priority === 'urgent' ? 'Critical' : wo.priority === 'high' ? 'High' : wo.priority === 'low' ? 'Low' : 'Medium') as WorkOrder['priority'],
          workCenter: wo.workCenter,
          bomRef: wo.bomReference,
          routingRef: wo.routingReference,
          specialInstructions: wo.notes,
          totalCost: wo.actualCost || wo.estimatedCost,
        }));
        // Materials: the BOM exploded for the planned quantity.
        if (wo.bomId || wo.bomReference) {
          try {
            const exploded = await ProductionOrphanService.getBomExplosion(wo.bomId || wo.bomReference, wo.quantity);
            const items: any[] = Array.isArray(exploded?.explodedItems) ? exploded.explodedItems : [];
            if (!cancelled) {
              setMaterials(
                items.map((it: any, idx: number) => {
                  const required = Number(it?.extendedNetQuantity ?? it?.extendedQuantity ?? it?.quantity ?? 0);
                  const issued = r.materialsIssued ? required : 0;
                  return {
                    id: `${it?.itemId ?? idx}`,
                    itemCode: it?.itemCode ?? '',
                    description: it?.itemName ?? '',
                    requiredQty: required,
                    issuedQty: issued,
                    consumedQty: wo.quantity > 0 ? Math.round((required * wo.producedQuantity) / wo.quantity * 100) / 100 : 0,
                    variance: issued - required,
                    uom: it?.uom ?? '',
                    stockAvailable: 0,
                    stockStatus: 'available',
                  };
                }),
              );
            }
          } catch {
            if (!cancelled) setMaterials([]);
          }
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e?.message || 'Failed to load work order');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workOrderId, reloadKey]);

  const tabs = [
    { id: 'overview', name: 'Overview', icon: ClipboardList },
    { id: 'materials', name: 'Materials & Operations', icon: Package },
    { id: 'progress', name: 'Progress Tracking', icon: TrendingUp },
    { id: 'quality', name: 'Quality & Inspection', icon: CheckCircle },
  ];

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  // Performance and quality from this order's own numbers; availability needs
  // downtime records, which are not linked to work orders, so it is not shown.
  const calculateOEE = () => {
    const DAY = 86400000;
    const start = workOrder.actualStartDate ? new Date(workOrder.actualStartDate).getTime() : 0;
    const end = workOrder.plannedEndDate ? new Date(workOrder.plannedEndDate).getTime() : 0;
    const plannedStart = workOrder.plannedStartDate ? new Date(workOrder.plannedStartDate).getTime() : start;
    const elapsedShare =
      start && end > plannedStart ? Math.min(1, Math.max(0.0001, (Date.now() - start) / Math.max(DAY, end - plannedStart))) : 0;
    const performance = elapsedShare > 0 ? Math.min(1, workOrder.completionPercentage / 100 / elapsedShare) : 0;
    const quality =
      workOrder.completedQty > 0 ? Math.max(0, (workOrder.completedQty - workOrder.rejectedQty) / workOrder.completedQty) : 0;
    return {
      availability: '—',
      performance: elapsedShare > 0 ? (performance * 100).toFixed(1) : '—',
      quality: workOrder.completedQty > 0 ? (quality * 100).toFixed(1) : '—',
      oee: elapsedShare > 0 && workOrder.completedQty > 0 ? (performance * quality * 100).toFixed(1) : '—',
    };
  };

  const oeeMetrics = calculateOEE();

  // Running orders: record output here; otherwise go to the in-progress list.
  const handleRecordProgress = async () => {
    if (row?.rawStatus !== 'In Progress') {
      router.push(`/production/work-orders/progress`);
      return;
    }
    setActionError(null);
    try {
      if (await runWorkOrderAction(row, 'progress')) setReloadKey((k) => k + 1);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Failed to record progress');
    }
  };

  const handleMoreAction = async (action: string) => {
    setShowMoreMenu(false);
    setActionError(null);
    setActionNotice(null);
    switch (action) {
      case 'print':
      case 'download':
        // Client-side print / save-as-PDF (no export endpoint available)
        window.print();
        break;
      case 'share':
        try {
          const url = typeof window !== 'undefined' ? window.location.href : '';
          if (navigator?.clipboard?.writeText) {
            await navigator.clipboard.writeText(url);
            setActionNotice('Work order link copied to clipboard.');
          } else {
            setActionNotice(url);
          }
        } catch (e) {
          setActionError(e instanceof Error ? e.message : 'Failed to copy link');
        }
        break;
      case 'duplicate':
        setActionBusy('duplicate');
        try {
          // New draft with the same item, quantity, BOM, routing and dates.
          const created = await ProductionPlanningWiring.workOrders.create({
            workOrderName: raw?.workOrderName ?? workOrder.productName,
            description: raw?.description ?? undefined,
            workOrderType: raw?.workOrderType ?? undefined,
            priority: raw?.priority ?? undefined,
            itemId: raw?.itemId,
            itemCode: raw?.itemCode,
            itemName: raw?.itemName,
            uom: raw?.uom ?? undefined,
            plannedQuantity: Number(raw?.plannedQuantity ?? workOrder.plannedQty),
            bomId: raw?.bomId ?? undefined,
            bomCode: raw?.bomCode ?? undefined,
            routingId: raw?.routingId ?? undefined,
            routingCode: raw?.routingCode ?? undefined,
            plannedStartDate: workOrder.plannedStartDate,
            plannedEndDate: workOrder.plannedEndDate,
            workCenterId: raw?.workCenterId ?? undefined,
            workCenterCode: raw?.workCenterCode ?? undefined,
            customerId: raw?.customerId ?? undefined,
            customerName: raw?.customerName ?? undefined,
            notes: raw?.notes ?? undefined,
          });
          const newId = created?.id ?? created?.data?.id;
          if (newId) {
            router.push(`/production/work-orders/view/${newId}`);
          } else {
            router.push('/production/work-orders');
          }
        } catch (e) {
          setActionError(e instanceof Error ? e.message : 'Failed to duplicate work order');
        } finally {
          setActionBusy(null);
        }
        break;
      case 'archive':
        if (!confirm(`Archive work order ${workOrder.woNumber}? This will close the work order.`)) break;
        setActionBusy('archive');
        try {
          await ProductionOrphanService.closeWorkOrder(workOrderId);
          setWorkOrder((prev) => ({ ...prev, status: 'closed' }));
          setActionNotice('Work order archived (closed).');
        } catch (e) {
          setActionError(e instanceof Error ? e.message : 'Failed to archive work order');
        } finally {
          setActionBusy(null);
        }
        break;
      default:
        break;
    }
  };

  return (
    <div className="w-full min-h-screen bg-gray-50 px-3 py-2">
      {loading && (
        <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-700">
          Loading work order…
        </div>
      )}
      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {actionError && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
          {actionError}
        </div>
      )}
      {actionNotice && (
        <div className="mb-3 rounded-lg border border-green-200 bg-green-50 px-4 py-2 text-sm text-green-700">
          {actionNotice}
        </div>
      )}
      {actionBusy && (
        <div className="mb-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-700">
          {actionBusy === 'duplicate' ? 'Duplicating work order…' : 'Archiving work order…'}
        </div>
      )}
      {/* Header */}
      <div className="mb-3">
        <button
          onClick={() => router.push('/production/work-orders')}
          className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-5 w-5" />
          <span className="font-medium">Back to Work Orders</span>
        </button>

        {/* Work Order Header Card */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-start space-x-4">
              <div className="h-16 w-16 bg-gradient-to-br from-orange-500 to-red-600 rounded-full flex items-center justify-center">
                <Factory className="h-8 w-8 text-white" />
              </div>
              <div>
                <div className="flex items-center space-x-3 mb-2">
                  <h1 className="text-3xl font-bold text-gray-900">{workOrder.woNumber}</h1>
                  <span className={`px-3 py-1 text-xs font-semibold rounded-full border ${statusColors[workOrder.status]}`}>
                    {(workOrder.status ?? '').replace('_', ' ').toUpperCase()}
                  </span>
                  <span className={`px-3 py-1 text-xs font-semibold rounded-full ${priorityColors[workOrder.priority]}`}>
                    {workOrder.priority} Priority
                  </span>
                </div>
                <h2 className="text-xl font-semibold text-gray-900 mb-1">{workOrder.productName}</h2>
                <p className="text-sm text-gray-600">{workOrder.productDescription}</p>
                <div className="flex items-center space-x-4 mt-3">
                  <span className="text-sm text-gray-600">
                    <span className="font-medium">Product Code:</span> {workOrder.productCode}
                  </span>
                  <span className="text-sm text-gray-600">
                    <span className="font-medium">Drawing:</span> {workOrder.drawingNumber}
                  </span>
                  <span className="text-sm text-gray-600">
                    <span className="font-medium">Rev:</span> {workOrder.revision}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={() => router.push(`/production/work-orders/edit/${workOrderId}`)}
                className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Edit className="h-4 w-4" />
                <span>Edit</span>
              </button>
              <button
                onClick={handleRecordProgress}
                className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
              >
                <PlayCircle className="h-4 w-4" />
                <span>Record Progress</span>
              </button>
              {row && (
                <WorkOrderActions
                  workOrder={row}
                  size="md"
                  onChanged={(action) => {
                    if (action === 'delete') router.push('/production/work-orders');
                    else setReloadKey((k) => k + 1);
                  }}
                />
              )}
              <div className="relative">
                <button
                  onClick={() => setShowMoreMenu(!showMoreMenu)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
                >
                  <MoreVertical className="h-5 w-5 text-gray-600" />
                  <span className="text-gray-700">More</span>
                </button>
                {showMoreMenu && (
                  <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 py-1 z-10">
                    <button
                      onClick={() => handleMoreAction('print')}
                      className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                    >
                      <Printer className="h-4 w-4" />
                      Print Work Order
                    </button>
                    <button
                      onClick={() => handleMoreAction('download')}
                      className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                    >
                      <Download className="h-4 w-4" />
                      Download PDF
                    </button>
                    <button
                      onClick={() => handleMoreAction('share')}
                      className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                    >
                      <Share2 className="h-4 w-4" />
                      Share
                    </button>
                    <div className="border-t border-gray-200 my-1"></div>
                    <button
                      onClick={() => handleMoreAction('duplicate')}
                      className="w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2"
                    >
                      <FileText className="h-4 w-4" />
                      Duplicate
                    </button>
                    <button
                      onClick={() => handleMoreAction('archive')}
                      className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 flex items-center gap-2"
                    >
                      <XCircle className="h-4 w-4" />
                      Archive
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Progress Tracker */}
          <div className="mb-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-gray-700">Production Progress</span>
              <span className="text-sm font-bold text-gray-900">{workOrder.completionPercentage}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div
                className="bg-gradient-to-r from-green-500 to-green-600 h-3 rounded-full transition-all"
                style={{ width: `${workOrder.completionPercentage}%` }}
              />
            </div>
          </div>

          {/* Status Flow */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-2">
              <div className="h-10 w-10 bg-green-500 rounded-full flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5 text-white" />
              </div>
              <span className="text-xs font-medium text-gray-900">Draft</span>
            </div>
            <div className="h-1 flex-1 bg-green-500 mx-2"></div>

            <div className="flex items-center space-x-2">
              <div className="h-10 w-10 bg-green-500 rounded-full flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5 text-white" />
              </div>
              <span className="text-xs font-medium text-gray-900">Released</span>
            </div>
            <div className="h-1 flex-1 bg-green-500 mx-2"></div>

            <div className="flex items-center space-x-2">
              <div className="h-10 w-10 bg-green-500 rounded-full flex items-center justify-center">
                <CheckCircle2 className="h-5 w-5 text-white" />
              </div>
              <span className="text-xs font-medium text-gray-900">Material Issued</span>
            </div>
            <div className="h-1 flex-1 bg-yellow-500 mx-2"></div>

            <div className="flex items-center space-x-2">
              <div className="h-10 w-10 bg-yellow-500 rounded-full flex items-center justify-center animate-pulse">
                <Activity className="h-5 w-5 text-white" />
              </div>
              <span className="text-xs font-medium text-yellow-700">In Progress</span>
            </div>
            <div className="h-1 flex-1 bg-gray-300 mx-2"></div>

            <div className="flex items-center space-x-2">
              <div className="h-10 w-10 bg-gray-300 rounded-full flex items-center justify-center">
                <CheckCircle className="h-5 w-5 text-gray-500" />
              </div>
              <span className="text-xs font-medium text-gray-500">QC</span>
            </div>
            <div className="h-1 flex-1 bg-gray-300 mx-2"></div>

            <div className="flex items-center space-x-2">
              <div className="h-10 w-10 bg-gray-300 rounded-full flex items-center justify-center">
                <CheckCircle className="h-5 w-5 text-gray-500" />
              </div>
              <span className="text-xs font-medium text-gray-500">Completed</span>
            </div>
            <div className="h-1 flex-1 bg-gray-300 mx-2"></div>

            <div className="flex items-center space-x-2">
              <div className="h-10 w-10 bg-gray-300 rounded-full flex items-center justify-center">
                <StopCircle className="h-5 w-5 text-gray-500" />
              </div>
              <span className="text-xs font-medium text-gray-500">Closed</span>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-3 border border-blue-200">
              <div className="flex items-center space-x-2 mb-2">
                <Target className="h-5 w-5 text-blue-600" />
                <p className="text-xs font-medium text-blue-600 uppercase">Planned Qty</p>
              </div>
              <p className="text-2xl font-bold text-blue-900">{workOrder.plannedQty} {workOrder.uom}</p>
            </div>

            <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-3 border border-green-200">
              <div className="flex items-center space-x-2 mb-2">
                <CheckCircle className="h-5 w-5 text-green-600" />
                <p className="text-xs font-medium text-green-600 uppercase">Completed Qty</p>
              </div>
              <p className="text-2xl font-bold text-green-900">{workOrder.completedQty} {workOrder.uom}</p>
              <p className="text-xs text-green-600 mt-1">Rejected: {workOrder.rejectedQty}, Rework: {workOrder.reworkQty}</p>
            </div>

            <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-3 border border-purple-200">
              <div className="flex items-center space-x-2 mb-2">
                <PieChart className="h-5 w-5 text-purple-600" />
                <p className="text-xs font-medium text-purple-600 uppercase">Completion %</p>
              </div>
              <p className="text-2xl font-bold text-purple-900">{workOrder.completionPercentage}%</p>
              <p className="text-xs text-purple-600 mt-1">{workOrder.plannedQty - workOrder.completedQty} {workOrder.uom} remaining</p>
            </div>

            <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-3 border border-orange-200">
              <div className="flex items-center space-x-2 mb-2">
                <Clock className="h-5 w-5 text-orange-600" />
                <p className="text-xs font-medium text-orange-600 uppercase">Duration</p>
              </div>
              <p className="text-2xl font-bold text-orange-900">{workOrder.actualDuration} days</p>
              <p className="text-xs text-orange-600 mt-1">Planned: {workOrder.plannedDuration} days</p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-3">
        <div className="border-b border-gray-200 bg-white rounded-t-lg">
          <nav className="flex space-x-8 px-6">
            {tabs.map((tab) => {
              const TabIcon = tab.icon;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center space-x-2 py-4 px-1 border-b-2 font-medium text-sm transition-colors ${
                    activeTab === tab.id
                      ? 'border-orange-600 text-orange-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                  }`}
                >
                  <TabIcon className="h-5 w-5" />
                  <span>{tab.name}</span>
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Tab Content */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        {/* Overview Tab */}
        {activeTab === 'overview' && (
          <div className="space-y-3">
            <h2 className="text-2xl font-bold text-gray-900 mb-3">Work Order Overview</h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Product Details */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <Package className="h-5 w-5 mr-2 text-orange-600" />
                  Product Details
                </h3>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Product Code</p>
                    <p className="text-sm font-semibold text-gray-900">{workOrder.productCode}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Product Name</p>
                    <p className="text-sm text-gray-900 text-right">{workOrder.productName}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 uppercase mb-1">Description</p>
                    <p className="text-sm text-gray-900">{workOrder.productDescription}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Drawing Number</p>
                    <p className="text-sm font-semibold text-gray-900">{workOrder.drawingNumber}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Revision</p>
                    <span className="px-2 py-1 text-xs font-semibold rounded bg-blue-100 text-blue-700">{workOrder.revision}</span>
                  </div>
                </div>
              </div>

              {/* Order Details */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <ShoppingCart className="h-5 w-5 mr-2 text-orange-600" />
                  Order Details
                </h3>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Sales Order Reference</p>
                    <p className="text-sm font-semibold text-blue-600 hover:underline cursor-pointer">{workOrder.salesOrderRef}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Customer Name</p>
                    <p className="text-sm text-gray-900">{workOrder.customerName}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Due Date</p>
                    <p className="text-sm font-semibold text-gray-900">{workOrder.dueDate}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Priority</p>
                    <span className={`px-3 py-1 text-xs font-semibold rounded-full ${priorityColors[workOrder.priority]}`}>
                      {workOrder.priority}
                    </span>
                  </div>
                </div>
              </div>

              {/* Planned Dates */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <Calendar className="h-5 w-5 mr-2 text-orange-600" />
                  Planned Dates
                </h3>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Start Date</p>
                    <p className="text-sm text-gray-900">{workOrder.plannedStartDate}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">End Date</p>
                    <p className="text-sm text-gray-900">{workOrder.plannedEndDate}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Duration</p>
                    <p className="text-sm font-semibold text-gray-900">{workOrder.plannedDuration} days</p>
                  </div>
                </div>
              </div>

              {/* Actual Dates */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <Clock className="h-5 w-5 mr-2 text-orange-600" />
                  Actual Dates
                </h3>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Actual Start</p>
                    <p className="text-sm text-gray-900">{workOrder.actualStartDate || 'Not started'}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Actual End</p>
                    <p className="text-sm text-gray-900">{workOrder.actualEndDate || 'In progress'}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Actual Duration</p>
                    <p className="text-sm font-semibold text-gray-900">{workOrder.actualDuration} days</p>
                  </div>
                </div>
              </div>

              {/* Work Center */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <Factory className="h-5 w-5 mr-2 text-orange-600" />
                  Work Centers
                </h3>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Primary Work Center</p>
                    <p className="text-sm font-semibold text-gray-900">{workOrder.workCenter}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-gray-500 uppercase mb-2">Secondary Work Centers</p>
                    <div className="flex flex-wrap gap-2">
                      {(workOrder.secondaryWorkCenters ?? []).map((wc, index) => (
                        <span key={index} className="px-2 py-1 text-xs font-semibold rounded bg-blue-100 text-blue-700">
                          {wc}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Shift & Personnel */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <Users className="h-5 w-5 mr-2 text-orange-600" />
                  Shift & Personnel
                </h3>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Shift</p>
                    <p className="text-sm text-gray-900">{workOrder.shift}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Supervisor</p>
                    <p className="text-sm font-semibold text-gray-900">{workOrder.supervisor}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Foreman</p>
                    <p className="text-sm font-semibold text-gray-900">{workOrder.foreman}</p>
                  </div>
                </div>
              </div>

              {/* BOM & Routing */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <FileText className="h-5 w-5 mr-2 text-orange-600" />
                  BOM & Routing
                </h3>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">BOM Reference</p>
                    <p className="text-sm font-semibold text-blue-600 hover:underline cursor-pointer">{workOrder.bomRef}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Routing Reference</p>
                    <p className="text-sm font-semibold text-blue-600 hover:underline cursor-pointer">{workOrder.routingRef}</p>
                  </div>
                </div>
              </div>

              {/* Cost Tracking */}
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <IndianRupee className="h-5 w-5 mr-2 text-orange-600" />
                  Cost Tracking
                </h3>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Material Cost</p>
                    <p className="text-sm text-gray-900">{formatCurrency(workOrder.materialCost)}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Labor Cost</p>
                    <p className="text-sm text-gray-900">{formatCurrency(workOrder.laborCost)}</p>
                  </div>
                  <div className="flex justify-between">
                    <p className="text-xs font-medium text-gray-500 uppercase">Overhead Cost</p>
                    <p className="text-sm text-gray-900">{formatCurrency(workOrder.overheadCost)}</p>
                  </div>
                  <div className="border-t border-gray-200 pt-2 flex justify-between">
                    <p className="text-sm font-bold text-gray-900 uppercase">Total Cost</p>
                    <p className="text-lg font-bold text-gray-900">{formatCurrency(workOrder.totalCost)}</p>
                  </div>
                </div>
              </div>

              {/* Special Instructions */}
              <div className="lg:col-span-2 border border-gray-200 rounded-lg p-3">
                <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <AlertCircle className="h-5 w-5 mr-2 text-yellow-600" />
                  Special Instructions
                </h3>
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                  <p className="text-sm text-gray-700">{workOrder.specialInstructions}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Materials & Operations Tab */}
        {activeTab === 'materials' && (
          <div className="space-y-3">
            <h2 className="text-2xl font-bold text-gray-900 mb-3">Materials & Operations</h2>

            {/* Materials Required */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xl font-bold text-gray-900">Materials Required</h3>
                <span className="text-sm text-gray-600">{materials.length} items</span>
              </div>

              {/* Material Shortage Alert */}
              {materials.some(m => m.stockStatus === 'shortage' || m.stockStatus === 'critical') && (
                <div className="mb-2 bg-orange-50 border-l-4 border-orange-500 p-3">
                  <div className="flex">
                    <AlertTriangle className="h-5 w-5 text-orange-600" />
                    <div className="ml-3">
                      <p className="text-sm font-medium text-orange-800">Material Shortage Alert</p>
                      <p className="text-xs text-orange-700 mt-1">
                        {materials.filter(m => m.stockStatus === 'shortage' || m.stockStatus === 'critical').length} items have stock shortage. Action required.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50">
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Item Code</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Required</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Issued</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Consumed</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Variance</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Stock Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {materials.map((material, index) => (
                      <tr key={material.id} className={`border-b border-gray-200 hover:bg-gray-50 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                        <td className="px-4 py-4 text-sm font-medium text-gray-900">{material.itemCode}</td>
                        <td className="px-4 py-4 text-sm text-gray-900">{material.description}</td>
                        <td className="px-4 py-4 text-sm text-center text-gray-900">
                          {material.requiredQty} {material.uom}
                        </td>
                        <td className="px-4 py-4 text-sm text-center text-gray-900">
                          {material.issuedQty} {material.uom}
                        </td>
                        <td className="px-4 py-4 text-sm text-center text-gray-900">
                          {material.consumedQty} {material.uom}
                        </td>
                        <td className="px-4 py-4 text-sm text-center">
                          <span className={material.variance > 0 ? 'text-orange-600 font-semibold' : 'text-gray-900'}>
                            {material.variance > 0 ? '+' : ''}{material.variance} {material.uom}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-center">
                          <div className="flex flex-col items-center">
                            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium ${stockStatusColors[material.stockStatus]}`}>
                              {(material.stockStatus ?? '').toUpperCase()}
                            </span>
                            <span className="text-xs text-gray-600 mt-1">{material.stockAvailable} {material.uom} in stock</span>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Operations */}
            <div className="mt-8">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xl font-bold text-gray-900">Operations / Routing</h3>
                <span className="text-sm text-gray-600">{operations.length} operations</span>
              </div>

              <div className="space-y-2">
                {operations.map((operation, index) => (
                  <div key={operation.id} className="border border-gray-200 rounded-lg p-3 hover:shadow-md transition-shadow">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center space-x-3">
                        <div className="h-10 w-10 bg-blue-100 rounded-full flex items-center justify-center">
                          <span className="text-sm font-bold text-blue-700">{operation.sequence}</span>
                        </div>
                        <div>
                          <h4 className="text-lg font-bold text-gray-900">{operation.operationName}</h4>
                          <p className="text-sm text-gray-600">{operation.workCenter}</p>
                        </div>
                      </div>
                      <span className={`px-3 py-1 text-xs font-semibold rounded-full ${operationStatusColors[operation.status]}`}>
                        {(operation.status ?? '').replace('_', ' ').toUpperCase()}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-3">
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase">Setup Time</p>
                        <p className="text-sm font-semibold text-gray-900">{operation.setupTime} min</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase">Run Time (planned qty)</p>
                        <p className="text-sm font-semibold text-gray-900">{operation.runTime} min</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase">Planned Time</p>
                        <p className="text-sm text-gray-900">{operation.plannedStart}</p>
                      </div>
                      <div>
                        <p className="text-xs font-medium text-gray-500 uppercase">Time Booked</p>
                        <p className="text-sm text-gray-900">{operation.actualStart || 'Not started'}</p>
                      </div>
                    </div>

                    <div className="mb-3">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-medium text-gray-500">Operation Progress</span>
                        <span className="text-xs font-bold text-gray-900">{operation.completionPercentage}%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full transition-all ${
                            operation.status === 'completed' ? 'bg-green-500' :
                            operation.status === 'in_progress' ? 'bg-yellow-500' :
                            'bg-gray-400'
                          }`}
                          style={{ width: `${operation.completionPercentage}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center space-x-2">
                        <User className="h-4 w-4 text-gray-500" />
                        <span className="text-gray-700">Operator: <span className="font-medium">{operation.operator}</span></span>
                      </div>
                      {operation.status === 'completed' && operation.actualEnd && (
                        <span className="text-green-600 font-medium flex items-center">
                          <CheckCircle className="h-4 w-4 mr-1" />
                          Completed on {operation.actualEnd}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Progress Tracking Tab */}
        {activeTab === 'progress' && (
          <div className="space-y-3">
            <h2 className="text-2xl font-bold text-gray-900 mb-3">Progress Tracking</h2>

            {/* OEE Metrics */}
            <div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">OEE (Overall Equipment Effectiveness)</h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-3 border border-green-200">
                  <div className="flex items-center space-x-2 mb-2">
                    <Gauge className="h-5 w-5 text-green-600" />
                    <p className="text-xs font-medium text-green-600 uppercase">OEE</p>
                  </div>
                  <p className="text-3xl font-bold text-green-900">{oeeMetrics.oee}%</p>
                  <p className="text-xs text-green-600 mt-1">World Class: 85%+</p>
                </div>

                <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-3 border border-blue-200">
                  <div className="flex items-center space-x-2 mb-2">
                    <Zap className="h-5 w-5 text-blue-600" />
                    <p className="text-xs font-medium text-blue-600 uppercase">Availability</p>
                  </div>
                  <p className="text-3xl font-bold text-blue-900">{oeeMetrics.availability}%</p>
                  <p className="text-xs text-blue-600 mt-1">Operating time / Planned time</p>
                </div>

                <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-3 border border-purple-200">
                  <div className="flex items-center space-x-2 mb-2">
                    <TrendingUp className="h-5 w-5 text-purple-600" />
                    <p className="text-xs font-medium text-purple-600 uppercase">Performance</p>
                  </div>
                  <p className="text-3xl font-bold text-purple-900">{oeeMetrics.performance}%</p>
                  <p className="text-xs text-purple-600 mt-1">Actual output / Planned output</p>
                </div>

                <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-3 border border-orange-200">
                  <div className="flex items-center space-x-2 mb-2">
                    <CheckCircle className="h-5 w-5 text-orange-600" />
                    <p className="text-xs font-medium text-orange-600 uppercase">Quality</p>
                  </div>
                  <p className="text-3xl font-bold text-orange-900">{oeeMetrics.quality}%</p>
                  <p className="text-xs text-orange-600 mt-1">Good units / Total units</p>
                </div>
              </div>
            </div>

            {/* Production Timeline */}
            <div className="mt-8">
              <h3 className="text-xl font-bold text-gray-900 mb-2">Quantity Produced per Shift</h3>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50">
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Shift</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Produced</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Rejected</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Scrap</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Operator</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {progressTracking.map((record, index) => (
                      <tr key={record.id} className={`border-b border-gray-200 hover:bg-gray-50 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                        <td className="px-4 py-4 text-sm text-gray-900">{record.date}</td>
                        <td className="px-4 py-4">
                          <span className="px-2 py-1 text-xs font-semibold rounded bg-blue-100 text-blue-700">
                            {record.shift}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-sm text-center font-semibold text-green-600">
                          {record.quantityProduced} Pcs
                        </td>
                        <td className="px-4 py-4 text-sm text-center">
                          {record.quantityRejected > 0 ? (
                            <span className="font-semibold text-red-600">{record.quantityRejected} Pcs</span>
                          ) : (
                            <span className="text-gray-400">0</span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-sm text-center">
                          {record.quantityRework > 0 ? (
                            <span className="font-semibold text-orange-600">{record.quantityRework} Pcs</span>
                          ) : (
                            <span className="text-gray-400">0</span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-900">{record.operator}</td>
                        <td className="px-4 py-4 text-sm text-gray-600">{record.remarks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Downtime Log */}
            <div className="mt-8">
              <h3 className="text-xl font-bold text-gray-900 mb-2">Downtime Log</h3>
              <div className="space-y-2">
                {downtimeRecords.map((record) => (
                  <div key={record.id} className="border border-gray-200 rounded-lg p-3 bg-red-50">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center space-x-3">
                        <AlertCircle className="h-6 w-6 text-red-600" />
                        <div>
                          <div className="flex items-center space-x-2">
                            <span className={`px-2 py-1 text-xs font-semibold rounded ${downtimeReasonColors[record.reason]}`}>
                              {(record.reason ?? '').replace('_', ' ').toUpperCase()}
                            </span>
                            <span className="text-sm font-semibold text-gray-900">{record.date} - {record.shift}</span>
                          </div>
                          <p className="text-sm text-gray-900 mt-1">{record.description}</p>
                        </div>
                      </div>
                      <span className="text-sm font-bold text-red-600">{record.duration} min</span>
                    </div>
                    <div className="bg-green-50 border border-green-200 rounded p-3 mt-3">
                      <p className="text-xs font-medium text-green-800 uppercase mb-1">Action Taken</p>
                      <p className="text-sm text-gray-700">{record.actionTaken}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Labor & Machine Hours (from production entries and downtime) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-8">
              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <Users className="h-5 w-5 mr-2 text-orange-600" />
                  Labor Hours
                </h3>
                <div className="space-y-3">
                  {[
                    ['Planned (routing, full quantity)', `${exec?.labor?.plannedHours ?? 0} hrs`],
                    ['Earned (routing, quantity produced)', `${exec?.labor?.earnedHours ?? 0} hrs`],
                    ['Booked on production entries', `${exec?.labor?.actualHours ?? 0} hrs`],
                    ['Efficiency', exec?.labor?.efficiency == null ? '—' : `${exec.labor.efficiency}%`],
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between">
                      <p className="text-sm text-gray-600">{label}</p>
                      <p className="text-sm font-semibold text-gray-900">{value}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border border-gray-200 rounded-lg p-3">
                <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <Settings className="h-5 w-5 mr-2 text-orange-600" />
                  Machine Hours
                </h3>
                <div className="space-y-3">
                  {[
                    ['Operating (production entries)', `${exec?.machine?.operatingHours ?? 0} hrs`],
                    ['Downtime', `${exec?.machine?.downtimeHours ?? 0} hrs`],
                    ['Utilization', exec?.machine?.utilization == null ? '—' : `${exec.machine.utilization}%`],
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between">
                      <p className="text-sm text-gray-600">{label}</p>
                      <p className="text-sm font-semibold text-gray-900">{value}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Quality & Inspection Tab */}
        {activeTab === 'quality' && (
          <div className="space-y-3">
            <h2 className="text-2xl font-bold text-gray-900 mb-3">Quality & Inspection</h2>

            {/* In-Process Inspection */}
            <div>
              <h3 className="text-xl font-bold text-gray-900 mb-2">In-Process Inspection Records</h3>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200 bg-gray-50">
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Inspector</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Inspection</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Parameters</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Quantity</th>
                      <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Result</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {qualityRecords.map((record, index) => (
                      <tr key={record.id} className={`border-b border-gray-200 hover:bg-gray-50 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'}`}>
                        <td className="px-4 py-4">
                          <span className="px-2 py-1 text-xs font-semibold rounded bg-purple-100 text-purple-700">
                            {(record.inspectionType ?? '').replace('_', ' ').toUpperCase()}
                          </span>
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-900">{record.date}</td>
                        <td className="px-4 py-4 text-sm text-gray-900">{record.inspector}</td>
                        <td className="px-4 py-4 text-sm font-medium text-gray-900">{record.parameter}</td>
                        <td className="px-4 py-4 text-sm text-gray-600">{record.specification}</td>
                        <td className="px-4 py-4 text-sm text-gray-900">{record.actualValue}</td>
                        <td className="px-4 py-4 text-center">
                          {record.result === 'pass' ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                              <CheckCircle className="h-3 w-3 mr-1" />
                              PASS
                            </span>
                          ) : record.result === 'fail' ? (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-red-100 text-red-700">
                              <XCircle className="h-3 w-3 mr-1" />
                              FAIL
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-gray-100 text-gray-700">
                              {String(record.result || 'Pending').toUpperCase()}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4 text-sm text-gray-600">{record.remarks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Rejection Details */}
            <div className="mt-8">
              <h3 className="text-xl font-bold text-gray-900 mb-2">Rejection Details</h3>
              <div className="space-y-2">
                {rejectionDetails.map((rejection) => (
                  <div key={rejection.id} className="border border-red-200 rounded-lg p-3 bg-red-50">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-start space-x-3">
                        <XCircle className="h-6 w-6 text-red-600 mt-1" />
                        <div>
                          <div className="flex items-center space-x-2 mb-2">
                            <span className="text-sm font-bold text-gray-900">{rejection.date}</span>
                            <span className="text-sm font-bold text-red-600">{rejection.quantity} Pcs Rejected</span>
                          </div>
                          <p className="text-sm text-gray-900 mb-2">{rejection.reason}</p>
                          <div className="flex items-center space-x-3">
                            <span className={`px-2 py-1 text-xs font-semibold rounded ${
                              rejection.disposition === 'rework' ? 'bg-orange-100 text-orange-700' :
                              rejection.disposition === 'scrap' ? 'bg-red-100 text-red-700' :
                              rejection.disposition === 'use_as_is' ? 'bg-green-100 text-green-700' :
                              'bg-gray-100 text-gray-700'
                            }`}>
                              Disposition: {(rejection.disposition ?? '').replace(/_/g, ' ').toUpperCase()}
                            </span>
                            <span className="text-xs text-gray-600">
                              Approved by: <span className="font-medium">{rejection.approvedBy}</span>
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quality Summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-8">
              <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-3 border border-green-200">
                <div className="flex items-center space-x-2 mb-2">
                  <CheckCircle className="h-5 w-5 text-green-600" />
                  <p className="text-xs font-medium text-green-600 uppercase">Passed Units</p>
                </div>
                <p className="text-3xl font-bold text-green-900">47 Pcs</p>
                <p className="text-xs text-green-600 mt-1">94% Pass Rate</p>
              </div>

              <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-lg p-3 border border-red-200">
                <div className="flex items-center space-x-2 mb-2">
                  <XCircle className="h-5 w-5 text-red-600" />
                  <p className="text-xs font-medium text-red-600 uppercase">Rejected Units</p>
                </div>
                <p className="text-3xl font-bold text-red-900">2 Pcs</p>
                <p className="text-xs text-red-600 mt-1">4% Rejection Rate</p>
              </div>

              <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-3 border border-orange-200">
                <div className="flex items-center space-x-2 mb-2">
                  <Wrench className="h-5 w-5 text-orange-600" />
                  <p className="text-xs font-medium text-orange-600 uppercase">Rework Units</p>
                </div>
                <p className="text-3xl font-bold text-orange-900">1 Pcs</p>
                <p className="text-xs text-orange-600 mt-1">2% Rework Rate</p>
              </div>
            </div>

            {/* QC Approval Status */}
            <div className="mt-8 border border-gray-200 rounded-lg p-3">
              <h3 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                <FileCheck className="h-5 w-5 mr-2 text-orange-600" />
                QC Approval Status
              </h3>
              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                <div className="flex items-center space-x-3">
                  <Clock className="h-6 w-6 text-yellow-600" />
                  <div>
                    <p className="text-sm font-bold text-gray-900">Final QC Pending</p>
                    <p className="text-sm text-gray-700 mt-1">
                      Final quality inspection scheduled for 2025-10-18. In-process inspections completed and passed.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Activity Timeline */}
      <div className="mt-6 bg-white rounded-lg border border-gray-200 p-3">
        <h2 className="text-xl font-bold text-gray-900 mb-3 flex items-center">
          <Activity className="h-5 w-5 mr-2 text-orange-600" />
          Activity Timeline
        </h2>
        <div className="space-y-2">
          {activityLog.map((activity, index) => {
            const isLast = index === activityLog.length - 1;
            return (
              <div key={activity.id} className="relative">
                {!isLast && (
                  <div className="absolute left-3 top-8 bottom-0 w-0.5 bg-gray-300"></div>
                )}
                <div className="flex items-start space-x-4">
                  <div className="h-6 w-6 rounded-full bg-blue-100 flex items-center justify-center border-2 border-blue-500 flex-shrink-0">
                    <div className="h-2 w-2 rounded-full bg-blue-500"></div>
                  </div>
                  <div className="flex-1 bg-gray-50 rounded-lg p-3 border border-gray-200">
                    <div className="flex items-start justify-between mb-1">
                      <h4 className="text-sm font-bold text-gray-900">{activity.action}</h4>
                      <span className="text-xs text-gray-500">
                        {activity.date} {activity.time}
                      </span>
                    </div>
                    <p className="text-sm text-gray-700">{activity.details}</p>
                    <p className="text-xs text-gray-500 mt-1">by {activity.performedBy}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Document Attachments */}
      <div className="mt-6 bg-white rounded-lg border border-gray-200 p-3">
        <h2 className="text-xl font-bold text-gray-900 mb-2 flex items-center">
          <FileText className="h-5 w-5 mr-2 text-orange-600" />
          Document Attachments
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div className="flex items-center space-x-3 p-3 bg-gray-50 rounded border border-gray-200 hover:bg-gray-100 cursor-pointer">
            <FileText className="h-8 w-8 text-blue-600" />
            <div>
              <p className="text-sm font-medium text-gray-900">Product Drawing</p>
              <p className="text-xs text-gray-600">DRG-MKC-001-Rev3.pdf</p>
            </div>
          </div>
          <div className="flex items-center space-x-3 p-3 bg-gray-50 rounded border border-gray-200 hover:bg-gray-100 cursor-pointer">
            <FileText className="h-8 w-8 text-green-600" />
            <div>
              <p className="text-sm font-medium text-gray-900">BOM Document</p>
              <p className="text-xs text-gray-600">BOM-MKC-CAB-001.xlsx</p>
            </div>
          </div>
          <div className="flex items-center space-x-3 p-3 bg-gray-50 rounded border border-gray-200 hover:bg-gray-100 cursor-pointer">
            <FileText className="h-8 w-8 text-purple-600" />
            <div>
              <p className="text-sm font-medium text-gray-900">Inspection Report</p>
              <p className="text-xs text-gray-600">QC-Report-2025-143.pdf</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
