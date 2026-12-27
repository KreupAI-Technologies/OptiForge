'use client';

export const dynamic = 'force-dynamic';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Calendar,
  Download,
  Printer,
  Search,
  Filter,
  BarChart3,
  ArrowUpCircle,
  ArrowDownCircle,
  Eye,
  TrendingUp,
  Banknote,
  RefreshCw,
  Info,
  CheckCircle,
} from 'lucide-react';
import { exportToCsv, printCurrentView } from '@/lib/export';
import { FinanceService } from '@/services/finance.service';
import { monthRange } from '@/lib/local-day';
import { lookup } from '@/lib/lookup';
import { compactMoney, currencySign } from '@/lib/currency';

// TypeScript Interfaces
interface LedgerTransaction {
  id: string;
  date: string;
  entryNumber: string;
  /** The journal this line was posted from; none for other vouchers. */
  journalId: string | null;
  description: string;
  referenceNumber: string;
  transactionType: 'Manual' | 'System' | 'Adjustment' | 'Closing' | 'Opening' | 'Reversal';
  debitAmount: number;
  creditAmount: number;
  balance: number;
  balanceType: 'Dr' | 'Cr';
}

interface Account {
  id: string;
  code: string;
  name: string;
  type: 'Asset' | 'Liability' | 'Equity' | 'Income' | 'Expense';
  openingBalance: number;
  openingBalanceType: 'Dr' | 'Cr'; currency?: string;
}

interface MonthBreakdown {
  month: string;
  openingBalance: number;
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  balanceType: 'Dr' | 'Cr';
  transactionCount: number;
}

const EMPTY_ACCOUNT: Account = {
  id: '',
  code: '',
  name: '',
  type: 'Asset',
  openingBalance: 0,
  openingBalanceType: 'Dr',
};

// Map a finance.service AccountType to this page's narrow type union
const mapAccountType = (t: string): Account['type'] => {
  switch (String(t).toUpperCase()) {
    case 'ASSET': return 'Asset';
    case 'LIABILITY': return 'Liability';
    case 'EQUITY': return 'Equity';
    case 'REVENUE':
    case 'INCOME': return 'Income';
    case 'EXPENSE': return 'Expense';
    default: return 'Asset';
  }
};

const mapTransactionType = (raw: any): LedgerTransaction['transactionType'] => {
  const v = String(raw || '').toLowerCase();
  if (v.includes('system') || v.includes('auto')) return 'System';
  if (v.includes('adjust')) return 'Adjustment';
  if (v.includes('closing')) return 'Closing';
  if (v.includes('opening')) return 'Opening';
  if (v.includes('reversal') || v.includes('reversing')) return 'Reversal';
  return 'Manual';
};

export default function LedgerReportPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<string>('');
  const [dateFrom, setDateFrom] = useState(() => monthRange().from);
  const [dateTo, setDateTo] = useState(() => monthRange().to);
  const [transactionTypeFilter, setTransactionTypeFilter] = useState<string>('all');
  const [transactions, setTransactions] = useState<LedgerTransaction[]>([]);
  const [monthBreakdown, setMonthBreakdown] = useState<MonthBreakdown[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMonthBreakdown, setShowMonthBreakdown] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Load chart of accounts for the dropdown
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const accts = await FinanceService.getChartOfAccounts();
        if (cancelled) return;
        const mapped: Account[] = (Array.isArray(accts) ? accts : []).map((a) => ({
          id: a.id,
          code: a.code,
          name: a.name,
          type: mapAccountType(a.type),
          openingBalance: Number(a.balance) || 0,
          openingBalanceType: Number(a.balance) >= 0 ? 'Dr' : 'Cr', currency: a.currency,
        }));
        setAccounts(mapped);
        // Honour URL param (by code) if present, otherwise default to first
        const accountParam = searchParams.get('account');
        const byParam = accountParam
          ? mapped.find((a) => a.code === accountParam || a.id === accountParam)
          : undefined;
        if (byParam) setSelectedAccount(byParam.id);
        else if (mapped.length > 0) setSelectedAccount((prev) => prev || mapped[0].id);
      } catch {
        if (!cancelled) setAccounts([]);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Get selected account details
  const account = accounts.find((a) => a.id === selectedAccount) || EMPTY_ACCOUNT;

  // Load ledger transactions whenever account / dates / refresh change
  useEffect(() => {
    if (!selectedAccount) {
      setTransactions([]);
      setMonthBreakdown([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const report = await FinanceService.getGeneralLedgerReport({
          accountId: selectedAccount,
          startDate: dateFrom,
          endDate: dateTo,
        });
        if (cancelled) return;

        const rawRows: any[] = Array.isArray(report)
          ? report
          : Array.isArray(report?.entries)
            ? report.entries
            : Array.isArray(report?.transactions)
              ? report.transactions
              : Array.isArray(report?.data)
                ? report.data
                : [];

        const rows: LedgerTransaction[] = rawRows.map((r: any, i: number) => {
          const balance = Number(r.balance ?? r.runningBalance ?? 0) || 0;
          return {
            id: String(r.id ?? r.entryId ?? `L-${i}`),
            date: String(r.date ?? r.entryDate ?? r.transactionDate ?? ''),
            entryNumber: String(r.entryNumber ?? r.voucherNumber ?? r.reference ?? ''),
            journalId: r.journalEntryId ?? null,
            description: String(r.description ?? r.narration ?? ''),
            referenceNumber: String(r.referenceNumber ?? r.reference ?? r.voucherNumber ?? ''),
            transactionType: mapTransactionType(r.transactionType ?? r.type),
            debitAmount: Number(r.debitAmount ?? r.debit ?? 0) || 0,
            creditAmount: Number(r.creditAmount ?? r.credit ?? 0) || 0,
            balance,
            balanceType: (r.balanceType as 'Dr' | 'Cr') ?? (balance >= 0 ? 'Dr' : 'Cr'),
          };
        });
        setTransactions(rows);

        // Compute a month-wise breakdown from the loaded rows
        const byMonth = new Map<string, MonthBreakdown & { _order: number }>();
        rows.forEach((t) => {
          if (!t.date) return;
          const d = new Date(t.date);
          if (isNaN(d.getTime())) return;
          const key = d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
          const order = d.getFullYear() * 12 + d.getMonth();
          const existing = byMonth.get(key);
          if (existing) {
            existing.totalDebit += t.debitAmount;
            existing.totalCredit += t.creditAmount;
            existing.closingBalance = t.balance;
            existing.balanceType = t.balanceType;
            existing.transactionCount += 1;
          } else {
            byMonth.set(key, {
              _order: order,
              month: key,
              openingBalance: t.balance - t.debitAmount + t.creditAmount,
              totalDebit: t.debitAmount,
              totalCredit: t.creditAmount,
              closingBalance: t.balance,
              balanceType: t.balanceType,
              transactionCount: 1,
            });
          }
        });
        const breakdown = Array.from(byMonth.values())
          .sort((a, b) => a._order - b._order)
          .map(({ _order, ...rest }) => rest);
        setMonthBreakdown(breakdown);
      } catch (e: any) {
        if (!cancelled) {
          setError(e?.message || 'Failed to load ledger');
          setTransactions([]);
          setMonthBreakdown([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAccount, dateFrom, dateTo, refreshKey]);

  // Filter transactions
  const filteredTransactions = transactions.filter((transaction) => {
    const matchesType = transactionTypeFilter === 'all' || transaction.transactionType === transactionTypeFilter;
    const matchesDateFrom = !dateFrom || transaction.date >= dateFrom;
    const matchesDateTo = !dateTo || transaction.date <= dateTo;
    return matchesType && matchesDateFrom && matchesDateTo;
  });

  // Pagination

  // Calculate totals
  const totalDebit = filteredTransactions.reduce((sum, t) => sum + (Number(t.debitAmount) || 0), 0);
  const totalCredit = filteredTransactions.reduce((sum, t) => sum + (Number(t.creditAmount) || 0), 0);
  const closingBalance = filteredTransactions.length > 0
    ? filteredTransactions[filteredTransactions.length - 1].balance
    : account.openingBalance;

  const transactionTypeConfig = {
    Manual: { color: 'bg-blue-100 text-blue-700' },
    System: { color: 'bg-purple-100 text-purple-700' },
    Adjustment: { color: 'bg-orange-100 text-orange-700' },
    Closing: { color: 'bg-red-100 text-red-700' },
    Opening: { color: 'bg-green-100 text-green-700' },
    Reversal: { color: 'bg-pink-100 text-pink-700' },
  };

  const handlePrint = () => {
    printCurrentView();
  };

  const handleExport = (format: 'excel' | 'pdf') => {
    // PDF: the browser's print dialog saves the report as PDF.
    if (format === 'pdf') return printCurrentView();
    exportToCsv('ledger-report', filteredTransactions as unknown as Record<string, unknown>[]);
  };

  return (
    <div className="p-3">
      {/* Header */}
      <div className="mb-3">
        <div className="flex items-start justify-between mb-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 flex items-center space-x-3">
              <span>Ledger Report</span>
            </h1>
            <p className="text-gray-600 mt-1">Account-wise transaction details with running balance</p>
          </div>
          <div className="flex items-center space-x-2">
            <Button
              variant="outline"
              onClick={handlePrint}
            >
              <Printer />
              <span>Print</span>
            </Button>
            <div className="relative group">
              <Button variant="outline" onClick={() => handleExport('excel')}>
                <Download />
                <span>Export</span>
              </Button>
              <div className="absolute right-0 mt-2 w-48 bg-white border border-gray-200 rounded-lg shadow-xl opacity-0 invisible group-hover:opacity-100 group-hover:visible z-10">
                <button
                  onClick={() => handleExport('excel')}
                  className="w-full px-4 py-2 text-left hover:bg-gray-50 rounded-t-lg"
                >
                  Export as CSV
                </button>
                <button
                  onClick={() => handleExport('pdf')}
                  className="w-full px-4 py-2 text-left hover:bg-gray-50 rounded-b-lg"
                >
                  Export as PDF
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Account Selection & Info */}
        <div className="bg-white border border-gray-200 rounded-lg p-3 mb-3">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Select Account</label>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <select
                  value={selectedAccount}
                  onChange={(e) => setSelectedAccount(e.target.value)}
                  className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                >
                  {accounts.length === 0 && <option value="">No accounts</option>}
                  {accounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} - {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="bg-white rounded-lg p-3 border border-gray-200">
              <h3 className="text-sm font-medium text-gray-700 mb-2">Account Information</h3>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Account Code:</span>
                  <span className="text-sm font-semibold text-blue-600 font-mono">{account.code}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Account Name:</span>
                  <span className="text-sm font-semibold text-gray-900">{account.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Account Type:</span>
                  <span className="text-sm font-semibold text-purple-700">{account.type}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Opening Balance:</span>
                  <span className={`text-sm font-semibold ${account.openingBalanceType === 'Dr' ? 'text-orange-700' : 'text-green-700'}`}>
                    {currencySign(account.currency)}{(account.openingBalance ?? 0).toLocaleString()} {account.openingBalanceType}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Opening Balance</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(account.openingBalance) || 0, account.currency)}</p>
                <p className="text-xs text-gray-600 mt-1">{account.openingBalanceType}</p>
              </div>
              <TrendingUp className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Debits</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(totalDebit)}</p>
              </div>
              <ArrowUpCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Credits</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(totalCredit)}</p>
              </div>
              <ArrowDownCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Closing Balance</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(closingBalance)}</p>
                <p className="text-xs text-gray-600 mt-1">Dr</p>
              </div>
              <Banknote className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-gray-200 rounded-lg p-3 mb-3">
        <div className="flex items-center space-x-2 mb-2">
          <Filter className="h-4 w-4 text-gray-600" />
          <h2 className="text-base font-semibold text-gray-900">Filters & Options</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Date From</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Date To</label>
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Transaction Type</label>
            <select
              value={transactionTypeFilter}
              onChange={(e) => setTransactionTypeFilter(e.target.value)}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Types</option>
              <option value="Manual">Manual</option>
              <option value="System">System</option>
              <option value="Adjustment">Adjustment</option>
              <option value="Closing">Closing</option>
              <option value="Opening">Opening</option>
              <option value="Reversal">Reversal</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              onClick={() => setShowMonthBreakdown(!showMonthBreakdown)}
              className={`w-full flex items-center justify-center space-x-2 px-4 py-2 rounded-lg transition-colors ${showMonthBreakdown
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : 'border border-gray-300 hover:bg-gray-50'
                }`}
            >
              <BarChart3 className="h-4 w-4" />
              <span>Month Breakdown</span>
            </button>
          </div>
        </div>

        <div className="flex items-center space-x-2 mt-3">
          <Button
            onClick={() => setRefreshKey((k) => k + 1)}
          >
            <RefreshCw />
            <span>Refresh Data</span>
          </Button>
          {loading && <span className="text-sm text-gray-500">Loading…</span>}
          {error && <span className="text-sm text-red-600">{error}</span>}
        </div>
      </div>

      {/* Month Breakdown */}
      {showMonthBreakdown && (
        <div className="bg-white rounded-lg border border-gray-200 overflow-hidden mb-2">
          <div className="bg-gray-50 border-b border-gray-200 px-3 py-2">
            <h2 className="text-base font-semibold text-gray-900 flex items-center">
              Month-wise Breakdown
            </h2>
          </div>
          <div className="overflow-x-auto">
            <DataGrid emptyText={null}>
              <thead>
                <tr>
                  <th>Month</th>
                  <th className="text-right">Opening Balance</th>
                  <th className="text-right">Total Debit</th>
                  <th className="text-right">Total Credit</th>
                  <th className="text-right">Closing Balance</th>
                  <th className="text-center">Transactions</th>
                </tr>
              </thead>
              <tbody>
                {monthBreakdown.map((month) => (
                  <tr key={month.month}>
                    <td className="font-semibold text-gray-900">{month.month}</td>
                    <td className="text-right font-semibold text-gray-700">
                      {currencySign()}{(month.openingBalance ?? 0).toLocaleString()}
                    </td>
                    <td className="text-right font-semibold text-orange-700">
                      {currencySign()}{(month.totalDebit ?? 0).toLocaleString()}
                    </td>
                    <td className="text-right font-semibold text-green-700">
                      {currencySign()}{(month.totalCredit ?? 0).toLocaleString()}
                    </td>
                    <td className="text-right font-semibold text-blue-700">
                      {currencySign()}{(month.closingBalance ?? 0).toLocaleString()} {month.balanceType}
                    </td>
                    <td className="text-center">
                      <span className="px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded text-xs font-semibold">
                        {month.transactionCount}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>
      )}

      {/* Transactions Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="bg-gray-50 border-b border-gray-200 px-3 py-2">
          <h2 className="text-base font-semibold text-gray-900 flex items-center">
            Transaction Details
          </h2>
        </div>
        <div className="overflow-x-auto">
          <DataGrid>
            <thead>
              <tr>
                <th>Date</th>
                <th>Entry No.</th>
                <th>Description</th>
                <th>Type</th>
                <th className="text-right">Debit ({currencySign()})</th>
                <th className="text-right">Credit ({currencySign()})</th>
                <th className="text-right">Balance ({currencySign()})</th>
                <th className="text-center">Actions</th>
              </tr>
            </thead>
            <tbody>
              {/* Opening Balance Row */}
              <tr className="bg-blue-50 font-semibold">
                <td colSpan={4}>
                  <div className="flex items-center space-x-2">
                    <Info className="h-4 w-4 text-blue-600" />
                    <span className="text-gray-900">Opening Balance</span>
                  </div>
                </td>
                <td className="text-right text-gray-400">-</td>
                <td className="text-right text-gray-400">-</td>
                <td className="text-right">
                  <span className={`font-semibold ${account.openingBalanceType === 'Dr' ? 'text-orange-700' : 'text-green-700'}`}>
                    {currencySign(account.currency)}{(account.openingBalance ?? 0).toLocaleString()} {account.openingBalanceType}
                  </span>
                </td>
                <td></td>
              </tr>

              {/* Transaction Rows */}
              {filteredTransactions.map((transaction) => (
                <tr key={transaction.id}>
                  <td className="text-gray-900">{transaction.date}</td>
                  <td>
                    <div className="font-mono font-semibold text-blue-600">{transaction.entryNumber}</div>
                    <div className="text-xs text-gray-500">{transaction.referenceNumber}</div>
                  </td>
                  <td className="text-gray-900">{transaction.description}</td>
                  <td>
                    <span className={`px-2 py-1 text-xs font-semibold rounded ${lookup(transactionTypeConfig, transaction.transactionType).color}`}>
                      {transaction.transactionType}
                    </span>
                  </td>
                  <td className="text-right">
                    {transaction.debitAmount > 0 ? (
                      <span className="font-semibold text-orange-700">
                        {(transaction.debitAmount ?? 0).toLocaleString()}
                      </span>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="text-right">
                    {transaction.creditAmount > 0 ? (
                      <span className="font-semibold text-green-700">
                        {(transaction.creditAmount ?? 0).toLocaleString()}
                      </span>
                    ) : (
                      <span className="text-gray-400">-</span>
                    )}
                  </td>
                  <td className="text-right">
                    <span className={`font-semibold ${transaction.balanceType === 'Dr' ? 'text-orange-700' : 'text-green-700'}`}>
                      {(transaction.balance ?? 0).toLocaleString()} {transaction.balanceType}
                    </span>
                  </td>
                  <td className="text-center">
                    {transaction.journalId && (
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.push(`/finance/accounting/view/${transaction.journalId}`)}
                        title="View journal entry"
                        className="h-7 w-7"
                      >
                        <Eye />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}

              {/* Closing Balance Row */}
              <tr className="bg-blue-50 font-semibold border-t-2">
                <td colSpan={4}>
                  <div className="flex items-center space-x-2">
                    <CheckCircle className="h-4 w-4 text-blue-600" />
                    <span className="text-gray-900">Closing Balance</span>
                  </div>
                </td>
                <td className="text-right text-orange-700">{currencySign()}{totalDebit.toLocaleString()}</td>
                <td className="text-right text-green-700">{currencySign()}{totalCredit.toLocaleString()}</td>
                <td className="text-right">
                  <span className="font-semibold text-gray-900 text-base">
                    {currencySign()}{closingBalance.toLocaleString()} Dr
                  </span>
                </td>
                <td></td>
              </tr>
            </tbody>
          </DataGrid>
        </div>

        {/* Pagination */}
      </div>
    </div>
  );
}
