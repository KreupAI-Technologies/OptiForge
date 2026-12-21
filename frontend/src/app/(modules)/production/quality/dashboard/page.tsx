'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { QualityControlDashboard } from '@/components/production/QualityControlDashboard';
import { InspectionService, type QualityDashboardData } from '@/services/inspection.service';
import { exportReport } from '@/lib/report-export';

const RANGE_HOURS: Record<string, number> = { '1h': 1, '8h': 8, '24h': 24, '7d': 168, '30d': 720 };

export default function QualityDashboardPage() {
  const router = useRouter();
  const [range, setRange] = useState('7d');
  const [parameter, setParameter] = useState<string | undefined>(undefined);
  const [data, setData] = useState<QualityDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await InspectionService.getDashboard(RANGE_HOURS[range] ?? 168, parameter));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load quality data');
    } finally {
      setLoading(false);
    }
  }, [range, parameter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="bg-white border-b border-gray-200 px-3 py-2 print:hidden">
        <button onClick={() => router.back()} className="flex items-center gap-2 text-gray-600 hover:text-gray-900">
          <ArrowLeft className="h-5 w-5" />
          <span>Back to Quality</span>
        </button>
      </div>

      <QualityControlDashboard
        productLine={`${data?.inspectionCount ?? 0} inspections finished in the period`}
        refreshInterval={60000}
        loading={loading}
        error={error}
        timeRange={range}
        onTimeRangeChange={(r) => {
          setRange(r);
          setParameter(undefined);
        }}
        qualityMetrics={data?.metrics ?? []}
        spcData={(data?.spc.points ?? []).map((p) => ({ ...p, timestamp: new Date(p.timestamp) }))}
        spcParameters={data?.spc.parameters ?? []}
        spcParameter={data?.spc.parameter ?? null}
        onSpcParameterChange={(code) => setParameter(code)}
        specLimits={data?.spc.specLimits}
        defectData={data?.pareto ?? []}
        inspectionResults={(data?.inspections ?? []).map((i) => ({ ...i, timestamp: new Date(i.timestamp) }))}
        onRefresh={loadData}
        onExport={(type) => {
          if (!data) return;
          const payload =
            type === 'spc' ? { spc: data.spc } : type === 'pareto' ? { pareto: data.pareto } : data;
          exportReport(`Quality dashboard (${range})`, payload as Record<string, unknown>);
        }}
      />
    </div>
  );
}
