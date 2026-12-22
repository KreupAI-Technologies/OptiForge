'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { MapPin, Navigation, RefreshCw, Route } from 'lucide-react';
import {
  DayRoute,
  FIELD_STATUS_LABEL,
  FIELD_STATUS_TONE,
  fieldService,
  Technician,
  TECH_LABEL,
  TECH_TONE,
  today,
} from '@/services/field-service.service';

const mapsLink = (coords: string | null, address: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(coords ?? address)}`;

/**
 * Technician tracking and routing: every technician's live status and last
 * position, and for one technician the day's route (nearest next stop within
 * each time slot), which can be planned and saved.
 */
export function RoutePlanner({ initialTechnician, initialDate }: { initialTechnician?: string | null; initialDate?: string | null }) {
  const [techs, setTechs] = useState<Technician[]>([]);
  const [techId, setTechId] = useState(initialTechnician ?? '');
  const [date, setDate] = useState(initialDate ?? today());
  const [route, setRoute] = useState<DayRoute | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadTechs = useCallback(() => {
    fieldService
      .technicians()
      .then((t) => {
        setTechs(t);
        setTechId((cur) => cur || t[0]?.id || '');
      })
      .catch((e) => setError(e.message));
  }, []);
  useEffect(loadTechs, [loadTechs]);

  useEffect(() => {
    if (!techId) return setRoute(null);
    setError(null);
    fieldService.route(techId, date).then(setRoute).catch((e) => setError(e.message));
  }, [techId, date]);

  const optimise = async () => {
    setBusy(true);
    setError(null);
    try {
      setRoute(await fieldService.optimizeRoute(techId, date));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Navigation className="h-6 w-6" /> Technician Tracking and Routes</h1>
          <p className="text-sm text-gray-500">Where technicians are and the order of their visits</p>
        </div>
        <button onClick={loadTechs} className="px-3 py-2 text-sm border rounded-lg bg-white inline-flex items-center gap-1"><RefreshCw className="h-4 w-4" /> Refresh</button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="grid lg:grid-cols-3 gap-4">
        <div className="bg-white border rounded-lg divide-y">
          <h2 className="font-semibold px-4 py-3">Technicians ({techs.length})</h2>
          {techs.length === 0 && (
            <p className="p-4 text-sm text-gray-500">
              No technicians yet. <Link className="text-blue-600" href="/after-sales-service/field-service/schedule">Add technicians</Link>
            </p>
          )}
          {techs.map((t) => (
            <button key={t.id} onClick={() => setTechId(t.id)} className={`w-full text-left px-4 py-2 ${techId === t.id ? 'bg-blue-50' : 'hover:bg-gray-50'}`}>
              <div className="flex justify-between">
                <span className="font-medium text-sm">{t.technicianName}</span>
                <span className={`px-2 py-0.5 rounded text-xs ${TECH_TONE[t.availabilityStatus]}`}>{TECH_LABEL[t.availabilityStatus]}</span>
              </div>
              <p className="text-xs text-gray-500 flex items-center gap-1">
                <MapPin className="h-3 w-3" /> {t.currentLocation ?? t.baseLocation ?? 'no position'}
              </p>
            </button>
          ))}
        </div>
        <div className="lg:col-span-2 bg-white border rounded-lg">
          <div className="flex flex-wrap items-center gap-2 px-4 py-3 border-b">
            <h2 className="font-semibold flex-1">{route ? `${route.technician.technicianName}'s route` : 'Route'}</h2>
            <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="px-2 py-1.5 text-sm border rounded-lg" />
            <button disabled={!techId || busy} onClick={optimise} className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white disabled:opacity-50 inline-flex items-center gap-1">
              <Route className="h-4 w-4" /> {busy ? 'Planning…' : 'Plan and save route'}
            </button>
          </div>
          {route && (
            <div className="p-4 space-y-3">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm">
                <div className="bg-gray-50 rounded p-2"><p className="text-xs text-gray-500">Stops</p><b>{(route.stops ?? []).length}</b></div>
                <div className="bg-gray-50 rounded p-2"><p className="text-xs text-gray-500">Distance</p><b>{route.totalKm} km</b></div>
                <div className="bg-gray-50 rounded p-2"><p className="text-xs text-gray-500">Driving</p><b>{route.travelMinutes} min</b></div>
                <div className="bg-gray-50 rounded p-2"><p className="text-xs text-gray-500">On site</p><b>{route.workMinutes} min</b></div>
              </div>
              <p className="text-xs text-gray-500">
                {route.optimised ? 'Saved route.' : 'Suggested order, not saved yet.'} Starts at {route.start ?? 'an unknown position'}.
                {route.missingCoordinates > 0 && ` ${route.missingCoordinates} stop(s) have no GPS position and are placed by booking order.`}
              </p>
              {(route.stops ?? []).length === 0 && <p className="text-sm text-gray-500">No visits booked that day.</p>}
              <ol className="space-y-2">
                {(route.stops ?? []).map((s) => (
                  <li key={s.job.id} className="flex gap-3 items-start border rounded-lg p-2">
                    <span className="h-7 w-7 rounded-full bg-blue-600 text-white text-sm flex items-center justify-center shrink-0">{s.sequence}</span>
                    <div className="flex-1 text-sm">
                      <div className="flex justify-between">
                        <Link href={`/after-sales-service/field-service/view/${s.job.id}`} className="text-blue-600 font-medium">{s.job.jobNumber}</Link>
                        <span className={`px-2 py-0.5 rounded text-xs ${FIELD_STATUS_TONE[s.job.status]}`}>{FIELD_STATUS_LABEL[s.job.status]}</span>
                      </div>
                      <p>{s.job.customerName} · {s.job.scheduledTimeSlot ?? 'any time'}</p>
                      <p className="text-xs text-gray-500">{s.job.serviceAddress}</p>
                      <p className="text-xs text-gray-500">
                        {s.legKm != null ? `${s.legKm} km · ~${s.legMinutes} min from the previous stop` : 'distance unknown'} ·{' '}
                        <a className="text-blue-600" target="_blank" rel="noreferrer" href={mapsLink(s.job.gpsCoordinates, s.job.serviceAddress)}>Directions</a>
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
