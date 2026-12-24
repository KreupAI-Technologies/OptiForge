'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { FinanceService } from '@/services/finance.service';
import { PaymentService } from '@/services/payment.service';
import { CreditCard, Plus, Search, Filter, Eye, CheckCircle, Clock, AlertTriangle, XCircle, Calendar, Banknote, TrendingDown } from 'lucide-react';
import { lookup } from '@/lib/lookup';
import { companyCurrency, sharedCurrency } from '@/lib/currency';

interface Payment {
  id: string;
  currency?: string;
  paymentNumber: string;
  paymentDate: string;
  vendorName: string;
  vendorCode: string;
  paymentMethod: 'Bank Transfer' | 'Cheque' | 'Cash' | 'Credit Card' | 'UPI';
  bankAccount: string;
  referenceNumber?: string;
  invoiceNumber?: string;
  amount: number;
  tdsDeducted: number;
  netPayment: number;
  status: 'Draft' | 'Pending Approval' | 'Approved' | 'Processed' | 'Failed' | 'Cancelled';
  approvedBy?: string;
  approvedDate?: string;
  processedDate?: string;
  description: string;
  costCenter?: string;
  department?: string;
  createdBy: string;
  createdDate: string;
}

export default function PaymentsPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');

  const [payments, setPayments] = useState<Payment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [viewPayment, setViewPayment] = useState<Payment | null>(null);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const loadPayments = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const raw = await FinanceService.getPayments();
      const rows = (Array.isArray(raw) ? raw : []).filter(
        (r: any) => !r.partyType || String(r.partyType).toLowerCase() === 'vendor',
      );
      const methods = ['Bank Transfer', 'Cheque', 'Cash', 'Credit Card', 'UPI'];
      const statuses = ['Draft', 'Pending Approval', 'Approved', 'Processed', 'Failed', 'Cancelled'];
      const mapped: Payment[] = rows.map((r: any) => {
        const amount = Number(r.amount ?? 0);
        const tds = Number(r.tdsAmount ?? 0);
        const method = methods.includes(r.paymentMethod) ? r.paymentMethod : 'Bank Transfer';
        const status = statuses.includes(r.status) ? r.status : 'Draft';
        const firstAlloc = Array.isArray(r.invoiceAllocations) ? r.invoiceAllocations[0] : undefined;
        return {
          id: r.id ?? '',
          currency: r.currency,
          paymentNumber: r.paymentNumber ?? '',
          paymentDate: r.paymentDate ? String(r.paymentDate).slice(0, 10) : '',
          vendorName: r.partyName ?? '',
          vendorCode: r.partyId ?? '',
          paymentMethod: method as Payment['paymentMethod'],
          bankAccount: r.bankName ?? r.bankAccountId ?? '',
          referenceNumber: r.transactionReference ?? r.referenceNumber ?? undefined,
          invoiceNumber: firstAlloc?.invoiceNumber ?? undefined,
          amount,
          tdsDeducted: tds,
          netPayment: Number(r.netPayment ?? (amount - tds)),
          status: status as Payment['status'],
          approvedBy: r.approvedBy ?? undefined,
          description: r.notes ?? r.description ?? '',
          createdBy: r.createdBy ?? '',
          createdDate: r.createdAt ? String(r.createdAt).slice(0, 10) : '',
        };
      });
      setPayments(mapped);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Failed to load payments');
      setPayments([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);


  const handleApprove = async (payment: Payment) => {
    setApprovingId(payment.id);
    setActionError(null);
    try {
      await PaymentService.approvePayment(payment.id);
      await loadPayments();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : `Failed to approve ${payment.paymentNumber}`);
    } finally {
      setApprovingId(null);
    }
  };


  const filteredPayments = payments.filter(payment => {
    const matchesSearch =
      (payment.paymentNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (payment.vendorName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (payment.vendorCode ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (payment.invoiceNumber && (payment.invoiceNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesStatus = statusFilter === 'all' || payment.status === statusFilter;
    const matchesMethod = methodFilter === 'all' || payment.paymentMethod === methodFilter;

    let matchesDate = true;
    if (dateFilter === 'this-month') {
      const paymentMonth = new Date(payment.paymentDate).getMonth();
      const currentMonth = new Date().getMonth();
      matchesDate = paymentMonth === currentMonth;
    } else if (dateFilter === 'last-month') {
      const paymentMonth = new Date(payment.paymentDate).getMonth();
      const lastMonth = new Date().getMonth() - 1;
      matchesDate = paymentMonth === lastMonth;
    }

    return matchesSearch && matchesStatus && matchesMethod && matchesDate;
  });

  // Calculate statistics
  const totalPayments = payments.length;
  const totalAmount = payments.reduce((sum, pmt) => sum + (Number(pmt.amount) || 0), 0);
  const totalProcessed = payments.filter(p => p.status === 'Processed').reduce((sum, p) => sum + (Number(p.netPayment) || 0), 0);
  const pendingApproval = payments.filter(p => p.status === 'Pending Approval').length;

  const formatCurrency = (amount: number, currency?: string) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: currency || companyCurrency(),
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(amount);
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      Draft: 'bg-gray-500/20 text-gray-600 border-gray-500/50',
      'Pending Approval': 'bg-yellow-50 text-yellow-700 border-yellow-200',
      Approved: 'bg-blue-50 text-blue-700 border-blue-200',
      Processed: 'bg-green-50 text-green-700 border-green-200',
      Failed: 'bg-red-50 text-red-700 border-red-200',
      Cancelled: 'bg-gray-500/20 text-gray-600 border-gray-500/50'
    };
    const icons = {
      Draft: Clock,
      'Pending Approval': AlertTriangle,
      Approved: CheckCircle,
      Processed: CheckCircle,
      Failed: XCircle,
      Cancelled: XCircle
    };
    const Icon = lookup(icons, status);

    return (
      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium border ${styles[status as keyof typeof styles]}`}>
        <Icon className="w-3 h-3" />
        {status}
      </span>
    );
  };

  const getMethodBadge = (method: string) => {
    const colors = {
      'Bank Transfer': 'bg-blue-50 text-blue-700',
      'Cheque': 'bg-purple-50 text-purple-700',
      'Cash': 'bg-green-50 text-green-700',
      'Credit Card': 'bg-orange-50 text-orange-700',
      'UPI': 'bg-cyan-50 text-cyan-700'
    };

    return (
      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${colors[method as keyof typeof colors]}`}>
        {method}
      </span>
    );
  };

  return (
    <div className="p-3 bg-white">
      <div className="w-full h-full px-3 space-y-2">
        {isLoading && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading payments…</div>
        )}
        {loadError && !isLoading && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>
        )}
        {actionError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
        )}
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 mb-2">Payments</h1>
            <p className="text-gray-600">Manage vendor payments and disbursements</p>
          </div>
          <div className="flex gap-3">
            <Link href="/finance/payments/add?type=made" className={buttonVariants({ variant: 'destructive' })}>
              <Plus />
              Make Payment
            </Link>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <CreditCard className="w-4 h-4" />
              <TrendingDown className="w-4 h-4" />
            </div>
            <div className="text-xl font-semibold mb-1">{totalPayments}</div>
            <div className="text-blue-700 text-sm">Total Payments</div>
            <div className="mt-2 text-xs text-blue-700">This period</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <Banknote className="w-4 h-4" />
              <TrendingDown className="w-4 h-4" />
            </div>
            <div className="text-xl font-semibold mb-1">{formatCurrency(totalAmount, sharedCurrency(payments))}</div>
            <div className="text-purple-700 text-sm">Total Amount</div>
            <div className="mt-2 text-xs text-purple-700">Gross payment value</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <CheckCircle className="w-4 h-4" />
              <TrendingDown className="w-4 h-4" />
            </div>
            <div className="text-xl font-semibold mb-1">{formatCurrency(totalProcessed, sharedCurrency(payments))}</div>
            <div className="text-green-700 text-sm">Processed Payments</div>
            <div className="mt-2 text-xs text-green-700">
              {payments.filter(p => p.status === 'Processed').length} transactions
            </div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <AlertTriangle className="w-4 h-4" />
              <Clock className="w-4 h-4" />
            </div>
            <div className="text-xl font-semibold mb-1">{pendingApproval}</div>
            <div className="text-yellow-700 text-sm">Pending Approval</div>
            <div className="mt-2 text-xs text-yellow-700">Awaiting action</div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[300px]">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search by payment number, vendor, or invoice..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="h-8 w-full pl-8 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-gray-600" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Status</option>
                <option value="Draft">Draft</option>
                <option value="Pending Approval">Pending Approval</option>
                <option value="Approved">Approved</option>
                <option value="Processed">Processed</option>
                <option value="Failed">Failed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-gray-600" />
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Methods</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
                <option value="Cash">Cash</option>
                <option value="Credit Card">Credit Card</option>
                <option value="UPI">UPI</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-gray-600" />
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Time</option>
                <option value="this-month">This Month</option>
                <option value="last-month">Last Month</option>
                <option value="this-quarter">This Quarter</option>
              </select>
            </div>
          </div>
        </div>

        {/* Payments Table */}
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <DataGrid search={false} emptyText={null}>
              <thead>
                <tr>
                  <th>Payment #</th>
                  <th>Vendor</th>
                  <th>Date</th>
                  <th>Method</th>
                  <th className="text-right">Amount</th>
                  <th className="text-right">TDS</th>
                  <th className="text-right">Net Payment</th>
                  <th className="text-center">Status</th>
                  <th className="text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPayments.map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <div className="font-medium text-gray-900 font-mono">{payment.paymentNumber}</div>
                      {payment.invoiceNumber && (
                        <div className="text-xs text-gray-600 mt-1">Ref: {payment.invoiceNumber}</div>
                      )}
                    </td>
                    <td>
                      <div className="text-gray-900">{payment.vendorName}</div>
                      <div className="text-xs text-gray-600 font-mono mt-1">{payment.vendorCode}</div>
                    </td>
                    <td className="text-gray-900">
                      {dateText(payment.paymentDate)}
                    </td>
                    <td>
                      {getMethodBadge(payment.paymentMethod)}
                      <div className="text-xs text-gray-600 mt-1">{payment.bankAccount}</div>
                    </td>
                    <td className="text-right text-gray-900 font-medium">
                      {formatCurrency(payment.amount, payment.currency)}
                    </td>
                    <td className="text-right text-orange-700 font-medium">
                      {payment.tdsDeducted > 0 ? formatCurrency(payment.tdsDeducted, payment.currency) : '-'}
                    </td>
                    <td className="text-right text-green-700 font-medium">
                      {formatCurrency(payment.netPayment, payment.currency)}
                    </td>
                    <td className="text-center">
                      {getStatusBadge(payment.status)}
                      {payment.processedDate && (
                        <div className="text-xs text-gray-600 mt-1">
                          {dateText(payment.processedDate)}
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="flex items-center justify-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setViewPayment(payment)}
                          className="h-7 w-7"
                          title="View details"
                        >
                          <Eye />
                        </Button>
                        {payment.status === 'Pending Approval' && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleApprove(payment)}
                            disabled={approvingId === payment.id}
                            className="h-7 w-7"
                            title="Approve payment"
                          >
                            <CheckCircle />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>

          {filteredPayments.length === 0 && (
            <div className="text-center py-3">
              <CreditCard className="w-4 h-4 text-gray-600 mb-2" />
              <p className="text-gray-600 text-base">No payments found</p>
              <p className="text-gray-500 text-sm mt-2">Try adjusting your search or filters</p>
            </div>
          )}
        </div>

        {/* Pagination */}
        {filteredPayments.length > 0 && (
          <div className="flex items-center justify-between bg-white rounded-lg p-3 border border-gray-200">
            <div className="text-gray-600 text-sm">
              Showing {filteredPayments.length} of {payments.length} payments
            </div>
          </div>
        )}

        {/* Payment Details Modal (from already-fetched row data) */}
        {viewPayment && (
          <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center p-3 z-50" onClick={() => setViewPayment(null)}>
            <div className="bg-white border border-gray-200 rounded-lg max-w-lg w-full max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
              <div className="p-3">
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <h2 className="text-base font-semibold text-gray-900 font-mono">{viewPayment.paymentNumber}</h2>
                    <p className="text-sm text-gray-600 mt-1">{viewPayment.vendorName}</p>
                  </div>
                  <button onClick={() => setViewPayment(null)} className="text-gray-600 hover:text-gray-900 text-xl">✕</button>
                </div>
                <div className="mb-2">{getStatusBadge(viewPayment.status)}</div>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-gray-600 mb-1">Vendor Code</p>
                    <p className="text-gray-900 font-mono">{viewPayment.vendorCode || '-'}</p>
                  </div>
                  <div>
                    <p className="text-gray-600 mb-1">Payment Date</p>
                    <p className="text-gray-900">{viewPayment.paymentDate || '-'}</p>
                  </div>
                  <div>
                    <p className="text-gray-600 mb-1">Method</p>
                    <p className="text-gray-900">{viewPayment.paymentMethod}</p>
                  </div>
                  <div>
                    <p className="text-gray-600 mb-1">Bank Account</p>
                    <p className="text-gray-900">{viewPayment.bankAccount || '-'}</p>
                  </div>
                  <div>
                    <p className="text-gray-600 mb-1">Reference</p>
                    <p className="text-gray-900">{viewPayment.referenceNumber || '-'}</p>
                  </div>
                  <div>
                    <p className="text-gray-600 mb-1">Invoice</p>
                    <p className="text-gray-900">{viewPayment.invoiceNumber || '-'}</p>
                  </div>
                  <div>
                    <p className="text-gray-600 mb-1">Amount</p>
                    <p className="text-gray-900 font-medium">{formatCurrency(viewPayment.amount, viewPayment.currency)}</p>
                  </div>
                  <div>
                    <p className="text-gray-600 mb-1">TDS Deducted</p>
                    <p className="text-orange-700 font-medium">{formatCurrency(viewPayment.tdsDeducted, viewPayment.currency)}</p>
                  </div>
                  <div>
                    <p className="text-gray-600 mb-1">Net Payment</p>
                    <p className="text-green-700 font-medium">{formatCurrency(viewPayment.netPayment, viewPayment.currency)}</p>
                  </div>
                  <div>
                    <p className="text-gray-600 mb-1">Created By</p>
                    <p className="text-gray-900">{viewPayment.createdBy || '-'}</p>
                  </div>
                </div>
                {viewPayment.description && (
                  <div className="mt-3 pt-3 border-t border-gray-200 text-sm">
                    <p className="text-gray-600 mb-1">Description</p>
                    <p className="text-gray-900">{viewPayment.description}</p>
                  </div>
                )}
                {viewPayment.status === 'Pending Approval' && (
                  <div className="mt-3 pt-3 border-t border-gray-200">
                    <Button
                      onClick={() => { handleApprove(viewPayment); setViewPayment(null); }}
                      disabled={approvingId === viewPayment.id}
                      className="w-full"
                    >
                      <CheckCircle />
                      Approve Payment
                    </Button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
