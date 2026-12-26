'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { FinanceService } from '@/services/finance.service';
import {
  Calendar,
  Download,
  Printer,
  Filter,
  ChevronDown,
  ChevronRight,
  CheckCircle,
  AlertCircle,
  Building,
  CreditCard,
  TrendingUp,
  Banknote,
  ShoppingBag,
  ArrowUpCircle,
  ArrowDownCircle,
  FileText,
  Eye,
  RefreshCw,
} from 'lucide-react';
import { exportToCsv, printCurrentView } from '@/lib/export';
import { lookup } from '@/lib/lookup';
import { compactMoney, currencySign } from '@/lib/currency';

// TypeScript Interfaces
interface TrialBalance {
  accountCode: string;
  accountName: string;
  accountType: 'Assets' | 'Liabilities' | 'Equity' | 'Income' | 'Expenses';
  openingBalance: number;
  openingBalanceType: 'Dr' | 'Cr';
  debitMovement: number;
  creditMovement: number;
  closingBalance: number;
  closingBalanceType: 'Dr' | 'Cr';
  level: number;
  parentCode?: string;
  hasChildren: boolean; currency?: string;
}

const TYPE_MAP: Record<string, TrialBalance['accountType']> = {
  Asset: 'Assets', Assets: 'Assets',
  Liability: 'Liabilities', Liabilities: 'Liabilities',
  Equity: 'Equity',
  Income: 'Income', Revenue: 'Income',
  Expense: 'Expenses', Expenses: 'Expenses',
};

// Map the backend report `data` element (shape may vary) to the page model,
// defensively so a partial/empty payload never throws.
function mapTrialBalanceRow(r: any): TrialBalance {
  const opening = Number(r.openingBalance ?? r.opening ?? 0);
  const closing = Number(r.closingBalance ?? r.closing ?? r.balance ?? 0);
  return {
    accountCode: String(r.accountCode ?? r.code ?? r.account?.accountCode ?? ''),
    accountName: String(r.accountName ?? r.name ?? r.account?.accountName ?? ''),
    accountType: TYPE_MAP[r.accountType ?? r.type ?? r.account?.accountType] ?? 'Assets',
    openingBalance: Math.abs(opening),
    openingBalanceType: (r.openingBalanceType ?? (opening < 0 ? 'Cr' : 'Dr')) as 'Dr' | 'Cr',
    debitMovement: Number(r.debitMovement ?? r.debit ?? 0),
    creditMovement: Number(r.creditMovement ?? r.credit ?? 0),
    closingBalance: Math.abs(closing),
    closingBalanceType: (r.closingBalanceType ?? (closing < 0 ? 'Cr' : 'Dr')) as 'Dr' | 'Cr',
    level: Number(r.level ?? 0),
    parentCode: r.parentCode ?? r.parentAccountCode ?? undefined,
    hasChildren: Boolean(r.hasChildren ?? false), currency: r.currency,
  };
}

export default function TrialBalancePage() {
  const router = useRouter();
  const [trialBalance, setTrialBalance] = useState<TrialBalance[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [dateFrom, setDateFrom] = useState(`${new Date().getFullYear()}-01-01`);
  const [dateTo, setDateTo] = useState(new Date().toISOString().slice(0, 10));
  // Period close history links here with ?periodId=<id> for that period's balances.
  const [periodId, setPeriodId] = useState<string | null>(null);
  const [paramsRead, setParamsRead] = useState(false);
  useEffect(() => {
    setPeriodId(new URLSearchParams(window.location.search).get('periodId'));
    setParamsRead(true);
  }, []);

  const load = React.useCallback(async () => {
    if (!paramsRead) return;
    setIsLoading(true);
    setLoadError(null);
    try {
      const raw = (await FinanceService.getTrialBalanceReport(
        periodId ? { periodId } : { asOfDate: dateTo },
      )) as any[];
      const mapped = raw.map(mapTrialBalanceRow);
      setTrialBalance(mapped);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load trial balance');
      setTrialBalance([]);
    } finally {
      setIsLoading(false);
    }
  }, [paramsRead, periodId, dateTo]);

  useEffect(() => {
    void load();
  }, [load]);
  const [groupByType, setGroupByType] = useState(true);
  const [showMovements, setShowMovements] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(['Assets', 'Liabilities', 'Equity', 'Income', 'Expenses']));
  const [expandedAccounts, setExpandedAccounts] = useState<Set<string>>(new Set());

  // Group accounts by type
  const groupedAccounts = trialBalance.reduce((acc, account) => {
    if (!acc[account.accountType]) {
      acc[account.accountType] = [];
    }
    acc[account.accountType].push(account);
    return acc;
  }, {} as Record<string, TrialBalance[]>);

  // Calculate totals
  const calculateTotals = () => {
    let totalOpeningDebit = 0;
    let totalOpeningCredit = 0;
    let totalDebitMovement = 0;
    let totalCreditMovement = 0;
    let totalClosingDebit = 0;
    let totalClosingCredit = 0;

    trialBalance.forEach((account) => {
      if (account.level === 0) {
        // Opening Balance
        if (account.openingBalanceType === 'Dr') {
          totalOpeningDebit += account.openingBalance;
        } else {
          totalOpeningCredit += account.openingBalance;
        }

        // Movements
        totalDebitMovement += account.debitMovement;
        totalCreditMovement += account.creditMovement;

        // Closing Balance
        if (account.closingBalanceType === 'Dr') {
          totalClosingDebit += account.closingBalance;
        } else {
          totalClosingCredit += account.closingBalance;
        }
      }
    });

    return {
      totalOpeningDebit,
      totalOpeningCredit,
      totalDebitMovement,
      totalCreditMovement,
      totalClosingDebit,
      totalClosingCredit,
      openingDifference: totalOpeningDebit - totalOpeningCredit,
      movementDifference: totalDebitMovement - totalCreditMovement,
      closingDifference: totalClosingDebit - totalClosingCredit,
    };
  };

  const totals = calculateTotals();
  const isBalanced = Math.abs(totals.closingDifference) < 0.01;

  const typeConfig = {
    Assets: { color: 'bg-blue-100 text-blue-700 border-blue-300', icon: Building },
    Liabilities: { color: 'bg-red-100 text-red-700 border-red-300', icon: CreditCard },
    Equity: { color: 'bg-purple-100 text-purple-700 border-purple-300', icon: TrendingUp },
    Income: { color: 'bg-green-100 text-green-700 border-green-300', icon: Banknote },
    Expenses: { color: 'bg-orange-100 text-orange-700 border-orange-300', icon: ShoppingBag },
  };

  const toggleGroup = (type: string) => {
    const newExpanded = new Set(expandedGroups);
    if (newExpanded.has(type)) {
      newExpanded.delete(type);
    } else {
      newExpanded.add(type);
    }
    setExpandedGroups(newExpanded);
  };

  const toggleAccount = (code: string) => {
    const newExpanded = new Set(expandedAccounts);
    if (newExpanded.has(code)) {
      newExpanded.delete(code);
    } else {
      newExpanded.add(code);
    }
    setExpandedAccounts(newExpanded);
  };

  const handlePrint = () => {
    printCurrentView();
  };

  const handleExport = (format: 'excel' | 'pdf') => {
    // PDF: the browser's print dialog saves the report as PDF.
    if (format === 'pdf') return printCurrentView();
    exportToCsv('trial-balance', trialBalance as unknown as Record<string, unknown>[]);
  };

  const renderAccount = (account: TrialBalance) => {
    const isExpanded = expandedAccounts.has(account.accountCode);
    const indentLevel = account.level * 2;
    const children = trialBalance.filter((a) => a.parentCode === account.accountCode);

    return (
      <React.Fragment key={account.accountCode}>
        <tr className={`hover:bg-gray-50 ${account.level === 0 ? 'bg-gray-50 font-semibold' : ''}`}>
          <td style={{ paddingLeft: `${indentLevel + 1.5}rem` }}>
            <div className="flex items-center space-x-2">
              {account.hasChildren ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => toggleAccount(account.accountCode)}
                >
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4 text-gray-600" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-gray-600" />
                  )}
                </Button>
              ) : (
                <div className="w-6" />
              )}
              <div>
                <div className="font-mono text-blue-600">{account.accountCode}</div>
                <div className={` ${account.level === 0 ? 'font-semibold' : ''}`}>{account.accountName}</div>
              </div>
            </div>
          </td>
          <td className="text-right">
            {account.openingBalanceType === 'Dr' ? (
              <span className="font-semibold text-orange-700">{currencySign(account.currency)}{(account.openingBalance ?? 0).toLocaleString()}</span>
            ) : (
              <span className="text-gray-400">-</span>
            )}
          </td>
          <td className="text-right">
            {account.openingBalanceType === 'Cr' ? (
              <span className="font-semibold text-green-700">{currencySign(account.currency)}{(account.openingBalance ?? 0).toLocaleString()}</span>
            ) : (
              <span className="text-gray-400">-</span>
            )}
          </td>
          {showMovements && (
            <>
              <td className="text-right">
                {account.debitMovement > 0 ? (
                  <span className="font-semibold text-orange-600">{currencySign(account.currency)}{(account.debitMovement ?? 0).toLocaleString()}</span>
                ) : (
                  <span className="text-gray-400">-</span>
                )}
              </td>
              <td className="text-right">
                {account.creditMovement > 0 ? (
                  <span className="font-semibold text-green-600">{currencySign(account.currency)}{(account.creditMovement ?? 0).toLocaleString()}</span>
                ) : (
                  <span className="text-gray-400">-</span>
                )}
              </td>
            </>
          )}
          <td className="text-right">
            {account.closingBalanceType === 'Dr' ? (
              <span className="font-semibold text-orange-700">{currencySign(account.currency)}{(account.closingBalance ?? 0).toLocaleString()}</span>
            ) : (
              <span className="text-gray-400">-</span>
            )}
          </td>
          <td className="text-right">
            {account.closingBalanceType === 'Cr' ? (
              <span className="font-semibold text-green-700">{currencySign(account.currency)}{(account.closingBalance ?? 0).toLocaleString()}</span>
            ) : (
              <span className="text-gray-400">-</span>
            )}
          </td>
          <td className="text-center">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.push(`/finance/accounting/ledger-report?account=${account.accountCode}`)}
              className="h-7 w-7"
            >
              <Eye />
            </Button>
          </td>
        </tr>

        {isExpanded && children.map((child) => renderAccount(child))}
      </React.Fragment>
    );
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full px-3 py-2">
          {isLoading && (
            <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
              <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
              Loading trial balance…
            </div>
          )}
          {periodId && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800 flex items-center justify-between">
              <span>Showing balances for the selected closed period.</span>
              <button onClick={() => setPeriodId(null)} className="text-blue-700 underline">Show as of date instead</button>
            </div>
          )}
          {loadError && !isLoading && (
            <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              <AlertCircle className="h-4 w-4" />
              {loadError}
            </div>
          )}
          {!isLoading && !loadError && trialBalance.length === 0 && (
            <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
              No trial balance data found for the selected period.
            </div>
          )}
          {/* Action Bar */}
          <div className="mb-2">
            <div className="flex items-center justify-end mb-2">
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

            {/* Balance Status */}
            {isBalanced ? (
              <div className="bg-green-50 border border-green-200 rounded-lg p-3 flex items-start space-x-3">
                <CheckCircle className="h-4 w-4 text-green-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-green-900">Trial Balance is Balanced</h3>
                  <p className="text-sm text-green-700 mt-1">
                    Total Debits ({currencySign()}{(totals.totalClosingDebit ?? 0).toLocaleString()}) = Total Credits ({currencySign()}{(totals.totalClosingCredit ?? 0).toLocaleString()})
                  </p>
                </div>
              </div>
            ) : (
              <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start space-x-3">
                <AlertCircle className="h-4 w-4 text-red-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-red-900">Trial Balance Not Balanced</h3>
                  <p className="text-sm text-red-700 mt-1">
                    Difference: {currencySign()}{Math.abs(totals.closingDifference).toLocaleString()} ({totals.closingDifference > 0 ? 'Debit' : 'Credit'} excess)
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Stats */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Debits</p>
                  <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(totals.totalClosingDebit) || 0)}</p>
                </div>
                <ArrowUpCircle className="h-4 w-4 text-gray-400" />
              </div>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Total Credits</p>
                  <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(Number(totals.totalClosingCredit) || 0)}</p>
                </div>
                <ArrowDownCircle className="h-4 w-4 text-gray-400" />
              </div>
            </div>

            <div className={`rounded-lg p-3 border ${isBalanced
                ? 'bg-primary-50 border-blue-200'
                : 'bg-red-50 border-red-200'
              }`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className={`text-sm font-medium ${isBalanced ? 'text-blue-600' : 'text-red-600'}`}>Difference</p>
                  <p className={`text-xl font-semibold mt-1 ${isBalanced ? 'text-blue-900' : 'text-red-900'}`}>
                    {currencySign()}{Math.abs(totals.closingDifference).toLocaleString()}
                  </p>
                </div>
                {isBalanced ? (
                  <CheckCircle className="h-5 w-5 text-blue-600" />
                ) : (
                  <AlertCircle className="h-5 w-5 text-red-600" />
                )}
              </div>
            </div>

            <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-gray-600">Accounts Count</p>
                  <p className="text-xl font-semibold text-gray-900 mt-1">{trialBalance.filter(a => a.level === 0).length}</p>
                </div>
                <FileText className="h-4 w-4 text-gray-400" />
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

              <div className="flex items-end">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={groupByType}
                    onChange={(e) => setGroupByType(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded"
                  />
                  <span className="text-sm font-medium text-gray-700">Group by Account Type</span>
                </label>
              </div>

              <div className="flex items-end">
                <label className="flex items-center space-x-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showMovements}
                    onChange={(e) => setShowMovements(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded"
                  />
                  <span className="text-sm font-medium text-gray-700">Show Movements</span>
                </label>
              </div>
            </div>

            <div className="flex items-center space-x-2 mt-3">
              <Button
                onClick={() => void load()}
                disabled={isLoading}
              >
                <RefreshCw className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`} />
                <span>{isLoading ? 'Refreshing…' : 'Refresh Data'}</span>
              </Button>
            </div>
          </div>

          {/* Trial Balance Table */}
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <DataGrid>
                <thead>
                  <tr>
                    <th>Account</th>
                    <th className="text-right" colSpan={2}>Opening Balance</th>
                    {showMovements && (
                      <th className="text-right" colSpan={2}>Movements</th>
                    )}
                    <th className="text-right" colSpan={2}>Closing Balance</th>
                    <th className="text-center">Actions</th>
                  </tr>
                  <tr>
                    <th></th>
                    <th className="text-right">Debit</th>
                    <th className="text-right">Credit</th>
                    {showMovements && (
                      <>
                        <th className="text-right">Debit</th>
                        <th className="text-right">Credit</th>
                      </>
                    )}
                    <th className="text-right">Debit</th>
                    <th className="text-right">Credit</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {groupByType ? (
                    Object.entries(groupedAccounts).map(([type, accounts]) => {
                      const isExpanded = expandedGroups.has(type);
                      const TypeIcon = lookup(typeConfig, type).icon;

                      return (
                        <React.Fragment key={type}>
                          <tr className="bg-gray-100 hover:bg-gray-150 cursor-pointer" onClick={() => toggleGroup(type)}>
                            <td className="font-semibold text-gray-900" colSpan={showMovements ? 8 : 6}>
                              <div className="flex items-center space-x-2">
                                {isExpanded ? (
                                  <ChevronDown className="h-4 w-4 text-gray-600" />
                                ) : (
                                  <ChevronRight className="h-4 w-4 text-gray-600" />
                                )}
                                <TypeIcon className="h-4 w-4 text-gray-700" />
                                <span>{type}</span>
                                <span className={`ml-2 px-2 py-1 text-xs font-semibold rounded ${lookup(typeConfig, type).color}`}>
                                  {accounts.length} accounts
                                </span>
                              </div>
                            </td>
                          </tr>
                          {isExpanded && accounts.filter(a => a.level === 0).map((account) => renderAccount(account))}
                        </React.Fragment>
                      );
                    })
                  ) : (
                    trialBalance.filter(a => a.level === 0).map((account) => renderAccount(account))
                  )}
                </tbody>
                <tfoot className="bg-gray-50 border-t-2 border-gray-300">
                  <tr className="font-semibold">
                    <td className="text-gray-900">TOTAL</td>
                    <td className="text-right text-orange-700">{currencySign()}{(totals.totalOpeningDebit ?? 0).toLocaleString()}</td>
                    <td className="text-right text-green-700">{currencySign()}{(totals.totalOpeningCredit ?? 0).toLocaleString()}</td>
                    {showMovements && (
                      <>
                        <td className="text-right text-orange-600">{currencySign()}{(totals.totalDebitMovement ?? 0).toLocaleString()}</td>
                        <td className="text-right text-green-600">{currencySign()}{(totals.totalCreditMovement ?? 0).toLocaleString()}</td>
                      </>
                    )}
                    <td className="text-right text-orange-700 text-base">{currencySign()}{(totals.totalClosingDebit ?? 0).toLocaleString()}</td>
                    <td className="text-right text-green-700 text-base">{currencySign()}{(totals.totalClosingCredit ?? 0).toLocaleString()}</td>
                    <td className="text-center">
                      {isBalanced ? (
                        <CheckCircle className="h-4 w-4 text-green-600" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-red-600" />
                      )}
                    </td>
                  </tr>
                </tfoot>
              </DataGrid>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
