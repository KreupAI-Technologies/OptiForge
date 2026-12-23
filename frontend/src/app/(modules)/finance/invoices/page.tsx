'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Eye, Edit, Download, FileText, Calendar, DollarSign, TrendingUp, AlertCircle, CheckCircle, Clock, ChevronLeft, ChevronRight, Send, RefreshCw, Loader2 } from 'lucide-react';
import { InvoiceService, Invoice as ServiceInvoice, InvoiceStatus, InvoiceType } from '@/services/invoice.service';
import { neutralizeCsvFormulas } from '@/lib/csv';

interface Invoice {
  id: string;
  invoiceNumber: string;
  customerName: string;
  customerId: string;
  invoiceDate: string;
  dueDate: string;
  amount: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  status: 'draft' | 'submitted' | 'approved' | 'posted' | 'sent' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled';
  paymentTerms: string;
  salesOrder: string;
  createdBy: string;
  paymentMethod?: string;
}

// Map service invoice status to UI status
function mapInvoiceStatus(status: InvoiceStatus): Invoice['status'] {
  const statusMap: Record<InvoiceStatus, Invoice['status']> = {
    [InvoiceStatus.DRAFT]: 'draft',
    [InvoiceStatus.PENDING_APPROVAL]: 'submitted',
    [InvoiceStatus.APPROVED]: 'approved',
    [InvoiceStatus.POSTED]: 'posted',
    [InvoiceStatus.SENT]: 'sent',
    [InvoiceStatus.PARTIALLY_PAID]: 'partially_paid',
    [InvoiceStatus.PAID]: 'paid',
    [InvoiceStatus.OVERDUE]: 'overdue',
    [InvoiceStatus.CANCELLED]: 'cancelled',
    [InvoiceStatus.VOID]: 'cancelled',
  };
  return statusMap[status] || 'draft';
}

// Transform service invoice to UI invoice
function transformInvoice(inv: ServiceInvoice): Invoice {
  return {
    id: inv.id,
    invoiceNumber: inv.invoiceNumber,
    customerName: inv.customerName,
    customerId: inv.customerId || '',
    invoiceDate: new Date(inv.invoiceDate).toISOString().split('T')[0],
    dueDate: new Date(inv.dueDate).toISOString().split('T')[0],
    amount: inv.subtotal,
    taxAmount: inv.totalTax,
    totalAmount: inv.totalAmount,
    paidAmount: inv.amountPaid,
    status: mapInvoiceStatus(inv.status),
    paymentTerms: String(inv.paymentTerms || '').replace('_', ' '),
    salesOrder: inv.poNumber || '',
    createdBy: inv.createdBy || '',
  };
}

const statusColors = {
  draft: 'bg-gray-100 text-gray-700',
  submitted: 'bg-indigo-100 text-indigo-700',
  approved: 'bg-teal-100 text-teal-700',
  posted: 'bg-cyan-100 text-cyan-700',
  sent: 'bg-blue-100 text-blue-700',
  partially_paid: 'bg-yellow-100 text-yellow-700',
  paid: 'bg-green-100 text-green-700',
  overdue: 'bg-red-100 text-red-700',
  cancelled: 'bg-orange-100 text-orange-700',
};

const statusLabels = {
  draft: 'Draft',
  submitted: 'Awaiting approval',
  approved: 'Approved',
  posted: 'Posted',
  sent: 'Sent',
  partially_paid: 'Partially Paid',
  paid: 'Paid',
  overdue: 'Overdue',
  cancelled: 'Cancelled',
};

// Loading skeleton for invoices table
function InvoicesTableSkeleton() {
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

export default function InvoicesPage() {
  const router = useRouter();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [totalRecords, setTotalRecords] = useState(0);

  // Fetch invoices from service
  useEffect(() => {
    async function fetchInvoices() {
      try {
        setLoading(true);
        setError(null);
        const response = await InvoiceService.getAllInvoices({
          type: InvoiceType.SALES,
        });
        const transformedInvoices = (response.data ?? []).map(transformInvoice);
        setInvoices(transformedInvoices);
        setTotalRecords(response.total);
      } catch (err) {
        console.error('Failed to fetch invoices:', err);
        setError('Failed to load invoices. Please try again.');
      } finally {
        setLoading(false);
      }
    }

    fetchInvoices();
  }, []);

  // Refresh function
  const refreshInvoices = async () => {
    try {
      setLoading(true);
      const response = await InvoiceService.getAllInvoices({
        type: InvoiceType.SALES,
      });
      const transformedInvoices = (response.data ?? []).map(transformInvoice);
      setInvoices(transformedInvoices);
      setTotalRecords(response.total);
    } catch (err) {
      console.error('Failed to refresh invoices:', err);
    } finally {
      setLoading(false);
    }
  };

  const [actionId, setActionId] = useState<string | null>(null);

  // Workflow step on one invoice (submit, approve, post), then reload
  const handleStep = async (id: string, step: 'submit' | 'approve' | 'post') => {
    try {
      setActionId(id);
      setError(null);
      if (step === 'submit') await InvoiceService.submitInvoice(id);
      else if (step === 'approve') await InvoiceService.approveInvoice(id);
      else await InvoiceService.postInvoice(id);
      await refreshInvoices();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${step} invoice.`);
    } finally {
      setActionId(null);
    }
  };

  // Client-side CSV export of the currently filtered invoices
  const handleExport = () => {
    const headers = ['Invoice Number', 'Customer', 'Customer ID', 'Invoice Date', 'Due Date', 'Amount', 'Tax', 'Total', 'Paid', 'Balance', 'Status'];
    const rows = filteredInvoices.map((inv) => [
      inv.invoiceNumber,
      inv.customerName,
      inv.customerId,
      inv.invoiceDate,
      inv.dueDate,
      inv.amount,
      inv.taxAmount,
      inv.totalAmount,
      inv.paidAmount,
      inv.totalAmount - inv.paidAmount,
      statusLabels[inv.status],
    ]);
    const escape = (v: string | number) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [headers, ...rows].map((r) => r.map(escape).join(',')).join('\n');
    const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `invoices-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const filteredInvoices = invoices.filter((inv) => {
    const matchesSearch =
      (inv.invoiceNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (inv.customerName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (inv.salesOrder ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || inv.status === statusFilter;
    return matchesSearch && matchesStatus;
  });


  const stats = {
    totalInvoices: invoices.length,
    totalAmount: invoices.reduce((sum, inv) => sum + (Number(inv.totalAmount) || 0), 0),
    paidAmount: invoices.reduce((sum, inv) => sum + (Number(inv.paidAmount) || 0), 0),
    pendingAmount: invoices.reduce((sum, inv) => sum + (inv.totalAmount - inv.paidAmount), 0),
    overdueCount: invoices.filter((inv) => inv.status === 'overdue').length,
  };

  // Show loading skeleton
  if (loading && invoices.length === 0) {
    return (
      <div className="w-full h-full px-3 py-2 max-w-full">
        <InvoicesTableSkeleton />
      </div>
    );
  }

  // Show error state
  if (error && invoices.length === 0) {
    return (
      <div className="w-full h-full px-3 py-2 max-w-full">
        <div className="flex flex-col items-center justify-center h-64">
          <AlertCircle className="w-5 h-5 text-red-500 mb-2" />
          <h2 className="text-base font-semibold text-gray-900 mb-2">Failed to Load Invoices</h2>
          <p className="text-gray-600 mb-2">{error}</p>
          <Button
            onClick={refreshInvoices}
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
      {error && (
        <div className="mb-2 bg-red-50 border border-red-200 rounded-lg p-2 text-sm text-red-700 flex items-center">
          <AlertCircle className="h-4 w-4 mr-1" />
          {error}
        </div>
      )}
      {/* Stats */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Invoices</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalInvoices}</p>
              </div>
              <FileText className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Paid</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">
                  ${((Number(stats.paidAmount) || 0) / 1000).toFixed(0)}K
                </p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Pending</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">
                  ${((Number(stats.pendingAmount) || 0) / 1000).toFixed(0)}K
                </p>
              </div>
              <Clock className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Overdue</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.overdueCount}</p>
              </div>
              <AlertCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={() => router.push('/finance/invoices/add')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>Create Invoice</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by invoice number, customer, or sales order..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Status</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="partially_paid">Partially Paid</option>
          <option value="paid">Paid</option>
          <option value="overdue">Overdue</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <Button
          variant="outline"
          onClick={handleExport}
        >
          <Download />
          <span>Export</span>
        </Button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false}>
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Customer</th>
                <th>Dates</th>
                <th>Amount</th>
                <th>Paid</th>
                <th>Balance</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.map((inv) => {
                const balance = inv.totalAmount - inv.paidAmount;
                const isOverdue = new Date(inv.dueDate) < new Date() && balance > 0;

                return (
                  <tr key={inv.id}>
                    <td>
                      <div className="flex items-start space-x-3">
                        <div>
                          <div className="font-semibold text-gray-900">{inv.invoiceNumber}</div>
                          <div className="text-xs text-gray-500">{inv.salesOrder}</div>
                          <div className="text-xs text-gray-400 mt-0.5">{inv.paymentTerms}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="font-medium text-gray-900">{inv.customerName}</div>
                      <div className="text-gray-500">{inv.customerId}</div>
                    </td>
                    <td>
                      <div className="space-y-1">
                        <div className="flex items-center text-xs text-gray-600">
                          <Calendar className="h-3 w-3 mr-1" />
                          <span>Invoice: {inv.invoiceDate}</span>
                        </div>
                        <div className={`flex items-center text-xs ${isOverdue ? 'text-red-600 font-semibold' : 'text-blue-600'}`}>
                          <Clock className="h-3 w-3 mr-1" />
                          <span>Due: {inv.dueDate}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="font-semibold text-gray-900">${(inv.totalAmount ?? 0).toLocaleString()}</div>
                      <div className="text-xs text-gray-500">Base: ${(inv.amount ?? 0).toLocaleString()}</div>
                      <div className="text-xs text-gray-500">Tax: ${(inv.taxAmount ?? 0).toLocaleString()}</div>
                    </td>
                    <td>
                      <div className="font-semibold text-green-700">${(inv.paidAmount ?? 0).toLocaleString()}</div>
                      {inv.paymentMethod && (
                        <div className="text-xs text-gray-500">{inv.paymentMethod}</div>
                      )}
                    </td>
                    <td>
                      <div className={`font-semibold ${balance > 0 ? 'text-orange-700' : 'text-green-700'}`}>
                        ${balance.toLocaleString()}
                      </div>
                      {balance > 0 && (
                        <div className="text-xs text-gray-500">
                          {percentText(inv.paidAmount, inv.totalAmount, 0)}% paid
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[inv.status]}`}>
                        {statusLabels[inv.status]}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center space-x-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => router.push(`/finance/invoices/view/${inv.id}`)}
                        >
                          <Eye />
                          <span>View</span>
                        </Button>
                        {inv.status === 'draft' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => router.push(`/finance/invoices/edit/${inv.id}`)}
                          >
                            <Edit />
                            <span>Edit</span>
                          </Button>
                        )}
                        {(
                          [
                            ['draft', 'submit', 'Submit'],
                            ['submitted', 'approve', 'Approve'],
                            ['approved', 'post', 'Post'],
                          ] as const
                        )
                          .filter(([st]) => inv.status === st)
                          .map(([, step, label]) => (
                            <Button
                              variant="outline"
                              size="sm"
                              key={step}
                              onClick={() => handleStep(inv.id, step)}
                              disabled={actionId === inv.id}
                            >
                              {actionId === inv.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                              <span>{label}</span>
                            </Button>
                          ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataGrid>
        </div>

        {/* Pagination */}
      </div>
    </div>
  );
}
