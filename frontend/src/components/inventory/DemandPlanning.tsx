'use client';

import apiClient from '@/lib/api-client';
import { LiveTabShell, StatCard, useLoader } from '@/components/ui/LiveTabShell';

interface DemandPlanRow {
  id: string;
  planNumber: string;
  name: string;
  status: string;
  forecastMethod: string;
  startDate: string;
  endDate: string;
  totalForecastQuantity: number;
  confidenceLevel: number;
  demandItems: { itemCode: string; itemName: string; forecastQuantity: number; actualQuantity: number; variance: number; period: string }[] | null;
  forecastAccuracy: { period: string; mape: number }[] | null;
}

/** Demand plans and their forecast lines (production/demand-plans). */
export default function DemandPlanning() {
  const { data, loading, error, retry } = useLoader<DemandPlanRow[]>(async () => {
    const res = await apiClient.get('/production/demand-plans');
    return Array.isArray(res.data) ? res.data : res.data?.data ?? [];
  });
  const plans = data ?? [];
  const lines = plans.flatMap((p) => (p.demandItems ?? []).map((d) => ({ ...d, plan: p.planNumber })));
  const mapes = plans.flatMap((p) => (p.forecastAccuracy ?? []).map((a) => Number(a.mape))).filter(Number.isFinite);
  return (
    <LiveTabShell
      title="Demand Planning"
      description="Forecast quantities per item from the company's demand plans, with actuals and forecast error."
      href="/production/planning/demand"
      hrefLabel="Open demand plans"
      loading={loading}
      error={error}
      empty={plans.length === 0}
      emptyText="No demand plans yet."
      onRetry={retry}
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Demand plans" value={plans.length} />
        <StatCard label="Forecast lines" value={lines.length} tone="text-blue-600" />
        <StatCard label="Forecast quantity" value={plans.reduce((s, p) => s + (Number(p.totalForecastQuantity) || 0), 0).toLocaleString()} tone="text-purple-600" />
        <StatCard label="Average MAPE" value={mapes.length ? `${(mapes.reduce((a, b) => a + b, 0) / (mapes.length || 1)).toFixed(1)}%` : '—'} tone="text-amber-600" />
      </div>
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">Plan</th>
              <th className="px-3 py-2">Item</th>
              <th className="px-3 py-2">Period</th>
              <th className="px-3 py-2 text-right">Forecast</th>
              <th className="px-3 py-2 text-right">Actual</th>
              <th className="px-3 py-2 text-right">Variance</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {lines.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-3 py-4 text-center text-gray-500">Run a forecast on a demand plan to see item lines.</td>
              </tr>
            ) : (
              lines.slice(0, 200).map((l, i) => (
                <tr key={`${l.plan}-${l.itemCode}-${l.period}-${i}`}>
                  <td className="px-3 py-2">{l.plan}</td>
                  <td className="px-3 py-2">
                    <span className="font-mono text-xs text-gray-500">{l.itemCode}</span> {l.itemName}
                  </td>
                  <td className="px-3 py-2">{l.period}</td>
                  <td className="px-3 py-2 text-right">{l.forecastQuantity}</td>
                  <td className="px-3 py-2 text-right">{l.actualQuantity}</td>
                  <td className={`px-3 py-2 text-right ${l.variance < 0 ? 'text-red-600' : ''}`}>{l.variance}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </LiveTabShell>
  );
}
