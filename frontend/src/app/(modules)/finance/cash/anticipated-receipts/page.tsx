'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect, useCallback } from 'react';
import { FinanceService } from '@/services/finance.service';
import {
  Plus,
  Search,
  Filter,
  Download,
  Eye,
  Edit,
  CheckCircle,
  Clock,
  AlertCircle,
  Calendar,
  DollarSign,
  User,
  FileText,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  X,
  Send,
} from 'lucide-react';
import { neutralizeCsvFormulas } from '@/lib/csv';

interface AnticipatedReceipt {
  id: string;
  receiptNumber: string;
  customerName: string;
  customerId: string;
  expectedDate: string;
  expectedAmount: number;
  receivedAmount: number;
  balanceAmount: number;
  status: 'Pending' | 'Partially Received' | 'Fully Received' | 'Overdue';
  referenceType: string;
  referenceNumber: string;
  description: string;
  confidenceLevel: number;
  paymentMethod: string;
  contactPerson: string;
  contactEmail: string;
  daysUntilDue: number;
}

const computeDaysUntilDue = (expectedDate?: string): number => {
  if (!expectedDate) return 0;
  const due = new Date(expectedDate);
  if (isNaN(due.getTime())) return 0;
  const today = new Date();
  const diff = Math.floor((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  return diff;
};

const mapReceipt = (r: any): AnticipatedReceipt => {
  const expectedAmount = Number(r?.expectedAmount) || 0;
  const receivedAmount = Number(r?.receivedAmount) || 0;
  const expectedDate = r?.expectedDate ? String(r.expectedDate).slice(0, 10) : '';
  return {
    id: String(r?.id ?? ''),
    receiptNumber: r?.receiptNumber ?? '',
    customerName: r?.customerName ?? '',
    customerId: r?.customerId ?? '',
    expectedDate,
    expectedAmount,
    receivedAmount,
    balanceAmount: expectedAmount - receivedAmount,
    status: (r?.status as AnticipatedReceipt['status']) ?? 'Pending',
    referenceType: r?.referenceType ?? 'Reference',
    referenceNumber: r?.referenceNumber ?? '',
    description: r?.description ?? '',
    confidenceLevel: Number(r?.confidenceLevel) || 0,
    paymentMethod: r?.expectedPaymentMethod ?? r?.paymentMethod ?? '',
    contactPerson: r?.contactPerson ?? '',
    contactEmail: r?.contactEmail ?? '',
    daysUntilDue: computeDaysUntilDue(expectedDate),
  };
};

export default function AnticipatedReceiptsPage() {
  const [receipts, setReceipts] = useState<AnticipatedReceipt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReceipts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await FinanceService.getAnticipatedReceipts();
      setReceipts(Array.isArray(data) ? data.map(mapReceipt) : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load anticipated receipts');
      setReceipts([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadReceipts();
  }, [loadReceipts]);

  const handleUpdateReceipt = async (id: string, data: any) => {
    try {
      await FinanceService.updateAnticipatedReceipt(id, data);
      await loadReceipts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update receipt');
    }
  };

  const handleDeleteReceipt = async (id: string) => {
    try {
      await FinanceService.deleteAnticipatedReceipt(id);
      await loadReceipts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete receipt');
    }
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');

  const emptyForm = {
    id: '',
    receiptNumber: '',
    customerName: '',
    customerId: '',
    expectedDate: '',
    expectedAmount: '',
    receivedAmount: '',
    status: 'Pending',
    confidenceLevel: '',
    referenceType: 'Reference',
    referenceNumber: '',
    description: '',
    paymentMethod: '',
    contactPerson: '',
    contactEmail: '',
  };
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [formData, setFormData] = useState<typeof emptyForm>(emptyForm);
  const [saving, setSaving] = useState(false);
  const [viewReceipt, setViewReceipt] = useState<AnticipatedReceipt | null>(null);

  // Send Reminder (per-row)
  const [reminderReceipt, setReminderReceipt] = useState<AnticipatedReceipt | null>(null);
  const [reminderMessage, setReminderMessage] = useState('');
  const [sendingReminder, setSendingReminder] = useState(false);
  const [reminderError, setReminderError] = useState<string | null>(null);
  const [reminderSentId, setReminderSentId] = useState<string | null>(null);

  const openReminderModal = (receipt: AnticipatedReceipt) => {
    setReminderReceipt(receipt);
    setReminderMessage('');
    setReminderError(null);
  };

  const handleSendReminder = async () => {
    if (!reminderReceipt) return;
    setSendingReminder(true);
    setReminderError(null);
    try {
      await FinanceService.sendReminder({
        targetType: 'receivable',
        targetId: reminderReceipt.id,
        channel: 'email',
        message:
          reminderMessage.trim() ||
          `Reminder: payment of ${formatCurrency(reminderReceipt.balanceAmount || reminderReceipt.expectedAmount)} expected on ${reminderReceipt.expectedDate}.`,
        // No customer email available on this list view — backend marks 'no_recipient'.
        subject: reminderReceipt.customerName
          ? `Payment Reminder — ${reminderReceipt.customerName}`
          : 'Payment Reminder',
      });
      const sentId = reminderReceipt.id;
      setReminderReceipt(null);
      setReminderSentId(sentId);
      setTimeout(() => setReminderSentId((cur) => (cur === sentId ? null : cur)), 4000);
    } catch (err) {
      setReminderError(err instanceof Error ? err.message : 'Failed to send reminder');
    } finally {
      setSendingReminder(false);
    }
  };

  const openCreateModal = () => {
    setFormMode('create');
    setFormData(emptyForm);
    setFormModalOpen(true);
  };

  const openEditModal = (receipt: AnticipatedReceipt) => {
    setFormMode('edit');
    setFormData({
      id: receipt.id,
      receiptNumber: receipt.receiptNumber,
      customerName: receipt.customerName,
      customerId: receipt.customerId,
      expectedDate: receipt.expectedDate,
      expectedAmount: String(receipt.expectedAmount ?? ''),
      receivedAmount: String(receipt.receivedAmount ?? ''),
      status: receipt.status,
      confidenceLevel: String(receipt.confidenceLevel ?? ''),
      referenceType: receipt.referenceType,
      referenceNumber: receipt.referenceNumber,
      description: receipt.description,
      paymentMethod: receipt.paymentMethod,
      contactPerson: receipt.contactPerson,
      contactEmail: receipt.contactEmail,
    });
    setFormModalOpen(true);
  };

  const handleSubmitForm = async () => {
    setSaving(true);
    setError(null);
    const payload: any = {
      receiptNumber: formData.receiptNumber || undefined,
      customerName: formData.customerName,
      customerId: formData.customerId || undefined,
      expectedDate: formData.expectedDate || undefined,
      expectedAmount: formData.expectedAmount ? Number(formData.expectedAmount) : 0,
      receivedAmount: formData.receivedAmount ? Number(formData.receivedAmount) : 0,
      status: formData.status,
      confidenceLevel: formData.confidenceLevel ? Number(formData.confidenceLevel) : 0,
      referenceType: formData.referenceType || undefined,
      referenceNumber: formData.referenceNumber || undefined,
      description: formData.description || undefined,
      expectedPaymentMethod: formData.paymentMethod || undefined,
      contactPerson: formData.contactPerson || undefined,
      contactEmail: formData.contactEmail || undefined,
    };
    try {
      if (formMode === 'create') {
        await FinanceService.createAnticipatedReceipt(payload);
      } else {
        await FinanceService.updateAnticipatedReceipt(formData.id, payload);
      }
      setFormModalOpen(false);
      await loadReceipts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save receipt');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Receipt Number', 'Customer', 'Customer ID', 'Expected Date', 'Expected Amount',
      'Received Amount', 'Balance', 'Status', 'Confidence %', 'Reference Type',
      'Reference Number', 'Payment Method', 'Contact Person', 'Contact Email', 'Description',
    ];
    const escape = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = filteredReceipts.map((r) => [
      r.receiptNumber, r.customerName, r.customerId, r.expectedDate, r.expectedAmount,
      r.receivedAmount, r.balanceAmount, r.status, r.confidenceLevel, r.referenceType,
      r.referenceNumber, r.paymentMethod, r.contactPerson, r.contactEmail, r.description,
    ].map(escape).join(','));
    const csv = [headers.map(escape).join(','), ...rows].join('\n');
    const blob = new Blob([neutralizeCsvFormulas(csv)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `anticipated-receipts-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const stats = {
    totalExpected: receipts.reduce((sum, r) => sum + (Number(r.expectedAmount) || 0), 0),
    totalReceived: receipts.reduce((sum, r) => sum + (Number(r.receivedAmount) || 0), 0),
    totalPending: receipts.reduce((sum, r) => sum + (Number(r.balanceAmount) || 0), 0),
    overdueCount: receipts.filter((r) => r.status === 'Overdue').length,
    thisWeek: receipts.filter((r) => r.daysUntilDue >= 0 && r.daysUntilDue <= 7).length,
    avgConfidence: receipts.length
      ? receipts.reduce((sum, r) => sum + (Number(r.confidenceLevel) || 0), 0) / (receipts.length || 1)
      : 0,
  };

  const filteredReceipts = receipts.filter((receipt) => {
    const matchesSearch =
      (receipt.receiptNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (receipt.customerName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (receipt.referenceNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'All' || receipt.status === statusFilter;
    return matchesSearch && matchesStatus;
  });


  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Pending':
        return 'bg-blue-100 text-blue-700 border-blue-300';
      case 'Partially Received':
        return 'bg-yellow-100 text-yellow-700 border-yellow-300';
      case 'Fully Received':
        return 'bg-green-100 text-green-700 border-green-300';
      case 'Overdue':
        return 'bg-red-100 text-red-700 border-red-300';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-300';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Pending':
        return <Clock className="w-4 h-4" />;
      case 'Partially Received':
        return <TrendingUp className="w-4 h-4" />;
      case 'Fully Received':
        return <CheckCircle className="w-4 h-4" />;
      case 'Overdue':
        return <AlertCircle className="w-4 h-4" />;
      default:
        return <Clock className="w-4 h-4" />;
    }
  };

  const getConfidenceColor = (level: number) => {
    if (level >= 90) return 'text-green-600 bg-green-100';
    if (level >= 75) return 'text-yellow-600 bg-yellow-100';
    return 'text-red-600 bg-red-100';
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-white border border-gray-200">
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full p-3">
          {/* Header */}
          <div className="mb-2">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
                  Anticipated Receipts
                </h1>
                <p className="text-gray-600 mt-1">Track and manage expected customer payments</p>
              </div>
              <Button
                onClick={openCreateModal}
              >
                <Plus />
                <span className="font-semibold">Add New Receipt</span>
              </Button>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-2">
              <div className="bg-primary-600 rounded-lg p-3 text-white">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-blue-100 text-sm">Total Expected</p>
                  <DollarSign className="w-5 h-5 text-blue-200" />
                </div>
                <p className="text-xl font-semibold">{formatCurrency(stats.totalExpected)}</p>
                <p className="text-sm text-blue-100 mt-2">{receipts.length} receipts</p>
              </div>

              <div className="bg-green-600 rounded-lg p-3 text-white">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-green-100 text-sm">Amount Received</p>
                  <CheckCircle className="w-5 h-5 text-green-200" />
                </div>
                <p className="text-xl font-semibold">{formatCurrency(stats.totalReceived)}</p>
                <p className="text-sm text-green-100 mt-2">
                  {(stats.totalExpected ? (stats.totalReceived / stats.totalExpected) * 100 : 0).toFixed(1)}% collected
                </p>
              </div>

              <div className="bg-orange-600 rounded-lg p-3 text-white">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-orange-100 text-sm">Pending Amount</p>
                  <Clock className="w-5 h-5 text-orange-200" />
                </div>
                <p className="text-xl font-semibold">{formatCurrency(stats.totalPending)}</p>
                <p className="text-sm text-orange-100 mt-2">{stats.thisWeek} due this week</p>
              </div>

              <div className="bg-red-600 rounded-lg p-3 text-white">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-red-100 text-sm">Overdue Receipts</p>
                  <AlertCircle className="w-5 h-5 text-red-200" />
                </div>
                <p className="text-xl font-semibold">{stats.overdueCount}</p>
                <p className="text-sm text-red-100 mt-2">Require immediate attention</p>
              </div>
            </div>
          </div>

          {/* Loading / Error states */}
          {loading && (
            <div className="bg-white rounded-lg p-3 mb-2 text-center text-gray-500">
              Loading anticipated receipts...
            </div>
          )}
          {error && !loading && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-2">
              {error}
            </div>
          )}

          {/* Filters */}
          <div className="bg-white rounded-lg p-3 mb-3">
            <div className="flex items-center gap-2 mb-2">
              <Filter className="w-4 h-4 text-gray-600" />
              <h2 className="text-base font-semibold text-gray-900">Filters</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <div className="md:col-span-2">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Search by receipt number, customer, or reference..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="h-8 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="All">All Status</option>
                <option value="Pending">Pending</option>
                <option value="Partially Received">Partially Received</option>
                <option value="Fully Received">Fully Received</option>
                <option value="Overdue">Overdue</option>
              </select>
            </div>

            <div className="flex items-center gap-2 mt-3">
              <Button
                onClick={handleExportCsv}
              >
                <Download />
                <span>Export to CSV</span>
              </Button>
            </div>
          </div>

          {/* Receipts Table */}
          <div className="bg-white rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <DataGrid search={false}>
                <thead>
                  <tr>
                    <th>
                      Receipt Details
                    </th>
                    <th>
                      Customer
                    </th>
                    <th>
                      Expected Date
                    </th>
                    <th>
                      Amount
                    </th>
                    <th>
                      Status
                    </th>
                    <th>
                      Confidence
                    </th>
                    <th>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredReceipts.map((receipt) => (
                    <tr key={receipt.id}>
                      <td>
                        <div className="flex items-start gap-3">
                          <div>
                            <p className="font-semibold text-gray-900">{receipt.receiptNumber}</p>
                            <p className="text-gray-500">
                              {receipt.referenceType}: {receipt.referenceNumber}
                            </p>
                            <p className="text-xs text-gray-400 mt-1">{receipt.description}</p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div>
                          <p className="font-medium text-gray-900">{receipt.customerName}</p>
                          <p className="text-gray-500">{receipt.customerId}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <User className="w-3 h-3 text-gray-400" />
                            <span className="text-xs text-gray-500">{receipt.contactPerson}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <Calendar className="w-4 h-4 text-gray-400" />
                          <div>
                            <p className="font-medium text-gray-900">{receipt.expectedDate}</p>
                            <p
                              className={`text-xs ${receipt.daysUntilDue < 0
                                  ? 'text-red-600 font-semibold'
                                  : receipt.daysUntilDue <= 3
                                    ? 'text-orange-600'
                                    : 'text-gray-500'
                                }`}
                            >
                              {receipt.daysUntilDue < 0
                                ? `${Math.abs(receipt.daysUntilDue)} days overdue`
                                : `${receipt.daysUntilDue} days remaining`}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div>
                          <p className="font-semibold text-gray-900">{formatCurrency(receipt.expectedAmount)}</p>
                          {receipt.receivedAmount > 0 && (
                            <>
                              <p className="text-green-600">Received: {formatCurrency(receipt.receivedAmount)}</p>
                              <p className="text-orange-600">
                                Balance: {formatCurrency(receipt.balanceAmount)}
                              </p>
                            </>
                          )}
                          <p className="text-xs text-gray-500 mt-1">{receipt.paymentMethod}</p>
                        </div>
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs font-semibold border ${getStatusColor(
                              receipt.status
                            )}`}
                          >
                            {getStatusIcon(receipt.status)}
                            {receipt.status}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <div className="w-16 bg-gray-200 rounded-full h-2">
                            <div
                              className={`h-2 rounded-full ${receipt.confidenceLevel >= 90
                                  ? 'bg-green-500'
                                  : receipt.confidenceLevel >= 75
                                    ? 'bg-yellow-500'
                                    : 'bg-red-500'
                                }`}
                              style={{ width: `${receipt.confidenceLevel}%` }}
                            ></div>
                          </div>
                          <span className={`text-xs font-semibold px-2 py-1 rounded ${getConfidenceColor(receipt.confidenceLevel)}`}>
                            {receipt.confidenceLevel}%
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setViewReceipt(receipt)}
                            title="View details"
                            className="h-7 w-7"
                          >
                            <Eye />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openEditModal(receipt)}
                            title="Edit receipt"
                            className="h-7 w-7"
                          >
                            <Edit />
                          </Button>
                          <button
                            onClick={() => openReminderModal(receipt)}
                            title={reminderSentId === receipt.id ? 'Reminder sent' : 'Send reminder'}
                            className={`p-2 rounded-lg transition-colors ${
                              reminderSentId === receipt.id
                                ? 'text-green-600 bg-green-50'
                                : 'text-purple-600 hover:bg-purple-50'
                            }`}
                          >
                            {reminderSentId === receipt.id ? (
                              <CheckCircle className="w-4 h-4" />
                            ) : (
                              <Send className="w-4 h-4" />
                            )}
                          </button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDeleteReceipt(receipt.id)}
                            title="Delete receipt"
                            className="text-red-700 h-7 w-7"
                          >
                            <X />
                          </Button>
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
      </div>

      {/* Create / Edit Modal */}
      {formModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900">
                {formMode === 'create' ? 'Add New Receipt' : 'Edit Receipt'}
              </h3>
              <button onClick={() => setFormModalOpen(false)} className="p-1 text-gray-400 hover:text-gray-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 grid grid-cols-1 md:grid-cols-2 gap-3">
              <label className="text-sm">
                <span className="text-gray-700">Receipt Number</span>
                <input value={formData.receiptNumber} onChange={(e) => setFormData({ ...formData, receiptNumber: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="text-sm">
                <span className="text-gray-700">Customer Name</span>
                <input value={formData.customerName} onChange={(e) => setFormData({ ...formData, customerName: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="text-sm">
                <span className="text-gray-700">Customer ID</span>
                <input value={formData.customerId} onChange={(e) => setFormData({ ...formData, customerId: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="text-sm">
                <span className="text-gray-700">Expected Date</span>
                <input type="date" value={formData.expectedDate} onChange={(e) => setFormData({ ...formData, expectedDate: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="text-sm">
                <span className="text-gray-700">Expected Amount</span>
                <input type="number" value={formData.expectedAmount} onChange={(e) => setFormData({ ...formData, expectedAmount: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="text-sm">
                <span className="text-gray-700">Received Amount</span>
                <input type="number" value={formData.receivedAmount} onChange={(e) => setFormData({ ...formData, receivedAmount: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="text-sm">
                <span className="text-gray-700">Status</span>
                <select value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm">
                  <option value="Pending">Pending</option>
                  <option value="Partially Received">Partially Received</option>
                  <option value="Fully Received">Fully Received</option>
                  <option value="Overdue">Overdue</option>
                </select>
              </label>
              <label className="text-sm">
                <span className="text-gray-700">Confidence Level (%)</span>
                <input type="number" min={0} max={100} value={formData.confidenceLevel} onChange={(e) => setFormData({ ...formData, confidenceLevel: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="text-sm">
                <span className="text-gray-700">Payment Method</span>
                <input value={formData.paymentMethod} onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="text-sm">
                <span className="text-gray-700">Reference Type</span>
                <input value={formData.referenceType} onChange={(e) => setFormData({ ...formData, referenceType: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="text-sm">
                <span className="text-gray-700">Reference Number</span>
                <input value={formData.referenceNumber} onChange={(e) => setFormData({ ...formData, referenceNumber: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="text-sm">
                <span className="text-gray-700">Contact Person</span>
                <input value={formData.contactPerson} onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="text-sm">
                <span className="text-gray-700">Contact Email</span>
                <input type="email" value={formData.contactEmail} onChange={(e) => setFormData({ ...formData, contactEmail: e.target.value })} className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
              <label className="text-sm md:col-span-2">
                <span className="text-gray-700">Description</span>
                <textarea value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} rows={2} className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
              </label>
            </div>
            <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-gray-200">
              <Button variant="outline" onClick={() => setFormModalOpen(false)}>Cancel</Button>
              <Button onClick={handleSubmitForm} disabled={saving || !formData.customerName}>
                {saving ? 'Saving…' : formMode === 'create' ? 'Create Receipt' : 'Save Changes'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* View Details Modal */}
      {viewReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="bg-white rounded-lg w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900">{viewReceipt.receiptNumber}</h3>
              <button onClick={() => setViewReceipt(null)} className="p-1 text-gray-400 hover:text-gray-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-gray-500">Customer</span><span className="font-medium">{viewReceipt.customerName} ({viewReceipt.customerId})</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Contact</span><span className="font-medium">{viewReceipt.contactPerson}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Email</span><span className="font-medium">{viewReceipt.contactEmail || '—'}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Expected Date</span><span className="font-medium">{viewReceipt.expectedDate}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Expected Amount</span><span className="font-medium">{formatCurrency(viewReceipt.expectedAmount)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Received Amount</span><span className="font-medium">{formatCurrency(viewReceipt.receivedAmount)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Balance</span><span className="font-medium">{formatCurrency(viewReceipt.balanceAmount)}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Status</span><span className="font-medium">{viewReceipt.status}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Confidence</span><span className="font-medium">{viewReceipt.confidenceLevel}%</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Payment Method</span><span className="font-medium">{viewReceipt.paymentMethod}</span></div>
              <div className="flex justify-between"><span className="text-gray-500">Reference</span><span className="font-medium">{viewReceipt.referenceType}: {viewReceipt.referenceNumber}</span></div>
              <div className="pt-2 border-t border-gray-100"><span className="text-gray-500">Description</span><p className="mt-1 text-gray-800">{viewReceipt.description || '—'}</p></div>
            </div>
            <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-gray-200">
              <Button onClick={() => { const r = viewReceipt; setViewReceipt(null); openEditModal(r); }}>Edit</Button>
              <Button variant="outline" onClick={() => setViewReceipt(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}

      {/* Send Reminder Modal */}
      {reminderReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="bg-white rounded-lg w-full max-w-lg">
            <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200">
              <h3 className="text-sm font-semibold text-gray-900">Send Reminder</h3>
              <button onClick={() => setReminderReceipt(null)} className="p-1 text-gray-400 hover:text-gray-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 space-y-3">
              {reminderError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {reminderError}
                </div>
              )}
              <p className="text-sm text-gray-600">
                An email reminder will be sent to {reminderReceipt.customerName || 'the customer'}
                {reminderReceipt.contactEmail ? ` (${reminderReceipt.contactEmail})` : ''} regarding{' '}
                {reminderReceipt.receiptNumber}.
              </p>
              <label className="block text-sm">
                <span className="text-gray-700">Message (optional)</span>
                <textarea
                  value={reminderMessage}
                  onChange={(e) => setReminderMessage(e.target.value)}
                  rows={3}
                  className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                  placeholder="Leave blank to use the default reminder message…"
                />
              </label>
            </div>
            <div className="flex items-center justify-end gap-2 px-3 py-2 border-t border-gray-200">
              <Button variant="outline" onClick={() => setReminderReceipt(null)}>
                Cancel
              </Button>
              <Button
                onClick={handleSendReminder}
                disabled={sendingReminder}
              >
                {sendingReminder ? 'Sending…' : 'Send Reminder'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
