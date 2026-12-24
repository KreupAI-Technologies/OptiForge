'use client';

import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { crmService } from '@/services/crm.service';
import {
  ArrowLeft,
  Save,
  User,
  Building2,
  Banknote,
  Target,
  ShoppingCart,
  FileText,
  Plus,
  X,
  Calendar,
  Percent,
  Paperclip,
  Users,
} from 'lucide-react';
import { useToast } from '@/components/ui';
import { companyCurrency, currencySign } from '@/lib/currency';

interface OpportunityFormData {
  name: string;
  account: string;
  contact: string;
  type: string;
  amount: string;
  currency: string;
  probability: string;
  expectedCloseDate: string;
  stage: string;
  nextStep: string;
  leadSource: string;
  productInterest: string[];
  customProducts: { product: string; quantity: string; unitPrice: string; currency?: string; }[];
  competitors: string;
  customerRequirements: string;
  painPoints: string;
  decisionCriteria: string;
  timeline: string;
  description: string;
  internalNotes: string;
  tags: string[];
}

interface Attachment {
  id: string;
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
}

const kitchenProducts = [
  'Modular Kitchen Solutions',
  'Kitchen Cabinets & Storage',
  'Kitchen Countertops (Granite)',
  'Kitchen Countertops (Quartz)',
  'Kitchen Countertops (Solid Surface)',
  'Kitchen Appliances & Fittings',
  'Custom Kitchen Design & Planning',
  'Kitchen Hardware & Accessories',
  'Wardrobe & Closet Systems',
  'Vanity Units & Bathroom Cabinets',
  'Home Interior Woodwork',
  'Office Furniture & Cabinetry',
  'Commercial Kitchen Equipment',
  'Installation & After-Sales Service',
];

export default function EditOpportunityPage() {
  const router = useRouter();
  const { addToast } = useToast();
  const params = useParams();
  const opportunityId = params.id as string;
  const [currentStep, setCurrentStep] = useState(1);

  const [formData, setFormData] = useState<OpportunityFormData>({
    name: '',
    account: '',
    contact: '',
    type: 'new_business',
    amount: '',
    currency: companyCurrency(),
    probability: '50',
    expectedCloseDate: '',
    stage: 'prospecting',
    nextStep: '',
    leadSource: '',
    productInterest: [],
    customProducts: [],
    competitors: '',
    customerRequirements: '',
    painPoints: '',
    decisionCriteria: '',
    timeline: '',
    description: '',
    internalNotes: '',
    tags: [],
  });

  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [newTag, setNewTag] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Prefill from the API record.
  useEffect(() => {
    if (!opportunityId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      try {
        const raw: any = await crmService.opportunities.getById(opportunityId);
        if (!cancelled && raw && typeof raw === 'object') {
          setFormData(prev => ({
            ...prev,
            name: raw.name ?? '',
            account: raw.customerName ?? raw.account ?? '',
            contact: raw.contactName ?? '',
            type: raw.type ?? prev.type,
            amount: raw.amount != null ? String(raw.amount) : '',
            currency: raw.currency ?? prev.currency,
            probability: raw.probability != null ? String(raw.probability) : prev.probability,
            expectedCloseDate: (raw.expectedCloseDate ?? '')?.toString().slice(0, 10),
            stage: raw.stage ?? prev.stage,
            nextStep: raw.nextStep ?? '',
            leadSource: raw.leadSource ?? '',
            productInterest: Array.isArray(raw.productInterest) ? raw.productInterest : [],
            customProducts: Array.isArray(raw.products)
              ? (raw.products ?? []).map((p: any) => ({
                  product: p.name ?? p.productName ?? '',
                  quantity: String(p.quantity ?? '1'),
                  unitPrice: String(p.unitPrice ?? p.price ?? '0'), currency: p.currency ?? raw.currency,
                }))
              : [],
            competitors: raw.competitors ?? '',
            customerRequirements: raw.customerRequirements ?? '',
            painPoints: raw.painPoints ?? '',
            decisionCriteria: raw.decisionCriteria ?? '',
            timeline: raw.timeline ?? '',
            description: raw.description ?? '',
            internalNotes: raw.internalNotes ?? '',
            tags: Array.isArray(raw.tags) ? raw.tags : [],
          }));
        }
      } catch {
        // keep empty form on error
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [opportunityId]);

  const updateFormData = (field: keyof OpportunityFormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const toggleProductInterest = (product: string) => {
    const current = formData.productInterest;
    if (current.includes(product)) {
      updateFormData('productInterest', current.filter(p => p !== product));
    } else {
      updateFormData('productInterest', [...current, product]);
    }
  };

  const addCustomProduct = () => {
    updateFormData('customProducts', [...formData.customProducts, { product: '', quantity: '1', unitPrice: '0' }]);
  };

  const updateCustomProduct = (index: number, field: string, value: string) => {
    const updated = [...formData.customProducts];
    updated[index] = { ...updated[index], [field]: value };
    updateFormData('customProducts', updated);
  };

  const removeCustomProduct = (index: number) => {
    updateFormData('customProducts', (formData.customProducts ?? []).filter((_, i) => i !== index));
  };

  const calculateTotal = (quantity: string, unitPrice: string) => {
    return (parseFloat(quantity) || 0) * (parseFloat(unitPrice) || 0);
  };

  const addTag = () => {
    if (newTag.trim() && !formData.tags.includes(newTag.trim())) {
      updateFormData('tags', [...formData.tags, newTag.trim()]);
      setNewTag('');
    }
  };

  const removeTag = (tag: string) => {
    updateFormData('tags', (formData.tags ?? []).filter(t => t !== tag));
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files) {
      Array.from(files).forEach(file => {
        const newAttachment: Attachment = {
          id: Math.random().toString(36).substr(2, 9),
          name: file.name,
          size: file.size,
          type: file.type,
          uploadedAt: new Date().toISOString(),
        };
        setAttachments(prev => [...prev, newAttachment]);
      });
    }
  };

  const removeAttachment = (id: string) => {
    setAttachments(prev => prev.filter(a => a.id !== id));
  };

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const payload: any = {
        name: formData.name,
        account: formData.account,
        customerName: formData.account,
        contactName: formData.contact,
        type: formData.type,
        amount: parseFloat(formData.amount) || 0,
        currency: formData.currency,
        probability: parseInt(formData.probability, 10) || 0,
        expectedCloseDate: formData.expectedCloseDate || undefined,
        stage: formData.stage,
        nextStep: formData.nextStep,
        leadSource: formData.leadSource,
        productInterest: formData.productInterest,
        products: (formData.customProducts ?? []).map(p => ({
          name: p.product,
          quantity: parseFloat(p.quantity) || 0,
          unitPrice: parseFloat(p.unitPrice) || 0,
        })),
        competitors: formData.competitors,
        customerRequirements: formData.customerRequirements,
        painPoints: formData.painPoints,
        decisionCriteria: formData.decisionCriteria,
        timeline: formData.timeline,
        description: formData.description,
        internalNotes: formData.internalNotes,
        tags: formData.tags,
      };
      await crmService.opportunities.update(opportunityId, payload);
      addToast({
        title: 'Opportunity Updated',
        message: `${formData.name} has been updated successfully`,
        variant: 'success'
      });
      router.push('/crm/opportunities');
    } catch (err) {
      addToast({
        title: 'Update Failed',
        message: err instanceof Error ? err.message : 'Could not update opportunity.',
        variant: 'error'
      });
    } finally {
      setSubmitting(false);
    }
  };

  const steps = [
    { id: 1, name: 'Basic Info', icon: User },
    { id: 2, name: 'Opportunity Details', icon: Target },
    { id: 3, name: 'Products & Services', icon: ShoppingCart },
    { id: 4, name: 'Competition & Requirements', icon: Users },
    { id: 5, name: 'Additional Info', icon: FileText },
  ];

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
                <h1 className="text-xl font-semibold text-gray-900">Edit Opportunity</h1>
                <p className="text-sm text-gray-600">Update opportunity information</p>
              </div>
            </div>
          </div>

          {/* Progress Steps */}
          <div className="mb-2 bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between">
              {steps.map((step, index) => {
                const Icon = step.icon;
                return (
                  <div key={step.id} className="flex items-center flex-1">
                    <button
                      onClick={() => setCurrentStep(step.id)}
                      className={`flex items-center space-x-3 ${
                        currentStep === step.id
                          ? 'text-blue-600'
                          : currentStep > step.id
                          ? 'text-green-600'
                          : 'text-gray-400'
                      }`}
                    >
                      <div
                        className={`flex items-center justify-center w-10 h-10 rounded-full border-2 ${
                          currentStep === step.id
                            ? 'border-blue-600 bg-blue-50'
                            : currentStep > step.id
                            ? 'border-green-600 bg-green-50'
                            : 'border-gray-300 bg-white'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="font-medium text-sm hidden md:block">{step.name}</span>
                    </button>
                    {index < steps.length - 1 && (
                      <div className="flex-1 mx-3">
                        <div
                          className={`h-1 rounded ${
                            currentStep > step.id ? 'bg-green-600' : 'bg-gray-200'
                          }`}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Form Content */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            {/* Step 1: Basic Info */}
            {currentStep === 1 && (
              <div className="space-y-3">
                <div className="flex items-center space-x-3 mb-2">
                  <User className="h-4 w-4 text-blue-600" />
                  <h2 className="text-base font-semibold text-gray-900">Basic Information</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Opportunity Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.name}
                      onChange={(e) => updateFormData('name', e.target.value)}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="e.g., Premium Kitchen Installation - Luxury Apartments"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Account/Customer <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Building2 className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                      <input
                        type="text"
                        value={formData.account}
                        onChange={(e) => updateFormData('account', e.target.value)}
                        className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                        placeholder="Select or enter account name"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Contact Person</label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                      <input
                        type="text"
                        value={formData.contact}
                        onChange={(e) => updateFormData('contact', e.target.value)}
                        className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                        placeholder="Primary contact name"
                      />
                    </div>
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">Opportunity Type</label>
                    <select
                      value={formData.type}
                      onChange={(e) => updateFormData('type', e.target.value)}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="new_business">New Business</option>
                      <option value="existing_business">Existing Business</option>
                      <option value="renewal">Renewal</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-end pt-3">
                  <Button
                    onClick={() => setCurrentStep(2)}
                  >
                    Next Step
                  </Button>
                </div>
              </div>
            )}

            {/* Step 2: Opportunity Details */}
            {currentStep === 2 && (
              <div className="space-y-3">
                <div className="flex items-center space-x-3 mb-2">
                  <Target className="h-4 w-4 text-blue-600" />
                  <h2 className="text-base font-semibold text-gray-900">Opportunity Details</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Amount <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <Banknote className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                      <input
                        type="number"
                        value={formData.amount}
                        onChange={(e) => updateFormData('amount', e.target.value)}
                        className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                        placeholder="350000"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Currency</label>
                    <select
                      value={formData.currency}
                      onChange={(e) => updateFormData('currency', e.target.value)}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="USD">USD</option>
                      <option value="EUR">EUR</option>
                      <option value="GBP">GBP</option>
                      <option value="INR">INR</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Probability: {formData.probability}%
                    </label>
                    <div className="flex items-center space-x-3">
                      <Percent className="h-4 w-4 text-gray-400" />
                      <input
                        type="range"
                        min="0"
                        max="100"
                        step="5"
                        value={formData.probability}
                        onChange={(e) => updateFormData('probability', e.target.value)}
                        className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Expected Close Date</label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                      <input
                        type="date"
                        value={formData.expectedCloseDate}
                        onChange={(e) => updateFormData('expectedCloseDate', e.target.value)}
                        className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Stage</label>
                    <select
                      value={formData.stage}
                      onChange={(e) => updateFormData('stage', e.target.value)}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="prospecting">Prospecting</option>
                      <option value="qualification">Qualification</option>
                      <option value="proposal">Proposal</option>
                      <option value="negotiation">Negotiation</option>
                      <option value="closed_won">Closed Won</option>
                      <option value="closed_lost">Closed Lost</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Next Step</label>
                    <input
                      type="text"
                      value={formData.nextStep}
                      onChange={(e) => updateFormData('nextStep', e.target.value)}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="e.g., Schedule product demo"
                    />
                  </div>

                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">Lead Source</label>
                    <select
                      value={formData.leadSource}
                      onChange={(e) => updateFormData('leadSource', e.target.value)}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="">Select Lead Source</option>
                      <option value="website">Website</option>
                      <option value="referral">Referral</option>
                      <option value="trade_show">Trade Show</option>
                      <option value="cold_call">Cold Call</option>
                      <option value="partner">Partner</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                </div>

                <div className="flex justify-between pt-3">
                  <Button
                    variant="outline"
                    onClick={() => setCurrentStep(1)}
                  >
                    Previous
                  </Button>
                  <Button
                    onClick={() => setCurrentStep(3)}
                  >
                    Next Step
                  </Button>
                </div>
              </div>
            )}

            {/* Step 3: Products & Services */}
            {currentStep === 3 && (
              <div className="space-y-3">
                <div className="flex items-center space-x-3 mb-2">
                  <ShoppingCart className="h-4 w-4 text-blue-600" />
                  <h2 className="text-base font-semibold text-gray-900">Products & Services</h2>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-gray-900 mb-2">Product Interest (Kitchen Related)</h3>

                  {/* Selected Products */}
                  {(formData.productInterest ?? []).length > 0 && (
                    <div className="mb-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                      <p className="text-sm font-medium text-blue-900 mb-2">Selected Products ({(formData.productInterest ?? []).length})</p>
                      <div className="flex flex-wrap gap-2">
                        {(formData.productInterest ?? []).map(product => (
                          <span
                            key={product}
                            className="inline-flex items-center px-1.5 py-0.5 bg-blue-600 text-white rounded text-xs font-medium"
                          >
                            {product}
                            <button
                              onClick={() => toggleProductInterest(product)}
                              className="ml-2 hover:text-blue-200"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Product Selection */}
                  <div className="border border-gray-300 rounded-lg p-3 max-h-80 overflow-y-auto bg-gray-50">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {kitchenProducts.map(product => (
                        <label key={product} className="flex items-center space-x-3 p-3 bg-white border border-gray-200 rounded-lg hover:bg-blue-50 hover:border-blue-300 cursor-pointer transition-colors">
                          <input
                            type="checkbox"
                            checked={formData.productInterest.includes(product)}
                            onChange={() => toggleProductInterest(product)}
                            className="w-5 h-5 text-blue-600 border-gray-300 rounded"
                          />
                          <span className="text-sm text-gray-700 flex-1">{product}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="border-t border-gray-200 pt-3">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-semibold text-gray-900">Custom Products/Services with Pricing</h3>
                    <Button
                      onClick={addCustomProduct}
                    >
                      <Plus />
                      <span>Add Product</span>
                    </Button>
                  </div>

                  {(formData.customProducts ?? []).length > 0 && (
                    <div className="space-y-3">
                      {(formData.customProducts ?? []).map((item, index) => (
                        <div key={index} className="grid grid-cols-12 gap-3 items-end p-3 bg-gray-50 rounded-lg border border-gray-200">
                          <div className="col-span-5">
                            <label className="block text-xs font-medium text-gray-700 mb-1">Product/Service</label>
                            <input
                              type="text"
                              value={item.product}
                              onChange={(e) => updateCustomProduct(index, 'product', e.target.value)}
                              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                              placeholder="Product name"
                            />
                          </div>
                          <div className="col-span-2">
                            <label className="block text-xs font-medium text-gray-700 mb-1">Quantity</label>
                            <input
                              type="number"
                              value={item.quantity}
                              onChange={(e) => updateCustomProduct(index, 'quantity', e.target.value)}
                              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                              placeholder="1"
                            />
                          </div>
                          <div className="col-span-2">
                            <label className="block text-xs font-medium text-gray-700 mb-1">Unit Price</label>
                            <input
                              type="number"
                              value={item.unitPrice}
                              onChange={(e) => updateCustomProduct(index, 'unitPrice', e.target.value)}
                              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                              placeholder="0"
                            />
                          </div>
                          <div className="col-span-2">
                            <label className="block text-xs font-medium text-gray-700 mb-1">Total</label>
                            <div className="px-3 py-2 bg-gray-200 rounded-lg text-sm font-semibold text-gray-900">
                              {currencySign(item.currency)}{calculateTotal(item.quantity, item.unitPrice).toLocaleString()}
                            </div>
                          </div>
                          <div className="col-span-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => removeCustomProduct(index)}
                              className="text-red-700"
                            >
                              <X />
                            </Button>
                          </div>
                        </div>
                      ))}
                      <div className="flex justify-end pt-2">
                        <div className="text-right">
                          <p className="text-sm font-medium text-gray-600">Grand Total</p>
                          <p className="text-xl font-semibold text-gray-900">
                            {currencySign(formData.currency)}{(formData.customProducts ?? []).reduce((sum, item) => sum + calculateTotal(item.quantity, item.unitPrice), 0).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex justify-between pt-3">
                  <Button
                    variant="outline"
                    onClick={() => setCurrentStep(2)}
                  >
                    Previous
                  </Button>
                  <Button
                    onClick={() => setCurrentStep(4)}
                  >
                    Next Step
                  </Button>
                </div>
              </div>
            )}

            {/* Step 4: Competition & Requirements */}
            {currentStep === 4 && (
              <div className="space-y-3">
                <div className="flex items-center space-x-3 mb-2">
                  <Users className="h-4 w-4 text-blue-600" />
                  <h2 className="text-base font-semibold text-gray-900">Competition & Requirements</h2>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Competitors</label>
                    <textarea
                      value={formData.competitors}
                      onChange={(e) => updateFormData('competitors', e.target.value)}
                      rows={3}
                      className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="List competing companies or solutions being considered..."
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Customer Requirements</label>
                    <textarea
                      value={formData.customerRequirements}
                      onChange={(e) => updateFormData('customerRequirements', e.target.value)}
                      rows={4}
                      className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="Detailed customer requirements and specifications..."
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Pain Points</label>
                    <textarea
                      value={formData.painPoints}
                      onChange={(e) => updateFormData('painPoints', e.target.value)}
                      rows={3}
                      className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="What problems is the customer trying to solve?"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Decision Criteria</label>
                    <textarea
                      value={formData.decisionCriteria}
                      onChange={(e) => updateFormData('decisionCriteria', e.target.value)}
                      rows={3}
                      className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="What factors will influence their decision? (price, quality, timeline, etc.)"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Timeline & Milestones</label>
                    <textarea
                      value={formData.timeline}
                      onChange={(e) => updateFormData('timeline', e.target.value)}
                      rows={3}
                      className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="Key dates and milestones in the decision process..."
                    />
                  </div>
                </div>

                <div className="flex justify-between pt-3">
                  <Button
                    variant="outline"
                    onClick={() => setCurrentStep(3)}
                  >
                    Previous
                  </Button>
                  <Button
                    onClick={() => setCurrentStep(5)}
                  >
                    Next Step
                  </Button>
                </div>
              </div>
            )}

            {/* Step 5: Additional Info */}
            {currentStep === 5 && (
              <div className="space-y-3">
                <div className="flex items-center space-x-3 mb-2">
                  <FileText className="h-4 w-4 text-blue-600" />
                  <h2 className="text-base font-semibold text-gray-900">Additional Information</h2>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Description</label>
                  <textarea
                    value={formData.description}
                    onChange={(e) => updateFormData('description', e.target.value)}
                    rows={4}
                    className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                    placeholder="General description of the opportunity..."
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Internal Notes</label>
                  <textarea
                    value={formData.internalNotes}
                    onChange={(e) => updateFormData('internalNotes', e.target.value)}
                    rows={4}
                    className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                    placeholder="Internal notes (not visible to customer)..."
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Tags</label>
                  <div className="flex flex-wrap gap-2 mb-2">
                    {(formData.tags ?? []).map(tag => (
                      <span
                        key={tag}
                        className="inline-flex items-center px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs"
                      >
                        {tag}
                        <button
                          onClick={() => removeTag(tag)}
                          className="ml-2 hover:text-blue-900"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      onKeyPress={(e) => e.key === 'Enter' && addTag()}
                      className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
                      placeholder="Add a tag and press Enter"
                    />
                    <Button
                      onClick={addTag}
                    >
                      <Plus />
                    </Button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Attachments</label>
                  <div className="border-2 border-dashed border-gray-300 rounded-lg p-3 text-center hover:border-blue-500 transition-colors">
                    <input
                      type="file"
                      multiple
                      onChange={handleFileUpload}
                      className="hidden"
                      id="file-upload"
                    />
                    <label htmlFor="file-upload" className="cursor-pointer">
                      <Paperclip className="h-5 w-5 text-gray-400 mb-3" />
                      <p className="text-sm text-gray-600">
                        Click to upload or drag and drop files
                      </p>
                      <p className="text-xs text-gray-500 mt-1">
                        PDF, DOC, DOCX, XLS, XLSX, images (Max 10MB each)
                      </p>
                    </label>
                  </div>

                  {attachments.length > 0 && (
                    <div className="mt-3 space-y-2">
                      {attachments.map(attachment => (
                        <div
                          key={attachment.id}
                          className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200"
                        >
                          <div className="flex items-center space-x-3">
                            <Paperclip className="h-4 w-4 text-gray-400" />
                            <div>
                              <p className="text-sm font-medium text-gray-900">{attachment.name}</p>
                              <p className="text-xs text-gray-500">
                                {(attachment.size / 1024).toFixed(2)} KB
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={() => removeAttachment(attachment.id)}
                            className="text-red-600 hover:text-red-700"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-start pt-3">
                  <Button
                    variant="outline"
                    onClick={() => setCurrentStep(4)}
                  >
                    Previous
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Fixed Footer with Update Button */}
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
          >
            <Save />
            <span>Update Opportunity</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
