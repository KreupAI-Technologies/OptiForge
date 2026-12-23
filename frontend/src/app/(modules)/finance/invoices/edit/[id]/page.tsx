'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { InvoiceParty, InvoiceService, InvoiceStatus } from '@/services/invoice.service';
import { InvoicePartyPicker } from '@/components/finance/InvoicePartyPicker';
import {
  ArrowLeft,
  Save,
  Receipt,
  Building2,
  Calendar,
  Plus,
  X,
  Copy,
  Trash2,
  MapPin,
  FileText,
  IndianRupee,
  Package,
} from 'lucide-react';

interface LineItem {
  id: string;
  item: string;
  description: string;
  hsn: string;
  quantity: string;
  unitPrice: string;
  taxRate: string;
  taxType: 'CGST+SGST' | 'IGST';
}

interface InvoiceFormData {
  invoiceNumber: string;
  customerId: string;
  customer: string;
  customerGST: string;
  invoiceDate: string;
  dueDate: string;
  poReference: string;
  paymentTerms: string;
  billingAddress: {
    street: string;
    city: string;
    state: string;
    pincode: string;
  };
  shippingAddress: {
    street: string;
    city: string;
    state: string;
    pincode: string;
  };
  lineItems: LineItem[];
  discountType: 'percentage' | 'amount';
  discountValue: string;
  notes: string;
  termsConditions: string;
}

const indianStates = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab',
  'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
  'Uttarakhand', 'West Bengal',
];

const paymentTermsOptions = ['Net 15', 'Net 30', 'Net 45', 'Net 60', 'Due on Receipt'];


export default function EditInvoicePage() {
  const router = useRouter();
  const params = useParams();
  const invoiceId = String(params?.id ?? '');

  // Empty starting form — populated from the real invoice record on load.
  const emptyForm = (): InvoiceFormData => ({
    invoiceNumber: '',
    customerId: '',
    customer: '',
    customerGST: '',
    invoiceDate: '',
    dueDate: '',
    poReference: '',
    paymentTerms: 'Net 30',
    billingAddress: { street: '', city: '', state: 'Maharashtra', pincode: '' },
    shippingAddress: { street: '', city: '', state: 'Maharashtra', pincode: '' },
    lineItems: [
      { id: '1', item: '', description: '', hsn: '', quantity: '1', unitPrice: '0', taxRate: '18', taxType: 'CGST+SGST' },
    ],
    discountType: 'amount',
    discountValue: '0',
    notes: '',
    termsConditions: '',
  });

  const [formData, setFormData] = useState<InvoiceFormData>(emptyForm);
  const [side, setSide] = useState<'Customer' | 'Vendor'>('Customer');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Fetch the real invoice record and prefill form if found
  useEffect(() => {
    if (!invoiceId) return;
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);
    InvoiceService.getInvoiceById(invoiceId)
      .then((inv) => {
        if (cancelled) return;
        if (inv.status !== InvoiceStatus.DRAFT) {
          setLoadError(`Invoice ${inv.invoiceNumber} is ${inv.statusLabel}; only a draft can be edited.`);
        }
        setSide(inv.partyType === 'Vendor' ? 'Vendor' : 'Customer');
        const igst = inv.taxBreakup?.some((t) => /IGST/i.test(t.taxName));
        const address = (text?: string) => ({ street: text ?? '', city: '', state: '', pincode: '' });
        setFormData((prev) => ({
          ...prev,
          invoiceNumber: inv.invoiceNumber,
          customerId: inv.partyId,
          customer: inv.partyName,
          invoiceDate: inv.invoiceDate.toISOString().slice(0, 10),
          dueDate: inv.dueDate.toISOString().slice(0, 10),
          poReference: inv.poNumber ?? '',
          paymentTerms: String(inv.paymentTerms || prev.paymentTerms),
          billingAddress: address(inv.billingAddress),
          shippingAddress: address(inv.shippingAddress),
          lineItems: (inv.lineItems ?? []).length
            ? (inv.lineItems ?? []).map((li, idx) => ({
                id: String(li.id ?? idx + 1),
                item: li.productName,
                description: li.description ?? '',
                hsn: li.hsnCode ?? '',
                quantity: String(li.quantity),
                unitPrice: String(li.unitPrice),
                taxRate: String(li.taxRate),
                taxType: (igst ? 'IGST' : 'CGST+SGST') as 'CGST+SGST' | 'IGST',
              }))
            : prev.lineItems,
          discountType: 'amount',
          discountValue: String(Math.max(0, inv.totalDiscount - (inv.lineItems ?? []).reduce((s, l) => s + (l.quantity * l.unitPrice * l.discount) / 100, 0))),
          notes: inv.notes ?? '',
          termsConditions: inv.terms ?? '',
        }));
      })
      .catch((err: any) => {
        if (!cancelled) setLoadError(err?.message || 'Failed to load invoice.');
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [invoiceId]);


  const updateFormData = (field: keyof InvoiceFormData, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const updateAddress = (type: 'billingAddress' | 'shippingAddress', field: string, value: string) => {
    setFormData(prev => ({
      ...prev,
      [type]: { ...prev[type], [field]: value }
    }));
  };

  const handleCustomerChange = (party: InvoiceParty | null) => {
    setFormData((prev) => ({
      ...prev,
      customerId: party?.id ?? '',
      customer: party?.name ?? '',
      customerGST: party?.gstNumber ?? '',
      billingAddress: party?.billingAddress
        ? { street: party.billingAddress, city: '', state: party.billingState ?? '', pincode: '' }
        : prev.billingAddress,
    }));
  };

  const gstMode: 'intra' | 'inter' = formData.lineItems[0]?.taxType === 'IGST' ? 'inter' : 'intra';
  const setGstMode = (mode: 'intra' | 'inter') =>
    updateFormData(
      'lineItems',
      (formData.lineItems ?? []).map((li) => ({ ...li, taxType: mode === 'inter' ? 'IGST' : 'CGST+SGST' })),
    );

  const addLineItem = () => {
    const newItem: LineItem = {
      id: Math.random().toString(36).substr(2, 9),
      item: '',
      description: '',
      hsn: '',
      quantity: '1',
      unitPrice: '0',
      taxRate: '18',
      taxType: gstMode === 'inter' ? 'IGST' : 'CGST+SGST',
    };
    updateFormData('lineItems', [...formData.lineItems, newItem]);
  };

  const duplicateLineItem = (index: number) => {
    const itemToDuplicate = formData.lineItems[index];
    const newItem: LineItem = {
      ...itemToDuplicate,
      id: Math.random().toString(36).substr(2, 9),
    };
    const newItems = [...formData.lineItems];
    newItems.splice(index + 1, 0, newItem);
    updateFormData('lineItems', newItems);
  };

  const removeLineItem = (index: number) => {
    if ((formData.lineItems ?? []).length > 1) {
      updateFormData('lineItems', (formData.lineItems ?? []).filter((_, i) => i !== index));
    }
  };

  const updateLineItem = (index: number, field: keyof LineItem, value: string) => {
    const updated = [...formData.lineItems];
    updated[index] = { ...updated[index], [field]: value };
    updateFormData('lineItems', updated);
  };

  const calculateLineTotal = (item: LineItem) => {
    const quantity = parseFloat(item.quantity) || 0;
    const unitPrice = parseFloat(item.unitPrice) || 0;
    const taxRate = parseFloat(item.taxRate) || 0;
    const subtotal = quantity * unitPrice;
    const taxAmount = (subtotal * taxRate) / 100;
    return subtotal + taxAmount;
  };

  const calculateTotals = () => {
    const subtotal = (formData.lineItems ?? []).reduce((sum, item) => {
      return sum + (parseFloat(item.quantity) || 0) * (parseFloat(item.unitPrice) || 0);
    }, 0);

    const taxAmount = (formData.lineItems ?? []).reduce((sum, item) => {
      const itemSubtotal = (parseFloat(item.quantity) || 0) * (parseFloat(item.unitPrice) || 0);
      return sum + (itemSubtotal * (parseFloat(item.taxRate) || 0)) / 100;
    }, 0);

    let discount = 0;
    if (formData.discountType === 'percentage') {
      discount = (subtotal * (parseFloat(formData.discountValue) || 0)) / 100;
    } else {
      discount = parseFloat(formData.discountValue) || 0;
    }

    const total = subtotal + taxAmount - discount;

    return {
      subtotal,
      taxAmount,
      cgst: formData.lineItems[0]?.taxType === 'CGST+SGST' ? taxAmount / 2 : 0,
      sgst: formData.lineItems[0]?.taxType === 'CGST+SGST' ? taxAmount / 2 : 0,
      igst: formData.lineItems[0]?.taxType === 'IGST' ? taxAmount : 0,
      discount,
      total,
    };
  };

  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (!invoiceId) return;
    setIsSubmitting(true);
    try {
      const fmt = (a: InvoiceFormData['billingAddress']) => [a.street, a.city, a.state, a.pincode].filter(Boolean).join(', ');
      const { subtotal } = calculateTotals();
      const discountValue = parseFloat(formData.discountValue) || 0;
      await InvoiceService.updateInvoice(invoiceId, {
        ...(side === 'Vendor'
          ? { vendorId: formData.customerId, vendorName: formData.customer }
          : { customerId: formData.customerId, customerName: formData.customer }),
        customerAddress: fmt(formData.billingAddress),
        shippingAddress: fmt(formData.shippingAddress),
        invoiceDate: formData.invoiceDate,
        dueDate: formData.dueDate,
        paymentTerms: formData.paymentTerms,
        poNumber: formData.poReference,
        notes: formData.notes,
        terms: formData.termsConditions,
        gstMode,
        discountAmount:
          formData.discountType === 'percentage' ? Math.round(subtotal * discountValue) / 100 : discountValue,
        lineItems: (formData.lineItems ?? []).map((li) => ({
          productName: li.item,
          description: li.description,
          hsnCode: li.hsn,
          quantity: parseFloat(li.quantity) || 0,
          unitPrice: parseFloat(li.unitPrice) || 0,
          taxRate: parseFloat(li.taxRate) || 0,
          discount: 0,
        })),
      });
      router.push(`/finance/invoices/view/${invoiceId}`);
    } catch (err: any) {
      alert(err?.message || 'Failed to update invoice');
    } finally {
      setIsSubmitting(false);
    }
  };

  const totals = calculateTotals();

  return (
    <div className="w-full h-screen flex flex-col bg-gray-50">
      <div className="flex-1 overflow-y-auto">
        <div className="w-full px-3 py-2 w-full max-w-full">
          {/* Header */}
          <div className="mb-3">
            <button
              onClick={() => router.back()}
              className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
            >
              <ArrowLeft className="h-5 w-5" />
              <span className="font-medium">Back to Invoice</span>
            </button>

            <div className="flex items-center space-x-4">
              <div className="h-12 w-12 bg-gradient-to-br from-blue-500 to-blue-600 rounded-full flex items-center justify-center">
                <Receipt className="h-6 w-6 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">Edit Invoice</h1>
                <p className="text-sm text-gray-600">Update invoice information and line items</p>
              </div>
            </div>
          </div>

          {isLoading && (
            <div className="mb-3 bg-blue-50 border border-blue-200 rounded-lg p-2 text-sm text-blue-700">
              Loading invoice…
            </div>
          )}
          {loadError && !isLoading && (
            <div className="mb-3 bg-red-50 border border-red-200 rounded-lg p-2 text-sm text-red-700">
              {loadError}
            </div>
          )}

          {/* Form */}
          <div className="space-y-3">
            {/* Basic Invoice Details */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                <Receipt className="h-5 w-5 mr-2 text-blue-600" />
                Invoice Details
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Invoice Number <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.invoiceNumber}
                    onChange={(e) => updateFormData('invoiceNumber', e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="INV-2024-00001"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Invoice Date <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
                    <input
                      type="date"
                      value={formData.invoiceDate}
                      onChange={(e) => updateFormData('invoiceDate', e.target.value)}
                      className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Due Date <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-gray-400" />
                    <input
                      type="date"
                      value={formData.dueDate}
                      onChange={(e) => updateFormData('dueDate', e.target.value)}
                      className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">PO Reference</label>
                  <input
                    type="text"
                    value={formData.poReference}
                    onChange={(e) => updateFormData('poReference', e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="PO-2024-00001"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Payment Terms</label>
                  <select
                    value={formData.paymentTerms}
                    onChange={(e) => updateFormData('paymentTerms', e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {paymentTermsOptions.map(term => (
                      <option key={term} value={term}>{term}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Customer Details */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <h2 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                <Building2 className="h-5 w-5 mr-2 text-blue-600" />
                {side} Details
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {side} <span className="text-red-500">*</span>
                  </label>
                  <InvoicePartyPicker side={side} value={formData.customerId} onChange={handleCustomerChange} />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">{side} GST Number</label>
                  <input
                    type="text"
                    value={formData.customerGST}
                    onChange={(e) => updateFormData('customerGST', e.target.value)}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    placeholder="27AAACT2727Q1ZV"
                  />
                </div>
              </div>
            </div>

            {/* Addresses */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Billing Address */}
              <div className="bg-white rounded-lg border border-gray-200 p-3">
                <h2 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <MapPin className="h-5 w-5 mr-2 text-blue-600" />
                  Billing Address
                </h2>

                <div className="space-y-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Street Address</label>
                    <input
                      type="text"
                      value={formData.billingAddress.street}
                      onChange={(e) => updateAddress('billingAddress', 'street', e.target.value)}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">City</label>
                      <input
                        type="text"
                        value={formData.billingAddress.city}
                        onChange={(e) => updateAddress('billingAddress', 'city', e.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Pincode</label>
                      <input
                        type="text"
                        value={formData.billingAddress.pincode}
                        onChange={(e) => updateAddress('billingAddress', 'pincode', e.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">State</label>
                    <select
                      value={formData.billingAddress.state}
                      onChange={(e) => updateAddress('billingAddress', 'state', e.target.value)}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {indianStates.map(state => (
                        <option key={state} value={state}>{state}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Shipping Address */}
              <div className="bg-white rounded-lg border border-gray-200 p-3">
                <h2 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <MapPin className="h-5 w-5 mr-2 text-blue-600" />
                  Shipping Address
                </h2>

                <div className="space-y-2">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Street Address</label>
                    <input
                      type="text"
                      value={formData.shippingAddress.street}
                      onChange={(e) => updateAddress('shippingAddress', 'street', e.target.value)}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">City</label>
                      <input
                        type="text"
                        value={formData.shippingAddress.city}
                        onChange={(e) => updateAddress('shippingAddress', 'city', e.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Pincode</label>
                      <input
                        type="text"
                        value={formData.shippingAddress.pincode}
                        onChange={(e) => updateAddress('shippingAddress', 'pincode', e.target.value)}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">State</label>
                    <select
                      value={formData.shippingAddress.state}
                      onChange={(e) => updateAddress('shippingAddress', 'state', e.target.value)}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {indianStates.map(state => (
                        <option key={state} value={state}>{state}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Line Items */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
              <div className="flex items-center justify-between mb-2">
                <h2 className="text-lg font-bold text-gray-900 flex items-center">
                  <Package className="h-5 w-5 mr-2 text-blue-600" />
                  Line Items
                </h2>
                <button
                  onClick={addLineItem}
                  className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add Item</span>
                </button>
              </div>

              <div className="space-y-2">
                {(formData.lineItems ?? []).map((item, index) => (
                  <div key={item.id} className="border border-gray-200 rounded-lg p-3 bg-gray-50">
                    <div className="grid grid-cols-12 gap-2">
                      {/* Item Details */}
                      <div className="col-span-12 md:col-span-4">
                        <label className="block text-xs font-medium text-gray-700 mb-1">Item Name</label>
                        <input
                          type="text"
                          value={item.item}
                          onChange={(e) => updateLineItem(index, 'item', e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                          placeholder="Product/Service name"
                        />
                      </div>

                      <div className="col-span-12 md:col-span-4">
                        <label className="block text-xs font-medium text-gray-700 mb-1">Description</label>
                        <input
                          type="text"
                          value={item.description}
                          onChange={(e) => updateLineItem(index, 'description', e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                          placeholder="Item description"
                        />
                      </div>

                      <div className="col-span-6 md:col-span-2">
                        <label className="block text-xs font-medium text-gray-700 mb-1">HSN Code</label>
                        <input
                          type="text"
                          value={item.hsn}
                          onChange={(e) => updateLineItem(index, 'hsn', e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                          placeholder="7208"
                        />
                      </div>

                      <div className="col-span-6 md:col-span-2">
                        <label className="block text-xs font-medium text-gray-700 mb-1">Quantity</label>
                        <input
                          type="number"
                          value={item.quantity}
                          onChange={(e) => updateLineItem(index, 'quantity', e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                          placeholder="1"
                        />
                      </div>

                      <div className="col-span-6 md:col-span-3">
                        <label className="block text-xs font-medium text-gray-700 mb-1">Unit Price (₹)</label>
                        <input
                          type="number"
                          value={item.unitPrice}
                          onChange={(e) => updateLineItem(index, 'unitPrice', e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                          placeholder="0.00"
                        />
                      </div>

                      <div className="col-span-6 md:col-span-3">
                        <label className="block text-xs font-medium text-gray-700 mb-1">Tax Type</label>
                        <select
                          value={item.taxType}
                          onChange={(e) => updateLineItem(index, 'taxType', e.target.value as 'CGST+SGST' | 'IGST')}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                        >
                          <option value="CGST+SGST">CGST + SGST</option>
                          <option value="IGST">IGST</option>
                        </select>
                      </div>

                      <div className="col-span-6 md:col-span-2">
                        <label className="block text-xs font-medium text-gray-700 mb-1">Tax Rate (%)</label>
                        <select
                          value={item.taxRate}
                          onChange={(e) => updateLineItem(index, 'taxRate', e.target.value)}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                        >
                          <option value="0">0%</option>
                          <option value="5">5%</option>
                          <option value="12">12%</option>
                          <option value="18">18%</option>
                          <option value="28">28%</option>
                        </select>
                      </div>

                      <div className="col-span-6 md:col-span-2">
                        <label className="block text-xs font-medium text-gray-700 mb-1">Line Total</label>
                        <div className="px-3 py-2 bg-gray-200 rounded-lg text-sm font-semibold text-gray-900">
                          ₹{calculateLineTotal(item).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                        </div>
                      </div>

                      <div className="col-span-12 md:col-span-2 flex items-end space-x-2">
                        <button
                          onClick={() => duplicateLineItem(index)}
                          className="flex-1 p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"

                        >
                          <Copy className="h-5 w-5" />
                        </button>
                        <button
                          onClick={() => removeLineItem(index)}
                          className="flex-1 p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"

                          disabled={(formData.lineItems ?? []).length === 1}
                        >
                          <Trash2 className="h-5 w-5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Totals */}
              <div className="mt-6 bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-3 border border-blue-200">
                <div className="max-w-md ml-auto space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-700">Subtotal:</span>
                    <span className="font-semibold text-gray-900">₹{(totals.subtotal ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                  </div>

                  {totals.cgst > 0 && (
                    <>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-700">CGST (9%):</span>
                        <span className="font-semibold text-gray-900">₹{(totals.cgst ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-700">SGST (9%):</span>
                        <span className="font-semibold text-gray-900">₹{(totals.sgst ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                      </div>
                    </>
                  )}

                  {totals.igst > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-700">IGST (18%):</span>
                      <span className="font-semibold text-gray-900">₹{(totals.igst ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                    </div>
                  )}

                  <div className="flex justify-between items-center text-sm">
                    <span className="text-gray-700">Discount:</span>
                    <div className="flex items-center space-x-2">
                      <select
                        value={formData.discountType}
                        onChange={(e) => updateFormData('discountType', e.target.value)}
                        className="px-2 py-1 border border-gray-300 rounded text-xs"
                      >
                        <option value="amount">₹</option>
                        <option value="percentage">%</option>
                      </select>
                      <input
                        type="number"
                        value={formData.discountValue}
                        onChange={(e) => updateFormData('discountValue', e.target.value)}
                        className="w-24 px-2 py-1 border border-gray-300 rounded text-sm"
                        placeholder="0"
                      />
                    </div>
                  </div>

                  <div className="border-t-2 border-blue-300 pt-3 mt-3">
                    <div className="flex justify-between items-center">
                      <span className="text-base font-bold text-gray-900">Total Amount:</span>
                      <span className="text-2xl font-bold text-blue-900">₹{(totals.total ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Notes and Terms */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="bg-white rounded-lg border border-gray-200 p-3">
                <h2 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <FileText className="h-5 w-5 mr-2 text-blue-600" />
                  Notes
                </h2>
                <textarea
                  value={formData.notes}
                  onChange={(e) => updateFormData('notes', e.target.value)}
                  rows={6}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Payment instructions, bank details, etc."
                />
              </div>

              <div className="bg-white rounded-lg border border-gray-200 p-3">
                <h2 className="text-lg font-bold text-gray-900 mb-2 flex items-center">
                  <FileText className="h-5 w-5 mr-2 text-blue-600" />
                  Terms & Conditions
                </h2>
                <textarea
                  value={formData.termsConditions}
                  onChange={(e) => updateFormData('termsConditions', e.target.value)}
                  rows={6}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="Terms and conditions..."
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Fixed Footer */}
      <div className="border-t border-gray-200 bg-white px-3 py-4 flex-shrink-0">
        <div className="flex items-center justify-between">
          <button
            onClick={() => router.back()}
            className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="flex items-center space-x-2 px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            <Save className="h-5 w-5" />
            <span>Save Changes</span>
          </button>
        </div>
      </div>
    </div>
  );
}
