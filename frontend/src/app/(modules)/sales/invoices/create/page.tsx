'use client';

import { Button } from '@/components/ui/button';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Plus, X, Save, Send, Eye } from 'lucide-react';
import { InvoiceService } from '@/services/invoice.service';
import { InvoicePartyPicker } from '@/components/finance/InvoicePartyPicker';
import { currencySign } from '@/lib/currency';

interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  taxRate: number;
  discount: number;
  discountType: 'percent' | 'fixed';
  amount: number;
}

export default function CreateInvoicePage() {
  const router = useRouter();
  const [invoiceDate, setInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('net_30');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [items, setItems] = useState<InvoiceItem[]>([
    {
      id: '1',
      description: '',
      quantity: 1,
      unitPrice: 0,
      taxRate: 18,
      discount: 0,
      discountType: 'percent',
      amount: 0
    }
  ]);

  const addItem = () => {
    const newItem: InvoiceItem = {
      id: Date.now().toString(),
      description: '',
      quantity: 1,
      unitPrice: 0,
      taxRate: 18,
      discount: 0,
      discountType: 'percent',
      amount: 0
    };
    setItems([...items, newItem]);
  };

  const removeItem = (id: string) => {
    if (items.length > 1) {
      setItems(items.filter(item => item.id !== id));
    }
  };

  const updateItem = (id: string, field: keyof InvoiceItem, value: any) => {
    setItems(items.map(item => {
      if (item.id === id) {
        const updated = { ...item, [field]: value };
        updated.amount = calculateItemAmount(updated);
        return updated;
      }
      return item;
    }));
  };

  const calculateItemAmount = (item: InvoiceItem): number => {
    let subtotal = item.quantity * item.unitPrice;

    if (item.discountType === 'percent') {
      subtotal = subtotal - (subtotal * item.discount / 100);
    } else {
      subtotal = subtotal - item.discount;
    }

    const tax = subtotal * (item.taxRate / 100);
    return subtotal + tax;
  };

  const subtotal = items.reduce((sum, item) => {
    return sum + (item.quantity * item.unitPrice);
  }, 0);

  const totalDiscount = items.reduce((sum, item) => {
    const itemSubtotal = item.quantity * item.unitPrice;
    if (item.discountType === 'percent') {
      return sum + (itemSubtotal * item.discount / 100);
    }
    return sum + item.discount;
  }, 0);

  const taxableAmount = subtotal - totalDiscount;
  const totalTax = items.reduce((sum, item) => {
    let itemSubtotal = item.quantity * item.unitPrice;
    if (item.discountType === 'percent') {
      itemSubtotal = itemSubtotal - (itemSubtotal * item.discount / 100);
    } else {
      itemSubtotal = itemSubtotal - item.discount;
    }
    return sum + (itemSubtotal * item.taxRate / 100);
  }, 0);

  const total = items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  const deriveDueDate = (): string => {
    if (dueDate) return dueDate;
    const base = new Date(invoiceDate);
    const daysByTerm: Record<string, number> = {
      due_on_receipt: 0, net_15: 15, net_30: 30, net_45: 45, net_60: 60,
    };
    base.setDate(base.getDate() + (daysByTerm[paymentTerms] ?? 30));
    return base.toISOString().split('T')[0];
  };

  const buildPayload = () => ({
    customerId,
    customerName: customerName.trim(),
    customerEmail: customerEmail.trim() || undefined,
    customerAddress: billingAddress.trim() || undefined,
    invoiceDate,
    dueDate: deriveDueDate(),
    paymentTerms: paymentTerms.toUpperCase(),
    notes: notes.trim() || undefined,
    items: items
      .filter((i) => (i.description ?? '').trim())
      .map((i) => ({
        productName: (i.description ?? '').trim(),
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        discountPercent:
          i.discountType === 'percent'
            ? i.discount
            : i.quantity * i.unitPrice > 0
              ? (i.discount / (i.quantity * i.unitPrice)) * 100
              : 0,
        taxRate: i.taxRate,
      })),
  });

  const validate = (): boolean => {
    if (!customerId) { setFormError('Choose the customer.'); return false; }
    if (!items.some((i) => (i.description ?? '').trim() && i.unitPrice > 0)) {
      setFormError('Add at least one line item with a description and price.');
      return false;
    }
    setFormError(null);
    return true;
  };

  const handleSubmit = async () => {
    if (saving || !validate()) return;
    try {
      setSaving(true);
      const created = await InvoiceService.createSalesInvoice(buildPayload());
      const newId = (created as { id?: string })?.id;
      router.push(newId ? `/sales/invoices/${newId}` : '/sales/invoices');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create invoice.');
      setSaving(false);
    }
  };

  return (
    <div className="p-3">
      <div className="w-full space-y-2">
        {/* Inline Header */}
        <div className="flex items-center justify-between gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => window.history.back()}
          >
            <ArrowLeft />
          </Button>
          <div className="flex items-center gap-3 ml-auto">
            <Button
              variant="outline"
              onClick={() => router.push('/sales/invoices')}
            >
              <Eye />
              Preview
            </Button>
            <Button
              variant="outline"
              onClick={handleSubmit}
              disabled={saving}
            >
              <Save />
              Save Draft
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={saving}
            >
              <Send />
              {saving ? 'Saving…' : 'Generate Invoice'}
            </Button>
          </div>
        </div>

        {formError && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-sm">
            {formError}
          </div>
        )}

        {/* Customer Information */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center gap-2">
            Customer Information
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Customer <span className="text-red-500">*</span>
              </label>
              <InvoicePartyPicker
                value={customerId}
                onChange={(p) => {
                  setCustomerId(p?.id ?? '');
                  setCustomerName(p?.name ?? '');
                  if (p?.email) setCustomerEmail(p.email);
                  if (p?.billingAddress) setBillingAddress(p.billingAddress);
                  if (p?.creditDays !== undefined) {
                    const term = ({ 0: 'due_on_receipt', 15: 'net_15', 30: 'net_30', 45: 'net_45', 60: 'net_60' } as Record<number, string>)[p.creditDays];
                    if (term) setPaymentTerms(term);
                  }
                }}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Email
              </label>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="customer@example.com"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Phone
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Billing Address
              </label>
              <input
                type="text"
                value={billingAddress}
                onChange={(e) => setBillingAddress(e.target.value)}
                placeholder="Enter billing address"
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Invoice Details */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Invoice Details</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Invoice Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Due Date <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Payment Terms
              </label>
              <select
                value={paymentTerms}
                onChange={(e) => setPaymentTerms(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="due_on_receipt">Due on Receipt</option>
                <option value="net_15">Net 15</option>
                <option value="net_30">Net 30</option>
                <option value="net_45">Net 45</option>
                <option value="net_60">Net 60</option>
              </select>
            </div>
          </div>
        </div>

        {/* Line Items */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-base font-semibold text-gray-900">Line Items</h2>
            <Button
              size="sm"
              onClick={addItem}
            >
              <Plus />
              Add Item
            </Button>
          </div>

          <div className="space-y-2">
            {items.map((item, index) => (
              <div key={item.id} className="border border-gray-200 rounded-lg p-3 space-y-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-gray-700">Item #{index + 1}</span>
                  {items.length > 1 && (
                    <button
                      onClick={() => removeItem(item.id)}
                      className="text-red-600 hover:text-red-700 p-1"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-6 gap-3">
                  <div className="md:col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Description <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                      placeholder="Item description"
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Quantity
                    </label>
                    <input
                      type="number"
                      value={item.quantity}
                      onChange={(e) => updateItem(item.id, 'quantity', parseFloat(e.target.value) || 0)}
                      min="0"
                      step="1"
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Unit Price ({currencySign()})
                    </label>
                    <input
                      type="number"
                      value={item.unitPrice}
                      onChange={(e) => updateItem(item.id, 'unitPrice', parseFloat(e.target.value) || 0)}
                      min="0"
                      step="0.01"
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Tax Rate (%)
                    </label>
                    <select
                      value={item.taxRate}
                      onChange={(e) => updateItem(item.id, 'taxRate', parseFloat(e.target.value))}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="0">0%</option>
                      <option value="5">5%</option>
                      <option value="12">12%</option>
                      <option value="18">18%</option>
                      <option value="28">28%</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      Amount ({currencySign()})
                    </label>
                    <input
                      type="text"
                      value={Number(item.amount ?? 0).toFixed(2)}
                      readOnly
                      className="h-8 w-full bg-gray-50 text-gray-700 rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Summary */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <div className="flex justify-between items-start">
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Notes</h3>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Add any notes or payment instructions..."
                rows={4}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
              />
            </div>

            <div className="w-80 ml-6">
              <div className="bg-gray-50 rounded-lg p-3 space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Subtotal:</span>
                  <span className="font-medium text-gray-900">{currencySign()}{subtotal.toFixed(2)}</span>
                </div>
                {totalDiscount > 0 && (
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Discount:</span>
                    <span className="font-medium text-green-600">-{currencySign()}{totalDiscount.toFixed(2)}</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Taxable Amount:</span>
                  <span className="font-medium text-gray-900">{currencySign()}{taxableAmount.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Total Tax:</span>
                  <span className="font-medium text-gray-900">{currencySign()}{totalTax.toFixed(2)}</span>
                </div>
                <div className="border-t border-gray-200 pt-3">
                  <div className="flex items-center justify-between">
                    <span className="text-base font-semibold text-gray-900">Total:</span>
                    <span className="text-xl font-semibold text-gray-900">{currencySign()}{total.toFixed(2)}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
