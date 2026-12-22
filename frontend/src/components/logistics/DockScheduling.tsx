'use client';

import { dateTimeText } from '@/lib/date-text';
import { logisticsInsightsService, type DockDoorRow, type YardVehicleRow } from '@/services/logistics-insights.service';
import { LiveTabShell, StatCard, useLoader } from '@/components/ui/LiveTabShell';
import { dockSummary } from './logistics-insights';

const DOOR_TONE: Record<string, string> = {
  available: 'bg-green-100 text-green-800',
  occupied: 'bg-blue-100 text-blue-800',
  loading: 'bg-blue-100 text-blue-800',
  unloading: 'bg-blue-100 text-blue-800',
  maintenance: 'bg-red-100 text-red-800',
  reserved: 'bg-amber-100 text-amber-800',
};

/** Dock doors and the yard queue waiting for them. */
export default function DockScheduling() {
  const { data, loading, error, retry } = useLoader<{ doors: DockDoorRow[]; vehicles: YardVehicleRow[] }>(async () => {
    const [doors, vehicles] = await Promise.all([logisticsInsightsService.dockDoors(), logisticsInsightsService.yardVehicles()]);
    return { doors, vehicles };
  });
  const doors = data?.doors ?? [];
  const s = dockSummary(doors, data?.vehicles ?? []);
  return (
    <LiveTabShell
      title="Dock Scheduling"
      description="Dock door status and the vehicles checked in to the yard. Assign a waiting vehicle to a door from the yard screen."
      href="/logistics/warehouse/yard"
      hrefLabel="Open yard"
      loading={loading}
      error={error}
      empty={doors.length === 0 && s.inYard === 0}
      emptyText="No dock doors or yard vehicles yet."
      onRetry={retry}
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Doors free" value={`${s.available}/${s.doors}`} tone="text-green-600" />
        <StatCard label="Door utilisation" value={`${s.utilisation}%`} tone="text-orange-600" />
        <StatCard label="Vehicles in yard" value={s.inYard} tone="text-blue-600" />
        <StatCard label="Avg wait (min)" value={s.avgWait || '—'} tone="text-purple-600" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg bg-white p-4 shadow-sm">
          <h3 className="mb-3 font-semibold text-gray-900">Dock doors</h3>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
            {doors.map((d) => (
              <div key={d.id} className="rounded-lg border border-gray-200 p-3 text-sm">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-gray-900">{d.doorName || d.doorNo}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs ${DOOR_TONE[(d.status ?? '').toLowerCase()] ?? 'bg-gray-100 text-gray-700'}`}>{d.status}</span>
                </div>
                <div className="mt-1 text-xs text-gray-500">{d.type}</div>
                {d.currentVehicle && <div className="mt-1 text-xs text-gray-700">{d.currentVehicle}{d.carrier ? ` · ${d.carrier}` : ''}</div>}
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-lg bg-white p-4 shadow-sm">
          <h3 className="mb-3 font-semibold text-gray-900">Waiting for a door ({(s.waiting ?? []).length})</h3>
          {(s.waiting ?? []).length === 0 ? (
            <p className="text-sm text-gray-500">No vehicles waiting.</p>
          ) : (
            <table className="min-w-full text-sm">
              <thead className="text-left text-xs uppercase text-gray-500">
                <tr><th className="py-1">Vehicle</th><th className="py-1">Carrier</th><th className="py-1">Checked in</th><th className="py-1 text-right">Wait</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(s.waiting ?? []).map((v) => (
                  <tr key={v.id}>
                    <td className="py-1.5 font-medium text-gray-900">{v.vehicleNo}{v.appointmentNo ? <span className="text-xs text-gray-500"> · {v.appointmentNo}</span> : null}</td>
                    <td className="py-1.5">{v.carrierName ?? '—'}</td>
                    <td className="py-1.5">{v.checkInTime ? dateTimeText(v.checkInTime) : '—'}</td>
                    <td className="py-1.5 text-right">{Number(v.waitTime) ? `${v.waitTime} min` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </LiveTabShell>
  );
}
