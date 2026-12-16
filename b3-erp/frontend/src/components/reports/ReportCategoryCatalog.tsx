'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Eye, FileText, Loader2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { fetchReportDataset, fetchReportRows } from '@/services/reports-management.service';
import { exportReport } from '@/lib/report-export';

export interface CategoryReport {
  /** Report key the backend computes (reports/datasets/:key). */
  reportKey: string;
  /** The key returns a list of rows rather than a KPI payload. */
  rows?: boolean;
  name: string;
  description: string;
  category: string;
  href: string;
}

/**
 * One report area (/reports/sales, /reports/hr, ...): the reports that area
 * has, each opening its live report page or downloading its current figures
 * as CSV.
 */
export function ReportCategoryCatalog({
  title,
  subtitle,
  icon: Icon,
  reports,
}: {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  reports: CategoryReport[];
}) {
  const router = useRouter();
  const [filterCategory, setFilterCategory] = useState('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const categories = ['all', ...Array.from(new Set(reports.map((r) => r.category)))];
  const filtered = filterCategory === 'all' ? reports : reports.filter((r) => r.category === filterCategory);

  const download = async (r: CategoryReport) => {
    setBusy(r.reportKey);
    setError(null);
    try {
      const data = r.rows ? await fetchReportRows(r.reportKey) : await fetchReportDataset(r.reportKey);
      exportReport(r.name, data ?? {});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Download failed');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 p-3">
      <div className="w-full">
        <div className="mb-3">
          <Link href="/reports" className="inline-flex items-center gap-2 text-blue-600 hover:text-blue-700 mb-2">
            <ArrowLeft className="w-4 h-4" />
            Back to Reports
          </Link>
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Icon className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-gray-900">{title}</h1>
              <p className="text-gray-600">{subtitle}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow border border-gray-200 p-3 mb-3">
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'all' ? 'All Categories' : cat}
              </option>
            ))}
          </select>
        </div>

        {error && <p className="mb-3 text-sm text-red-600">{error}</p>}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filtered.map((report) => (
            <div
              key={report.reportKey}
              className="bg-white rounded-lg shadow border border-gray-200 hover:shadow-lg transition-all p-3"
            >
              <div className="flex items-start justify-between mb-3">
                <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                  <FileText className="w-5 h-5 text-blue-600" />
                </div>
                <span className="text-xs px-2 py-1 bg-blue-100 text-blue-600 rounded">Live</span>
              </div>
              <h3 className="text-lg font-semibold text-gray-900 mb-2">{report.name}</h3>
              <p className="text-sm text-gray-600 mb-3">{report.description}</p>
              <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                <span className="text-xs text-gray-500">{report.category}</span>
                <div className="flex gap-2">
                  <button
                    title="Open report"
                    onClick={() => router.push(report.href)}
                    className="p-1.5 text-blue-600 hover:bg-blue-50 rounded"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                  <button
                    title="Download CSV"
                    onClick={() => download(report)}
                    disabled={busy === report.reportKey}
                    className="p-1.5 text-green-600 hover:bg-green-50 rounded disabled:opacity-50"
                  >
                    {busy === report.reportKey ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Download className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
