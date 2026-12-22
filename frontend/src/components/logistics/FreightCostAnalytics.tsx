'use client';

import { logisticsInsightsService, type FreightChargeRow } from '@/services/logistics-insights.service';
import { LiveTabShell, StatCard, money, useLoader } from '@/components/ui/LiveTabShell';
import { freightBreakdown, freightByMonth } from './logistics-insights';

/** Freight spend from the company's freight charges, by charge type and by month. */
export default function FreightCostAnalytics() {
  const { data, loading, error, retry } = useLoader<FreightChargeRow[]>(() => logisticsInsightsService.freightCharges());
  const charges = data ?? [];
  const b = freightBreakdown(charges);
  const months = freightByMonth(charges);
  const peak = Math.max(1, ...months.map((m) => m.amount));
  return (
    <LiveTabShell
      title="Freight Cost Analytics"
      description="Totals of the freight charges recorded on shipments and trips."
      href="/logistics/freight/audit"
      hrefLabel="Open freight audit"
      loading={loading}
      error={error}
      empty={charges.length === 0}
      emptyText="No freight charges recorded yet."
      onRetry={retry}
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Total freight" value={money(b.total)} tone="text-blue-600" />
        <StatCard label="Shipments charged" value={b.shipments} />
        <StatCard label="Cost per shipment" value={b.shipments ? money(b.perShipment) : '—'} tone="text-green-600" />
        <StatCard label="Unpaid" value={money(b.unpaid)} tone="text-orange-600" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg bg-white p-4 shadow-sm">
          <h3 className="mb-3 font-semibold text-gray-900">By charge type</h3>
          <div className="space-y-3">
            {(b.rows ?? []).map((r) => (
              <div key={r.type}>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-700">{r.type}</span>
                  <span className="font-medium text-gray-900">{money(r.amount)} <span className="text-gray-400">({r.share}%)</span></span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-gray-100">
                  <div className="h-2 rounded-full bg-blue-500" style={{ width: `${r.share}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-lg bg-white p-4 shadow-sm">
          <h3 className="mb-3 font-semibold text-gray-900">By month</h3>
          <div className="space-y-3">
            {months.map((m) => (
              <div key={m.month}>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-700">{m.month}</span>
                  <span className="font-medium text-gray-900">{money(m.amount)}</span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-gray-100">
                  <div className="h-2 rounded-full bg-cyan-500" style={{ width: `${(m.amount / peak) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </LiveTabShell>
  );
}
