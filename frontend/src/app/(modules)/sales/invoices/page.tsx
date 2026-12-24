'use client';

import { cn } from '@/lib/utils';
import { Button, buttonVariants, cardLink } from '@/components/ui/button';
import { dateText, percentOf } from '@/lib/date-text';
import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  FileText,
  Clock,
  CheckCircle,
  AlertCircle,
  Plus,
  Search,
  Download,
  Send,
} from 'lucide-react';
import Link from 'next/link';
import { Invoice, InvoiceService, InvoiceStatus, InvoiceType } from '@/services/invoice.service';
import { bucketOf } from '@/components/sales/SalesInvoicesBoard';
import { exportToCsv } from '@/lib/export';
import { compactMoney, currencySign, sharedCurrency } from '@/lib/currency';

type Bucket = 'pending' | 'paid' | 'overdue';

interface RecentInvoice {
  id: string;
  invoiceNumber: string;
  customerName: string;
  dueDate: Date;
  amount: number;
  status: Bucket; currency?: string;
}

const empty = () => ({
  pending: { total: 0, count: 0 },
  paid: { total: 0, count: 0 },
  overdue: { total: 0, count: 0 },
  creditNotes: { total: 0, count: 0 },
});

export default function InvoicesPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [summaryData, setSummaryData] = useState(empty());
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [sales, notes] = await Promise.all([
          InvoiceService.getAllInvoices({ type: InvoiceType.SALES }),
          InvoiceService.getAllInvoices({ type: InvoiceType.CREDIT_NOTE }),
        ]);
        const summary = empty();
        const live = (sales.data ?? []).filter((inv) => bucketOf(inv));
        live.forEach((inv) => {
          const b = bucketOf(inv)!;
          summary[b].total += b === 'paid' ? inv.totalAmount : inv.amountDue;
          summary[b].count += 1;
        });
        notes.data
          .filter((n) => n.status !== InvoiceStatus.CANCELLED && n.status !== InvoiceStatus.VOID)
          .forEach((n) => {
            summary.creditNotes.total += n.totalAmount;
            summary.creditNotes.count += 1;
          });
        if (!cancelled) {
          setInvoices(live);
          setSummaryData(summary);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load invoices');
          setInvoices([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const recentInvoices: RecentInvoice[] = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return invoices
      .filter((i) => !q || (i.invoiceNumber ?? '').toLowerCase().includes(q) || (i.partyName ?? '').toLowerCase().includes(q))
      .sort((a, b) => new Date(b.invoiceDate).getTime() - new Date(a.invoiceDate).getTime())
      .slice(0, q ? 20 : 5)
      .map((i) => ({
        id: i.id,
        invoiceNumber: i.invoiceNumber,
        customerName: i.partyName,
        dueDate: i.dueDate,
        amount: i.totalAmount,
        status: bucketOf(i)!, currency: i.currency,
      }));
  }, [invoices, searchQuery]);

  // Collection rate: share of the posted value already received. Days to pay: invoice date
  // to the last change on fully paid invoices (when the settling receipt posted).
  const posted = invoices.filter((i) => i.isPosted);
  const postedValue = posted.reduce((s, i) => s + (Number(i.totalAmount) || 0), 0);
  const received = posted.reduce((s, i) => s + (Number(i.amountPaid) || 0), 0);
  const collectionRate = postedValue > 0 ? percentOf(received, postedValue) : null;
  const paid = invoices.filter((i) => bucketOf(i) === 'paid');
  const avgDaysToPay = paid.length
    ? Math.round(
        paid.reduce((s, i) => s + Math.max(0, new Date(i.updatedAt).getTime() - new Date(i.invoiceDate).getTime()), 0) /
          paid.length /
          86_400_000,
      )
    : null;

  const exportAll = () =>
    exportToCsv(
      `sales-invoices-${new Date().toISOString().slice(0, 10)}`,
      invoices.map((i) => ({
        invoice: i.invoiceNumber,
        customer: i.partyName,
        invoiceDate: new Date(i.invoiceDate).toISOString().slice(0, 10),
        dueDate: new Date(i.dueDate).toISOString().slice(0, 10),
        status: i.statusLabel || i.status,
        total: i.totalAmount,
        paid: i.amountPaid,
        due: i.amountDue,
        currency: i.currency,
      })),
    );

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'paid': return 'bg-green-100 text-green-700';
      case 'pending': return 'bg-yellow-100 text-yellow-700';
      case 'overdue': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'paid': return <CheckCircle className="w-4 h-4" />;
      case 'pending': return <Clock className="w-4 h-4" />;
      case 'overdue': return <AlertCircle className="w-4 h-4" />;
      default: return <FileText className="w-4 h-4" />;
    }
  };

  return (
    <div className="p-3">
      <div className="space-y-2">
        {isLoading && (
          <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
            Loading invoices…
          </div>
        )}
        {loadError && !isLoading && (
          <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" />
            {loadError}
          </div>
        )}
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
              onClick={exportAll}
              disabled={!invoices.length}
            >
              <Download />
              Export
            </Button>
            <Link
              href="/sales/invoices/create"
              className={buttonVariants()}
            >
              <Plus />
              Create Invoice
            </Link>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          <Link href="/sales/invoices/pending">
            <div className="rounded-lg p-3 cursor-pointer border border-gray-200 bg-white">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm font-medium">Pending Invoices</p>
                  <p className="text-xl font-semibold mt-2">{compactMoney(Number(summaryData.pending.total) || 0, sharedCurrency(invoices))}</p>
                  <p className="text-gray-600 text-xs mt-1">{summaryData.pending.count} invoices</p>
                </div>
                <div className="flex-shrink-0 text-gray-400">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
            </div>
          </Link>

          <Link href="/sales/invoices/paid">
            <div className="rounded-lg p-3 cursor-pointer border border-gray-200 bg-white">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm font-medium">Paid Invoices</p>
                  <p className="text-xl font-semibold mt-2">{compactMoney(Number(summaryData.paid.total) || 0, sharedCurrency(invoices))}</p>
                  <p className="text-gray-600 text-xs mt-1">{summaryData.paid.count} invoices</p>
                </div>
                <div className="flex-shrink-0 text-gray-400">
                  <CheckCircle className="h-4 w-4" />
                </div>
              </div>
            </div>
          </Link>

          <Link href="/sales/invoices/overdue">
            <div className="rounded-lg p-3 cursor-pointer border border-gray-200 bg-white">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm font-medium">Overdue Invoices</p>
                  <p className="text-xl font-semibold mt-2">{compactMoney(Number(summaryData.overdue.total) || 0, sharedCurrency(invoices))}</p>
                  <p className="text-gray-600 text-xs mt-1">{summaryData.overdue.count} invoices</p>
                </div>
                <div className="flex-shrink-0 text-gray-400">
                  <AlertCircle className="h-4 w-4" />
                </div>
              </div>
            </div>
          </Link>

          <Link href="/sales/invoices/credit-notes">
            <div className="rounded-lg p-3 cursor-pointer border border-gray-200 bg-white">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-600 text-sm font-medium">Credit Notes</p>
                  <p className="text-xl font-semibold mt-2">{compactMoney(Number(summaryData.creditNotes.total) || 0, sharedCurrency(invoices))}</p>
                  <p className="text-gray-600 text-xs mt-1">{summaryData.creditNotes.count} notes</p>
                </div>
                <div className="flex-shrink-0 text-gray-400">
                  <FileText className="h-4 w-4" />
                </div>
              </div>
            </div>
          </Link>
        </div>

        {/* Quick Actions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Quick Actions</h3>
            <div className="space-y-2">
              <Link
                href="/sales/invoices/create"
                className={cn(cardLink, 'flex items-center gap-2')}
              >
                <div className="bg-blue-100 p-2 rounded-lg">
                  <Plus className="w-4 h-4 text-blue-600" />
                </div>
                <div>
                  <p className="font-medium text-gray-900">Create New Invoice</p>
                  <p className="text-sm text-gray-600">Generate a new invoice</p>
                </div>
              </Link>
              <Link
                href="/sales/invoices/pending"
                className={cn(cardLink, 'flex items-center gap-2')}
              >
                <div className="bg-yellow-100 p-2 rounded-lg">
                  <Send className="w-4 h-4 text-yellow-600" />
                </div>
                <div>
                  <p className="font-medium text-gray-900">Send Reminders</p>
                  <p className="text-sm text-gray-600">Send payment reminders</p>
                </div>
              </Link>
              <Link
                href="/sales/invoices/overdue"
                className={cn(cardLink, 'flex items-center gap-2')}
              >
                <div className="bg-red-100 p-2 rounded-lg">
                  <AlertCircle className="w-4 h-4 text-red-600" />
                </div>
                <div>
                  <p className="font-medium text-gray-900">Review Overdue</p>
                  <p className="text-sm text-gray-600">Check overdue payments</p>
                </div>
              </Link>
            </div>
          </div>

          <div className="md:col-span-2 bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Recent Invoices</h3>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 pl-9 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
            </div>
            <div className="space-y-2">
              {!isLoading && !loadError && recentInvoices.length === 0 && (
                <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-3 text-center text-sm text-gray-500">
                  No invoices found.
                </div>
              )}
              {recentInvoices.map((invoice) => (
                <Link
                  key={invoice.id}
                  href={`/sales/invoices/${invoice.id}`}
                  className={cn(cardLink, 'flex items-center justify-between')}
                >
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-lg ${getStatusColor(invoice.status)}`}>
                      {getStatusIcon(invoice.status)}
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">{invoice.invoiceNumber}</p>
                      <p className="text-sm text-gray-600">{invoice.customerName}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-gray-900">{currencySign(invoice.currency)}{(invoice.amount ?? 0).toLocaleString('en-IN')}</p>
                    <p className="text-sm text-gray-600">Due: {dateText(invoice.dueDate, 'en-IN')}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Overview */}
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
            Overview
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
            <div className="text-center">
              <p className="text-sm text-gray-600 mb-2">Total Invoiced</p>
              <p className="text-xl font-semibold text-gray-900">{compactMoney(invoices.reduce((t, i) => t + (Number(i.totalAmount) || 0), 0), sharedCurrency(invoices))}</p>
            </div>
            <div className="text-center">
              <p className="text-sm text-gray-600 mb-2">Collection Rate</p>
              <p className="text-xl font-semibold text-green-600">{collectionRate === null ? '—' : `${collectionRate}%`}</p>
            </div>
            <div className="text-center">
              <p className="text-sm text-gray-600 mb-2">Avg Payment Time</p>
              <p className="text-xl font-semibold text-gray-900">{avgDaysToPay === null ? '—' : `${avgDaysToPay} days`}</p>
            </div>
            <div className="text-center">
              <p className="text-sm text-gray-600 mb-2">Outstanding</p>
              <p className="text-xl font-semibold text-orange-600">{compactMoney(summaryData.pending.total + summaryData.overdue.total, sharedCurrency(invoices))}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
