'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { FinanceBankingService } from '@/services/finance-banking.service';
import { FinanceService } from '@/services/finance.service';
import PeriodCloseChecklist from '@/components/finance/PeriodCloseChecklist';
import { Plus, Calendar, Lock, Unlock, Eye, Clock, FileText, Settings, Save, X, Shield } from 'lucide-react';

interface FinancialYear {
  id: string;
  yearCode: string;
  yearName: string;
  startDate: string;
  endDate: string;
  status: 'Open' | 'Closed' | 'Locked';
  isCurrent: boolean;
  periodsCount: number;
  openPeriodsCount: number;
}

interface FinancialPeriod {
  id: string;
  periodCode: string;
  periodName: string;
  yearCode: string;
  periodType: 'Month' | 'Quarter' | 'Half Year' | 'Year';
  periodNumber: number;
  startDate: string;
  endDate: string;
  status: 'Open' | 'Closed' | 'Locked';
  isCurrent: boolean;
  transactionsCount: number;
}

interface ChecklistItem {
  id: string;
  name: string;
  status: 'completed' | 'pending' | 'in-progress' | 'not-started';
  icon: any;
}

export default function FinancialPeriodsPage() {
  const [financialYears, setFinancialYears] = useState<FinancialYear[]>([]);
  const [periods, setPeriods] = useState<FinancialPeriod[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedYear, setSelectedYear] = useState('');

  const normalizeStatus = (s: any): 'Open' | 'Closed' | 'Locked' => {
    const v = String(s || '').toLowerCase();
    if (v.includes('lock')) return 'Locked';
    if (v.includes('close')) return 'Closed';
    return 'Open';
  };

  const normalizePeriodType = (t: any): FinancialPeriod['periodType'] => {
    const v = String(t || '').toLowerCase();
    if (v.includes('quarter')) return 'Quarter';
    if (v.includes('half')) return 'Half Year';
    if (v.includes('year') || v.includes('annual')) return 'Year';
    return 'Month';
  };

  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [processingPeriod, setProcessingPeriod] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      {
        const [rawYears, rawPeriods] = await Promise.all([
          FinanceService.getFinancialYears(),
          FinanceService.getFinancialPeriods(),
        ]);

        const periodsList = Array.isArray(rawPeriods) ? rawPeriods : [];

        const years: FinancialYear[] = (Array.isArray(rawYears) ? rawYears : []).map((y: any) => {
          const yearPeriods = periodsList.filter(
            (p: any) => p.financialYearId === y.id,
          );
          const openCount = yearPeriods.filter(
            (p: any) => normalizeStatus(p.status) === 'Open',
          ).length;
          return {
            id: String(y.id),
            yearCode: String(y.yearCode ?? ''),
            yearName: String(y.yearName ?? y.yearCode ?? ''),
            startDate: String(y.startDate ?? ''),
            endDate: String(y.endDate ?? ''),
            status: normalizeStatus(y.status),
            isCurrent: Boolean(y.isCurrent),
            periodsCount: yearPeriods.length,
            openPeriodsCount: openCount,
          };
        });

        const yearCodeById = new Map<string, string>(
          years.map((y) => [y.id, y.yearCode]),
        );

        const mappedPeriods: FinancialPeriod[] = periodsList.map((p: any) => ({
          id: String(p.id),
          periodCode: String(p.periodCode ?? ''),
          periodName: String(p.periodName ?? p.periodCode ?? ''),
          yearCode: yearCodeById.get(String(p.financialYearId)) ?? String(p.financialYearId ?? ''),
          periodType: normalizePeriodType(p.periodType),
          periodNumber: Number(p.periodNumber) || 0,
          startDate: String(p.startDate ?? ''),
          endDate: String(p.endDate ?? ''),
          status: normalizeStatus(p.status),
          isCurrent: Boolean(p.isCurrent),
          transactionsCount: Number(p.transactionsCount ?? 0) || 0,
        }));

        setFinancialYears(years);
        setPeriods(mappedPeriods);

        const current = years.find((y) => y.isCurrent) ?? years[0];
        if (current) setSelectedYear((prev) => prev || current.yearCode);
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load financial periods');
      setFinancialYears([]);
      setPeriods([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [showNewYearModal, setShowNewYearModal] = useState(false);
  const [newYear, setNewYear] = useState({ yearCode: '', yearName: '', startDate: '', endDate: '' });
  const [creatingYear, setCreatingYear] = useState(false);
  const [detailYear, setDetailYear] = useState<FinancialYear | null>(null);
  const [detailPeriod, setDetailPeriod] = useState<FinancialPeriod | null>(null);

  const handleCreateYear = async () => {
    if (!newYear.yearCode || !newYear.startDate || !newYear.endDate) {
      setActionMessage({ type: 'error', text: 'Year code, start date and end date are required.' });
      return;
    }
    setCreatingYear(true);
    setActionMessage(null);
    try {
      await FinanceService.createFinancialYear({
        yearCode: newYear.yearCode,
        yearName: newYear.yearName || newYear.yearCode,
        startDate: newYear.startDate,
        endDate: newYear.endDate,
      });
      setShowNewYearModal(false);
      setNewYear({ yearCode: '', yearName: '', startDate: '', endDate: '' });
      setActionMessage({ type: 'success', text: `Financial year ${newYear.yearCode} created.` });
      await loadData();
    } catch (err) {
      setActionMessage({ type: 'error', text: err instanceof Error ? err.message : 'Failed to create financial year.' });
    } finally {
      setCreatingYear(false);
    }
  };

  const currentYear = financialYears.find((y) => y.yearCode === selectedYear);
  const yearPeriods = periods.filter((p) => p.yearCode === selectedYear);

  // The period whose close-checklist we manage: the current period of the
  // selected year, else its first period.
  const checklistPeriod =
    yearPeriods.find((p) => p.isCurrent) ?? yearPeriods[0] ?? null;

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Open':
        return 'bg-green-100 text-green-700 border-green-300';
      case 'Closed':
        return 'bg-blue-100 text-blue-700 border-blue-300';
      case 'Locked':
        return 'bg-red-100 text-red-700 border-red-300';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-300';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'Open':
        return <Unlock className="w-4 h-4" />;
      case 'Closed':
        return <Lock className="w-4 h-4" />;
      case 'Locked':
        return <Lock className="w-4 h-4" />;
      default:
        return <Clock className="w-4 h-4" />;
    }
  };

  // Period control: close (in order, no unposted journals), lock (final),
  // reopen (with a reason). Posting into a closed or locked period is refused.
  const handleSetPeriodStatus = async (
    period: FinancialPeriod,
    action: 'close' | 'reopen' | 'lock',
  ) => {
    let reason = '';
    if (action === 'reopen') {
      reason = window.prompt(`Why is "${period.periodName}" being reopened?`)?.trim() ?? '';
      if (!reason) return;
    } else if (
      !confirm(
        action === 'close'
          ? `Close "${period.periodName}"? Nothing can be posted into it until it is reopened.`
          : `Lock "${period.periodName}"? A locked period can never be reopened.`,
      )
    ) {
      return;
    }

    setProcessingPeriod(period.id);
    setActionMessage(null);
    try {
      if (action === 'close') await FinanceBankingService.closePeriod(period.id);
      else if (action === 'lock') await FinanceBankingService.lockPeriod(period.id);
      else await FinanceBankingService.reopenPeriod(period.id, reason);
      setActionMessage({
        type: 'success',
        text: `Period "${period.periodName}" ${action === 'close' ? 'closed' : action === 'lock' ? 'locked' : 'reopened'}.`,
      });
      await loadData();
    } catch (err) {
      setActionMessage({ type: 'error', text: err instanceof Error ? err.message : `Failed to ${action} period.` });
    } finally {
      setProcessingPeriod(null);
    }
  };

  const yearAction = async (year: FinancialYear, action: 'generate' | 'close') => {
    if (action === 'close' && !confirm(`Close financial year ${year.yearCode}? All its periods must be closed.`)) return;
    setActionMessage(null);
    try {
      if (action === 'generate') {
        const created = await FinanceBankingService.generatePeriods(year.id);
        setActionMessage({ type: 'success', text: `${created.length} monthly period(s) created for ${year.yearCode}.` });
      } else {
        await FinanceBankingService.closeYear(year.id);
        setActionMessage({ type: 'success', text: `Financial year ${year.yearCode} closed.` });
      }
      setDetailYear(null);
      await loadData();
    } catch (err) {
      setActionMessage({ type: 'error', text: err instanceof Error ? err.message : 'The action failed.' });
    }
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-white border border-gray-200">
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full px-3 py-2">
          {/* Action Bar */}
          <div className="mb-2">
            <div className="flex items-center justify-end mb-2">
              <div className="flex items-center gap-3">
                {loading && <span className="text-sm text-gray-500">Loading…</span>}
                {error && <span className="text-sm text-red-600">{error}</span>}
                {actionMessage && (
                  <span
                    className={`text-sm ${
                      actionMessage.type === 'success' ? 'text-green-600' : 'text-red-600'
                    }`}
                  >
                    {actionMessage.text}
                  </span>
                )}
                <Button
                  onClick={() => setShowNewYearModal(true)}
                >
                  <Plus />
                  <span className="font-semibold">New Financial Year</span>
                </Button>
              </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
              <div className="rounded-lg p-3 border border-gray-200 bg-white">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-gray-600 text-sm">Active Financial Years</p>
                  <Calendar className="w-5 h-5 text-gray-400" />
                </div>
                <p className="text-xl font-semibold">{financialYears.filter((y) => y.status === 'Open').length}</p>
                <p className="text-sm text-gray-600 mt-2">Out of {financialYears.length} total</p>
              </div>

              <div className="rounded-lg p-3 border border-gray-200 bg-white">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-gray-600 text-sm">Open Periods</p>
                  <Unlock className="w-5 h-5 text-gray-400" />
                </div>
                <p className="text-xl font-semibold">{periods.filter((p) => p.status === 'Open').length}</p>
                <p className="text-sm text-gray-600 mt-2">Current period: {periods.find((p) => p.isCurrent)?.periodName}</p>
              </div>

              <div className="rounded-lg p-3 border border-gray-200 bg-white">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-gray-600 text-sm">Closed Periods</p>
                  <Lock className="w-5 h-5 text-gray-400" />
                </div>
                <p className="text-xl font-semibold">{periods.filter((p) => p.status === 'Closed').length}</p>
                <p className="text-sm text-gray-600 mt-2">Locked for editing</p>
              </div>

              <div className="rounded-lg p-3 border border-gray-200 bg-white">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-gray-600 text-sm">Total Transactions</p>
                  <FileText className="w-5 h-5 text-gray-400" />
                </div>
                <p className="text-xl font-semibold">{periods.reduce((sum, p) => sum + (Number(p.transactionsCount) || 0), 0)}</p>
                <p className="text-sm text-gray-600 mt-2">Across all periods</p>
              </div>
            </div>
          </div>

          {/* Financial Years Section */}
          <div className="bg-white rounded-lg p-3 mb-2">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                Financial Years
              </h2>
            </div>

            <div className="space-y-2">
              {financialYears.map((year) => (
                <div
                  key={year.id}
                  className={`border-2 rounded-lg p-3 cursor-pointer ${selectedYear === year.yearCode
                      ? 'border-purple-500 bg-purple-50'
                      : 'border-gray-200 hover:border-purple-300'
                    }`}
                  onClick={() => setSelectedYear(year.yearCode)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${year.isCurrent ? 'bg-purple-600' : 'bg-gray-400'
                        }`}>
                        <Calendar className="w-4 h-4 text-white" />
                      </div>
                      <div>
                        <div className="flex items-center gap-3">
                          <h3 className="text-sm font-semibold text-gray-900">{year.yearName}</h3>
                          {year.isCurrent && (
                            <span className="bg-purple-600 text-white text-xs px-1.5 py-0.5 rounded font-semibold">
                              CURRENT
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-600 mt-1">
                          {year.yearCode} • {year.startDate} to {year.endDate}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-center">
                        <p className="text-xl font-semibold text-gray-900">{year.periodsCount}</p>
                        <p className="text-xs text-gray-500">Total Periods</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xl font-semibold text-green-600">{year.openPeriodsCount}</p>
                        <p className="text-xs text-gray-500">Open</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xl font-semibold text-gray-900">{year.periodsCount - year.openPeriodsCount}</p>
                        <p className="text-xs text-gray-500">Closed</p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-2 px-1.5 py-0.5 rounded text-xs font-semibold border ${getStatusColor(
                          year.status
                        )}`}
                      >
                        {getStatusIcon(year.status)}
                        {year.status}
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => { e.stopPropagation(); setDetailYear(year); }}
                          title="View Year Details"
                        >
                          <Eye />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => { e.stopPropagation(); setSelectedYear(year.yearCode); setDetailYear(year); }}
                          title="Manage Year"
                        >
                          <Settings />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Periods for Selected Year */}
          {currentYear && (
            <div className="bg-white rounded-lg overflow-hidden">
              <div className="p-3 bg-white border-b border-gray-200 text-gray-900">
                <h2 className="text-base font-semibold flex items-center gap-2">
                  Periods for {currentYear.yearName}
                </h2>
                <p className="text-gray-600 mt-1">
                  Manage monthly accounting periods and their status
                </p>
              </div>

              <div className="p-3">
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                  {yearPeriods.map((period) => (
                    <div
                      key={period.id}
                      className={`border-2 rounded-lg p-3 ${period.isCurrent
                          ? 'border-purple-500 bg-purple-50'
                          : period.status === 'Open'
                            ? 'border-green-300'
                            : 'border-gray-200'
                        }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${period.isCurrent
                            ? 'bg-purple-600'
                            : period.status === 'Open'
                              ? 'bg-green-500'
                              : 'bg-blue-500'
                          }`}>
                          <Calendar className="w-4 h-4 text-white" />
                        </div>
                        {period.isCurrent && (
                          <span className="bg-purple-600 text-white text-xs px-1.5 py-0.5 rounded font-semibold">
                            CURRENT
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-semibold text-gray-900 mb-1">{period.periodName}</h3>
                      <p className="text-sm text-gray-600 mb-2">{period.periodCode}</p>

                      <div className="space-y-2 mb-2">
                        <div className="flex items-center gap-2 text-xs text-gray-600">
                          <Calendar className="w-3 h-3" />
                          <span>{period.startDate} to {period.endDate}</span>
                        </div>
                        <div className="flex items-center gap-2 text-xs text-gray-600">
                          <FileText className="w-3 h-3" />
                          <span>{period.transactionsCount} transactions</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between">
                        <span
                          className={`inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded text-xs font-semibold border ${getStatusColor(
                            period.status
                          )}`}
                        >
                          {getStatusIcon(period.status)}
                          {period.status}
                        </span>

                        <div className="flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDetailPeriod(period)}
                            title="View Period Details"
                          >
                            <Eye />
                          </Button>
                          {period.status === 'Open' && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleSetPeriodStatus(period, 'close')}
                              disabled={processingPeriod === period.id}
                              title="Close Period"
                              className="text-red-700"
                            >
                              <Lock />
                            </Button>
                          )}
                          {period.status === 'Closed' && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleSetPeriodStatus(period, 'reopen')}
                                disabled={processingPeriod === period.id}
                                title="Reopen Period"
                              >
                                <Unlock />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleSetPeriodStatus(period, 'lock')}
                                disabled={processingPeriod === period.id}
                                title="Lock Period (final)"
                              >
                                <Shield />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {checklistPeriod && (
                <PeriodCloseChecklist
                  key={checklistPeriod.id}
                  periodId={checklistPeriod.id}
                  periodName={checklistPeriod.periodName}
                  isOpen={checklistPeriod.status === 'Open'}
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* New Financial Year Modal */}
      {showNewYearModal && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-md">
            <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
              <div className="flex items-center gap-3">
                <Calendar className="w-4 h-4" />
                <h2 className="text-base font-semibold">New Financial Year</h2>
              </div>
              <button
                onClick={() => setShowNewYearModal(false)}
                className="text-gray-900 hover:bg-purple-700 p-2 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Year Code *</label>
                <input
                  type="text"
                  value={newYear.yearCode}
                  onChange={(e) => setNewYear({ ...newYear, yearCode: e.target.value })}
                  placeholder="FY2026"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Year Name</label>
                <input
                  type="text"
                  value={newYear.yearName}
                  onChange={(e) => setNewYear({ ...newYear, yearName: e.target.value })}
                  placeholder="Financial Year 2026"
                  className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Start Date *</label>
                  <input
                    type="date"
                    value={newYear.startDate}
                    onChange={(e) => setNewYear({ ...newYear, startDate: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">End Date *</label>
                  <input
                    type="date"
                    value={newYear.endDate}
                    onChange={(e) => setNewYear({ ...newYear, endDate: e.target.value })}
                    className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                  />
                </div>
              </div>
            </div>
            <div className="bg-gray-50 px-3 py-2 flex justify-end gap-3 border-t">
              <Button
                variant="outline"
                onClick={() => setShowNewYearModal(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleCreateYear}
                disabled={creatingYear}
              >
                <Save />
                {creatingYear ? 'Creating...' : 'Create Year'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Financial Year Details Modal */}
      {detailYear && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-lg">
            <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
              <div className="flex items-center gap-3">
                <Calendar className="w-4 h-4" />
                <h2 className="text-base font-semibold">{detailYear.yearName}</h2>
              </div>
              <button
                onClick={() => setDetailYear(null)}
                className="text-gray-900 hover:bg-purple-700 p-2 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 space-y-2">
              <div className="grid grid-cols-2 gap-2 text-sm">
                <div><p className="text-gray-500">Year Code</p><p className="font-semibold text-gray-900">{detailYear.yearCode}</p></div>
                <div><p className="text-gray-500">Status</p><p className="font-semibold text-gray-900">{detailYear.status}</p></div>
                <div><p className="text-gray-500">Start Date</p><p className="font-semibold text-gray-900">{detailYear.startDate}</p></div>
                <div><p className="text-gray-500">End Date</p><p className="font-semibold text-gray-900">{detailYear.endDate}</p></div>
                <div><p className="text-gray-500">Total Periods</p><p className="font-semibold text-gray-900">{detailYear.periodsCount}</p></div>
                <div><p className="text-gray-500">Open Periods</p><p className="font-semibold text-green-600">{detailYear.openPeriodsCount}</p></div>
              </div>
              <div>
                <p className="text-sm font-semibold text-gray-700 mb-2">Periods</p>
                <div className="max-h-64 overflow-y-auto border border-gray-200 rounded-lg divide-y">
                  {periods.filter((p) => p.yearCode === detailYear.yearCode).map((p) => (
                    <div key={p.id} className="flex items-center justify-between px-3 py-2 text-sm">
                      <span className="text-gray-900">{p.periodName}</span>
                      <span className={`px-1.5 py-0.5 rounded text-xs font-semibold border ${getStatusColor(p.status)}`}>{p.status}</span>
                    </div>
                  ))}
                  {periods.filter((p) => p.yearCode === detailYear.yearCode).length === 0 && (
                    <div className="px-3 py-2 text-sm text-gray-500">No periods defined.</div>
                  )}
                </div>
                <div className="flex justify-end gap-2 mt-3">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => yearAction(detailYear, 'generate')}
                  >
                    Create monthly periods
                  </Button>
                  {detailYear.status === 'Open' && (
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => yearAction(detailYear, 'close')}
                    >
                      Close year
                    </Button>
                  )}
                </div>
              </div>
            </div>
            <div className="bg-gray-50 px-3 py-2 flex justify-end border-t">
              <Button
                variant="outline"
                onClick={() => setDetailYear(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Financial Period Details Modal */}
      {detailPeriod && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-md">
            <div className="p-3 flex items-center justify-between bg-white border-b border-gray-200 text-gray-900">
              <div className="flex items-center gap-3">
                <Calendar className="w-4 h-4" />
                <h2 className="text-base font-semibold">{detailPeriod.periodName}</h2>
              </div>
              <button
                onClick={() => setDetailPeriod(null)}
                className="text-gray-900 hover:bg-blue-700 p-2 rounded-lg transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 grid grid-cols-2 gap-2 text-sm">
              <div><p className="text-gray-500">Period Code</p><p className="font-semibold text-gray-900">{detailPeriod.periodCode}</p></div>
              <div><p className="text-gray-500">Type</p><p className="font-semibold text-gray-900">{detailPeriod.periodType}</p></div>
              <div><p className="text-gray-500">Financial Year</p><p className="font-semibold text-gray-900">{detailPeriod.yearCode}</p></div>
              <div><p className="text-gray-500">Status</p><p className="font-semibold text-gray-900">{detailPeriod.status}</p></div>
              <div><p className="text-gray-500">Start Date</p><p className="font-semibold text-gray-900">{detailPeriod.startDate}</p></div>
              <div><p className="text-gray-500">End Date</p><p className="font-semibold text-gray-900">{detailPeriod.endDate}</p></div>
              <div><p className="text-gray-500">Transactions</p><p className="font-semibold text-gray-900">{detailPeriod.transactionsCount}</p></div>
              <div><p className="text-gray-500">Current</p><p className="font-semibold text-gray-900">{detailPeriod.isCurrent ? 'Yes' : 'No'}</p></div>
            </div>
            <div className="bg-gray-50 px-3 py-2 flex justify-end border-t">
              <Button
                variant="outline"
                onClick={() => setDetailPeriod(null)}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
