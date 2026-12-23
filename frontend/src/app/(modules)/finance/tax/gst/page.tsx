'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import {
  FileText,
  TrendingUp,
  TrendingDown,
  Calendar,
  Download,
  Upload,
  AlertCircle,
  CheckCircle,
  Clock,
  Plus,
  Search,
  Filter,
  Eye,
  Send,
  X
} from 'lucide-react';
import { FinanceService } from '@/services/finance.service';
import { neutralizeCsvFormulas } from '@/lib/csv';
import { lookup } from '@/lib/lookup';

interface GSTTransaction {
  id: string;
  date: string;
  invoiceNumber: string;
  partyName: string;
  gstin: string;
  transactionType: 'Sale' | 'Purchase' | 'Sales Return' | 'Purchase Return';
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  totalTax: number;
  totalAmount: number;
  gstRate: number;
  placeOfSupply: string;
  hsn?: string;
  returnPeriod: string;
  filed: boolean;
}

interface GSTReturn {
  id: string;
  returnType: 'GSTR-1' | 'GSTR-3B' | 'GSTR-2A' | 'GSTR-9';
  period: string;
  dueDate: string;
  status: 'Draft' | 'Ready to File' | 'Filed' | 'Overdue';
  filedDate?: string;
  arn?: string;
  totalSales: number;
  totalPurchases: number;
  outputTax: number;
  inputTax: number;
  netTax: number;
}

export default function GSTManagementPage() {
  const [activeTab, setActiveTab] = useState<'transactions' | 'returns'>('transactions');
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [periodFilter, setPeriodFilter] = useState('2025-01');
  const [isExporting, setIsExporting] = useState(false);

  // GST transactions + returns loaded from tax masters (tax configuration)
  const [gstTransactions, setGstTransactions] = useState<GSTTransaction[]>([]);
  const [gstReturns, setGstReturns] = useState<GSTReturn[]>([]);
  // Raw GST tax-rate config rows (the real, editable backing data)
  const [gstRates, setGstRates] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Create/Edit GST rate modal state
  const [isRateModalOpen, setIsRateModalOpen] = useState(false);
  const [editingRateId, setEditingRateId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [rateForm, setRateForm] = useState({
    taxName: '',
    taxCode: '',
    taxCategory: 'GST',
    taxRate: '',
    description: '',
    isActive: true,
  });

  const loadGstData = React.useCallback(async (): Promise<void> => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const raw = (await FinanceService.getTaxMasters()) as any[];
      const gstRows = (raw ?? []).filter((t) =>
        ['CGST', 'SGST', 'IGST', 'CESS', 'GST'].includes(String(t.taxType ?? '').toUpperCase()),
      );
      setGstRates(gstRows);
      {
        const txns: GSTTransaction[] = gstRows.map((t, i) => {
          const rate = Number(t.taxRate ?? 0);
          const type = String(t.taxType ?? '').toUpperCase();
          const isOutput = String(t.taxCategory ?? '').toLowerCase().includes('output');
          const returnPeriod = t.effectiveFrom ? String(t.effectiveFrom).slice(0, 7) : '';
          return {
            id: t.id ?? `GT-${i}`,
            date: t.effectiveFrom ?? '',
            invoiceNumber: t.taxCode ?? '-',
            partyName: t.taxName ?? '-',
            gstin: t.taxCode ?? '-',
            transactionType: isOutput ? 'Sale' : 'Purchase',
            taxableAmount: 0,
            cgst: type === 'CGST' ? rate : 0,
            sgst: type === 'SGST' ? rate : 0,
            igst: type === 'IGST' ? rate : 0,
            cess: type === 'CESS' ? rate : 0,
            totalTax: 0,
            totalAmount: 0,
            gstRate: rate,
            placeOfSupply: '-',
            hsn: undefined,
            returnPeriod,
            filed: !t.isActive ? false : Boolean(t.effectiveTo),
          };
        });
        const periods = Array.from(new Set(txns.map((t) => t.returnPeriod).filter(Boolean)));
        const returns: GSTReturn[] = periods.map((p, i) => ({
          id: `GR-${i}`,
          returnType: 'GSTR-3B',
          period: p,
          dueDate: '',
          status: 'Draft',
          totalSales: 0,
          totalPurchases: 0,
          outputTax: 0,
          inputTax: 0,
          netTax: 0,
        }));
        setGstTransactions(txns);
        setGstReturns(returns);
        setPeriodFilter((prev) => {
          if (txns.length > 0 && !txns.some((t) => t.returnPeriod === prev)) {
            return txns[0].returnPeriod;
          }
          return prev;
        });
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load GST data');
      setGstRates([]);
      setGstTransactions([]);
      setGstReturns([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGstData();
  }, [loadGstData]);

  const filteredTransactions = gstTransactions.filter(txn => {
    const matchesSearch =
      (txn.invoiceNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (txn.partyName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (txn.gstin ?? '').toLowerCase().includes(searchTerm.toLowerCase());

    const matchesType = typeFilter === 'all' || txn.transactionType === typeFilter;
    const matchesPeriod = txn.returnPeriod === periodFilter;

    return matchesSearch && matchesType && matchesPeriod;
  });

  // Calculate statistics
  const totalOutputTax = gstTransactions
    .filter(t => ['Sale', 'Purchase Return'].includes(t.transactionType))
    .reduce((sum, t) => sum + (Number(t.totalTax) || 0), 0);

  const totalInputTax = gstTransactions
    .filter(t => ['Purchase', 'Sales Return'].includes(t.transactionType))
    .reduce((sum, t) => sum + Math.abs(t.totalTax), 0);

  const netGST = totalOutputTax - totalInputTax;
  const pendingReturns = gstReturns.filter(r => r.status === 'Ready to File' || r.status === 'Draft').length;

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(Math.abs(amount));
  };

  const getTypeBadge = (type: string) => {
    const colors = {
      Sale: 'bg-green-500/20 text-green-400',
      Purchase: 'bg-blue-500/20 text-blue-400',
      'Sales Return': 'bg-red-500/20 text-red-400',
      'Purchase Return': 'bg-orange-500/20 text-orange-400'
    };

    return (
      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${colors[type as keyof typeof colors]}`}>
        {type}
      </span>
    );
  };

  const getStatusBadge = (status: string) => {
    const styles = {
      Draft: 'bg-gray-500/20 text-gray-400',
      'Ready to File': 'bg-yellow-500/20 text-yellow-400',
      Filed: 'bg-green-500/20 text-green-400',
      Overdue: 'bg-red-500/20 text-red-400'
    };
    const icons = {
      Draft: Clock,
      'Ready to File': AlertCircle,
      Filed: CheckCircle,
      Overdue: AlertCircle
    };
    const Icon = lookup(icons, status);

    return (
      <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-medium ${styles[status as keyof typeof styles]}`}>
        <Icon className="w-3 h-3" />
        {status}
      </span>
    );
  };

  const [actionBusy, setActionBusy] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Import GSTR-2A modal state (replaces the previous window.prompt flow).
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importPeriod, setImportPeriod] = useState(periodFilter);
  const [importRowsText, setImportRowsText] = useState('[]');
  const [importError, setImportError] = useState<string | null>(null);

  // View-detail modals (replace prior window.alert flows)
  const [viewTxn, setViewTxn] = useState<GSTTransaction | null>(null);
  const [viewReturn, setViewReturn] = useState<GSTReturn | null>(null);

  // Load persisted GST return records (GSTR-2A imports + filed GSTR-1/3B).
  const loadGstReturns = React.useCallback(async (): Promise<void> => {
    try {
      const recs = await FinanceService.getGstReturns();
      if (Array.isArray(recs) && recs.length > 0) {
        const mapped: GSTReturn[] = recs.map((r: any) => ({
          id: String(r.id),
          returnType: (r.returnType ?? 'GSTR-3B') as GSTReturn['returnType'],
          period: String(r.period ?? ''),
          dueDate: r.dueDate ?? '',
          status: r.status === 'Filed' ? 'Filed' : r.status === 'Imported' ? 'Draft' : 'Draft',
          filedDate: r.filedDate ?? undefined,
          arn: r.ackNo ?? undefined,
          totalSales: Number(r.totalSales ?? 0),
          totalPurchases: Number(r.totalPurchases ?? 0),
          outputTax: Number(r.outputTax ?? 0),
          inputTax: Number(r.inputTax ?? 0),
          netTax: Number(r.netTax ?? 0),
        }));
        setGstReturns(mapped);
      }
    } catch {
      // Non-fatal: the returns tab falls back to derived rows.
    }
  }, []);

  useEffect(() => {
    void loadGstReturns();
  }, [loadGstReturns]);

  // Open the Import GSTR-2A modal (seeded with the current period filter).
  const openImportModal = () => {
    setImportPeriod(periodFilter);
    setImportRowsText('[]');
    setImportError(null);
    setIsImportModalOpen(true);
  };

  const closeImportModal = () => {
    if (actionBusy) return;
    setIsImportModalOpen(false);
    setImportError(null);
  };

  // Import / record a GSTR-2A dataset from the modal (JSON array of rows).
  const handleSubmitImport = async (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    if (!importPeriod.trim()) {
      setImportError('Return period is required (e.g. 2025-01).');
      return;
    }
    let rows: any[];
    try {
      rows = JSON.parse(importRowsText);
      if (!Array.isArray(rows)) throw new Error('Expected a JSON array of rows.');
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Invalid JSON.');
      return;
    }
    setActionBusy(true);
    setActionMessage(null);
    try {
      await FinanceService.importGstr2a({ period: importPeriod.trim(), rows });
      setIsImportModalOpen(false);
      setActionMessage({ type: 'success', text: `GSTR-2A imported (${rows.length} rows) for ${importPeriod.trim()}.` });
      await loadGstReturns();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import GSTR-2A.');
    } finally {
      setActionBusy(false);
    }
  };

  const openCreateRate = () => {
    setEditingRateId(null);
    setFormError(null);
    setRateForm({
      taxName: '',
      taxCode: '',
      taxCategory: 'GST',
      taxRate: '',
      description: '',
      isActive: true,
    });
    setIsRateModalOpen(true);
  };

  const openEditRate = (row: any) => {
    setEditingRateId(String(row.id));
    setFormError(null);
    setRateForm({
      taxName: row.taxName ?? '',
      taxCode: row.taxCode ?? '',
      taxCategory: row.taxCategory ?? 'GST',
      taxRate: row.taxRate != null ? String(row.taxRate) : '',
      description: row.description ?? '',
      isActive: row.isActive != null ? Boolean(row.isActive) : true,
    });
    setIsRateModalOpen(true);
  };

  const closeRateModal = () => {
    if (isSubmitting) return;
    setIsRateModalOpen(false);
    setEditingRateId(null);
    setFormError(null);
  };

  const handleSubmitRate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!rateForm.taxName.trim()) {
      setFormError('Tax name is required.');
      return;
    }
    const rateNum = Number(rateForm.taxRate);
    if (rateForm.taxRate === '' || Number.isNaN(rateNum) || rateNum < 0) {
      setFormError('Enter a valid GST rate (%).');
      return;
    }

    const payload = {
      taxName: (rateForm.taxName ?? '').trim(),
      taxCode: (rateForm.taxCode ?? '').trim() || undefined,
      taxType: 'GST',
      taxCategory: (rateForm.taxCategory ?? '').trim() || 'GST',
      taxRate: rateNum,
      description: (rateForm.description ?? '').trim() || undefined,
      isActive: rateForm.isActive,
    };

    setIsSubmitting(true);
    try {
      if (editingRateId) {
        await FinanceService.updateTaxMaster(editingRateId, payload);
      } else {
        await FinanceService.createTaxMaster(payload);
      }
      setIsRateModalOpen(false);
      setEditingRateId(null);
      await loadGstData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save GST rate.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteRate = async (row: any) => {
    if (!row?.id) return;
    const ok = window.confirm(`Delete GST rate "${row.taxName ?? row.id}"?`);
    if (!ok) return;
    try {
      await FinanceService.deleteTaxMaster(String(row.id));
      await loadGstData();
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to delete GST rate.');
    }
  };

  const handleExportGST = () => {
    setIsExporting(true);
    setTimeout(() => {
      const headers = ['Date', 'Invoice Number', 'Party Name', 'GSTIN', 'Type', 'Taxable Amount', 'CGST', 'SGST', 'IGST', 'CESS', 'Total Tax', 'Total Amount', 'GST Rate', 'Place of Supply', 'HSN', 'Return Period', 'Filed'];
      const rows = filteredTransactions.map(t => [
        t.date,
        t.invoiceNumber,
        t.partyName,
        t.gstin,
        t.transactionType,
        t.taxableAmount,
        t.cgst,
        t.sgst,
        t.igst,
        t.cess,
        t.totalTax,
        t.totalAmount,
        t.gstRate,
        t.placeOfSupply,
        t.hsn || '',
        t.returnPeriod,
        t.filed ? 'Yes' : 'No'
      ]);

      const csvContent = [headers, ...rows].map(row => row.join(',')).join('\n');
      const blob = new Blob([neutralizeCsvFormulas(csvContent)], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `GST_Transactions_${periodFilter}_${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setIsExporting(false);
    }, 500);
  };

  const handleViewTransaction = (txn: GSTTransaction) => {
    setViewTxn(txn);
  };

  const handleViewReturn = (ret: GSTReturn) => {
    setViewReturn(ret);
  };

  // Record a GSTR-1 / GSTR-3B filing. The return is filed on the GST portal;
  // here we record the ARN it issued. Without an ARN it is saved as Ready to File.
  const handleFileReturn = async (ret: GSTReturn) => {
    const arn = window.prompt(
      `Record ${ret.returnType} for ${ret.period}.\n\nEnter the ARN the GST portal issued when you filed it.\nLeave empty to save it as Ready to File.`,
      '',
    );
    if (arn === null) return;
    setActionBusy(true);
    setActionMessage(null);
    try {
      const filed = await FinanceService.fileGstReturn({
        returnType: ret.returnType,
        period: ret.period,
        dueDate: ret.dueDate || undefined,
        totalSales: ret.totalSales,
        totalPurchases: ret.totalPurchases,
        outputTax: ret.outputTax,
        inputTax: ret.inputTax,
        netTax: ret.netTax,
        ackNo: arn.trim() || undefined,
      });
      setActionMessage({
        type: 'success',
        text: filed?.ackNo
          ? `${ret.returnType} for ${ret.period} recorded as filed. ARN: ${filed.ackNo}`
          : `${ret.returnType} for ${ret.period} saved as Ready to File.`,
      });
      await loadGstReturns();
    } catch (err) {
      setActionMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to file return.' });
    } finally {
      setActionBusy(false);
    }
  };

  // Download a persisted return as a PDF (only for records that have a real id).
  const handleDownloadReturn = async (ret: GSTReturn) => {
    if (!ret.id || (ret.id ?? '').startsWith('GR-')) {
      setActionMessage({ type: 'error', text: 'File this return first to enable download.' });
      return;
    }
    setActionBusy(true);
    setActionMessage(null);
    try {
      const blob = await FinanceService.downloadGstReturn(ret.id, 'pdf');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${ret.returnType}_${ret.period}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to download return.' });
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="p-3 bg-gray-900">
      <div className="w-full space-y-2">
        {isLoading && (
          <div className="rounded-lg border border-green-500/40 bg-green-500/10 px-3 py-2 text-sm text-green-200">
            Loading GST data…
          </div>
        )}
        {loadError && !isLoading && (
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
            {loadError}
          </div>
        )}
        {actionMessage && (
          <div
            className={`rounded-lg border px-3 py-2 text-sm ${actionMessage.type === 'success'
              ? 'border-green-500/40 bg-green-500/10 text-green-200'
              : 'border-red-500/40 bg-red-500/10 text-red-200'
              }`}
          >
            {actionMessage.text}
          </div>
        )}
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-white mb-2">GST Management</h1>
            <p className="text-gray-400">Manage GST transactions and returns</p>
          </div>
          <div className="flex gap-3">
            <Button
              onClick={openImportModal}
              disabled={actionBusy}
              title="Import / record a GSTR-2A dataset (paste JSON rows)"
            >
              <Upload />
              {actionBusy ? 'Working…' : 'Import GSTR-2A'}
            </Button>
            <Button
              onClick={openCreateRate}
            >
              <Plus />
              Add GST Rate
            </Button>
            <Button
              variant="outline"
              onClick={handleExportGST}
              disabled={isExporting}
            >
              <Download />
              {isExporting ? 'Exporting...' : 'Export'}
            </Button>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="bg-green-600 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between mb-2">
              <TrendingUp className="w-5 h-5 opacity-80" />
              <FileText className="w-4 h-4" />
            </div>
            <div className="text-xl font-semibold mb-1">{formatCurrency(totalOutputTax)}</div>
            <div className="text-green-100 text-sm">Output Tax (Sales)</div>
            <div className="mt-2 text-xs text-green-100">GST collected</div>
          </div>

          <div className="bg-primary-600 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between mb-2">
              <TrendingDown className="w-5 h-5 opacity-80" />
              <FileText className="w-4 h-4" />
            </div>
            <div className="text-xl font-semibold mb-1">{formatCurrency(totalInputTax)}</div>
            <div className="text-blue-100 text-sm">Input Tax (Purchases)</div>
            <div className="mt-2 text-xs text-blue-100">GST paid</div>
          </div>

          <div className="bg-primary-600 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between mb-2">
              <FileText className="w-5 h-5 opacity-80" />
              {netGST >= 0 ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
            </div>
            <div className="text-xl font-semibold mb-1">{formatCurrency(netGST)}</div>
            <div className="text-purple-100 text-sm">Net GST {netGST >= 0 ? 'Payable' : 'Refund'}</div>
            <div className="mt-2 text-xs text-purple-100">For current period</div>
          </div>

          <div className="bg-orange-600 rounded-lg p-3 text-white">
            <div className="flex items-center justify-between mb-2">
              <AlertCircle className="w-5 h-5 opacity-80" />
              <Clock className="w-4 h-4" />
            </div>
            <div className="text-xl font-semibold mb-1">{pendingReturns}</div>
            <div className="text-orange-100 text-sm">Pending Returns</div>
            <div className="mt-2 text-xs text-orange-100">To be filed</div>
          </div>
        </div>

        {/* GST Rate Configuration (real tax-master rows) */}
        <div className="bg-gray-800/50 rounded-lg border border-gray-700 overflow-hidden">
          <div className="flex items-center justify-between px-3 py-2 border-b border-gray-700">
            <div>
              <h2 className="text-base font-semibold text-white">GST Rate Configuration</h2>
              <p className="text-xs text-gray-400">GST tax-rate masters used across the system</p>
            </div>
            <Button
              size="sm"
              onClick={openCreateRate}
            >
              <Plus />
              Add GST Rate
            </Button>
          </div>
          <div className="overflow-x-auto">
            <DataGrid search={false}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Code</th>
                  <th>Category</th>
                  <th className="text-right">Rate (%)</th>
                  <th className="text-center">Active</th>
                  <th className="text-center">Actions</th>
                </tr>
              </thead>
              <tbody>
                {gstRates.length === 0 && !isLoading && !loadError && (
                  <tr>
                    <td colSpan={6} className="text-center text-gray-400">
                      No GST rates configured yet. Click &quot;Add GST Rate&quot; to create one.
                    </td>
                  </tr>
                )}
                {gstRates.map((row, i) => (
                  <tr key={row.id ?? `rate-${i}`} className="hover:bg-gray-800/50">
                    <td className="text-white">{row.taxName ?? '-'}</td>
                    <td className="text-gray-300 font-mono">{row.taxCode ?? '-'}</td>
                    <td className="text-gray-300">{row.taxCategory ?? row.taxType ?? '-'}</td>
                    <td className="text-right text-white">{Number(row.taxRate ?? 0)}</td>
                    <td className="text-center">
                      {row.isActive ? (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-green-500/20 text-green-400 rounded text-xs">
                          <CheckCircle className="w-3 h-3" /> Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-gray-500/20 text-gray-400 rounded text-xs">
                          Inactive
                        </span>
                      )}
                    </td>
                    <td>
                      <div className="flex items-center justify-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEditRate(row)}
                          title="Edit GST rate"
                        >
                          Edit
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => handleDeleteRate(row)}
                          title="Delete GST rate"
                        >
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-gray-800/50 rounded-lg border border-gray-700 overflow-hidden">
          <div className="flex border-b border-gray-700">
            <button
              onClick={() => setActiveTab('transactions')}
              className={`flex-1 px-3 py-2 font-medium transition-colors ${activeTab === 'transactions'
                  ? 'bg-green-600 text-white'
                  : 'text-gray-400 hover:text-white hover:bg-gray-700/50'
                }`}
            >
              <div className="flex items-center justify-center gap-2">
                <FileText className="w-4 h-4" />
                GST Transactions ({filteredTransactions.length})
              </div>
            </button>
            <button
              onClick={() => setActiveTab('returns')}
              className={`flex-1 px-3 py-2 font-medium transition-colors ${activeTab === 'returns'
                  ? 'bg-green-600 text-white'
                  : 'text-gray-400 hover:text-white hover:bg-gray-700/50'
                }`}
            >
              <div className="flex items-center justify-center gap-2">
                <Calendar className="w-4 h-4" />
                GST Returns ({gstReturns.length})
              </div>
            </button>
          </div>

          {/* Transactions Tab */}
          {activeTab === 'transactions' && (
            <>
              {/* Filters */}
              <div className="p-3 border-b border-gray-700">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex-1 min-w-[300px]">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                      <input
                        type="text"
                        placeholder="Search by invoice, party name, or GSTIN..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="h-8 w-full pl-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                      />
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Filter className="w-4 h-4 text-gray-400" />
                    <select
                      value={typeFilter}
                      onChange={(e) => setTypeFilter(e.target.value)}
                      className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="all">All Types</option>
                      <option value="Sale">Sale</option>
                      <option value="Purchase">Purchase</option>
                      <option value="Sales Return">Sales Return</option>
                      <option value="Purchase Return">Purchase Return</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-gray-400" />
                    <select
                      value={periodFilter}
                      onChange={(e) => setPeriodFilter(e.target.value)}
                      className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                    >
                      <option value="2025-01">January 2025</option>
                      <option value="2024-12">December 2024</option>
                      <option value="2024-11">November 2024</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Transactions Table */}
              <div className="overflow-x-auto">
                <DataGrid search={false}>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Invoice</th>
                      <th>Party Details</th>
                      <th>Type</th>
                      <th className="text-right">Taxable Amount</th>
                      <th className="text-right">GST Amount</th>
                      <th className="text-right">Total Amount</th>
                      <th className="text-center">Status</th>
                      <th className="text-center">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTransactions.length === 0 && (
                      <tr>
                        <td colSpan={9} className="text-center text-gray-400">
                          {isLoading
                            ? 'Loading…'
                            : loadError
                              ? 'Unable to load GST data.'
                              : 'No GST transactions for the selected filters.'}
                        </td>
                      </tr>
                    )}
                    {filteredTransactions.map((txn) => (
                      <tr key={txn.id} className="hover:bg-gray-800/50">
                        <td className="text-white">
                          {dateText(txn.date)}
                        </td>
                        <td>
                          <div className="font-medium text-white">{txn.invoiceNumber}</div>
                          <div className="text-xs text-gray-400">HSN: {txn.hsn || 'N/A'}</div>
                        </td>
                        <td>
                          <div className="text-white">{txn.partyName}</div>
                          <div className="text-xs text-gray-400 font-mono">{txn.gstin}</div>
                          <div className="text-xs text-gray-500">{txn.placeOfSupply}</div>
                        </td>
                        <td>
                          {getTypeBadge(txn.transactionType)}
                        </td>
                        <td className="text-right text-white font-medium">
                          {txn.taxableAmount < 0 && '('}{formatCurrency(txn.taxableAmount)}{txn.taxableAmount < 0 && ')'}
                        </td>
                        <td className="text-right">
                          <div className="text-green-400 font-medium">
                            {txn.totalTax < 0 && '('}{formatCurrency(txn.totalTax)}{txn.totalTax < 0 && ')'}
                          </div>
                          <div className="text-xs text-gray-400 mt-1">
                            {txn.gstRate}% ({txn.igst > 0 ? 'IGST' : 'CGST+SGST'})
                          </div>
                        </td>
                        <td className="text-right text-white font-medium">
                          {txn.totalAmount < 0 && '('}{formatCurrency(txn.totalAmount)}{txn.totalAmount < 0 && ')'}
                        </td>
                        <td className="text-center">
                          {txn.filed ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-green-500/20 text-green-400 rounded text-xs">
                              <CheckCircle className="w-3 h-3" />
                              Filed
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-yellow-500/20 text-yellow-400 rounded text-xs">
                              <Clock className="w-3 h-3" />
                              Pending
                            </span>
                          )}
                        </td>
                        <td>
                          <div className="flex items-center justify-center gap-2">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleViewTransaction(txn)}
                              className="h-7 w-7"
                              title="View transaction details"
                            >
                              <Eye />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </DataGrid>
              </div>
            </>
          )}

          {/* Returns Tab */}
          {activeTab === 'returns' && (
            <div className="overflow-x-auto">
              <DataGrid search={false}>
                <thead>
                  <tr>
                    <th>Return Type</th>
                    <th>Period</th>
                    <th>Due Date</th>
                    <th className="text-right">Total Sales</th>
                    <th className="text-right">Output Tax</th>
                    <th className="text-right">Input Tax</th>
                    <th className="text-right">Net Tax</th>
                    <th className="text-center">Status</th>
                    <th className="text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {gstReturns.length === 0 && (
                    <tr>
                      <td colSpan={9} className="text-center text-gray-400">
                        {isLoading
                          ? 'Loading…'
                          : loadError
                            ? 'Unable to load GST data.'
                            : 'No GST return periods available.'}
                      </td>
                    </tr>
                  )}
                  {gstReturns.map((ret) => (
                    <tr key={ret.id} className="hover:bg-gray-800/50">
                      <td>
                        <div className="font-medium text-white">{ret.returnType}</div>
                        {ret.arn && (
                          <div className="text-xs text-gray-400 font-mono mt-1">ARN: {ret.arn}</div>
                        )}
                      </td>
                      <td className="text-white">{ret.period}</td>
                      <td>
                        <div className="text-white">{dateText(ret.dueDate)}</div>
                        {ret.filedDate && (
                          <div className="text-xs text-green-400 mt-1">
                            Filed: {dateText(ret.filedDate)}
                          </div>
                        )}
                      </td>
                      <td className="text-right text-white font-medium">
                        {formatCurrency(ret.totalSales)}
                      </td>
                      <td className="text-right text-green-400 font-medium">
                        {formatCurrency(ret.outputTax)}
                      </td>
                      <td className="text-right text-blue-400 font-medium">
                        {formatCurrency(ret.inputTax)}
                      </td>
                      <td className="text-right text-purple-400 font-medium">
                        {formatCurrency(ret.netTax)}
                      </td>
                      <td className="text-center">
                        {getStatusBadge(ret.status)}
                      </td>
                      <td>
                        <div className="flex items-center justify-center gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleViewReturn(ret)}
                            className="h-7 w-7"
                            title="View return details"
                          >
                            <Eye />
                          </Button>
                          {ret.status !== 'Filed' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleFileReturn(ret)}
                              className="h-7 w-7"
                              title="File return to GST portal"
                            >
                              <Send />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDownloadReturn(ret)}
                            className="h-7 w-7"
                            title="Download return in various formats"
                          >
                            <Download />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>
          )}
        </div>
      </div>

      {/* Import GSTR-2A Modal */}
      {isImportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-lg rounded-lg border border-gray-700 bg-gray-800">
            <div className="flex items-center justify-between border-b border-gray-700 px-3 py-2">
              <h3 className="text-sm font-semibold text-white">Import GSTR-2A</h3>
              <button
                onClick={closeImportModal}
                disabled={actionBusy}
                className="text-gray-400 hover:text-white disabled:opacity-50"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSubmitImport} className="space-y-3 px-3 py-3">
              {importError && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
                  {importError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-sm text-gray-300">Return Period *</label>
                <input
                  type="text"
                  value={importPeriod}
                  onChange={(e) => setImportPeriod(e.target.value)}
                  placeholder="e.g. 2025-01"
                  className="h-8 w-full bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm text-gray-300">GSTR-2A Rows (JSON array) *</label>
                <textarea
                  value={importRowsText}
                  onChange={(e) => setImportRowsText(e.target.value)}
                  rows={8}
                  spellCheck={false}
                  placeholder='[{"invoiceNumber":"INV-1","partyName":"ACME","gstin":"29AABCU9603R1ZM","taxableAmount":10000,"cgst":900,"sgst":900,"igst":0,"cess":0}]'
                  className="py-1.5 w-full bg-gray-700 font-mono placeholder-gray-500 rounded border border-gray-300 px-2 text-sm"
                />
                <p className="mt-1 text-xs text-gray-500">
                  Paste a JSON array of rows (invoiceNumber, partyName, gstin, taxableAmount, cgst, sgst, igst, cess).
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  type="button"
                  onClick={closeImportModal}
                  disabled={actionBusy}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={actionBusy}
                >
                  {actionBusy ? 'Importing…' : 'Import GSTR-2A'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit GST Rate Modal */}
      {isRateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-lg rounded-lg border border-gray-700 bg-gray-800">
            <div className="flex items-center justify-between border-b border-gray-700 px-3 py-2">
              <h3 className="text-sm font-semibold text-white">
                {editingRateId ? 'Edit GST Rate' : 'Add GST Rate'}
              </h3>
              <button
                onClick={closeRateModal}
                disabled={isSubmitting}
                className="text-gray-400 hover:text-white disabled:opacity-50"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSubmitRate} className="space-y-3 px-3 py-3">
              {formError && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">
                  {formError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-sm text-gray-300">Tax Name *</label>
                <input
                  type="text"
                  value={rateForm.taxName}
                  onChange={(e) => setRateForm((f) => ({ ...f, taxName: e.target.value }))}
                  placeholder="e.g. GST 18%"
                  className="h-8 w-full bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-sm text-gray-300">Tax Code</label>
                  <input
                    type="text"
                    value={rateForm.taxCode}
                    onChange={(e) => setRateForm((f) => ({ ...f, taxCode: e.target.value }))}
                    placeholder="e.g. GST18"
                    className="h-8 w-full bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm text-gray-300">Category</label>
                  <select
                    value={rateForm.taxCategory}
                    onChange={(e) => setRateForm((f) => ({ ...f, taxCategory: e.target.value }))}
                    className="h-8 w-full bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                  >
                    <option value="GST">GST</option>
                    <option value="Output">Output</option>
                    <option value="Input">Input</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-sm text-gray-300">Rate (%) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={rateForm.taxRate}
                  onChange={(e) => setRateForm((f) => ({ ...f, taxRate: e.target.value }))}
                  placeholder="e.g. 18"
                  className="h-8 w-full bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm text-gray-300">Description / HSN</label>
                <input
                  type="text"
                  value={rateForm.description}
                  onChange={(e) => setRateForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Optional description or HSN/SAC code"
                  className="h-8 w-full bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-300">
                <input
                  type="checkbox"
                  checked={rateForm.isActive}
                  onChange={(e) => setRateForm((f) => ({ ...f, isActive: e.target.checked }))}
                  className="h-4 w-4 rounded border-gray-600 bg-gray-700"
                />
                Active
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  variant="outline"
                  type="button"
                  onClick={closeRateModal}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Saving…' : editingRateId ? 'Update Rate' : 'Create Rate'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View GST Transaction Modal */}
      {viewTxn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg border border-gray-700 bg-gray-800">
            <div className="flex items-center justify-between border-b border-gray-700 px-3 py-2">
              <h3 className="text-sm font-semibold text-white">GST Transaction — {viewTxn.invoiceNumber}</h3>
              <Button variant="ghost" size="icon" onClick={() => setViewTxn(null)} title="Close">
                <X />
              </Button>
            </div>
            <div className="px-3 py-3 grid grid-cols-2 gap-2 text-sm">
              {[
                ['Date', viewTxn.date],
                ['Party', viewTxn.partyName],
                ['GSTIN', viewTxn.gstin],
                ['Type', viewTxn.transactionType],
                ['Taxable Amount', formatCurrency(viewTxn.taxableAmount)],
                ['CGST', formatCurrency(viewTxn.cgst)],
                ['SGST', formatCurrency(viewTxn.sgst)],
                ['IGST', formatCurrency(viewTxn.igst)],
                ['Total Tax', formatCurrency(viewTxn.totalTax)],
                ['Total Amount', formatCurrency(viewTxn.totalAmount)],
                ['GST Rate', `${viewTxn.gstRate}%`],
                ['Place of Supply', viewTxn.placeOfSupply],
                ['HSN', viewTxn.hsn || 'N/A'],
                ['Return Period', viewTxn.returnPeriod],
                ['Filed', viewTxn.filed ? 'Yes' : 'No'],
              ].map(([label, value]) => (
                <div key={label}>
                  <div className="text-gray-400">{label}</div>
                  <div className="font-medium text-white">{value}</div>
                </div>
              ))}
            </div>
            <div className="flex justify-end border-t border-gray-700 px-3 py-2">
              <Button variant="outline" onClick={() => setViewTxn(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}

      {/* View GST Return Modal */}
      {viewReturn && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 p-3">
          <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-lg border border-gray-700 bg-gray-800">
            <div className="flex items-center justify-between border-b border-gray-700 px-3 py-2">
              <h3 className="text-sm font-semibold text-white">{viewReturn.returnType} — {viewReturn.period}</h3>
              <Button variant="ghost" size="icon" onClick={() => setViewReturn(null)} title="Close">
                <X />
              </Button>
            </div>
            <div className="px-3 py-3 grid grid-cols-2 gap-2 text-sm">
              {[
                ['Due Date', viewReturn.dueDate],
                ['Status', viewReturn.status],
                ['Filed Date', viewReturn.filedDate || '-'],
                ['ARN', viewReturn.arn || '-'],
                ['Total Sales', formatCurrency(viewReturn.totalSales)],
                ['Total Purchases', formatCurrency(viewReturn.totalPurchases)],
                ['Output Tax', formatCurrency(viewReturn.outputTax)],
                ['Input Tax', formatCurrency(viewReturn.inputTax)],
                ['Net Tax', `${formatCurrency(viewReturn.netTax)} (${viewReturn.netTax >= 0 ? 'Payable' : 'Refund'})`],
              ].map(([label, value]) => (
                <div key={label}>
                  <div className="text-gray-400">{label}</div>
                  <div className="font-medium text-white">{value}</div>
                </div>
              ))}
            </div>
            <div className="flex justify-end border-t border-gray-700 px-3 py-2">
              <Button variant="outline" onClick={() => setViewReturn(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
