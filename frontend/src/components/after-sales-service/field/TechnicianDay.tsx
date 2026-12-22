'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Smartphone } from 'lucide-react';
import {
  DayRoute,
  FIELD_STATUS_LABEL,
  FIELD_STATUS_TONE,
  FieldJob,
  fieldService,
  Technician,
  today,
} from '@/services/field-service.service';
import { FieldAction, FieldJobActionDialog } from './FieldJobActions';

/** The technician's phone view: today's visits in route order with check-in and completion. */
export function TechnicianDay() {
  const [techs, setTechs] = useState<Technician[]>([]);
  const [techId, setTechId] = useState('');
  const [route, setRoute] = useState<DayRoute | null>(null);
  const [dialog, setDialog] = useState<{ job: FieldJob; action: FieldAction } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fieldService
      .technicians()
      .then((t) => {
        setTechs(t);
        setTechId((c) => c || t[0]?.id || '');
      })
      .catch((e) => setError(e.message));
  }, []);
  const load = useCallback(() => {
    if (!techId) return;
    fieldService.route(techId, today()).then(setRoute).catch((e) => setError(e.message));
  }, [techId]);
  useEffect(load, [load]);

  const checkIn = (job: FieldJob) => {
    setError(null);
    const go = (loc?: string) =>
      fieldService
        .start(job.id, loc)
        .then(load)
        .catch((e) => setError(e.message));
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (p) => go(`${Number(p.coords.latitude ?? 0).toFixed(5)},${Number(p.coords.longitude ?? 0).toFixed(5)}`),
        () => go(),
        { timeout: 5000 },
      );
    } else go();
  };

  return (
    <div className="max-w-md mx-auto space-y-3">
      <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Smartphone className="h-6 w-6" /> My visits today</h1>
      <select aria-label="Technician" value={techId} onChange={(e) => setTechId(e.target.value)} className="w-full border rounded-lg px-3 py-2 text-sm">
        {techs.length === 0 && <option value="">No technicians</option>}
        {techs.map((t) => (
          <option key={t.id} value={t.id}>{t.technicianName}</option>
        ))}
      </select>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {route && (route.stops ?? []).length === 0 && <p className="text-sm text-gray-500">Nothing booked today.</p>}
      {route?.stops.map((s) => (
        <div key={s.job.id} className="bg-white border rounded-lg p-3 space-y-1">
          <div className="flex justify-between">
            <span className="font-semibold">#{s.sequence} {s.job.customerName}</span>
            <span className={`px-2 py-0.5 rounded text-xs ${FIELD_STATUS_TONE[s.job.status]}`}>{FIELD_STATUS_LABEL[s.job.status]}</span>
          </div>
          <p className="text-sm">{s.job.scheduledTimeSlot ?? 'any time'} · {s.job.serviceAddress}</p>
          <p className="text-xs text-gray-500">{s.job.workDescription}</p>
          {s.job.siteContactPhone && (
            <a href={`tel:${s.job.siteContactPhone}`} className="text-sm text-blue-600">Call {s.job.siteContactPerson ?? 'site'}</a>
          )}
          <div className="flex gap-2 pt-1">
            {s.job.status === 'dispatched' && (
              <button onClick={() => checkIn(s.job)} className="flex-1 py-2 rounded-lg bg-blue-600 text-white text-sm">Check in</button>
            )}
            {s.job.status === 'in_progress' && (
              <button onClick={() => setDialog({ job: s.job, action: 'complete' })} className="flex-1 py-2 rounded-lg bg-green-600 text-white text-sm">Complete</button>
            )}
            {s.job.status === 'assigned' && <p className="text-xs text-gray-500">Waiting for dispatch</p>}
            <Link href={`/after-sales-service/field-service/view/${s.job.id}`} className="py-2 px-3 rounded-lg border text-sm">Details</Link>
          </div>
        </div>
      ))}
      {dialog && (
        <FieldJobActionDialog
          action={dialog.action}
          job={dialog.job}
          onClose={() => setDialog(null)}
          onDone={() => {
            setDialog(null);
            load();
          }}
        />
      )}
    </div>
  );
}
