'use client';

import { cn } from '@/lib/utils';
import { cardLink } from '@/components/ui/button';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { FileText, ArrowRight, RefreshCw } from 'lucide-react';
import { FinanceService } from '@/services/finance.service';

export default function ReportingPage() {
  const [templateCount, setTemplateCount] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const list = await FinanceService.getReportTemplates().catch(() => []);
        if (!cancelled) {
          setTemplateCount((list || []).length);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load report templates');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const modules = [
    {
      title: 'Report Builder',
      description: 'Create custom financial reports with drag-and-drop interface',
      href: '/finance/reporting/report-builder',
      icon: FileText,
      color: 'blue',
    },
  ];

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-white border border-gray-200">
      <div className="flex-1 overflow-y-auto overflow-x-hidden">
        <div className="w-full px-3 py-2 ">
          <div className="w-full space-y-2">
            {loading && (
              <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
                <RefreshCw className="h-4 w-4 animate-spin" /> Loading report templates…
              </div>
            )}
            {error && !loading && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                Failed to load live counts: {error}
              </div>
            )}
            {!loading && !error && (
              <div className="text-sm text-gray-600">
                Saved report templates: <span className="font-semibold text-blue-700">{templateCount}</span>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
              {modules.map((module) => (
                <Link key={module.title} href={module.href}
                  className={cn(cardLink, 'block group')}>
                  <div className="flex items-center justify-between mb-2">
                    <div className={`w-12 h-12 bg-${module.color}-100 rounded-lg flex items-center justify-center`}>
                      <module.icon className={`w-6 h-6 text-${module.color}-600`} />
                    </div>
                    {!loading && !error && (
                      <span className="inline-flex items-center rounded bg-blue-100 px-1.5 py-0.5 text-xs font-semibold text-blue-700">
                        {templateCount} saved
                      </span>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-gray-900 mb-2 group-hover:text-blue-600 transition-colors">{module.title}</h3>
                  <p className="text-gray-600 text-sm mb-2">{module.description}</p>
                  <div className="flex items-center text-blue-600 font-medium text-sm">
                    <span>Open Builder</span>
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
