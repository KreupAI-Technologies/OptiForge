'use client';

import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Calendar,
  FileText,
  Search,
  AlertCircle,
  CheckCircle,
  Copy,
  Loader,
  List,
  Info,
  ArrowUpCircle,
  ArrowDownCircle,
  Zap,
  Clock,
} from 'lucide-react';
import { FinanceService } from '@/services/finance.service';
import { currencySign } from '@/lib/currency';
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';

// TypeScript Interfaces
interface JournalLine {
  id: string;
  lineNumber: number;
  accountCode: string;
  accountName: string;
  description: string;
  debitAmount: number;
  creditAmount: number;
  costCenter?: string;
  dimension1?: string;
  dimension2?: string;
}

interface Account {
  id: string;
  code: string;
  name: string;
  type: 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense';
  balance: number; currency?: string;
}

interface JournalTemplate {
  id: string;
  name: string;
  description: string;
  lines: Omit<JournalLine, 'id' | 'lineNumber'>[];
  icon: any;
}

const JOURNAL_TYPES = ['Standard', 'Adjusting', 'Accrual', 'Closing', 'Reversing'] as const;

export default function AddJournalEntryPage() {
  const router = useRouter();
  const [entryDate, setEntryDate] = useState(new Date().toISOString().split('T')[0]);
  const [entryType, setEntryType] = useState<(typeof JOURNAL_TYPES)[number]>(() => listStart('entry_type'));
  const [templates, setTemplates] = useState<JournalTemplate[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [sourceDocument, setSourceDocument] = useState('');
  const [notes, setNotes] = useState('');
  const [journalLines, setJournalLines] = useState<JournalLine[]>([
    {
      id: `JL-${Date.now()}-1`,
      lineNumber: 1,
      accountCode: '',
      accountName: '',
      description: '',
      debitAmount: 0,
      creditAmount: 0,
    },
    {
      id: `JL-${Date.now()}-2`,
      lineNumber: 2,
      accountCode: '',
      accountName: '',
      description: '',
      debitAmount: 0,
      creditAmount: 0,
    },
  ]);
  const [showAccountSearch, setShowAccountSearch] = useState<number | null>(null);
  const [accountSearchQuery, setAccountSearchQuery] = useState('');
  const [showTemplates, setShowTemplates] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingAsDraft, setSavingAsDraft] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const coa = await FinanceService.getChartOfAccounts();
        if (cancelled) return;
        setAccounts(
          (Array.isArray(coa) ? coa : [])
            .filter((a: any) => a.isActive !== false && a.allowPosting !== false)
            .map((a: any) => ({
            id: String(a.id ?? ''),
            code: String(a.code ?? ''),
            name: String(a.name ?? ''),
            type: a.type as Account['type'],
            balance: Number(a.balance ?? 0), currency: a.currency,
          })),
        );
      } catch (err: any) {
        if (!cancelled) setLoadError(err?.message || 'Failed to load accounts');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Saved journal templates (journals flagged as templates on the backend).
  useEffect(() => {
    if (!accounts.length) return;
    let cancelled = false;
    FinanceService.getJournalTemplates()
      .then((rows) => {
        if (cancelled) return;
        setTemplates(
          (rows || []).map((t: any) => ({
            id: String(t.id),
            name: String(t.templateName || t.description || t.journalNumber),
            description: String(t.description ?? ''),
            icon: FileText,
            lines: (t.lines || []).map((l: any) => {
              const acct = accounts.find((a) => a.id === l.accountId);
              return {
                accountCode: acct?.code ?? '',
                accountName: acct?.name ?? '',
                description: String(l.description ?? ''),
                debitAmount: Number(l.debitAmount ?? 0),
                creditAmount: Number(l.creditAmount ?? 0),
                costCenter: l.costCenter ?? undefined,
              };
            }),
          })),
        );
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [accounts]);

  // Calculate totals
  const totalDebit = journalLines.reduce((sum, line) => sum + (line.debitAmount || 0), 0);
  const totalCredit = journalLines.reduce((sum, line) => sum + (line.creditAmount || 0), 0);
  const difference = totalDebit - totalCredit;
  const isBalanced = Math.abs(difference) < 0.01;

  // Filter accounts based on search
  const filteredAccounts = accounts.filter(
    (account) =>
      (account.code ?? '').toLowerCase().includes(accountSearchQuery.toLowerCase()) ||
      (account.name ?? '').toLowerCase().includes(accountSearchQuery.toLowerCase())
  );

  const handleAddLine = () => {
    const newLine: JournalLine = {
      id: `JL-${Date.now()}`,
      lineNumber: journalLines.length + 1,
      accountCode: '',
      accountName: '',
      description: '',
      debitAmount: 0,
      creditAmount: 0,
    };
    setJournalLines([...journalLines, newLine]);
  };

  const handleRemoveLine = (lineId: string) => {
    if (journalLines.length <= 2) {
      setFormError('A journal entry must have at least 2 lines');
      return;
    }
    const updatedLines = journalLines
      .filter((line) => line.id !== lineId)
      .map((line, index) => ({ ...line, lineNumber: index + 1 }));
    setJournalLines(updatedLines);
  };

  const handleLineChange = (lineId: string, field: string, value: any) => {
    setJournalLines(
      journalLines.map((line) =>
        line.id === lineId ? { ...line, [field]: value } : line
      )
    );
  };

  const handleSelectAccount = (lineId: string, account: Account) => {
    setJournalLines(
      journalLines.map((line) =>
        line.id === lineId
          ? { ...line, accountCode: account.code, accountName: account.name }
          : line
      )
    );
    setShowAccountSearch(null);
    setAccountSearchQuery('');
  };

  const handleDebitChange = (lineId: string, value: string) => {
    const numValue = parseFloat(value) || 0;
    setJournalLines(
      journalLines.map((line) =>
        line.id === lineId ? { ...line, debitAmount: numValue, creditAmount: 0 } : line
      )
    );
  };

  const handleCreditChange = (lineId: string, value: string) => {
    const numValue = parseFloat(value) || 0;
    setJournalLines(
      journalLines.map((line) =>
        line.id === lineId ? { ...line, creditAmount: numValue, debitAmount: 0 } : line
      )
    );
  };

  const handleDuplicateLine = (lineId: string) => {
    const lineToDuplicate = journalLines.find((line) => line.id === lineId);
    if (lineToDuplicate) {
      const newLine: JournalLine = {
        ...lineToDuplicate,
        id: `JL-${Date.now()}`,
        lineNumber: journalLines.length + 1,
      };
      setJournalLines([...journalLines, newLine]);
    }
  };

  const handleLoadTemplate = (template: JournalTemplate) => {
    const newLines: JournalLine[] = (template.lines ?? []).map((line, index) => ({
      ...line,
      id: `JL-${Date.now()}-${index}`,
      lineNumber: index + 1,
    }));
    setJournalLines(newLines);
    setDescription(template.description);
    setShowTemplates(false);
    setNotice(`Template "${template.name}" loaded`);
  };

  /** Draft saves the journal; submit also sends it for approval (posting follows approval by someone else). */
  const handleSave = async (isDraft: boolean = false) => {
    setFormError(null);
    setNotice(null);
    if (!entryDate) return setFormError('Select an entry date');
    if (!description.trim()) return setFormError('Enter a description');
    if (journalLines.length < 2) return setFormError('A journal entry needs at least 2 lines');
    const missing = journalLines.filter((line) => !accounts.some((a) => a.code === line.accountCode));
    if (missing.length) return setFormError('Every line needs an account from the chart of accounts');
    if (journalLines.some((l) => (l.debitAmount > 0) === (l.creditAmount > 0))) {
      return setFormError('Each line needs either a debit or a credit amount');
    }
    if (!isBalanced) return setFormError('Entry is not balanced: total debits must equal total credits');

    if (isDraft) setSavingAsDraft(true);
    else setSaving(true);
    try {
      const periods = (await FinanceService.getFinancialPeriods()) as any[];
      const period = (periods || []).find(
        (p: any) =>
          String(p.status).toLowerCase() === 'open' &&
          String(p.startDate).slice(0, 10) <= entryDate &&
          entryDate <= String(p.endDate).slice(0, 10),
      );
      if (!period) {
        throw new Error(`No open accounting period covers ${entryDate}`);
      }
      const created = await FinanceService.createJournalEntry({
        journalType: entryType,
        periodId: period.id,
        journalDate: entryDate,
        postingDate: entryDate,
        description: description.trim(),
        referenceNumber: referenceNumber || undefined,
        notes: [notes, sourceDocument ? `Source document: ${sourceDocument}` : ''].filter(Boolean).join('\n') || undefined,
        lines: journalLines.map((line, index) => ({
          lineNumber: index + 1,
          accountId: accounts.find((a) => a.code === line.accountCode)!.id,
          description: line.description || description.trim(),
          debitAmount: Number(line.debitAmount) || 0,
          creditAmount: Number(line.creditAmount) || 0,
          costCenter: line.costCenter || undefined,
        })),
      });
      if (!isDraft) await FinanceService.submitJournalEntry(created.id);
      router.push(`/finance/accounting/view/${created.id}`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save entry');
    } finally {
      setSaving(false);
      setSavingAsDraft(false);
    }
  };

  const handleCancel = () => {
    if (confirm('Are you sure you want to cancel? All unsaved changes will be lost.')) {
      router.push('/finance/accounting');
    }
  };

  /** Put the difference on a new line in the opposite column; the user picks its account. */
  const handleAutoBalance = () => {
    setFormError(null);
    if (isBalanced) {
      setNotice('Entry is already balanced');
      return;
    }
    const amount = Math.round(Math.abs(difference) * 100) / 100;
    setJournalLines([
      ...journalLines,
      {
        id: `JL-${Date.now()}`,
        lineNumber: journalLines.length + 1,
        accountCode: '',
        accountName: '',
        description: 'Balancing line',
        debitAmount: difference < 0 ? amount : 0,
        creditAmount: difference > 0 ? amount : 0,
      },
    ]);
    setNotice(`Added a ${difference > 0 ? 'credit' : 'debit'} line of ${amount.toFixed(2)}; choose its account`);
  };

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 bg-blue-50 border border-blue-200 rounded-lg p-2 text-sm text-blue-700">
          Loading…
        </div>
      )}
      {formError && (
        <div className="mb-2 bg-red-50 border border-red-200 rounded-lg p-2 text-sm text-red-700 flex items-center">
          <AlertCircle className="h-4 w-4 mr-1" />
          {formError}
        </div>
      )}
      {notice && !formError && (
        <div className="mb-2 bg-green-50 border border-green-200 rounded-lg p-2 text-sm text-green-700">{notice}</div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 bg-red-50 border border-red-200 rounded-lg p-2 text-sm text-red-700 flex items-center">
          <AlertCircle className="h-4 w-4 mr-1" />
          {loadError}
        </div>
      )}
      {/* Header */}
      <div className="mb-2">
        <div className="flex items-start justify-between mb-2">
          <div className="flex items-start space-x-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.back()}
            >
              <ArrowLeft />
            </Button>
            <div>
              <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-3">
                <span>Create Journal Entry</span>
              </h1>
              <p className="text-gray-600 mt-1">Add a new journal entry with double-entry bookkeeping</p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              onClick={() => setShowTemplates(!showTemplates)}
            >
              <List />
              <span>Templates</span>
            </Button>
            <Button
              variant="outline"
              onClick={handleCancel}
            >
              <ArrowLeft />
              <span>Cancel</span>
            </Button>
            <Button
              variant="outline"
              onClick={() => handleSave(true)}
              disabled={savingAsDraft || !isBalanced}
            >
              {savingAsDraft ? (
                <Loader className="h-4 w-4 animate-spin" />
              ) : (
                <Clock className="h-4 w-4" />
              )}
              <span>{savingAsDraft ? 'Saving...' : 'Save as Draft'}</span>
            </Button>
            <Button
              onClick={() => handleSave(false)}
              disabled={!isBalanced || saving}
            >
              {saving ? (
                <Loader className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle className="h-4 w-4" />
              )}
              <span>{saving ? 'Submitting...' : 'Submit for Approval'}</span>
            </Button>
          </div>
        </div>

        {/* Balance Status */}
        {isBalanced ? (
          <div className="bg-green-50 border border-green-200 rounded-lg p-3 flex items-start space-x-3">
            <CheckCircle className="h-4 w-4 text-green-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-green-900">Entry Balanced</h3>
              <p className="text-sm text-green-700 mt-1">
                Total Debits ({currencySign()}{totalDebit.toLocaleString()}) = Total Credits ({currencySign()}{totalCredit.toLocaleString()})
              </p>
            </div>
          </div>
        ) : (
          <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start space-x-3">
            <AlertCircle className="h-4 w-4 text-red-600 flex-shrink-0 mt-0.5" />
            <div className="flex-1 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-red-900">Entry Not Balanced</h3>
                <p className="text-sm text-red-700 mt-1">
                  Difference: {currencySign()}{Math.abs(difference).toLocaleString()} ({difference > 0 ? 'Debit' : 'Credit'} excess)
                </p>
              </div>
              <Button
                variant="destructive"
                onClick={handleAutoBalance}
              >
                <Zap />
                <span>Auto Balance</span>
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Templates Modal */}
      {showTemplates && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg w-full max-w-5xl mx-3 max-h-[90vh] overflow-hidden">
            <div className="p-3 border-b border-gray-200">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-gray-900 flex items-center">
                  Journal Entry Templates
                </h2>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setShowTemplates(false)}
                >
                  <ArrowLeft />
                </Button>
              </div>
            </div>

            <div className="p-3 overflow-y-auto max-h-[calc(90vh-120px)]">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {templates.length === 0 && (
                  <p className="text-sm text-gray-500">No saved templates. Journals saved as templates appear here.</p>
                )}
                {templates.map((template) => {
                  const IconComponent = template.icon;
                  return (
                    <div
                      key={template.id}
                      className="border border-gray-200 rounded-lg p-3 hover:border-blue-500 cursor-pointer"
                      onClick={() => handleLoadTemplate(template)}
                    >
                      <div className="flex items-start space-x-3">
                        <div className="h-12 w-12 bg-blue-100 rounded-lg flex items-center justify-center flex-shrink-0">
                          <IconComponent className="h-6 w-6 text-blue-600" />
                        </div>
                        <div className="flex-1">
                          <h3 className="font-semibold text-gray-900 mb-1">{template.name}</h3>
                          <p className="text-sm text-gray-600 mb-2">{template.description}</p>
                          <div className="space-y-1">
                            {(template.lines ?? []).map((line, index) => (
                              <div key={index} className="text-xs text-gray-500 flex items-center space-x-2">
                                <span className="font-mono">{line.accountCode}</span>
                                <span>•</span>
                                <span>{line.accountName}</span>
                              </div>
                            ))}
                          </div>
                          <div className="mt-3 flex items-center text-blue-600 text-sm font-semibold">
                            <FileText className="h-4 w-4 mr-1" />
                            <span>Click to use this template</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Entry Details Form */}
      <div className="bg-white border border-gray-200 rounded-lg p-3 mb-3">
        <h2 className="text-base font-semibold text-gray-900 mb-2 flex items-center">
          Entry Details
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Entry Date *
            </label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="date"
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Entry Type *
            </label>
            <ListSelect list="entry_type"
              value={entryType}
              onChange={(e) => setEntryType(e.target.value as any)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm" />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Reference Number
            </label>
            <input
              type="text"
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="INV-2025-001"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Source Document
            </label>
            <input
              type="text"
              value={sourceDocument}
              onChange={(e) => setSourceDocument(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="Sales Invoice"
            />
          </div>

          <div className="md:col-span-2">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Description *
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              placeholder="Enter description"
            />
          </div>
        </div>

        <div className="mt-3">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Notes
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
            placeholder="Additional notes..."
          />
        </div>
      </div>

      {/* Journal Lines */}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden mb-2">
        <div className="p-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-gray-900 flex items-center">
            Journal Lines ({journalLines.length})
          </h2>
          <Button
            onClick={handleAddLine}
          >
            <Plus />
            <span>Add Line</span>
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="of-table">
            <thead>
              <tr>
                <th className="w-16">#</th>
                <th style={{ minWidth: '250px' }}>Account *</th>
                <th style={{ minWidth: '200px' }}>Description</th>
                <th className="text-right" style={{ minWidth: '150px' }}>Debit ({currencySign()})</th>
                <th className="text-right" style={{ minWidth: '150px' }}>Credit ({currencySign()})</th>
                <th style={{ minWidth: '120px' }}>Cost Center</th>
                <th className="text-center w-24">Actions</th>
              </tr>
            </thead>
            <tbody>
              {journalLines.map((line, index) => (
                <tr key={line.id}>
                  <td>
                    <span className="inline-flex items-center justify-center h-8 w-8 rounded-full bg-blue-100 text-blue-700 font-semibold">
                      {line.lineNumber}
                    </span>
                  </td>
                  <td>
                    <div className="relative">
                      <button
                        onClick={() => setShowAccountSearch(showAccountSearch === index ? null : index)}
                        className="w-full text-left px-3 py-2 border border-gray-300 rounded-lg hover:border-blue-500"
                      >
                        {line.accountCode ? (
                          <div>
                            <div className="font-mono font-semibold text-blue-600">{line.accountCode}</div>
                            <div className="text-gray-600">{line.accountName}</div>
                          </div>
                        ) : (
                          <div className="text-gray-400">Select account...</div>
                        )}
                      </button>

                      {showAccountSearch === index && (
                        <div className="absolute z-10 mt-1 w-full bg-white border border-gray-300 rounded-lg shadow-xl">
                          <div className="p-2">
                            <div className="relative">
                              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                              <input
                                type="text"
                                value={accountSearchQuery}
                                onChange={(e) => setAccountSearchQuery(e.target.value)}
                                placeholder="Search accounts..."
                                className="h-8 w-full pl-9 rounded border border-gray-300 px-2 text-sm"
                                autoFocus
                              />
                            </div>
                          </div>
                          <div className="max-h-60 overflow-y-auto">
                            {filteredAccounts.map((account) => (
                              <button
                                key={account.code}
                                onClick={() => handleSelectAccount(line.id, account)}
                                className="w-full text-left px-4 py-2 hover:bg-blue-50 transition-colors"
                              >
                                <div className="font-mono font-semibold text-blue-600">{account.code}</div>
                                <div className="text-gray-700">{account.name}</div>
                                <div className="text-xs text-gray-500">{account.type} • Balance: {currencySign(account.currency)}{(account.balance ?? 0).toLocaleString()}</div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </td>
                  <td>
                    <input
                      type="text"
                      value={line.description}
                      onChange={(e) => handleLineChange(line.id, 'description', e.target.value)}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="Line description"
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      value={line.debitAmount || ''}
                      onChange={(e) => handleDebitChange(line.id, e.target.value)}
                      disabled={line.creditAmount > 0}
                      className="h-8 w-full text-right disabled:bg-gray-50 disabled:text-gray-400 rounded border border-gray-300 px-2 text-sm"
                      placeholder="0.00"
                      step="0.01"
                      min="0"
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      value={line.creditAmount || ''}
                      onChange={(e) => handleCreditChange(line.id, e.target.value)}
                      disabled={line.debitAmount > 0}
                      className="h-8 w-full text-right disabled:bg-gray-50 disabled:text-gray-400 rounded border border-gray-300 px-2 text-sm"
                      placeholder="0.00"
                      step="0.01"
                      min="0"
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      value={line.costCenter || ''}
                      onChange={(e) => handleLineChange(line.id, 'costCenter', e.target.value)}
                      className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                      placeholder="CC-001"
                    />
                  </td>
                  <td>
                    <div className="flex items-center justify-center space-x-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDuplicateLine(line.id)}
                        className="h-7 w-7"
                      >
                        <Copy />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleRemoveLine(line.id)}
                        disabled={journalLines.length <= 2}
                        className="text-red-700 h-7 w-7"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-gray-50 border-t-2 border-gray-300">
              <tr>
                <td colSpan={3} className="text-right font-semibold text-gray-900">
                  Totals:
                </td>
                <td className="text-right">
                  <div className="flex items-center justify-end space-x-2">
                    <ArrowUpCircle className="h-4 w-4 text-orange-600" />
                    <span className="font-semibold text-orange-700 text-base">
                      {currencySign()}{totalDebit.toLocaleString()}
                    </span>
                  </div>
                </td>
                <td className="text-right">
                  <div className="flex items-center justify-end space-x-2">
                    <ArrowDownCircle className="h-4 w-4 text-green-600" />
                    <span className="font-semibold text-green-700 text-base">
                      {currencySign()}{totalCredit.toLocaleString()}
                    </span>
                  </div>
                </td>
                <td colSpan={2}>
                  {isBalanced ? (
                    <div className="flex items-center justify-center">
                      <CheckCircle className="h-4 w-4 text-green-600 mr-2" />
                      <span className="text-green-700 font-semibold">Balanced</span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center">
                      <AlertCircle className="h-4 w-4 text-red-600 mr-2" />
                      <span className="text-red-700 font-semibold">
                        Diff: {currencySign()}{Math.abs(difference).toLocaleString()}
                      </span>
                    </div>
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Info Box */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-start space-x-3">
        <Info className="h-4 w-4 text-blue-600 flex-shrink-0 mt-0.5" />
        <div className="text-sm text-blue-800">
          <p className="font-semibold mb-1">Important Notes:</p>
          <ul className="list-disc list-inside space-y-1">
            <li>Each journal line must have either a debit or credit amount (not both)</li>
            <li>Total debits must equal total credits for posting (can save as draft if unbalanced)</li>
            <li>At least 2 journal lines are required</li>
            <li>All lines must have an account selected</li>
            <li>Use templates to quickly create common journal entries</li>
            <li>Auto-balance feature will adjust the last line to balance the entry</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
