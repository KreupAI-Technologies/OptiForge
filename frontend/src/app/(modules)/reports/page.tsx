'use client';

import { Button, buttonVariants } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { exportSavedReportItem, fetchSavedReportItems } from '@/services/reports-management.service';
import {
  BarChart3,
  FileText,
  TrendingUp,
  DollarSign,
  Package,
  Factory,
  Users,
  ShoppingCart,
  Clock,
  Calendar,
  Download,
  Eye,
  Settings,
  Filter,
  Search,
} from 'lucide-react';

interface ReportCategory {
  id: string;
  name: string;
  description: string;
  icon: any;
  color: string;
  href: string;
  reportCount: number;
  subcategories?: string[];
}

const reportCategories: ReportCategory[] = [
  {
    id: 'financial',
    name: 'Financial Reports',
    description: 'Comprehensive financial analysis, P&L, balance sheets, and cash flow reports',
    icon: DollarSign,
    color: 'bg-green-500',
    href: '/reports/financial',
    reportCount: 24,
    subcategories: ['P&L Statement', 'Balance Sheet', 'Cash Flow', 'Trial Balance', 'Expense Analysis'],
  },
  {
    id: 'production',
    name: 'Production Reports',
    description: 'Production efficiency, work order status, capacity utilization, and quality metrics',
    icon: Factory,
    color: 'bg-red-500',
    href: '/reports/production',
    reportCount: 18,
    subcategories: ['Work Order Status', 'Capacity Utilization', 'Production Efficiency', 'Quality Metrics'],
  },
  {
    id: 'inventory',
    name: 'Inventory Reports',
    description: 'Stock levels, valuation, movement analysis, and warehouse performance',
    icon: Package,
    color: 'bg-orange-500',
    href: '/reports/inventory',
    reportCount: 16,
    subcategories: ['Stock Valuation', 'Aging Analysis', 'Movement Report', 'Reorder Analysis'],
  },
  {
    id: 'sales',
    name: 'Sales Reports',
    description: 'Sales performance, revenue analysis, customer insights, and order tracking',
    icon: ShoppingCart,
    color: 'bg-blue-500',
    href: '/reports/sales',
    reportCount: 21,
    subcategories: ['Sales Performance', 'Customer Analysis', 'Order Pipeline', 'Revenue Trends'],
  },
  {
    id: 'hr',
    name: 'HR Reports',
    description: 'Employee analytics, attendance tracking, payroll summaries, and performance metrics',
    icon: Users,
    color: 'bg-purple-500',
    href: '/reports/hr',
    reportCount: 15,
    subcategories: ['Attendance', 'Leave Balance', 'Payroll Summary', 'Performance Metrics'],
  },
  {
    id: 'procurement',
    name: 'Procurement Reports',
    description: 'Purchase analysis, vendor performance, PO tracking, and cost savings',
    icon: FileText,
    color: 'bg-indigo-500',
    href: '/reports/procurement',
    reportCount: 12,
    subcategories: ['Purchase Analysis', 'Vendor Performance', 'PO Status', 'Cost Analysis'],
  },
];

const quickReports = [
  { name: 'Today\'s Sales Summary', icon: TrendingUp, color: 'text-green-600 bg-green-50', href: '/reports/sales/today' },
  { name: 'Current Stock Levels', icon: Package, color: 'text-orange-600 bg-orange-50', href: '/reports/inventory/current-stock' },
  { name: 'Active Work Orders', icon: Factory, color: 'text-red-600 bg-red-50', href: '/reports/production/active-wo' },
  { name: 'Pending Approvals', icon: Clock, color: 'text-blue-600 bg-blue-50', href: '/reports/approvals/pending' },
];

export default function ReportsPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const router = useRouter();
  const [recentReports, setRecentReports] = useState<{ id: string; name: string; date: string; user: string; category: string }[]>([]);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const download = async (id: string) => {
    setDownloadError(null);
    try {
      await exportSavedReportItem(id, 'csv');
    } catch (e) {
      setDownloadError(e instanceof Error ? e.message : 'Download failed');
    }
  };
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const items = await fetchSavedReportItems();
        const mapped = items.map((r) => ({
          id: r.id,
          name: r.name,
          date: r.lastRunAt ? new Date(r.lastRunAt).toISOString().slice(0, 10) : '',
          user: r.createdByName ?? '',
          category: r.category ?? '',
        }));
        if (!cancelled) setRecentReports(mapped);
      } catch {
        if (!cancelled) setRecentReports([]);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const filteredCategories = reportCategories.filter(
    (cat) =>
      (cat.name ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (cat.description ?? '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="p-3">
      <div className="w-full">
        {/* Header */}
        <div className="mb-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h1 className="text-xl font-semibold text-gray-900 mb-2">Reports & Analytics</h1>
              <p className="text-gray-600">
                Generate comprehensive reports and analyze your business data
              </p>
            </div>
            <div className="flex gap-3">
              <Button variant="outline" onClick={() => router.push('/reports/advanced-features?tab=export')}>
                <Calendar />
                Schedule Report
              </Button>
              <Button onClick={() => router.push('/reports/custom?new=1')}>
                <FileText />
                Custom Report
              </Button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search reports by name, category, or description..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
            />
          </div>
        </div>

        {/* Quick Access Reports */}
        <div className="mb-2">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Quick Access</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
            {quickReports.map((report) => {
              const Icon = report.icon;
              return (
                <Link
                  key={report.name}
                  href={report.href}
                  className={buttonVariants({ variant: 'outline' })}
                >
                  <div className={`w-10 h-10 rounded-lg ${report.color} flex items-center justify-center mb-2`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <h3 className="font-semibold text-gray-900 text-sm">{report.name}</h3>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Report Categories */}
        <div className="mb-2">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Report Categories</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
            {filteredCategories.map((category) => {
              const Icon = category.icon;
              return (
                <Link
                  key={category.id}
                  href={category.href}
                  className="group bg-white rounded-lg border border-gray-200 overflow-hidden"
                >
                  <div className="p-3">
                    {/* Icon and Title */}
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-shrink-0 text-gray-400">
                        <Icon className="h-4 w-4" />
                      </div>
                      <span className="text-sm font-semibold text-gray-500">
                        {category.reportCount} reports
                      </span>
                    </div>

                    {/* Category Name */}
                    <h3 className="text-sm font-semibold text-gray-900 mb-2 group-hover:text-blue-600">
                      {category.name}
                    </h3>

                    {/* Description */}
                    <p className="text-sm text-gray-600 mb-2">{category.description}</p>

                    {/* Subcategories */}
                    {category.subcategories && (
                      <div className="flex flex-wrap gap-2">
                        {category.subcategories.slice(0, 3).map((sub) => (
                          <span
                            key={sub}
                            className="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded"
                          >
                            {sub}
                          </span>
                        ))}
                        {(category.subcategories ?? []).length > 3 && (
                          <span className="text-xs px-2 py-1 bg-gray-100 text-gray-600 rounded">
                            +{(category.subcategories ?? []).length - 3} more
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Hover Effect Bar */}
                  <div className={`h-1 ${category.color} scale-x-0`}></div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Recent Reports */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-base font-semibold text-gray-900">Recently Generated</h2>
            <button onClick={() => router.push('/reports/custom')} className="text-sm text-blue-600 hover:text-blue-700">View All</button>
          </div>
          {downloadError && <p className="mb-2 text-sm text-red-600">{downloadError}</p>}
          <div className="bg-white rounded-lg border border-gray-200">
            <div className="divide-y divide-gray-200">
              {recentReports.map((report, index) => (
                <div
                  key={index}
                  className="p-3 hover:bg-gray-50 transition-colors cursor-pointer flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <div className="flex-shrink-0 text-gray-400">
                      <FileText className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="font-medium text-gray-900">{report.name}</h3>
                      <div className="flex items-center gap-3 text-sm text-gray-500 mt-1">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3" />
                          {report.date}
                        </span>
                        <span>•</span>
                        <span>{report.user}</span>
                        <span>•</span>
                        <span className="px-2 py-0.5 bg-gray-100 text-gray-600 rounded text-xs">
                          {report.category}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="icon" title="Open in report builder" onClick={() => router.push('/reports/custom')}>
                      <Eye />
                    </Button>
                    <Button variant="ghost" size="icon" title="Download CSV" onClick={() => download(report.id)}>
                      <Download />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Analytics Dashboard Link */}
        <div className="mt-3 rounded-lg p-3 bg-white border border-gray-200 text-gray-900">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold mb-2">Advanced Analytics Dashboard</h3>
              <p className="text-gray-600">
                Explore interactive dashboards with real-time data visualization and insights
              </p>
            </div>
            <Link
              href="/reports/dashboards"
              className={buttonVariants({ variant: 'ghost' })}
            >
              <BarChart3 />
              View Dashboards
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
