'use client';

import { Button } from '@/components/ui/button';
import { dateTimeText, percentOf } from '@/lib/date-text';
import { useEffect, useState } from 'react';
import { workOrderService } from '@/services/work-order.service';
import {
  X,
  Factory,
  Package,
  Users,
  Clock,
  TrendingUp,
  Activity,
  Download,
  CheckCircle,
  AlertTriangle,
  Plus,
  Trash2,
} from 'lucide-react';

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
  /** MRP shortages recorded on the plan. */
  shortages?: { itemCode?: string; itemName?: string; requiredQuantity?: number; availableQuantity?: number; shortageQuantity?: number; uom?: string }[];
}

interface WorkOrder {
  id: string;
  woNumber: string;
  product: string;
  quantity: number;
  status: string;
  startDate: string;
  endDate: string;
}

interface Material {
  id: string;
  itemCode: string;
  itemName: string;
  requiredQty: number;
  availableQty: number;
  unit: string;
  status: 'available' | 'partial' | 'unavailable';
}

// Create/Edit Plan Modal
interface PlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  plan?: ProductionPlan | null;
  /** Saves through the API; a rejection keeps the dialog open with its message. */
  onSave: (plan: Partial<ProductionPlan>) => Promise<void>;
}

export function PlanModal({ isOpen, onClose, plan, onSave }: PlanModalProps) {
  const [formData, setFormData] = useState({
    planNumber: plan?.planNumber || '',
    planName: plan?.planName || '',
    productLine: plan?.productLine || '',
    startDate: plan?.startDate || '',
    endDate: plan?.endDate || '',
    totalCapacity: plan?.totalCapacity || 0,
    shiftPlan: plan?.shiftPlan || '2 Shifts - Day & Evening',
    planner: plan?.planner || '',
    notes: plan?.notes || '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSave(formData);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the plan');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold">{plan ? 'Edit Production Plan' : 'Create New Production Plan'}</h2>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-3">
          {/* Basic Information */}
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
              Basic Information
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Plan Number *</label>
                <input
                  type="text"
                  required
                  value={formData.planNumber}
                  onChange={(e) => setFormData({ ...formData, planNumber: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="PPG-2025-W42"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Plan Name *</label>
                <input
                  type="text"
                  required
                  value={formData.planName}
                  onChange={(e) => setFormData({ ...formData, planName: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Week 42 - Commercial Kitchen Production"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Product Line</label>
                <input
                  type="text"
                  value={formData.productLine}
                  onChange={(e) => setFormData({ ...formData, productLine: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Line or product family"
                />
              </div>
            </div>
          </div>

          {/* Schedule Information */}
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
              Schedule & Capacity
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Start Date *</label>
                <input
                  type="date"
                  required
                  value={formData.startDate}
                  onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">End Date *</label>
                <input
                  type="date"
                  required
                  value={formData.endDate}
                  onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Available Capacity (hours)</label>
                <input
                  type="number"
                  min={0}
                  value={formData.totalCapacity}
                  onChange={(e) => setFormData({ ...formData, totalCapacity: Number(e.target.value) || 0 })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Shift Plan *</label>
                <select
                  value={formData.shiftPlan}
                  onChange={(e) => setFormData({ ...formData, shiftPlan: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="1 Shift - Day">1 Shift - Day</option>
                  <option value="2 Shifts - Day & Evening">2 Shifts - Day & Evening</option>
                  <option value="2 Shifts - Day & Night">2 Shifts - Day & Night</option>
                  <option value="3 Shifts - 24x7">3 Shifts - 24x7</option>
                </select>
              </div>
            </div>
          </div>

          {/* Additional Information */}
          <div className="mb-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
              Additional Information
            </h3>
            <div className="grid grid-cols-1 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Planner</label>
                <input
                  type="text"
                  value={formData.planner}
                  onChange={(e) => setFormData({ ...formData, planner: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="John Planning"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  rows={3}
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Enter any notes or special instructions..."
                />
              </div>
            </div>
          </div>

          {error && (
            <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end space-x-3 pt-3 border-t border-gray-200">
            <Button
              variant="outline"
              type="button"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
            >
              {saving ? 'Saving...' : plan ? 'Update Plan' : 'Create Plan'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

// View Plan Details Modal
interface ViewPlanModalProps {
  isOpen: boolean;
  onClose: () => void;
  plan: ProductionPlan | null;
}

export function ViewPlanModal({ isOpen, onClose, plan }: ViewPlanModalProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'workorders' | 'materials' | 'timeline'>('overview');
  const [workOrders, setWorkOrders] = useState<WorkOrder[]>([]);
  const [woError, setWoError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !plan?.id) return;
    let cancelled = false;
    setWoError(null);
    workOrderService
      .getAllWorkOrders({ productionPlanId: plan.id })
      .then((rows) => {
        if (cancelled) return;
        setWorkOrders(
          rows.map((wo) => ({
            id: wo.id,
            woNumber: wo.workOrderNumber,
            product: wo.productName,
            quantity: wo.plannedQuantity,
            status: String(wo.status),
            startDate: (wo.plannedStartDate ?? '').slice(0, 10),
            endDate: (wo.plannedEndDate ?? '').slice(0, 10),
          })),
        );
      })
      .catch((e) => {
        if (!cancelled) setWoError(e instanceof Error ? e.message : 'Could not load work orders');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, plan?.id]);

  if (!isOpen || !plan) return null;

  const capacityPercentage = (plan.totalCapacity > 0 ? percentOf(plan.usedCapacity, plan.totalCapacity) : 0);
  const materialsPercentage = (plan.materialsRequired > 0 ? percentOf(plan.materialsReady, plan.materialsRequired) : 0);
  const completionPercentage = (plan.workOrdersTotal > 0 ? percentOf(plan.workOrdersCompleted, plan.workOrdersTotal) : 0);

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg w-full max-h-[90vh] overflow-y-auto">
        <div className="sticky top-0 px-3 py-2 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
          <div>
            <h2 className="text-base font-semibold">{plan.planNumber}</h2>
            <p className="text-sm opacity-90">{plan.planName}</p>
          </div>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="border-b border-gray-200 px-3">
          <div className="flex space-x-3">
            <button
              onClick={() => setActiveTab('overview')}
              className={`py-3 px-1 border-b-2 font-medium text-sm ${
                activeTab === 'overview'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              Overview
            </button>
            <button
              onClick={() => setActiveTab('workorders')}
              className={`py-3 px-1 border-b-2 font-medium text-sm ${
                activeTab === 'workorders'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              Work Orders ({plan.workOrdersTotal})
            </button>
            <button
              onClick={() => setActiveTab('materials')}
              className={`py-3 px-1 border-b-2 font-medium text-sm ${
                activeTab === 'materials'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              Materials ({plan.materialsRequired})
            </button>
            <button
              onClick={() => setActiveTab('timeline')}
              className={`py-3 px-1 border-b-2 font-medium text-sm ${
                activeTab === 'timeline'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              Timeline
            </button>
          </div>
        </div>

        <div className="p-3">
          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <div className="space-y-2">
              {/* Key Metrics */}
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-600">Capacity Utilization</span>
                    <TrendingUp className="h-4 w-4 text-gray-400" />
                  </div>
                  <div className="text-xl font-semibold text-gray-900">{capacityPercentage}%</div>
                  <div className="text-xs text-gray-600 mt-1">
                    {plan.usedCapacity}/{plan.totalCapacity} {plan.capacityUnit}
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2 mt-2">
                    <div className="h-2 rounded-full bg-blue-600" style={{ width: `${capacityPercentage}%` }}></div>
                  </div>
                </div>

                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-600">Materials Readiness</span>
                    <Package className="h-4 w-4 text-gray-400" />
                  </div>
                  <div className="text-xl font-semibold text-gray-900">{materialsPercentage}%</div>
                  <div className="text-xs text-gray-600 mt-1">
                    {plan.materialsReady}/{plan.materialsRequired} items ready
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2 mt-2">
                    <div className="h-2 rounded-full bg-green-600" style={{ width: `${materialsPercentage}%` }}></div>
                  </div>
                </div>

                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-600">Work Orders Progress</span>
                    <Activity className="h-4 w-4 text-gray-400" />
                  </div>
                  <div className="text-xl font-semibold text-gray-900">{completionPercentage}%</div>
                  <div className="text-xs text-gray-600 mt-1">
                    {plan.workOrdersCompleted}/{plan.workOrdersTotal} completed
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2 mt-2">
                    <div className="h-2 rounded-full bg-purple-600" style={{ width: `${completionPercentage}%` }}></div>
                  </div>
                </div>
              </div>

              {/* Plan Details */}
              <div className="bg-gray-50 rounded-lg p-3">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">Plan Details</h3>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-sm font-medium text-gray-500">Product Line</label>
                    <p className="text-base font-semibold text-gray-900 mt-1">{plan.productLine}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Shift Plan</label>
                    <p className="text-base font-semibold text-gray-900 mt-1">{plan.shiftPlan}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Start Date</label>
                    <p className="text-base font-semibold text-gray-900 mt-1">{plan.startDate}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">End Date</label>
                    <p className="text-base font-semibold text-gray-900 mt-1">{plan.endDate}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">Planner</label>
                    <p className="text-base font-semibold text-gray-900 mt-1">{plan.planner}</p>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-500">On Schedule</label>
                    <p className="text-base font-semibold text-green-600 mt-1">{plan.onSchedulePercentage}%</p>
                  </div>
                </div>
              </div>

              {/* Notes */}
              {plan.notes && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3">
                  <h3 className="text-sm font-semibold text-yellow-900 mb-2">Notes</h3>
                  <p className="text-sm text-yellow-800">{plan.notes}</p>
                </div>
              )}
            </div>
          )}

          {/* Work Orders Tab */}
          {activeTab === 'workorders' && (
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Work Orders</h3>
              <div className="space-y-2">
                {woError && <p className="text-sm text-red-600">{woError}</p>}
                {!woError && workOrders.length === 0 && (
                  <p className="text-sm text-gray-500">No work orders have been released from this plan yet.</p>
                )}
                {workOrders.map((wo) => (
                  <div key={wo.id} className="border border-gray-200 rounded-lg p-3 hover:bg-gray-50">
                    <div className="flex items-center justify-between">
                      <div className="flex-1">
                        <div className="flex items-center space-x-3">
                          <span className="font-semibold text-gray-900">{wo.woNumber}</span>
                          <span
                            className={`px-1.5 py-0.5 text-xs font-semibold rounded ${
                              wo.status === 'Completed'
                                ? 'bg-green-100 text-green-700'
                                : wo.status === 'In Progress'
                                ? 'bg-yellow-100 text-yellow-700'
                                : 'bg-blue-100 text-blue-700'
                            }`}
                          >
                            {wo.status}
                          </span>
                        </div>
                        <p className="text-sm text-gray-600 mt-1">{wo.product}</p>
                        <div className="flex items-center space-x-3 mt-2 text-xs text-gray-500">
                          <span>Qty: {wo.quantity}</span>
                          <span>Start: {wo.startDate}</span>
                          <span>End: {wo.endDate}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Materials Tab */}
          {activeTab === 'materials' && (
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Materials Requirement</h3>
              <div className="space-y-2">
                <p className="text-sm text-gray-600">
                  {plan.materialsRequired} component{plan.materialsRequired === 1 ? '' : 's'} required by the last MRP run, {plan.shortages?.length ?? 0} short.
                </p>
                {(plan.shortages ?? []).map((m, i) => (
                  <div key={`${m.itemCode ?? i}`} className="border border-red-200 bg-red-50 rounded-lg p-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="font-mono text-sm text-gray-600">{m.itemCode ?? '—'}</span>
                        <p className="text-base font-semibold text-gray-900">{m.itemName ?? 'Component'}</p>
                        <div className="flex items-center space-x-3 mt-1 text-sm text-gray-600">
                          {m.requiredQuantity != null && <span>Required: <span className="font-semibold">{m.requiredQuantity} {m.uom ?? ''}</span></span>}
                          {m.availableQuantity != null && <span>Available: <span className="font-semibold">{m.availableQuantity} {m.uom ?? ''}</span></span>}
                          {m.shortageQuantity != null && <span>Short: <span className="font-semibold text-red-700">{m.shortageQuantity} {m.uom ?? ''}</span></span>}
                        </div>
                      </div>
                      <AlertTriangle className="h-4 w-4 text-red-600" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Timeline Tab */}
          {activeTab === 'timeline' && (
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Production Timeline</h3>
              <div className="space-y-2">
                {(plan.events ?? []).length === 0 && <p className="text-sm text-gray-500">No steps recorded yet.</p>}
                {(plan.events ?? []).map((e) => (
                  <div key={e.label} className="flex items-start space-x-3">
                    <div className="flex-shrink-0 mt-1">
                      <div className="flex-shrink-0 text-gray-400">
                        <CheckCircle className="h-4 w-4" />
                      </div>
                    </div>
                    <div className="flex-1">
                      <p className="font-semibold text-gray-900">{e.label}</p>
                      <p className="text-xs text-gray-500 mt-1">
                        {dateTimeText(e.at)}
                        {e.by ? ` · ${e.by}` : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// Export Modal
interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExport: (format: string, filters: any) => void;
}

export function ExportModal({ isOpen, onClose, onExport }: ExportModalProps) {
  const [exportFormat, setExportFormat] = useState('csv');
  const [includeCompleted, setIncludeCompleted] = useState(true);
  const [includeScheduled, setIncludeScheduled] = useState(true);
  const [includeInProgress, setIncludeInProgress] = useState(true);
  const [includeDraft, setIncludeDraft] = useState(false);

  if (!isOpen) return null;

  const handleExport = () => {
    const filters = {
      includeCompleted,
      includeScheduled,
      includeInProgress,
      includeDraft,
    };
    onExport(exportFormat, filters);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
      <div className="bg-white rounded-lg max-w-md w-full">
        <div className="px-3 py-2 flex items-center justify-between rounded-t-lg bg-white border-b border-gray-200 text-gray-900">
          <h2 className="text-base font-semibold">Export Production Plans</h2>
          <button onClick={onClose} className="text-gray-900 hover:bg-gray-100 rounded-lg p-1">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-3">
          {/* Export Format */}
          <div className="mb-3">
            <label className="block text-sm font-medium text-gray-700 mb-3">Export Format</label>
            <div className="space-y-2">
              <label className="flex items-center space-x-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer">
                <input
                  type="radio"
                  value="csv"
                  checked={exportFormat === 'csv'}
                  onChange={(e) => setExportFormat(e.target.value)}
                  className="text-blue-600"
                />
                <div className="flex-1">
                  <p className="font-medium text-gray-900">CSV</p>
                  <p className="text-xs text-gray-500">Comma-separated values for Excel/Sheets</p>
                </div>
              </label>
              <label className="flex items-center space-x-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer">
                <input
                  type="radio"
                  value="excel"
                  checked={exportFormat === 'excel'}
                  onChange={(e) => setExportFormat(e.target.value)}
                  className="text-blue-600"
                />
                <div className="flex-1">
                  <p className="font-medium text-gray-900">Excel</p>
                  <p className="text-xs text-gray-500">Microsoft Excel format (.xlsx)</p>
                </div>
              </label>
              <label className="flex items-center space-x-3 p-3 border border-gray-200 rounded-lg hover:bg-gray-50 cursor-pointer">
                <input
                  type="radio"
                  value="pdf"
                  checked={exportFormat === 'pdf'}
                  onChange={(e) => setExportFormat(e.target.value)}
                  className="text-blue-600"
                />
                <div className="flex-1">
                  <p className="font-medium text-gray-900">PDF</p>
                  <p className="text-xs text-gray-500">Portable Document Format</p>
                </div>
              </label>
            </div>
          </div>

          {/* Filter Options */}
          <div className="mb-3">
            <label className="block text-sm font-medium text-gray-700 mb-3">Include Status</label>
            <div className="space-y-2">
              <label className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  checked={includeCompleted}
                  onChange={(e) => setIncludeCompleted(e.target.checked)}
                  className="rounded text-blue-600"
                />
                <span className="text-sm text-gray-700">Completed Plans</span>
              </label>
              <label className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  checked={includeScheduled}
                  onChange={(e) => setIncludeScheduled(e.target.checked)}
                  className="rounded text-blue-600"
                />
                <span className="text-sm text-gray-700">Scheduled Plans</span>
              </label>
              <label className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  checked={includeInProgress}
                  onChange={(e) => setIncludeInProgress(e.target.checked)}
                  className="rounded text-blue-600"
                />
                <span className="text-sm text-gray-700">In Progress Plans</span>
              </label>
              <label className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  checked={includeDraft}
                  onChange={(e) => setIncludeDraft(e.target.checked)}
                  className="rounded text-blue-600"
                />
                <span className="text-sm text-gray-700">Draft Plans</span>
              </label>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end space-x-3">
            <Button
              variant="outline"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              onClick={handleExport}
            >
              <Download />
              <span>Export</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
