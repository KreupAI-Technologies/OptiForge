'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Search,
  Eye,
  Edit,
  Download,
  Calendar,
  DollarSign,
  CheckCircle,
  Clock,
  RotateCcw,
  Filter,
  FileText,
  TrendingUp,
  ChevronLeft,
  ChevronRight,
  ArrowUpCircle,
  ArrowDownCircle,
  Activity,
  Archive,
  FileCheck,
  AlertCircle,
  BookOpen,
  User,
  XCircle,
  Check,
  Loader,
} from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { JournalService } from '@/services/journal.service';
import { lookup } from '@/lib/lookup';

// TypeScript Interfaces
interface GLEntry {
  id: string;
  entryNumber: string;
  entryDate: string;
  postingDate?: string;
  entryType: 'Manual' | 'System' | 'Adjustment' | 'Closing' | 'Opening' | 'Reversal';
  description: string;
  referenceNumber: string;
  totalDebit: number;
  totalCredit: number;
  status: 'Draft' | 'Pending Approval' | 'Approved' | 'Rejected' | 'Posted' | 'Reversed';
  createdBy: string;
  postedBy?: string;
  linesCount: number;
}

export default function JournalEntriesPage() {
  const router = useRouter();
  const [entries, setEntries] = useState<GLEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadEntries = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      // Backend returns { data, total, ... } with JournalEntry ORM shape
      // (type/status/source enums, entryDate as Date, lines[]); map to GLEntry.
      const res = (await JournalService.getAllJournalEntries({ limit: 100 })) as any;
      const raw: any[] = Array.isArray(res) ? res : (res?.data ?? []);
      const typeMap: Record<string, GLEntry['entryType']> = {
        STANDARD: 'Manual', MANUAL: 'Manual',
        ADJUSTING: 'Adjustment', ADJUSTMENT: 'Adjustment',
        CLOSING: 'Closing', OPENING: 'Opening',
        REVERSING: 'Reversal', REVERSAL: 'Reversal',
        SYSTEM: 'System', RECURRING: 'System',
      };
      const STATUSES: GLEntry['status'][] = ['Draft', 'Pending Approval', 'Approved', 'Rejected', 'Posted', 'Reversed'];
      const mapped: GLEntry[] = raw.map((e) => {
        const dateVal = String(e.journalDate ?? e.entryDate ?? '').slice(0, 10);
        const postVal = e.postedAt ?? e.postingDate;
        return {
          id: String(e.id ?? ''),
          entryNumber: e.journalNumber ?? e.entryNumber ?? '',
          entryDate: dateVal,
          postingDate: postVal ? String(postVal).split('T')[0] : undefined,
          entryType: e.sourceType ? 'System' : typeMap[String(e.journalType ?? '').toUpperCase()] ?? 'Manual',
          description: e.description ?? '',
          referenceNumber: e.reference ?? e.referenceNumber ?? '',
          totalDebit: Number(e.totalDebit ?? 0),
          totalCredit: Number(e.totalCredit ?? 0),
          status: STATUSES.find((st) => st === e.status) ?? 'Draft',
          createdBy: e.submittedBy ?? e.createdBy ?? '',
          postedBy: e.postedBy ?? undefined,
          linesCount: Array.isArray(e.lines) ? e.lines.length : Number(e.linesCount ?? 0),
        };
      });
      setEntries(mapped);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load journal entries');
      setEntries([]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadEntries();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [processingEntry, setProcessingEntry] = useState<string | null>(null);

  // Filter entries
  const filteredEntries = entries.filter((entry) => {
    const matchesSearch =
      (entry.entryNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (entry.description ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (entry.referenceNumber ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === 'all' || entry.entryType === typeFilter;
    const matchesStatus = statusFilter === 'all' || entry.status === statusFilter;
    const matchesDateFrom = !dateFrom || entry.entryDate >= dateFrom;
    const matchesDateTo = !dateTo || entry.entryDate <= dateTo;
    return matchesSearch && matchesType && matchesStatus && matchesDateFrom && matchesDateTo;
  });

  // Pagination

  // Statistics
  const stats = {
    totalEntries: entries.length,
    posted: entries.filter((e) => e.status === 'Posted').length,
    draft: entries.filter((e) => e.status === 'Draft').length,
    thisMonth: entries.filter((e) => {
      const entryMonth = new Date(e.entryDate).getMonth();
      const currentMonth = new Date().getMonth();
      return entryMonth === currentMonth;
    }).length,
  };

  // Status configuration
  const statusConfig = {
    Draft: { color: 'bg-gray-100 text-gray-700', icon: Clock },
    'Pending Approval': { color: 'bg-amber-100 text-amber-700', icon: Clock },
    Approved: { color: 'bg-blue-100 text-blue-700', icon: CheckCircle },
    Rejected: { color: 'bg-red-100 text-red-700', icon: XCircle },
    Posted: { color: 'bg-green-100 text-green-700', icon: CheckCircle },
    Reversed: { color: 'bg-red-100 text-red-700', icon: RotateCcw },
  };

  // Entry type configuration
  const entryTypeConfig = {
    Manual: { color: 'bg-blue-100 text-blue-700', icon: Edit },
    System: { color: 'bg-purple-100 text-purple-700', icon: Activity },
    Adjustment: { color: 'bg-orange-100 text-orange-700', icon: TrendingUp },
    Closing: { color: 'bg-red-100 text-red-700', icon: Archive },
    Opening: { color: 'bg-green-100 text-green-700', icon: FileCheck },
    Reversal: { color: 'bg-pink-100 text-pink-700', icon: RotateCcw },
  };

  const handlePostEntry = async (entryId: string) => {
    if (!confirm('Are you sure you want to post this entry? This action cannot be undone.')) {
      return;
    }

    setProcessingEntry(entryId);
    setActionMessage(null);
    try {
      await JournalService.postJournalEntry(entryId);
      setActionMessage({ type: 'success', text: 'Entry posted successfully.' });
      await loadEntries();
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to post entry.',
      });
    } finally {
      setProcessingEntry(null);
    }
  };

  // Posted entries are reversed (there is no "unpost"); creates a reversing entry.
  const handleReverseEntry = async (entryId: string) => {
    const reason = prompt('Enter a reason for reversing this posted entry:');
    if (reason === null) return;

    setProcessingEntry(entryId);
    setActionMessage(null);
    try {
      await JournalService.reverseJournalEntry(entryId, new Date(), reason || 'Reversal');
      setActionMessage({ type: 'success', text: 'Entry reversed successfully.' });
      await loadEntries();
    } catch (err) {
      setActionMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to reverse entry.',
      });
    } finally {
      setProcessingEntry(null);
    }
  };

  const handleExport = () => {
    exportToCsv('journal-entries', filteredEntries as unknown as Record<string, unknown>[]);
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full px-3 py-2">
          {/* Action Bar */}
          <div className="mb-2">
            <div className="flex items-center justify-end mb-2">
              <Button
                onClick={() => router.push('/finance/accounting/add')}
              >
                <Plus />
                <span>Create New Entry</span>
              </Button>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Total Entries</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalEntries}</p>
                  </div>
                  <BookOpen className="h-4 w-4 text-gray-400" />
                </div>
              </div>

              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Posted</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">{stats.posted}</p>
                  </div>
                  <CheckCircle className="h-4 w-4 text-gray-400" />
                </div>
              </div>

              <div className="bg-white rounded-lg p-3 border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">Draft</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">{stats.draft}</p>
                  </div>
                  <Clock className="h-5 w-5 text-gray-600" />
                </div>
              </div>

              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600">This Month</p>
                    <p className="text-xl font-semibold text-gray-900 mt-1">{stats.thisMonth}</p>
                  </div>
                  <Calendar className="h-4 w-4 text-gray-400" />
                </div>
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="bg-white border border-gray-200 rounded-lg p-3 mb-3">
            <div className="flex items-center space-x-2 mb-2">
              <Filter className="h-4 w-4 text-gray-600" />
              <h2 className="text-base font-semibold text-gray-900">Filters</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-2">
              <div className="lg:col-span-2">
                <label className="block text-sm font-medium text-gray-700 mb-1">Search</label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                  <input
                    type="text"
                    placeholder="Entry number, description, reference..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Entry Type</label>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value)}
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

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                >
                  <option value="all">All Status</option>
                  <option value="Draft">Draft</option>
                  <option value="Pending Approval">Pending Approval</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                  <option value="Posted">Posted</option>
                  <option value="Reversed">Reversed</option>
                </select>
              </div>

              <div className="lg:col-span-1">
                <label className="block text-sm font-medium text-gray-700 mb-1">Date From</label>
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div className="lg:col-span-1">
                <label className="block text-sm font-medium text-gray-700 mb-1">Date To</label>
                <input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>

              <div className="flex items-end space-x-2 lg:col-span-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchQuery('');
                    setTypeFilter('all');
                    setStatusFilter('all');
                    setDateFrom('');
                    setDateTo('');
                  }}
                >
                  <XCircle />
                  <span>Clear Filters</span>
                </Button>
                <Button
                  variant="outline"
                  onClick={handleExport}
                >
                  <Download />
                  <span>Export</span>
                </Button>
              </div>
            </div>
          </div>

          {isLoading && (
            <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
              <Loader className="h-4 w-4 animate-spin" />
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
          {actionMessage && (
            <div
              className={`mb-2 flex items-center gap-2 rounded-lg border px-3 py-2 text-sm ${
                actionMessage.type === 'success'
                  ? 'border-green-200 bg-green-50 text-green-700'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              {actionMessage.type === 'success' ? (
                <CheckCircle className="h-4 w-4" />
              ) : (
                <AlertCircle className="h-4 w-4" />
              )}
              {actionMessage.text}
            </div>
          )}
          {/* Table */}
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
              <DataGrid emptyText={null}>
                <thead>
                  <tr>
                    <th>Entry Number</th>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Description</th>
                    <th className="text-right">Debit Total</th>
                    <th className="text-right">Credit Total</th>
                    <th>Status</th>
                    <th className="text-center">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredEntries.map((entry) => {
                    const StatusIcon = lookup(statusConfig, entry.status).icon;
                    const TypeIcon = lookup(entryTypeConfig, entry.entryType).icon;
                    const isProcessing = processingEntry === entry.id;

                    return (
                      <tr key={entry.id}>
                        <td>
                          <div className="flex items-start space-x-3">
                            <div>
                              <div className="font-semibold text-gray-900">{entry.entryNumber}</div>
                              <div className="text-xs text-gray-500">{entry.referenceNumber}</div>
                              <div className="text-xs text-gray-400 mt-0.5">
                                {entry.linesCount} line{entry.linesCount !== 1 ? 's' : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="text-gray-900">{entry.entryDate}</div>
                          {entry.postingDate && (
                            <div className="text-xs text-gray-500">Posted: {entry.postingDate}</div>
                          )}
                        </td>
                        <td>
                          <span className={`inline-flex items-center px-1.5 py-0.5 text-xs font-semibold rounded ${lookup(entryTypeConfig, entry.entryType).color}`}>
                            <TypeIcon className="h-3 w-3 mr-1" />
                            {entry.entryType}
                          </span>
                        </td>
                        <td>
                          <div className="text-gray-900 max-w-xs">{entry.description}</div>
                          <div className="text-xs text-gray-500 mt-1">By: {entry.createdBy}</div>
                        </td>
                        <td className="text-right">
                          <div className="flex items-center justify-end space-x-1">
                            <ArrowUpCircle className="h-4 w-4 text-orange-600" />
                            <span className="font-semibold text-orange-700">₹{(entry.totalDebit ?? 0).toLocaleString()}</span>
                          </div>
                        </td>
                        <td className="text-right">
                          <div className="flex items-center justify-end space-x-1">
                            <ArrowDownCircle className="h-4 w-4 text-green-600" />
                            <span className="font-semibold text-green-700">₹{(entry.totalCredit ?? 0).toLocaleString()}</span>
                          </div>
                        </td>
                        <td>
                          <span className={`inline-flex items-center px-1.5 py-0.5 text-xs font-semibold rounded ${lookup(statusConfig, entry.status).color}`}>
                            <StatusIcon className="h-3 w-3 mr-1" />
                            {entry.status}
                          </span>
                        </td>
                        <td>
                          <div className="flex items-center justify-center space-x-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => router.push(`/finance/accounting/view/${entry.id}`)}
                              className="h-7 w-7"
                            >
                              <Eye />
                            </Button>
                            {(entry.status === 'Draft' || entry.status === 'Rejected') && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => router.push(`/finance/accounting/edit/${entry.id}`)}
                                  className="h-7 w-7"
                                >
                                  <Edit />
                                </Button>
                              </>
                            )}
                            {entry.status === 'Approved' && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handlePostEntry(entry.id)}
                                  disabled={isProcessing}
                                >
                                  {isProcessing ? (
                                    <Loader className="h-4 w-4 animate-spin" />
                                  ) : (
                                    <Check className="h-4 w-4" />
                                  )}
                                </Button>
                              </>
                            )}
                            {entry.status === 'Posted' && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleReverseEntry(entry.id)}
                                title="Reverse Entry"
                                disabled={isProcessing}
                                className="text-red-700"
                              >
                                {isProcessing ? (
                                  <Loader className="h-4 w-4 animate-spin" />
                                ) : (
                                  <RotateCcw className="h-4 w-4" />
                                )}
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
      </div>
    </div>
  );
}
