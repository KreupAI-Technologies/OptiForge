'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { PipelineForecast } from '@/components/crm';
import type { ForecastPeriod } from '@/components/crm/PipelineForecast';
import { DataGrid } from '@/components/data-grid';
import { compactMoney } from '@/lib/currency';
import { codeText } from '@/lib/readable';
import crmService from '@/services/crm.service';

interface PipelineForecastAnalytics {
  byStage?: Array<{ stage: string; count: number; value: number; weighted: number }>;
  byMonth?: ForecastPeriod[];
}

export default function PipelineForecastPage() {
  const router = useRouter();
  const [analytics, setAnalytics] = useState<PipelineForecastAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    crmService.analyticsViews
      .getPipelineForecast()
      .then((result) => active && setAnalytics(result))
      .catch(
        (err: unknown) =>
          active && setLoadError(err instanceof Error ? err.message : 'The forecast could not be loaded.'),
      )
      .finally(() => active && setIsLoading(false));
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="p-3 space-y-2">
      <button
        onClick={() => router.push('/crm/advanced-features')}
        className="flex items-center gap-2 text-gray-600 hover:text-gray-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Advanced Features
      </button>
      <h1 className="text-xl font-semibold text-gray-900">Pipeline Forecast</h1>

      {isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading forecast…
        </div>
      )}
      {loadError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>
      )}

      {analytics && (
        <>
          <PipelineForecast periods={analytics.byMonth ?? []} />
          <h2 className="text-base font-semibold text-gray-900">Open Pipeline by Stage</h2>
          <DataGrid>
            <thead>
              <tr>
                <th>Stage</th>
                <th>Deals</th>
                <th>Value</th>
                <th>Weighted value</th>
              </tr>
            </thead>
            <tbody>
              {(analytics.byStage ?? []).map((s) => (
                <tr key={s.stage}>
                  <td className="font-medium text-gray-900">{codeText(s.stage)}</td>
                  <td>{s.count}</td>
                  <td>{compactMoney(s.value)}</td>
                  <td>{compactMoney(s.weighted)}</td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </>
      )}
    </div>
  );
}
