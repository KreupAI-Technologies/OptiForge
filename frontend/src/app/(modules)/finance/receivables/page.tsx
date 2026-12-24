'use client';

import { cn } from '@/lib/utils';
import { DataGrid } from '@/components/data-grid';
import { Button, cardLink } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Plus, Search, Eye, Edit, Download, Building, Calendar, TrendingUp, AlertCircle, CheckCircle, Clock, FileText, User, BarChart3, CreditCard, ArrowRight, RefreshCw } from 'lucide-react';
import { InvoiceService, Invoice as ServiceInvoice, InvoiceStatus, InvoiceType } from '@/services/invoice.service';
import { neutralizeCsvFormulas } from '@/lib/csv';
import { readable } from '@/lib/readable';
import { compactMoney, currencySign, sharedCurrency } from '@/lib/currency';

interface Receivable {
  id: string;
  receivableNumber: string;
  customerName: string;
  customerId: string;
  invoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  amount: number;
  taxAmount: number;
  totalAmount: number;
  collectedAmount: number;
  status: 'pending' | 'due_soon' | 'overdue' | 'collected' | 'partially_collected';
  paymentTerms: string;
  salesOrder: string;
  agingBucket: '0-30' | '31-60' | '61-90' | '90+';
  agingDays: number;
  collectionAgent: string; currency?: string;
}

// Calculate aging bucket based on days since due date
function calculateAgingBucket(dueDate: Date): Receivable['agingBucket'] {
  const today = new Date();
  const daysOverdue = Math.floor((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));

  if (daysOverdue <= 30) return '0-30';
  if (daysOverdue <= 60) return '31-60';
  if (daysOverdue <= 90) return '61-90';
  return '90+';
}

// Calculate aging days
function calculateAgingDays(dueDate: Date): number {
  const today = new Date();
  const days = Math.floor((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(0, days);
}

// Determine receivable status based on invoice
function determineReceivableStatus(invoice: ServiceInvoice): Receivable['status'] {
  const today = new Date();
  const dueDate = new Date(invoice.dueDate);
  const amountDue = invoice.amountDue;
  const totalAmount = invoice.totalAmount;

  if (amountDue <= 0) return 'collected';
  if (invoice.amountPaid > 0 && amountDue > 0) return 'partially_collected';
  if (invoice.status === InvoiceStatus.OVERDUE || dueDate < today) return 'overdue';

  // Check if due within 7 days
  const daysUntilDue = Math.floor((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (daysUntilDue <= 7 && daysUntilDue >= 0) return 'due_soon';

  return 'pending';
}

// Transform service invoice to receivable
function transformToReceivable(invoice: ServiceInvoice, index: number): Receivable {
  const dueDate = new Date(invoice.dueDate);
  return {
    id: invoice.id,
    receivableNumber: `AR-${(invoice.invoiceNumber ?? '').replace('INV-', '')}`,
    customerName: invoice.customerName,
    customerId: invoice.customerId || '',
    invoiceNumber: invoice.invoiceNumber,
    invoiceDate: new Date(invoice.invoiceDate).toISOString().split('T')[0],
    dueDate: dueDate.toISOString().split('T')[0],
    amount: invoice.subtotal,
    taxAmount: invoice.totalTax,
    totalAmount: invoice.totalAmount,
    collectedAmount: invoice.amountPaid,
    status: determineReceivableStatus(invoice),
    paymentTerms: (invoice.paymentTerms ?? '').replace('_', ' '),
    salesOrder: invoice.poNumber || '',
    agingBucket: calculateAgingBucket(dueDate),
    agingDays: calculateAgingDays(dueDate),
    collectionAgent: invoice.submittedBy || 'Finance Team', currency: invoice.currency,
  };
}

const statusColors = {
  pending: 'bg-gray-100 text-gray-700',
  due_soon: 'bg-yellow-100 text-yellow-700',
  overdue: 'bg-red-100 text-red-700',
  collected: 'bg-green-100 text-green-700',
  partially_collected: 'bg-blue-100 text-blue-700',
};

const statusLabels = {
  pending: 'Pending',
  due_soon: 'Due Soon',
  overdue: 'Overdue',
  collected: 'Collected',
  partially_collected: 'Partially Collected',
};

const agingBucketColors = {
  '0-30': 'bg-green-100 text-green-700',
  '31-60': 'bg-yellow-100 text-yellow-700',
  '61-90': 'bg-orange-100 text-orange-700',
  '90+': 'bg-red-100 text-red-700',
};

// Loading skeleton for receivables table
function ReceivablesTableSkeleton() {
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

export default function ReceivablesPage() {
  const router = useRouter();
  const [receivables, setReceivables] = useState<Receivable[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [agingFilter, setAgingFilter] = useState<string>('all');
  const [isExporting, setIsExporting] = useState(false);

  // Fetch receivables from invoice service (sales invoices with outstanding amounts)
  useEffect(() => {
    async function fetchReceivables() {
      try {
        setLoading(true);
        setError(null);
        const response = await InvoiceService.getAllInvoices({
          type: InvoiceType.SALES,
          limit: 100,
        });
        // Filter to only include invoices with outstanding amounts and transform
        const receivableInvoices = response.data
          .filter((inv) =>
            [InvoiceStatus.POSTED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE, InvoiceStatus.PAID].includes(inv.status)
          )
          .map(transformToReceivable);
        setReceivables(receivableInvoices);
      } catch (err) {
        console.error('Failed to fetch receivables:', err);
        setError('Failed to load receivables. Please try again.');
      } finally {
        setLoading(false);
      }
    }

    fetchReceivables();
  }, []);

  // Refresh function
  const refreshReceivables = async () => {
    try {
      setLoading(true);
      const response = await InvoiceService.getAllInvoices({
        type: InvoiceType.SALES,
        limit: 100,
      });
      const receivableInvoices = response.data
        .filter((inv) =>
          [InvoiceStatus.POSTED, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.OVERDUE, InvoiceStatus.PAID].includes(inv.status)
        )
        .map(transformToReceivable);
      setReceivables(receivableInvoices);
    } catch (err) {
      console.error('Failed to refresh receivables:', err);
    } finally {
      setLoading(false);
    }
  };

  const filteredReceivables = receivables.filter((receivable) => {
    const matchesSearch =
      (receivable.receivableNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (receivable.customerName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (receivable.invoiceNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (receivable.salesOrder ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || receivable.status === statusFilter;
    const matchesAging = agingFilter === 'all' || receivable.agingBucket === agingFilter;
    return matchesSearch && matchesStatus && matchesAging;
  });


  const stats = {
    totalReceivables: receivables.reduce((sum, r) => sum + (r.totalAmount - r.collectedAmount), 0),
    dueThisWeek: receivables
      .filter((r) => {
        const daysUntilDue = Math.ceil((new Date(r.dueDate).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24));
        return daysUntilDue <= 7 && daysUntilDue >= 0 && r.collectedAmount < r.totalAmount;
      })
      .reduce((sum, r) => sum + (r.totalAmount - r.collectedAmount), 0),
    overdue: receivables.filter((r) => r.status === 'overdue').reduce((sum, r) => sum + (r.totalAmount - r.collectedAmount), 0),
    collectedThisMonth: receivables
      .filter((r) => {
        const collectionDate = new Date(r.invoiceDate);
        const currentMonth = new Date().getMonth();
        return collectionDate.getMonth() === currentMonth && r.collectedAmount > 0;
      })
      .reduce((sum, r) => sum + (Number(r.collectedAmount) || 0), 0),
  };

  const handleExport = () => {
    setIsExporting(true);
    setTimeout(() => {
      const headers = ['Receivable Number', 'Customer Name', 'Customer ID', 'Invoice Number', 'Invoice Date', 'Due Date', 'Amount', 'Tax', 'Total', 'Collected', 'Balance', 'Status', 'Aging Bucket', 'Aging Days', 'Payment Terms', 'Sales Order', 'Collection Agent'];
      const rows = filteredReceivables.map(r => [
        r.receivableNumber,
        r.customerName,
        r.customerId,
        r.invoiceNumber,
        r.invoiceDate,
        r.dueDate,
        r.amount,
        r.taxAmount,
        r.totalAmount,
        r.collectedAmount,
        r.totalAmount - r.collectedAmount,
        statusLabels[r.status],
        r.agingBucket,
        r.agingDays,
        r.paymentTerms,
        r.salesOrder,
        r.collectionAgent
      ]);

      const csvContent = [headers, ...rows].map(row => row.join(',')).join('\n');
      const blob = new Blob([neutralizeCsvFormulas(csvContent)], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Receivables_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setIsExporting(false);
    }, 500);
  };

  // Show loading skeleton
  if (loading && receivables.length === 0) {
    return (
      <div className="h-screen flex flex-col overflow-hidden bg-white border border-gray-200">
        <div className="flex-1 overflow-y-auto overflow-x-hidden">
          <div className="w-full h-full px-3 py-2">
            <ReceivablesTableSkeleton />
          </div>
        </div>
      </div>
    );
  }

  // Show error state
  if (error && receivables.length === 0) {
    return (
      <div className="h-screen flex flex-col overflow-hidden bg-white border border-gray-200">
        <div className="flex-1 flex items-center justify-center">
          <div className="text-center">
            <AlertCircle className="w-5 h-5 text-red-500 mb-2" />
            <h2 className="text-base font-semibold text-gray-900 mb-2">Failed to Load Receivables</h2>
            <p className="text-gray-600 mb-2">{error}</p>
            <Button
              onClick={refreshReceivables}
            >
              <RefreshCw />
              <span>Try Again</span>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-white border border-gray-200">
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full h-full px-3 py-2">
          {/* Stats */}
          <div className="mb-2 flex items-start gap-2">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Total Receivables</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(stats.totalReceivables) || 0, sharedCurrency(receivables))}</p>
                  </div>
                  <TrendingUp className="h-4 w-4 text-gray-400" />
                </div>
              </div>

              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Collected This Month</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(stats.collectedThisMonth) || 0, sharedCurrency(receivables))}</p>
                  </div>
                  <CheckCircle className="h-4 w-4 text-gray-400" />
                </div>
              </div>

              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Due This Week</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(stats.dueThisWeek) || 0, sharedCurrency(receivables))}</p>
                  </div>
                  <Clock className="h-4 w-4 text-gray-400" />
                </div>
              </div>

              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Overdue</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(stats.overdue) || 0, sharedCurrency(receivables))}</p>
                  </div>
                  <AlertCircle className="h-4 w-4 text-gray-400" />
                </div>
              </div>
            </div>

            <Button
              onClick={() => router.push('/finance/receivables/add')}
              className="flex-shrink-0"
            >
              <Plus />
              <span>Add Receivable</span>
            </Button>
          </div>

          {/* Quick Access Navigation */}
          <div className="mb-2 bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Accounts Receivable Modules</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
              <Link
                href="/finance/receivables/aging"
                className={cn(cardLink, 'group flex items-center gap-2')}
              >
                <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center group-hover:bg-blue-200 transition-colors">
                  <Clock className="h-4 w-4 text-blue-600" />
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold text-gray-900 group-hover:text-blue-600 transition-colors">Aging Report</h4>
                  <p className="text-xs text-gray-600">Analyze customer payment aging</p>
                </div>
                <ArrowRight />
              </Link>

              <Link
                href="/finance/receivables/credit-management"
                className={cn(cardLink, 'group flex items-center gap-2')}
              >
                <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center group-hover:bg-green-200 transition-colors">
                  <CreditCard className="h-4 w-4 text-green-600" />
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold text-gray-900 group-hover:text-green-600 transition-colors">Credit Management</h4>
                  <p className="text-xs text-gray-600">Manage customer credit limits</p>
                </div>
                <ArrowRight />
              </Link>

              <Link
                href="/finance/receivables/invoices"
                className={cn(cardLink, 'group flex items-center gap-2')}
              >
                <div className="w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center group-hover:bg-purple-200 transition-colors">
                  <FileText className="h-4 w-4 text-purple-600" />
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold text-gray-900 group-hover:text-purple-600 transition-colors">Invoices</h4>
                  <p className="text-xs text-gray-600">View and manage AR invoices</p>
                </div>
                <ArrowRight />
              </Link>

              <Link
                href="/finance/receivables/collections"
                className={cn(cardLink, 'group flex items-center gap-2')}
              >
                <div className="w-10 h-10 bg-emerald-100 rounded-lg flex items-center justify-center group-hover:bg-emerald-200 transition-colors">
                  <BarChart3 className="h-4 w-4 text-emerald-600" />
                </div>
                <div className="flex-1">
                  <h4 className="font-semibold text-gray-900 group-hover:text-emerald-600 transition-colors">Collections</h4>
                  <p className="text-xs text-gray-600">Track payment collections</p>
                </div>
                <ArrowRight />
              </Link>
            </div>
          </div>

          {/* Filters */}
          <div className="flex gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search by receivable number, customer, invoice, or SO..."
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
              <option value="collected">Collected</option>
              <option value="partially_collected">Partially Collected</option>
            </select>
            <select
              value={agingFilter}
              onChange={(e) => setAgingFilter(e.target.value)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Aging</option>
              <option value="0-30">0-30 Days</option>
              <option value="31-60">31-60 Days</option>
              <option value="61-90">61-90 Days</option>
              <option value="90+">90+ Days</option>
            </select>
            <Button
              variant="outline"
              onClick={handleExport}
              disabled={isExporting}
            >
              <Download />
              <span>{isExporting ? 'Exporting...' : 'Export'}</span>
            </Button>
          </div>

          {/* Table */}
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <DataGrid search={false}>
                <thead>
                  <tr>
                    <th>Receivable</th>
                    <th>Customer</th>
                    <th>Invoice</th>
                    <th>Dates</th>
                    <th>Amount</th>
                    <th>Collected</th>
                    <th>Balance</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReceivables.map((receivable) => {
                    const balance = receivable.totalAmount - receivable.collectedAmount;
                    const isOverdue = new Date(receivable.dueDate) < new Date() && balance > 0;

                    return (
                      <tr key={receivable.id}>
                        <td>
                          <div className="flex items-start space-x-3">
                            <div>
                              <div className="font-semibold text-gray-900">{receivable.receivableNumber}</div>
                              <div className="text-xs text-gray-500">{receivable.salesOrder}</div>
                              <div className="text-xs text-gray-400 mt-0.5">
                                <span className={`px-1.5 py-0.5 rounded text-xs font-semibold ${agingBucketColors[receivable.agingBucket]}`}>
                                  {receivable.agingBucket} days
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="flex items-center space-x-2">
                            <Building className="h-4 w-4 text-gray-400" />
                            <div>
                              <div className="font-medium text-gray-900">{receivable.customerName}</div>
                              <div className="text-gray-500">{readable(receivable.customerId)}</div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="flex items-center space-x-1">
                            <FileText className="h-4 w-4 text-blue-500" />
                            <span className="font-medium text-blue-600">{receivable.invoiceNumber}</span>
                          </div>
                          <div className="text-xs text-gray-500 mt-1">{receivable.paymentTerms}</div>
                        </td>
                        <td>
                          <div className="space-y-1">
                            <div className="flex items-center text-xs text-gray-600">
                              <Calendar className="h-3 w-3 mr-1" />
                              <span>Invoice: {receivable.invoiceDate}</span>
                            </div>
                            <div className={`flex items-center text-xs ${isOverdue ? 'text-red-600 font-semibold' : 'text-blue-600'}`}>
                              <Clock className="h-3 w-3 mr-1" />
                              <span>Due: {receivable.dueDate}</span>
                            </div>
                            <div className="text-xs text-gray-500">Aging: {receivable.agingDays} days</div>
                          </div>
                        </td>
                        <td>
                          <div className="font-semibold text-gray-900">{currencySign(receivable.currency)}{(receivable.totalAmount ?? 0).toLocaleString()}</div>
                          <div className="text-xs text-gray-500">Base: {currencySign(receivable.currency)}{(receivable.amount ?? 0).toLocaleString()}</div>
                          <div className="text-xs text-gray-500">Tax: {currencySign(receivable.currency)}{(receivable.taxAmount ?? 0).toLocaleString()}</div>
                        </td>
                        <td>
                          <div className="font-semibold text-green-700">{currencySign(receivable.currency)}{(receivable.collectedAmount ?? 0).toLocaleString()}</div>
                          {receivable.collectedAmount > 0 && (
                            <div className="text-xs text-gray-500">
                              {percentText(receivable.collectedAmount, receivable.totalAmount, 0)}% collected
                            </div>
                          )}
                        </td>
                        <td>
                          <div className={`font-semibold ${balance > 0 ? 'text-orange-700' : 'text-green-700'}`}>
                            {currencySign()}{balance.toLocaleString()}
                          </div>
                          {balance > 0 && isOverdue && (
                            <div className="text-xs text-red-600 font-semibold">Collection Overdue</div>
                          )}
                        </td>
                        <td>
                          <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[receivable.status]}`}>
                            {statusLabels[receivable.status]}
                          </span>
                          <div className="text-xs text-gray-500 mt-1">
                            <User className="h-3 w-3 inline mr-1" />
                            {receivable.collectionAgent}
                          </div>
                        </td>
                        <td>
                          <div className="flex items-center space-x-1">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => router.push(`/finance/invoices/view/${receivable.id}`)}
                            >
                              <Eye />
                              <span>View</span>
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => router.push(`/finance/invoices/edit/${receivable.id}`)}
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
      </div>
    </div>
  );
}
