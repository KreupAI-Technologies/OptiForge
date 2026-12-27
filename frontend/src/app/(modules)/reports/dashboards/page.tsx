'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  LayoutDashboard,
  Plus,
  Edit,
  Trash2,
  Copy,
  Share2,
  Download,
  Settings,
  Maximize2,
  Minimize2,
  RefreshCw,
  Eye,
  Grid,
  Save,
  X,
  TrendingUp,
  TrendingDown,
  CheckCircle,
  Target,
  BarChart3,
  Search,
  Star,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart as RechartsPie,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { exportToCsv } from '@/lib/export';
import {
  fetchReportDashboards,
  createReportDashboard,
  updateReportDashboard,
  deleteReportDashboard,
  fetchDashboardWidgetData,
  type ReportDashboardItem,
  type DashboardWidgetData,
} from '@/services/reports-management.service';
import { currentActorName } from '@/lib/current-actor';

interface Dashboard {
  id: string;
  name: string;
  description: string;
  category: string;
  isDefault: boolean;
  isLocked: boolean;
  isFavorite: boolean;
  createdBy: string;
  createdAt: string;
  lastModified: string;
  widgets: Widget[];
  layout: LayoutConfig;
}

interface Widget {
  id: string;
  type: 'metric' | 'chart' | 'table' | 'gauge' | 'list';
  title: string;
  data: any;
  config: WidgetConfig;
  position: Position;
  size: Size;
}

interface WidgetConfig {
  chartType?: string;
  color?: string;
  refreshInterval?: number;
  dataSource?: string;
  filters?: any[];
}

interface Position {
  x: number;
  y: number;
}

interface Size {
  width: number;
  height: number;
}

interface LayoutConfig {
  columns: number;
  rows: number;
  gap: number;
  /** Widget kinds removed from this dashboard (saved with the dashboard). */
  hiddenWidgets?: Widget['type'][];
  /** Chart style of the trend widget. */
  chartType?: 'bar' | 'line' | 'area' | 'pie';
}

const CHART_TYPES: NonNullable<LayoutConfig['chartType']>[] = ['bar', 'line', 'area', 'pie'];

interface MetricData {
  value: string;
  change: number;
  changeType: 'increase' | 'decrease';
  trend: number[];
}

export default function DashboardsPage() {
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [selectedDashboard, setSelectedDashboard] = useState<Dashboard | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [newDashboard, setNewDashboard] = useState({ name: '', description: '', category: '' });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [refreshInterval, setRefreshInterval] = useState(30);
  const [showWidgetLibrary, setShowWidgetLibrary] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoadingWidgets, setIsLoadingWidgets] = useState(false);

  const categories = ['All', 'Overview', 'Sales', 'Operations', 'Finance', 'Analytics', 'Custom'];

  const widgetTypes = [
    { id: 'metric', name: 'Metric Card', icon: <Target className="w-4 h-4" /> },
    { id: 'chart', name: 'Chart', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'table', name: 'Data Table', icon: <Grid className="w-4 h-4" /> },
    { id: 'list', name: 'List', icon: <CheckCircle className="w-4 h-4" /> },
  ];

  const [shareNote, setShareNote] = useState<string | null>(null);

  useEffect(() => {
    loadDashboards();
  }, []);

  useEffect(() => {
    if (autoRefresh && selectedDashboard) {
      const interval = setInterval(() => {
        handleRefreshDashboard();
      }, refreshInterval * 1000);
      return () => clearInterval(interval);
    }
  }, [autoRefresh, refreshInterval, selectedDashboard]);

  // Load widget data whenever the selected dashboard changes.
  useEffect(() => {
    if (selectedDashboard?.id) {
      loadDashboardWidgets(selectedDashboard.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedDashboard?.id]);

  const mapToDashboard = (row: ReportDashboardItem): Dashboard => ({
    id: row.id,
    name: row.name,
    description: row.description ?? '',
    category: row.category ?? 'Custom',
    isDefault: !!row.isDefault,
    isLocked: !!row.isLocked,
    isFavorite: !!row.isFavorite,
    createdBy: row.createdByName ?? 'Unknown',
    createdAt: (row.createdAt ?? '').split('T')[0] ?? '',
    lastModified: (row.updatedAt ?? '').split('T')[0] ?? '',
    widgets: [],
    layout: (row.layout as unknown as LayoutConfig) ?? { columns: 12, rows: 8, gap: 16 },
  });

  const loadDashboards = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const rows = await fetchReportDashboards();
      const mapped = rows.map(mapToDashboard);
      setDashboards(mapped);
      const linked = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('dashboard') : null;
      setSelectedDashboard((prev) => {
        const wanted = prev?.id ?? linked;
        return (wanted ? mapped.find((d) => d.id === wanted) : undefined) ?? mapped[0] ?? null;
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load dashboards');
      setDashboards([]);
      setSelectedDashboard(null);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateDashboard = () => {
    setNewDashboard({ name: '', description: '', category: '' });
    setIsCreating(true);
  };

  const handleSaveDashboard = async (name: string, description: string, category: string) => {
    try {
      const created = await createReportDashboard({
        name,
        description,
        category,
        createdByName: currentActorName(),
        layout: { columns: 12, rows: 8, gap: 16 },
      });
      const mapped = mapToDashboard(created);
      setDashboards((prev) => [...prev, mapped]);
      setSelectedDashboard(mapped);
      setIsCreating(false);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to create dashboard');
    }
  };

  const handleDeleteDashboard = async (id: string) => {
    if (!confirm('Are you sure you want to delete this dashboard?')) return;
    setLoadError(null);
    try {
      await deleteReportDashboard(id);
      setDashboards((prev) => {
        const next = prev.filter((d) => d.id !== id);
        if (selectedDashboard?.id === id) {
          setSelectedDashboard(next[0] ?? null);
        }
        return next;
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to delete dashboard');
    }
  };

  const handleDuplicateDashboard = async (dashboard: Dashboard) => {
    setLoadError(null);
    try {
      const created = await createReportDashboard({
        name: `${dashboard.name} (Copy)`,
        description: dashboard.description,
        category: dashboard.category,
        createdByName: currentActorName(),
        layout: dashboard.layout as unknown as Record<string, unknown>,
      });
      setDashboards((prev) => [...prev, mapToDashboard(created)]);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to duplicate dashboard');
    }
  };

  const handleToggleFavorite = async (id: string) => {
    const dashboard = dashboards.find((d) => d.id === id);
    if (!dashboard) return;
    const next = !dashboard.isFavorite;
    setDashboards((prev) =>
      prev.map((d) => (d.id === id ? { ...d, isFavorite: next } : d)),
    );
    try {
      await updateReportDashboard(id, { isFavorite: next });
    } catch (err) {
      setDashboards((prev) =>
        prev.map((d) => (d.id === id ? { ...d, isFavorite: !next } : d)),
      );
      setLoadError(err instanceof Error ? err.message : 'Failed to update favorite');
    }
  };

  const buildWidgets = (data: DashboardWidgetData, layout?: LayoutConfig): Widget[] => {
    const hidden = new Set(layout?.hiddenWidgets ?? []);
    return buildAllWidgets(data, layout).filter((w) => !hidden.has(w.type));
  };

  const buildAllWidgets = (data: DashboardWidgetData, layout?: LayoutConfig): Widget[] => {
    const widgets: Widget[] = [];

    (data.metrics ?? []).forEach((metric, index) => {
      widgets.push({
        id: `metric-${metric.key}`,
        type: 'metric',
        title: metric.title,
        data: { value: metric.value, change: metric.change },
        config: { dataSource: undefined },
        position: { x: index, y: 0 },
        size: { width: 1, height: 1 },
      });
    });

    widgets.push({
      id: 'chart-trend',
      type: 'chart',
      title: 'Trend',
      data: { series: data.chart?.series ?? [], pieData: data.chart?.pieData ?? [] },
      config: { chartType: layout?.chartType ?? 'bar' },
      position: { x: 0, y: 1 },
      size: { width: 2, height: 2 },
    });

    widgets.push({
      id: 'table-metrics',
      type: 'table',
      title: 'Metrics',
      data: { columns: data.table?.columns ?? [], rows: data.table?.rows ?? [] },
      config: {},
      position: { x: 0, y: 3 },
      size: { width: 2, height: 2 },
    });

    widgets.push({
      id: 'list-activity',
      type: 'list',
      title: 'Recent Activity',
      data: { items: data.list?.items ?? [] },
      config: {},
      position: { x: 2, y: 1 },
      size: { width: 1, height: 2 },
    });

    return widgets;
  };

  const loadDashboardWidgets = async (dashboardId: string, layout?: LayoutConfig) => {
    setIsLoadingWidgets(true);
    try {
      const data = await fetchDashboardWidgetData(undefined, dashboardId);
      const widgets = buildWidgets(
        data,
        layout ?? dashboards.find((d) => d.id === dashboardId)?.layout ?? selectedDashboard?.layout,
      );
      setSelectedDashboard((prev) =>
        prev && prev.id === dashboardId ? { ...prev, widgets } : prev,
      );
      setDashboards((prev) =>
        prev.map((d) => (d.id === dashboardId ? { ...d, widgets } : d)),
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load widget data');
    } finally {
      setIsLoadingWidgets(false);
    }
  };

  /** Save a layout change (widgets shown, chart style) and redraw. */
  const saveLayout = async (patch: Partial<LayoutConfig>) => {
    if (!selectedDashboard) return;
    const layout = { ...selectedDashboard.layout, ...patch };
    setLoadError(null);
    try {
      await updateReportDashboard(selectedDashboard.id, { layout: layout as unknown as Record<string, unknown> });
      setSelectedDashboard((prev) => (prev && prev.id === selectedDashboard.id ? { ...prev, layout } : prev));
      setDashboards((prev) => prev.map((d) => (d.id === selectedDashboard.id ? { ...d, layout } : d)));
      await loadDashboardWidgets(selectedDashboard.id, layout);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to save dashboard layout');
    }
  };

  const handleAddWidget = async (type: Widget['type']) => {
    const hidden = (selectedDashboard?.layout.hiddenWidgets ?? []).filter((t) => t !== type);
    await saveLayout({ hiddenWidgets: hidden });
    setShowWidgetLibrary(false);
  };

  const handleCycleChartType = () => {
    const current = selectedDashboard?.layout.chartType ?? 'bar';
    saveLayout({ chartType: CHART_TYPES[(CHART_TYPES.indexOf(current) + 1) % CHART_TYPES.length] });
  };

  const handleRefreshDashboard = () => {
    if (selectedDashboard) {
      loadDashboardWidgets(selectedDashboard.id);
    }
  };

  const handleExportDashboard = () => {
    exportToCsv('dashboards', filteredDashboards);
  };

  /** Copies a link that opens this dashboard (for colleagues signed in to the same company). */
  const handleShareDashboard = async () => {
    if (!selectedDashboard) return;
    const url = `${window.location.origin}/reports/dashboards?dashboard=${encodeURIComponent(selectedDashboard.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      setShareNote('Link copied. Colleagues in this company can open it.');
    } catch {
      setShareNote(url);
    }
  };

  const renderMetricWidget = (title: string, value: string, change: number, icon: React.ReactNode, color: string, href?: string) => {
    const content = (
      <div className={`bg-white rounded-lg p-3 ${href ? 'cursor-pointer hover:border-blue-500 border border-transparent' : ''}`}>
        <div className="flex justify-between items-start mb-2">
          <div className={`${color} p-3 rounded-lg text-white`}>{icon}</div>
          <div className="flex items-center gap-1">
            {change >= 0 ? (
              <TrendingUp className="w-4 h-4 text-green-500" />
            ) : (
              <TrendingDown className="w-4 h-4 text-red-500" />
            )}
            <span className={`text-sm font-semibold ${change >= 0 ? 'text-green-500' : 'text-red-500'}`}>
              {Math.abs(change)}%
            </span>
          </div>
        </div>
        <h3 className="text-gray-600 text-sm font-medium mb-1">{title}</h3>
        <p className="text-xl font-semibold text-gray-900">{value}</p>
      </div>
    );

    if (href) {
      return <Link href={href} className="block h-full">{content}</Link>;
    }

    return content;
  };

  const renderChartWidget = (title: string, type: string, data?: any) => {
    const series: any[] = Array.isArray(data?.series)
      ? data.series
      : Array.isArray(data)
        ? data
        : [];
    const pieData: any[] = Array.isArray(data?.pieData) ? data.pieData : series;
    return (
      <div className="bg-white rounded-lg p-3">
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
          <Button
            variant="ghost"
            onClick={handleCycleChartType}
            disabled={selectedDashboard?.isLocked}
            title="Change chart style"
          >
            <Settings />
            <span className="text-gray-700 capitalize">{type} chart</span>
          </Button>
        </div>
        {series.length === 0 ? (
          <div className="h-[250px] flex items-center justify-center text-sm text-gray-500">
            No data available
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={250}>
            {type === 'bar' ? (
              <BarChart data={series}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="value" fill="var(--chart-1)" />
              </BarChart>
            ) : type === 'area' ? (
              <AreaChart data={series}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Area type="monotone" dataKey="value" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.6} />
              </AreaChart>
            ) : type === 'pie' ? (
              <RechartsPie>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  outerRadius={80}
                  fill="var(--chart-3)"
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color ?? 'var(--chart-1)'} />
                  ))}
                </Pie>
                <Tooltip />
              </RechartsPie>
            ) : (
              <LineChart data={series}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="value" stroke="var(--chart-1)" strokeWidth={2} />
              </LineChart>
            )}
          </ResponsiveContainer>
        )}
      </div>
    );
  };

  const renderTableWidget = (title: string, data?: any) => {
    const rows: any[] = Array.isArray(data?.rows) ? data.rows : Array.isArray(data) ? data : [];
    const columns: string[] = Array.isArray(data?.columns) && (data.columns ?? []).length > 0
      ? data.columns
      : rows.length > 0
        ? Object.keys(rows[0]).filter((k) => k !== 'id')
        : [];
    return (
      <div className="bg-white rounded-lg p-3">
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
        </div>
        {rows.length === 0 ? (
          <div className="py-6 text-center text-sm text-gray-500">No data available</div>
        ) : (
          <div className="overflow-x-auto">
            <DataGrid search={false} emptyText={null}>
              <thead>
                <tr>
                  {columns.map((col) => (
                    <th key={col}>
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={row.id ?? i}>
                    {columns.map((col) => (
                      <td key={col} className="text-gray-700">
                        {String(row[col] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        )}
      </div>
    );
  };

  const renderListWidget = (title: string, data?: any) => {
    const items: any[] = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];

    const getIconColor = (type: string) => {
      switch (type) {
        case 'success':
          return 'text-green-500';
        case 'warning':
          return 'text-yellow-500';
        case 'error':
          return 'text-red-500';
        default:
          return 'text-blue-500';
      }
    };

    return (
      <div className="bg-white rounded-lg p-3">
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
        </div>
        {items.length === 0 ? (
          <div className="py-6 text-center text-sm text-gray-500">No items</div>
        ) : (
          <div className="space-y-2">
            {items.map((item, i) => (
              <div key={item.id ?? i} className="flex items-start gap-3 p-3 hover:bg-gray-50 rounded-lg">
                <div className={getIconColor(item.type)}>
                  <CheckCircle className="w-4 h-4" />
                </div>
                <div className="flex-1">
                  <p className="text-sm text-gray-900">{item.text}</p>
                  <p className="text-xs text-gray-500 mt-1">{item.time}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  const filteredDashboards = dashboards.filter((dashboard) => {
    const matchesSearch = (dashboard.name ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'all' || dashboard.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const renderCreateDashboardModal = () => {
    const { name, description, category } = newDashboard;
    const setName = (v: string) => setNewDashboard((d) => ({ ...d, name: v }));
    const setDescription = (v: string) => setNewDashboard((d) => ({ ...d, description: v }));
    const setCategory = (v: string) => setNewDashboard((d) => ({ ...d, category: v }));

    return (
      <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
        <div className="bg-white rounded-lg w-full max-w-md">
          <div className="p-3 border-b border-gray-200">
            <div className="flex justify-between items-center">
              <h3 className="text-sm font-semibold text-gray-900">Create New Dashboard</h3>
              <button
                onClick={() => setIsCreating(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="p-3 space-y-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Dashboard Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
                placeholder="Enter dashboard name"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
                rows={3}
                placeholder="Describe your dashboard"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
              >
                <option value="">Select category</option>
                {categories.slice(1).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="p-3 border-t border-gray-200 flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => setIsCreating(false)}
            >
              Cancel
            </Button>
            <Button
              onClick={() => handleSaveDashboard(name, description, category)}
            >
              <Save />
              Create Dashboard
            </Button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className={`w-full min-h-screen ${isFullscreen ? 'p-0' : 'px-3 py-2'}`}>
      <div className={`mx-auto space-y-2 ${isFullscreen ? 'max-w-full' : 'w-full max-w-full'}`}>
        {!isFullscreen && (
          <>
            {/* Header */}
            <div className="bg-white rounded-lg p-3">
              <div className="flex justify-end items-start gap-2 mb-2">
                <Button
                  variant="outline"
                  onClick={handleRefreshDashboard}
                >
                  <RefreshCw />
                  Refresh
                </Button>
                <Button
                  onClick={handleCreateDashboard}
                >
                  <Plus />
                  Create Dashboard
                </Button>
              </div>

              {/* Search and Filters */}
              <div className="flex flex-wrap gap-2">
                <div className="flex-1 min-w-[300px]">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search dashboards..."
                      className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                    />
                  </div>
                </div>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="h-8 rounded border border-gray-300 px-2 text-sm"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat.toLowerCase()}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Dashboard List */}
            <div className="bg-white rounded-lg p-3">
              <h2 className="text-base font-semibold text-gray-900 mb-2">My Dashboards</h2>
              {loadError && (
                <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {loadError}
                </div>
              )}
              {isLoading ? (
                <div className="py-6 text-center text-gray-500">Loading dashboards…</div>
              ) : !loadError && filteredDashboards.length === 0 ? (
                <div className="py-6 text-center text-gray-500">
                  No dashboards found. Create your first dashboard to get started.
                </div>
              ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {filteredDashboards.map((dashboard) => (
                  <div
                    key={dashboard.id}
                    className={`border-2 rounded-lg p-3 cursor-pointer ${selectedDashboard?.id === dashboard.id
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-gray-300'
                      }`}
                    onClick={() => setSelectedDashboard(dashboard)}
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="flex items-center gap-2">
                        <LayoutDashboard className="w-4 h-4 text-blue-600" />
                        <h3 className="font-semibold text-gray-900">{dashboard.name}</h3>
                      </div>
                      <div className="flex gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleFavorite(dashboard.id);
                          }}
                          className="text-yellow-500 hover:text-yellow-600"
                        >
                          <Star className="w-4 h-4" fill={dashboard.isFavorite ? 'currentColor' : 'none'} />
                        </button>
                        {dashboard.isDefault && (
                          <span className="px-2 py-1 bg-green-100 text-green-600 text-xs rounded">
                            Default
                          </span>
                        )}
                      </div>
                    </div>
                    <p className="text-sm text-gray-600 mb-2">{dashboard.description}</p>
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-1 bg-blue-100 text-blue-600 text-xs rounded">
                        {dashboard.category}
                      </span>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDashboard(dashboard);
                          }}
                        >
                          <Eye />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsEditing(true);
                          }}
                        >
                          <Edit />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDuplicateDashboard(dashboard);
                          }}
                        >
                          <Copy />
                        </Button>
                        {!dashboard.isDefault && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteDashboard(dashboard.id);
                            }}
                            className="text-red-700"
                          >
                            <Trash2 />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              )}
            </div>
          </>
        )}

        {/* Dashboard View */}
        {selectedDashboard && (
          <div className={`bg-white rounded-lg ${isFullscreen ? 'min-h-screen' : 'p-3'}`}>
            <div className="flex justify-between items-center mb-3 p-3">
              <div>
                <h2 className="text-base font-semibold text-gray-900">{selectedDashboard.name}</h2>
                <p className="text-gray-600 mt-1">{selectedDashboard.description}</p>
              </div>
              <div className="flex gap-2">
                <label className="flex items-center gap-2 px-3 py-2 bg-gray-100 rounded-lg text-sm">
                  <input
                    type="checkbox"
                    checked={autoRefresh}
                    onChange={(e) => setAutoRefresh(e.target.checked)}
                    className="rounded"
                  />
                  Auto-refresh ({refreshInterval}s)
                </label>
                <Button
                  variant="outline"
                  onClick={() => setIsFullscreen(!isFullscreen)}
                >
                  {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                </Button>
                <Button
                  variant="outline"
                  onClick={handleShareDashboard}
                >
                  <Share2 />
                  <span className="text-gray-700">Share</span>
                </Button>
                {shareNote && (
                  <span className="text-xs text-gray-600 max-w-xs break-all" role="status">{shareNote}</span>
                )}
                <Button
                  variant="outline"
                  onClick={handleExportDashboard}
                >
                  <Download />
                  <span className="text-gray-700">Download</span>
                </Button>
                {isEditing && (
                  <Button
                    onClick={() => setShowWidgetLibrary(true)}
                  >
                    <Plus />
                    Add Widget
                  </Button>
                )}
              </div>
            </div>

            {/* Widgets Grid */}
            <div className="p-3">
              {isLoadingWidgets && (selectedDashboard.widgets ?? []).length === 0 ? (
                <div className="rounded-lg border-2 border-dashed border-gray-200 p-3 text-center flex flex-col items-center">
                  <RefreshCw className="w-5 h-5 text-gray-300 mb-3 animate-spin" />
                  <p className="text-gray-500 text-sm">Loading widgets…</p>
                </div>
              ) : (selectedDashboard.widgets ?? []).length === 0 ? (
                <div className="rounded-lg border-2 border-dashed border-gray-200 p-3 text-center">
                  <Grid className="w-5 h-5 text-gray-300 mb-3" />
                  <p className="text-gray-600 font-medium">No widgets configured</p>
                  <p className="text-gray-500 text-sm mt-1">
                    {isEditing
                      ? 'Use “Add Widget” to build out this dashboard.'
                      : 'Edit this dashboard to add widgets.'}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {(selectedDashboard.widgets ?? []).map((widget) => (
                    <div
                      key={widget.id}
                      className={`relative ${
                        widget.size?.width && widget.size.width > 1 ? 'md:col-span-2' : ''
                      }`}
                    >
                      {isEditing && !selectedDashboard.isLocked && (
                        <button
                          onClick={() =>
                            saveLayout({
                              hiddenWidgets: Array.from(
                                new Set([...(selectedDashboard.layout.hiddenWidgets ?? []), widget.type]),
                              ),
                            })
                          }
                          title="Remove from dashboard"
                          className="absolute right-2 top-2 z-10 rounded bg-white p-1 text-gray-500 hover:text-red-600"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                      {widget.type === 'metric'
                        ? renderMetricWidget(
                            widget.title,
                            String(widget.data?.value ?? ''),
                            Number(widget.data?.change ?? 0),
                            <Target className="w-4 h-4" />,
                            'bg-blue-500',
                            widget.config?.dataSource,
                          )
                        : widget.type === 'chart'
                          ? renderChartWidget(widget.title, widget.config?.chartType ?? 'line', widget.data)
                          : widget.type === 'table'
                            ? renderTableWidget(widget.title, widget.data)
                            : renderListWidget(widget.title, widget.data)}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Widget Library Modal */}
      {showWidgetLibrary && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg w-full max-w-2xl">
            <div className="p-3 border-b border-gray-200">
              <div className="flex justify-between items-center">
                <h3 className="text-sm font-semibold text-gray-900">Widget Library</h3>
                <button
                  onClick={() => setShowWidgetLibrary(false)}
                  className="text-gray-500 hover:text-gray-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-3">
              <div className="grid grid-cols-2 gap-2">
                {widgetTypes.map((widget) => (
                  <button
                    key={widget.id}
                    onClick={() => handleAddWidget(widget.id as Widget['type'])}
                    disabled={!(selectedDashboard?.layout.hiddenWidgets ?? []).includes(widget.id as Widget['type'])}
                    title={(selectedDashboard?.layout.hiddenWidgets ?? []).includes(widget.id as Widget['type']) ? 'Add to dashboard' : 'Already on this dashboard'}
                    className="disabled:opacity-50 p-4 border-2 border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50 flex items-center gap-3"
                  >
                    <div className="p-2 bg-blue-100 text-blue-600 rounded-lg">
                      {widget.icon}
                    </div>
                    <span className="font-medium">{widget.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Create Dashboard Modal */}
      {isCreating && renderCreateDashboardModal()}
    </div>
  );
}
