'use client';

import { DataGrid } from '@/components/data-grid';
import { gpsTrackingService, osmUrl, type FleetVehicle } from '@/services/gps-tracking.service';
import { LiveTabShell, StatCard, useLoader } from '@/components/ui/LiveTabShell';
import { fleetSummary } from './logistics-insights';

const ago = (m: number | null) => (m == null ? 'no fix' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`);

/** Last GPS fix of every vehicle with the trip it is running (logistics/tracking/fleet). */
export default function LiveTelematicsTracking() {
  const { data, loading, error, retry } = useLoader<FleetVehicle[]>(() => gpsTrackingService.fleet());
  const fleet = data ?? [];
  const s = fleetSummary(fleet);
  return (
    <LiveTabShell
      title="Live Telematics"
      description="Moving = speed over 3 km/h on a fix in the last 10 minutes. Silent = on a trip with no recent fix."
      href="/logistics/tracking"
      hrefLabel="Open fleet map"
      loading={loading}
      error={error}
      empty={fleet.length === 0}
      emptyText="No vehicles yet. Add them under Logistics → Vehicle master."
      onRetry={retry}
    >
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <StatCard label="Vehicles" value={s.vehicles} />
        <StatCard label="Moving" value={s.moving} tone="text-green-600" />
        <StatCard label="On a trip" value={s.onTrip} tone="text-blue-600" />
        <StatCard label="Silent on trip" value={s.silent} tone={s.silent ? 'text-red-600' : 'text-gray-900'} />
      </div>
      <div className="overflow-x-auto rounded-lg bg-white">
        <DataGrid>
          <thead className="text-gray-500">
            <tr>
              <th>Vehicle</th>
              <th>Driver</th>
              <th>Trip</th>
              <th className="text-right">Progress</th>
              <th className="text-right">Speed</th>
              <th>Last fix</th>
              <th>Position</th>
            </tr>
          </thead>
          <tbody>
            {fleet.map((v) => (
              <tr key={v.vehicleId} className={v.silent ? 'bg-red-50' : undefined}>
                <td>
                  <div className="font-medium text-gray-900">{v.registrationNumber}</div>
                  <div className="text-xs text-gray-500">{v.vehicleName} · {v.vehicleStatus}</div>
                </td>
                <td>{v.driverName ?? '—'}</td>
                <td>{v.trip ? `${v.trip.tripNumber} → ${v.trip.destinationName}` : '—'}</td>
                <td className="text-right">{v.trip?.completionPercentage != null ? `${v.trip.completionPercentage}%` : '—'}</td>
                <td className="text-right">{v.speed != null ? `${Math.round(v.speed)} km/h` : '—'}</td>
                <td>{ago(v.minutesSinceFix)}{v.moving ? <span className="ml-1 rounded bg-green-100 px-1.5 text-xs text-green-700">moving</span> : null}</td>
                <td>
                  {v.latitude != null && v.longitude != null ? (
                    <a href={osmUrl(v.latitude, v.longitude)} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">
                      {Number(v.latitude ?? 0).toFixed(4)}, {Number(v.longitude ?? 0).toFixed(4)}
                    </a>
                  ) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </DataGrid>
      </div>
    </LiveTabShell>
  );
}
