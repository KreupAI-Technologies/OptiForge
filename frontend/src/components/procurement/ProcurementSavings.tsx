'use client';

import { percentOf, percentText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import {
  DollarSign, TrendingUp, Target, Zap, BarChart3, Plus, Edit, Trash2, Download, RefreshCw, CheckCircle, AlertCircle, FileText, Star, Activity
} from 'lucide-react';
import { procurementSavingsService } from '@/services/procurement-savings.service';
import { procurementPagesService } from '@/services/procurement-pages.service';
import { exportToCsv } from '@/lib/export';
import { money } from '@/components/ui/LiveTabShell';
import { ComparePeriodsModal, SavingsBaselinesModal } from './ProcurementSavingsModals';
import {
  Line, BarChart, Bar, PieChart as RePieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ComposedChart
} from 'recharts';

export interface SavingsInitiative {
  id: string;
  name: string;
  category: string;
  type: 'price-reduction' | 'volume-consolidation' | 'process-improvement' | 'demand-management' | 'supplier-negotiation';
  targetSavings: number;
  actualSavings: number;
  status: 'active' | 'completed' | 'on-hold' | 'cancelled';
  owner: string;
  startDate: string;
  endDate: string;
  progress: number;
  /** From the last Calculate run (baseline vs current cost), 0 when never calculated. */
  projectedSavings: number;
  updatedAt: string;
}

const ProcurementSavings: React.FC = () => {
  const [activeTab, setActiveTab] = useState('overview');

  // Savings initiatives — real fetch from the procurement savings service
  // (NestJS domain backend). Backend returns raw ORM shape; map onto the
  // SavingsInitiative model by best-fit. Derived totals via .reduce work fine
  // with an empty array until the table is seeded.
  const [savingsInitiatives, setSavingsInitiatives] = useState<SavingsInitiative[]>([]);

  const loadInitiatives = React.useCallback(async () => {
    try {
      const raw = (await procurementSavingsService.getInitiatives()) as any[];
      const target = (i: any) => Number(i.targetSavings ?? 0);
      const actual = (i: any) => Number(i.actualSavings ?? 0);
      const mapped: SavingsInitiative[] = raw.map((i) => {
        const t = target(i);
        const a = actual(i);
        return {
          id: i.id,
          name: i.title ?? '',
          category: i.category ?? '',
          type: (i.type ?? 'price-reduction') as SavingsInitiative['type'],
          targetSavings: t,
          actualSavings: a,
          status: (i.status ?? 'active') as SavingsInitiative['status'],
          owner: i.owner ?? '',
          startDate: i.startDate ?? '',
          endDate: i.endDate ?? '',
          progress: t > 0 ? Math.min(percentOf(a, t), 100) : 0,
          projectedSavings: Number(i.projectedSavings ?? 0),
          updatedAt: String(i.updatedAt ?? ''),
        };
      });
      setSavingsInitiatives(mapped);
    } catch {
      setSavingsInitiatives([]);
    }
  }, []);

  useEffect(() => {
    loadInitiatives();
  }, [loadInitiatives]);

  // Monthly savings — sourced from procurement savings insights API
  const [monthlySavings, setMonthlySavings] = useState<
    { month: string; target: number; actual: number; cumulative: number }[]
  >([]);

  // Savings by type — sourced from procurement savings insights API
  const [savingsByType, setSavingsByType] = useState<
    { type: string; savings: number; percentage: number; initiatives: number }[]
  >([]);

  // Savings by category — sourced from procurement savings insights API
  const [savingsByCategory, setSavingsByCategory] = useState<
    { category: string; savings: number; target: number; achievement: number }[]
  >([]);

  useEffect(() => {
    (async () => {
      try {
        const data = await procurementPagesService.getSavingsInsights();
        setMonthlySavings(Array.isArray(data?.monthlySavings) ? data.monthlySavings : []);
        setSavingsByType(Array.isArray(data?.savingsByType) ? data.savingsByType : []);
        setSavingsByCategory(Array.isArray(data?.savingsByCategory) ? data.savingsByCategory : []);
      } catch {
        setMonthlySavings([]);
        setSavingsByType([]);
        setSavingsByCategory([]);
      }
    })();
  }, []);

  const getStatusColor = (status: string): string => {
    switch (status) {
      case 'active': return 'bg-blue-100 text-blue-800';
      case 'completed': return 'bg-green-100 text-green-800';
      case 'on-hold': return 'bg-yellow-100 text-yellow-800';
      case 'cancelled': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  const getSavingsTypeColor = (type: string): string => {
    const colors: { [key: string]: string } = {
      'price-reduction': 'bg-green-100 text-green-800',
      'volume-consolidation': 'bg-blue-100 text-blue-800',
      'process-improvement': 'bg-purple-100 text-purple-800',
      'demand-management': 'bg-orange-100 text-orange-800',
      'supplier-negotiation': 'bg-indigo-100 text-indigo-800'
    };
    return colors[type] || 'bg-gray-100 text-gray-800';
  };

  const totalTargetSavings = savingsInitiatives.reduce((sum, i) => sum + (Number(i.targetSavings) || 0), 0);
  const totalActualSavings = savingsInitiatives.reduce((sum, i) => sum + (Number(i.actualSavings) || 0), 0);
  const totalInitiatives = savingsInitiatives.length;

  // Status of the initiative portfolio, from the initiatives themselves.
  const today = new Date().toISOString().slice(0, 10);
  const live = savingsInitiatives.filter((i) => i.status !== 'cancelled');
  const active = live.filter((i) => i.status === 'active');
  const completed = live.filter((i) => i.status === 'completed');
  const onHold = live.filter((i) => i.status === 'on-hold');
  const overdue = active.filter((i) => i.endDate && i.endDate.slice(0, 10) < today);
  const remaining = (rows: SavingsInitiative[]) => rows.reduce((n, i) => n + Math.max(0, i.targetSavings - i.actualSavings), 0);
  const projected = active.reduce((n, i) => n + (Number(i.projectedSavings) || 0), 0);
  const best = live
    .filter((i) => i.targetSavings > 0)
    .sort((a, b) => b.actualSavings / b.targetSavings - a.actualSavings / a.targetSavings)[0];
  const achievementPct = totalTargetSavings ? percentOf(totalActualSavings, totalTargetSavings) : null;

  const [calculating, setCalculating] = useState(false);
  const [baselinesOpen, setBaselinesOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);

  // Handler functions
  // Recompute realized/projected savings for every loaded initiative via the
  // backend calculator (POST /procurement/savings-initiatives/:id/calculate),
  // then refresh the list so derived totals reflect the persisted results.
  const handleCalculateSavings = async () => {
    if (!savingsInitiatives.length) {
      alert('No savings initiatives to calculate.');
      return;
    }
    setCalculating(true);
    try {
      await Promise.all(
        savingsInitiatives.map((i) =>
          procurementSavingsService.calculateInitiative(i.id),
        ),
      );
      await loadInitiatives();
    } catch (err) {
      console.error('Failed to calculate savings:', err);
      alert('Failed to calculate savings. Please try again.');
    } finally {
      setCalculating(false);
    }
  };

  // Progress tracking lives on the Tracking tab.
  const handleTrackInitiatives = () => {
    setActiveTab('tracking');
  };

  const handleExportReports = () => {
    if (!savingsInitiatives.length) {
      alert('No savings initiatives to export.');
      return;
    }
    exportToCsv(
      `savings-initiatives-${new Date().toISOString().slice(0, 10)}.csv`,
      savingsInitiatives.map((i) => ({
        id: i.id,
        name: i.name,
        category: i.category,
        type: i.type,
        targetSavings: i.targetSavings,
        actualSavings: i.actualSavings,
        achievementPct: i.targetSavings ? percentText(i.actualSavings, i.targetSavings, 1) : '0',
        progress: i.progress,
        owner: i.owner,
        startDate: i.startDate,
        endDate: i.endDate,
        status: i.status,
      })),
    );
  };

  const handleComparePeriods = () => {
    setCompareOpen(true);
  };

  const handleCreateInitiative = async () => {
    const title = window.prompt('Initiative title:');
    if (!title) return;
    const category = window.prompt('Category (optional):') ?? undefined;
    const targetSavings = Number(window.prompt('Target savings ($):', '0') ?? 0) || 0;
    try {
      await procurementSavingsService.createInitiative({
        title,
        category,
        targetSavings,
        actualSavings: 0,
        status: 'active',
      });
      await loadInitiatives();
    } catch (err) {
      console.error('Failed to create savings initiative:', err);
      alert('Failed to create savings initiative. Please try again.');
    }
  };

  const handleEditInitiative = async (initiative: SavingsInitiative) => {
    const name = window.prompt('Initiative title:', initiative.name)?.trim();
    if (!name) return;
    const actualStr = window.prompt('Actual savings ($):', String(initiative.actualSavings));
    if (actualStr === null) return;
    const actualSavings = Number(actualStr) || 0;
    try {
      await procurementSavingsService.updateInitiative(initiative.id, {
        title: name,
        actualSavings,
      });
      await loadInitiatives();
    } catch (err) {
      console.error('Failed to update savings initiative:', err);
      alert('Failed to update savings initiative. Please try again.');
    }
  };

  const handleDeleteInitiative = async (initiative: SavingsInitiative) => {
    if (!window.confirm(`Delete savings initiative "${initiative.name}"? This cannot be undone.`)) return;
    try {
      await procurementSavingsService.deleteInitiative(initiative.id);
      await loadInitiatives();
    } catch (err) {
      console.error('Failed to delete savings initiative:', err);
      alert('Failed to delete savings initiative. Please try again.');
    }
  };

  const handleAnalyzeTrends = () => {
    // No analytics endpoint exists (savings-initiatives is CRUD only); switch to
    // the analytics tab which renders the already-fetched savings insight charts.
    setActiveTab('analytics');
  };

  const handleManageBaselines = () => {
    setBaselinesOpen(true);
  };

  const handleRefresh = () => {
    void loadInitiatives();
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-3">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold mb-2">Procurement Savings Tracker</h2>
            <p className="text-gray-600">Track and optimize procurement cost savings initiatives</p>
          </div>
          <div className="flex space-x-2">
            <button
              onClick={handleCreateInitiative}
              className="flex items-center space-x-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
              title="Create Initiative"
            >
              <Plus className="h-4 w-4" />
              <span>New Initiative</span>
            </button>
            <button
              onClick={handleCalculateSavings}
              disabled={calculating}
              className="flex items-center space-x-2 px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              title="Calculate Savings"
            >
              <DollarSign className="h-4 w-4" />
              <span>{calculating ? 'Calculating…' : 'Calculate'}</span>
            </button>
            <button
              onClick={handleExportReports}
              className="flex items-center space-x-2 px-4 py-2 bg-white text-indigo-600 border border-indigo-600 rounded-lg hover:bg-indigo-50 transition-colors"
              title="Export Reports"
            >
              <Download className="h-4 w-4" />
              <span>Export</span>
            </button>
            <button
              onClick={handleRefresh}
              className="flex items-center space-x-2 px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
              title="Refresh Data"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
        <div className="bg-white rounded-lg shadow p-3">
          <div className="flex items-center justify-between mb-2">
            <DollarSign className="h-8 w-8 text-green-500" />
            <span className="text-sm text-gray-500">{totalInitiatives} initiatives</span>
          </div>
          <p className="text-2xl font-bold">{money(totalActualSavings)}</p>
          <p className="text-sm text-gray-600">Actual Savings</p>
        </div>
        <div className="bg-white rounded-lg shadow p-3">
          <div className="flex items-center justify-between mb-2">
            <Target className="h-8 w-8 text-blue-500" />
            <span className="text-sm text-gray-500">All initiatives</span>
          </div>
          <p className="text-2xl font-bold">{money(totalTargetSavings)}</p>
          <p className="text-sm text-gray-600">Target Savings</p>
        </div>
        <div className="bg-white rounded-lg shadow p-3">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-8 w-8 text-purple-500" />
            <span className="text-sm text-gray-500">Rate</span>
          </div>
          <p className="text-2xl font-bold">{achievementPct === null ? '—' : `${achievementPct}%`}</p>
          <p className="text-sm text-gray-600">Achievement</p>
        </div>
        <div className="bg-white rounded-lg shadow p-3">
          <div className="flex items-center justify-between mb-2">
            <Zap className="h-8 w-8 text-orange-500" />
            <span className="text-sm text-gray-500">Active</span>
          </div>
          <p className="text-2xl font-bold">{savingsInitiatives.filter(i => i.status === 'active').length}</p>
          <p className="text-sm text-gray-600">Initiatives</p>
        </div>
      </div>

      {/* Portfolio status */}
      <div className="bg-white rounded-lg shadow p-3 mb-3">
        <h2 className="text-lg font-semibold text-gray-900 mb-2 flex items-center gap-2">
          <Activity className="w-5 h-5 text-green-600" />
          Initiative Status
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
          <div className="rounded-lg p-3 border-l-4 border-blue-500 bg-gray-50">
            <div className="text-sm font-medium text-gray-600">Active</div>
            <div className="text-2xl font-bold text-gray-900">{active.length}</div>
            <div className="text-xs text-gray-600 mt-1">{money(remaining(active))} still to save</div>
          </div>
          <div className="rounded-lg p-3 border-l-4 border-green-500 bg-gray-50">
            <div className="text-sm font-medium text-gray-600">Completed</div>
            <div className="text-2xl font-bold text-gray-900">{completed.length}</div>
            <div className="text-xs text-gray-600 mt-1">{money(completed.reduce((n, i) => n + (Number(i.actualSavings) || 0), 0))} saved</div>
          </div>
          <div className="rounded-lg p-3 border-l-4 border-amber-500 bg-gray-50">
            <div className="text-sm font-medium text-gray-600">Past end date, still active</div>
            <div className="text-2xl font-bold text-gray-900">{overdue.length}</div>
            <div className="text-xs text-gray-600 mt-1">
              {overdue.length ? `${money(remaining(overdue))} of target not yet reached` : 'None overdue'}
            </div>
            {overdue.length > 0 && (
              <button onClick={() => setActiveTab('initiatives')} className="mt-1 text-xs text-amber-700 hover:text-amber-800 font-medium">
                Review →
              </button>
            )}
          </div>
          <div className="rounded-lg p-3 border-l-4 border-purple-500 bg-gray-50">
            <div className="text-sm font-medium text-gray-600">Projected by cost tracking</div>
            <div className="text-2xl font-bold text-gray-900">{money(projected)}</div>
            <div className="text-xs text-gray-600 mt-1">Active initiatives, from the last Calculate run</div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-2 text-sm text-gray-700">
          <div className="flex items-start gap-2">
            <Star className="w-4 h-4 text-purple-500 mt-0.5" />
            {best
              ? `Best against target: ${best.name} at ${percentOf(best.actualSavings, best.targetSavings)}%`
              : 'No initiative has a target yet.'}
          </div>
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-yellow-600 mt-0.5" />
            {onHold.length
              ? `${onHold.length} on hold with ${money(remaining(onHold))} of target outstanding`
              : 'Nothing on hold.'}
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-1 mb-3 border-b">
        {['overview', 'initiatives', 'tracking', 'analytics'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 font-medium capitalize transition-colors ${
              activeTab === tab
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Initiatives Table */}
      {activeTab === 'initiatives' && (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="px-3 py-2 border-b border-gray-200 flex justify-between items-center">
            <h3 className="text-lg font-semibold text-gray-900">Savings Initiatives</h3>
            <div className="flex space-x-2">
              <button
                onClick={handleTrackInitiatives}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-gray-300 bg-white rounded-lg hover:bg-gray-50 text-sm transition-colors"
                title="Track Initiatives"
              >
                <Activity className="w-4 h-4 text-gray-600" />
                <span className="text-gray-700">Track</span>
              </button>
              <button
                onClick={handleManageBaselines}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-blue-300 bg-blue-50 rounded-lg hover:bg-blue-100 text-sm transition-colors"
                title="Manage Baselines"
              >
                <FileText className="w-4 h-4 text-blue-600" />
                <span className="text-blue-700">Baselines</span>
              </button>
              <button
                onClick={handleComparePeriods}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-green-300 bg-green-50 rounded-lg hover:bg-green-100 text-sm transition-colors"
                title="Compare Periods"
              >
                <BarChart3 className="w-4 h-4 text-green-600" />
                <span className="text-green-700">Compare</span>
              </button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Initiative</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Category</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Target</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actual</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Achievement</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Progress</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Owner</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {savingsInitiatives.map((initiative) => (
                  <tr key={initiative.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div>
                        <div className="text-sm font-medium text-gray-900">{initiative.name}</div>
                        <div className="text-xs text-gray-500">{initiative.id}</div>
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">{initiative.category}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${getSavingsTypeColor(initiative.type)}`}>
                        {(initiative.type ?? '').toUpperCase().replace(/-/g, ' ')}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                      {money(initiative.targetSavings)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                      {money(initiative.actualSavings)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className={`text-sm font-medium ${
                        initiative.actualSavings >= initiative.targetSavings ? 'text-green-600' : 'text-orange-600'
                      }`}>
                        {initiative.targetSavings ? `${percentText(initiative.actualSavings, initiative.targetSavings, 0)}%` : '—'}
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="w-20 bg-gray-200 rounded-full h-2 mr-2">
                          <div
                            className={`h-2 rounded-full ${
                              initiative.progress >= 90
                                ? 'bg-green-500'
                                : initiative.progress >= 75
                                ? 'bg-blue-500'
                                : 'bg-yellow-500'
                            }`}
                            style={{ width: `${initiative.progress}%` }}
                          ></div>
                        </div>
                        <span className="text-sm text-gray-700">{initiative.progress}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">{initiative.owner}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(initiative.status)}`}>
                        {initiative.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleEditInitiative(initiative)}
                          className="inline-flex items-center px-2 py-1 border border-blue-200 text-blue-600 rounded-lg hover:bg-blue-50 text-xs"
                          title="Edit initiative"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDeleteInitiative(initiative)}
                          className="inline-flex items-center px-2 py-1 border border-red-200 text-red-600 rounded-lg hover:bg-red-50 text-xs"
                          title="Delete initiative"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Charts */}
      {(activeTab === 'overview' || activeTab === 'analytics') && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="bg-white rounded-lg shadow p-3">
            <h4 className="font-semibold mb-2">Monthly Savings Trend</h4>
            <ResponsiveContainer width="100%" height={300}>
              <ComposedChart data={monthlySavings}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="target" fill="#E5E7EB" name="Target" />
                <Line type="monotone" dataKey="actual" stroke="#10B981" strokeWidth={2} name="Actual" />
                <Line type="monotone" dataKey="cumulative" stroke="#3B82F6" strokeWidth={2} strokeDasharray="5 5" name="Cumulative" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-lg shadow p-3">
            <h4 className="font-semibold mb-2">Savings by Type</h4>
            <ResponsiveContainer width="100%" height={300}>
              <RePieChart>
                <Pie
                  data={savingsByType.map(t => ({
                    name: t.type,
                    value: t.savings
                  }))}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {savingsByType.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={['#10B981', '#3B82F6', '#8B5CF6', '#F59E0B', '#EF4444'][index % 5]} />
                  ))}
                </Pie>
                <Tooltip />
              </RePieChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-lg shadow p-3">
            <h4 className="font-semibold mb-2">Savings by Category</h4>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={savingsByCategory}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="category" angle={-45} textAnchor="end" height={100} />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="target" fill="#E5E7EB" name="Target" />
                <Bar dataKey="savings" fill="#10B981" name="Actual" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-lg shadow p-3">
            <h4 className="font-semibold mb-2">Target Achievement by Category</h4>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={savingsByCategory} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis type="number" domain={[0, 120]} />
                <YAxis dataKey="category" type="category" width={120} />
                <Tooltip />
                <Legend />
                <Bar dataKey="achievement" fill="#3B82F6" name="Achievement %" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Tracking Tab */}
      {activeTab === 'tracking' && (
        <div className="space-y-3">
          <div className="bg-white rounded-lg shadow p-3">
            <div className="flex justify-between items-center mb-2">
              <h4 className="font-semibold">Initiative Progress Tracking</h4>
              <button
                onClick={handleAnalyzeTrends}
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-purple-300 bg-purple-50 rounded-lg hover:bg-purple-100 text-sm transition-colors"
              >
                <TrendingUp className="w-4 h-4 text-purple-600" />
                <span className="text-purple-700">Analyze Trends</span>
              </button>
            </div>
            <div className="space-y-2">
              {savingsInitiatives.filter(i => i.status === 'active').map((initiative) => (
                <div key={initiative.id} className="border-b pb-4 last:border-b-0">
                  <div className="flex justify-between items-start mb-2">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{initiative.name}</span>
                        <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${getSavingsTypeColor(initiative.type)}`}>
                          {(initiative.type ?? '').replace(/-/g, ' ').toUpperCase()}
                        </span>
                      </div>
                      <p className="text-sm text-gray-500 mt-1">Owner: {initiative.owner} • {initiative.category}</p>
                    </div>
                    <div className="text-right">
                      <div className="font-medium">
                        {money(initiative.actualSavings)} / {money(initiative.targetSavings)}
                      </div>
                      <div className={`text-sm ${
                        initiative.actualSavings >= initiative.targetSavings ? 'text-green-600' : 'text-orange-600'
                      }`}>
                        {percentText(initiative.actualSavings, initiative.targetSavings, 0)}% achieved
                      </div>
                    </div>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3 mb-2">
                    <div
                      className={`h-3 rounded-full ${
                        initiative.progress >= 90
                          ? 'bg-green-500'
                          : initiative.progress >= 75
                          ? 'bg-blue-500'
                          : 'bg-yellow-500'
                      }`}
                      style={{ width: `${initiative.progress}%` }}
                    ></div>
                  </div>
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>Progress: {initiative.progress}%</span>
                    <span>End: {initiative.endDate}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-white rounded-lg shadow p-3">
              <h4 className="font-semibold mb-2">Completed Initiatives</h4>
              <div className="space-y-3">
                {savingsInitiatives.filter(i => i.status === 'completed').map((init) => (
                  <div key={init.id} className="flex items-center justify-between p-3 bg-green-50 border border-green-200 rounded-lg">
                    <div className="flex items-center">
                      <CheckCircle className="h-5 w-5 text-green-600 mr-3" />
                      <div>
                        <p className="font-medium text-sm">{init.name}</p>
                        <p className="text-xs text-gray-600">{init.category}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-green-600">{money(init.actualSavings)}</p>
                      <p className="text-xs text-gray-500">{percentText(init.actualSavings, init.targetSavings, 0)}%</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-3">
              <h4 className="font-semibold mb-2">Performance Summary</h4>
              <div className="space-y-3">
                <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
                  <div className="flex items-center">
                    <Target className="h-5 w-5 text-blue-600 mr-2" />
                    <span className="text-sm font-medium">Target Met/Exceeded</span>
                  </div>
                  <span className="text-sm font-bold text-blue-600">
                    {savingsInitiatives.filter(i => i.actualSavings >= i.targetSavings).length} / {totalInitiatives}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
                  <div className="flex items-center">
                    <Activity className="h-5 w-5 text-purple-600 mr-2" />
                    <span className="text-sm font-medium">On Track (&gt;75%)</span>
                  </div>
                  <span className="text-sm font-bold text-purple-600">
                    {savingsInitiatives.filter(i => i.progress >= 75 && i.status === 'active').length}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 bg-orange-50 rounded-lg">
                  <div className="flex items-center">
                    <AlertCircle className="h-5 w-5 text-orange-600 mr-2" />
                    <span className="text-sm font-medium">Needs Attention (&lt;75%)</span>
                  </div>
                  <span className="text-sm font-bold text-orange-600">
                    {savingsInitiatives.filter(i => i.progress < 75 && i.status === 'active').length}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="space-y-3 mt-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-white rounded-lg shadow p-3">
              <h4 className="font-semibold mb-2">Top Performers</h4>
              <div className="space-y-3">
                {savingsInitiatives
                  .sort((a, b) => (b.actualSavings / b.targetSavings) - (a.actualSavings / a.targetSavings))
                  .slice(0, 3)
                  .map((init, idx) => (
                    <div key={init.id} className="flex items-center justify-between">
                      <div className="flex items-center">
                        <span className="w-6 h-6 rounded-full bg-green-100 text-green-600 flex items-center justify-center text-xs font-bold mr-2">
                          {idx + 1}
                        </span>
                        <div>
                          <p className="text-sm font-medium">{init.name.substring(0, 25)}...</p>
                          <p className="text-xs text-gray-500">{init.category}</p>
                        </div>
                      </div>
                      <span className="text-sm text-green-600 font-medium">
                        {percentText(init.actualSavings, init.targetSavings, 0)}%
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-3">
              <h4 className="font-semibold mb-2">Savings by Type</h4>
              <div className="space-y-2">
                {savingsByType.slice(0, 3).map((type) => (
                  <div key={type.type} className="flex justify-between items-center">
                    <span className="text-sm text-gray-600">{type.type}</span>
                    <div className="text-right">
                      <p className="text-sm font-medium">{money(type.savings)}</p>
                      <p className="text-xs text-gray-500">{type.percentage}%</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-3">
              <h4 className="font-semibold mb-2">Quick Actions</h4>
              <div className="space-y-2">
                <button
                  onClick={handleCalculateSavings}
                  disabled={calculating}
                  className="w-full flex items-center space-x-2 px-4 py-2 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <DollarSign className="h-4 w-4" />
                  <span>{calculating ? 'Calculating…' : 'Calculate Savings'}</span>
                </button>
                <button
                  onClick={handleTrackInitiatives}
                  className="w-full flex items-center space-x-2 px-4 py-2 bg-purple-50 text-purple-700 rounded-lg hover:bg-purple-100 transition-colors"
                >
                  <Activity className="h-4 w-4" />
                  <span>Track Progress</span>
                </button>
                <button
                  onClick={handleAnalyzeTrends}
                  className="w-full flex items-center space-x-2 px-4 py-2 bg-green-50 text-green-700 rounded-lg hover:bg-green-100 transition-colors"
                >
                  <TrendingUp className="h-4 w-4" />
                  <span>Analyze Trends</span>
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-3">
            <h4 className="font-semibold mb-2">Recently Updated Initiatives</h4>
            <div className="space-y-2">
              {savingsInitiatives.length === 0 && <p className="text-sm text-gray-500">No savings initiatives yet.</p>}
              {[...savingsInitiatives]
                .sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
                .slice(0, 5)
                .map((i) => (
                  <div key={i.id} className="flex items-start p-3 bg-gray-50 rounded-lg">
                    {i.status === 'completed' ? (
                      <CheckCircle className="h-5 w-5 text-green-500 mr-3 mt-0.5" />
                    ) : (
                      <Activity className="h-5 w-5 text-blue-500 mr-3 mt-0.5" />
                    )}
                    <div className="flex-1">
                      <p className="text-sm font-medium">{i.name}</p>
                      <p className="text-xs text-gray-500 mt-1">
                        {i.status} · {money(i.actualSavings)} of {money(i.targetSavings)}
                        {i.updatedAt ? ` · updated ${i.updatedAt.slice(0, 10)}` : ''}
                      </p>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
      <SavingsBaselinesModal
        open={baselinesOpen}
        onClose={() => setBaselinesOpen(false)}
        onSaved={() => void loadInitiatives()}
      />
      <ComparePeriodsModal
        open={compareOpen}
        initiatives={savingsInitiatives}
        onClose={() => setCompareOpen(false)}
      />
    </div>
  );
};

export default ProcurementSavings;
