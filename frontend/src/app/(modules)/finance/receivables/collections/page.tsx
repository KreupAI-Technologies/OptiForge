'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Wallet,
  Plus,
  Search,
  Download,
  Eye,
  Edit,
  CheckCircle,
  Clock,
  AlertTriangle,
  XCircle,
  TrendingUp,
  Building,
  FileText,
  Phone,
  X,
} from 'lucide-react';
import { FinanceService } from '@/services/finance.service';
import { neutralizeCsvFormulas } from '@/lib/csv';
import { compactMoney, currencySign, sharedCurrency } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';
import { inNamedPeriod } from '@/lib/periods';
import { dateText } from '@/lib/date-text';

/** A customer's receivable account; activities are recorded against it. */
interface Account {
  id: string;
  name: string;
  code: string;
  customerId: string;
  overdue: number;
  agent: string;
}

/** Money received from a customer (a receipt), with the account it belongs to. */
interface Collection {
  id: string;
  accountId?: string;
  collectionNumber: string;
  collectionDate: string;
  customerName: string;
  customerCode: string;
  paymentMethod: string;
  bankAccount: string;
  referenceNumber?: string;
  invoiceNumber?: string;
  amount: number;
  tdsDeducted: number;
  netCollection: number;
  status: 'Draft' | 'Pending Verification' | 'Verified' | 'Deposited' | 'Cleared' | 'Bounced' | 'Cancelled';
  followUpRequired: boolean;
  collectionAgent: string;
  currency?: string;
}

/** A receipt's payment status in the words of this list. */
function collectionStatus(r: { status?: string; isBounced?: boolean }): Collection['status'] {
  if (r.isBounced) return 'Bounced';
  const map: Record<string, Collection['status']> = {
    Submitted: 'Pending Verification',
    Approved: 'Verified',
    Processed: 'Deposited',
    Reconciled: 'Cleared',
    Bounced: 'Bounced',
    Failed: 'Bounced',
    Cancelled: 'Cancelled',
    Refunded: 'Cancelled',
  };
  return map[r.status ?? ''] ?? 'Draft';
}

export default function CollectionsPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  // Collection activities (real backend records)
  const [activities, setActivities] = useState<any[]>([]);

  // Record Collection modal
  const emptyActivityForm = {
    receivableId: '',
    activityType: listStart('activity_type') as 'call' | 'email' | 'meeting' | 'note',
    notes: '',
    followUpDate: '',
    outcome: '',
  };
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [activityForm, setActivityForm] = useState(emptyActivityForm);
  const [savingActivity, setSavingActivity] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);

  const openRecordModal = (receivableId = '') => {
    setActivityForm({ ...emptyActivityForm, receivableId });
    setActivityError(null);
    setActivityModalOpen(true);
  };

  const handleSubmitActivity = async () => {
    if (!activityForm.receivableId || !activityForm.notes.trim()) {
      setActivityError('Receivable and notes are required.');
      return;
    }
    setSavingActivity(true);
    setActivityError(null);
    try {
      await FinanceService.createCollectionActivity({
        receivableId: activityForm.receivableId,
        activityType: activityForm.activityType,
        notes: (activityForm.notes ?? '').trim(),
        followUpDate: activityForm.followUpDate || undefined,
        outcome: activityForm.outcome || undefined,
      });
      setActivityModalOpen(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActivityError(err instanceof Error ? err.message : 'Failed to record collection activity');
    } finally {
      setSavingActivity(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await FinanceService.getCollectionActivities();
        if (!cancelled) setActivities(Array.isArray(data) ? data : []);
      } catch {
        if (!cancelled) setActivities([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [accountRows, paymentRows] = await Promise.all([
          FinanceService.getReceivables() as Promise<any[]>,
          FinanceService.getPayments(),
        ]);
        const known: Account[] = (accountRows ?? []).map((a) => ({
          id: a.id,
          name: a.customerName ?? '',
          code: a.customerCode ?? '',
          customerId: a.customerId ?? '',
          overdue: Number(a.overdueAmount ?? 0),
          agent: a.collectionAgent ?? '',
        }));
        const mapped: Collection[] = paymentRows
          .filter((r) => r.paymentType === 'Receipt')
          .map((r) => {
            const account = known.find((a) => a.customerId === r.partyId) ?? known.find((a) => a.name === r.partyName);
            const invoices = (Array.isArray(r.invoiceAllocations) ? r.invoiceAllocations : []).map((x: any) => x.invoiceNumber);
            const tds = Number(r.tdsAmount ?? 0);
            return {
              id: r.id,
              accountId: account?.id,
              collectionNumber: r.paymentNumber ?? '',
              collectionDate: r.paymentDate ?? '',
              customerName: r.partyName ?? '-',
              customerCode: account?.code ?? '',
              paymentMethod: r.paymentMethod ?? '',
              bankAccount: r.bankName ?? '',
              referenceNumber: r.transactionReference ?? r.chequeNumber ?? undefined,
              invoiceNumber: invoices.filter(Boolean).join(', ') || undefined,
              amount: Number(r.amount ?? 0),
              tdsDeducted: tds,
              netCollection: Number(r.amount ?? 0) - tds,
              status: collectionStatus(r),
              followUpRequired: (account?.overdue ?? 0) > 0,
              collectionAgent: account?.agent ?? '',
              currency: r.currency,
            };
          })
          .sort((a, b) => String(b.collectionDate).localeCompare(String(a.collectionDate)));
        if (!cancelled) setAccounts(known);
        if (!cancelled) setCollections(mapped);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load collections');
          setCollections([]);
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

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Draft': return 'bg-gray-100 text-gray-700';
      case 'Pending Verification': return 'bg-yellow-100 text-yellow-700';
      case 'Verified': return 'bg-blue-100 text-blue-700';
      case 'Deposited': return 'bg-purple-100 text-purple-700';
      case 'Cleared': return 'bg-green-100 text-green-700';
      case 'Bounced': return 'bg-red-100 text-red-700';
      case 'Cancelled': return 'bg-gray-100 text-gray-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Cleared': return <CheckCircle className="h-4 w-4" />;
      case 'Bounced': return <XCircle className="h-4 w-4" />;
      case 'Pending Verification': return <Clock className="h-4 w-4" />;
      case 'Deposited': return <TrendingUp className="h-4 w-4" />;
      default: return <Clock className="h-4 w-4" />;
    }
  };

  const filteredCollections = collections.filter(collection => {
    const matchesSearch = (collection.collectionNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (collection.customerName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (collection.invoiceNumber && (collection.invoiceNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()));
    const matchesStatus = statusFilter === 'all' || collection.status === statusFilter;
    const matchesMethod = methodFilter === 'all' || collection.paymentMethod === methodFilter;
    return matchesSearch && matchesStatus && matchesMethod && inNamedPeriod(collection.collectionDate, dateFilter);
  });

  const handleExport = () => {
    setIsExporting(true);
    try {
      const headers = ['Collection Number', 'Collection Date', 'Customer Name', 'Customer Code', 'Payment Method', 'Invoice Number', 'Amount', 'TDS Deducted', 'Net Collection', 'Status', 'Collection Agent', 'Follow-up Required'];
      const rows = filteredCollections.map(c => [
        c.collectionNumber,
        c.collectionDate,
        c.customerName,
        c.customerCode,
        c.paymentMethod,
        c.invoiceNumber ?? '',
        c.amount,
        c.tdsDeducted,
        c.netCollection,
        c.status,
        c.collectionAgent,
        c.followUpRequired ? 'Yes' : 'No',
      ]);
      const csvContent = [headers, ...rows]
        .map(row => row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','))
        .join('\n');
      const blob = new Blob([neutralizeCsvFormulas(csvContent)], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Collections_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setIsExporting(false);
    }
  };

  const stats = {
    totalCollections: collections.length,
    totalAmount: collections.reduce((sum, c) => sum + (Number(c.netCollection) || 0), 0),
    cleared: collections.filter(c => c.status === 'Cleared').length,
    pending: collections.filter(c => c.status === 'Pending Verification').length,
    bounced: collections.filter(c => c.status === 'Bounced').length,
    followUpRequired: accounts.filter(a => a.overdue > 0).length
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-white border border-gray-200">
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full h-full px-3 py-2">
          {isLoading && (
            <div className="mb-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
              Loading collections…
            </div>
          )}
          {loadError && !isLoading && (
            <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {loadError}
            </div>
          )}
          {/* Header */}
          <div className="flex justify-between items-start mb-2">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <Wallet className="h-4 w-4 text-green-600" />
                <h1 className="text-xl font-semibold text-gray-900">Collections Management</h1>
              </div>
              <p className="text-sm text-gray-600">Track and manage customer payment collections</p>
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={handleExport}
                disabled={isExporting || filteredCollections.length === 0}
              >
                <Download />
                <span>{isExporting ? 'Exporting...' : 'Export'}</span>
              </Button>
              <Button
                onClick={() => openRecordModal()}
              >
                <Plus />
                <span>Record Collection</span>
              </Button>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-medium text-gray-600">Total Collections</p>
                <Wallet className="h-4 w-4 text-gray-600" />
              </div>
              <p className="text-xl font-semibold text-gray-900">{compactMoney(Number(stats.totalAmount) || 0, sharedCurrency(collections))}</p>
              <p className="text-xs text-gray-500 mt-1">{stats.totalCollections} transactions</p>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-medium text-gray-600">Cleared</p>
                <CheckCircle className="h-4 w-4 text-gray-400" />
              </div>
              <p className="text-xl font-semibold text-gray-900">{stats.cleared}</p>
              <p className="text-xs text-gray-600 mt-1">Funds received</p>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-medium text-gray-600">Pending</p>
                <Clock className="h-4 w-4 text-gray-400" />
              </div>
              <p className="text-xl font-semibold text-gray-900">{stats.pending}</p>
              <p className="text-xs text-gray-600 mt-1">Awaiting verification</p>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-medium text-gray-600">Follow-up</p>
                <AlertTriangle className="h-4 w-4 text-gray-400" />
              </div>
              <p className="text-xl font-semibold text-gray-900">{stats.followUpRequired}</p>
              <p className="text-xs text-gray-600 mt-1">Customers with overdue invoices; {stats.bounced} bounced</p>
            </div>
          </div>

          {/* Filters */}
          <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="Search collections..."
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
                <option value="Draft">Draft</option>
                <option value="Pending Verification">Pending Verification</option>
                <option value="Verified">Verified</option>
                <option value="Deposited">Deposited</option>
                <option value="Cleared">Cleared</option>
                <option value="Bounced">Bounced</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Methods</option>
                {[...new Set(collections.map((c) => c.paymentMethod).filter(Boolean))].sort().map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>

              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="week">This Week</option>
                <option value="month">This Month</option>
              </select>
            </div>
          </div>

          {/* Collections Table */}
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <DataGrid search={false} emptyText={null}>
                <thead>
                  <tr>
                    <th>
                      Collection Details
                    </th>
                    <th>
                      Customer
                    </th>
                    <th>
                      Payment Method
                    </th>
                    <th>
                      Invoice
                    </th>
                    <th className="text-right">
                      Amount
                    </th>
                    <th className="text-center">
                      Status
                    </th>
                    <th className="text-center">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCollections.map((collection) => (
                    <tr key={collection.id}>
                      <td>
                        <div>
                          <div className="font-medium text-gray-900">{collection.collectionNumber}</div>
                          <div className="text-xs text-gray-500">{dateText(collection.collectionDate)}</div>
                          {collection.referenceNumber && (
                            <div className="text-xs text-blue-600 mt-1">Ref: {collection.referenceNumber}</div>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <Building className="h-4 w-4 text-gray-400" />
                          <div>
                            <div className="font-medium text-gray-900">{collection.customerName}</div>
                            <div className="text-xs text-gray-500">{collection.customerCode}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="text-gray-900">{collection.paymentMethod}</div>
                        <div className="text-xs text-gray-500">{collection.bankAccount}</div>
                      </td>
                      <td>
                        {collection.invoiceNumber ? (
                          <div className="flex items-center gap-1">
                            <FileText className="h-4 w-4 text-blue-500" />
                            <span className="font-medium text-blue-600">{collection.invoiceNumber}</span>
                          </div>
                        ) : (
                          <span className="text-gray-400">-</span>
                        )}
                      </td>
                      <td className="text-right">
                        <div className="font-semibold text-gray-900">{currencySign(collection.currency)}{(collection.netCollection ?? 0).toLocaleString()}</div>
                        {collection.tdsDeducted > 0 && (
                          <div className="text-xs text-gray-500">TDS: {currencySign(collection.currency)}{(collection.tdsDeducted ?? 0).toLocaleString()}</div>
                        )}
                      </td>
                      <td className="text-center">
                        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(collection.status)}`}>
                          {getStatusIcon(collection.status)}
                          {collection.status}
                        </span>
                        {collection.followUpRequired && (
                          <div className="text-xs text-red-600 font-semibold mt-1 flex items-center justify-center gap-1">
                            <AlertTriangle className="h-3 w-3" />
                            Follow-up
                          </div>
                        )}
                      </td>
                      <td className="text-center">
                        <div className="flex items-center justify-center gap-2">
                          {collection.accountId && (<>
                          <Link href={`/finance/receivables/view/${collection.accountId}`} title="Open customer account" aria-label="Open customer account" className="text-blue-600 hover:text-blue-800">
                            <Eye className="h-4 w-4" />
                          </Link>
                          <Link href={`/finance/receivables/edit/${collection.accountId}`} title="Edit customer account" aria-label="Edit customer account" className="text-green-600 hover:text-green-800">
                            <Edit className="h-4 w-4" />
                          </Link>
                          <button
                            onClick={() => openRecordModal(collection.accountId)}
                            title="Record collection activity"
                            className="text-emerald-600 hover:text-emerald-800"
                          >
                            <Phone className="h-4 w-4" />
                          </button>
                          </>)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>
          </div>

          {/* Recent Collection Activities */}
          <div className="bg-white rounded-lg border border-gray-200 p-3 mt-3">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-900">Recent Collection Activities</h3>
              <span className="text-xs text-gray-500">{activities.length} activities</span>
            </div>
            {activities.length === 0 ? (
              <p className="text-sm text-gray-400">No collection activities recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {activities.slice(0, 10).map((a: any) => (
                  <div key={a.id} className="flex items-start justify-between border border-gray-100 rounded-lg p-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 capitalize">
                          {a.activityType}
                        </span>
                        {a.outcome && <span className="text-xs text-gray-500">{a.outcome}</span>}
                      </div>
                      <p className="text-sm text-gray-700 mt-1">{a.notes}</p>
                      {a.followUpDate && (
                        <p className="text-xs text-blue-600 mt-0.5">Follow-up: {String(a.followUpDate).slice(0, 10)}</p>
                      )}
                    </div>
                    <button
                      onClick={async () => {
                        try {
                          await FinanceService.deleteCollectionActivity(a.id);
                          setReloadKey((k) => k + 1);
                        } catch {
                          /* no-op: keep UI intact on failure */
                        }
                      }}
                      title="Delete activity"
                      className="text-red-500 hover:text-red-700 flex-shrink-0"
                    >
                      <XCircle className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Record Collection Modal */}
      {activityModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="bg-white rounded-lg w-full max-w-lg">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900">Record Collection Activity</h3>
              <button onClick={() => setActivityModalOpen(false)} className="p-1 text-gray-400 hover:text-gray-600">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-3 space-y-3">
              {activityError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {activityError}
                </div>
              )}
              <label className="block text-sm">
                <span className="text-gray-700">Receivable / Customer</span>
                <select
                  value={activityForm.receivableId}
                  onChange={(e) => setActivityForm({ ...activityForm, receivableId: e.target.value })}
                  className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="">Select receivable…</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code ? `${a.name} (${a.code})` : a.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="text-gray-700">Activity Type</span>
                <ListSelect list="activity_type"
                  value={activityForm.activityType}
                  onChange={(e) => setActivityForm({ ...activityForm, activityType: e.target.value as any })}
                  className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="block text-sm">
                <span className="text-gray-700">Notes</span>
                <textarea
                  value={activityForm.notes}
                  onChange={(e) => setActivityForm({ ...activityForm, notes: e.target.value })}
                  rows={3}
                  className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="What was discussed / done…"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm">
                  <span className="text-gray-700">Follow-up Date</span>
                  <input
                    type="date"
                    value={activityForm.followUpDate}
                    onChange={(e) => setActivityForm({ ...activityForm, followUpDate: e.target.value })}
                    className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </label>
                <label className="block text-sm">
                  <span className="text-gray-700">Outcome</span>
                  <input
                    value={activityForm.outcome}
                    onChange={(e) => setActivityForm({ ...activityForm, outcome: e.target.value })}
                    className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                    placeholder="e.g. Promise to pay"
                  />
                </label>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-gray-200">
              <Button
                variant="outline"
                onClick={() => setActivityModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSubmitActivity}
                disabled={savingActivity || !activityForm.receivableId || !activityForm.notes.trim()}
              >
                {savingActivity ? 'Saving…' : 'Record'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
