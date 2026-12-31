'use client';

import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { costEstimateService } from '@/services/estimation-cost-estimate.service';
import {
  ArrowLeft,
  Save,
  Banknote,
  Package,
  Plus,
  Trash2,
  Copy,
  Calculator,
  Percent,
} from 'lucide-react';
import { companyCurrency, currencySign } from '@/lib/currency';
import { CurrencyOptions } from '@/components/ui/CurrencyOptions';
import { COST_CATEGORIES, costFigures, fromLines, toLines, type CostFormItem } from '@/lib/costing-form';
import { costLines } from '@/components/estimation/costing-view';
import { ListSelect } from '@/components/ui/ListSelect';

type CostItem = CostFormItem;

interface CostingFormData {
  costingNumber: string;
  boqNumber: string;
  projectName: string;
  clientName: string;
  status: 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'converted_to_order';
  currency: string;
  manufacturingOverheadPercent: number;
  administrativeOverheadPercent: number;
  profitMarginPercent: number;
  notes: string;
  items: CostItem[];
  // Calculated fields
  totalMaterialCost: number;
  totalLaborCost: number;
  totalEquipmentCost: number;
  totalOverheadCost: number;
  totalSubcontractorCost: number;
  subtotalCost: number;
  totalCost: number;
  finalPrice: number;
  marginAmount: number;
}

export default function EditCostingPage() {
  const router = useRouter();
  const params = useParams();
  const costingId = params.id as string;

  const [formData, setFormData] = useState<CostingFormData>({
    costingNumber: '',
    boqNumber: '',
    projectName: '',
    clientName: '',
    status: 'draft',
    currency: companyCurrency(),
    manufacturingOverheadPercent: 15,
    administrativeOverheadPercent: 8,
    profitMarginPercent: 18,
    notes: '',
    items: [],
    totalMaterialCost: 0,
    totalLaborCost: 0,
    totalEquipmentCost: 0,
    totalOverheadCost: 0,
    totalSubcontractorCost: 0,
    subtotalCost: 0,
    totalCost: 0,
    finalPrice: 0,
    marginAmount: 0,
  });

  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await costEstimateService.findOne('default-company-id', costingId)) as any;
        if (!cancelled && raw) {
          const lines = fromLines(await costEstimateService.findItems(costingId));
          if (cancelled) return;
          setFormData((prev) => ({
            ...prev,
            costingNumber: raw.estimateNumber ?? prev.costingNumber,
            boqNumber: raw.boq?.boqNumber ?? '',
            projectName: raw.title ?? prev.projectName,
            clientName: raw.customerName ?? prev.clientName,
            status:
              (String(raw.status ?? '').toLowerCase().replace(/\s+/g, '_') as CostingFormData['status']) ||
              prev.status,
            currency: raw.currency ?? prev.currency,
            notes: raw.description ?? prev.notes,
            profitMarginPercent:
              raw.contingencyPercentage != null ? Number(raw.contingencyPercentage) : prev.profitMarginPercent,
            manufacturingOverheadPercent: Number(raw.manufacturingOverheadPercent) || 0,
            administrativeOverheadPercent: Number(raw.administrativeOverheadPercent) || 0,
            // An older estimate has its lines in the cost breakdown only.
            items: lines.length > 0 ? lines : costLines(raw),
          }));
        }
      } catch (err) {
        if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load costing');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [costingId]);

  useEffect(() => {
    calculateAllCosts();
  }, [formData.items, formData.manufacturingOverheadPercent, formData.administrativeOverheadPercent, formData.profitMarginPercent]);

  const updateFormData = (field: keyof CostingFormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const updateItem = (index: number, field: keyof CostItem, value: any) => {
    const updatedItems = [...formData.items];
    updatedItems[index] = { ...updatedItems[index], [field]: value };

    // Auto-calculate total cost
    if (field === 'quantity' || field === 'unitCost') {
      const item = updatedItems[index];
      updatedItems[index].totalCost = item.quantity * item.unitCost;
    }

    setFormData(prev => ({ ...prev, items: updatedItems }));
  };

  const addNewItem = () => {
    const newItem: CostItem = {
      id: Date.now().toString(),
      description: '',
      category: 'materials',
      quantity: 0,
      unit: 'No',
      unitCost: 0,
      totalCost: 0,
    };
    setFormData(prev => ({ ...prev, items: [...prev.items, newItem] }));
  };

  const removeItem = (index: number) => {
    if ((formData.items ?? []).length === 1) {
      alert('At least one cost item is required');
      return;
    }
    const updatedItems = (formData.items ?? []).filter((_, i) => i !== index);
    setFormData(prev => ({ ...prev, items: updatedItems }));
  };

  const duplicateItem = (index: number) => {
    const itemToCopy = { ...formData.items[index] };
    itemToCopy.id = Date.now().toString();
    const updatedItems = [...formData.items];
    updatedItems.splice(index + 1, 0, itemToCopy);
    setFormData(prev => ({ ...prev, items: updatedItems }));
  };

  const calculateAllCosts = () => {
    const items = formData.items;

    const sums = costFigures(items, {
      manufacturing: formData.manufacturingOverheadPercent,
      administrative: formData.administrativeOverheadPercent,
      margin: formData.profitMarginPercent,
    });
    setFormData(prev => ({
      ...prev,
      totalMaterialCost: sums.materials,
      totalLaborCost: sums.labor,
      totalEquipmentCost: sums.equipment,
      totalOverheadCost: sums.overhead,
      totalSubcontractorCost: sums.subcontractor,
      subtotalCost: sums.subtotal,
      totalCost: sums.total,
      finalPrice: sums.price,
      marginAmount: sums.margin,
    }));
  };

  const validateForm = (): boolean => {
    const newErrors: { [key: string]: string } = {};

    if (!formData.projectName.trim()) {
      newErrors.projectName = 'Project name is required';
    }
    if ((formData.items ?? []).length === 0) {
      newErrors.items = 'At least one cost item is required';
    }
    if (formData.profitMarginPercent < 0 || formData.profitMarginPercent > 100) {
      newErrors.profitMarginPercent = 'Profit margin must be between 0 and 100';
    }

    (formData.items ?? []).forEach((item, index) => {
      if (!item.description.trim()) {
        newErrors[`item_${index}_description`] = 'Description is required';
      }
      if (item.quantity <= 0) {
        newErrors[`item_${index}_quantity`] = 'Quantity must be greater than 0';
      }
      if (item.unitCost < 0) {
        newErrors[`item_${index}_unitCost`] = 'Unit cost cannot be negative';
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validateForm()) {
      setSaveError('Please fix the errors before saving');
      return;
    }

    setIsSaving(true);
    setSaveError(null);
    try {
      // The lines first: the server refuses them once the estimate is approved.
      await costEstimateService.replaceItems(costingId, toLines(formData.items));
      await costEstimateService.update('default-company-id', costingId, {
        title: formData.projectName,
        description: formData.notes,
        currency: formData.currency,
        customerName: formData.clientName,
        contingencyPercentage: formData.profitMarginPercent || 0,
        manufacturingOverheadPercent: formData.manufacturingOverheadPercent || 0,
        administrativeOverheadPercent: formData.administrativeOverheadPercent || 0,
      });
      router.push('/estimation/costing/view/' + costingId);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Failed to save changes');
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    if (confirm('Are you sure you want to cancel? Any unsaved changes will be lost.')) {
      router.back();
    }
  };

  const getCategoryColor = (category: string) => {
    const colors = {
      materials: 'bg-blue-100 text-blue-700',
      labor: 'bg-green-100 text-green-700',
      equipment: 'bg-orange-100 text-orange-700',
      overhead: 'bg-purple-100 text-purple-700',
      subcontractor: 'bg-yellow-100 text-yellow-700',
    };
    return colors[category as keyof typeof colors] || 'bg-gray-100 text-gray-700';
  };

  return (
    <div className="w-full h-screen flex flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="px-3 py-2">
          {isLoading && (
            <div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
              Loading costing...
            </div>
          )}
          {loadError && !isLoading && (
            <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {loadError}
            </div>
          )}
          {saveError && (
            <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {saveError}
            </div>
          )}
          {/* Header */}
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => router.back()}
              >
                <ArrowLeft />
              </Button>
              <div>
                <h1 className="text-xl font-semibold text-gray-900">Edit Cost Estimation</h1>
              </div>
            </div>
          </div>

          {!isLoading && !loadError && !/^(draft|rejected)$/.test(formData.status) && (
            <div className="mb-2 rounded-lg border border-yellow-200 bg-yellow-50 px-3 py-2 text-sm text-yellow-800">
              This estimate is {formData.status.replace(/_/g, ' ')}. Only a draft or rejected estimate can be changed; create a new version instead.
            </div>
          )}

          {/* Basic Information */}
          <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
            <div className="flex items-center space-x-3 mb-2">
              <Banknote className="h-4 w-4 text-blue-600" />
              <h2 className="text-base font-semibold text-gray-900">Basic Information</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Costing Number</label>
                <input
                  type="text"
                  value={formData.costingNumber}
                  className="h-8 w-full bg-gray-50 rounded border border-gray-300 px-2 text-sm"
                  disabled
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Linked BOQ</label>
                <input
                  type="text"
                  value={formData.boqNumber}
                  className="h-8 w-full bg-gray-50 rounded border border-gray-300 px-2 text-sm"
                  disabled
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Project Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.projectName}
                  onChange={(e) => updateFormData('projectName', e.target.value)}
                  className={`w-full px-4 py-2 border rounded-lg ${
                    errors.projectName ? 'border-red-500' : 'border-gray-300'
                  }`}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Client Name</label>
                <input
                  type="text"
                  value={formData.clientName}
                  onChange={(e) => updateFormData('clientName', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
                <input
                  type="text"
                  value={formData.status.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())}
                  readOnly
                  title="Changed by submitting, approving or rejecting"
                  className="h-8 w-full bg-gray-50 rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Currency</label>
                <select
                  value={formData.currency}
                  onChange={(e) => updateFormData('currency', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <CurrencyOptions />
                </select>
              </div>
            </div>
          </div>

          {/* Cost Items */}
          <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-3">
                <Package className="h-4 w-4 text-blue-600" />
                <h2 className="text-base font-semibold text-gray-900">Cost Items</h2>
              </div>
              <Button
                onClick={addNewItem}
              >
                <Plus />
                <span>Add Item</span>
              </Button>
            </div>

            <div className="overflow-x-auto">
              <table className="of-table">
                <thead>
                  <tr>
                    <th>Description *</th>
                    <th>Category</th>
                    <th>Unit</th>
                    <th className="text-right">Qty *</th>
                    <th className="text-right">Unit Cost *</th>
                    <th className="text-right">Total Cost</th>
                    <th className="text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(formData.items ?? []).map((item, index) => (
                    <tr key={item.id}>
                      <td>
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) => updateItem(index, 'description', e.target.value)}
                          className={`w-full min-w-[200px] px-2 py-1 border rounded ${
                            errors[`item_${index}_description`] ? 'border-red-500' : 'border-gray-300'
                          }`}
                          placeholder="Enter description"
                        />
                      </td>
                      <td>
                        <select
                          value={item.category}
                          onChange={(e) => updateItem(index, 'category', e.target.value)}
                          className="h-8 w-32 rounded border border-gray-300 px-2 text-sm"
                        >
                          {COST_CATEGORIES.map(cat => (
                            <option key={cat} value={cat}>{cat.charAt(0).toUpperCase() + cat.slice(1)}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <ListSelect list="units" keepEmpty
                          value={item.unit}
                          onChange={(e) => updateItem(index, 'unit', e.target.value)}
                          className="h-8 w-20 rounded border border-gray-300 px-2 text-sm" />
                      </td>
                      <td>
                        <input
                          type="number"
                          value={item.quantity}
                          onChange={(e) => updateItem(index, 'quantity', parseFloat(e.target.value) || 0)}
                          className={`w-24 px-2 py-1 text-right border rounded ${
                            errors[`item_${index}_quantity`] ? 'border-red-500' : 'border-gray-300'
                          }`}
                          min="0"
                          step="0.01"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          value={item.unitCost}
                          onChange={(e) => updateItem(index, 'unitCost', parseFloat(e.target.value) || 0)}
                          className={`w-32 px-2 py-1 text-right border rounded ${
                            errors[`item_${index}_unitCost`] ? 'border-red-500' : 'border-gray-300'
                          }`}
                          min="0"
                          step="0.01"
                        />
                      </td>
                      <td className="text-right">
                        <span className="font-semibold text-gray-900">
                          {currencySign(formData.currency)}{(item.totalCost ?? 0).toLocaleString()}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center justify-center space-x-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => duplicateItem(index)}
                            className="h-7 w-7"
                          >
                            <Copy />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => removeItem(index)}
                            className="text-red-700 h-7 w-7"
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Category Totals */}
            <div className="mt-3 grid grid-cols-1 md:grid-cols-4 gap-2">
              <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                <p className="text-xs font-medium text-blue-600 mb-1">Materials</p>
                <p className="text-base font-semibold text-blue-900">{currencySign(formData.currency)}{(formData.totalMaterialCost ?? 0).toLocaleString()}</p>
              </div>
              <div className="bg-green-50 rounded-lg p-3 border border-green-200">
                <p className="text-xs font-medium text-green-600 mb-1">Labor</p>
                <p className="text-base font-semibold text-green-900">{currencySign(formData.currency)}{(formData.totalLaborCost ?? 0).toLocaleString()}</p>
              </div>
              <div className="bg-orange-50 rounded-lg p-3 border border-orange-200">
                <p className="text-xs font-medium text-orange-600 mb-1">Equipment</p>
                <p className="text-base font-semibold text-orange-900">{currencySign(formData.currency)}{(formData.totalEquipmentCost ?? 0).toLocaleString()}</p>
              </div>
              <div className="bg-purple-50 rounded-lg p-3 border border-purple-200">
                <p className="text-xs font-medium text-purple-600 mb-1">Overhead</p>
                <p className="text-base font-semibold text-purple-900">{currencySign(formData.currency)}{(formData.totalOverheadCost ?? 0).toLocaleString()}</p>
              </div>
              {formData.totalSubcontractorCost > 0 && (
                <div className="bg-yellow-50 rounded-lg p-3 border border-yellow-200">
                  <p className="text-xs font-medium text-yellow-700 mb-1">Subcontractor</p>
                  <p className="text-base font-semibold text-yellow-900">{currencySign(formData.currency)}{formData.totalSubcontractorCost.toLocaleString()}</p>
                </div>
              )}
            </div>
          </div>

          {/* Overheads & Margins */}
          <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
            <div className="flex items-center space-x-3 mb-2">
              <Percent className="h-4 w-4 text-blue-600" />
              <h2 className="text-base font-semibold text-gray-900">Overheads & Profit Margin</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Manufacturing Overhead (%)
                </label>
                <input
                  type="number"
                  value={formData.manufacturingOverheadPercent}
                  onChange={(e) => updateFormData('manufacturingOverheadPercent', parseFloat(e.target.value) || 0)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  min="0"
                  max="100"
                  step="0.1"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Administrative Overhead (%)
                </label>
                <input
                  type="number"
                  value={formData.administrativeOverheadPercent}
                  onChange={(e) => updateFormData('administrativeOverheadPercent', parseFloat(e.target.value) || 0)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  min="0"
                  max="100"
                  step="0.1"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Profit Margin (%) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  value={formData.profitMarginPercent}
                  onChange={(e) => updateFormData('profitMarginPercent', parseFloat(e.target.value) || 0)}
                  className={`w-full px-4 py-2 border rounded-lg ${
                    errors.profitMarginPercent ? 'border-red-500' : 'border-gray-300'
                  }`}
                  min="0"
                  max="100"
                  step="0.1"
                />
                {errors.profitMarginPercent && (
                  <p className="mt-1 text-xs text-red-500">{errors.profitMarginPercent}</p>
                )}
              </div>
            </div>

            {/* Cost Summary */}
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="flex items-center space-x-3 mb-2">
                <Calculator className="h-4 w-4 text-blue-600" />
                <h3 className="text-sm font-semibold text-gray-900">Cost Calculation Summary</h3>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between py-2 border-b border-gray-300">
                  <span className="text-sm text-gray-700">Subtotal (All Items)</span>
                  <span className="text-sm font-semibold text-gray-900">{currencySign(formData.currency)}{(formData.subtotalCost ?? 0).toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-gray-300">
                  <span className="text-sm text-gray-700">Manufacturing Overhead ({formData.manufacturingOverheadPercent}%)</span>
                  <span className="text-sm font-semibold text-gray-900">
                    {currencySign(formData.currency)}{(formData.subtotalCost * formData.manufacturingOverheadPercent / 100).toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-gray-300">
                  <span className="text-sm text-gray-700">Administrative Overhead ({formData.administrativeOverheadPercent}%)</span>
                  <span className="text-sm font-semibold text-gray-900">
                    {currencySign(formData.currency)}{(formData.subtotalCost * formData.administrativeOverheadPercent / 100).toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2 border-b-2 border-gray-400">
                  <span className="text-base font-semibold text-gray-900">Total Cost</span>
                  <span className="text-base font-semibold text-blue-900">{currencySign(formData.currency)}{(formData.totalCost ?? 0).toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between py-2 border-b border-gray-300">
                  <span className="text-sm text-green-700">Profit Margin ({formData.profitMarginPercent}%)</span>
                  <span className="text-sm font-semibold text-green-900">{currencySign(formData.currency)}{(formData.marginAmount ?? 0).toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <span className="text-base font-semibold text-gray-600">Final Quoted Price</span>
                  <span className="text-xl font-semibold text-gray-900">{currencySign(formData.currency)}{(formData.finalPrice ?? 0).toLocaleString()}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Notes */}
          <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
            <label className="block text-sm font-medium text-gray-700 mb-2">Notes / Comments</label>
            <textarea
              value={formData.notes}
              onChange={(e) => updateFormData('notes', e.target.value)}
              rows={3}
              className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="Enter any notes or comments"
            />
          </div>
        </div>
      </div>

      {/* Fixed Footer */}
      <div className="border-t border-gray-200 bg-white px-3 py-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            onClick={handleCancel}
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={isSaving}
          >
            <Save />
            <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
