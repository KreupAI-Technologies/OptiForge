'use client';

import React, { useState, useEffect } from 'react';
import {
  Package, TrendingUp, DollarSign, Users, BarChart3, Plus,
  Edit, Trash2, Eye, Download, RefreshCw, AlertCircle,
  CheckCircle, Target, Activity, PieChart, Layers, Tag, Shield,
  FileText, Share2, Filter, Search, ArrowUpRight, ArrowDownRight,
  AlertTriangle, Award
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { procurementCategoryService } from '@/services/procurement-category.service';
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
  AreaChart, Area, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar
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
}

const CategoryManagement: React.FC = () => {
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  // Advanced features state
  const [showRealTimeInsights, setShowRealTimeInsights] = useState(true);
  const [showAIRecommendations, setShowAIRecommendations] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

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
      const raw = (await procurementCategoryService.getCategories()) as any[];
      const mapped: Category[] = raw.map((c) => ({
        id: c.id,
        name: c.name ?? '',
        description: c.description ?? '',
        budget: Number(c.budget ?? 0),
        spent: Number(c.spent ?? 0),
        suppliers: Number(c.suppliers ?? 0),
        items: Number(c.items ?? 0),
        status: (c.status ?? 'active') as Category['status'],
        manager: c.manager ?? '',
        priority: (c.priority ?? 'medium') as Category['priority'],
        savingsTarget: Number(c.savingsTarget ?? 0),
        actualSavings: Number(c.actualSavings ?? 0),
      }));
      setCategories(mapped);
    } catch {
      setCategories([]);
    }
  }, []);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  // Mock data - Category performance
  const categoryPerformance = [
    { month: 'Jul', rawMaterials: 120000, electronics: 65000, office: 15000 },
    { month: 'Aug', rawMaterials: 125000, electronics: 68000, office: 16000 },
    { month: 'Sep', rawMaterials: 118000, electronics: 62000, office: 14000 },
    { month: 'Oct', rawMaterials: 130000, electronics: 70000, office: 17000 },
    { month: 'Nov', rawMaterials: 128000, electronics: 67000, office: 16500 },
    { month: 'Dec', rawMaterials: 135000, electronics: 72000, office: 18000 }
  ];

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
        spent: c.spent,
        utilizationPct: c.budget ? ((c.spent / c.budget) * 100).toFixed(1) : '0',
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
            <span className="text-sm text-gray-500">YTD</span>
          </div>
          <p className="text-2xl font-bold">${(categories.reduce((sum, cat) => sum + cat.budget, 0) / 1000000).toFixed(1)}M</p>
          <p className="text-sm text-gray-600">Total Category Budget</p>
        </div>
        <div className="bg-white rounded-lg shadow p-3">
          <div className="flex items-center justify-between mb-2">
            <Users className="h-8 w-8 text-purple-500" />
            <span className="text-sm text-gray-500">Total</span>
          </div>
          <p className="text-2xl font-bold">{categories.reduce((sum, cat) => sum + cat.suppliers, 0)}</p>
          <p className="text-sm text-gray-600">Assigned Suppliers</p>
        </div>
        <div className="bg-white rounded-lg shadow p-3">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="h-8 w-8 text-orange-500" />
            <span className="text-sm text-gray-500">Achieved</span>
          </div>
          <p className="text-2xl font-bold">${(categories.reduce((sum, cat) => sum + cat.actualSavings, 0) / 1000).toFixed(0)}K</p>
          <p className="text-sm text-gray-600">Total Savings</p>
        </div>
      </div>

      {/* Real-Time Category Insights */}
      {showRealTimeInsights && (
        <div className="bg-gradient-to-r from-blue-50 to-cyan-50 rounded-xl shadow-lg p-3 border border-blue-200 mb-3">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <Activity className="w-6 h-6 text-blue-600" />
                Real-Time Category Intelligence
              </h2>
              <p className="text-sm text-gray-600 mt-1">Live insights into category performance and spending patterns</p>
            </div>
            <div className="flex items-center gap-3">
              {autoRefresh && (
                <span className="flex items-center gap-1 text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full">
                  <RefreshCw className="w-3 h-3 animate-spin" />
                  Live
                </span>
              )}
              <button
                onClick={() => setAutoRefresh(!autoRefresh)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                  autoRefresh ? 'bg-green-600 text-white' : 'bg-white text-gray-700 border border-gray-300'
                }`}
              >
                {autoRefresh ? 'Auto-Refresh ON' : 'Auto-Refresh OFF'}
              </button>
              <button
                onClick={() => setShowRealTimeInsights(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <AlertCircle className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-3">
            <div className="bg-white rounded-lg p-3 border border-blue-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-600">Budget at Risk</span>
                <AlertTriangle className="w-4 h-4 text-orange-500" />
              </div>
              <div className="text-2xl font-bold text-orange-600">$245K</div>
              <div className="text-xs text-gray-500 mt-1">3 categories over 85%</div>
            </div>

            <div className="bg-white rounded-lg p-3 border border-blue-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-600">Savings Achieved</span>
                <TrendingUp className="w-4 h-4 text-green-500" />
              </div>
              <div className="text-2xl font-bold text-green-600">108%</div>
              <div className="text-xs text-green-600 mt-1">Above target by $28K</div>
            </div>

            <div className="bg-white rounded-lg p-3 border border-blue-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-600">Active Initiatives</span>
                <Target className="w-4 h-4 text-purple-500" />
              </div>
              <div className="text-2xl font-bold text-gray-900">14</div>
              <div className="text-xs text-gray-500 mt-1">8 completed this quarter</div>
            </div>

            <div className="bg-white rounded-lg p-3 border border-blue-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-600">Health Score</span>
                <Activity className="w-4 h-4 text-blue-500" />
              </div>
              <div className="text-2xl font-bold text-blue-600">8.4/10</div>
              <div className="text-xs text-blue-600 mt-1">Excellent performance</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <div className="bg-white rounded-lg p-3 border border-blue-100">
              <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <Award className="w-4 h-4 text-green-600" />
                Top Performing Categories
              </h3>
              <div className="space-y-2">
                {[
                  { name: 'Raw Materials', performance: 108, color: 'green' },
                  { name: 'Office Supplies', performance: 120, color: 'green' },
                  { name: 'Safety Equipment', performance: 105, color: 'green' }
                ].map((cat, idx) => (
                  <div key={idx} className="flex items-center justify-between text-sm">
                    <span className="text-gray-700">{cat.name}</span>
                    <span className={`font-medium text-${cat.color}-600`}>{cat.performance}% of target</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-lg p-3 border border-blue-100">
              <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-orange-600" />
                Needs Attention
              </h3>
              <div className="space-y-2">
                {[
                  { name: 'Electronic Components', issue: 'Budget utilization: 89%', severity: 'medium' },
                  { name: 'IT Equipment', issue: 'Supplier consolidation needed', severity: 'low' },
                  { name: 'Packaging Materials', issue: 'Price increase: 12%', severity: 'high' }
                ].map((cat, idx) => (
                  <div key={idx} className="flex items-start gap-2 text-sm">
                    <span className={`w-2 h-2 rounded-full mt-1.5 ${
                      cat.severity === 'high' ? 'bg-red-500' :
                      cat.severity === 'medium' ? 'bg-orange-500' : 'bg-yellow-500'
                    }`}></span>
                    <div className="flex-1">
                      <div className="font-medium text-gray-900">{cat.name}</div>
                      <div className="text-gray-600 text-xs">{cat.issue}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* AI-Powered Recommendations */}
      {showAIRecommendations && (
        <div className="bg-gradient-to-r from-purple-50 to-pink-50 rounded-xl shadow-lg p-3 border border-purple-200 mb-3">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
                <Target className="w-6 h-6 text-purple-600" />
                AI-Powered Strategic Recommendations
              </h2>
              <p className="text-sm text-gray-600 mt-1">Intelligent insights for category optimization and cost reduction</p>
            </div>
            <button
              onClick={() => setShowAIRecommendations(false)}
              className="text-gray-400 hover:text-gray-600"
            >
              <AlertCircle className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2 mb-3">
            <div className="bg-white rounded-lg p-3 border border-purple-100">
              <div className="flex items-center gap-2 mb-2">
                <DollarSign className="w-5 h-5 text-purple-600" />
                <span className="font-semibold text-gray-900">Savings Potential</span>
              </div>
              <div className="text-3xl font-bold text-purple-600 mb-1">$186K</div>
              <p className="text-xs text-gray-600">Identified opportunities</p>
              <div className="mt-2 text-xs text-gray-500">
                <span className="font-medium">Confidence:</span> High (92%)
              </div>
            </div>

            <div className="bg-white rounded-lg p-3 border border-purple-100">
              <div className="flex items-center gap-2 mb-2">
                <Users className="w-5 h-5 text-blue-600" />
                <span className="font-semibold text-gray-900">Supplier Optimization</span>
              </div>
              <div className="text-3xl font-bold text-blue-600 mb-1">8</div>
              <p className="text-xs text-gray-600">Consolidation opportunities</p>
              <div className="mt-2 text-xs text-blue-600">
                Est. savings: $42K annually
              </div>
            </div>

            <div className="bg-white rounded-lg p-3 border border-purple-100">
              <div className="flex items-center gap-2 mb-2">
                <Shield className="w-5 h-5 text-green-600" />
                <span className="font-semibold text-gray-900">Risk Mitigation</span>
              </div>
              <div className="text-3xl font-bold text-green-600 mb-1">5</div>
              <p className="text-xs text-gray-600">Action items identified</p>
              <div className="mt-2 text-xs text-gray-500">
                Priority: 3 high, 2 medium
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg p-3 border border-purple-100">
            <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
              <Tag className="w-4 h-4 text-purple-600" />
              Recommended Strategic Actions
            </h3>
            <div className="space-y-2">
              <div className="flex items-start gap-3 p-3 bg-blue-50 rounded-lg">
                <CheckCircle className="w-5 h-5 text-blue-600 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900">Consolidate Electronic Components Suppliers</p>
                  <p className="text-xs text-gray-600 mt-1">Reduce from 8 to 3 preferred suppliers to gain volume discounts</p>
                </div>
                <div className="text-right">
                  <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-full">$58K savings</span>
                  <div className="text-xs text-gray-500 mt-1">High Impact</div>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 bg-green-50 rounded-lg">
                <CheckCircle className="w-5 h-5 text-green-600 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900">Implement Automated Reordering for Office Supplies</p>
                  <p className="text-xs text-gray-600 mt-1">Reduce admin time by 15 hours/month with smart inventory triggers</p>
                </div>
                <div className="text-right">
                  <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full">Quick Win</span>
                  <div className="text-xs text-gray-500 mt-1">Medium Impact</div>
                </div>
              </div>
              <div className="flex items-start gap-3 p-3 bg-purple-50 rounded-lg">
                <CheckCircle className="w-5 h-5 text-purple-600 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900">Renegotiate Raw Materials Contracts</p>
                  <p className="text-xs text-gray-600 mt-1">Market prices down 7% - opportunity to lock in better rates</p>
                </div>
                <div className="text-right">
                  <span className="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded-full">$128K savings</span>
                  <div className="text-xs text-gray-500 mt-1">High Impact</div>
                </div>
              </div>
            </div>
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
                      ${(category.budget / 1000).toFixed(0)}K
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
                      ${(category.spent / 1000).toFixed(0)}K
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="w-16 bg-gray-200 rounded-full h-2 mr-2">
                          <div
                            className={`h-2 rounded-full ${
                              (category.spent / category.budget) * 100 > 90
                                ? 'bg-red-500'
                                : (category.spent / category.budget) * 100 > 75
                                ? 'bg-yellow-500'
                                : 'bg-green-500'
                            }`}
                            style={{ width: `${Math.min((category.spent / category.budget) * 100, 100)}%` }}
                          ></div>
                        </div>
                        <span className="text-sm text-gray-700">
                          {((category.spent / category.budget) * 100).toFixed(0)}%
                        </span>
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">{category.suppliers}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <div className="text-sm font-medium text-gray-900">
                        ${(category.actualSavings / 1000).toFixed(0)}K
                      </div>
                      <div className={`text-xs ${
                        category.actualSavings >= category.savingsTarget ? 'text-green-600' : 'text-red-600'
                      }`}>
                        {((category.actualSavings / category.savingsTarget) * 100).toFixed(0)}% of target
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
            <h4 className="font-semibold mb-2">Spend by Category (6 Months)</h4>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={categoryPerformance}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Area type="monotone" dataKey="rawMaterials" stackId="1" stroke="#3B82F6" fill="#3B82F6" fillOpacity={0.6} name="Raw Materials" />
                <Area type="monotone" dataKey="electronics" stackId="1" stroke="#10B981" fill="#10B981" fillOpacity={0.6} name="Electronics" />
                <Area type="monotone" dataKey="office" stackId="1" stroke="#F59E0B" fill="#F59E0B" fillOpacity={0.6} name="Office" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-lg shadow p-3">
            <h4 className="font-semibold mb-2">Budget Utilization by Category</h4>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={categories.map(cat => ({
                name: cat.name.split(' ')[0],
                utilization: ((cat.spent / cat.budget) * 100).toFixed(1),
                target: 85
              }))}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="utilization" fill="#3B82F6" name="Current %" />
                <Bar dataKey="target" fill="#E5E7EB" name="Target %" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="bg-white rounded-lg shadow p-3">
            <h4 className="font-semibold mb-2">Savings Performance</h4>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={categories.map(cat => ({
                name: cat.name.split(' ')[0],
                target: cat.savingsTarget / 1000,
                actual: cat.actualSavings / 1000
              }))}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="target" fill="#E5E7EB" name="Target ($K)" />
                <Bar dataKey="actual" fill="#10B981" name="Actual ($K)" />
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
                      <span className="text-sm text-gray-500 ml-2">Budget: ${(category.budget / 1000).toFixed(0)}K</span>
                    </div>
                    <div className="text-right">
                      <span className="font-medium">${(category.spent / 1000).toFixed(0)}K</span>
                      <span className="text-sm text-gray-500 ml-2">
                        ({((category.spent / category.budget) * 100).toFixed(1)}%)
                      </span>
                    </div>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3">
                    <div
                      className={`h-3 rounded-full ${
                        (category.spent / category.budget) * 100 > 95
                          ? 'bg-red-500'
                          : (category.spent / category.budget) * 100 > 80
                          ? 'bg-yellow-500'
                          : 'bg-green-500'
                      }`}
                      style={{ width: `${Math.min((category.spent / category.budget) * 100, 100)}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="bg-white rounded-lg shadow p-3">
              <h4 className="font-semibold mb-2">Quarterly Budget Trend</h4>
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={[
                  { quarter: 'Q1', budget: 612500, spent: 580000 },
                  { quarter: 'Q2', budget: 612500, spent: 595000 },
                  { quarter: 'Q3', budget: 612500, spent: 610000 },
                  { quarter: 'Q4', budget: 612500, spent: 520000 }
                ]}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="quarter" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Line type="monotone" dataKey="budget" stroke="#E5E7EB" strokeWidth={2} name="Budget" />
                  <Line type="monotone" dataKey="spent" stroke="#3B82F6" strokeWidth={2} name="Actual Spend" />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-white rounded-lg shadow p-3">
              <h4 className="font-semibold mb-2">Budget Alerts</h4>
              <div className="space-y-3">
                {categories.filter(cat => (cat.spent / cat.budget) > 0.8).map((category) => (
                  <div key={category.id} className={`p-3 rounded-lg ${
                    (category.spent / category.budget) > 0.95 ? 'bg-red-50 border border-red-200' : 'bg-yellow-50 border border-yellow-200'
                  }`}>
                    <div className="flex items-start">
                      <AlertCircle className={`h-5 w-5 mt-0.5 mr-3 ${
                        (category.spent / category.budget) > 0.95 ? 'text-red-500' : 'text-yellow-500'
                      }`} />
                      <div className="flex-1">
                        <p className="font-medium text-sm">{category.name}</p>
                        <p className="text-xs text-gray-600 mt-1">
                          {((category.spent / category.budget) * 100).toFixed(1)}% of budget utilized
                          {(category.spent / category.budget) > 0.95 && ' - Immediate action required'}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
                {categories.filter(cat => (cat.spent / cat.budget) > 0.8).length === 0 && (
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
                {categories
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
                        {((cat.actualSavings / cat.savingsTarget) * 100).toFixed(0)}%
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
                    {categories.filter(c => (c.spent / c.budget) > 0.9).length}
                  </span>
                </div>
                <div className="flex items-center justify-between p-2 bg-yellow-50 rounded">
                  <span className="text-sm">75-90% utilized</span>
                  <span className="text-sm font-bold text-yellow-600">
                    {categories.filter(c => (c.spent / c.budget) > 0.75 && (c.spent / c.budget) <= 0.9).length}
                  </span>
                </div>
                <div className="flex items-center justify-between p-2 bg-green-50 rounded">
                  <span className="text-sm">Below 75%</span>
                  <span className="text-sm font-bold text-green-600">
                    {categories.filter(c => (c.spent / c.budget) <= 0.75).length}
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
                    ${(categories.reduce((sum, cat) => sum + cat.savingsTarget, 0) / 1000).toFixed(0)}K
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Achieved</span>
                  <span className="text-sm font-medium">
                    ${(categories.reduce((sum, cat) => sum + cat.actualSavings, 0) / 1000).toFixed(0)}K
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t">
                  <span className="text-sm font-semibold">Achievement</span>
                  <span className={`text-sm font-bold ${
                    (categories.reduce((sum, cat) => sum + cat.actualSavings, 0) /
                     categories.reduce((sum, cat) => sum + cat.savingsTarget, 0)) >= 1
                      ? 'text-green-600'
                      : 'text-orange-600'
                  }`}>
                    {((categories.reduce((sum, cat) => sum + cat.actualSavings, 0) /
                       categories.reduce((sum, cat) => sum + cat.savingsTarget, 0)) * 100).toFixed(0)}%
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
