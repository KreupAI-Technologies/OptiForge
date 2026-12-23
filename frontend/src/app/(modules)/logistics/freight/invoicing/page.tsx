'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Search, FileText, DollarSign, CheckCircle, Clock, XCircle, AlertTriangle, AlertCircle, Filter, Download, Eye } from 'lucide-react';
import { LogisticsService } from '@/services/logistics.service';

import { RecordDialogHost, type DialogState } from '@/components/logistics/RecordDialogs';
import { FREIGHT_CHARGE_FIELDS } from '@/components/logistics/record-fields';
import { exportReport } from '@/lib/report-export';
interface FreightInvoice {
  id: string;
  invoiceNo: string;
  bookingNo: string;
  customerName: string;
  invoiceDate: string;
  dueDate: string;
  baseAmount: number;
  fuelSurcharge: number;
  insuranceCharge: number;
  handlingCharge: number;
  customsCharge: number;
  tax: number;
  totalAmount: number;
  paidAmount: number;
  balanceAmount: number;
  status: 'draft' | 'sent' | 'partial' | 'paid' | 'overdue' | 'cancelled';
  paymentTerms: string;
  carrier: string;
  origin: string;
  destination: string;
  billOfLading: string;
}

export default function FreightInvoicingPage() {
  const router = useRouter();
  const [searchTerm, setSearchTerm] = useState('');
  const [dialog, setDialog] = useState<DialogState>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const rawOf = useRef(new WeakMap<object, Record<string, unknown>>());
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const [invoices, setInvoices] = useState<FreightInvoice[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await LogisticsService.getFreightCharges()) as any[];
        const list = Array.isArray(raw) ? raw : [];
        const mapped: FreightInvoice[] = list.map((r, idx) => ({
          id: r?.id ?? String(idx + 1),
          invoiceNo: r?.invoiceNo ?? r?.invoiceNumber ?? '',
          bookingNo: r?.bookingNo ?? r?.bookingNumber ?? '',
          customerName: r?.customerName ?? r?.customer ?? '',
          invoiceDate: r?.invoiceDate ?? '',
          dueDate: r?.dueDate ?? '',
          baseAmount: Number(r?.baseAmount ?? 0),
          fuelSurcharge: Number(r?.fuelSurcharge ?? 0),
          insuranceCharge: Number(r?.insuranceCharge ?? 0),
          handlingCharge: Number(r?.handlingCharge ?? 0),
          customsCharge: Number(r?.customsCharge ?? 0),
          tax: Number(r?.tax ?? 0),
          totalAmount: Number(r?.totalAmount ?? r?.amount ?? 0),
          paidAmount: Number(r?.paidAmount ?? 0),
          balanceAmount: Number(r?.balanceAmount ?? 0),
          status: (r?.status ?? 'draft') as FreightInvoice['status'],
          paymentTerms: r?.paymentTerms ?? '',
          carrier: r?.carrier ?? '',
          origin: r?.origin ?? '',
          destination: r?.destination ?? '',
          billOfLading: r?.billOfLading ?? '',
        }));
        mapped.forEach((m: object, i: number) => rawOf.current.set(m, list[i] as unknown as Record<string, unknown>));
        if (!cancelled) setInvoices(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load freight invoices');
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
  }, [reloadKey]);

  const invoiceStats = {
    total: invoices.length,
    draft: invoices.filter(i => i.status === 'draft').length,
    sent: invoices.filter(i => i.status === 'sent').length,
    partial: invoices.filter(i => i.status === 'partial').length,
    paid: invoices.filter(i => i.status === 'paid').length,
    overdue: invoices.filter(i => i.status === 'overdue').length,
    totalBilled: invoices.filter(i => i.status !== 'cancelled').reduce((sum, i) => sum + (Number(i.totalAmount) || 0), 0),
    totalReceived: invoices.reduce((sum, i) => sum + (Number(i.paidAmount) || 0), 0),
    totalOutstanding: invoices.filter(i => i.status !== 'cancelled' && i.status !== 'paid').reduce((sum, i) => sum + (Number(i.balanceAmount) || 0), 0)
  };

  const filteredInvoices = invoices.filter(invoice => {
    const matchesSearch =
      (invoice.invoiceNo ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (invoice.customerName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (invoice.bookingNo ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesStatus = statusFilter === 'all' || invoice.status === statusFilter;

    return matchesSearch && matchesStatus;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'draft': return 'bg-gray-100 text-gray-700 border-gray-200';
      case 'sent': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'partial': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'paid': return 'bg-green-100 text-green-700 border-green-200';
      case 'overdue': return 'bg-red-100 text-red-700 border-red-200';
      case 'cancelled': return 'bg-red-100 text-red-700 border-red-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  return (
    <div className="p-3">
      <div className="mb-2 flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router.back()}>
          <ArrowLeft />
        </Button>
        <div>
          <h1 className="text-xl font-semibold text-gray-900">Freight Invoicing</h1>
          <p className="text-sm text-gray-500 mt-1">Manage freight invoices and payments</p>
        </div>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading freight invoices…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2 mb-2">
        <div className="bg-primary-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <FileText className="w-4 h-4 opacity-80" />
            <span className="text-xl font-semibold">{invoiceStats.total}</span>
          </div>
          <p className="text-xs font-medium opacity-90">Total Invoices</p>
        </div>

        <div className="bg-gray-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <FileText className="w-4 h-4 opacity-80" />
            <span className="text-xl font-semibold">{invoiceStats.draft}</span>
          </div>
          <p className="text-xs font-medium opacity-90">Draft</p>
        </div>

        <div className="bg-primary-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <Clock className="w-4 h-4 opacity-80" />
            <span className="text-xl font-semibold">{invoiceStats.sent}</span>
          </div>
          <p className="text-xs font-medium opacity-90">Sent</p>
        </div>

        <div className="bg-amber-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <AlertTriangle className="w-4 h-4 opacity-80" />
            <span className="text-xl font-semibold">{invoiceStats.partial}</span>
          </div>
          <p className="text-xs font-medium opacity-90">Partial</p>
        </div>

        <div className="bg-green-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="w-4 h-4 opacity-80" />
            <span className="text-xl font-semibold">{invoiceStats.paid}</span>
          </div>
          <p className="text-xs font-medium opacity-90">Paid</p>
        </div>

        <div className="bg-red-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <XCircle className="w-4 h-4 opacity-80" />
            <span className="text-xl font-semibold">{invoiceStats.overdue}</span>
          </div>
          <p className="text-xs font-medium opacity-90">Overdue</p>
        </div>

        <div className="bg-primary-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <DollarSign className="w-4 h-4 opacity-80" />
            <span className="text-base font-semibold">�{((Number(invoiceStats.totalBilled) || 0) / 1000000).toFixed(1)}M</span>
          </div>
          <p className="text-xs font-medium opacity-90">Total Billed</p>
        </div>

        <div className="bg-green-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="w-4 h-4 opacity-80" />
            <span className="text-base font-semibold">�{((Number(invoiceStats.totalReceived) || 0) / 1000000).toFixed(1)}M</span>
          </div>
          <p className="text-xs font-medium opacity-90">Received</p>
        </div>

        <div className="bg-orange-600 text-white rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <AlertTriangle className="w-4 h-4 opacity-80" />
            <span className="text-base font-semibold">�{((Number(invoiceStats.totalOutstanding) || 0) / 1000000).toFixed(1)}M</span>
          </div>
          <p className="text-xs font-medium opacity-90">Outstanding</p>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex flex-col md:flex-row gap-2">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by invoice no, booking no, or customer..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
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
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
            <option value="overdue">Overdue</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        <div className="mt-3 flex items-center gap-2 text-sm text-gray-600">
          <Filter className="w-4 h-4" />
          <span>Showing {filteredInvoices.length} of {invoiceStats.total} invoices</span>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Invoice Details</th>
                <th>Customer</th>
                <th className="text-right">Amount</th>
                <th className="text-right">Paid</th>
                <th className="text-right">Balance</th>
                <th>Dates</th>
                <th className="text-center">Status</th>
                <th className="text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.map((invoice) => (
                <tr key={invoice.id}>
                  <td>
                    <p className="font-semibold text-gray-900">{invoice.invoiceNo}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{invoice.bookingNo}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{invoice.billOfLading}</p>
                  </td>
                  <td>
                    <p className="font-semibold text-gray-900">{invoice.customerName}</p>
                    <p className="text-xs text-gray-500 mt-0.5">{invoice.carrier}</p>
                    <p className="text-xs text-gray-600 mt-1">{invoice.origin} � {invoice.destination}</p>
                  </td>
                  <td className="text-right">
                    <p className="font-semibold text-gray-900">�{(invoice.totalAmount ?? 0).toLocaleString()}</p>
                    <p className="text-xs text-gray-500 mt-0.5">Base: �{(invoice.baseAmount ?? 0).toLocaleString()}</p>
                  </td>
                  <td className="text-right">
                    <p className="font-semibold text-green-600">�{(invoice.paidAmount ?? 0).toLocaleString()}</p>
                  </td>
                  <td className="text-right">
                    <p className={`font-semibold ${invoice.balanceAmount > 0 ? 'text-red-600' : 'text-gray-400'}`}>
                      �{(invoice.balanceAmount ?? 0).toLocaleString()}
                    </p>
                  </td>
                  <td>
                    <p className="text-xs text-gray-600">Invoice: {invoice.invoiceDate}</p>
                    <p className="text-xs text-gray-600 mt-1">Due: {invoice.dueDate}</p>
                    <p className="text-xs text-orange-600 mt-1">{invoice.paymentTerms}</p>
                  </td>
                  <td className="text-center">
                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(invoice.status)}`}>
                      {invoice.status}
                    </span>
                  </td>
                  <td className="text-center">
                    <div className="flex items-center justify-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => setDialog({ mode: 'view', record: rawOf.current.get(invoice) })}>
                        <Eye />
                        <span className="text-gray-700">View</span>
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => exportReport(`Freight charge ${invoice.id}`, rawOf.current.get(invoice) ?? invoice)}>
                        <Download />
                        <span className="text-gray-700">Download</span>
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      </div>

      {filteredInvoices.length === 0 && (
        <div className="bg-white rounded-lg border border-gray-200 p-3 text-center">
          <FileText className="w-5 h-5 text-gray-400 mb-2" />
          <p className="text-gray-500 text-base mb-2">No invoices found</p>
          <p className="text-sm text-gray-400">Try adjusting your search or filter criteria</p>
        </div>
      )}

      <div className="mt-3 bg-blue-50 border border-blue-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-blue-900 mb-2">Invoice Status Guide:</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm text-blue-700">
          <div><span className="font-medium">Draft:</span> Invoice created but not yet sent</div>
          <div><span className="font-medium">Sent:</span> Invoice sent to customer, awaiting payment</div>
          <div><span className="font-medium">Partial:</span> Partial payment received</div>
          <div><span className="font-medium">Paid:</span> Full payment received</div>
          <div><span className="font-medium">Overdue:</span> Payment deadline has passed</div>
          <div><span className="font-medium">Cancelled:</span> Invoice cancelled due to booking cancellation</div>
        </div>
      </div>
      <RecordDialogHost
        state={dialog}
        setState={setDialog}
        onSaved={() => setReloadKey((k) => k + 1)}
        resource="freight-charges"
        noun="Freight charge"
        fields={FREIGHT_CHARGE_FIELDS}
      />
    </div>
  );
}
