'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Search,
  Eye,
  Edit,
  Trash2,
  Calendar,
  Package,
  TrendingUp,
  Activity,
  CheckCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
} from 'lucide-react';
import { PlanModal, ViewPlanModal, ExportModal } from '@/components/production/PPGModals';
import { exportToCsv } from '@/lib/export';
import { productionPlanService } from '@/services/production-plan.service';

interface ProductionPlan {
  id: string;
  planNumber: string;
  planName: string;
  productLine: string;
  startDate: string;
  endDate: string;
  status: 'draft' | 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  totalCapacity: number;
  usedCapacity: number;
  capacityUnit: string;
  materialsReady: number;
  materialsRequired: number;
  workOrdersTotal: number;
  workOrdersCompleted: number;
  onSchedulePercentage: number;
  shiftPlan: string;
  planner: string;
  notes: string;
  /** Recorded steps: created, submitted, approved, MRP run, frozen. */
  events?: { label: string; at: string; by?: string }[];
  /** Free-form plan fields (product line, shift plan, planner). */
  customFields?: Record<string, any>;
  /** MRP shortages recorded on the plan. */
  shortages?: { itemCode?: string; itemName?: string; requiredQuantity?: number; availableQuantity?: number; shortageQuantity?: number; uom?: string }[];
}

// Maps the backend ProductionPlanStatus (Draft/Submitted/Approved/Released/
// In Progress/Completed/Cancelled) to this page's status vocabulary.
const mapPlanStatus = (raw: string): ProductionPlan['status'] => {
  switch (raw) {
    case 'In Progress':
    case 'Released':
      return 'in_progress';
    case 'Approved':
    case 'Submitted':
      return 'scheduled';
    case 'Completed':
      return 'completed';
    case 'Cancelled':
      return 'cancelled';
    case 'Draft':
    default:
      return 'draft';
  }
};

const statusColors = {
  draft: 'bg-gray-100 text-gray-700',
  scheduled: 'bg-blue-100 text-blue-700',
  in_progress: 'bg-yellow-100 text-yellow-700',
  completed: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
};

const statusLabels = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  in_progress: 'In Progress',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

const day = (v: unknown) => (v ? String(v).slice(0, 10) : '');

/** One production plan row (GET /production/production-plan) as this screen shows it. */
function toPpgPlan(p: any): ProductionPlan {
  const mrp = p.mrpResults ?? {};
  const shortages = Array.isArray(mrp.shortages) ? mrp.shortages : [];
  const required = Number(mrp.componentsRequired ?? 0);
  const woTotal = Number(p.workOrdersGenerated ?? (Array.isArray(p.workOrderIds) ? (p.workOrderIds ?? []).length : 0));
  const completion = Math.round(Number(p.completionPercentage ?? 0));
  const events = [
    { label: 'Plan created', at: p.createdAt, by: p.createdBy },
    { label: 'Submitted for approval', at: p.submittedAt, by: p.submittedBy },
    { label: 'Approved', at: p.approvedAt, by: p.approvedBy },
    { label: 'MRP run', at: p.mrpRunDate, by: p.mrpRunBy },
    { label: 'Plan frozen', at: p.frozenDate },
  ].filter((e) => !!e.at) as { label: string; at: string; by?: string }[];
  return {
    id: String(p.id ?? p.planNumber ?? ''),
    planNumber: p.planNumber ?? '',
    planName: p.planName ?? '',
    productLine: p.customFields?.productLine || [p.itemCode, p.itemName].filter(Boolean).join(' · ') || p.workCenterName || '',
    startDate: day(p.periodStartDate),
    endDate: day(p.periodEndDate),
    status: mapPlanStatus(String(p.status ?? 'Draft')),
    totalCapacity: Number(p.availableCapacityHours ?? 0),
    usedCapacity: Number(p.requiredCapacityHours ?? 0),
    capacityUnit: 'hours',
    materialsReady: Math.max(0, required - shortages.length),
    materialsRequired: required,
    workOrdersTotal: woTotal,
    workOrdersCompleted: Math.round((woTotal * completion) / 100),
    onSchedulePercentage: completion,
    shiftPlan: p.customFields?.shiftPlan ?? '',
    planner: p.customFields?.planner || p.createdBy || '',
    customFields: p.customFields ?? {},
    notes: p.notes ?? '',
    events: events.sort((a, b) => String(a.at).localeCompare(String(b.at))),
    shortages,
  };
}

export default function PPGPage() {
  const router = useRouter();
  const [plans, setPlans] = useState<ProductionPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await productionPlanService.getAllPlans()) as any[];
        const mapped: ProductionPlan[] = (raw ?? []).map((p) => toPpgPlan(p));
        if (!cancelled) setPlans(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Failed to load production plans',
          );
          setPlans([]);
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
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  // Modal states
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<ProductionPlan | null>(null);

  const filteredPlans = plans.filter((plan) => {
    const matchesSearch =
      (plan.planNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (plan.planName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (plan.productLine ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || plan.status === statusFilter;
    return matchesSearch && matchesStatus;
  });


  const stats = {
    activePlans: plans.filter((p) => p.status === 'scheduled' || p.status === 'in_progress').length,
    avgCapacityUsed: plans.length
      ? Math.round(
          plans.reduce(
            (sum, p) => sum + (p.totalCapacity ? (p.usedCapacity / p.totalCapacity) * 100 : 0),
            0,
          ) / plans.length,
        )
      : 0,
    materialsReady: plans.filter((p) => p.materialsReady === p.materialsRequired).length,
    onSchedule: plans.filter((p) => p.onSchedulePercentage >= 90).length,
  };

  const reload = async () => {
    const raw = (await productionPlanService.getAllPlans()) as any[];
    setPlans((raw ?? []).map((p) => toPpgPlan(p)));
  };

  const [actionError, setActionError] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this production plan?')) return;
    setActionError(null);
    try {
      await productionPlanService.deletePlan(id);
      await reload();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete the plan');
    }
  };

  /** Modal fields -> CreateProductionPlanDto; line, shift and planner live in customFields. */
  const toPlanBody = (d: Partial<ProductionPlan>, existing?: ProductionPlan | null) => ({
    planNumber: d.planNumber,
    planName: d.planName,
    periodStartDate: d.startDate,
    periodEndDate: d.endDate,
    availableCapacityHours: Number(d.totalCapacity ?? existing?.totalCapacity ?? 0),
    notes: d.notes ?? '',
    customFields: {
      ...(existing?.customFields ?? {}),
      productLine: d.productLine ?? '',
      shiftPlan: d.shiftPlan ?? '',
      planner: d.planner ?? '',
    },
  });

  const handleCreatePlan = async (planData: Partial<ProductionPlan>) => {
    await productionPlanService.createPlan(toPlanBody(planData));
    await reload();
  };

  const handleEditPlan = async (planData: Partial<ProductionPlan>) => {
    if (!selectedPlan) return;
    await productionPlanService.updatePlan(selectedPlan.id, toPlanBody(planData, selectedPlan));
    await reload();
  };

  const handleViewPlan = (plan: ProductionPlan) => {
    setSelectedPlan(plan);
    setIsViewModalOpen(true);
  };

  const handleEditClick = (plan: ProductionPlan) => {
    setSelectedPlan(plan);
    setIsEditModalOpen(true);
  };

  const handleExport = (format: string, filters: any) => {
    exportToCsv('production-plans', filteredPlans as unknown as Record<string, unknown>[]);
  };

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading production plans…
        </div>
      )}
      {actionError && (
        <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertTriangle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && plans.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No production plans found.
        </div>
      )}
      {/* Stats */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Active Plans</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.activePlans}</p>
              </div>
              <Calendar className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Capacity Used</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.avgCapacityUsed}%</p>
              </div>
              <TrendingUp className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Materials Ready</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.materialsReady}</p>
              </div>
              <Package className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">On Schedule</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.onSchedule}</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={() => setIsCreateModalOpen(true)}
          className="flex-shrink-0"
        >
          <Plus />
          <span>Create Plan</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search production plans..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Status</option>
          <option value="draft">Draft</option>
          <option value="scheduled">Scheduled</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <Button
          variant="outline"
          onClick={() => setIsExportModalOpen(true)}
        >
          <Download />
          <span>Export</span>
        </Button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Plan Details</th>
                <th>Product Line</th>
                <th>Schedule</th>
                <th>Capacity</th>
                <th>Materials</th>
                <th>Work Orders</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPlans.map((plan) => (
                <tr key={plan.id}>
                  <td>
                    <div className="flex items-start space-x-3">
                      <div>
                        <div className="font-semibold text-gray-900">{plan.planNumber}</div>
                        <div className="text-gray-600">{plan.planName}</div>
                        <div className="text-xs text-gray-500 mt-0.5">By {plan.planner}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{plan.productLine}</div>
                    <div className="text-gray-500">{plan.shiftPlan}</div>
                  </td>
                  <td>
                    <div className="space-y-1">
                      <div className="flex items-center text-xs text-gray-600">
                        <Calendar className="h-3 w-3 mr-1" />
                        <span>Start: {plan.startDate}</span>
                      </div>
                      <div className="flex items-center text-xs text-blue-600">
                        <Calendar className="h-3 w-3 mr-1" />
                        <span>End: {plan.endDate}</span>
                      </div>
                      <div className="flex items-center text-xs text-green-600">
                        <Activity className="h-3 w-3 mr-1" />
                        <span>On Track: {plan.onSchedulePercentage}%</span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="w-full">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-gray-700">
                          {plan.usedCapacity}/{plan.totalCapacity} {plan.capacityUnit}
                        </span>
                        <span className="font-semibold text-blue-600">
                          {(plan.totalCapacity > 0 ? percentOf(plan.usedCapacity, plan.totalCapacity) : 0)}%
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className="h-2 rounded-full bg-blue-500"
                          style={{ width: `${plan.totalCapacity > 0 ? Math.min(100, (plan.usedCapacity / plan.totalCapacity) * 100) : 0}%` }}
                        ></div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Package className="h-4 w-4 text-gray-400" />
                      <span className="font-semibold text-gray-900">
                        {plan.materialsReady}/{plan.materialsRequired}
                      </span>
                    </div>
                    <div className="text-xs text-gray-500 mt-0.5">
                      {(plan.materialsRequired > 0 ? percentOf(plan.materialsReady, plan.materialsRequired) : 0)}% Ready
                    </div>
                  </td>
                  <td>
                    <div className="font-semibold text-gray-900">
                      {plan.workOrdersCompleted}/{plan.workOrdersTotal}
                    </div>
                    <div className="text-xs text-gray-500">
                      {(plan.workOrdersTotal > 0 ? percentOf(plan.workOrdersCompleted, plan.workOrdersTotal) : 0)}% Complete
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[plan.status]}`}>
                      {statusLabels[plan.status]}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleViewPlan(plan);
                        }}
                      >
                        <Eye />
                        <span>View</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleEditClick(plan);
                        }}
                      >
                        <Edit />
                        <span>Edit</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(plan.id);
                        }}
                        className="text-red-700"
                      >
                        <Trash2 />
                        <span>Delete</span>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {/* Pagination */}
      </div>

      {/* Modals */}
      <PlanModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSave={handleCreatePlan}
      />

      <PlanModal
        key={selectedPlan?.id ?? 'edit'}
        isOpen={isEditModalOpen}
        onClose={() => {
          setIsEditModalOpen(false);
          setSelectedPlan(null);
        }}
        plan={selectedPlan}
        onSave={handleEditPlan}
      />

      <ViewPlanModal
        isOpen={isViewModalOpen}
        onClose={() => {
          setIsViewModalOpen(false);
          setSelectedPlan(null);
        }}
        plan={selectedPlan}
      />

      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        onExport={handleExport}
      />
    </div>
  );
}
