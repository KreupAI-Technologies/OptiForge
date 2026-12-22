'use client';

import React, { useState, useEffect } from 'react';
import {
  Package, TrendingUp, DollarSign, Users, BarChart3, Plus, Edit, Trash2, Download, RefreshCw, AlertCircle, CheckCircle, Target, PieChart
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { procurementCategoryService, type CategoryOverview } from '@/services/procurement-category.service';
import { money } from '@/components/ui/LiveTabShell';
import {
  AssignSuppliersModal,
  BudgetForecastModal,
  CategoryAnalyticsModal,
  SetBudgetModal,
} from './CategoryManagementModals';
import { exportToCsv } from '@/lib/export';
import {
  LineChart, Line, BarChart, Bar, PieChart as RePieChart, Pie,
  Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  AreaChart, Area
} from 'recharts';

export interface Category {
  id: string;
  name: string;
  description: string;
  budget: number;
  spent: number;
  suppliers: number;
  items: number;
  status: 'active' | 'inactive' | 'planning';
  manager: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  savingsTarget: number;
  actualSavings: number;
  /** Spent / budget in %, null when no budget is set. */
  utilization: number | null;
  orders: number;
  activeInitiatives: number;
}

const pctOf = (a: number, b: number) => (b ? (a / b) * 100 : null);
const fmtPct = (n: number | null) => (n === null ? '—' : `${n.toFixed(0)}%`);
const SERIES_COLORS = ['#3B82F6', '#10B981', '#F59E0B'];

const CategoryManagement: React.FC = () => {
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const [overview, setOverview] = useState<CategoryOverview | null>(null);

  // Categories — real fetch from the procurement category service (NestJS
  // domain backend). Backend returns raw ORM shape; map onto the Category
  // model. Renders fine with an empty array until the table is seeded.
  const [categories, setCategories] = useState<Category[]>([]);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [suppliersFor, setSuppliersFor] = useState<Category | null>(null);
  const [budgetFor, setBudgetFor] = useState<Category | null>(null);
  const [analyticsFor, setAnalyticsFor] = useState<Category | null>(null);
  const [forecastOpen, setForecastOpen] = useState(false);
  const router = useRouter();

  const loadCategories = React.useCallback(async () => {
    try {
      const [raw, live] = await Promise.all([
        procurementCategoryService.getCategories() as Promise<any[]>,
        procurementCategoryService.getOverview(),
      ]);
      setOverview(live);
      const byId = new Map((live.categories ?? []).map((r) => [r.id, r]));
      const mapped: Category[] = raw.map((c) => ({
        id: c.id,
        name: c.name ?? '',
        description: c.description ?? '',
        budget: Number(c.budget ?? 0),
        // Spend and savings are live figures, not the stored columns.
        spent: byId.get(c.id)?.spentYtd ?? 0,
        suppliers: Number(c.suppliers ?? 0),
        items: Number(c.items ?? 0),
        status: (c.status ?? 'active') as Category['status'],
        manager: c.manager ?? '',
        priority: (c.priority ?? 'medium') as Category['priority'],
        savingsTarget: Number(c.savingsTarget ?? 0),
        actualSavings: byId.get(c.id)?.actualSavings ?? 0,
        utilization: byId.get(c.id)?.utilization ?? null,
        orders: byId.get(c.id)?.orders ?? 0,
        activeInitiatives: byId.get(c.id)?.activeInitiatives ?? 0,
      }));
      setCategories(mapped);
    } catch (err) {
      setCategories([]);
      setActionError(err instanceof Error ? err.message : 'Failed to load categories');
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  // Monthly spend of the three largest categories (by spend this year).
  const topThree = [...categories].sort((a, b) => b.spent - a.spent).slice(0, 3).filter((c) => c.spent > 0);
  const categoryPerformance = (overview?.categories[0]?.monthly ?? []).map((m, i) => {
    const row: Record<string, string | number> = { month: m.month };
    for (const c of topThree) {
      row[c.name] = overview?.categories.find((r) => r.id === c.id)?.monthly[i]?.spend ?? 0;
    }
    return row;
  });
  const totalTarget = categories.reduce((sum, c) => sum + (Number(c.savingsTarget) || 0), 0);
  const totalAchieved = categories.reduce((sum, c) => sum + (Number(c.actualSavings) || 0), 0);
  const attention = categories.flatMap((c) => {
    const out: { name: string; issue: string; severity: 'high' | 'medium' | 'low' }[] = [];
    if (c.utilization !== null && c.utilization > 90)
      out.push({ name: c.name, issue: `Budget ${Number(c.utilization ?? 0).toFixed(0)}% used`, severity: c.utilization > 100 ? 'high' : 'medium' });
    if (!c.budget) out.push({ name: c.name, issue: 'No budget set', severity: 'low' });
    if (!c.suppliers) out.push({ name: c.name, issue: 'No suppliers assigned, so no spend is measured', severity: 'low' });
    return out;
  });

  const getPriorityColor = (priority: string): string => {
    switch (priority) {
      case 'critical': return 'text-red-600 bg-red-100';
      case 'high': return 'text-orange-600 bg-orange-100';
      case 'medium': return 'text-yellow-600 bg-yellow-100';
      case 'low': return 'text-green-600 bg-green-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const getStatusColor = (status: string): string => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-800';
      case 'inactive': return 'bg-gray-100 text-gray-800';
      case 'planning': return 'bg-blue-100 text-blue-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  // Handler functions
  const handleCreateCategory = async () => {
    const name = window.prompt('New category name')?.trim();
    if (!name) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await procurementCategoryService.createCategory({ name, status: 'active', priority: 'medium' });
      await loadCategories();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to create category');
    } finally {
      setActionBusy(false);
    }
  };

  const handleEditCategory = async (category: Category) => {
    const name = window.prompt('Category name', category.name)?.trim();
    if (!name) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await procurementCategoryService.updateCategory(category.id, { name });
      await loadCategories();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : `Failed to update ${category.name}`);
    } finally {
      setActionBusy(false);
    }
  };

  const handleAssignSuppliers = (category: Category) => {
    setSuppliersFor(category);
  };

  const handleSetBudget = (category: Category) => {
    setBudgetFor(category);
  };

  const handleViewAnalytics = (category: Category) => {
    setAnalyticsFor(category);
  };

  const handleDeleteCategory = async (category: Category) => {
    if (!confirm(`Delete category "${category.name}"? This removes it from the procurement category list.`)) return;
    setActionBusy(true);
    setActionError(null);
    try {
      await procurementCategoryService.deleteCategory(category.id);
      await loadCategories();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : `Failed to delete ${category.name}`);
    } finally {
      setActionBusy(false);
    }
  };

  const handleExportReport = () => {
    if (!categories.length) {
      setActionError('No categories to export.');
      return;
    }
    exportToCsv(
      `procurement-categories-${new Date().toISOString().slice(0, 10)}.csv`,
      categories.map((c) => ({
        name: c.name,
        description: c.description,
        manager: c.manager,
        status: c.status,
        priority: c.priority,
        budget: c.budget,
        spentThisYear: c.spent,
        utilizationPct: c.utilization ?? '',
        suppliers: c.suppliers,
        items: c.items,
        savingsTarget: c.savingsTarget,
        actualSavings: c.actualSavings,
      })),
    );
  };

  // Category strategies are sourcing strategies filed under the category.
  const handleManageStrategies = () => {
    router.push('/procurement/strategic-sourcing');
  };

  const handleBudgetForecast = () => {
    setForecastOpen(true);
  };

  const handleRefresh = async () => {
    setActionBusy(true);
    setActionError(null);
    try {
      await loadCategories();
    } finally {
      setActionBusy(false);
    }
  };

  return (
    <div className="p-6">
      {actionError && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
      )}
      {actionBusy && (
        <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700">Processing...</div>
      )}
      {/* Header */}
      <div className="mb-3">
        <div className="flex justify-between items-center">
          <div>
            <h2 className="text-2xl font-bold mb-2">Category Management System</h2>
            <p className="text-gray-600">Strategic management of procurement categories</p>
          </div>
          <div className="flex space-x-2">
            <button
              onClick={handleCreateCategory}
              className="flex items-center space-x-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
              title="Create Category"
            >
              <Plus className="h-4 w-4" />
              <span>Create Category</span>
            </button>
            <button
              onClick={handleManageStrategies}
              className="flex items-center space-x-2 px-4 py-2 bg-purple-500 text-white rounded-lg hover:bg-purple-600 transition-colors"
              title="Manage Strategies"
            >
              <Target className="h-4 w-4" />
              <span>Strategies</span>
            </button>
            <button
              onClick={handleBudgetForecast}
              className="flex items-center space-x-2 px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors"
              title="Budget Forecast"
            >
              <TrendingUp className="h-4 w-4" />
              <span>Forecast</span>
            </button>
            <button
              onClick={handleExportReport}
              className="flex items-center space-x-2 px-4 py-2 bg-white text-indigo-600 border border-indigo-600 rounded-lg hover:bg-indigo-50 transition-colors"
              title="Export Report"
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
            <Package className="h-8 w-8 text-blue-500" />
            <span className="text-sm text-gray-500">Active</span>
          </div>
          <p className="text-2xl font-bold">{categories.filter(c => c.status === 'active').length}</p>
          <p className="text-sm text-gray-600">Active Categories</p>
        </div>
        <div className="bg-white rounded-lg shadow p-3">
          <div className="flex items-center justify-between mb-2">
            <DollarSign className="h-8 w-8 text-green-500" />
            <span className="text-sm text-gray-500">{money(categories.reduce((s, c) => s + (Number(c.spent) || 0), 0))} spent</span>
          </div>
          <p className="text-2xl font-bold">{money(categories.reduce((sum, cat) => sum + (Number(cat.budget) || 0), 0))}</p>
          <p className="text-sm text-gray-600">Total Category Budget</p>
        </div>
        <div className="bg-white rounded-lg shadow p-3">
          <div className="flex items-center justify-between mb-2">
            <Users className="h-8 w-8 text-purple-500" />
            <span className="text-sm text-gray-500">Total</span>
          </div>
          <p className="text-2xl font-bold">{categories.reduce((sum, cat) => sum + (Number(cat.suppliers) || 0), 0)}</p>
          <p className="text-sm text-gray-600">Assigned Suppliers</p>
        </div>
        <div className="bg-white rounded-lg shadow p-3">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-8 w-8 text-orange-500" />
            <span className="text-sm text-gray-500">Achieved</span>
          </div>
          <p className="text-2xl font-bold">{money(totalAchieved)}</p>
          <p className="text-sm text-gray-600">
            Savings from initiatives{totalTarget ? ` (${fmtPct(pctOf(totalAchieved, totalTarget))} of target)` : ''}
          </p>
        </div>
      </div>

      {/* Needs attention, from budgets and supplier assignments */}
      {attention.length > 0 && (
        <div className="bg-white rounded-lg shadow p-3 mb-3">
          <h3 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-orange-600" />
            Needs Attention
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {attention.slice(0, 8).map((a, idx) => (
              <div key={idx} className="flex items-start gap-2 text-sm">
                <span
                  className={`w-2 h-2 rounded-full mt-1.5 ${
                    a.severity === 'high' ? 'bg-red-500' : a.severity === 'medium' ? 'bg-orange-500' : 'bg-yellow-500'
                  }`}
                ></span>
                <div className="flex-1">
                  <span className="font-medium text-gray-900">{a.name}</span>
                  <span className="text-gray-600"> · {a.issue}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex gap-1 mb-3 border-b">
        {['overview', 'categories', 'performance', 'budget'].map((tab) => (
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

      {/* Categories Table */}
      {activeTab === 'categories' && (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="px-3 py-2 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">Category Portfolio</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Category</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Manager</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Budget</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Spent</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Utilization</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Suppliers</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Savings</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Priority</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {categories.map((category) => (
                  <tr key={category.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div>
                        <div className="text-sm font-medium text-gray-900">{category.name}</div>
                        <div className="text-xs text-gray-500">{category.description}</div>
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">{category.manager}</td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                      {category.budget ? money(category.budget) : <span className="text-gray-400">not set</span>}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
                      {money(category.spent)}
                      <div className="text-xs text-gray-500">{category.orders} POs this year</div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="w-16 bg-gray-200 rounded-full h-2 mr-2">
                          <div
                            className={`h-2 rounded-full ${
                              (category.utilization ?? 0) > 90
                                ? 'bg-red-500'
                                : (category.utilization ?? 0) > 75
                                ? 'bg-yellow-500'
                                : 'bg-green-500'
                            }`}
                            style={{ width: `${Math.min(category.utilization ?? 0, 100)}%` }}
                          ></div>
                        </div>
                        <span className="text-sm text-gray-700">{fmtPct(category.utilization)}</span>
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">{category.suppliers}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">
                        {money(category.actualSavings)}
                      </div>
                      <div className={`text-xs ${
                        category.actualSavings >= category.savingsTarget ? 'text-green-600' : 'text-red-600'
                      }`}>
                        {category.savingsTarget ? `${fmtPct(pctOf(category.actualSavings, category.savingsTarget))} of target` : 'no target'}
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${getPriorityColor(category.priority)}`}>
                        {category.priority}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={`px-2 py-1 inline-flex text-xs leading-5 font-semibold rounded-full ${getStatusColor(category.status)}`}>
                        {category.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => handleEditCategory(category)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-blue-300 bg-blue-50 rounded-lg hover:bg-blue-100 text-sm transition-colors"
                          title="Edit Category"
                        >
                          <Edit className="w-4 h-4 text-blue-600" />
                          <span className="text-blue-700">Edit</span>
                        </button>
                        <button
                          onClick={() => handleAssignSuppliers(category)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-purple-300 bg-purple-50 rounded-lg hover:bg-purple-100 text-sm transition-colors"
                          title="Assign Suppliers"
                        >
                          <Users className="w-4 h-4 text-purple-600" />
                          <span className="text-purple-700">Suppliers</span>
                        </button>
                        <button
                          onClick={() => handleSetBudget(category)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-green-300 bg-green-50 rounded-lg hover:bg-green-100 text-sm transition-colors"
                          title="Set Budget"
                        >
                          <DollarSign className="w-4 h-4 text-green-600" />
                          <span className="text-green-700">Budget</span>
                        </button>
                        <button
                          onClick={() => handleViewAnalytics(category)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-indigo-300 bg-indigo-50 rounded-lg hover:bg-indigo-100 text-sm transition-colors"
                          title="View Analytics"
                        >
                          <BarChart3 className="w-4 h-4 text-indigo-600" />
                          <span className="text-indigo-700">Analytics</span>
                        </button>
                        <button
                          onClick={() => handleDeleteCategory(category)}
                          disabled={actionBusy}
                          className="inline-flex items-center gap-1.5 px-3 py-2 border border-red-300 bg-red-50 rounded-lg hover:bg-red-100 text-sm transition-colors disabled:opacity-50"
                          title="Delete Category"
                        >
                          <Trash2 className="w-4 h-4 text-red-600" />
                          <span className="text-red-700">Delete</span>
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

      {/* Performance Charts */}
      {activeTab === 'performance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          <div className="bg-white rounded-lg shadow p-3">
            <h4 className="font-semibold mb-2">Monthly Spend, Largest Categories (assigned suppliers)</h4>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={categoryPerformance}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis tickFormatter={(v) => money(v)} />
                <Tooltip formatter={(v: number) => money(v)} />
                <Legend />
                {topThree.map((c, i) => (
                  <Area key={c.id} type="monotone" dataKey={c.name} stackId="1" stroke={SERIES_COLORS[i]} fill={SERIES_COLORS[i]} fillOpacity={0.6} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-lg shadow p-3">
            <h4 className="font-semibold mb-2">Budget Utilization by Category</h4>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={categories.filter((c) => c.utilization !== null).map(cat => ({
                name: (cat.name ?? '').split(' ')[0],
                utilization: cat.utilization,
              }))}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="utilization" fill="#3B82F6" name="Budget used %" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-lg shadow p-3">
            <h4 className="font-semibold mb-2">Savings Performance</h4>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={categories.map(cat => ({
                name: (cat.name ?? '').split(' ')[0],
                target: cat.savingsTarget,
                actual: cat.actualSavings
              }))}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="target" fill="#E5E7EB" name="Target" />
                <Bar dataKey="actual" fill="#10B981" name="Achieved" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-lg shadow p-3">
            <h4 className="font-semibold mb-2">Category Budget Distribution</h4>
            <ResponsiveContainer width="100%" height={300}>
              <RePieChart>
                <Pie
                  data={categories.map(cat => ({
                    name: cat.name,
                    value: cat.budget,
                    color: ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'][categories.indexOf(cat) % 6]
                  }))}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name.split(' ')[0]}: ${(percent * 100).toFixed(0)}%`}
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {categories.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'][index % 6]} />
                  ))}
                </Pie>
                <Tooltip />
              </RePieChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Budget Overview */}
      {activeTab === 'budget' && (
        <div className="space-y-3">
          <div className="bg-white rounded-lg shadow p-3">
            <h4 className="font-semibold mb-2">Budget vs. Spend Analysis</h4>
            <div className="space-y-2">
              {categories.map((category) => (
                <div key={category.id} className="border-b pb-4 last:border-b-0">
                  <div className="flex justify-between items-center mb-2">
                    <div>
                      <span className="font-medium">{category.name}</span>
                      <span className="text-sm text-gray-500 ml-2">Budget: {category.budget ? money(category.budget) : 'not set'}</span>
                    </div>
                    <div className="text-right">
                      <span className="font-medium">{money(category.spent)}</span>
                      <span className="text-sm text-gray-500 ml-2">({fmtPct(category.utilization)})</span>
                    </div>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3">
                    <div
                      className={`h-3 rounded-full ${
                        (category.utilization ?? 0) > 95
                          ? 'bg-red-500'
                          : (category.utilization ?? 0) > 80
                          ? 'bg-yellow-500'
                          : 'bg-green-500'
                      }`}
                      style={{ width: `${Math.min(category.utilization ?? 0, 100)}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="bg-white rounded-lg shadow p-3">
              <h4 className="font-semibold mb-2">Quarterly Spend vs Budget ({overview?.year ?? ''}, category budgets / 4)</h4>
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={overview?.quarterly ?? []}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="quarter" />
                  <YAxis tickFormatter={(v) => money(v)} />
                  <Tooltip formatter={(v: number) => money(v)} />
                  <Legend />
                  <Line type="monotone" dataKey="budget" stroke="#9CA3AF" strokeWidth={2} name="Budget" />
                  <Line type="monotone" dataKey="spent" stroke="#3B82F6" strokeWidth={2} name="Actual Spend" />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-white rounded-lg shadow p-3">
              <h4 className="font-semibold mb-2">Budget Alerts</h4>
              <div className="space-y-3">
                {categories.filter(cat => (cat.utilization ?? 0) > 80).map((category) => (
                  <div key={category.id} className={`p-3 rounded-lg ${
                    (category.utilization ?? 0) > 95 ? 'bg-red-50 border border-red-200' : 'bg-yellow-50 border border-yellow-200'
                  }`}>
                    <div className="flex items-start">
                      <AlertCircle className={`h-5 w-5 mt-0.5 mr-3 ${
                        (category.utilization ?? 0) > 95 ? 'text-red-500' : 'text-yellow-500'
                      }`} />
                      <div className="flex-1">
                        <p className="font-medium text-sm">{category.name}</p>
                        <p className="text-xs text-gray-600 mt-1">
                          {fmtPct(category.utilization)} of budget used
                          {(category.utilization ?? 0) > 95 && ' - Immediate action required'}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
                {categories.filter(cat => (cat.utilization ?? 0) > 80).length === 0 && (
                  <div className="p-4 bg-green-50 border border-green-200 rounded-lg text-center">
                    <CheckCircle className="h-6 w-6 text-green-500 mb-2" />
                    <p className="text-sm text-gray-600">All categories within budget thresholds</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="space-y-3">
          {/* Quick Stats */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-white rounded-lg shadow p-3">
              <h4 className="font-semibold mb-2">Top Performing Categories</h4>
              <div className="space-y-3">
                {categories.filter((c) => c.savingsTarget > 0).length === 0 && (
                  <p className="text-sm text-gray-500">No category has a savings target yet.</p>
                )}
                {[...categories]
                  .filter((c) => c.savingsTarget > 0)
                  .sort((a, b) => (b.actualSavings / b.savingsTarget) - (a.actualSavings / a.savingsTarget))
                  .slice(0, 3)
                  .map((cat, idx) => (
                    <div key={cat.id} className="flex items-center justify-between">
                      <div className="flex items-center">
                        <span className="w-6 h-6 rounded-full bg-green-100 text-green-600 flex items-center justify-center text-xs font-bold mr-2">
                          {idx + 1}
                        </span>
                        <span className="text-sm font-medium">{cat.name}</span>
                      </div>
                      <span className="text-sm text-green-600 font-medium">
                        {fmtPct(pctOf(cat.actualSavings, cat.savingsTarget))}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-3">
              <h4 className="font-semibold mb-2">Budget Alerts</h4>
              <div className="space-y-2">
                <div className="flex items-center justify-between p-2 bg-red-50 rounded">
                  <span className="text-sm">Over 90% utilized</span>
                  <span className="text-sm font-bold text-red-600">
                    {categories.filter(c => (c.utilization ?? 0) > 90).length}
                  </span>
                </div>
                <div className="flex items-center justify-between p-2 bg-yellow-50 rounded">
                  <span className="text-sm">75-90% utilized</span>
                  <span className="text-sm font-bold text-yellow-600">
                    {categories.filter(c => (c.utilization ?? 0) > 75 && (c.utilization ?? 0) <= 90).length}
                  </span>
                </div>
                <div className="flex items-center justify-between p-2 bg-green-50 rounded">
                  <span className="text-sm">Below 75%</span>
                  <span className="text-sm font-bold text-green-600">
                    {categories.filter(c => c.utilization !== null && c.utilization <= 75).length}
                  </span>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow p-3">
              <h4 className="font-semibold mb-2">Savings Summary</h4>
              <div className="space-y-2">
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Target</span>
                  <span className="text-sm font-medium">
                    {money(totalTarget)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Achieved</span>
                  <span className="text-sm font-medium">
                    {money(totalAchieved)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t">
                  <span className="text-sm font-semibold">Achievement</span>
                  <span className={`text-sm font-bold ${totalTarget && totalAchieved >= totalTarget ? 'text-green-600' : 'text-orange-600'}`}>
                    {fmtPct(pctOf(totalAchieved, totalTarget))}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      <AssignSuppliersModal
        category={suppliersFor}
        onClose={() => setSuppliersFor(null)}
        onSaved={() => void loadCategories()}
      />
      <SetBudgetModal
        category={budgetFor}
        onClose={() => setBudgetFor(null)}
        onSaved={() => void loadCategories()}
      />
      <CategoryAnalyticsModal category={analyticsFor} onClose={() => setAnalyticsFor(null)} />
      <BudgetForecastModal
        open={forecastOpen}
        categories={categories}
        onClose={() => setForecastOpen(false)}
      />
    </div>
  );
};

export default CategoryManagement;
