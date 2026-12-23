'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Eye, Edit, Download, BookOpen, Calendar, DollarSign, FileText, AlertCircle, CheckCircle, Clock, ChevronLeft, ChevronRight, User, TrendingUp, ArrowUpCircle, ArrowDownCircle } from 'lucide-react';
import { JournalService } from '@/services/journal.service';
import { exportToCsv } from '@/lib/export';

interface JournalEntry {
  id: string;
  entryNumber: string;
  entryDate: string;
  accountCode: string;
  accountName: string;
  description: string;
  debitAmount: number;
  creditAmount: number;
  entryType: 'journal_entry' | 'adjustment' | 'closing' | 'reversal' | 'accrual';
  referenceNumber: string;
  postedBy: string;
  postedDate: string;
  status: 'draft' | 'posted' | 'reversed';
}

const statusColors = {
  draft: 'bg-gray-100 text-gray-700',
  posted: 'bg-green-100 text-green-700',
  reversed: 'bg-red-100 text-red-700',
};

const statusLabels = {
  draft: 'Draft',
  posted: 'Posted',
  reversed: 'Reversed',
};

const entryTypeColors = {
  journal_entry: 'bg-blue-100 text-blue-700',
  adjustment: 'bg-purple-100 text-purple-700',
  closing: 'bg-orange-100 text-orange-700',
  reversal: 'bg-red-100 text-red-700',
  accrual: 'bg-yellow-100 text-yellow-700',
};

const entryTypeLabels = {
  journal_entry: 'Journal Entry',
  adjustment: 'Adjustment',
  closing: 'Closing Entry',
  reversal: 'Reversal',
  accrual: 'Accrual',
};

export default function AccountingPage() {
  const router = useRouter();
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        // Backend returns { data, total, ... } of JournalEntry headers with a
        // nested lines[] array; flatten each line into a page-level row.
        const res = (await JournalService.getAllJournalEntries({ limit: 100 })) as any;
        const raw: any[] = Array.isArray(res) ? res : (res?.data ?? []);
        const typeMap: Record<string, JournalEntry['entryType']> = {
          STANDARD: 'journal_entry', MANUAL: 'journal_entry',
          ADJUSTING: 'adjustment', ADJUSTMENT: 'adjustment',
          CLOSING: 'closing', REVERSING: 'reversal', REVERSAL: 'reversal',
          ACCRUAL: 'accrual', OPENING: 'journal_entry',
        };
        const statusMap: Record<string, JournalEntry['status']> = {
          DRAFT: 'draft', PENDING_APPROVAL: 'draft', APPROVED: 'draft',
          POSTED: 'posted', REVERSED: 'reversed', CANCELLED: 'draft',
        };
        const flattened: JournalEntry[] = [];
        raw.forEach((e) => {
          const entryDate = String(e.journalDate ?? e.entryDate ?? '').slice(0, 10);
          const postedDate = (e.postedAt ?? e.postingDate)
            ? String(e.postedAt ?? e.postingDate).split('T')[0]
            : entryDate;
          const entryType =
            typeMap[String(e.journalType ?? e.type ?? '').toUpperCase()]
            ?? 'journal_entry';
          const status = statusMap[String(e.status ?? '').toUpperCase().replace(/\s+/g, '_')] ?? 'draft';
          const lines: any[] = Array.isArray(e.lines) && e.lines.length > 0
            ? e.lines
            : [{ accountCode: '', accountName: '', debit: e.totalDebit, credit: e.totalCredit }];
          lines.forEach((line, idx) => {
            flattened.push({
              id: `${e.id ?? e.entryNumber ?? 'JE'}-${line.id ?? idx}`,
              entryNumber: e.journalNumber ?? e.entryNumber ?? '',
              entryDate,
              accountCode: line.accountCode ?? '',
              accountName: line.accountName ?? '',
              description: line.description ?? e.description ?? '',
              debitAmount: Number(line.debitAmount ?? line.debit ?? 0),
              creditAmount: Number(line.creditAmount ?? line.credit ?? 0),
              entryType,
              referenceNumber: e.reference ?? e.referenceNumber ?? '',
              postedBy: e.postedBy ?? e.submittedBy ?? '',
              postedDate,
              status,
            });
          });
        });
        if (!cancelled) setEntries(flattened);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load journal entries');
          setEntries([]);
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
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>('all');

  const filteredEntries = entries.filter((entry) => {
    const matchesSearch =
      (entry.entryNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (entry.accountCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (entry.accountName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (entry.description ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (entry.referenceNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === 'all' || entry.entryType === typeFilter;
    const matchesAccount = accountFilter === 'all' || (entry.accountCode ?? '').startsWith(accountFilter);
    return matchesSearch && matchesType && matchesAccount;
  });


  const stats = {
    totalEntries: entries.length,
    thisMonth: entries.filter((e) => {
      const entryMonth = new Date(e.entryDate).getMonth();
      const currentMonth = new Date().getMonth();
      return entryMonth === currentMonth;
    }).length,
    totalCredits: entries.reduce((sum, e) => sum + (Number(e.creditAmount) || 0), 0),
    totalDebits: entries.reduce((sum, e) => sum + (Number(e.debitAmount) || 0), 0),
  };

  const balance = stats.totalDebits - stats.totalCredits;

  return (
    <div className="p-3">
      {/* Stats */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Entries</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalEntries}</p>
                <p className="text-xs text-gray-600 mt-1">This Month: {stats.thisMonth}</p>
              </div>
              <BookOpen className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Credits</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">${((Number(stats.totalCredits) || 0) / 1000).toFixed(0)}K</p>
              </div>
              <ArrowDownCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Debits</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">${((Number(stats.totalDebits) || 0) / 1000).toFixed(0)}K</p>
              </div>
              <ArrowUpCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Balance</p>
                <p className={`text-xl font-semibold mt-1 ${balance === 0 ? 'text-gray-600' : 'text-gray-600'}`}>
                  ${Math.abs(balance).toLocaleString()}
                </p>
                <p className="text-xs text-gray-600 mt-1">{balance === 0 ? 'Balanced' : balance > 0 ? 'Debit' : 'Credit'}</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={() => router.push('/finance/accounting/add')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>New Entry</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="flex gap-2 mb-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search by entry number, account, description, or reference..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Types</option>
          <option value="journal_entry">Journal Entry</option>
          <option value="adjustment">Adjustment</option>
          <option value="closing">Closing Entry</option>
          <option value="reversal">Reversal</option>
          <option value="accrual">Accrual</option>
        </select>
        <select
          value={accountFilter}
          onChange={(e) => setAccountFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Accounts</option>
          <option value="1">1000 - Assets</option>
          <option value="2">2000 - Liabilities</option>
          <option value="3">3000 - Equity</option>
          <option value="4">4000 - Revenue</option>
          <option value="5">5000 - Expenses</option>
        </select>
        <Button
          variant="outline"
          onClick={() =>
            exportToCsv(
              'journal-entries',
              filteredEntries as unknown as Record<string, unknown>[],
            )
          }
          disabled={filteredEntries.length === 0}
        >
          <Download />
          <span>Export</span>
        </Button>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <Clock className="h-4 w-4 animate-spin" />
          Loading journal entries…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && entries.length === 0 && (
        <div className="mb-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
          No journal entries found.
        </div>
      )}
      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto">
          <DataGrid search={false} emptyText={null}>
            <thead>
              <tr>
                <th>Entry</th>
                <th>Date</th>
                <th>Account</th>
                <th>Description</th>
                <th>Debit</th>
                <th>Credit</th>
                <th>Type</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredEntries.map((entry) => {
                const isDebit = entry.debitAmount > 0;

                return (
                  <tr key={entry.id}>
                    <td>
                      <div className="flex items-start space-x-3">
                        <div className={`h-10 w-10 ${isDebit ? 'bg-amber-600' : 'bg-green-600'} rounded-full flex items-center justify-center flex-shrink-0`}>
                          {isDebit ? (
                            <ArrowUpCircle className="h-4 w-4 text-white" />
                          ) : (
                            <ArrowDownCircle className="h-4 w-4 text-white" />
                          )}
                        </div>
                        <div>
                          <div className="font-semibold text-gray-900">{entry.entryNumber}</div>
                          <div className="text-xs text-gray-500">{entry.referenceNumber}</div>
                          <div className="text-xs text-gray-400 mt-0.5">Posted by {entry.postedBy}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="flex items-center text-gray-600">
                        <Calendar className="h-4 w-4 mr-1" />
                        {entry.entryDate}
                      </div>
                      <div className="text-xs text-gray-500 mt-1">Posted: {entry.postedDate}</div>
                    </td>
                    <td>
                      <div className="font-mono font-semibold text-blue-600">{entry.accountCode}</div>
                      <div className="text-gray-700 font-medium">{entry.accountName}</div>
                    </td>
                    <td>
                      <div className="text-gray-900 max-w-xs">{entry.description}</div>
                    </td>
                    <td>
                      {entry.debitAmount > 0 ? (
                        <div className="font-semibold text-orange-700">${(entry.debitAmount ?? 0).toLocaleString()}</div>
                      ) : (
                        <div className="text-gray-400">-</div>
                      )}
                    </td>
                    <td>
                      {entry.creditAmount > 0 ? (
                        <div className="font-semibold text-green-700">${(entry.creditAmount ?? 0).toLocaleString()}</div>
                      ) : (
                        <div className="text-gray-400">-</div>
                      )}
                    </td>
                    <td>
                      <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${entryTypeColors[entry.entryType]}`}>
                        {entryTypeLabels[entry.entryType]}
                      </span>
                    </td>
                    <td>
                      <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[entry.status]}`}>
                        {statusLabels[entry.status]}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center space-x-1">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => router.push(`/finance/accounting/view/${entry.id}`)}
                        >
                          <Eye />
                          <span>View</span>
                        </Button>
                        {entry.status === 'draft' && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => router.push(`/finance/accounting/edit/${entry.id}`)}
                          >
                            <Edit />
                            <span>Edit</span>
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataGrid>
        </div>

        {/* Pagination */}
      </div>
    </div>
  );
}
