'use client';

import { dateText, percentOf } from '@/lib/date-text';
import { useState, useMemo, useEffect } from 'react';
import { CheckCircle, XCircle, AlertCircle, Calendar, CreditCard, TrendingUp, FileText, Check, X } from 'lucide-react';
import Link from 'next/link';
import { CardControls, CardReconciliation } from '@/services/hr-card-controls.service';
import { exportToCsv } from '@/lib/export';
import { EmptyState } from '@/components/ui/EmptyState';

interface ReconciliationItem {
  id: string;
  month: string;
  year: number;
  cardNumber: string;
  cardHolder: string;
  employeeCode: string;
  department: string;
  statementAmount: number;
  recordedAmount: number;
  difference: number;
  transactions: number;
  reconciled: number;
  pending: number;
  discrepancies: number;
  period: string;
  notes?: string;
  recoverableAmount: number;
  status: 'completed' | 'in_progress' | 'pending' | 'issues';
  lastReconciledDate?: string;
  reconciledBy?: string;
}

export default function Page() {
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [selectedMonth, setSelectedMonth] = useState('all');
  const [rows, setRows] = useState<ReconciliationItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showStart, setShowStart] = useState(false);
  const [form, setForm] = useState({ cardNumber: '', period: new Date().toISOString().slice(0, 7), statementAmount: '', notes: '' });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = await CardControls.reconciliations();
        if (!cancelled) setRows(raw.map(toItem));
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load reconciliation data');
          setRows([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const run = async (id: string, fn: () => Promise<unknown>) => {
    setBusyId(id);
    setActionError(null);
    try {
      await fn();
      setReloadKey((k) => k + 1);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  };

  const startReconciliation = async () => {
    const amount = Number(form.statementAmount);
    if (!form.cardNumber.trim() || !/^\d{4}-\d{2}$/.test(form.period) || !Number.isFinite(amount) || amount < 0) {
      setActionError('Enter the card number, the statement month and the statement amount');
      return;
    }
    await run('new', () => CardControls.reconcile({ cardNumber: (form.cardNumber ?? '').trim(), period: form.period, statementAmount: amount, notes: (form.notes ?? '').trim() || undefined }));
    setShowStart(false);
  };

  const monthOptions = useMemo(() => Array.from(new Set(rows.map((r) => r.month))).filter(Boolean), [rows]);

  const filteredReconciliation = rows.filter(r => {
    const statusMatch = selectedStatus === 'all' || r.status === selectedStatus;
    const monthMatch = selectedMonth === 'all' || r.month === selectedMonth;
    return statusMatch && monthMatch;
  });

  const stats = useMemo(() => ({
    totalStatement: filteredReconciliation.reduce((sum, r) => sum + (Number(r.statementAmount) || 0), 0),
    totalRecorded: filteredReconciliation.reduce((sum, r) => sum + (Number(r.recordedAmount) || 0), 0),
    totalDifference: filteredReconciliation.reduce((sum, r) => sum + Math.abs(r.difference), 0),
    completed: rows.filter(r => r.status === 'completed').length,
    pending: rows.filter(r => r.status === 'pending').length,
    issues: rows.filter(r => r.status === 'issues').length
  }), [filteredReconciliation, rows]);

  const statusColors = {
    completed: 'bg-green-100 text-green-700',
    in_progress: 'bg-blue-100 text-blue-700',
    pending: 'bg-yellow-100 text-yellow-700',
    issues: 'bg-red-100 text-red-700'
  };

  const getReconciliationProgress = (reconciled: number, total: number) => {
    return total > 0 ? percentOf(reconciled, total) : 100;
  };

  return (
    <div className="w-full h-full px-3 py-2">
      <div className="mb-3">
        <h1 className="text-2xl font-bold text-gray-900">Card Reconciliation</h1>
        <p className="text-sm text-gray-600 mt-1">Reconcile card statements with recorded transactions</p>
      </div>

      {isLoading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading reconciliation data…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-3 border border-blue-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-blue-600">Statement Total</p>
              <p className="text-2xl font-bold text-blue-900 mt-1">₹{(stats.totalStatement ?? 0).toLocaleString('en-IN')}</p>
            </div>
            <FileText className="h-8 w-8 text-blue-600" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-lg p-3 border border-purple-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-purple-600">Recorded Total</p>
              <p className="text-2xl font-bold text-purple-900 mt-1">₹{(stats.totalRecorded ?? 0).toLocaleString('en-IN')}</p>
            </div>
            <TrendingUp className="h-8 w-8 text-purple-600" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-3 border border-green-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-green-600">Completed</p>
              <p className="text-2xl font-bold text-green-900 mt-1">{stats.completed}</p>
            </div>
            <CheckCircle className="h-8 w-8 text-green-600" />
          </div>
        </div>

        <div className="bg-gradient-to-br from-red-50 to-red-100 rounded-lg p-3 border border-red-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-red-600">Discrepancies</p>
              <p className="text-2xl font-bold text-red-900 mt-1">₹{(stats.totalDifference ?? 0).toLocaleString('en-IN')}</p>
            </div>
            <AlertCircle className="h-8 w-8 text-red-600" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3 mb-3">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Status</label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Status</option>
              <option value="completed">Completed</option>
              <option value="in_progress">In Progress</option>
              <option value="pending">Pending</option>
              <option value="issues">Issues</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Month</label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Months</option>
              {monthOptions.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button
              onClick={() => setShowStart(true)}
              className="flex-1 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 font-medium text-sm"
            >
              New Reconciliation
            </button>
            <button
              onClick={() => exportToCsv(`card-reconciliation-${new Date().toISOString().slice(0, 10)}`, filteredReconciliation)}
              disabled={filteredReconciliation.length === 0}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm disabled:opacity-50"
            >
              Generate Report
            </button>
          </div>
        </div>
      </div>

      {actionError && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {actionError}
        </div>
      )}

      {showStart && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-4 shadow-xl">
            <h2 className="mb-3 text-lg font-bold text-gray-900">Reconcile a card statement</h2>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                Card number
                <input value={form.cardNumber} onChange={(e) => setForm({ ...form, cardNumber: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Statement month
                <input type="month" value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Statement amount
                <input type="number" min={0} step="0.01" value={form.statementAmount} onChange={(e) => setForm({ ...form, statementAmount: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" />
              </label>
              <label className="block text-sm font-medium text-gray-700">
                Notes
                <textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" rows={2} />
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setShowStart(false)} className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm">Cancel</button>
              <button onClick={startReconciliation} disabled={busyId === 'new'} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm disabled:opacity-50">
                {busyId === 'new' ? 'Reconciling…' : 'Reconcile'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reconciliation Items */}
      {filteredReconciliation.length === 0 && !isLoading && (
        <EmptyState
          icon={CreditCard}
          title={rows.length === 0 ? 'No reconciliation records yet' : 'No matching records'}
          description={rows.length === 0 ? 'Use New Reconciliation to match a card statement against the recorded transactions.' : 'Try adjusting the status or month filters.'}
        />
      )}

      <div className="space-y-2">
        {filteredReconciliation.map(item => (
          <div key={item.id} className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <div className="h-12 w-12 bg-purple-50 rounded-lg flex items-center justify-center">
                    <CreditCard className="h-6 w-6 text-purple-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">{item.cardHolder}</h3>
                    <p className="text-sm text-gray-600">{item.cardNumber} • {item.employeeCode} • {item.department}</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1 text-sm text-gray-600">
                    <Calendar className="h-4 w-4" />
                    {item.month}
                  </span>
                  <span className={`px-3 py-1 text-xs font-semibold rounded-full ${statusColors[item.status]}`}>
                    {item.status === 'in_progress' ? 'In Progress' : (item.status ?? '').charAt(0).toUpperCase() + (item.status ?? '').slice(1)}
                  </span>
                </div>
              </div>
              <div className="text-right">
                {item.difference === 0 ? (
                  <div className="flex items-center gap-2 text-green-600">
                    <CheckCircle className="h-6 w-6" />
                    <span className="text-sm font-semibold">Balanced</span>
                  </div>
                ) : (
                  <div>
                    <p className="text-sm text-red-600 font-semibold mb-1">Difference</p>
                    <p className="text-2xl font-bold text-red-600">₹{Math.abs(item.difference).toLocaleString('en-IN')}</p>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2 py-4 border-y border-gray-200">
              <div>
                <p className="text-xs text-gray-500 uppercase font-medium mb-1">Statement Amount</p>
                <p className="text-lg font-bold text-gray-900">₹{(item.statementAmount ?? 0).toLocaleString('en-IN')}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase font-medium mb-1">Recorded Amount</p>
                <p className="text-lg font-bold text-gray-900">₹{(item.recordedAmount ?? 0).toLocaleString('en-IN')}</p>
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase font-medium mb-1">Transactions</p>
                <div className="flex items-center gap-2">
                  <p className="text-lg font-bold text-gray-900">{item.transactions}</p>
                  <span className="text-xs text-gray-500">
                    ({item.reconciled} reconciled)
                  </span>
                </div>
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase font-medium mb-1">Progress</p>
                <div className="flex items-center gap-2">
                  <div className="flex-1 bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${
                        getReconciliationProgress(item.reconciled, item.transactions) === 100
                          ? 'bg-green-500'
                          : 'bg-blue-500'
                      }`}
                      style={{ width: `${getReconciliationProgress(item.reconciled, item.transactions)}%` }}
                    ></div>
                  </div>
                  <span className="text-sm font-semibold text-gray-900">
                    {getReconciliationProgress(item.reconciled, item.transactions)}%
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-2">
              <div className="bg-green-50 rounded-lg p-3">
                <div className="flex items-center gap-2 mb-1">
                  <Check className="h-4 w-4 text-green-600" />
                  <p className="text-xs text-green-600 uppercase font-medium">Reconciled</p>
                </div>
                <p className="text-2xl font-bold text-green-900">{item.reconciled}</p>
              </div>
              <div className="bg-yellow-50 rounded-lg p-3">
                <div className="flex items-center gap-2 mb-1">
                  <AlertCircle className="h-4 w-4 text-yellow-600" />
                  <p className="text-xs text-yellow-600 uppercase font-medium">Pending</p>
                </div>
                <p className="text-2xl font-bold text-yellow-900">{item.pending}</p>
              </div>
              <div className="bg-red-50 rounded-lg p-3">
                <div className="flex items-center gap-2 mb-1">
                  <X className="h-4 w-4 text-red-600" />
                  <p className="text-xs text-red-600 uppercase font-medium">Discrepancies</p>
                </div>
                <p className="text-2xl font-bold text-red-900">{item.discrepancies}</p>
              </div>
            </div>

            {item.lastReconciledDate && (
              <div className="flex items-center gap-2 text-sm text-gray-600 mb-2">
                <span>Last reconciled: {dateText(item.lastReconciledDate, 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                {item.reconciledBy && (
                  <>
                    <span className="text-gray-400">•</span>
                    <span>By: {item.reconciledBy}</span>
                  </>
                )}
              </div>
            )}

            {expanded === item.id && (
              <div className="mb-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-700">
                <p>Statement {item.period}: ₹{(item.statementAmount ?? 0).toLocaleString('en-IN')} against ₹{(item.recordedAmount ?? 0).toLocaleString('en-IN')} recorded ({item.transactions} transactions).</p>
                {item.discrepancies > 0 && <p className="text-red-700">{item.discrepancies} issue(s): receipts missing for spends of ₹2,000 or more, or a statement difference.</p>}
                {item.recoverableAmount > 0 && <p className="text-amber-700">₹{(item.recoverableAmount ?? 0).toLocaleString('en-IN')} of rejected spends to recover from the cardholder.</p>}
                {item.notes && <p className="mt-1 whitespace-pre-wrap">{item.notes}</p>}
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => setExpanded(expanded === item.id ? null : item.id)}
                className="px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium text-sm"
              >
                {expanded === item.id ? 'Hide Report' : 'View Report'}
              </button>
              {item.status !== 'completed' && (
                <>
                  <button
                    onClick={() => run(item.id, () => CardControls.refresh(item.id))}
                    disabled={busyId === item.id}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium text-sm disabled:opacity-50"
                  >
                    {busyId === item.id ? 'Re-checking…' : 'Re-run Reconciliation'}
                  </button>
                  <Link
                    href={`/hr/cards/transactions?card=${encodeURIComponent(item.cardNumber)}`}
                    className={`px-4 py-2 rounded-lg font-medium text-sm ${item.discrepancies > 0 ? 'bg-red-600 text-white hover:bg-red-700' : 'border border-gray-300 text-gray-700 hover:bg-gray-50'}`}
                  >
                    {item.discrepancies > 0 ? 'Resolve Issues' : 'View Transactions'}
                  </Link>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function toItem(r: CardReconciliation): ReconciliationItem {
  const [y, m] = String(r.period || '').split('-').map(Number);
  const date = y && m ? new Date(y, m - 1, 1) : null;
  const status = ['completed', 'in_progress', 'pending', 'issues'].includes(String(r.status)) ? (r.status as ReconciliationItem['status']) : 'pending';
  return {
    id: r.id,
    period: r.period,
    month: date ? date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : r.period,
    year: y || new Date().getFullYear(),
    cardNumber: r.cardNumber,
    cardHolder: r.cardholderName || r.cardNumber,
    employeeCode: r.employeeCode || '',
    department: r.department || '',
    statementAmount: Number(r.statementAmount ?? 0),
    recordedAmount: Number(r.recordedAmount ?? 0),
    difference: Number(r.difference ?? 0),
    transactions: r.transactions ?? 0,
    reconciled: r.reconciled ?? 0,
    pending: r.pending ?? 0,
    discrepancies: r.discrepancies ?? 0,
    recoverableAmount: Number(r.recoverableAmount ?? 0),
    status,
    notes: r.notes ?? undefined,
    lastReconciledDate: r.reconciledAt ?? undefined,
    reconciledBy: r.reconciledBy ?? undefined,
  };
}
