'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Plus, Search, Eye, Edit, Download, Building, Calendar, DollarSign, TrendingDown, AlertCircle, CheckCircle, Clock, ChevronLeft, ChevronRight, FileText, User, CreditCard, ArrowRight, Users, RefreshCw, Loader2 } from 'lucide-react';
import { InvoiceService, Invoice as ServiceInvoice, InvoiceStatus, InvoiceType } from '@/services/invoice.service';
import { neutralizeCsvFormulas } from '@/lib/csv';

interface Payable {
  id: string;
  payableNumber: string;
  vendorName: string;
  vendorId: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  amount: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  status: 'pending' | 'due_soon' | 'overdue' | 'paid' | 'partially_paid';
  paymentTerms: string;
  purchaseOrder: string;
  category: string;
  agingDays: number;
  assignedTo: string;
}

// Calculate aging days
function calculateAgingDays(dueDate: Date): number {
  const today = new Date();
  const days = Math.floor((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, days);
}

// Determine payable status based on invoice
function determinePayableStatus(invoice: ServiceInvoice): Payable['status'] {
  const today = new Date();
  const dueDate = new Date(invoice.dueDate);
  const amountDue = invoice.amountDue;

  if (amountDue <= 0) return 'paid';
  if (invoice.amountPaid > 0 && amountDue > 0) return 'partially_paid';
  if (invoice.status === InvoiceStatus.OVERDUE || dueDate < today) return 'overdue';

  // Check if due within 7 days
  const daysUntilDue = Math.floor((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (daysUntilDue <= 7 && daysUntilDue >= 0) return 'due_soon';

  return 'pending';
}

// Determine category based on vendor name (simplified)
function determineCategory(vendorName: string): string {
  const lowerName = vendorName.toLowerCase();
  if (lowerName.includes('steel') || lowerName.includes('material') || lowerName.includes('supply')) return 'Raw Materials';
  if (lowerName.includes('tool') || lowerName.includes('equipment')) return 'Equipment';
  if (lowerName.includes('logistics') || lowerName.includes('shipping')) return 'Freight & Shipping';
  if (lowerName.includes('power') || lowerName.includes('energy')) return 'Utilities';
  if (lowerName.includes('package') || lowerName.includes('packaging')) return 'Packaging';
  if (lowerName.includes('maintenance') || lowerName.includes('service')) return 'Maintenance';
  return 'General';
}

// Transform service invoice to payable
function transformToPayable(invoice: ServiceInvoice): Payable {
  const dueDate = new Date(invoice.dueDate);
  return {
    id: invoice.id,
    payableNumber: `AP-${(invoice.invoiceNumber ?? '').replace('INV-', '')}`,
    vendorName: invoice.vendorName || invoice.customerName,
    vendorId: invoice.vendorId || '',
    invoiceNumber: invoice.reference || invoice.invoiceNumber,
    invoiceDate: new Date(invoice.invoiceDate).toISOString().split('T')[0],
    dueDate: dueDate.toISOString().split('T')[0],
    amount: invoice.subtotal,
    taxAmount: invoice.totalTax,
    totalAmount: invoice.totalAmount,
    paidAmount: invoice.amountPaid,
    status: determinePayableStatus(invoice),
    paymentTerms: (invoice.paymentTerms ?? '').replace('_', ' '),
    purchaseOrder: invoice.poNumber || '',
    category: determineCategory(invoice.vendorName || invoice.customerName),
    agingDays: calculateAgingDays(dueDate),
    assignedTo: invoice.submittedBy || 'Finance Team',
  };
}

const statusColors = {
  pending: 'bg-gray-100 text-gray-700',
  due_soon: 'bg-yellow-100 text-yellow-700',
  overdue: 'bg-red-100 text-red-700',
  paid: 'bg-green-100 text-green-700',
  partially_paid: 'bg-blue-100 text-blue-700',
};

const statusLabels = {
  pending: 'Pending',
  due_soon: 'Due Soon',
  overdue: 'Overdue',
  paid: 'Paid',
  partially_paid: 'Partially Paid',
};

// Loading skeleton for payables table
function PayablesTableSkeleton() {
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

export default function PayablesPage() {
  const router = useRouter();
  const [payables, setPayables] = useState<Payable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  // Fetch payables from invoice service (purchase invoices)
  useEffect(() => {
    async function fetchPayables() {
      try {
        setLoading(true);
        setError(null);
        const response = await InvoiceService.getAllInvoices({
          type: InvoiceType.PURCHASE,
          limit: 100,
        });
        // Transform purchase invoices to payables
        const payableInvoices = (response.data ?? []).map(transformToPayable);
        setPayables(payableInvoices);
      } catch (err) {
        console.error('Failed to fetch payables:', err);
        setError('Failed to load payables. Please try again.');
      } finally {
        setLoading(false);
      }
    }

    fetchPayables();
  }, []);

  // Refresh function
  const refreshPayables = async () => {
    try {
      setLoading(true);
      const response = await InvoiceService.getAllInvoices({
        type: InvoiceType.PURCHASE,
        limit: 100,
      });
      const payableInvoices = (response.data ?? []).map(transformToPayable);
      setPayables(payableInvoices);
    } catch (err) {
      console.error('Failed to refresh payables:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredPayables = payables.filter((payable) => {
    const matchesSearch =
      (payable.payableNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (payable.vendorName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (payable.invoiceNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (payable.purchaseOrder ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || payable.status === statusFilter;
    const matchesCategory = categoryFilter === 'all' || payable.category === categoryFilter;
    return matchesSearch && matchesStatus && matchesCategory;
  });


  // Client-side CSV export from already-fetched (filtered) payables
  const handleExport = () => {
    const headers = ['Payable', 'Vendor', 'Vendor ID', 'Invoice', 'Invoice Date', 'Due Date', 'PO', 'Category', 'Total', 'Paid', 'Balance', 'Status', 'Aging Days', 'Assigned To'];
    const rows = filteredPayables.map((p) => [
      p.payableNumber,
      p.vendorName,
      p.vendorId,
      p.invoiceNumber,
      p.invoiceDate,
      p.dueDate,
      p.purchaseOrder,
      p.category,
      p.totalAmount,
      p.paidAmount,
      p.totalAmount - p.paidAmount,
      statusLabels[p.status],
      p.agingDays,
      p.assignedTo,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Payables_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const stats = {
    totalPayables: payables.reduce((sum, p) => sum + (p.totalAmount - p.paidAmount), 0),
    dueThisWeek: payables
      .filter((p) => {
        const daysUntilDue = Math.ceil((new Date(p.dueDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
        return daysUntilDue <= 7 && daysUntilDue >= 0 && p.paidAmount < p.totalAmount;
      })
      .reduce((sum, p) => sum + (p.totalAmount - p.paidAmount), 0),
    overdue: payables.filter((p) => p.status === 'overdue').reduce((sum, p) => sum + (p.totalAmount - p.paidAmount), 0),
    paidThisMonth: payables
      .filter((p) => {
        const paymentDate = new Date(p.invoiceDate);
        const currentMonth = new Date().getMonth();
        return paymentDate.getMonth() === currentMonth && p.status === 'paid';
      })
      .reduce((sum, p) => sum + (Number(p.paidAmount) || 0), 0),
  };

  // Show loading skeleton
  if (loading && payables.length === 0) {
    return (
      <div className="w-full h-full px-3 py-2">
        <PayablesTableSkeleton />
      </div>
    );
  }

  // Show error state
  if (error && payables.length === 0) {
    return (
      <div className="w-full h-full px-3 py-2">
        <div className="flex flex-col items-center justify-center h-64">
          <AlertCircle className="w-5 h-5 text-red-500 mb-2" />
          <h2 className="text-base font-semibold text-gray-900 mb-2">Failed to Load Payables</h2>
          <p className="text-gray-600 mb-2">{error}</p>
          <Button
            onClick={refreshPayables}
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
                <p className="text-sm font-medium text-gray-600">Total Payables</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">${((Number(stats.totalPayables) || 0) / 1000).toFixed(0)}K</p>
              </div>
              <TrendingDown className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Paid This Month</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">${((Number(stats.paidThisMonth) || 0) / 1000).toFixed(0)}K</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Due This Week</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">${((Number(stats.dueThisWeek) || 0) / 1000).toFixed(0)}K</p>
              </div>
              <Clock className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Overdue</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">${((Number(stats.overdue) || 0) / 1000).toFixed(0)}K</p>
              </div>
              <AlertCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={() => router.push('/finance/payables/add')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>Add Payable</span>
        </Button>
      </div>

      {/* Quick Access - Payables Modules */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
        <Link
          href="/finance/payables/aging"
          className={buttonVariants({ variant: 'outline' })}
        >
          <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center group-hover:bg-blue-200 transition-colors">
            <Calendar className="h-4 w-4 text-blue-600" />
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-medium text-gray-900 group-hover:text-blue-600">Aging Report</h4>
            <p className="text-xs text-gray-500">AP aging analysis</p>
          </div>
          <ArrowRight />
        </Link>

        <Link
          href="/finance/payables/vendor-management"
          className={buttonVariants({ variant: 'outline' })}
        >
          <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center group-hover:bg-purple-200 transition-colors">
            <Users className="h-4 w-4 text-purple-600" />
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-medium text-gray-900 group-hover:text-purple-600">Vendor Management</h4>
            <p className="text-xs text-gray-500">Payment terms & vendors</p>
          </div>
          <ArrowRight />
        </Link>

        <Link
          href="/finance/payables/bills"
          className={buttonVariants({ variant: 'outline' })}
        >
          <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center group-hover:bg-green-200 transition-colors">
            <FileText className="h-4 w-4 text-green-600" />
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-medium text-gray-900 group-hover:text-green-600">Vendor Bills</h4>
            <p className="text-xs text-gray-500">Manage vendor invoices</p>
          </div>
          <ArrowRight />
        </Link>

        <Link
          href="/finance/payables/payments"
          className={buttonVariants({ variant: 'outline' })}
        >
          <div className="w-10 h-10 bg-indigo-100 rounded-lg flex items-center justify-center group-hover:bg-indigo-200 transition-colors">
            <CreditCard className="h-4 w-4 text-indigo-600" />
          </div>
          <div className="flex-1">
            <h4 className="text-sm font-medium text-gray-900 group-hover:text-indigo-600">Payments</h4>
            <p className="text-xs text-gray-500">Process vendor payments</p>
          </div>
          <ArrowRight />
        </Link>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by payable number, vendor, invoice, or PO..."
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
          <option value="pending">Pending</option>
          <option value="due_soon">Due Soon</option>
          <option value="overdue">Overdue</option>
          <option value="paid">Paid</option>
          <option value="partially_paid">Partially Paid</option>
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Categories</option>
          <option value="Raw Materials">Raw Materials</option>
          <option value="Equipment">Equipment</option>
          <option value="Freight & Shipping">Freight & Shipping</option>
          <option value="Utilities">Utilities</option>
          <option value="Packaging">Packaging</option>
          <option value="Maintenance">Maintenance</option>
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
                <th>Payable</th>
                <th>Vendor</th>
                <th>Invoice</th>
                <th>Dates</th>
                <th>Amount</th>
                <th>Paid</th>
                <th>Balance</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredPayables.map((payable) => {
                const balance = payable.totalAmount - payable.paidAmount;
                const isOverdue = new Date(payable.dueDate) < new Date() && balance > 0;

                return (
                  <tr key={payable.id}>
                    <td>
                      <div className="flex items-start space-x-3">
                        <div>
                          <div className="font-semibold text-gray-900">{payable.payableNumber}</div>
                          <div className="text-xs text-gray-500">{payable.purchaseOrder}</div>
                          <div className="text-xs text-gray-400 mt-0.5">{payable.category}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center space-x-2">
                        <Building className="h-4 w-4 text-gray-400" />
                        <div>
                          <div className="font-medium text-gray-900">{payable.vendorName}</div>
                          <div className="text-gray-500">{payable.vendorId}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center space-x-1">
                        <FileText className="h-4 w-4 text-blue-500" />
                        <span className="font-medium text-blue-600">{payable.invoiceNumber}</span>
                      </div>
                      <div className="text-xs text-gray-500 mt-1">{payable.paymentTerms}</div>
                    </td>
                    <td>
                      <div className="space-y-1">
                        <div className="flex items-center text-xs text-gray-600">
                          <Calendar className="h-3 w-3 mr-1" />
                          <span>Invoice: {payable.invoiceDate}</span>
                        </div>
                        <div className={`flex items-center text-xs ${isOverdue ? 'text-red-600 font-semibold' : 'text-blue-600'}`}>
                          <Clock className="h-3 w-3 mr-1" />
                          <span>Due: {payable.dueDate}</span>
                        </div>
                        <div className="text-xs text-gray-500">Aging: {payable.agingDays} days</div>
                      </div>
                    </td>
                    <td>
                      <div className="font-semibold text-gray-900">${(payable.totalAmount ?? 0).toLocaleString()}</div>
                      <div className="text-xs text-gray-500">Base: ${(payable.amount ?? 0).toLocaleString()}</div>
                      <div className="text-xs text-gray-500">Tax: ${(payable.taxAmount ?? 0).toLocaleString()}</div>
                    </td>
                    <td>
                      <div className="font-semibold text-green-700">${(payable.paidAmount ?? 0).toLocaleString()}</div>
                      {payable.paidAmount > 0 && (
                        <div className="text-xs text-gray-500">
                          {percentText(payable.paidAmount, payable.totalAmount, 0)}% paid
                        </div>
                      )}
                    </td>
                    <td>
                      <div className={`font-semibold ${balance > 0 ? 'text-orange-700' : 'text-green-700'}`}>
                        ${balance.toLocaleString()}
                      </div>
                      {balance > 0 && isOverdue && (
                        <div className="text-xs text-red-600 font-semibold">Payment Overdue</div>
                      )}
                    </td>
                    <td>
                      <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[payable.status]}`}>
                        {statusLabels[payable.status]}
                      </span>
                      <div className="text-xs text-gray-500 mt-1">
                        <User className="h-3 w-3 inline mr-1" />
                        {payable.assignedTo}
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center space-x-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => router.push(`/finance/invoices/view/${payable.id}`)}
                        >
                          <Eye />
                          <span>View</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => router.push(`/finance/invoices/edit/${payable.id}`)}
                        >
                          <Edit />
                          <span>Edit</span>
                        </Button>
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
