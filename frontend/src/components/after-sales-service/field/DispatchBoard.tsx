'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, RefreshCw, Send, UserPlus } from 'lucide-react';
import {
  DispatchBoard as Board,
  FIELD_STATUS_LABEL,
  FIELD_STATUS_TONE,
  FieldJob,
  fieldService,
  PRIORITY_TONE,
  TECH_LABEL,
  TECH_TONE,
  today,
} from '@/services/field-service.service';
import { FieldAction, FieldJobActionDialog } from './FieldJobActions';

const shift = (d: string, days: number) => {
  const x = new Date(`${d}T00:00:00`);
  x.setDate(x.getDate() + days);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

/**
 * The dispatcher's day: jobs nobody has yet (with the best technicians to
 * send, one click to assign), and each technician's booked jobs and capacity,
 * with dispatch on every assigned job.
 */
export function DispatchBoard() {
  const [date, setDate] = useState(today());
  const [board, setBoard] = useState<Board | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ job: FieldJob; action: FieldAction } | null>(null);

  const load = useCallback(() => {
    setError(null);
    fieldService.dispatchBoard(date).then(setBoard).catch((e) => setError(e.message));
  }, [date]);
  useEffect(load, [load]);

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const dispatchAll = (jobs: FieldJob[]) =>
    run('all', async () => {
      for (const j of jobs.filter((x) => x.status === 'assigned')) await fieldService.dispatch(j.id);
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Field Service Dispatch Board</h1>
          <p className="text-sm text-gray-500">Assign the day&apos;s visits and send technicians out</p>
        </div>
        <div className="flex items-center gap-2">
          <button aria-label="Previous day" onClick={() => setDate(shift(date, -1))} className="p-2 border rounded-lg bg-white"><ChevronLeft className="h-4 w-4" /></button>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="px-2 py-2 text-sm border rounded-lg" />
          <button aria-label="Next day" onClick={() => setDate(shift(date, 1))} className="p-2 border rounded-lg bg-white"><ChevronRight className="h-4 w-4" /></button>
          <button aria-label="Refresh" onClick={load} className="p-2 border rounded-lg bg-white"><RefreshCw className="h-4 w-4" /></button>
          <Link href="/after-sales-service/field-service/add" className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white">New job</Link>
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {!board ? (
        <p className="text-gray-500">Loading…</p>
      ) : (
        <div className="grid lg:grid-cols-3 gap-4">
          <div className="bg-white border rounded-lg">
            <h2 className="font-semibold px-4 py-3 border-b">Unassigned ({(board.unassigned ?? []).length})</h2>
            <div className="divide-y">
              {(board.unassigned ?? []).length === 0 && <p className="p-4 text-sm text-gray-500">Every job that day has a technician.</p>}
              {(board.unassigned ?? []).map((j) => (
                <div key={j.id} className="p-3 space-y-2">
                  <div className="flex justify-between">
                    <Link href={`/after-sales-service/field-service/view/${j.id}`} className="text-blue-600 font-medium text-sm">{j.jobNumber}</Link>
                    <span className={`px-2 py-0.5 rounded text-xs capitalize ${PRIORITY_TONE[j.priority] ?? ''}`}>{j.priority}</span>
                  </div>
                  <p className="text-sm">{j.customerName}</p>
                  <p className="text-xs text-gray-500">{j.scheduledTimeSlot ?? 'any time'} · {j.city ?? j.serviceAddress}</p>
                  {(j.suggestions ?? []).length === 0 && <p className="text-xs text-gray-500">No technician available.</p>}
                  <div className="flex flex-wrap gap-1">
                    {(j.suggestions ?? []).map((s) => (
                      <button
                        key={s.technicianId}
                        disabled={!!busy || s.full}
                        title={(s.reasons ?? []).join(' · ')}
                        onClick={() => run(j.id, () => fieldService.assign(j.id, s.technicianId))}
                        className="px-2 py-1 text-xs rounded border hover:bg-blue-50 disabled:opacity-50 inline-flex items-center gap-1"
                      >
                        <UserPlus className="h-3 w-3" /> {s.technicianName}
                        {s.distanceKm != null && <span className="text-gray-400">{s.distanceKm} km</span>}
                      </button>
                    ))}
                    <button onClick={() => setDialog({ job: j, action: 'assign' })} className="px-2 py-1 text-xs rounded border">Other…</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="lg:col-span-2 grid md:grid-cols-2 gap-4 content-start">
            {(board.technicians ?? []).length === 0 && (
              <p className="text-sm text-gray-500">
                No technicians yet. <Link className="text-blue-600" href="/after-sales-service/field-service/schedule">Add technicians</Link>
              </p>
            )}
            {(board.technicians ?? []).map((t) => (
              <div key={t.id} className="bg-white border rounded-lg">
                <div className="flex justify-between items-center px-3 py-2 border-b">
                  <div>
                    <p className="font-medium">{t.technicianName}</p>
                    <p className="text-xs text-gray-500">{t.load}/{t.maxJobsPerDay} booked · {(t.skills ?? []).join(', ') || 'no skills listed'}</p>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-xs ${TECH_TONE[t.availabilityStatus]}`}>{TECH_LABEL[t.availabilityStatus]}</span>
                </div>
                <div className="divide-y">
                  {(t.jobs ?? []).length === 0 && <p className="p-3 text-xs text-gray-500">Free all day.</p>}
                  {(t.jobs ?? []).map((j) => (
                    <div key={j.id} className="px-3 py-2 flex justify-between items-center gap-2 text-sm">
                      <div>
                        <Link href={`/after-sales-service/field-service/view/${j.id}`} className="text-blue-600">{j.jobNumber}</Link>
                        <span className="text-xs text-gray-500 ml-2">{j.scheduledTimeSlot ?? 'any time'}</span>
                        <p className="text-xs text-gray-600">{j.customerName}</p>
                      </div>
                      <div className="flex gap-1 items-center">
                        <span className={`px-2 py-0.5 rounded text-xs ${FIELD_STATUS_TONE[j.status]}`}>{FIELD_STATUS_LABEL[j.status]}</span>
                        {j.status === 'assigned' && (
                          <button disabled={!!busy} onClick={() => run(j.id, () => fieldService.dispatch(j.id))} className="px-2 py-1 text-xs rounded bg-blue-600 text-white disabled:opacity-50">
                            Dispatch
                          </button>
                        )}
                        {['assigned', 'dispatched'].includes(j.status) && (
                          <button onClick={() => setDialog({ job: j, action: 'unassign' })} className="px-2 py-1 text-xs rounded border">Unassign</button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                {(t.jobs ?? []).some((j) => j.status === 'assigned') && (
                  <div className="px-3 py-2 border-t flex justify-between">
                    <Link href={`/after-sales-service/field-service/tracking?technician=${t.id}&date=${date}`} className="text-xs text-blue-600">Route</Link>
                    <button disabled={!!busy} onClick={() => dispatchAll(t.jobs)} className="text-xs text-blue-600 inline-flex items-center gap-1 disabled:opacity-50">
                      <Send className="h-3 w-3" /> Dispatch all
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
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
