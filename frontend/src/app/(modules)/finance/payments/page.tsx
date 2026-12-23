'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Eye, Edit, CreditCard, Calendar, DollarSign, CheckCircle, XCircle, Clock, Download, ChevronLeft, ChevronRight, AlertCircle, Building, FileText, RefreshCw, Loader2 } from 'lucide-react';
import { PaymentService, Payment as ServicePayment, PaymentStatus, PaymentMethod as ServicePaymentMethod, PaymentType } from '@/services/payment.service';
import { neutralizeCsvFormulas } from '@/lib/csv';

interface Payment {
  id: string;
  paymentNumber: string;
  invoiceNumber: string;
  customerName: string;
  paymentDate: string;
  amount: number;
  paymentMethod: 'bank_transfer' | 'credit_card' | 'check' | 'cash' | 'wire_transfer';
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'refunded';
  referenceNumber: string;
  transactionId: string;
  processedBy: string;
  notes: string;
}

// Map service payment status to UI status
function mapPaymentStatus(status: PaymentStatus): Payment['status'] {
  const statusMap: Record<PaymentStatus, Payment['status']> = {
    [PaymentStatus.DRAFT]: 'pending',
    [PaymentStatus.SUBMITTED]: 'pending',
    [PaymentStatus.APPROVED]: 'processing',
    [PaymentStatus.PROCESSED]: 'completed',
    [PaymentStatus.RECONCILED]: 'completed',
    [PaymentStatus.BOUNCED]: 'failed',
    [PaymentStatus.FAILED]: 'failed',
    [PaymentStatus.CANCELLED]: 'failed',
    [PaymentStatus.REFUNDED]: 'refunded',
  };
  return statusMap[status] || 'pending';
}

// Map service payment method to UI payment method
function mapPaymentMethod(method: ServicePaymentMethod): Payment['paymentMethod'] {
  const methodMap: Partial<Record<ServicePaymentMethod, Payment['paymentMethod']>> = {
    [ServicePaymentMethod.CASH]: 'cash',
    [ServicePaymentMethod.CHEQUE]: 'check',
    [ServicePaymentMethod.DD]: 'check',
    [ServicePaymentMethod.CREDIT_CARD]: 'credit_card',
    [ServicePaymentMethod.DEBIT_CARD]: 'credit_card',
    [ServicePaymentMethod.RTGS]: 'wire_transfer',
  };
  return methodMap[method] || 'bank_transfer';
}

// Transform service payment to UI payment
function transformPayment(pay: ServicePayment): Payment {
  const allocatedInvoice = (pay.allocations ?? []).length > 0 ? pay.allocations[0].invoiceNumber : '';
  return {
    id: pay.id,
    paymentNumber: pay.paymentNumber,
    invoiceNumber: allocatedInvoice,
    customerName: pay.customerName || pay.vendorName || 'Unknown',
    paymentDate: pay.paymentDate ? String(pay.paymentDate).slice(0, 10) : '',
    amount: pay.amount,
    paymentMethod: mapPaymentMethod(pay.method),
    status: mapPaymentStatus(pay.status),
    referenceNumber: pay.reference || '',
    transactionId: pay.transactionId || '',
    processedBy: String((pay as any).approvedBy ?? (pay as any).createdBy ?? ''),
    notes: pay.notes || '',
  };
}

const statusColors = {
  pending: 'bg-yellow-100 text-yellow-700',
  processing: 'bg-blue-100 text-blue-700',
  completed: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
  refunded: 'bg-orange-100 text-orange-700',
};

const statusLabels = {
  pending: 'Pending',
  processing: 'Processing',
  completed: 'Completed',
  failed: 'Failed',
  refunded: 'Refunded',
};

const methodColors = {
  bank_transfer: 'bg-blue-100 text-blue-700',
  credit_card: 'bg-purple-100 text-purple-700',
  check: 'bg-gray-100 text-gray-700',
  cash: 'bg-green-100 text-green-700',
  wire_transfer: 'bg-indigo-100 text-indigo-700',
};

const methodLabels = {
  bank_transfer: 'Bank Transfer',
  credit_card: 'Credit Card',
  check: 'Check',
  cash: 'Cash',
  wire_transfer: 'Wire Transfer',
};

// Loading skeleton for payments table
function PaymentsTableSkeleton() {
  return (
    <div className="animate-pulse">
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="bg-gray-100 rounded-lg p-3 h-24">
              <div className="h-3 bg-gray-200 rounded w-1/2 mb-2"></div>
              <div className="h-6 bg-gray-200 rounded w-2/3"></div>
            </div>
          ))}
        </div>
      </div>
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="p-3 border-b border-gray-200">
          <div className="h-10 bg-gray-100 rounded"></div>
        </div>
        <div className="divide-y divide-gray-200">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="p-3 flex items-center gap-2">
              <div className="h-10 w-10 bg-gray-100 rounded-full"></div>
              <div className="flex-1 space-y-2">
                <div className="h-4 bg-gray-100 rounded w-1/4"></div>
                <div className="h-3 bg-gray-100 rounded w-1/3"></div>
              </div>
              <div className="h-8 w-20 bg-gray-100 rounded"></div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function PaymentsPage() {
  const router = useRouter();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [methodFilter, setMethodFilter] = useState<string>('all');

  // Fetch payments from service
  useEffect(() => {
    async function fetchPayments() {
      try {
        setLoading(true);
        setError(null);
        const response = await PaymentService.getAllPayments({
          type: PaymentType.RECEIVED, // Get received payments
          limit: 100,
        });
        const transformedPayments = (response.data ?? []).map(transformPayment);
        setPayments(transformedPayments);
      } catch (err) {
        console.error('Failed to fetch payments:', err);
        setError('Failed to load payments. Please try again.');
      } finally {
        setLoading(false);
      }
    }

    fetchPayments();
  }, []);

  // Refresh function
  const refreshPayments = async () => {
    try {
      setLoading(true);
      const response = await PaymentService.getAllPayments({
        type: PaymentType.RECEIVED,
        limit: 100,
      });
      const transformedPayments = (response.data ?? []).map(transformPayment);
      setPayments(transformedPayments);
    } catch (err) {
      console.error('Failed to refresh payments:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredPayments = payments.filter((payment) => {
    const matchesSearch =
      (payment.paymentNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (payment.invoiceNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (payment.customerName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (payment.transactionId ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || payment.status === statusFilter;
    const matchesMethod = methodFilter === 'all' || payment.paymentMethod === methodFilter;
    return matchesSearch && matchesStatus && matchesMethod;
  });


  const stats = {
    totalPayments: payments.length,
    totalAmount: payments.reduce((sum, p) => sum + (Number(p.amount) || 0), 0),
    completed: payments.filter((p) => p.status === 'completed').length,
    pending: payments.filter((p) => p.status === 'pending').length,
    failed: payments.filter((p) => p.status === 'failed').length,
  };

  // Client-side CSV export of the currently-filtered payments.
  const handleExport = () => {
    const headers = [
      'Payment Number',
      'Invoice',
      'Customer',
      'Date',
      'Amount',
      'Method',
      'Transaction ID',
      'Status',
      'Reference',
    ];
    const escape = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = filteredPayments.map((p) =>
      [
        p.paymentNumber,
        p.invoiceNumber,
        p.customerName,
        p.paymentDate,
        p.amount,
        methodLabels[p.paymentMethod],
        p.transactionId,
        statusLabels[p.status],
        p.referenceNumber,
      ]
        .map((c) => escape(String(c ?? '')))
        .join(',')
    );
    const csv = [headers.map(escape).join(','), ...rows].join('\n');
    const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `payments-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Show loading skeleton
  if (loading && payments.length === 0) {
    return (
      <div className="w-full h-full px-3 py-2 ">
        <PaymentsTableSkeleton />
      </div>
    );
  }

  // Show error state
  if (error && payments.length === 0) {
    return (
      <div className="w-full h-full px-3 py-2 ">
        <div className="flex flex-col items-center justify-center h-64">
          <AlertCircle className="w-5 h-5 text-red-500 mb-2" />
          <h2 className="text-base font-semibold text-gray-900 mb-2">Failed to Load Payments</h2>
          <p className="text-gray-600 mb-2">{error}</p>
          <Button
            onClick={refreshPayments}
          >
            <RefreshCw />
            <span>Try Again</span>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3">
      {/* Stats */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Payments</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalPayments}</p>
              </div>
              <CreditCard className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Completed</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.completed}</p>
                <p className="text-xs text-gray-600 mt-1">${((Number(stats.totalAmount) || 0) / 1000).toFixed(0)}K total</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Pending</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.pending}</p>
              </div>
              <Clock className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Failed</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.failed}</p>
              </div>
              <XCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={() => router.push('/finance/payments/add')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>Record Payment</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by payment number, invoice, customer, or transaction ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Methods</option>
          <option value="bank_transfer">Bank Transfer</option>
          <option value="credit_card">Credit Card</option>
          <option value="check">Check</option>
          <option value="cash">Cash</option>
          <option value="wire_transfer">Wire Transfer</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Status</option>
          <option value="pending">Pending</option>
          <option value="processing">Processing</option>
          <option value="completed">Completed</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
        </select>
        <Button
          variant="outline"
          onClick={handleExport}
          disabled={filteredPayments.length === 0}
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
                <th>Payment</th>
                <th>Invoice</th>
                <th>Customer</th>
                <th>Date</th>
                <th>Amount</th>
                <th>Method</th>
                <th>Transaction</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPayments.map((payment) => (
                <tr key={payment.id}>
                  <td>
                    <div className="flex items-start space-x-3">
                      <div>
                        <div className="font-semibold text-gray-900">{payment.paymentNumber}</div>
                        <div className="text-xs text-gray-500">{payment.referenceNumber}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <FileText className="h-4 w-4 text-blue-500" />
                      <span className="font-medium text-blue-600">{payment.invoiceNumber}</span>
                    </div>
                  </td>
                  <td>
                    <div className="font-medium text-gray-900">{payment.customerName}</div>
                    <div className="text-gray-500">By {payment.processedBy}</div>
                  </td>
                  <td>
                    <div className="flex items-center text-gray-600">
                      <Calendar className="h-4 w-4 mr-1" />
                      {payment.paymentDate}
                    </div>
                  </td>
                  <td>
                    <div className="font-semibold text-green-700">${(payment.amount ?? 0).toLocaleString()}</div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${methodColors[payment.paymentMethod]}`}>
                      {methodLabels[payment.paymentMethod]}
                    </span>
                  </td>
                  <td>
                    <div className="font-mono text-xs text-gray-600">{payment.transactionId}</div>
                    <div className="text-xs text-gray-400 mt-1">{payment.notes}</div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[payment.status]}`}>
                      {statusLabels[payment.status]}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => router.push(`/finance/payments/view/${payment.id}`)}
                      >
                        <Eye />
                        <span>View</span>
                      </Button>
                      {payment.status === 'failed' && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => router.push(`/finance/payments/add?retry=${payment.id}`)}
                          title="Start a new payment with this payment's party and amount"
                        >
                          <AlertCircle />
                          <span>Retry</span>
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {/* Pagination */}
      </div>
    </div>
  );
}
