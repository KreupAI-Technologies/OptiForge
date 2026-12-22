'use client';

import React, { useState, useEffect } from 'react';
import { RunMRPModal, ExportMPSModal, AdjustPlanModal } from '@/components/production/MPSModals';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { exportToCsv } from '@/lib/export';
import { ProductionPlanningWiring } from '@/services/production/production-planning-wiring.service';
import RecordFormModal from '../settings/_components/RecordFormModal';
import { describeRun, runMrp } from '../mrp/_lib/run-mrp';
import {
  Calendar,
  TrendingUp,
  Package,
  AlertTriangle,
  CheckCircle,
  Clock,
  Factory,
  BarChart3,
  Download,
  Play,
  Lock,
  Unlock,
  RefreshCw,
  Filter,
  Settings,
  Plus,
  Edit,
  Eye,
  ArrowRight,
  DollarSign,
  Users,
  Zap,
  Target,
  Activity,
  PieChart,
  LineChart,
  ShoppingCart,
  Layers,
  Box,
  TrendingDown,
  AlertCircle,
  Info,
  ChevronRight,
  ChevronDown,
  Save,
  FileText,
  Send,
  Copy,
  Trash2,
} from 'lucide-react';
import { localDay } from '@/lib/local-day';

// TypeScript Interfaces
interface MPSPeriod {
  periodNumber: number;
  startDate: string;
  endDate: string;
  beginningInventory: number;
  grossRequirements: number;
  scheduledReceipts: number;
  projectedAvailable: number;
  netRequirements: number;
  plannedOrderReleases: number;
  availableToPromise: number;
  demandBreakdown: {
    forecast: number;
    firmOrders: number;
    safetyStock: number;
  };
}

interface MPSProduct {
  id: string;
  /** Master schedule the row belongs to, and its item id. */
  scheduleId?: string;
  itemId?: string;
  productCode: string;
  productName: string;
  family: string;
  planningStrategy: 'MTS' | 'MTO' | 'ATO';
  abcClass: 'A' | 'B' | 'C';
  uom: string;
  leadTime: number;
  lotSize: number;
  safetyStock: number;
  currentInventory: number;
  periods: MPSPeriod[];
  totalDemand: number;
  totalPlanned: number;
  status: 'ok' | 'warning' | 'critical';
}

interface WorkCenterCapacity {
  id?: string;
  workCenter: string;
  availableHours: number;
  requiredHours: number;
  utilization: number;
  status: 'ok' | 'tight' | 'overload';
}

interface PlanVariance {
  period: string;
  planned: number;
  actual: number;
  variance: number;
  variancePercent: number;
}

interface Scenario {
  id: string;
  name: string;
  description: string;
  demandAdjustment: number;
  capacityAdjustment: number;
  impact: {
    inventoryChange: number;
    atpChange: number;
    utilizationChange: number;
  };
  createdDate: string;
}

interface DemandSource {
  type: 'forecast' | 'order' | 'safety-stock';
  source: string;
  quantity: number;
  date: string;
  status: string;
}

const ProductionPlanningPage = () => {
  // State Management
  const [viewMode, setViewMode] = useState<'weekly' | 'monthly'>('weekly');
  const [dateRange, setDateRange] = useState(() => {
    const today = new Date();
    return { start: localDay(today), end: localDay(new Date(today.getFullYear(), today.getMonth() + 3, 0)) };
  });
  const [selectedProduct, setSelectedProduct] = useState<string | null>(null);
  const [showScenario, setShowScenario] = useState(false);
  const [planFrozen, setPlanFrozen] = useState(false);
  const [activeTab, setActiveTab] = useState<'schedule' | 'capacity' | 'variance' | 'scenarios'>('schedule');
  const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
  const [filterFamily, setFilterFamily] = useState<string>('all');
  const [filterStrategy, setFilterStrategy] = useState<string>('all');
  const [filterClass, setFilterClass] = useState<string>('all');
  const [showSettings, setShowSettings] = useState(false);
  const [scenarioName, setScenarioName] = useState('');
  const [demandAdjustment, setDemandAdjustment] = useState(0);
  const [capacityAdjustment, setCapacityAdjustment] = useState(0);

  // Modal states
  const [isRunMRPModalOpen, setIsRunMRPModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isAdjustPlanModalOpen, setIsAdjustPlanModalOpen] = useState(false);
  const [selectedProductForAdjust, setSelectedProductForAdjust] = useState<any | null>(null);

  // Master Production Schedule (live data)
  const [mpsData, setMpsData] = useState<MPSProduct[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Each master schedule holds items with a weekly schedule; one row per item.
  const mapSchedules = (raw: any[]): MPSProduct[] =>
    (raw || []).flatMap((sch: any) =>
      (Array.isArray(sch?.scheduleItems) ? sch.scheduleItems : []).map((it: any) => {
        const weeks: any[] = Array.isArray(it?.weeklySchedule) ? it.weeklySchedule : [];
        const periods: MPSPeriod[] = weeks.map((w: any, pIdx: number) => {
          const start = w?.weekStart ? String(w.weekStart).slice(0, 10) : '';
          const end = start ? new Date(new Date(start).getTime() + 6 * 86400000).toISOString().slice(0, 10) : '';
          const gross = Number(w?.grossRequirements ?? 0);
          const receipts = Number(w?.scheduledReceipts ?? 0);
          const projected = Number(w?.projectedAvailable ?? 0);
          return {
            periodNumber: Number(w?.week ?? pIdx + 1),
            startDate: start,
            endDate: end,
            beginningInventory: projected + gross - receipts - Number(w?.plannedOrderReceipt ?? 0),
            grossRequirements: gross,
            scheduledReceipts: receipts,
            projectedAvailable: projected,
            netRequirements: Number(w?.netRequirements ?? 0),
            plannedOrderReleases: Number(w?.plannedOrderRelease ?? w?.mpsQuantity ?? 0),
            availableToPromise: Number(w?.availableToPromise ?? 0),
            demandBreakdown: { forecast: 0, firmOrders: gross, safetyStock: 0 },
          };
        });
        const anyNegative = periods.some((p) => p.projectedAvailable < 0);
        const anyNegativeAtp = periods.some((p) => p.availableToPromise < 0);
        return {
          id: `${sch.id}:${it?.itemId ?? it?.itemCode}`,
          scheduleId: String(sch.id),
          itemId: it?.itemId ? String(it.itemId) : undefined,
          productCode: String(it?.itemCode ?? ''),
          productName: String(it?.itemName ?? ''),
          family: String(sch?.name ?? sch?.scheduleNumber ?? ''),
          planningStrategy: 'MTS' as MPSProduct['planningStrategy'],
          abcClass: 'C' as MPSProduct['abcClass'],
          uom: String(it?.uom ?? ''),
          leadTime: 0,
          lotSize: 0,
          safetyStock: 0,
          currentInventory: periods[0]?.beginningInventory ?? 0,
          periods,
          totalDemand: periods.reduce((sum, p) => sum + (Number(p.grossRequirements) || 0), 0),
          totalPlanned: Number(it?.totalMpsQuantity ?? periods.reduce((sum, p) => sum + (Number(p.plannedOrderReleases) || 0), 0)),
          status: (anyNegative ? 'critical' : anyNegativeAtp ? 'warning' : 'ok') as MPSProduct['status'],
        };
      }),
    );
  const [rawSchedules, setRawSchedules] = useState<any[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true); setLoadError(null);
      try {
        const [raw, plans, workOrders] = await Promise.all([
          ProductionOrphanService.getMasterSchedules() as Promise<any[]>,
          ProductionOrphanService.getCapacityPlans().catch(() => []) as Promise<any[]>,
          ProductionOrphanService.getWorkOrders().catch(() => []) as Promise<any[]>,
        ]);
        if (cancelled) return;
        const schedules = Array.isArray(raw) ? raw : [];
        setRawSchedules(schedules);
        setMpsData(mapSchedules(schedules));
        const open = schedules.filter((sch) => sch?.status !== 'closed');
        setPlanFrozen(open.length > 0 && open.every((sch) => sch?.status === 'frozen'));
        setCapacityData(mapCapacity(Array.isArray(plans) ? plans : []));
        setVarianceData(mapVariance(Array.isArray(workOrders) ? workOrders : []));
      } catch (err) {
        if (!cancelled) { setLoadError(err instanceof Error ? err.message : 'Failed to load'); setMpsData([]); }
      } finally { if (!cancelled) setIsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [reloadKey]);

  // Rough-cut capacity from production/capacity-plans.
  const mapCapacity = (plans: any[]): WorkCenterCapacity[] =>
    plans.map((p: any) => {
      const available = Number(p?.availableCapacity ?? 0);
      const required = Number(p?.requiredCapacity ?? 0);
      const util = Number(p?.utilizationPercentage ?? (available > 0 ? (required / available) * 100 : 0));
      return {
        id: String(p?.id ?? ''),
        workCenter: String(p?.workCenter?.workCenterName ?? p?.name ?? p?.planNumber ?? ''),
        availableHours: available,
        requiredHours: required,
        utilization: Math.round(util * 10) / 10,
        status: (util > 100 ? 'overload' : util >= 95 ? 'tight' : 'ok') as WorkCenterCapacity['status'],
      };
    });

  // Plan vs actual by month of planned finish, from production work orders.
  const mapVariance = (orders: any[]): PlanVariance[] => {
    const byMonth = new Map<string, { planned: number; actual: number }>();
    for (const wo of orders) {
      if (!wo?.plannedEndDate || wo?.status === 'Cancelled') continue;
      const key = String(wo.plannedEndDate).slice(0, 7);
      const m = byMonth.get(key) ?? { planned: 0, actual: 0 };
      m.planned += Number(wo.plannedQuantity ?? 0);
      m.actual += Number(wo.producedQuantity ?? 0);
      byMonth.set(key, m);
    }
    return Array.from(byMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([key, m]) => {
        const variance = m.actual - m.planned;
        return {
          period: new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
          planned: m.planned,
          actual: m.actual,
          variance,
          variancePercent: m.planned > 0 ? Math.round((variance / m.planned) * 1000) / 10 : 0,
        };
      });
  };

  const [capacityData, setCapacityData] = useState<WorkCenterCapacity[]>([]);
  const [varianceData, setVarianceData] = useState<PlanVariance[]>([]);
  const [scenarios, setScenarios] = useState<Scenario[]>([]);

  // Demand sources recorded on the master schedules.
  const demandSources: DemandSource[] = rawSchedules.flatMap((sch: any) =>
    (Array.isArray(sch?.demandSources) ? sch.demandSources : []).map((d: any) => ({
      type: (d?.type === 'forecast' ? 'forecast' : d?.type === 'safety_stock' ? 'safety-stock' : 'order') as DemandSource['type'],
      source: String(d?.sourceId ?? ''),
      quantity: Number(d?.quantity ?? 0),
      date: d?.dueDate ? String(d.dueDate).slice(0, 10) : '',
      status: d?.type === 'forecast' ? 'Projected' : 'Confirmed',
    })),
  );

  // Calculate Summary Statistics
  const calculateStats = () => {
    const totalDemand = mpsData.reduce((sum, product) => sum + (Number(product.totalDemand) || 0), 0);
    const totalPlanned = mpsData.reduce((sum, product) => sum + (Number(product.totalPlanned) || 0), 0);
    const totalInventory = mpsData.reduce((sum, product) => sum + (Number(product.currentInventory) || 0), 0);
    const totalATP = mpsData.reduce((sum, product) => {
      const lastPeriod = product.periods[(product.periods ?? []).length - 1];
      return sum + (lastPeriod?.availableToPromise || 0);
    }, 0);

    return { totalDemand, totalPlanned, totalInventory, totalATP };
  };

  const stats = calculateStats();

  // Toggle row expansion
  const toggleRowExpansion = (productId: string) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(productId)) {
      newExpanded.delete(productId);
    } else {
      newExpanded.add(productId);
    }
    setExpandedRows(newExpanded);
  };

  // Filter products
  const filteredProducts = mpsData.filter((product) => {
    if (filterFamily !== 'all' && product.family !== filterFamily) return false;
    if (filterStrategy !== 'all' && product.planningStrategy !== filterStrategy) return false;
    if (filterClass !== 'all' && product.abcClass !== filterClass) return false;
    return true;
  });

  // Get status color
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'ok':
        return 'text-green-600 bg-green-50';
      case 'warning':
        return 'text-yellow-600 bg-yellow-50';
      case 'critical':
        return 'text-red-600 bg-red-50';
      case 'tight':
        return 'text-orange-600 bg-orange-50';
      case 'overload':
        return 'text-red-600 bg-red-50';
      default:
        return 'text-gray-600 bg-gray-50';
    }
  };

  // Get cell color based on inventory level
  const getCellColor = (available: number, safetyStock: number) => {
    if (available < 0) return 'bg-red-100 text-red-800';
    if (available < safetyStock) return 'bg-yellow-100 text-yellow-800';
    return 'bg-green-50 text-green-800';
  };

  const [actionBusy, setActionBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  // Generate Production Orders — creates real work orders from the current
  // master-schedule rows via POST /production/planning/generate-work-orders.
  const generateProductionOrders = async () => {
    const lines = filteredProducts
      .filter((p) => (p.totalPlanned ?? 0) > 0)
      .map((p) => ({
        itemCode: p.productCode,
        itemName: p.productName,
        uom: p.uom,
        quantity: p.totalPlanned,
      }));
    if (lines.length === 0) {
      setActionMessage('No planned quantities available to generate work orders.');
      return;
    }
    setActionBusy(true);
    setActionMessage(null);
    try {
      const res = await ProductionOrphanService.generateWorkOrdersFromPlan({ lines });
      const count = res?.workOrders?.length ?? 0;
      setActionMessage(
        `Generated ${count} work order${count === 1 ? '' : 's'} from the plan.`,
      );
    } catch (err) {
      setActionMessage(
        err instanceof Error ? err.message : 'Failed to generate production orders.',
      );
    } finally {
      setActionBusy(false);
    }
  };

  // Run MRP
  const runMRP = () => {
    setIsRunMRPModalOpen(true);
  };

  // Freeze Plan — freezes every master schedule, or releases them again.
  const toggleFreezePlan = async () => {
    if (rawSchedules.length === 0) {
      setActionMessage('No master schedules to freeze.');
      return;
    }
    setActionBusy(true);
    setActionMessage(null);
    try {
      if (planFrozen) {
        await Promise.all(
          rawSchedules
            .filter((sch) => sch.status === 'frozen')
            .map((sch) => ProductionOrphanService.unfreezeMasterSchedule(String(sch.id))),
        );
        setActionMessage('Plan released for changes.');
      } else {
        await Promise.all(
          rawSchedules
            .filter((sch) => sch.status !== 'frozen' && sch.status !== 'closed')
            .map((sch) => ProductionOrphanService.freezeMasterSchedule(String(sch.id))),
        );
        setActionMessage('Plan frozen.');
      }
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Could not change the freeze state.');
    } finally {
      setActionBusy(false);
    }
  };

  // Planning settings (horizon, frozen window, time fence) for all schedules.
  const savePlanningSettings = async (values: Record<string, any>) => {
    await Promise.all(rawSchedules.map((sch) => ProductionPlanningWiring.masterSchedules.update(String(sch.id), values)));
    setActionMessage('Planning settings saved.');
    setReloadKey((k) => k + 1);
  };

  // Work orders for a single MPS row.
  const createWorkOrdersFor = async (product: MPSProduct) => {
    if (!(product.totalPlanned > 0)) {
      setActionMessage(`${product.productCode} has no planned quantity.`);
      return;
    }
    setActionBusy(true);
    setActionMessage(null);
    try {
      const res = await ProductionOrphanService.generateWorkOrdersFromPlan({
        lines: [{ itemId: product.itemId, itemCode: product.productCode, itemName: product.productName, uom: product.uom, quantity: product.totalPlanned }],
      });
      const numbers = (res?.workOrders ?? []).map((w: any) => w?.workOrderNumber).filter(Boolean);
      setActionMessage(`Created work order ${numbers.join(', ')} for ${product.productCode}.`);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to create work orders.');
    } finally {
      setActionBusy(false);
    }
  };

  const runMrpNow = async () => {
    setActionBusy(true);
    setActionMessage(null);
    try {
      setActionMessage(describeRun(await runMrp()));
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'MRP run failed.');
    } finally {
      setActionBusy(false);
    }
  };

  // Overtime plan for an overloaded work center.
  const resolveCapacity = async (capacity: WorkCenterCapacity) => {
    if (!capacity.id) return;
    setActionBusy(true);
    setActionMessage(null);
    try {
      await ProductionOrphanService.planCapacityOvertime(capacity.id);
      setActionMessage(`Overtime planned for ${capacity.workCenter}.`);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to plan overtime.');
    } finally {
      setActionBusy(false);
    }
  };

  const copyScenario = async (scenario: Scenario) => {
    setActionBusy(true);
    setActionMessage(null);
    try {
      await ProductionOrphanService.createSimulationScenario({
        name: `${scenario.name} (copy)`,
        description: scenario.description,
        demandAdjustment: scenario.demandAdjustment,
        capacityAdjustment: scenario.capacityAdjustment,
        impact: scenario.impact,
      });
      const raw = (await ProductionOrphanService.getSimulationScenarios()) as any[];
      if (Array.isArray(raw)) setScenarios(raw.map(mapScenario));
      setActionMessage(`Scenario "${scenario.name}" copied.`);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to copy the scenario.');
    } finally {
      setActionBusy(false);
    }
  };

  const deleteScenario = async (scenario: Scenario) => {
    if (!window.confirm(`Delete scenario "${scenario.name}"?`)) return;
    setActionBusy(true);
    setActionMessage(null);
    try {
      await ProductionPlanningWiring.simulationScenarios.remove(scenario.id);
      setScenarios((prev) => prev.filter((x) => x.id !== scenario.id));
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to delete the scenario.');
    } finally {
      setActionBusy(false);
    }
  };

  // View loads a saved scenario back into the what-if inputs.
  const viewScenario = (scenario: Scenario) => {
    setScenarioName(scenario.name);
    setDemandAdjustment(scenario.demandAdjustment);
    setCapacityAdjustment(scenario.capacityAdjustment);
    setActionMessage(`Loaded scenario "${scenario.name}" into the what-if inputs.`);
  };

  // Planning alerts computed from the loaded plan.
  const planningAlerts = [
    ...mpsData
      .filter((p) => p.status === 'critical')
      .map((p) => ({
        key: `stock-${p.id}`,
        tone: 'red' as const,
        title: `Stock-out Risk: ${p.productName || p.productCode}`,
        detail: `Projected negative inventory in period(s) ${p.periods
          .filter((x) => x.projectedAvailable < 0)
          .map((x) => x.periodNumber)
          .join(', ')}. Consider expediting production.`,
        action: 'Resolve',
        onClick: () => {
          setSelectedProductForAdjust(p);
          setIsAdjustPlanModalOpen(true);
        },
      })),
    ...capacityData
      .filter((c) => c.status === 'overload')
      .map((c) => ({
        key: `cap-${c.id ?? c.workCenter}`,
        tone: 'yellow' as const,
        title: `Capacity Constraint: ${c.workCenter}`,
        detail: `${c.utilization}% utilization detected. Consider overtime or rescheduling.`,
        action: 'Review',
        onClick: () => setActiveTab('capacity'),
      })),
    ...rawSchedules
      .filter((sch) => Number(sch?.planningHorizonWeeks ?? 0) > 0 && Number(sch.planningHorizonWeeks) < 8)
      .slice(0, 1)
      .map((sch) => ({
        key: `horizon-${sch.id}`,
        tone: 'blue' as const,
        title: `Planning Horizon: ${sch.planningHorizonWeeks} weeks configured`,
        detail: 'Consider extending to 8-12 weeks for better visibility.',
        action: 'Adjust',
        onClick: () => setShowSettings(true),
      })),
  ];

  // Export MPS
  const exportMPS = () => {
    setIsExportModalOpen(true);
  };

  // Run MRP Cascade — create + execute a real MRP run against the backend.
  const handleRunMRP = async (options: any) => {
    setIsRunMRPModalOpen(false);
    const weeks = Number(options?.horizonWeeks) || 12;
    setActionBusy(true);
    setActionMessage(null);
    try {
      setActionMessage(describeRun(await runMrp(weeks * 7)));
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to run MRP cascade.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleExport = (format: string, options: any) => {
    exportToCsv('master-production-schedule', filteredProducts as unknown as Record<string, unknown>[]);
    setIsExportModalOpen(false);
  };

  // Adjust Plan — applies the change to the item's weekly MPS quantity on its
  // master schedule and saves the schedule.
  const handleAdjustPlan = async (adjustments: any) => {
    setIsAdjustPlanModalOpen(false);
    setActionBusy(true);
    setActionMessage(null);
    try {
      const product: MPSProduct | null = selectedProductForAdjust;
      const sch = rawSchedules.find((x) => String(x.id) === product?.scheduleId);
      if (!product || !sch) {
        setActionMessage('No master schedule selected to adjust.');
        return;
      }
      const period = Number(adjustments?.selectedPeriod ?? 1);
      const items = (sch.scheduleItems ?? []).map((it: any) => {
        if (`${sch.id}:${it?.itemId ?? it?.itemCode}` !== product.id) return it;
        const weeklySchedule = (it.weeklySchedule ?? []).map((w: any, idx: number) => {
          if (Number(w?.week ?? idx + 1) !== period) return w;
          const current = Number(w?.mpsQuantity ?? w?.plannedOrderRelease ?? 0);
          const next =
            adjustments?.adjustmentType === 'override'
              ? Number(adjustments?.adjustmentValue ?? current)
              : Math.max(0, Math.round(current * (1 + Number(adjustments?.adjustmentPercent ?? 0) / 100) + Number(adjustments?.adjustmentValue ?? 0)));
          return { ...w, mpsQuantity: next, plannedOrderRelease: next };
        });
        const total = weeklySchedule.reduce((sum: number, w: any) => sum + Number(w?.mpsQuantity ?? 0), 0);
        return { ...it, weeklySchedule, totalMpsQuantity: total };
      });
      await ProductionOrphanService.updateMasterSchedule(String(sch.id), {
        scheduleItems: items,
        description: adjustments?.reason ? `${sch.description ? `${sch.description}\n` : ''}Adjusted: ${adjustments.reason}` : sch.description,
      });
      setActionMessage('Plan adjustment saved.');
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : 'Failed to apply plan adjustment.');
    } finally {
      setActionBusy(false);
    }
  };

  // Map a raw backend simulation-scenario record into the local Scenario shape.
  const mapScenario = (r: any, idx: number): Scenario => ({
    id: String(r?.id ?? r?.scenarioId ?? `SCN${String(idx + 1).padStart(3, '0')}`),
    name: String(r?.name ?? ''),
    description: String(
      r?.description ??
        `Demand ${Number(r?.demandAdjustment ?? 0) > 0 ? '+' : ''}${Number(r?.demandAdjustment ?? 0)}%, Capacity ${Number(r?.capacityAdjustment ?? 0) > 0 ? '+' : ''}${Number(r?.capacityAdjustment ?? 0)}%`,
    ),
    demandAdjustment: Number(r?.demandAdjustment ?? 0),
    capacityAdjustment: Number(r?.capacityAdjustment ?? 0),
    impact: {
      inventoryChange: Number(r?.impact?.inventoryChange ?? Math.round(Number(r?.demandAdjustment ?? 0) * -0.5)),
      atpChange: Number(r?.impact?.atpChange ?? Math.round(Number(r?.demandAdjustment ?? 0) * -0.4)),
      utilizationChange: Number(
        r?.impact?.utilizationChange ??
          Math.round((Number(r?.demandAdjustment ?? 0) - Number(r?.capacityAdjustment ?? 0)) * 0.5),
      ),
    },
    createdDate: String(r?.createdDate ?? r?.createdAt ?? new Date().toISOString().split('T')[0]).split('T')[0],
  });

  // Load persisted what-if scenarios from the backend on mount.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = (await ProductionOrphanService.getSimulationScenarios()) as any[];
        if (!cancelled && Array.isArray(raw)) {
          setScenarios(raw.map(mapScenario));
        }
      } catch {
        // Non-fatal: the scenarios list stays empty.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Save Scenario — persists the what-if scenario via
  // POST /production/simulation-scenarios, then refreshes the saved list.
  const saveScenario = async () => {
    if (!scenarioName) {
      alert('Please enter a scenario name');
      return;
    }

    const impact = {
      inventoryChange: Math.round(demandAdjustment * -0.5),
      atpChange: Math.round(demandAdjustment * -0.4),
      utilizationChange: Math.round((demandAdjustment - capacityAdjustment) * 0.5),
    };
    const payload = {
      name: scenarioName,
      description: `Demand ${demandAdjustment > 0 ? '+' : ''}${demandAdjustment}%, Capacity ${capacityAdjustment > 0 ? '+' : ''}${capacityAdjustment}%`,
      demandAdjustment,
      capacityAdjustment,
      impact,
    };

    setActionBusy(true);
    setActionMessage(null);
    try {
      await ProductionOrphanService.createSimulationScenario(payload);
      // Refresh from the backend so the saved list reflects persisted records.
      const raw = (await ProductionOrphanService.getSimulationScenarios()) as any[];
      if (Array.isArray(raw)) setScenarios(raw.map(mapScenario));
      setScenarioName('');
      setDemandAdjustment(0);
      setCapacityAdjustment(0);
      setActionMessage(`Scenario "${payload.name}" saved.`);
    } catch (err) {
      setActionMessage(
        err instanceof Error ? err.message : 'Failed to save what-if scenario.',
      );
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="p-6 space-y-3 bg-gray-50 min-h-screen">
      {isLoading && (<div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading…</div>)}
      {loadError && !isLoading && (<div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>)}
      {actionMessage && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <span>{actionMessage}</span>
          <button onClick={() => setActionMessage(null)} className="text-blue-500 hover:text-blue-800">Dismiss</button>
        </div>
      )}
      {/* Header Section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 flex items-center gap-3">
              <Calendar className="h-8 w-8 text-blue-600" />
              Master Production Schedule (MPS)
            </h1>
            <p className="text-gray-600 mt-1">
              Plan production to meet demand while optimizing inventory and capacity
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={toggleFreezePlan}
              className={`px-4 py-2 rounded-lg font-medium flex items-center gap-2 ${
                planFrozen
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-green-600 text-white hover:bg-green-700'
              }`}
            >
              {planFrozen ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
              {planFrozen ? 'Plan Frozen' : 'Plan Active'}
            </button>
            <button
              onClick={() => setShowSettings(true)}
              disabled={rawSchedules.length === 0}
              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 font-medium flex items-center gap-2 disabled:opacity-50"
            >
              <Settings className="h-4 w-4" />
              Settings
            </button>
          </div>
        </div>

        {/* Planning Period and Date Range */}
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
            <label className="text-sm font-medium text-gray-700">Date Range:</label>
            <input
              type="date"
              value={dateRange.start}
              onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
            <span className="text-gray-500">to</span>
            <input
              type="date"
              value={dateRange.end}
              onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
              className="px-3 py-2 border border-gray-300 rounded-lg text-sm"
            />
          </div>

          <button onClick={() => setReloadKey((k) => k + 1)} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium flex items-center gap-2">
            <RefreshCw className="h-4 w-4" />
            Refresh Plan
          </button>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-4 gap-2">
          <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-blue-600">Total Demand</p>
                <p className="text-2xl font-bold text-blue-900 mt-1">{stats.totalDemand}</p>
                <p className="text-xs text-blue-600 mt-1">Units (next 4 periods)</p>
              </div>
              <ShoppingCart className="h-10 w-10 text-blue-400" />
            </div>
          </div>

          <div className="bg-green-50 rounded-lg p-3 border border-green-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-green-600">Planned Production</p>
                <p className="text-2xl font-bold text-green-900 mt-1">{stats.totalPlanned}</p>
                <p className="text-xs text-green-600 mt-1">Units (scheduled)</p>
              </div>
              <Factory className="h-10 w-10 text-green-400" />
            </div>
          </div>

          <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-purple-600">Available Inventory</p>
                <p className="text-2xl font-bold text-purple-900 mt-1">{stats.totalInventory}</p>
                <p className="text-xs text-purple-600 mt-1">Units (on hand)</p>
              </div>
              <Package className="h-10 w-10 text-purple-400" />
            </div>
          </div>

          <div className="bg-orange-50 rounded-lg p-3 border border-orange-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-orange-600">Available-to-Promise</p>
                <p className="text-2xl font-bold text-orange-900 mt-1">{stats.totalATP}</p>
                <p className="text-xs text-orange-600 mt-1">Units (can commit)</p>
              </div>
              <Target className="h-10 w-10 text-orange-400" />
            </div>
          </div>
        </div>
      </div>

      {/* Alerts Section */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
        <h2 className="text-lg font-bold text-gray-900 mb-2 flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-yellow-600" />
          Planning Alerts
        </h2>
        <div className="space-y-2">
          {planningAlerts.length === 0 && (
            <p className="text-sm text-gray-500">No planning alerts.</p>
          )}
          {planningAlerts.map((alert) => {
            const tone = {
              red: { box: 'bg-red-50 border-red-200', title: 'text-red-900', text: 'text-red-700', btn: 'bg-red-600 hover:bg-red-700', Icon: AlertCircle, icon: 'text-red-600' },
              yellow: { box: 'bg-yellow-50 border-yellow-200', title: 'text-yellow-900', text: 'text-yellow-700', btn: 'bg-yellow-600 hover:bg-yellow-700', Icon: AlertTriangle, icon: 'text-yellow-600' },
              blue: { box: 'bg-blue-50 border-blue-200', title: 'text-blue-900', text: 'text-blue-700', btn: 'bg-blue-600 hover:bg-blue-700', Icon: Info, icon: 'text-blue-600' },
            }[alert.tone];
            return (
              <div key={alert.key} className={`flex items-center gap-3 p-3 border rounded-lg ${tone.box}`}>
                <tone.Icon className={`h-5 w-5 flex-shrink-0 ${tone.icon}`} />
                <div className="flex-1">
                  <p className={`text-sm font-medium ${tone.title}`}>{alert.title}</p>
                  <p className={`text-xs mt-0.5 ${tone.text}`}>{alert.detail}</p>
                </div>
                <button onClick={alert.onClick} className={`px-3 py-1 text-white text-xs rounded ${tone.btn}`}>
                  {alert.action}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tabs Navigation */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="border-b border-gray-200">
          <div className="flex gap-1 p-2">
            <button
              onClick={() => setActiveTab('schedule')}
              className={`px-3 py-2 rounded-lg font-medium transition-colors ${
                activeTab === 'schedule'
                  ? 'bg-blue-50 text-blue-600 border-b-2 border-blue-600'
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                Production Schedule
              </div>
            </button>
            <button
              onClick={() => setActiveTab('capacity')}
              className={`px-3 py-2 rounded-lg font-medium transition-colors ${
                activeTab === 'capacity'
                  ? 'bg-blue-50 text-blue-600 border-b-2 border-blue-600'
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center gap-2">
                <Factory className="h-4 w-4" />
                Rough-Cut Capacity
              </div>
            </button>
            <button
              onClick={() => setActiveTab('variance')}
              className={`px-3 py-2 rounded-lg font-medium transition-colors ${
                activeTab === 'variance'
                  ? 'bg-blue-50 text-blue-600 border-b-2 border-blue-600'
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4" />
                Plan vs Actual
              </div>
            </button>
            <button
              onClick={() => setActiveTab('scenarios')}
              className={`px-3 py-2 rounded-lg font-medium transition-colors ${
                activeTab === 'scenarios'
                  ? 'bg-blue-50 text-blue-600 border-b-2 border-blue-600'
                  : 'text-gray-600 hover:bg-gray-50'
              }`}
            >
              <div className="flex items-center gap-2">
                <Zap className="h-4 w-4" />
                What-If Scenarios
              </div>
            </button>
          </div>
        </div>

        {/* Tab Content */}
        <div className="p-6">
          {/* Master Production Schedule Tab */}
          {activeTab === 'schedule' && (
            <div className="space-y-3">
              {/* Filters */}
              <div className="flex items-center gap-2 p-3 bg-gray-50 rounded-lg">
                <Filter className="h-5 w-5 text-gray-600" />
                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-gray-700">Product Family:</label>
                  <select
                    value={filterFamily}
                    onChange={(e) => setFilterFamily(e.target.value)}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
                  >
                    <option value="all">All Families</option>
                    <option value="Control Panels">Control Panels</option>
                    <option value="Switchgear">Switchgear</option>
                    <option value="Transformers">Transformers</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-gray-700">Planning Strategy:</label>
                  <select
                    value={filterStrategy}
                    onChange={(e) => setFilterStrategy(e.target.value)}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
                  >
                    <option value="all">All Strategies</option>
                    <option value="MTS">Make-to-Stock (MTS)</option>
                    <option value="MTO">Make-to-Order (MTO)</option>
                    <option value="ATO">Assemble-to-Order (ATO)</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-sm font-medium text-gray-700">ABC Class:</label>
                  <select
                    value={filterClass}
                    onChange={(e) => setFilterClass(e.target.value)}
                    className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
                  >
                    <option value="all">All Classes</option>
                    <option value="A">Class A</option>
                    <option value="B">Class B</option>
                    <option value="C">Class C</option>
                  </select>
                </div>

                <button
                  onClick={() => {
                    setFilterFamily('all');
                    setFilterStrategy('all');
                    setFilterClass('all');
                  }}
                  className="ml-auto px-4 py-1.5 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 text-sm font-medium"
                >
                  Reset Filters
                </button>
              </div>

              {/* MPS Table */}
              <div className="overflow-x-auto border border-gray-200 rounded-lg">
                <table className="w-full text-sm">
                  <thead className="bg-gray-100 border-b border-gray-200">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold text-gray-900 sticky left-0 bg-gray-100">
                        Product
                      </th>
                      <th className="px-4 py-3 text-left font-semibold text-gray-900">Strategy</th>
                      <th className="px-4 py-3 text-left font-semibold text-gray-900">Class</th>
                      <th className="px-4 py-3 text-right font-semibold text-gray-900">
                        Current Inv
                      </th>
                      <th className="px-4 py-3 text-center font-semibold text-gray-900 bg-blue-50" colSpan={4}>
                        Period 1 (Oct 20-26)
                      </th>
                      <th className="px-4 py-3 text-center font-semibold text-gray-900 bg-green-50" colSpan={4}>
                        Period 2 (Oct 27-Nov 2)
                      </th>
                      <th className="px-4 py-3 text-center font-semibold text-gray-900 bg-yellow-50" colSpan={4}>
                        Period 3 (Nov 3-9)
                      </th>
                      <th className="px-4 py-3 text-center font-semibold text-gray-900 bg-purple-50" colSpan={4}>
                        Period 4 (Nov 10-16)
                      </th>
                      <th className="px-4 py-3 text-center font-semibold text-gray-900">Status</th>
                      <th className="px-4 py-3 text-center font-semibold text-gray-900">Actions</th>
                    </tr>
                    <tr className="bg-gray-50">
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-600 sticky left-0 bg-gray-50"></th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-600"></th>
                      <th className="px-4 py-2 text-left text-xs font-medium text-gray-600"></th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600"></th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-blue-50">Demand</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-blue-50">Receipt</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-blue-50">Avail</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-blue-50">ATP</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-green-50">Demand</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-green-50">Receipt</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-green-50">Avail</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-green-50">ATP</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-yellow-50">Demand</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-yellow-50">Receipt</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-yellow-50">Avail</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-yellow-50">ATP</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-purple-50">Demand</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-purple-50">Receipt</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-purple-50">Avail</th>
                      <th className="px-4 py-2 text-right text-xs font-medium text-gray-600 bg-purple-50">ATP</th>
                      <th className="px-4 py-2 text-center text-xs font-medium text-gray-600"></th>
                      <th className="px-4 py-2 text-center text-xs font-medium text-gray-600"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {filteredProducts.map((product) => (
                      <React.Fragment key={product.id}>
                        <tr className="hover:bg-gray-50">
                          <td className="px-4 py-3 sticky left-0 bg-white">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => toggleRowExpansion(product.id)}
                                className="text-gray-400 hover:text-gray-600"
                              >
                                {expandedRows.has(product.id) ? (
                                  <ChevronDown className="h-4 w-4" />
                                ) : (
                                  <ChevronRight className="h-4 w-4" />
                                )}
                              </button>
                              <div>
                                <p className="font-medium text-gray-900">{product.productCode}</p>
                                <p className="text-xs text-gray-600">{product.productName}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-1 rounded text-xs font-medium ${
                                product.planningStrategy === 'MTS'
                                  ? 'bg-blue-100 text-blue-800'
                                  : product.planningStrategy === 'MTO'
                                  ? 'bg-green-100 text-green-800'
                                  : 'bg-purple-100 text-purple-800'
                              }`}
                            >
                              {product.planningStrategy}
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <span className="px-2 py-1 bg-gray-100 text-gray-800 rounded text-xs font-medium">
                              {product.abcClass}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-medium">{product.currentInventory}</td>

                          {/* Period 1 */}
                          <td className="px-4 py-3 text-right bg-blue-50">
                            {product.periods[0]?.grossRequirements}
                          </td>
                          <td className="px-4 py-3 text-right bg-blue-50 font-medium text-green-700">
                            {product.periods[0]?.scheduledReceipts > 0
                              ? product.periods[0].scheduledReceipts
                              : '-'}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-medium ${getCellColor(
                              product.periods[0]?.projectedAvailable,
                              product.safetyStock
                            )}`}
                          >
                            {product.periods[0]?.projectedAvailable}
                          </td>
                          <td className="px-4 py-3 text-right bg-blue-50 font-medium text-blue-700">
                            {product.periods[0]?.availableToPromise}
                          </td>

                          {/* Period 2 */}
                          <td className="px-4 py-3 text-right bg-green-50">
                            {product.periods[1]?.grossRequirements}
                          </td>
                          <td className="px-4 py-3 text-right bg-green-50 font-medium text-green-700">
                            {product.periods[1]?.scheduledReceipts > 0
                              ? product.periods[1].scheduledReceipts
                              : '-'}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-medium ${getCellColor(
                              product.periods[1]?.projectedAvailable,
                              product.safetyStock
                            )}`}
                          >
                            {product.periods[1]?.projectedAvailable}
                          </td>
                          <td className="px-4 py-3 text-right bg-green-50 font-medium text-blue-700">
                            {product.periods[1]?.availableToPromise}
                          </td>

                          {/* Period 3 */}
                          <td className="px-4 py-3 text-right bg-yellow-50">
                            {product.periods[2]?.grossRequirements}
                          </td>
                          <td className="px-4 py-3 text-right bg-yellow-50 font-medium text-green-700">
                            {product.periods[2]?.scheduledReceipts > 0
                              ? product.periods[2].scheduledReceipts
                              : '-'}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-medium ${getCellColor(
                              product.periods[2]?.projectedAvailable,
                              product.safetyStock
                            )}`}
                          >
                            {product.periods[2]?.projectedAvailable}
                          </td>
                          <td className="px-4 py-3 text-right bg-yellow-50 font-medium text-blue-700">
                            {product.periods[2]?.availableToPromise}
                          </td>

                          {/* Period 4 */}
                          <td className="px-4 py-3 text-right bg-purple-50">
                            {product.periods[3]?.grossRequirements}
                          </td>
                          <td className="px-4 py-3 text-right bg-purple-50 font-medium text-green-700">
                            {product.periods[3]?.scheduledReceipts > 0
                              ? product.periods[3].scheduledReceipts
                              : '-'}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-medium ${getCellColor(
                              product.periods[3]?.projectedAvailable,
                              product.safetyStock
                            )}`}
                          >
                            {product.periods[3]?.projectedAvailable}
                          </td>
                          <td className="px-4 py-3 text-right bg-purple-50 font-medium text-blue-700">
                            {product.periods[3]?.availableToPromise}
                          </td>

                          <td className="px-4 py-3 text-center">
                            <span
                              className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(
                                product.status
                              )}`}
                            >
                              {product.status === 'ok'
                                ? 'On Track'
                                : product.status === 'warning'
                                ? 'Review'
                                : 'Critical'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                onClick={() => toggleRowExpansion(product.id)}
                                title="Show demand breakdown"
                                className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => {
                                  setSelectedProductForAdjust(product);
                                  setIsAdjustPlanModalOpen(true);
                                }}
                                disabled={planFrozen}
                                title="Adjust plan"
                                className="p-1 text-green-600 hover:bg-green-50 rounded disabled:opacity-40"
                              >
                                <Edit className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>

                        {/* Expanded Row - Demand Breakdown */}
                        {expandedRows.has(product.id) && (
                          <tr className="bg-gray-50">
                            <td colSpan={24} className="px-4 py-4">
                              <div className="ml-8 space-y-2">
                                <h4 className="font-semibold text-gray-900 flex items-center gap-2">
                                  <Layers className="h-4 w-4" />
                                  Demand Breakdown & Details
                                </h4>

                                <div className="grid grid-cols-4 gap-2">
                                  {(product.periods ?? []).map((period) => (
                                    <div
                                      key={period.periodNumber}
                                      className="bg-white p-3 rounded-lg border border-gray-200"
                                    >
                                      <p className="font-medium text-gray-900 mb-2">
                                        Period {period.periodNumber}
                                      </p>
                                      <div className="space-y-1 text-xs">
                                        <div className="flex justify-between">
                                          <span className="text-gray-600">Forecast:</span>
                                          <span className="font-medium">
                                            {period.demandBreakdown.forecast}
                                          </span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span className="text-gray-600">Firm Orders:</span>
                                          <span className="font-medium">
                                            {period.demandBreakdown.firmOrders}
                                          </span>
                                        </div>
                                        <div className="flex justify-between">
                                          <span className="text-gray-600">Safety Stock:</span>
                                          <span className="font-medium">
                                            {period.demandBreakdown.safetyStock}
                                          </span>
                                        </div>
                                        <div className="flex justify-between pt-1 border-t border-gray-200">
                                          <span className="text-gray-900 font-medium">Total:</span>
                                          <span className="font-bold">{period.grossRequirements}</span>
                                        </div>
                                        {period.plannedOrderReleases > 0 && (
                                          <div className="flex justify-between pt-1 mt-2 border-t border-gray-200">
                                            <span className="text-blue-600 font-medium">
                                              Planned Order:
                                            </span>
                                            <span className="font-bold text-blue-700">
                                              {period.plannedOrderReleases}
                                            </span>
                                          </div>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>

                                <div className="grid grid-cols-3 gap-2 mt-4">
                                  <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
                                    <p className="text-xs font-medium text-blue-600 mb-1">
                                      Planning Parameters
                                    </p>
                                    <div className="space-y-1 text-xs">
                                      <div className="flex justify-between">
                                        <span className="text-gray-600">Lead Time:</span>
                                        <span className="font-medium">
                                          {product.leadTime} weeks
                                        </span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-gray-600">Lot Size:</span>
                                        <span className="font-medium">{product.lotSize} units</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-gray-600">Safety Stock:</span>
                                        <span className="font-medium">
                                          {product.safetyStock} units
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="bg-green-50 p-3 rounded-lg border border-green-200">
                                    <p className="text-xs font-medium text-green-600 mb-1">
                                      Summary Totals
                                    </p>
                                    <div className="space-y-1 text-xs">
                                      <div className="flex justify-between">
                                        <span className="text-gray-600">Total Demand:</span>
                                        <span className="font-medium">{product.totalDemand} units</span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-gray-600">Total Planned:</span>
                                        <span className="font-medium">
                                          {product.totalPlanned} units
                                        </span>
                                      </div>
                                      <div className="flex justify-between">
                                        <span className="text-gray-600">Current Stock:</span>
                                        <span className="font-medium">
                                          {product.currentInventory} units
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="bg-purple-50 p-3 rounded-lg border border-purple-200">
                                    <p className="text-xs font-medium text-purple-600 mb-1">
                                      Quick Actions
                                    </p>
                                    <div className="space-y-2">
                                      <button
                                        onClick={() => createWorkOrdersFor(product)}
                                        disabled={planFrozen || actionBusy}
                                        className="w-full px-3 py-1.5 bg-purple-600 text-white text-xs rounded hover:bg-purple-700 flex items-center justify-center gap-1 disabled:opacity-50"
                                      >
                                        <Play className="h-3 w-3" />
                                        Create Work Orders
                                      </button>
                                      <button
                                        onClick={runMrpNow}
                                        disabled={actionBusy}
                                        className="w-full px-3 py-1.5 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 flex items-center justify-center gap-1 disabled:opacity-50"
                                      >
                                        <RefreshCw className="h-3 w-3" />
                                        Run MRP
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Demand Sources Section */}
              <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                  <ShoppingCart className="h-5 w-5 text-blue-600" />
                  Demand Sources Aggregation
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-white">
                      <tr>
                        <th className="px-4 py-2 text-left font-medium text-gray-900">Type</th>
                        <th className="px-4 py-2 text-left font-medium text-gray-900">Source</th>
                        <th className="px-4 py-2 text-right font-medium text-gray-900">Quantity</th>
                        <th className="px-4 py-2 text-left font-medium text-gray-900">Date</th>
                        <th className="px-4 py-2 text-left font-medium text-gray-900">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 bg-white">
                      {demandSources.map((source, index) => (
                        <tr key={index} className="hover:bg-gray-50">
                          <td className="px-4 py-2">
                            <span
                              className={`px-2 py-1 rounded text-xs font-medium ${
                                source.type === 'order'
                                  ? 'bg-green-100 text-green-800'
                                  : source.type === 'forecast'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-yellow-100 text-yellow-800'
                              }`}
                            >
                              {source.type === 'order'
                                ? 'Firm Order'
                                : source.type === 'forecast'
                                ? 'Forecast'
                                : 'Safety Stock'}
                            </span>
                          </td>
                          <td className="px-4 py-2 font-medium text-gray-900">{source.source}</td>
                          <td className="px-4 py-2 text-right font-semibold">{source.quantity}</td>
                          <td className="px-4 py-2 text-gray-600">{source.date}</td>
                          <td className="px-4 py-2">
                            <span
                              className={`px-2 py-1 rounded-full text-xs font-medium ${
                                source.status === 'Confirmed'
                                  ? 'bg-green-100 text-green-800'
                                  : source.status === 'Projected'
                                  ? 'bg-blue-100 text-blue-800'
                                  : 'bg-gray-100 text-gray-800'
                              }`}
                            >
                              {source.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3">
                <button
                  onClick={generateProductionOrders}
                  disabled={planFrozen || actionBusy}
                  className="px-3 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Play className="h-5 w-5" />
                  {actionBusy ? 'Generating…' : 'Generate Production Orders'}
                </button>
                <button
                  onClick={runMRP}
                  className="px-3 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium flex items-center gap-2"
                >
                  <RefreshCw className="h-5 w-5" />
                  Run MRP Cascade
                </button>
                <button
                  onClick={() => {
                    if (mpsData.length > 0) {
                      setSelectedProductForAdjust(mpsData[0]);
                      setIsAdjustPlanModalOpen(true);
                    }
                  }}
                  disabled={planFrozen}
                  className="px-3 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Edit className="h-5 w-5" />
                  Adjust Plan
                </button>
                <button
                  onClick={exportMPS}
                  className="px-3 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 font-medium flex items-center gap-2"
                >
                  <Download className="h-5 w-5" />
                  Export to Excel
                </button>
              </div>
            </div>
          )}

          {/* Rough-Cut Capacity Tab */}
          {activeTab === 'capacity' && (
            <div className="space-y-3">
              <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
                <h3 className="font-semibold text-blue-900 mb-2 flex items-center gap-2">
                  <Info className="h-5 w-5" />
                  Rough-Cut Capacity Planning (RCCP)
                </h3>
                <p className="text-sm text-blue-700">
                  RCCP validates whether the MPS is feasible given critical resource constraints.
                  Check capacity at bottleneck work centers before finalizing the production
                  schedule.
                </p>
              </div>

              {/* Capacity Table */}
              <div className="overflow-x-auto border border-gray-200 rounded-lg">
                <table className="w-full text-sm">
                  <thead className="bg-gray-100">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold text-gray-900">
                        Work Center
                      </th>
                      <th className="px-4 py-3 text-right font-semibold text-gray-900">
                        Available Hours
                      </th>
                      <th className="px-4 py-3 text-right font-semibold text-gray-900">
                        Required Hours
                      </th>
                      <th className="px-4 py-3 text-right font-semibold text-gray-900">
                        Utilization %
                      </th>
                      <th className="px-4 py-3 text-right font-semibold text-gray-900">
                        Variance (hrs)
                      </th>
                      <th className="px-4 py-3 text-center font-semibold text-gray-900">Status</th>
                      <th className="px-4 py-3 text-center font-semibold text-gray-900">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {capacityData.map((capacity, index) => {
                      const variance = capacity.availableHours - capacity.requiredHours;
                      return (
                        <tr key={index} className="hover:bg-gray-50">
                          <td className="px-4 py-3 font-medium text-gray-900">
                            {capacity.workCenter}
                          </td>
                          <td className="px-4 py-3 text-right">{capacity.availableHours}</td>
                          <td className="px-4 py-3 text-right font-medium">
                            {capacity.requiredHours}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`font-bold ${
                                capacity.utilization > 100
                                  ? 'text-red-600'
                                  : capacity.utilization > 90
                                  ? 'text-orange-600'
                                  : capacity.utilization > 80
                                  ? 'text-yellow-600'
                                  : 'text-green-600'
                              }`}
                            >
                              {Number(capacity.utilization ?? 0).toFixed(1)}%
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`font-medium ${
                                variance < 0 ? 'text-red-600' : 'text-green-600'
                              }`}
                            >
                              {variance > 0 ? '+' : ''}
                              {variance.toFixed(0)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(
                                capacity.status
                              )}`}
                            >
                              {capacity.status === 'ok'
                                ? 'OK'
                                : capacity.status === 'tight'
                                ? 'Tight'
                                : 'Overload'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-center">
                            {capacity.status === 'overload' && (
                              <button
                                onClick={() => resolveCapacity(capacity)}
                                disabled={actionBusy}
                                className="px-3 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700 disabled:opacity-50"
                              >
                                Plan Overtime
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Capacity Visualization */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                  <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <BarChart3 className="h-5 w-5 text-blue-600" />
                    Capacity vs Load Comparison
                  </h3>
                  <div className="space-y-3">
                    {capacityData.map((capacity, index) => (
                      <div key={index}>
                        <div className="flex items-center justify-between text-sm mb-1">
                          <span className="font-medium text-gray-700">{capacity.workCenter}</span>
                          <span className="text-xs text-gray-600">
                            {capacity.requiredHours} / {capacity.availableHours} hrs
                          </span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-6 relative overflow-hidden">
                          <div
                            className={`h-full ${
                              capacity.utilization > 100
                                ? 'bg-red-500'
                                : capacity.utilization > 90
                                ? 'bg-orange-500'
                                : capacity.utilization > 80
                                ? 'bg-yellow-500'
                                : 'bg-green-500'
                            }`}
                            style={{ width: `${Math.min(capacity.utilization, 100)}%` }}
                          >
                            <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-gray-900">
                              {Number(capacity.utilization ?? 0).toFixed(1)}%
                            </span>
                          </div>
                          {capacity.utilization > 100 && (
                            <div
                              className="absolute top-0 h-full bg-red-700 opacity-50"
                              style={{
                                left: '100%',
                                width: `${((capacity.utilization - 100) / 100) * 100}%`,
                              }}
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                  <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-red-600" />
                    Bottleneck Analysis
                  </h3>
                  <div className="space-y-3">
                    {capacityData
                      .filter((c) => c.utilization > 100)
                      .map((capacity, index) => (
                        <div
                          key={index}
                          className="bg-red-50 p-3 rounded-lg border border-red-200"
                        >
                          <div className="flex items-start justify-between mb-2">
                            <div>
                              <p className="font-medium text-red-900">{capacity.workCenter}</p>
                              <p className="text-xs text-red-700 mt-0.5">
                                Overloaded by {(capacity.requiredHours - capacity.availableHours).toFixed(0)} hours
                              </p>
                            </div>
                            <span className="px-2 py-1 bg-red-600 text-white text-xs rounded font-bold">
                              {Number(capacity.utilization ?? 0).toFixed(1)}%
                            </span>
                          </div>
                          <div className="space-y-1">
                            <p className="text-xs font-medium text-red-800">
                              Suggested Resolutions:
                            </p>
                            <ul className="text-xs text-red-700 space-y-0.5 ml-4">
                              <li className="flex items-center gap-1">
                                <ChevronRight className="h-3 w-3" />
                                Add {Math.ceil((capacity.requiredHours - capacity.availableHours) / 8)} overtime shifts
                              </li>
                              <li className="flex items-center gap-1">
                                <ChevronRight className="h-3 w-3" />
                                Reschedule non-critical work orders
                              </li>
                              <li className="flex items-center gap-1">
                                <ChevronRight className="h-3 w-3" />
                                Consider outsourcing operations
                              </li>
                            </ul>
                          </div>
                        </div>
                      ))}

                    {capacityData.filter((c) => c.utilization > 100).length === 0 && (
                      <div className="bg-green-50 p-3 rounded-lg border border-green-200 text-center">
                        <CheckCircle className="h-8 w-8 text-green-600 mb-2" />
                        <p className="text-sm font-medium text-green-900">
                          No Bottlenecks Detected
                        </p>
                        <p className="text-xs text-green-700 mt-1">
                          All work centers are within capacity limits
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Plan vs Actual Variance Tab */}
          {activeTab === 'variance' && (
            <div className="space-y-3">
              <div className="bg-purple-50 p-3 rounded-lg border border-purple-200">
                <h3 className="font-semibold text-purple-900 mb-2 flex items-center gap-2">
                  <TrendingUp className="h-5 w-5" />
                  Plan vs Actual Performance Analysis
                </h3>
                <p className="text-sm text-purple-700">
                  Track planned production vs actual production over the last 6 months. Analyze
                  variance trends to improve future planning accuracy.
                </p>
              </div>

              {/* Variance Table */}
              <div className="overflow-x-auto border border-gray-200 rounded-lg">
                <table className="w-full text-sm">
                  <thead className="bg-gray-100">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold text-gray-900">Period</th>
                      <th className="px-4 py-3 text-right font-semibold text-gray-900">
                        Planned Production
                      </th>
                      <th className="px-4 py-3 text-right font-semibold text-gray-900">
                        Actual Production
                      </th>
                      <th className="px-4 py-3 text-right font-semibold text-gray-900">
                        Variance (Units)
                      </th>
                      <th className="px-4 py-3 text-right font-semibold text-gray-900">
                        Variance %
                      </th>
                      <th className="px-4 py-3 text-center font-semibold text-gray-900">
                        Performance
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {varianceData.map((item, index) => (
                      <tr key={index} className="hover:bg-gray-50">
                        <td className="px-4 py-3 font-medium text-gray-900">{item.period}</td>
                        <td className="px-4 py-3 text-right">{item.planned}</td>
                        <td className="px-4 py-3 text-right font-medium">{item.actual || '-'}</td>
                        <td className="px-4 py-3 text-right">
                          <span
                            className={`font-semibold ${
                              item.variance > 0
                                ? 'text-green-600'
                                : item.variance < 0
                                ? 'text-red-600'
                                : 'text-gray-600'
                            }`}
                          >
                            {item.variance > 0 ? '+' : ''}
                            {item.variance}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span
                            className={`font-semibold ${
                              item.variancePercent > 0
                                ? 'text-green-600'
                                : item.variancePercent < 0
                                ? 'text-red-600'
                                : 'text-gray-600'
                            }`}
                          >
                            {item.variancePercent > 0 ? '+' : ''}
                            {Number(item.variancePercent ?? 0).toFixed(1)}%
                          </span>
                        </td>
                        <td className="px-4 py-3 text-center">
                          {item.actual > 0 ? (
                            Math.abs(item.variancePercent) <= 5 ? (
                              <span className="px-3 py-1 bg-green-100 text-green-800 rounded-full text-xs font-medium">
                                Excellent
                              </span>
                            ) : Math.abs(item.variancePercent) <= 10 ? (
                              <span className="px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-xs font-medium">
                                Good
                              </span>
                            ) : (
                              <span className="px-3 py-1 bg-red-100 text-red-800 rounded-full text-xs font-medium">
                                Needs Improvement
                              </span>
                            )
                          ) : (
                            <span className="text-gray-400 text-xs">Pending</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Trend Analysis */}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                  <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <LineChart className="h-5 w-5 text-blue-600" />
                    Production Trend (6 Months)
                  </h3>
                  <div className="space-y-2">
                    {varianceData
                      .filter((v) => v.actual > 0)
                      .map((item, index) => (
                        <div key={index} className="flex items-center gap-3">
                          <span className="text-xs font-medium text-gray-600 w-20">
                            {item.period}
                          </span>
                          <div className="flex-1 flex gap-2">
                            <div className="flex-1 bg-blue-100 rounded h-8 relative">
                              <div
                                className="bg-blue-500 h-full rounded"
                                style={{
                                  width: `${(item.planned / Math.max(...varianceData.map((v) => v.planned))) * 100}%`,
                                }}
                              >
                                <span className="absolute inset-0 flex items-center justify-center text-xs font-medium text-blue-900">
                                  P: {item.planned}
                                </span>
                              </div>
                            </div>
                            <div className="flex-1 bg-green-100 rounded h-8 relative">
                              <div
                                className="bg-green-500 h-full rounded"
                                style={{
                                  width: `${(item.actual / Math.max(...varianceData.map((v) => v.actual))) * 100}%`,
                                }}
                              >
                                <span className="absolute inset-0 flex items-center justify-center text-xs font-medium text-green-900">
                                  A: {item.actual}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                  <div className="flex items-center gap-2 mt-4 text-xs">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 bg-blue-500 rounded"></div>
                      <span className="text-gray-600">Planned</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 bg-green-500 rounded"></div>
                      <span className="text-gray-600">Actual</span>
                    </div>
                  </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                  <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <PieChart className="h-5 w-5 text-purple-600" />
                    Variance Summary
                  </h3>
                  <div className="space-y-2">
                    <div className="bg-green-50 p-3 rounded-lg border border-green-200">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-green-900">Over-Performance</span>
                        <TrendingUp className="h-5 w-5 text-green-600" />
                      </div>
                      <p className="text-2xl font-bold text-green-700">
                        {varianceData.filter((v) => v.variance > 0).length} months
                      </p>
                      <p className="text-xs text-green-600 mt-1">
                        Produced more than planned
                      </p>
                    </div>

                    <div className="bg-red-50 p-3 rounded-lg border border-red-200">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-red-900">Under-Performance</span>
                        <TrendingDown className="h-5 w-5 text-red-600" />
                      </div>
                      <p className="text-2xl font-bold text-red-700">
                        {varianceData.filter((v) => v.variance < 0).length} months
                      </p>
                      <p className="text-xs text-red-600 mt-1">Produced less than planned</p>
                    </div>

                    <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-sm font-medium text-blue-900">Avg Accuracy</span>
                        <Activity className="h-5 w-5 text-blue-600" />
                      </div>
                      <p className="text-2xl font-bold text-blue-700">
                        {(
                          varianceData
                            .filter((v) => v.actual > 0)
                            .reduce(
                              (sum, v) => sum + (100 - Math.abs(v.variancePercent)),
                              0
                            ) / (varianceData.filter((v) => v.actual > 0).length || 1)
                        ).toFixed(1)}
                        %
                      </p>
                      <p className="text-xs text-blue-600 mt-1">Planning accuracy rate</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* What-If Scenarios Tab */}
          {activeTab === 'scenarios' && (
            <div className="space-y-3">
              <div className="bg-yellow-50 p-3 rounded-lg border border-yellow-200">
                <h3 className="font-semibold text-yellow-900 mb-2 flex items-center gap-2">
                  <Zap className="h-5 w-5" />
                  What-If Scenario Simulation
                </h3>
                <p className="text-sm text-yellow-700">
                  Test different demand and capacity scenarios to understand their impact on
                  inventory levels, ATP, and resource utilization before committing to the plan.
                </p>
              </div>

              {/* Create New Scenario */}
              <div className="bg-white p-3 rounded-lg border border-gray-200">
                <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                  <Plus className="h-5 w-5 text-blue-600" />
                  Create New Scenario
                </h3>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Scenario Name
                      </label>
                      <input
                        type="text"
                        value={scenarioName}
                        onChange={(e) => setScenarioName(e.target.value)}
                        placeholder="e.g., High Demand Season"
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Demand Adjustment (%)
                      </label>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min="-50"
                          max="50"
                          value={demandAdjustment}
                          onChange={(e) => setDemandAdjustment(Number(e.target.value))}
                          className="flex-1"
                        />
                        <span
                          className={`font-bold text-lg w-16 text-right ${
                            demandAdjustment > 0
                              ? 'text-red-600'
                              : demandAdjustment < 0
                              ? 'text-green-600'
                              : 'text-gray-600'
                          }`}
                        >
                          {demandAdjustment > 0 ? '+' : ''}
                          {demandAdjustment}%
                        </span>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        Capacity Adjustment (%)
                      </label>
                      <div className="flex items-center gap-3">
                        <input
                          type="range"
                          min="-30"
                          max="30"
                          value={capacityAdjustment}
                          onChange={(e) => setCapacityAdjustment(Number(e.target.value))}
                          className="flex-1"
                        />
                        <span
                          className={`font-bold text-lg w-16 text-right ${
                            capacityAdjustment > 0
                              ? 'text-green-600'
                              : capacityAdjustment < 0
                              ? 'text-red-600'
                              : 'text-gray-600'
                          }`}
                        >
                          {capacityAdjustment > 0 ? '+' : ''}
                          {capacityAdjustment}%
                        </span>
                      </div>
                    </div>

                    <button
                      onClick={saveScenario}
                      disabled={actionBusy}
                      className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Save className="h-4 w-4" />
                      {actionBusy ? 'Saving…' : 'Save Scenario'}
                    </button>
                  </div>

                  <div className="bg-gray-50 p-3 rounded-lg">
                    <h4 className="font-semibold text-gray-900 mb-3">Projected Impact:</h4>
                    <div className="space-y-3">
                      <div className="bg-white p-3 rounded border border-gray-200">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">Inventory Change</span>
                          <span
                            className={`font-bold ${
                              demandAdjustment * -0.5 < 0 ? 'text-red-600' : 'text-green-600'
                            }`}
                          >
                            {demandAdjustment * -0.5 > 0 ? '+' : ''}
                            {Math.round(demandAdjustment * -0.5)}%
                          </span>
                        </div>
                      </div>

                      <div className="bg-white p-3 rounded border border-gray-200">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">ATP Change</span>
                          <span
                            className={`font-bold ${
                              demandAdjustment * -0.4 < 0 ? 'text-red-600' : 'text-green-600'
                            }`}
                          >
                            {demandAdjustment * -0.4 > 0 ? '+' : ''}
                            {Math.round(demandAdjustment * -0.4)}%
                          </span>
                        </div>
                      </div>

                      <div className="bg-white p-3 rounded border border-gray-200">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">Utilization Change</span>
                          <span
                            className={`font-bold ${
                              (demandAdjustment - capacityAdjustment) * 0.5 > 0
                                ? 'text-orange-600'
                                : 'text-green-600'
                            }`}
                          >
                            {(demandAdjustment - capacityAdjustment) * 0.5 > 0 ? '+' : ''}
                            {Math.round((demandAdjustment - capacityAdjustment) * 0.5)}%
                          </span>
                        </div>
                      </div>

                      <div className="bg-blue-50 p-3 rounded border border-blue-200 mt-4">
                        <p className="text-xs text-blue-700">
                          <strong>Note:</strong> These are projected impacts based on historical
                          data. Actual results may vary.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Saved Scenarios */}
              <div className="bg-white rounded-lg border border-gray-200">
                <div className="px-3 py-2 border-b border-gray-200">
                  <h3 className="font-semibold text-gray-900 flex items-center gap-2">
                    <FileText className="h-5 w-5 text-purple-600" />
                    Saved Scenarios ({scenarios.length})
                  </h3>
                </div>
                <div className="divide-y divide-gray-200">
                  {scenarios.map((scenario) => (
                    <div key={scenario.id} className="p-6 hover:bg-gray-50">
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1">
                          <h4 className="font-semibold text-gray-900 text-lg">
                            {scenario.name}
                          </h4>
                          <p className="text-sm text-gray-600 mt-1">{scenario.description}</p>
                          <p className="text-xs text-gray-500 mt-1">
                            Created: {scenario.createdDate}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button onClick={() => viewScenario(scenario)} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm">
                            <Eye className="h-4 w-4 text-gray-600" />
                            <span className="text-gray-700">View</span>
                          </button>
                          <button onClick={() => copyScenario(scenario)} disabled={actionBusy} className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm disabled:opacity-50">
                            <Copy className="h-4 w-4 text-gray-600" />
                            <span className="text-gray-700">Copy</span>
                          </button>
                          <button onClick={() => deleteScenario(scenario)} disabled={actionBusy} className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-300 rounded-lg hover:bg-red-50 text-sm disabled:opacity-50">
                            <Trash2 className="h-4 w-4 text-red-600" />
                            <span className="text-red-600">Delete</span>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-5 gap-3">
                        <div className="bg-blue-50 p-3 rounded-lg border border-blue-200">
                          <p className="text-xs font-medium text-blue-600">Demand Adj</p>
                          <p className="text-lg font-bold text-blue-900 mt-1">
                            {scenario.demandAdjustment > 0 ? '+' : ''}
                            {scenario.demandAdjustment}%
                          </p>
                        </div>

                        <div className="bg-green-50 p-3 rounded-lg border border-green-200">
                          <p className="text-xs font-medium text-green-600">Capacity Adj</p>
                          <p className="text-lg font-bold text-green-900 mt-1">
                            {scenario.capacityAdjustment > 0 ? '+' : ''}
                            {scenario.capacityAdjustment}%
                          </p>
                        </div>

                        <div className="bg-purple-50 p-3 rounded-lg border border-purple-200">
                          <p className="text-xs font-medium text-purple-600">Inventory Impact</p>
                          <p className="text-lg font-bold text-purple-900 mt-1">
                            {scenario.impact.inventoryChange > 0 ? '+' : ''}
                            {scenario.impact.inventoryChange}%
                          </p>
                        </div>

                        <div className="bg-orange-50 p-3 rounded-lg border border-orange-200">
                          <p className="text-xs font-medium text-orange-600">ATP Impact</p>
                          <p className="text-lg font-bold text-orange-900 mt-1">
                            {scenario.impact.atpChange > 0 ? '+' : ''}
                            {scenario.impact.atpChange}%
                          </p>
                        </div>

                        <div className="bg-red-50 p-3 rounded-lg border border-red-200">
                          <p className="text-xs font-medium text-red-600">Utilization Impact</p>
                          <p className="text-lg font-bold text-red-900 mt-1">
                            {scenario.impact.utilizationChange > 0 ? '+' : ''}
                            {scenario.impact.utilizationChange}%
                          </p>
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

      {/* Modals */}
      <RunMRPModal
        isOpen={isRunMRPModalOpen}
        onClose={() => setIsRunMRPModalOpen(false)}
        onRun={handleRunMRP}
      />
      <ExportMPSModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        onExport={handleExport}
      />
      <AdjustPlanModal
        isOpen={isAdjustPlanModalOpen}
        onClose={() => {
          setIsAdjustPlanModalOpen(false);
          setSelectedProductForAdjust(null);
        }}
        product={selectedProductForAdjust}
        onSave={handleAdjustPlan}
      />
      <RecordFormModal
        open={showSettings}
        title="Planning Settings"
        fields={[
          { name: 'planningHorizonWeeks', label: 'Planning horizon (weeks)', type: 'number', required: true },
          { name: 'frozenHorizonWeeks', label: 'Frozen window (weeks)', type: 'number' },
          { name: 'timeFenceDays', label: 'Demand time fence (days)', type: 'number' },
          { name: 'planningTimeFenceDays', label: 'Planning time fence (days)', type: 'number' },
        ]}
        initial={rawSchedules[0] ?? null}
        onClose={() => setShowSettings(false)}
        onSubmit={savePlanningSettings}
      />
    </div>
  );
};

export default ProductionPlanningPage;
