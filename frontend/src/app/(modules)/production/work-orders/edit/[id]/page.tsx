'use client';

import { listStart } from '@/lib/option-lists';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useParams } from 'next/navigation';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { workOrderService } from '@/services/work-order.service';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  ArrowLeft,
  Save,
  X,
  Plus,
  Calendar,
  AlertCircle,
  Banknote,
} from 'lucide-react';
import { companyCurrency } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
import { RecordOptions, useRecords } from '@/components/ui/RecordOptions';

// TypeScript Interfaces
interface WorkOrderFormData {
  woNumber: string;
  productCode: string;
  productName: string;
  productDescription: string;
  quantity: string;
  uom: string;
  salesOrderRef: string;
  customerName: string;
  dueDate: string;
  priority: string;
  plannedStartDate: string;
  plannedEndDate: string;
  workCenter: string;
  secondaryWorkCenters: string[];
  shift: string;
  supervisor: string;
  foreman: string;
  bomRef: string;
  routingRef: string;
  specialInstructions: string;
  estimatedMaterialCost: string;
  estimatedLaborCost: string;
  estimatedOverheadCost: string;
}

const text = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const day = (v: unknown) => text(v).slice(0, 10);
const amount = (v: unknown) => (v === null || v === undefined || v === '' ? '' : String(Number(v)));

/** The form for a saved work order. Shift and people are kept in customFields. */
function toForm(r: any): WorkOrderFormData {
  const kept = r.customFields ?? {};
  return {
    woNumber: text(r.workOrderNumber),
    productCode: text(r.itemCode),
    productName: text(r.itemName),
    productDescription: text(r.description),
    quantity: amount(r.plannedQuantity),
    uom: text(r.uom),
    salesOrderRef: text(r.salesOrderNumber),
    customerName: text(r.customerName),
    dueDate: day(r.requiredByDate),
    priority: text(r.priority),
    plannedStartDate: day(r.plannedStartDate),
    plannedEndDate: day(r.plannedEndDate),
    workCenter: text(r.workCenterCode),
    secondaryWorkCenters: Array.isArray(kept.secondaryWorkCenters) ? kept.secondaryWorkCenters : [],
    shift: text(kept.shift),
    supervisor: text(kept.supervisor),
    foreman: text(kept.foreman),
    bomRef: text(r.bomCode),
    routingRef: text(r.routingCode),
    specialInstructions: text(r.notes),
    estimatedMaterialCost: amount(r.estimatedMaterialCost),
    estimatedLaborCost: amount(r.estimatedLaborCost),
    estimatedOverheadCost: amount(r.estimatedOverheadCost),
  };
}

export default function EditWorkOrderPage() {
  const router = useRouter();
  const params = useParams();
  const workOrderId = params.id as string;

  // Populated only from real fetched data — no mock fallback.
  const emptyFormData: WorkOrderFormData = {
    woNumber: '',
    productCode: '',
    productName: '',
    productDescription: '',
    quantity: '',
    uom: listStart('units'),
    salesOrderRef: '',
    customerName: '',
    dueDate: '',
    priority: '',
    plannedStartDate: '',
    plannedEndDate: '',
    workCenter: '',
    secondaryWorkCenters: [],
    shift: '',
    supervisor: '',
    foreman: '',
    bomRef: '',
    routingRef: '',
    specialInstructions: '',
    estimatedMaterialCost: '',
    estimatedLaborCost: '',
    estimatedOverheadCost: '',
  };

  const [formData, setFormData] = useState<WorkOrderFormData>(emptyFormData);

  const workCenterRows = useRecords('workCenters').rows;
  const workCenters = workCenterRows.map((w) => w.name);
  const [customFields, setCustomFields] = useState<Record<string, unknown>>({});
  const [selectedSecondaryWC, setSelectedSecondaryWC] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setNotFound(false);
    ProductionOrphanService.getWorkOrder(workOrderId)
      .then((data) => {
        if (cancelled) return;
        if (!data || (typeof data === 'object' && Object.keys(data).length === 0)) {
          setNotFound(true);
          return;
        }
        setFormData(toForm(data));
        setCustomFields((data as any).customFields ?? {});
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e?.message || 'Failed to load work order');
          setNotFound(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workOrderId]);

  const updateFormData = (field: keyof WorkOrderFormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const addSecondaryWorkCenter = () => {
    if (selectedSecondaryWC && !formData.secondaryWorkCenters.includes(selectedSecondaryWC)) {
      updateFormData('secondaryWorkCenters', [...formData.secondaryWorkCenters, selectedSecondaryWC]);
      setSelectedSecondaryWC('');
    }
  };

  const removeSecondaryWorkCenter = (wc: string) => {
    updateFormData('secondaryWorkCenters', (formData.secondaryWorkCenters ?? []).filter(w => w !== wc));
  };

  const calculateTotalCost = () => {
    const material = parseFloat(formData.estimatedMaterialCost) || 0;
    const labor = parseFloat(formData.estimatedLaborCost) || 0;
    const overhead = parseFloat(formData.estimatedOverheadCost) || 0;
    return material + labor + overhead;
  };

  const handleSubmit = async () => {
    setSaving(true);
    setError(null);
    try {
      const plannedQuantity = Number(formData.quantity);
      if (!(plannedQuantity > 0)) throw new Error('Enter a quantity above 0');
      if (!formData.plannedStartDate || !formData.plannedEndDate) {
        throw new Error('Enter the planned start and end dates');
      }
      const center = workCenterRows.find((w) => w.code === formData.workCenter);
      const payload: Record<string, unknown> = {
        priority: formData.priority || undefined,
        plannedQuantity,
        plannedStartDate: formData.plannedStartDate,
        plannedEndDate: formData.plannedEndDate,
        requiredByDate: formData.dueDate || undefined,
        notes: formData.specialInstructions,
        salesOrderNumber: formData.salesOrderRef,
        customerName: formData.customerName,
        description: formData.productDescription,
        uom: formData.uom || undefined,
        ...(center ? { workCenterId: center.id, workCenterCode: center.code } : {}),
        estimatedMaterialCost: Number(formData.estimatedMaterialCost) || 0,
        estimatedLaborCost: Number(formData.estimatedLaborCost) || 0,
        estimatedOverheadCost: Number(formData.estimatedOverheadCost) || 0,
        customFields: {
          ...customFields,
          secondaryWorkCenters: formData.secondaryWorkCenters,
          shift: formData.shift,
          supervisor: formData.supervisor,
          foreman: formData.foreman,
        },
      };
      await workOrderService.saveWorkOrderEdits(workOrderId, payload);
      router.push(`/production/work-orders/view/${workOrderId}`);
    } catch (e: any) {
      setError(e?.message || 'Failed to save work order');
    } finally {
      setSaving(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      maximumFractionDigits: 0,
    }).format(amount);
  };

  if (loading) {
    return (
      <div className="w-full h-screen flex items-center justify-center bg-gray-50">
        <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          Loading work order…
        </div>
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="w-full h-screen flex flex-col items-center justify-center bg-gray-50 px-3">
        <EmptyState
          icon={AlertCircle}
          title="Work order not found"
          description={error || `No work order exists for ID ${workOrderId}.`}
          action={{
            label: 'Back to Work Orders',
            onClick: () => router.push('/production/work-orders'),
            icon: ArrowLeft,
          }}
        />
      </div>
    );
  }

  return (
    <div className="w-full h-screen flex flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="px-3 py-2">
          {error && (
            <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </div>
          )}
          {/* Header */}
          <div className="mb-2">
            <button
              onClick={() => router.back()}
              className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
            >
              <ArrowLeft className="h-4 w-4" />
              <span className="font-medium">Back to Work Order</span>
            </button>

            <div className="flex items-center space-x-3">
              <div>
                <h1 className="text-xl font-semibold text-gray-900">Edit Work Order</h1>
                <p className="text-sm text-gray-600">Update work order information and production details</p>
              </div>
            </div>
          </div>

          {/* Form */}
          <div className="space-y-2">
            {/* Basic WO Details */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center">
                Work Order Details
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    WO Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.woNumber}
                    disabled
                    className="h-8 w-full bg-gray-100 text-gray-600 rounded border border-gray-300 px-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Sales Order Reference
                  </label>
                  <input
                    type="text"
                    value={formData.salesOrderRef}
                    onChange={(e) => updateFormData('salesOrderRef', e.target.value)}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    placeholder="Sales order reference"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Customer Name</label>
                  <input
                    type="text"
                    value={formData.customerName}
                    onChange={(e) => updateFormData('customerName', e.target.value)}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    placeholder="Customer name"
                  />
                </div>
              </div>
            </div>

            {/* Product Selection */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center">
                Product Selection
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Product Code <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.productCode}
                    disabled
                    className="h-8 w-full bg-gray-100 text-gray-600 rounded border border-gray-300 px-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Product Description</label>
                  <input
                    type="text"
                    value={formData.productDescription}
                    onChange={(e) => updateFormData('productDescription', e.target.value)}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Quantity to Produce <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    value={formData.quantity}
                    onChange={(e) => updateFormData('quantity', e.target.value)}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    placeholder="50"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">UOM</label>
                  <ListSelect list="units" keepEmpty
                    value={formData.uom}
                    onChange={(e) => updateFormData('uom', e.target.value)}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
                </div>
              </div>
            </div>

            {/* Dates & Priority */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center">
                Dates & Priority
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Due Date <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                      type="date"
                      value={formData.dueDate}
                      onChange={(e) => updateFormData('dueDate', e.target.value)}
                      className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Priority <span className="text-red-500">*</span>
                  </label>
                  <ListSelect list="work_order_priority" keepEmpty
                    value={formData.priority}
                    onChange={(e) => updateFormData('priority', e.target.value as any)}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Planned Start Date</label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                      type="date"
                      value={formData.plannedStartDate}
                      onChange={(e) => updateFormData('plannedStartDate', e.target.value)}
                      className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Planned End Date</label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                      type="date"
                      value={formData.plannedEndDate}
                      onChange={(e) => updateFormData('plannedEndDate', e.target.value)}
                      className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Work Centers & Personnel */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center">
                Work Centers & Personnel
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Primary Work Center <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.workCenter}
                    onChange={(e) => updateFormData('workCenter', e.target.value)}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  >
                      <option value="">Select work center</option>
                    <RecordOptions of="workCenters" by="code" value={formData.workCenter} />
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Secondary Work Centers</label>
                  <div className="flex space-x-2">
                    <select
                      value={selectedSecondaryWC}
                      onChange={(e) => setSelectedSecondaryWC(e.target.value)}
                      className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="">Select to add</option>
                      {workCenters.filter(wc => wc !== workCenterRows.find((w) => w.code === formData.workCenter)?.name && !formData.secondaryWorkCenters.includes(wc)).map(wc => (
                        <option key={wc} value={wc}>{wc}</option>
                      ))}
                    </select>
                    <Button
                      onClick={addSecondaryWorkCenter}
                    >
                      <Plus />
                    </Button>
                  </div>
                  {(formData.secondaryWorkCenters ?? []).length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {(formData.secondaryWorkCenters ?? []).map(wc => (
                        <span key={wc} className="inline-flex items-center px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs">
                          {wc}
                          <button
                            onClick={() => removeSecondaryWorkCenter(wc)}
                            className="ml-2 text-blue-700 hover:text-blue-900"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Shift</label>
                  <ListSelect list="production_work_orders_shift" keepEmpty
                    value={formData.shift}
                    onChange={(e) => updateFormData('shift', e.target.value)}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Supervisor</label>
                  <input
                    type="text"
                    value={formData.supervisor}
                    onChange={(e) => updateFormData('supervisor', e.target.value)}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    placeholder="Supervisor name"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Foreman</label>
                  <input
                    type="text"
                    value={formData.foreman}
                    onChange={(e) => updateFormData('foreman', e.target.value)}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    placeholder="Foreman name"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">BOM Reference</label>
                  <input
                    type="text"
                    value={formData.bomRef}
                    disabled
                    className="h-8 w-full bg-gray-100 text-gray-600 rounded border border-gray-300 px-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Routing Reference</label>
                  <input
                    type="text"
                    value={formData.routingRef}
                    disabled
                    className="h-8 w-full bg-gray-100 text-gray-600 rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Materials and operations are generated from the BOM and routing */}
            <div className="bg-white rounded-lg border border-gray-200 p-3 text-sm text-gray-600">
              Materials and operations come from the bill of materials and the routing of this work order.
              Change them on the{' '}
              <Link href="/production/bom" className="text-blue-700 hover:underline">bill of materials</Link> or in{' '}
              <Link href="/production/settings/routing" className="text-blue-700 hover:underline">routings</Link>.
            </div>

            {/* Cost Estimation */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center">
                Cost Estimation
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Estimated Material Cost</label>
                  <div className="relative">
                    <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                      type="number"
                      value={formData.estimatedMaterialCost}
                      onChange={(e) => updateFormData('estimatedMaterialCost', e.target.value)}
                      className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                      placeholder="145000"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Estimated Labor Cost</label>
                  <div className="relative">
                    <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                      type="number"
                      value={formData.estimatedLaborCost}
                      onChange={(e) => updateFormData('estimatedLaborCost', e.target.value)}
                      className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                      placeholder="35000"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Estimated Overhead Cost</label>
                  <div className="relative">
                    <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                    <input
                      type="number"
                      value={formData.estimatedOverheadCost}
                      onChange={(e) => updateFormData('estimatedOverheadCost', e.target.value)}
                      className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                      placeholder="22000"
                    />
                  </div>
                </div>
              </div>

              <div className="mt-3 rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex justify-between items-center">
                  <span className="text-base font-semibold text-gray-900">Total Estimated Cost:</span>
                  <span className="text-xl font-semibold text-gray-900">
                    {formatCurrency(calculateTotalCost())}
                  </span>
                </div>
              </div>
            </div>

            {/* Special Instructions */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center">
                Special Instructions
              </h2>
              <textarea
                value={formData.specialInstructions}
                onChange={(e) => updateFormData('specialInstructions', e.target.value)}
                rows={4}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                placeholder="Enter any special instructions, quality requirements, or customer-specific requirements..."
              />
            </div>
          </div>
        </div>
      </div>

      {/* Fixed Footer */}
      <div className="border-t border-gray-200 bg-white px-3 py-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            onClick={() => router.back()}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={saving}
          >
            <Save />
            <span>{saving ? 'Saving…' : 'Save Changes'}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
