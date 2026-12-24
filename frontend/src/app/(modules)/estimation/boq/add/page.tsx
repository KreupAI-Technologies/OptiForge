'use client';

import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { estimationBOQService } from '@/services/estimation-boq.service';
import {
  ArrowLeft,
  Save,
  Building2,
  Package,
  Plus,
  Trash2,
  Copy,
  AlertCircle,
  Send,
} from 'lucide-react';
import { companyCurrency, currencySign } from '@/lib/currency';

interface BOQItem {
  id: string;
  itemNo: string;
  description: string;
  unit: string;
  quantity: number;
  unitRate: number;
  totalAmount: number;
  specifications: string;
  category: string;
}

interface BOQFormData {
  boqNumber: string;
  projectName: string;
  clientName: string;
  projectLocation: string;
  projectDuration: string;
  currency: string;
  estimatedValue: number;
  notes: string;
  items: BOQItem[];
}

const units = ['MT', 'Kg', 'Cum', 'Sqm', 'Sqft', 'Rmt', 'No', 'Set', 'Ltr', 'Box', 'Pcs', 'Hrs', 'Days'];
const categories = ['Structural', 'Civil Works', 'HVAC', 'Electrical', 'Plumbing', 'Finishes', 'Equipment', 'Labour', 'Other'];
const currencies = ['INR', 'USD', 'EUR', 'GBP'];

export default function AddBOQPage() {
  const router = useRouter();

  const [formData, setFormData] = useState<BOQFormData>({
    boqNumber: '',
    projectName: '',
    clientName: '',
    projectLocation: '',
    projectDuration: '',
    currency: companyCurrency(),
    estimatedValue: 0,
    notes: '',
    items: [
      {
        id: '1',
        itemNo: '',
        description: '',
        unit: 'No',
        quantity: 0,
        unitRate: 0,
        totalAmount: 0,
        specifications: '',
        category: 'Other'
      }
    ]
  });

  const [errors, setErrors] = useState<{ [key: string]: string }>({});
  const [isSaving, setIsSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const updateFormData = (field: keyof BOQFormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const updateItem = (index: number, field: keyof BOQItem, value: any) => {
    const updatedItems = [...formData.items];
    updatedItems[index] = { ...updatedItems[index], [field]: value };

    // Auto-calculate total amount
    if (field === 'quantity' || field === 'unitRate') {
      const item = updatedItems[index];
      updatedItems[index].totalAmount = item.quantity * item.unitRate;
    }

    setFormData(prev => ({ ...prev, items: updatedItems }));
    calculateEstimatedValue(updatedItems);
  };

  const addNewItem = () => {
    const newItem: BOQItem = {
      id: Date.now().toString(),
      itemNo: '',
      description: '',
      unit: 'No',
      quantity: 0,
      unitRate: 0,
      totalAmount: 0,
      specifications: '',
      category: 'Other'
    };
    setFormData(prev => ({ ...prev, items: [...prev.items, newItem] }));
  };

  const removeItem = (index: number) => {
    if ((formData.items ?? []).length === 1) {
      alert('At least one item is required');
      return;
    }
    const updatedItems = (formData.items ?? []).filter((_, i) => i !== index);
    setFormData(prev => ({ ...prev, items: updatedItems }));
    calculateEstimatedValue(updatedItems);
  };

  const duplicateItem = (index: number) => {
    const itemToCopy = { ...formData.items[index] };
    itemToCopy.id = Date.now().toString();
    itemToCopy.itemNo = '';
    const updatedItems = [...formData.items];
    updatedItems.splice(index + 1, 0, itemToCopy);
    setFormData(prev => ({ ...prev, items: updatedItems }));
    calculateEstimatedValue(updatedItems);
  };

  const calculateEstimatedValue = (items: BOQItem[]) => {
    const total = items.reduce((sum, item) => sum + (Number(item.totalAmount) || 0), 0);
    setFormData(prev => ({ ...prev, estimatedValue: total }));
  };

  const validateForm = (): boolean => {
    const newErrors: { [key: string]: string } = {};

    if (!formData.projectName.trim()) {
      newErrors.projectName = 'Project name is required';
    }
    if (!formData.clientName.trim()) {
      newErrors.clientName = 'Client name is required';
    }
    if ((formData.items ?? []).length === 0) {
      newErrors.items = 'At least one BOQ item is required';
    }

    (formData.items ?? []).forEach((item, index) => {
      if (!item.description.trim()) {
        newErrors[`item_${index}_description`] = 'Description is required';
      }
      if (item.quantity <= 0) {
        newErrors[`item_${index}_quantity`] = 'Quantity must be greater than 0';
      }
      if (item.unitRate <= 0) {
        newErrors[`item_${index}_unitRate`] = 'Unit rate must be greater than 0';
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const buildPayload = () => ({
    boq: {
      projectName: formData.projectName,
      clientName: formData.clientName,
      projectLocation: formData.projectLocation,
      projectDuration: formData.projectDuration,
      currency: formData.currency,
      estimatedValue: formData.estimatedValue,
      notes: formData.notes,
    },
    // `id` is only this screen's row key.
    items: formData.items.map(({ id: _rowKey, ...item }) => item),
  });

  const handleSaveAsDraft = async () => {
    setSubmitError(null);
    setIsSaving(true);
    try {
      await estimationBOQService.create(buildPayload() as any);
      router.push('/estimation/boq');
    } catch (error) {
      console.error('Error saving BOQ draft:', error);
      setSubmitError('Failed to save BOQ. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSubmit = async () => {
    if (!validateForm()) {
      setSubmitError('Please fix the errors before submitting.');
      return;
    }

    setSubmitError(null);
    setIsSaving(true);
    try {
      const created = (await estimationBOQService.create(buildPayload() as any)) as any;
      if (created?.id) {
        await estimationBOQService.submitForReview(created.id);
      }
      router.push('/estimation/boq');
    } catch (error) {
      console.error('Error submitting BOQ:', error);
      setSubmitError('Failed to submit BOQ. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancel = () => {
    if (confirm('Are you sure you want to cancel? All entered data will be lost.')) {
      router.back();
    }
  };

  return (
    <div className="w-full h-screen flex flex-col">
      <div className="flex-1 overflow-y-auto">
        <div className="px-3 py-2">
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
                <h1 className="text-xl font-semibold text-gray-900">Create New Bill of Quantities</h1>
                <p className="text-sm text-gray-600">Fill in the project details and BOQ items</p>
              </div>
            </div>
          </div>

          {/* Project Details Section */}
          <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
            <div className="flex items-center space-x-3 mb-2">
              <Building2 className="h-4 w-4 text-blue-600" />
              <h2 className="text-base font-semibold text-gray-900">Project Details</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  BOQ Number
                </label>
                <input
                  type="text"
                  value={formData.boqNumber}
                  readOnly
                  disabled
                  className="h-8 w-full bg-gray-50 rounded border border-gray-300 px-2 text-sm"
                  placeholder="Assigned on save"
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
                  className={`w-full px-4 py-2 border rounded-lg ${errors.projectName ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="Manufacturing Plant Expansion"
                />
                {errors.projectName && (
                  <p className="mt-1 text-xs text-red-500">{errors.projectName}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Client Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.clientName}
                  onChange={(e) => updateFormData('clientName', e.target.value)}
                  className={`w-full px-4 py-2 border rounded-lg ${errors.clientName ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="Tata Steel Ltd."
                />
                {errors.clientName && (
                  <p className="mt-1 text-xs text-red-500">{errors.clientName}</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Project Location</label>
                <input
                  type="text"
                  value={formData.projectLocation}
                  onChange={(e) => updateFormData('projectLocation', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Mumbai, Maharashtra"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Project Duration</label>
                <input
                  type="text"
                  value={formData.projectDuration}
                  onChange={(e) => updateFormData('projectDuration', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="12 months"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Currency</label>
                <select
                  value={formData.currency}
                  onChange={(e) => updateFormData('currency', e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  {currencies.map(curr => (
                    <option key={curr} value={curr}>{curr}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="mt-3">
              <label className="block text-sm font-medium text-gray-700 mb-2">Notes / Special Instructions</label>
              <textarea
                value={formData.notes}
                onChange={(e) => updateFormData('notes', e.target.value)}
                rows={3}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                placeholder="Enter any special instructions, terms, or conditions"
              />
            </div>
          </div>

          {/* BOQ Items Section */}
          <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-3">
                <Package className="h-4 w-4 text-blue-600" />
                <h2 className="text-base font-semibold text-gray-900">BOQ Items</h2>
              </div>
              <Button
                onClick={addNewItem}
              >
                <Plus />
                <span>Add Item</span>
              </Button>
            </div>

            {errors.items && (
              <div className="mb-2 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-2">
                <AlertCircle className="h-4 w-4 text-red-600 mt-0.5" />
                <p className="text-sm text-red-600">{errors.items}</p>
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="of-table">
                <thead>
                  <tr>
                    <th>Item No</th>
                    <th>Description *</th>
                    <th>Specifications</th>
                    <th>Category</th>
                    <th>Unit</th>
                    <th className="text-right">Qty *</th>
                    <th className="text-right">Rate *</th>
                    <th className="text-right">Amount</th>
                    <th className="text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {(formData.items ?? []).map((item, index) => (
                    <tr key={item.id}>
                      <td>
                        <input
                          type="text"
                          value={item.itemNo}
                          onChange={(e) => updateItem(index, 'itemNo', e.target.value)}
                          className="h-8 w-24 rounded border border-gray-300 px-2 text-sm"
                          placeholder="A.1.1"
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) => updateItem(index, 'description', e.target.value)}
                          className={`w-full min-w-[200px] px-2 py-1 border rounded ${errors[`item_${index}_description`] ? 'border-red-500' : 'border-gray-300'
                            }`}
                          placeholder="Enter description"
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={item.specifications}
                          onChange={(e) => updateItem(index, 'specifications', e.target.value)}
                          className="h-8 w-full min-w-[150px] rounded border border-gray-300 px-2 text-sm"
                          placeholder="Specs"
                        />
                      </td>
                      <td>
                        <select
                          value={item.category}
                          onChange={(e) => updateItem(index, 'category', e.target.value)}
                          className="h-8 w-32 rounded border border-gray-300 px-2 text-sm"
                        >
                          {categories.map(cat => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <select
                          value={item.unit}
                          onChange={(e) => updateItem(index, 'unit', e.target.value)}
                          className="h-8 w-20 rounded border border-gray-300 px-2 text-sm"
                        >
                          {units.map(unit => (
                            <option key={unit} value={unit}>{unit}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <input
                          type="number"
                          value={item.quantity}
                          onChange={(e) => updateItem(index, 'quantity', parseFloat(e.target.value) || 0)}
                          className={`w-24 px-2 py-1 text-right border rounded ${errors[`item_${index}_quantity`] ? 'border-red-500' : 'border-gray-300'
                            }`}
                          min="0"
                          step="0.01"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          value={item.unitRate}
                          onChange={(e) => updateItem(index, 'unitRate', parseFloat(e.target.value) || 0)}
                          className={`w-32 px-2 py-1 text-right border rounded ${errors[`item_${index}_unitRate`] ? 'border-red-500' : 'border-gray-300'
                            }`}
                          min="0"
                          step="0.01"
                        />
                      </td>
                      <td className="text-right">
                        <span className="font-semibold text-gray-900">
                          {formData.currency === 'INR' ? currencySign() : formData.currency} {(item.totalAmount ?? 0).toLocaleString()}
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
                <tfoot className="bg-gray-50 border-t-2 border-gray-300">
                  <tr>
                    <td colSpan={7} className="text-right font-semibold text-gray-900">
                      Total Estimated Value:
                    </td>
                    <td className="text-right">
                      <span className="text-xl font-semibold text-gray-900">
                        {formData.currency === 'INR' ? currencySign() : formData.currency} {(formData.estimatedValue ?? 0).toLocaleString()}
                      </span>
                    </td>
                    <td></td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Fixed Footer */}
      <div className="border-t border-gray-200 bg-white px-3 py-3 flex-shrink-0">
        {submitError && (
          <div className="mb-2 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-2">
            <AlertCircle className="h-4 w-4 text-red-600 mt-0.5" />
            <p className="text-sm text-red-600">{submitError}</p>
          </div>
        )}
        <div className="flex items-center justify-between">
          <Button
            variant="outline"
            onClick={handleCancel}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <div className="flex items-center space-x-3">
            <Button
              variant="outline"
              onClick={handleSaveAsDraft}
              disabled={isSaving}
            >
              <Save />
              <span>{isSaving ? 'Saving...' : 'Save as Draft'}</span>
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={isSaving}
            >
              <Send />
              <span>{isSaving ? 'Submitting...' : 'Submit for Review'}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
