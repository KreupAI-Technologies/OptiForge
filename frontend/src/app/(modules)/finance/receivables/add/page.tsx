'use client';

import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Save,
  Receipt,
  AlertCircle,
  CheckCircle,
  Banknote,
  TrendingUp,
  FileCheck,
} from 'lucide-react';
import { FinanceService } from '@/services/finance.service';
import { companyCurrency, currencySign } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';
import { EmployeeOptions } from '@/components/ui/EmployeeOptions';

// TypeScript Interfaces
interface UnpaidInvoice {
  id: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  amount: number;
  balanceAmount: number;
  agingDays: number;
  status: 'outstanding' | 'overdue';
}

interface CustomerCreditInfo {
  creditLimit: number;
  creditUsed: number;
  availableCredit: number;
  creditStatus: 'approved' | 'on_hold' | 'suspended';
  paymentTerms: string;
  riskRating: 'low' | 'medium' | 'high';
}

interface ReceivableFormData {
  customerId: string;
  customerName: string;
  selectedInvoice: string;
  amount: number;
  dueDate: string;

  // Collection Details
  collectionAgent: string;
  collectionPriority: 'low' | 'medium' | 'high';

  // Credit Check
  creditCheckPerformed: boolean;
  creditInfo?: CustomerCreditInfo;

  // Notes
  notes: string;
  internalRemarks: string;
}

// Customer (AR account) shape used by the customer/invoice dropdowns
interface IndianCustomer {
  id: string;
  name: string;
  city: string;
  category: string;
  creditInfo: CustomerCreditInfo;
  unpaidInvoices: UnpaidInvoice[];
}

export default function AddReceivablePage() {
  const router = useRouter();

  const [formData, setFormData] = useState<ReceivableFormData>({
    customerId: '',
    customerName: '',
    selectedInvoice: '',
    amount: 0,
    dueDate: '',

    collectionAgent: '',
    collectionPriority: listStart('collection_priority'),

    creditCheckPerformed: false,
    creditInfo: undefined,

    notes: '',
    internalRemarks: '',
  });

  const [accounts, setAccounts] = useState<any[]>([]);
  const [indianCustomers, setIndianCustomers] = useState<IndianCustomer[]>([]);
  const [selectedCustomerData, setSelectedCustomerData] = useState<IndianCustomer | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saveToQueue, setSaveToQueue] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const raw = (await FinanceService.getReceivables()) as any[];
        const mapped: IndianCustomer[] = (raw ?? []).map((c) => {
          const invoicesRaw: any[] = Array.isArray(c.invoices) ? c.invoices : [];
          const unpaidInvoices: UnpaidInvoice[] = invoicesRaw
            .filter((inv) => Number(inv.balanceAmount ?? inv.balance ?? inv.amount ?? 0) > 0)
            .map((inv, i) => {
              const agingDays = Number(inv.agingDays ?? 0);
              return {
                id: String(inv.id ?? inv.invoiceId ?? i),
                invoiceNumber: inv.invoiceNumber ?? inv.number ?? `INV-${i}`,
                invoiceDate: inv.invoiceDate ?? inv.date ?? '',
                dueDate: inv.dueDate ?? '',
                amount: Number(inv.amount ?? inv.totalAmount ?? 0),
                balanceAmount: Number(inv.balanceAmount ?? inv.balance ?? inv.amount ?? 0),
                agingDays,
                status: (agingDays > 30 ? 'overdue' : 'outstanding') as UnpaidInvoice['status'],
              };
            });
          const creditStatusRaw = String(c.creditStatus ?? 'approved').toLowerCase();
          const creditStatus: CustomerCreditInfo['creditStatus'] =
            creditStatusRaw.includes('hold') ? 'on_hold'
              : creditStatusRaw.includes('suspend') ? 'suspended'
              : 'approved';
          const riskRaw = String(c.riskRating ?? 'low').toLowerCase();
          const riskRating: CustomerCreditInfo['riskRating'] =
            riskRaw.includes('high') ? 'high' : riskRaw.includes('med') ? 'medium' : 'low';
          return {
            id: c.customerId ?? c.customerCode ?? c.id,
            name: c.customerName ?? c.name ?? '-',
            city: c.city ?? '-',
            category: c.customerCategory ?? '-',
            creditInfo: {
              creditLimit: Number(c.creditLimit ?? 0),
              creditUsed: Number(c.creditUsed ?? 0),
              availableCredit: Number(c.availableCredit ?? 0),
              creditStatus,
              paymentTerms: c.paymentTerms ?? '-',
              riskRating,
            },
            unpaidInvoices,
          };
        });
        if (!cancelled) {
          setAccounts(raw ?? []);
          setIndianCustomers(mapped);
        }
      } catch {
        if (!cancelled) setIndianCustomers([]);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCustomerChange = (customerId: string) => {
    const customer = indianCustomers.find(c => c.id === customerId);

    if (customer) {
      setSelectedCustomerData(customer);
      setFormData({
        ...formData,
        customerId,
        customerName: customer.name,
        selectedInvoice: '',
        amount: 0,
        dueDate: '',
        creditCheckPerformed: true,
        creditInfo: customer.creditInfo,
      });
    } else {
      setSelectedCustomerData(null);
      setFormData({
        ...formData,
        customerId: '',
        customerName: '',
        selectedInvoice: '',
        amount: 0,
        dueDate: '',
        creditCheckPerformed: false,
        creditInfo: undefined,
      });
    }
  };

  const handleInvoiceChange = (invoiceId: string) => {
    if (!selectedCustomerData) return;

    const invoice = (selectedCustomerData.unpaidInvoices ?? []).find(inv => inv.id === invoiceId);

    if (invoice) {
      setFormData({
        ...formData,
        selectedInvoice: invoiceId,
        amount: invoice.balanceAmount,
        dueDate: invoice.dueDate,
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent, addToQueue: boolean = false) => {
    e.preventDefault();
    setSubmitError(null);

    // Credit check validation
    if (formData.creditInfo?.creditStatus !== 'approved') {
      alert('Warning: Customer credit is not approved. Please review before proceeding.');
    }

    if (formData.amount > (formData.creditInfo?.availableCredit || 0)) {
      const proceed = confirm(
        `Warning: Invoice amount (${formatCurrency(formData.amount)}) exceeds available credit (${formatCurrency(formData.creditInfo?.availableCredit || 0)}). Do you want to proceed?`
      );
      if (!proceed) {
        return;
      }
    }

    setIsSubmitting(true);
    setSaveToQueue(addToQueue);

    try {
      // The customer already has a receivables account: the follow-up is recorded on it.
      const account = accounts.find((c) => (c.customerId ?? c.customerCode ?? c.id) === formData.customerId);
      if (!account) throw new Error('Select a customer.');
      const invoice = selectedCustomerData?.unpaidInvoices.find((inv) => inv.id === formData.selectedInvoice);
      await FinanceService.updateReceivable(account.id, {
        collectionAgent: formData.collectionAgent || undefined,
        collectionPriority: formData.collectionPriority,
      });
      await FinanceService.createCollectionActivity({
        receivableId: account.id,
        activityType: 'follow_up',
        notes: [
          addToQueue ? 'Added to the collection queue' : 'Receivable reviewed',
          invoice && `Invoice ${invoice.invoiceNumber}, due ${formData.dueDate || 'date not set'}`,
          formData.amount > 0 && `Amount ${formatCurrency(formData.amount)}`,
          formData.notes,
          formData.internalRemarks && `Internal: ${formData.internalRemarks}`,
        ]
          .filter(Boolean)
          .join('. '),
        followUpDate: addToQueue ? formData.dueDate || undefined : undefined,
      });
      router.push('/finance/receivables');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create receivable');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: companyCurrency(),
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const getCreditUtilizationPercentage = () => {
    if (!formData.creditInfo) return 0;
    return (formData.creditInfo.creditUsed / formData.creditInfo.creditLimit) * 100;
  };

  const getAgingStatus = (days: number) => {
    if (days <= 30) return { label: 'Current', color: 'text-green-700', bgColor: 'bg-green-100' };
    if (days <= 60) return { label: '31-60 Days', color: 'text-blue-700', bgColor: 'bg-blue-100' };
    if (days <= 90) return { label: '61-90 Days', color: 'text-yellow-700', bgColor: 'bg-yellow-100' };
    return { label: '90+ Days', color: 'text-red-700', bgColor: 'bg-red-100' };
  };

  return (
    <div className="p-3">
      {/* Header */}
      <div className="mb-2">
        <button
          onClick={() => router.push('/finance/receivables')}
          className="flex items-center space-x-2 text-gray-600 hover:text-gray-900 mb-2"
        >
          <ArrowLeft className="h-4 w-4" />
          <span className="font-medium">Back to Receivables</span>
        </button>

        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Add New Receivable</h1>
            <p className="text-sm text-gray-600 mt-1">Create new receivable and add to collection queue</p>
          </div>
        </div>
      </div>

      <form className="space-y-2">
        {/* Customer Selection */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center">
            Select Customer
          </h2>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Customer <span className="text-red-500">*</span>
            </label>
            <select
              value={formData.customerId}
              onChange={(e) => handleCustomerChange(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              required
            >
              <option value="">Select Customer</option>
              {indianCustomers.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name} - {customer.city} ({customer.category})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Credit Check Results */}
        {formData.creditCheckPerformed && formData.creditInfo && (
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-semibold text-gray-900 flex items-center">
                Credit Check
              </h2>
              <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${
                formData.creditInfo.creditStatus === 'approved' ? 'bg-green-100 text-green-700' :
                formData.creditInfo.creditStatus === 'on_hold' ? 'bg-yellow-100 text-yellow-700' :
                'bg-red-100 text-red-700'
              }`}>
                {(formData.creditInfo.creditStatus ?? '').replace('_', ' ').toUpperCase()}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-2">
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center space-x-2 mb-2">
                  <Banknote className="h-4 w-4 text-gray-400" />
                  <p className="text-xs font-medium text-gray-600">Credit Limit</p>
                </div>
                <p className="text-xl font-semibold text-gray-900">{formatCurrency(formData.creditInfo.creditLimit)}</p>
              </div>

              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center space-x-2 mb-2">
                  <TrendingUp className="h-4 w-4 text-gray-400" />
                  <p className="text-xs font-medium text-gray-600">Credit Used</p>
                </div>
                <p className="text-xl font-semibold text-gray-900">{formatCurrency(formData.creditInfo.creditUsed)}</p>
                <p className="text-xs text-gray-600 mt-1">{getCreditUtilizationPercentage().toFixed(1)}% utilized</p>
              </div>

              <div className={`rounded-lg p-3 border ${
                formData.creditInfo.availableCredit > 1000000 ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'
              }`}>
                <div className="flex items-center space-x-2 mb-2">
                  <CheckCircle className={`h-5 w-5 ${formData.creditInfo.availableCredit > 1000000 ? 'text-green-600' : 'text-red-600'}`} />
                  <p className={`text-xs font-medium uppercase ${formData.creditInfo.availableCredit > 1000000 ? 'text-green-600' : 'text-red-600'}`}>Available Credit</p>
                </div>
                <p className={`text-xl font-semibold ${formData.creditInfo.availableCredit > 1000000 ? 'text-green-900' : 'text-red-900'}`}>
                  {formatCurrency(formData.creditInfo.availableCredit)}
                </p>
              </div>
            </div>

            {/* Credit Utilization Bar */}
            <div className="mb-2">
              <div className="flex justify-between text-sm mb-2">
                <span className="text-gray-600">Credit Utilization</span>
                <span className="font-semibold text-gray-900">{getCreditUtilizationPercentage().toFixed(1)}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-3">
                <div
                  className={`h-3 rounded-full ${
                    getCreditUtilizationPercentage() > 80 ? 'bg-red-600' :
                    getCreditUtilizationPercentage() > 60 ? 'bg-yellow-600' :
                    'bg-green-600'
                  }`}
                  style={{ width: `${getCreditUtilizationPercentage()}%` }}
                ></div>
              </div>
            </div>

            {/* Risk Rating & Payment Terms */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div className="bg-gray-50 rounded p-3">
                <p className="text-xs font-medium text-gray-500 mb-1">Risk Rating</p>
                <span className={`px-3 py-1 text-sm font-semibold rounded ${
                  formData.creditInfo.riskRating === 'low' ? 'bg-green-100 text-green-700' :
                  formData.creditInfo.riskRating === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                  'bg-red-100 text-red-700'
                }`}>
                  {(formData.creditInfo.riskRating ?? '').charAt(0).toUpperCase() + (formData.creditInfo.riskRating ?? '').slice(1)} Risk
                </span>
              </div>
              <div className="bg-gray-50 rounded p-3">
                <p className="text-xs font-medium text-gray-500 mb-1">Payment Terms</p>
                <p className="text-sm font-semibold text-gray-900">{formData.creditInfo.paymentTerms}</p>
              </div>
            </div>

            {/* Credit Warnings */}
            {formData.creditInfo.creditStatus !== 'approved' && (
              <div className="mt-3 bg-yellow-50 border border-yellow-200 rounded-lg p-3 flex items-start space-x-3">
                <AlertCircle className="h-4 w-4 text-yellow-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-semibold text-yellow-900">Credit Status Warning</p>
                  <p className="text-sm text-yellow-700 mt-1">
                    Customer credit is {(formData.creditInfo.creditStatus ?? '').replace('_', ' ')}. Please review before proceeding with collection.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Invoice Selection */}
        {selectedCustomerData && (
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center">
              Select Invoice
            </h2>

            {(selectedCustomerData.unpaidInvoices ?? []).length === 0 ? (
              <div className="text-center py-6 text-gray-500">
                <Receipt className="h-5 w-5 mb-3 text-gray-400" />
                <p>No unpaid invoices for this customer.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {(selectedCustomerData.unpaidInvoices ?? []).map((invoice) => {
                  const agingStatus = getAgingStatus(invoice.agingDays);
                  const isSelected = formData.selectedInvoice === invoice.id;

                  return (
                    <div
                      key={invoice.id}
                      onClick={() => handleInvoiceChange(invoice.id)}
                      className={`border-2 rounded-lg p-3 cursor-pointer ${
                        isSelected ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center space-x-3">
                          <div className={`h-5 w-5 rounded-full border-2 flex items-center justify-center ${
                            isSelected ? 'border-blue-500 bg-blue-500' : 'border-gray-300'
                          }`}>
                            {isSelected && <CheckCircle className="h-4 w-4 text-white" />}
                          </div>
                          <span className="text-base font-semibold text-gray-900">{invoice.invoiceNumber}</span>
                        </div>
                        <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${agingStatus.bgColor} ${agingStatus.color}`}>
                          {invoice.agingDays} days old
                        </span>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 ml-8">
                        <div>
                          <p className="text-xs text-gray-500">Invoice Date</p>
                          <p className="text-sm font-semibold text-gray-900">{invoice.invoiceDate}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500">Due Date</p>
                          <p className="text-sm font-semibold text-gray-900">{invoice.dueDate}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500">Total Amount</p>
                          <p className="text-sm font-semibold text-gray-900">{formatCurrency(invoice.amount)}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500">Balance Due</p>
                          <p className="text-sm font-semibold text-red-600">{formatCurrency(invoice.balanceAmount)}</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Amount & Due Date (Auto-filled) */}
        {formData.selectedInvoice && (
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center">
              Amount Details
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Amount ({currencySign()}) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  value={formData.amount}
                  onChange={(e) => setFormData({ ...formData, amount: parseFloat(e.target.value) || 0 })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="0.00"
                  min="0"
                  step="0.01"
                  required
                />
                {formData.amount > 0 && (
                  <p className="text-sm text-gray-600 mt-1">{formatCurrency(formData.amount)}</p>
                )}
                {formData.amount > (formData.creditInfo?.availableCredit || 0) && (
                  <p className="text-sm text-red-600 mt-1 flex items-center space-x-1">
                    <AlertCircle className="h-4 w-4" />
                    <span>Exceeds available credit</span>
                  </p>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Due Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={formData.dueDate}
                  onChange={(e) => setFormData({ ...formData, dueDate: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                />
              </div>
            </div>
          </div>
        )}

        {/* Collection Details */}
        {formData.selectedInvoice && (
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center">
              Collection Details
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {/* Collection Agent */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Assign Collection Agent <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.collectionAgent}
                  onChange={(e) => setFormData({ ...formData, collectionAgent: e.target.value })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required
                >
                  <option value="">Select Agent</option>
                  <EmployeeOptions value={formData.collectionAgent} />
                </select>
              </div>

              {/* Collection Priority */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Collection Priority <span className="text-red-500">*</span>
                </label>
                <ListSelect list="collection_priority"
                  value={formData.collectionPriority}
                  onChange={(e) => setFormData({ ...formData, collectionPriority: e.target.value as any })}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  required />
              </div>

              {/* Notes */}
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Collection Notes
                </label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Enter any collection notes or special instructions"
                  rows={3}
                />
              </div>

              {/* Internal Remarks */}
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Internal Remarks (Not visible to customer)
                </label>
                <textarea
                  value={formData.internalRemarks}
                  onChange={(e) => setFormData({ ...formData, internalRemarks: e.target.value })}
                  className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Enter internal remarks for team use only"
                  rows={2}
                />
              </div>
            </div>
          </div>
        )}

        {/* Submit Error */}
        {submitError && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" />
            {submitError}
          </div>
        )}

        {/* Action Buttons */}
        {formData.selectedInvoice && (
          <div className="flex items-center justify-end space-x-3">
            <Button
              variant="outline"
              type="button"
              onClick={() => router.push('/finance/receivables')}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={(e) => handleSubmit(e, false)}
              disabled={isSubmitting}
            >
              <Save />
              <span>{isSubmitting && !saveToQueue ? 'Saving...' : 'Save'}</span>
            </Button>
            <Button
              type="button"
              onClick={(e) => handleSubmit(e, true)}
              disabled={isSubmitting}
            >
              <FileCheck />
              <span>{isSubmitting && saveToQueue ? 'Adding...' : 'Save & Add to Collection Queue'}</span>
            </Button>
          </div>
        )}
      </form>
    </div>
  );
}
