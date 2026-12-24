'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Package,
  Truck,
  FileText,
  CheckCircle,
  ArrowLeft,
  ArrowRight,
  Send,
  X,
  Plus,
  Trash2,
  Download,
  Printer,
} from 'lucide-react';
import { StepIndicator } from '@/components/ui/StepIndicator';
import {
  useAutoSaveDraft,
  AutoSaveIndicator,
  DraftRecoveryBanner,
  useUnsavedChangesWarning,
  HelpIcon,
  FormProgressIndicator,
} from '@/components/ui/FormUX';
import { SearchableSelect } from '@/components/ui/SearchableSelect';
import { projectManagementService } from '@/services/ProjectManagementService';
import { useAuth } from '@/context/AuthContext';
import { apiErrorMessage, pmRequisitions } from '@/services/pm-execution.service';
import { PrintPreview } from '@/components/print/PrintPreview';
import { POTemplate } from '@/components/print/PDFTemplates';
import { useCompanyLetterhead } from '@/hooks/useCompanyLetterhead';
import { companyCurrency } from '@/lib/currency';

// Field help content
const FIELD_HELP = {
  vendor: {
    title: 'Vendor Selection',
    content: 'Select from approved vendors. Vendor rating and past performance will be displayed.',
  },
  paymentTerms: {
    title: 'Payment Terms',
    content: 'Net 30 = Payment due 30 days after invoice. Advance = Full payment before delivery.',
  },
  deliveryTerms: {
    title: 'Delivery Terms',
    content: 'Ex-Works: Buyer arranges transport. Delivered: Vendor delivers to site.',
  },
  gst: {
    title: 'GST Treatment',
    content: 'CGST+SGST for same-state. IGST for inter-state. Reverse charge for unregistered vendors.',
  },
};

// Types
interface POItem {
  id: string;
  itemCode: string;
  description: string;
  hsnCode: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  discount: number;
  taxRate: number;
  amount: number;
}

interface FormData {
  // Vendor Details
  vendor: string;
  vendorName: string;
  vendorGstin: string;
  vendorAddress: string;
  vendorContact: string;
  // PO Details
  poDate: string;
  prReference: string;
  projectId: string;
  projectName: string;
  quotationRef: string;
  // Items
  items: POItem[];
  // Delivery
  deliveryAddress: string;
  expectedDelivery: string;
  deliveryTerms: string;
  // Terms
  paymentTerms: string;
  taxType: string;
  notes: string;
  termsAndConditions: string;
}

const STEPS = [
  { id: 'vendor', label: 'Vendor', description: 'Select vendor', icon: Building2 },
  { id: 'items', label: 'Line Items', description: 'Add items', icon: Package },
  { id: 'delivery', label: 'Delivery', description: 'Shipping details', icon: Truck },
  { id: 'terms', label: 'Terms', description: 'Payment & conditions', icon: FileText },
  { id: 'review', label: 'Review', description: 'Confirm and issue', icon: CheckCircle },
];

const initialItems: POItem[] = [
  {
    id: '1',
    itemCode: 'LAM-001',
    description: 'Laminate - White Gloss (Merino)',
    hsnCode: '4411',
    quantity: 25,
    unit: 'sheets',
    unitPrice: 1200,
    discount: 0,
    taxRate: 18,
    amount: 30000,
  },
  {
    id: '2',
    itemCode: 'HNG-001',
    description: 'Hettich Soft Close Hinge 110°',
    hsnCode: '8302',
    quantity: 60,
    unit: 'pcs',
    unitPrice: 250,
    discount: 5,
    taxRate: 18,
    amount: 14250,
  },
];

const initialFormData: FormData = {
  vendor: '',
  vendorName: '',
  vendorGstin: '',
  vendorAddress: '',
  vendorContact: '',
  poDate: new Date().toISOString().split('T')[0],
  prReference: 'PR-2025-001',
  projectId: '',
  projectName: '',
  quotationRef: '',
  items: initialItems,
  deliveryAddress: '',
  expectedDelivery: '',
  deliveryTerms: 'Delivered',
  paymentTerms: 'Net 30',
  taxType: 'CGST+SGST',
  notes: '',
  termsAndConditions: '1. Delivery within specified date is mandatory.\n2. Quality as per approved samples.\n3. Packing must be adequate for safe transport.',
};


// Reference-data types (wired to NestJS backend at runtime)
type VendorOption = { label: string; value: string; gstin: string; address: string; contact: string };
type ProjectOption = { label: string; value: string };

const UNITS = [
  { label: 'pcs', value: 'pcs' },
  { label: 'sets', value: 'sets' },
  { label: 'sheets', value: 'sheets' },
  { label: 'kg', value: 'kg' },
  { label: 'm', value: 'm' },
];

const TAX_RATES = [
  { label: '0%', value: '0' },
  { label: '5%', value: '5' },
  { label: '12%', value: '12' },
  { label: '18%', value: '18' },
  { label: '28%', value: '28' },
];

const DELIVERY_TERMS = [
  { label: 'Delivered to Site', value: 'Delivered' },
  { label: 'Ex-Works (Pickup)', value: 'Ex-Works' },
  { label: 'FOB (Free on Board)', value: 'FOB' },
  { label: 'CIF (Cost Insurance Freight)', value: 'CIF' },
];

const PAYMENT_TERMS = [
  { label: '100% Advance', value: 'Advance' },
  { label: '50% Advance, 50% on Delivery', value: '50-50' },
  { label: 'Net 15 Days', value: 'Net 15' },
  { label: 'Net 30 Days', value: 'Net 30' },
  { label: 'Net 60 Days', value: 'Net 60' },
];

const TAX_TYPES = [
  { label: 'CGST + SGST (Same State)', value: 'CGST+SGST' },
  { label: 'IGST (Inter State)', value: 'IGST' },
];

export default function POCreationEnhancedPage() {
  const router = useRouter();
  const [currentStep, setCurrentStep] = useState(0);
  const [formData, setFormData] = useState<FormData>(initialFormData);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const { user } = useAuth();
  const letterhead = useCompanyLetterhead();
  const [searchTerm, setSearchTerm] = useState('');
  const [showPrintPreview, setShowPrintPreview] = useState(false);

  // Reference data (wired to NestJS backend)
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [projects, setProjects] = useState<ProjectOption[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await projectManagementService.getProcurementVendorsRaw();
        if (cancelled) return;
        setVendors((rows || []).map((v: any) => ({
          label: v.vendorName || v.name || v.legalName || v.code || '',
          value: v.id || v.code,
          gstin: v.gstin || v.gstNumber || v.taxId || '',
          address: v.address || v.billingAddress || '',
          contact: v.contactPerson || v.contactName || v.contact || '',
        })));
      } catch { /* leave empty on error */ }
    })();
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const rows = await projectManagementService.getPmProjectPlansRaw();
        if (cancelled) return;
        setProjects((rows || []).map((p: any) => {
          const code = p.projectCode || p.code || p.id;
          const name = p.projectName || p.name || '';
          return { label: code ? `${code} - ${name}` : name, value: p.id || code };
        }));
      } catch { /* leave empty on error */ }
    })();
    return () => { cancelled = true; };
  }, []);

  // Auto-save draft
  const { lastSaved, isSaving, hasDraft, clearDraft, restoreDraft } = useAutoSaveDraft(
    formData as unknown as Record<string, unknown>,
    { key: 'po-creation-form', debounceMs: 3000 }
  );

  // Unsaved changes warning
  const hasUnsavedChanges = formData.vendor !== '' || (formData.items ?? []).length > 0;
  useUnsavedChangesWarning(hasUnsavedChanges && !isSubmitting);

  // Handle draft restoration
  const handleRestoreDraft = () => {
    const draft = restoreDraft();
    if (draft) setFormData(draft as unknown as FormData);
  };

  // Form fields for progress
  const formFields = useMemo(() => [
    { name: 'vendor', required: true },
    { name: 'items', required: true, validate: () => (formData.items ?? []).length > 0 },
    { name: 'deliveryAddress', required: true },
    { name: 'expectedDelivery', required: true },
  ], [(formData.items ?? []).length]);

  // Calculate totals
  const totals = useMemo(() => {
    const subtotal = (formData.items ?? []).reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
    const totalDiscount = (formData.items ?? []).reduce((sum, item) => {
      return sum + (item.unitPrice * item.quantity * item.discount / 100);
    }, 0);
    const taxableAmount = subtotal - totalDiscount;
    const tax = (formData.items ?? []).reduce((sum, item) => {
      const itemAmount = item.unitPrice * item.quantity * (1 - item.discount / 100);
      return sum + (itemAmount * item.taxRate / 100);
    }, 0);
    return {
      subtotal,
      discount: totalDiscount,
      taxableAmount,
      tax,
      grandTotal: taxableAmount + tax,
      itemCount: (formData.items ?? []).length,
    };
  }, [formData.items]);

  // Currency formatter
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      maximumFractionDigits: 0,
    }).format(value);
  };

  // Update form data
  const updateFormData = (field: keyof FormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors(prev => ({ ...prev, [field]: '' }));
  };

  // Item functions
  const addItem = () => {
    const newItem: POItem = {
      id: Date.now().toString(),
      itemCode: '',
      description: '',
      hsnCode: '',
      quantity: 1,
      unit: 'pcs',
      unitPrice: 0,
      discount: 0,
      taxRate: 18,
      amount: 0,
    };
    setFormData(prev => ({ ...prev, items: [...prev.items, newItem] }));
  };

  const updateItem = (id: string, field: keyof POItem, value: any) => {
    setFormData(prev => ({
      ...prev,
      items: (prev.items ?? []).map(item => {
        if (item.id === id) {
          const updated = { ...item, [field]: value };
          // Recalculate amount
          const baseAmount = updated.quantity * updated.unitPrice;
          const discountAmount = baseAmount * (updated.discount / 100);
          updated.amount = baseAmount - discountAmount;
          return updated;
        }
        return item;
      }),
    }));
  };

  const removeItem = (id: string) => {
    setFormData(prev => ({
      ...prev,
      items: (prev.items ?? []).filter(item => item.id !== id),
    }));
  };

  // Vendor selection
  const selectVendor = (vendorId: string) => {
    const vendor = vendors.find(v => v.value === vendorId);
    if (vendor) {
      updateFormData('vendor', vendorId);
      updateFormData('vendorName', vendor.label);
      updateFormData('vendorGstin', vendor.gstin);
      updateFormData('vendorAddress', vendor.address);
      updateFormData('vendorContact', vendor.contact);
    }
  };

  // Step validation
  const validateStep = (step: number): boolean => {
    const newErrors: Record<string, string> = {};
    switch (step) {
      case 0:
        if (!formData.vendor) newErrors.vendor = 'Please select a vendor';
        break;
      case 1:
        if ((formData.items ?? []).length === 0) newErrors.items = 'At least one item is required';
        if ((formData.items ?? []).some(i => !i.description || i.quantity <= 0)) {
          newErrors.items = 'All items must have description and quantity';
        }
        break;
      case 2:
        if (!formData.deliveryAddress) newErrors.deliveryAddress = 'Delivery address is required';
        if (!formData.expectedDelivery) newErrors.expectedDelivery = 'Expected delivery date is required';
        break;
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Navigation
  const goToNextStep = () => {
    if (validateStep(currentStep)) {
      setCurrentStep(prev => Math.min(prev + 1, STEPS.length - 1));
    }
  };

  const goToPrevStep = () => setCurrentStep(prev => Math.max(prev - 1, 0));

  // Submit
  // A PO is issued from an approved requisition in the Procurement module:
  // raise that requisition for the project with the vendor, prices and terms.
  const handleSubmit = async () => {
    if (!user) return;
    if (!formData.projectId) {
      setSubmitError('Select the project this purchase is for.');
      return;
    }
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const requiredBy = formData.expectedDelivery || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
      const pr = await pmRequisitions.create({
        projectId: formData.projectId,
        requesterId: user.id,
        requesterName: user.fullName || user.username,
        requiredByDate: requiredBy,
        priority: 'Medium',
        purpose: [
          `Purchase for ${formData.projectName || formData.projectId}`,
          formData.vendorName ? `vendor ${formData.vendorName}` : '',
          formData.quotationRef ? `quotation ${formData.quotationRef}` : '',
          formData.paymentTerms ? `payment ${formData.paymentTerms}` : '',
        ].filter(Boolean).join(' - '),
        lines: (formData.items ?? []).map((i) => ({
          itemId: i.itemCode || i.id,
          itemCode: i.itemCode || i.id,
          itemName: i.description,
          uom: i.unit,
          quantity: Number(i.quantity),
          unitPrice: Number(i.unitPrice) || 0,
        })),
      });
      await pmRequisitions.submit(pr.id);
      clearDraft();
      router.push(`/project-management/${formData.projectId}/procurement`);
    } catch (error) {
      setSubmitError(apiErrorMessage(error, 'Could not raise the requisition'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadDraft = () => {
    const blob = new Blob([JSON.stringify(formData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `po-draft-${formData.projectId || 'unassigned'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Render step content
  const renderStepContent = () => {
    switch (currentStep) {
      case 0:
        return (
          <div className="space-y-3">
            <div className="flex items-center gap-2 mb-2">
              <Building2 className="w-4 h-4 text-blue-600" />
              <h2 className="text-base font-semibold text-gray-900">PO Details & Vendor</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Project <span className="text-red-500">*</span>
                </label>
                <SearchableSelect
                  options={projects}
                  value={formData.projectId}
                  onChange={(val) => {
                    updateFormData('projectId', val);
                    const project = projects.find(p => p.value === val);
                    if (project) {
                      updateFormData('projectName', (project.label ?? '').split(' - ')[1] || '');
                    }
                  }}
                  placeholder="Select Project"
                  error={!!errors.projectId}
                  addNewHref="/project-management/create-enhanced"
                  addNewLabel="Create New Project"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Vendor <span className="text-red-500">*</span>
                </label>
                <SearchableSelect
                  options={vendors}
                  value={formData.vendor}
                  onChange={selectVendor}
                  placeholder="Select Vendor"
                  error={!!errors.vendor}
                  addNewHref="/common-masters/vendor-master"
                  addNewLabel="Add New Vendor"
                />
              </div>
            </div>

            {formData.vendor && (
              <div className="bg-blue-50 rounded-lg p-3 border border-blue-200 mt-3">
                <h3 className="font-semibold text-blue-800 mb-2">Selected Vendor Details</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-gray-500">Name:</span>
                    <p className="font-medium text-gray-900">{formData.vendorName}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">GSTIN:</span>
                    <p className="font-medium text-gray-900">{formData.vendorGstin}</p>
                  </div>
                  <div className="col-span-2">
                    <span className="text-gray-500">Address:</span>
                    <p className="font-medium text-gray-900">{formData.vendorAddress}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        );

      case 1:
        return (
          <div className="space-y-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Package className="w-4 h-4 text-blue-600" />
                <h2 className="text-base font-semibold text-gray-900">Line Items</h2>
              </div>
              <Button
                type="button"
                onClick={addItem}
              >
                <Plus />
                Add Item
              </Button>
            </div>

            <div className="border rounded-lg overflow-hidden">
              <table className="of-table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>HSN</th>
                    <th className="text-center">Qty</th>
                    <th className="text-center">Unit</th>
                    <th className="text-right">Rate</th>
                    <th className="text-center">Disc %</th>
                    <th className="text-center">Tax %</th>
                    <th className="text-right">Amount</th>
                    <th className="text-center"></th>
                  </tr>
                </thead>
                <tbody>
                  {(formData.items ?? []).map((item) => (
                    <tr key={item.id}>
                      <td>
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                          className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                          placeholder="Item description"
                        />
                      </td>
                      <td>
                        <input
                          type="text"
                          value={item.hsnCode}
                          onChange={(e) => updateItem(item.id, 'hsnCode', e.target.value)}
                          className="h-8 w-16 text-center rounded border border-gray-300 px-2 text-sm"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          value={item.quantity}
                          onChange={(e) => updateItem(item.id, 'quantity', parseInt(e.target.value) || 0)}
                          className="h-8 w-16 text-center rounded border border-gray-300 px-2 text-sm"
                          min="1"
                        />
                      </td>
                      <td className="min-w-[100px]">
                        <SearchableSelect
                          options={UNITS}
                          value={item.unit}
                          onChange={(val) => updateItem(item.id, 'unit', val)}
                          placeholder="Unit"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          value={item.unitPrice}
                          onChange={(e) => updateItem(item.id, 'unitPrice', parseFloat(e.target.value) || 0)}
                          className="h-8 w-20 text-right rounded border border-gray-300 px-2 text-sm"
                          min="0"
                        />
                      </td>
                      <td>
                        <input
                          type="number"
                          value={item.discount}
                          onChange={(e) => updateItem(item.id, 'discount', parseFloat(e.target.value) || 0)}
                          className="h-8 w-14 text-center rounded border border-gray-300 px-2 text-sm"
                          min="0"
                          max="100"
                        />
                      </td>
                      <td className="min-w-[100px]">
                        <SearchableSelect
                          options={TAX_RATES}
                          value={item.taxRate.toString()}
                          onChange={(val) => updateItem(item.id, 'taxRate', parseFloat(val))}
                          placeholder="Tax"
                        />
                      </td>
                      <td className="text-right font-semibold text-gray-900">
                        {formatCurrency(item.amount)}
                      </td>
                      <td className="text-center">
                        <Button
                          variant="ghost"
                          size="icon"
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="text-red-700 h-7 w-7"
                        >
                          <Trash2 />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {errors.items && <p className="text-sm text-red-500">{errors.items}</p>}

            {/* Totals */}
            <div className="bg-gray-50 rounded-lg p-3">
              <div className="flex justify-end">
                <div className="w-64 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Subtotal:</span>
                    <span className="text-gray-900">{formatCurrency(totals.subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Discount:</span>
                    <span className="text-red-600">-{formatCurrency(totals.discount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">GST:</span>
                    <span className="text-gray-900">{formatCurrency(totals.tax)}</span>
                  </div>
                  <div className="flex justify-between pt-2 border-t font-semibold text-base">
                    <span>Grand Total:</span>
                    <span className="text-blue-600">{formatCurrency(totals.grandTotal)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        );

      case 2:
        return (
          <div className="space-y-3">
            <div className="flex items-center gap-2 mb-2">
              <Truck className="w-4 h-4 text-blue-600" />
              <h2 className="text-base font-semibold text-gray-900">Delivery Details</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Delivery Address <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={formData.deliveryAddress}
                  onChange={(e) => updateFormData('deliveryAddress', e.target.value)}
                  rows={3}
                  className={`w-full px-4 py-2 border rounded-lg ${errors.deliveryAddress ? 'border-red-500' : 'border-gray-300'
                    }`}
                  placeholder="Factory/Site address for delivery"
                />
                {errors.deliveryAddress && <p className="mt-1 text-sm text-red-500">{errors.deliveryAddress}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Expected Delivery Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={formData.expectedDelivery}
                  onChange={(e) => updateFormData('expectedDelivery', e.target.value)}
                  min={new Date().toISOString().split('T')[0]}
                  className={`w-full px-4 py-2 border rounded-lg ${errors.expectedDelivery ? 'border-red-500' : 'border-gray-300'
                    }`}
                />
                {errors.expectedDelivery && <p className="mt-1 text-sm text-red-500">{errors.expectedDelivery}</p>}
              </div>

              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2">
                  Delivery Terms
                  <HelpIcon content={FIELD_HELP.deliveryTerms.content} title={FIELD_HELP.deliveryTerms.title} />
                </label>
                <SearchableSelect
                  options={DELIVERY_TERMS}
                  value={formData.deliveryTerms}
                  onChange={(val) => updateFormData('deliveryTerms', val)}
                  placeholder="Select Terms"
                />
              </div>
            </div>
          </div>
        );

      case 3:
        return (
          <div className="space-y-3">
            <div className="flex items-center gap-2 mb-2">
              <FileText className="w-4 h-4 text-blue-600" />
              <h2 className="text-base font-semibold text-gray-900">Terms & Conditions</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2">
                  Payment Terms
                  <HelpIcon content={FIELD_HELP.paymentTerms.content} title={FIELD_HELP.paymentTerms.title} />
                </label>
                <SearchableSelect
                  options={PAYMENT_TERMS}
                  value={formData.paymentTerms}
                  onChange={(val) => updateFormData('paymentTerms', val)}
                  placeholder="Select Terms"
                />
              </div>

              <div>
                <label className="flex items-center gap-2 text-sm font-medium text-gray-700 mb-2">
                  Tax Type
                  <HelpIcon content={FIELD_HELP.gst.content} title={FIELD_HELP.gst.title} />
                </label>
                <SearchableSelect
                  options={TAX_TYPES}
                  value={formData.taxType}
                  onChange={(val) => updateFormData('taxType', val)}
                  placeholder="Select Type"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">Notes to Vendor</label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => updateFormData('notes', e.target.value)}
                  rows={2}
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Special instructions for the vendor..."
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">Terms & Conditions</label>
                <textarea
                  value={formData.termsAndConditions}
                  onChange={(e) => updateFormData('termsAndConditions', e.target.value)}
                  rows={4}
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>
          </div>
        );

      case 4:
        return (
          <div className="space-y-2">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle className="w-4 h-4 text-green-600" />
              <h2 className="text-base font-semibold text-gray-900">Review Purchase Order</h2>
            </div>

            <div className="bg-gray-50 rounded-lg p-3 space-y-2">
              {/* Vendor Info */}
              <div>
                <h3 className="text-sm font-semibold text-gray-500 mb-2">Vendor Information</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-gray-500">Vendor:</span>
                    <p className="font-medium text-gray-900">{formData.vendorName}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">GSTIN:</span>
                    <p className="font-medium text-gray-900">{formData.vendorGstin}</p>
                  </div>
                </div>
              </div>

              {/* Order Summary */}
              <div className="border-t pt-3">
                <h3 className="text-sm font-semibold text-gray-500 mb-2">Order Summary</h3>
                <div className="grid grid-cols-4 gap-2">
                  <div className="bg-white rounded-lg p-3 border">
                    <p className="text-xl font-semibold text-gray-900">{totals.itemCount}</p>
                    <p className="text-sm text-gray-500">Items</p>
                  </div>
                  <div className="bg-white rounded-lg p-3 border">
                    <p className="text-base font-semibold text-gray-900">{formatCurrency(totals.subtotal)}</p>
                    <p className="text-sm text-gray-500">Subtotal</p>
                  </div>
                  <div className="bg-white rounded-lg p-3 border">
                    <p className="text-base font-semibold text-gray-900">{formatCurrency(totals.tax)}</p>
                    <p className="text-sm text-gray-500">Tax</p>
                  </div>
                  <div className="bg-blue-50 rounded-lg p-3 border border-blue-200">
                    <p className="text-base font-semibold text-blue-600">{formatCurrency(totals.grandTotal)}</p>
                    <p className="text-sm text-blue-700">Grand Total</p>
                  </div>
                </div>
              </div>

              {/* Delivery */}
              <div className="border-t pt-3">
                <h3 className="text-sm font-semibold text-gray-500 mb-2">Delivery Details</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-gray-500">Expected Date:</span>
                    <p className="font-medium text-gray-900">{formData.expectedDelivery}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Terms:</span>
                    <p className="font-medium text-gray-900">{formData.deliveryTerms}</p>
                  </div>
                  <div className="col-span-2">
                    <span className="text-gray-500">Address:</span>
                    <p className="font-medium text-gray-900">{formData.deliveryAddress}</p>
                  </div>
                </div>
              </div>

              {/* Payment */}
              <div className="border-t pt-3">
                <h3 className="text-sm font-semibold text-gray-500 mb-2">Payment</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-gray-500">Payment Terms:</span>
                    <p className="font-medium text-gray-900">{formData.paymentTerms}</p>
                  </div>
                  <div>
                    <span className="text-gray-500">Tax Type:</span>
                    <p className="font-medium text-gray-900">{formData.taxType}</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              {submitError && <p className="text-sm text-red-600 self-center">{submitError}</p>}
              <Button variant="outline" onClick={handleDownloadDraft}>
                <Download />
                Download Draft
              </Button>
              <Button
                variant="outline"
                onClick={() => setShowPrintPreview(true)}
              >
                <Printer />
                Print Preview
              </Button>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen">
      <div className="w-full px-3 py-2">
        {/* Header */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
          <div className="flex items-center gap-2 mb-2">
            <Button variant="ghost" size="icon" onClick={() => router.back()}>
              <ArrowLeft />
            </Button>
            <div className="flex-1">
              <h1 className="text-xl font-semibold text-gray-900">Create Purchase Order</h1>
              <p className="text-sm text-gray-600 mt-1">Phase 4: Procurement - Step 4.5</p>
            </div>
            <div className="flex items-center gap-2">
              <AutoSaveIndicator lastSaved={lastSaved} isSaving={isSaving} />
              <FormProgressIndicator fields={formFields} values={formData as unknown as Record<string, unknown>} variant="circular" size="md" />
            </div>
          </div>

          {hasDraft && currentStep === 0 && (
            <DraftRecoveryBanner hasDraft={hasDraft} onRestore={handleRestoreDraft} onDiscard={clearDraft} />
          )}
        </div>

        {/* Step Indicator */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
          <StepIndicator steps={STEPS} currentStep={currentStep} onStepClick={setCurrentStep} variant="default" />
        </div>

        {/* Form Content */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
          {renderStepContent()}
        </div>

        {/* Navigation */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between">
            <Button
              variant="ghost"
              type="button"
              onClick={() => router.push('/project-management')}
            >
              <X />
              Cancel
            </Button>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={goToPrevStep}
                disabled={currentStep === 0}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg ${currentStep === 0 ? 'text-gray-400 cursor-not-allowed' : 'text-gray-700 hover:bg-gray-100'
                  }`}
              >
                <ArrowLeft className="w-4 h-4" />
                Previous
              </button>

              {currentStep < STEPS.length - 1 ? (
                <Button
                  type="button"
                  onClick={goToNextStep}
                >
                  Next
                  <ArrowRight />
                </Button>
              ) : (
                <Button
                  type="button"
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Sending...
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Send to Procurement
                    </>
                  )}
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      <PrintPreview
        isOpen={showPrintPreview}
        onClose={() => setShowPrintPreview(false)}
        onPrint={() => window.print()}
        title={`Purchase Order Preview - ${formData.vendorName || 'New PO'}`}
      >
        <POTemplate
          company={letterhead ?? { name: 'Company letterhead not set' }}
          poNumber="DRAFT"
          poDate={new Date(formData.poDate)}
          prReference={formData.prReference}
          projectId={formData.projectId}
          projectName={formData.projectName}
          vendor={{
            name: formData.vendorName || 'Selected Vendor',
            gstin: formData.vendorGstin,
            address: formData.vendorAddress,
            contact: formData.vendorContact,
          }}
          lineItems={formData.items}
          subtotal={totals.subtotal}
          tax={totals.tax}
          discount={totals.discount}
          total={totals.grandTotal}
          deliveryAddress={formData.deliveryAddress}
          expectedDelivery={formData.expectedDelivery}
          deliveryTerms={formData.deliveryTerms}
          paymentTerms={formData.paymentTerms}
          taxType={formData.taxType}
          notes={formData.notes}
          termsAndConditions={formData.termsAndConditions}
        />
      </PrintPreview>
    </div>
  );
}
