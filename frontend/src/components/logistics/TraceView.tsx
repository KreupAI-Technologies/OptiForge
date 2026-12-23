'use client';

import { dateTimeText, percentOf } from '@/lib/date-text';
import React from 'react';
import { CheckCircle2, Clock, MapPin, Navigation, Truck, User, AlertTriangle } from 'lucide-react';
import GeoMap, { GeoMarker } from '@/components/logistics/GeoMap';
import { osmUrl, toNum, Trace } from '@/services/gps-tracking.service';

/** Matches the backend default (GPS_ARRIVAL_RADIUS_METERS). */
export const ARRIVAL_RADIUS_METERS = 300;

export const fmt = (v?: string | null) => (v ? dateTimeText(v) : '-');

export function traceMarkers(trace: Trace): GeoMarker[] {
  const m: GeoMarker[] = [];
  if (trace.origin.latitude != null && trace.origin.longitude != null) {
    m.push({ id: 'o', kind: 'origin', latitude: trace.origin.latitude, longitude: trace.origin.longitude, label: trace.origin.name || 'Origin' });
  }
  if (trace.destination.latitude != null && trace.destination.longitude != null) {
    m.push({
      id: 'd',
      kind: 'destination',
      latitude: trace.destination.latitude,
      longitude: trace.destination.longitude,
      label: trace.destination.name || 'Destination',
    });
  }
  if (trace.lastPosition) {
    m.push({
      id: 'c',
      kind: 'current',
      color: 'var(--chart-3)',
      latitude: trace.lastPosition.latitude,
      longitude: trace.lastPosition.longitude,
      label: trace.vehicle || 'Vehicle',
      title: `Last fix ${fmt(trace.lastPosition.recordedAt)}`,
    });
  }
  return m;
}

/** Map, progress numbers and event timeline of a trip or shipment trace. */
export default function TraceView({ trace, mapHeight = 380 }: { trace: Trace; mapHeight?: number }) {
  const dest = trace.destination;
  const fence =
    dest.latitude != null && dest.longitude != null
      ? { latitude: dest.latitude, longitude: dest.longitude, radiusMeters: ARRIVAL_RADIUS_METERS }
      : undefined;
  const total =
    trace.distanceRemainingKm != null ? trace.distanceTravelledKm + trace.distanceRemainingKm : null;
  const pct = trace.arrivedAt ? 100 : total ? percentOf(trace.distanceTravelledKm, total) : null;
  const overdue = !trace.arrivedAt && trace.plannedArrival && new Date(trace.plannedArrival) < new Date();

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        <Stat icon={<Truck className="h-4 w-4" />} label="Vehicle" value={trace.vehicle || 'Not assigned'} />
        <Stat icon={<User className="h-4 w-4" />} label="Driver" value={trace.driver || '-'} />
        <Stat icon={<Navigation className="h-4 w-4" />} label="Travelled" value={`${trace.distanceTravelledKm} km`} />
        <Stat
          icon={<MapPin className="h-4 w-4" />}
          label="Remaining"
          value={trace.distanceRemainingKm != null ? `${trace.distanceRemainingKm} km` : dest.latitude == null ? 'No destination coordinates' : '-'}
        />
        <Stat
          icon={trace.arrivedAt ? <CheckCircle2 className="h-4 w-4 text-green-600" /> : overdue ? <AlertTriangle className="h-4 w-4 text-red-600" /> : <Clock className="h-4 w-4" />}
          label={trace.arrivedAt ? 'Arrived' : 'Planned arrival'}
          value={trace.arrivedAt ? fmt(trace.arrivedAt) : fmt(trace.plannedArrival)}
          tone={overdue ? 'text-red-600' : undefined}
        />
      </div>
      {pct != null && (
        <div>
          <div className="mb-1 flex justify-between text-xs text-gray-600">
            <span>{trace.origin.name || 'Origin'}</span>
            <span>{pct}%</span>
            <span>{dest.name || 'Destination'}</span>
          </div>
          <div className="h-2 w-full rounded-full bg-gray-200">
            <div className="h-2 rounded-full bg-blue-600" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
          </div>
        </div>
      )}
      <GeoMap
        path={trace.points}
        markers={traceMarkers(trace)}
        geofence={fence}
        height={mapHeight}
        emptyText="No GPS positions received for this trip yet"
      />
      <div>
        <h3 className="mb-2 text-sm font-semibold text-gray-900">Tracking events</h3>
        {(trace.events ?? []).length === 0 ? (
          <p className="text-sm text-gray-500">No tracking events yet.</p>
        ) : (
          <ol className="space-y-2">
            {[...trace.events].reverse().map((e) => {
              const lat = toNum(e.latitude);
              const lng = toNum(e.longitude);
              return (
                <li key={e.id} className={`rounded-lg border p-3 text-sm ${e.isException && !e.isResolved ? 'border-red-200 bg-red-50' : 'border-gray-200 bg-white'}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-gray-900">
                      {e.eventType}
                      {e.exceptionType ? ` · ${e.exceptionType}` : ''}
                    </span>
                    <span className="text-xs text-gray-500">{fmt(e.eventTimestamp)}</span>
                  </div>
                  <p className="mt-1 text-gray-700">{e.description}</p>
                  <div className="mt-1 flex flex-wrap gap-3 text-xs text-gray-500">
                    {e.locationName && <span>{e.locationName}</span>}
                    {lat != null && lng != null && (
                      <a className="text-blue-600 hover:underline" href={osmUrl(lat, lng)} target="_blank" rel="noopener noreferrer">
                        {lat.toFixed(5)}, {lng.toFixed(5)}
                      </a>
                    )}
                    {e.delayMinutes ? <span className="text-red-600">{e.delayMinutes} min late</span> : null}
                    {e.isException && <span>{e.isResolved ? 'Resolved' : e.exceptionStatus || 'Open'}</span>}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}

function Stat({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone?: string }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-3">
      <div className="flex items-center gap-1 text-xs text-gray-500">
        {icon}
        {label}
      </div>
      <div className={`mt-1 truncate text-sm font-semibold ${tone ?? 'text-gray-900'}`}>{value}</div>
    </div>
  );
}
