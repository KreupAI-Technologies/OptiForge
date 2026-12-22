'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  ArrowLeft, Edit, Download, FileText, AlertCircle, CheckCircle,
  Calendar, User, Clock, Hash, DollarSign, BookOpen, RotateCcw,
  TrendingUp, ArrowUpCircle, ArrowDownCircle, Activity, FileCheck,
  Shield, Eye, Printer, Mail, Share2, Archive, Info, ChevronRight
} from 'lucide-react';
import { exportToCsv, printCurrentView } from '@/lib/export';
import { FinanceService } from '@/services/finance.service';
import { JournalService } from '@/services/journal.service';
import { journalLinesFromApi, splitJournalNotes } from '@/components/finance/journal-form';

// TypeScript Interfaces
interface JournalLine {
  id: string;
  lineNumber: number;
  accountCode: string;
  accountName: string;
  description: string;
  debitAmount: number;
  creditAmount: number;
  dimension1?: string;
  dimension2?: string;
  costCenter?: string;
}

interface AuditEntry {
  id: string;
  timestamp: string;
  action: string;
  performedBy: string;
  details: string;
  ipAddress: string;
  userAgent: string;
}

interface GLEntry {
  id: string;
  entryNumber: string;
  entryDate: string;
  postingDate: string;
  description: string;
  referenceNumber: string;
  sourceDocument: string;
  entryType: string;
  status: string;
  totalDebit: number;
  totalCredit: number;
  isBalanced: boolean;
  difference: number;
  createdBy: string;
  createdDate: string;
  postedBy?: string;
  postedDate?: string;
  reversedBy?: string;
  reversedDate?: string;
  reversalReason?: string;
  journalLines: JournalLine[];
  auditTrail: AuditEntry[];
  notes?: string;
  approvalStatus?: 'Pending' | 'Approved' | 'Rejected';
  approvedBy?: string;
  approvedDate?: string;
}

// Empty entry shell; hydrated from the backend on mount.
const emptyGLEntry: GLEntry = {
  id: '',
  entryNumber: '',
  entryDate: '',
  postingDate: '',
  description: '',
  referenceNumber: '',
  sourceDocument: '',
  entryType: 'Standard',
  status: 'Draft',
  totalDebit: 0,
  totalCredit: 0,
  isBalanced: true,
  difference: 0,
  createdBy: '',
  createdDate: '',
  journalLines: [],
  auditTrail: [],
};

export default function GLEntryViewPage() {
  const router = useRouter();
  const params = useParams();
  const entryId = params.id as string;

  const [entry, setEntry] = useState<GLEntry>(emptyGLEntry);
  const [activeTab, setActiveTab] = useState<'details' | 'lines' | 'audit'>('details');
  const [showReverseModal, setShowReverseModal] = useState(false);
  const [reversalReason, setReversalReason] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reversing, setReversing] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!entryId) {
      setIsLoading(false);
      return;
    }
    (async () => {
      try {
        const raw = await FinanceService.getJournalEntry(entryId);
        if (cancelled) return;
        const m: any = raw || {};
        const lines: JournalLine[] = journalLinesFromApi(m.lines, []);
        const split = splitJournalNotes(m.notes);
        const totalDebit = m.totalDebit != null
          ? Number(m.totalDebit)
          : lines.reduce((s, l) => s + (Number(l.debitAmount) || 0), 0);
        const totalCredit = m.totalCredit != null
          ? Number(m.totalCredit)
          : lines.reduce((s, l) => s + (Number(l.creditAmount) || 0), 0);
        const difference = totalDebit - totalCredit;
        const postVal = m.postedAt ?? m.postingDate ?? m.postedDate;
        setEntry((prev) => ({
          ...prev,
          ...(m.id != null ? { id: String(m.id) } : {}),
          entryNumber: String(m.journalNumber ?? ''),
          entryDate: String(m.journalDate ?? '').slice(0, 10),
          entryType: String(m.journalType ?? 'Standard'),
          ...(postVal != null ? { postingDate: String(postVal).split('T')[0] } : {}),
          ...(m.description != null ? { description: String(m.description) } : {}),
          ...(m.reference != null || m.referenceNumber != null
            ? { referenceNumber: String(m.reference ?? m.referenceNumber) }
            : {}),
          sourceDocument: split.sourceDocument || (m.sourceType ? String(m.sourceType) : ''),
          status: String(m.status ?? 'Draft'),
          totalDebit,
          totalCredit,
          difference,
          isBalanced: Math.abs(difference) < 0.01,
          ...(m.postedBy != null ? { postedBy: String(m.postedBy) } : {}),
          ...(m.submittedBy != null || m.createdBy != null
            ? { createdBy: String(m.submittedBy ?? m.createdBy) }
            : {}),
          notes: split.notes,
          ...(m.reversedBy != null ? { reversedBy: String(m.reversedBy) } : {}),
          journalLines: lines,
        }));
      } catch (err: any) {
        if (!cancelled) setLoadError(err?.message || 'Failed to load journal entry');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [entryId]);

  const statusConfig: Record<string, { color: string; icon: typeof Clock }> = {
    Draft: { color: 'bg-gray-100 text-gray-700 border-gray-300', icon: Clock },
    'Pending Approval': { color: 'bg-amber-100 text-amber-700 border-amber-300', icon: Clock },
    Approved: { color: 'bg-blue-100 text-blue-700 border-blue-300', icon: CheckCircle },
    Rejected: { color: 'bg-red-100 text-red-700 border-red-300', icon: AlertCircle },
    Posted: { color: 'bg-green-100 text-green-700 border-green-300', icon: CheckCircle },
    Reversed: { color: 'bg-red-100 text-red-700 border-red-300', icon: RotateCcw },
  };

  const entryTypeConfig: Record<string, { color: string; icon: typeof Clock }> = {
    Standard: { color: 'bg-blue-100 text-blue-700', icon: Edit },
    Adjusting: { color: 'bg-orange-100 text-orange-700', icon: TrendingUp },
    Accrual: { color: 'bg-purple-100 text-purple-700', icon: Activity },
    Closing: { color: 'bg-red-100 text-red-700', icon: Archive },
    Reversing: { color: 'bg-pink-100 text-pink-700', icon: RotateCcw },
    Recurring: { color: 'bg-green-100 text-green-700', icon: FileCheck },
  };
  const statusStyle = statusConfig[entry.status] ?? statusConfig.Draft;
  const typeStyle = entryTypeConfig[entry.entryType] ?? entryTypeConfig.Standard;

  const [busy, setBusy] = useState(false);
  /** Workflow step on the entry, then reload its status. */
  const runStep = async (label: string, step: () => Promise<unknown>) => {
    setBusy(true);
    setActionMessage(null);
    try {
      await step();
      const fresh: any = await FinanceService.getJournalEntry(entryId);
      setEntry((prev) => ({ ...prev, status: String(fresh?.status ?? prev.status) }));
      setActionMessage({ type: 'success', text: `${label} done.` });
    } catch (err) {
      setActionMessage({ type: 'error', text: err instanceof Error ? err.message : `${label} failed.` });
    } finally {
      setBusy(false);
    }
  };
  const handleReject = () => {
    const reason = window.prompt('Reason for rejecting this entry?')?.trim();
    if (reason) runStep('Reject', () => JournalService.rejectJournalEntry(entryId, reason));
  };

  const handleReverseEntry = async () => {
    if (!reversalReason.trim()) {
      setActionMessage({ type: 'error', text: 'Please provide a reason for reversal.' });
      return;
    }
    setReversing(true);
    setActionMessage(null);
    try {
      await JournalService.reverseJournalEntry(entryId, new Date(), reversalReason.trim());
      setEntry((prev) => ({ ...prev, status: 'Reversed' }));
      setShowReverseModal(false);
      setReversalReason('');
      setActionMessage({ type: 'success', text: 'Entry reversed successfully.' });
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to reverse entry.',
      });
    } finally {
      setReversing(false);
    }
  };

  const handleExport = (format: 'pdf' | 'excel') => {
    // PDF: the browser's print dialog saves the report as PDF.
    if (format === 'pdf') return printCurrentView();
    exportToCsv(`journal-entry-${entryId}`, entry.journalLines as unknown as Record<string, unknown>[]);
  };

  const handlePrint = () => {
    printCurrentView();
  };

  const handleEmail = () => {
    // Open the user's mail client with the entry reference pre-filled.
    const subject = encodeURIComponent(`Journal Entry ${entry.entryNumber}`);
    const body = encodeURIComponent(
      `Journal Entry: ${entry.entryNumber}\nDescription: ${entry.description}\nStatus: ${entry.status}`,
    );
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };

  const StatusIcon = statusStyle.icon;
  const TypeIcon = typeStyle.icon;

  return (
    <div className="w-full h-full px-3 py-2">
      {isLoading && (
        <div className="mb-3 bg-blue-50 border border-blue-200 rounded-lg p-2 text-sm text-blue-700">
          Loading…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-3 bg-red-50 border border-red-200 rounded-lg p-2 text-sm text-red-700 flex items-center">
          <AlertCircle className="h-4 w-4 mr-1" />
          {loadError}
        </div>
      )}
      {actionMessage && (
        <div
          className={`mb-3 flex items-center rounded-lg border p-2 text-sm ${
            actionMessage.type === 'success'
              ? 'border-green-200 bg-green-50 text-green-700'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {actionMessage.type === 'success' ? (
            <CheckCircle className="h-4 w-4 mr-1" />
          ) : (
            <AlertCircle className="h-4 w-4 mr-1" />
          )}
          {actionMessage.text}
        </div>
      )}
      {/* Header */}
      <div className="mb-3">
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-start space-x-4">
            <button
              onClick={() => router.back()}
              className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <ArrowLeft className="h-5 w-5 text-gray-600" />
            </button>
            <div>
              <div className="flex items-center space-x-3 mb-2">
                <h1 className="text-3xl font-bold text-gray-900">{entry.entryNumber}</h1>
                <span className={`px-3 py-1 text-xs font-semibold rounded-full border ${statusStyle.color}`}>
                  <StatusIcon className="h-3 w-3 inline mr-1" />
                  {entry.status}
                </span>
                <span className={`px-3 py-1 text-xs font-semibold rounded-full ${typeStyle.color}`}>
                  <TypeIcon className="h-3 w-3 inline mr-1" />
                  {entry.entryType}
                </span>
              </div>
              <p className="text-gray-600">{entry.description}</p>
              <div className="flex items-center space-x-4 mt-2 text-sm text-gray-500">
                <span className="flex items-center">
                  <Calendar className="h-4 w-4 mr-1" />
                  Entry Date: {entry.entryDate}
                </span>
                <span className="flex items-center">
                  <FileText className="h-4 w-4 mr-1" />
                  Ref: {entry.referenceNumber}
                </span>
                <span className="flex items-center">
                  <User className="h-4 w-4 mr-1" />
                  Created by: {entry.createdBy}
                </span>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center space-x-2">
            {(entry.status === 'Draft' || entry.status === 'Rejected') && (
              <button
                onClick={() => runStep('Submit for approval', () => FinanceService.submitJournalEntry(entryId))}
                disabled={busy}
                className="flex items-center space-x-2 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition-colors disabled:opacity-50"
              >
                <ChevronRight className="h-4 w-4" />
                <span>Submit for approval</span>
              </button>
            )}
            {entry.status === 'Pending Approval' && (
              <>
                <button
                  onClick={() => runStep('Approve', () => JournalService.approveJournalEntry(entryId))}
                  disabled={busy}
                  className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
                >
                  <CheckCircle className="h-4 w-4" />
                  <span>Approve</span>
                </button>
                <button
                  onClick={handleReject}
                  disabled={busy}
                  className="flex items-center space-x-2 px-4 py-2 border border-red-300 text-red-700 rounded-lg hover:bg-red-50 transition-colors disabled:opacity-50"
                >
                  <AlertCircle className="h-4 w-4" />
                  <span>Reject</span>
                </button>
              </>
            )}
            {entry.status === 'Approved' && (
              <button
                onClick={() => runStep('Post to ledger', () => JournalService.postJournalEntry(entryId))}
                disabled={busy}
                className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
              >
                <BookOpen className="h-4 w-4" />
                <span>Post to ledger</span>
              </button>
            )}
            {(entry.status === 'Draft' || entry.status === 'Rejected') && (
              <button
                onClick={() => router.push(`/finance/accounting/edit/${entryId}`)}
                className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Edit className="h-4 w-4" />
                <span>Edit</span>
              </button>
            )}
            {entry.status === 'Posted' && (
              <button
                onClick={() => setShowReverseModal(true)}
                className="flex items-center space-x-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Reverse Entry</span>
              </button>
            )}
            <button
              onClick={handlePrint}
              className="flex items-center space-x-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <Printer className="h-4 w-4" />
              <span>Print</span>
            </button>
            <button
              onClick={handleEmail}
              className="flex items-center space-x-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <Mail className="h-4 w-4" />
              <span>Email</span>
            </button>
            <div className="relative group">
              <button onClick={() => handleExport('excel')} className="flex items-center space-x-2 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                <Download className="h-4 w-4" />
                <span>Export</span>
              </button>
              <div className="absolute right-0 mt-2 w-48 bg-white border border-gray-200 rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
                <button
                  onClick={() => handleExport('pdf')}
                  className="w-full px-4 py-2 text-left hover:bg-gray-50 rounded-t-lg"
                >
                  Export as PDF
                </button>
                <button
                  onClick={() => handleExport('excel')}
                  className="w-full px-4 py-2 text-left hover:bg-gray-50 rounded-b-lg"
                >
                  Export as CSV
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Balance Check Alert */}
        {entry.isBalanced ? (
          <div className="bg-green-50 border border-green-200 rounded-lg p-3 flex items-start space-x-3">
            <CheckCircle className="h-5 w-5 text-green-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-green-900">Entry Balanced</h3>
              <p className="text-sm text-green-700 mt-1">
                Total Debits (₹{(entry.totalDebit ?? 0).toLocaleString()}) = Total Credits (₹{(entry.totalCredit ?? 0).toLocaleString()})
              </p>
            </div>
          </div>
        ) : (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start space-x-3">
            <AlertCircle className="h-5 w-5 text-red-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-red-900">Entry Not Balanced</h3>
              <p className="text-sm text-red-700 mt-1">
                Difference: ₹{Math.abs(entry.difference).toLocaleString()} ({entry.difference > 0 ? 'Debit' : 'Credit'} excess)
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 mb-3">
        <nav className="flex space-x-8">
          <button
            onClick={() => setActiveTab('details')}
            className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors ${activeTab === 'details'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
          >
            <Info className="h-4 w-4 inline mr-2" />
            Entry Details
          </button>
          <button
            onClick={() => setActiveTab('lines')}
            className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors ${activeTab === 'lines'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
          >
            <BookOpen className="h-4 w-4 inline mr-2" />
            Journal Lines ({(entry.journalLines ?? []).length})
          </button>
          <button
            onClick={() => setActiveTab('audit')}
            className={`py-3 px-1 border-b-2 font-medium text-sm transition-colors ${activeTab === 'audit'
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
          >
            <Shield className="h-4 w-4 inline mr-2" />
            Audit Trail ({(entry.auditTrail ?? []).length})
          </button>
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'details' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Entry Information */}
          <div className="bg-white border border-gray-200 rounded-lg p-3">
            <h2 className="text-lg font-semibold text-gray-900 mb-2 flex items-center">
              <FileText className="h-5 w-5 mr-2 text-blue-600" />
              Entry Information
            </h2>
            <div className="space-y-3">
              <div className="flex justify-between py-2 border-b border-gray-100">
                <span className="text-sm text-gray-600">Entry Number:</span>
                <span className="text-sm font-semibold text-gray-900">{entry.entryNumber}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-100">
                <span className="text-sm text-gray-600">Entry Type:</span>
                <span className={`px-2 py-1 text-xs font-semibold rounded ${typeStyle.color}`}>
                  {entry.entryType}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-100">
                <span className="text-sm text-gray-600">Status:</span>
                <span className={`px-2 py-1 text-xs font-semibold rounded border ${statusStyle.color}`}>
                  {entry.status}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-100">
                <span className="text-sm text-gray-600">Entry Date:</span>
                <span className="text-sm font-medium text-gray-900">{entry.entryDate}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-100">
                <span className="text-sm text-gray-600">Posting Date:</span>
                <span className="text-sm font-medium text-gray-900">{entry.postingDate}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-100">
                <span className="text-sm text-gray-600">Reference Number:</span>
                <span className="text-sm font-medium text-blue-600">{entry.referenceNumber}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-100">
                <span className="text-sm text-gray-600">Source Document:</span>
                <span className="text-sm font-medium text-gray-900">{entry.sourceDocument}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-100">
                <span className="text-sm text-gray-600">Description:</span>
                <span className="text-sm font-medium text-gray-900 text-right">{entry.description}</span>
              </div>
            </div>
          </div>

          {/* Amounts Summary */}
          <div className="bg-white border border-gray-200 rounded-lg p-3">
            <h2 className="text-lg font-semibold text-gray-900 mb-2 flex items-center">
              <DollarSign className="h-5 w-5 mr-2 text-green-600" />
              Amounts Summary
            </h2>
            <div className="space-y-2">
              <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-3 border border-orange-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-orange-600">Total Debits</p>
                    <p className="text-2xl font-bold text-orange-900 mt-1">₹{(entry.totalDebit ?? 0).toLocaleString()}</p>
                  </div>
                  <ArrowUpCircle className="h-10 w-10 text-orange-600" />
                </div>
              </div>

              <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-3 border border-green-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-green-600">Total Credits</p>
                    <p className="text-2xl font-bold text-green-900 mt-1">₹{(entry.totalCredit ?? 0).toLocaleString()}</p>
                  </div>
                  <ArrowDownCircle className="h-10 w-10 text-green-600" />
                </div>
              </div>

              <div className={`bg-gradient-to-br rounded-lg p-3 border ${entry.isBalanced
                  ? 'from-blue-50 to-blue-100 border-blue-200'
                  : 'from-red-50 to-red-100 border-red-200'
                }`}>
                <div className="flex items-center justify-between">
                  <div>
                    <p className={`text-sm font-medium ${entry.isBalanced ? 'text-blue-600' : 'text-red-600'}`}>
                      Difference
                    </p>
                    <p className={`text-2xl font-bold mt-1 ${entry.isBalanced ? 'text-blue-900' : 'text-red-900'}`}>
                      ₹{Math.abs(entry.difference).toLocaleString()}
                    </p>
                    <p className={`text-xs mt-1 ${entry.isBalanced ? 'text-blue-600' : 'text-red-600'}`}>
                      {entry.isBalanced ? 'Balanced ✓' : 'Not Balanced'}
                    </p>
                  </div>
                  {entry.isBalanced ? (
                    <CheckCircle className="h-10 w-10 text-blue-600" />
                  ) : (
                    <AlertCircle className="h-10 w-10 text-red-600" />
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* User Information */}
          <div className="bg-white border border-gray-200 rounded-lg p-3">
            <h2 className="text-lg font-semibold text-gray-900 mb-2 flex items-center">
              <User className="h-5 w-5 mr-2 text-purple-600" />
              User Information
            </h2>
            <div className="space-y-3">
              <div className="flex justify-between py-2 border-b border-gray-100">
                <span className="text-sm text-gray-600">Created By:</span>
                <span className="text-sm font-medium text-gray-900">{entry.createdBy}</span>
              </div>
              <div className="flex justify-between py-2 border-b border-gray-100">
                <span className="text-sm text-gray-600">Created Date:</span>
                <span className="text-sm font-medium text-gray-900">{entry.createdDate}</span>
              </div>
              {entry.postedBy && (
                <>
                  <div className="flex justify-between py-2 border-b border-gray-100">
                    <span className="text-sm text-gray-600">Posted By:</span>
                    <span className="text-sm font-medium text-gray-900">{entry.postedBy}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-gray-100">
                    <span className="text-sm text-gray-600">Posted Date:</span>
                    <span className="text-sm font-medium text-gray-900">{entry.postedDate}</span>
                  </div>
                </>
              )}
              {entry.approvalStatus && (
                <>
                  <div className="flex justify-between py-2 border-b border-gray-100">
                    <span className="text-sm text-gray-600">Approval Status:</span>
                    <span className={`px-2 py-1 text-xs font-semibold rounded ${entry.approvalStatus === 'Approved' ? 'bg-green-100 text-green-700' :
                        entry.approvalStatus === 'Rejected' ? 'bg-red-100 text-red-700' :
                          'bg-yellow-100 text-yellow-700'
                      }`}>
                      {entry.approvalStatus}
                    </span>
                  </div>
                  {entry.approvedBy && (
                    <>
                      <div className="flex justify-between py-2 border-b border-gray-100">
                        <span className="text-sm text-gray-600">Approved By:</span>
                        <span className="text-sm font-medium text-gray-900">{entry.approvedBy}</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-gray-100">
                        <span className="text-sm text-gray-600">Approved Date:</span>
                        <span className="text-sm font-medium text-gray-900">{entry.approvedDate}</span>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Notes */}
          {entry.notes && (
            <div className="bg-white border border-gray-200 rounded-lg p-3">
              <h2 className="text-lg font-semibold text-gray-900 mb-2 flex items-center">
                <FileText className="h-5 w-5 mr-2 text-indigo-600" />
                Notes
              </h2>
              <p className="text-sm text-gray-700 whitespace-pre-wrap">{entry.notes}</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'lines' && (
        <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Line #</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Account</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Description</th>
                  <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">Debit (₹)</th>
                  <th className="px-3 py-2 text-right text-xs font-medium text-gray-500 uppercase">Credit (₹)</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Cost Center</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase">Dimensions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {(entry.journalLines ?? []).map((line) => (
                  <tr key={line.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center justify-center h-8 w-8 rounded-full bg-blue-100 text-blue-700 font-semibold text-sm">
                        {line.lineNumber}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-mono font-semibold text-blue-600">{line.accountCode}</div>
                      <div className="text-sm text-gray-700">{line.accountName}</div>
                    </td>
                    <td className="px-3 py-2">
                      <div className="text-sm text-gray-900">{line.description}</div>
                    </td>
                    <td className="px-3 py-2 text-right">
                      {line.debitAmount > 0 ? (
                        <span className="font-bold text-orange-700">
                          {(line.debitAmount ?? 0).toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {line.creditAmount > 0 ? (
                        <span className="font-bold text-green-700">
                          {(line.creditAmount ?? 0).toLocaleString()}
                        </span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      {line.costCenter ? (
                        <span className="text-sm text-gray-700">{line.costCenter}</span>
                      ) : (
                        <span className="text-gray-400">-</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <div className="space-y-1">
                        {line.dimension1 && (
                          <div className="text-xs text-gray-600">D1: {line.dimension1}</div>
                        )}
                        {line.dimension2 && (
                          <div className="text-xs text-gray-600">D2: {line.dimension2}</div>
                        )}
                        {!line.dimension1 && !line.dimension2 && (
                          <span className="text-gray-400">-</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="bg-gray-50 border-t-2 border-gray-300">
                <tr>
                  <td colSpan={3} className="px-3 py-2 text-right font-bold text-gray-900">
                    Totals:
                  </td>
                  <td className="px-3 py-2 text-right">
                    <span className="font-bold text-orange-700 text-lg">
                      ₹{(entry.totalDebit ?? 0).toLocaleString()}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <span className="font-bold text-green-700 text-lg">
                      ₹{(entry.totalCredit ?? 0).toLocaleString()}
                    </span>
                  </td>
                  <td colSpan={2} className="px-3 py-2">
                    {entry.isBalanced ? (
                      <span className="flex items-center text-sm text-green-700 font-semibold">
                        <CheckCircle className="h-4 w-4 mr-1" />
                        Balanced
                      </span>
                    ) : (
                      <span className="flex items-center text-sm text-red-700 font-semibold">
                        <AlertCircle className="h-4 w-4 mr-1" />
                        Difference: ₹{Math.abs(entry.difference).toLocaleString()}
                      </span>
                    )}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
          <div className="divide-y divide-gray-200">
            {(entry.auditTrail ?? []).map((audit, index) => (
              <div key={audit.id} className="p-6 hover:bg-gray-50 transition-colors">
                <div className="flex items-start space-x-4">
                  <div className="flex-shrink-0">
                    <div className="h-10 w-10 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-white font-bold">
                      {(audit.performedBy ?? '').charAt(0)}
                    </div>
                  </div>
                  <div className="flex-1">
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <h3 className="text-sm font-semibold text-gray-900">{audit.action}</h3>
                        <p className="text-sm text-gray-600 mt-1">{audit.details}</p>
                        <div className="flex items-center space-x-4 mt-2 text-xs text-gray-500">
                          <span className="flex items-center">
                            <User className="h-3 w-3 mr-1" />
                            {audit.performedBy}
                          </span>
                          <span className="flex items-center">
                            <Clock className="h-3 w-3 mr-1" />
                            {audit.timestamp}
                          </span>
                          <span className="flex items-center">
                            <Shield className="h-3 w-3 mr-1" />
                            {audit.ipAddress}
                          </span>
                        </div>
                      </div>
                      <span className="text-xs text-gray-400 ml-4">
                        #{index + 1}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Reverse Entry Modal */}
      {showReverseModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="p-6">
              <div className="flex items-center space-x-3 mb-2">
                <div className="h-12 w-12 rounded-full bg-red-100 flex items-center justify-center">
                  <RotateCcw className="h-6 w-6 text-red-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Reverse Entry</h2>
                  <p className="text-sm text-gray-600">Entry: {entry.entryNumber}</p>
                </div>
              </div>

              <div className="mb-3">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Reason for Reversal *
                </label>
                <textarea
                  value={reversalReason}
                  onChange={(e) => setReversalReason(e.target.value)}
                  rows={4}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
                  placeholder="Enter the reason for reversing this entry..."
                />
              </div>

              <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 mb-3">
                <p className="text-sm text-yellow-800">
                  <AlertCircle className="h-4 w-4 inline mr-1" />
                  This action will create a reversal entry and mark the original entry as reversed. This action cannot be undone.
                </p>
              </div>

              <div className="flex items-center space-x-3">
                <button
                  onClick={() => setShowReverseModal(false)}
                  className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleReverseEntry}
                  disabled={reversing}
                  className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {reversing ? 'Reversing...' : 'Confirm Reversal'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
