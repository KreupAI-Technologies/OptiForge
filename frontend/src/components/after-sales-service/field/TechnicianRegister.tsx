'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Shell } from '@/components/sales/DialogShell';
import {
  FieldJob,
  fieldService,
  FIELD_STATUS_TONE,
  Technician,
  TechAvailability,
  TechPerformance,
  TECH_LABEL,
  TECH_TONE,
  today,
} from '@/services/field-service.service';

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm';
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const list = (v: string) => v.split(',').map((s) => s.trim()).filter(Boolean);

function TechnicianDialog({ tech, onClose, onDone }: { tech: Technician | null; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({
    technicianName: tech?.technicianName ?? '',
    phone: tech?.phone ?? '',
    email: tech?.email ?? '',
    skills: (tech?.skills ?? []).join(', '),
    productExpertise: (tech?.productExpertise ?? []).join(', '),
    serviceAreas: (tech?.serviceAreas ?? []).join(', '),
    baseLocation: tech?.baseLocation ?? '',
    experienceYears: tech?.experienceYears != null ? String(tech.experienceYears) : '',
    vehicleNumber: tech?.vehicleNumber ?? '',
    maxJobsPerDay: String(tech?.maxJobsPerDay ?? 4),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await fieldService.saveTechnician(tech?.id ?? null, {
        technicianName: (f.technicianName ?? '').trim(),
        phone: (f.phone ?? '').trim(),
        email: (f.email ?? '').trim() || undefined,
        skills: list(f.skills),
        productExpertise: list(f.productExpertise),
        serviceAreas: list(f.serviceAreas),
        baseLocation: (f.baseLocation ?? '').trim() || undefined,
        experienceYears: f.experienceYears ? Number(f.experienceYears) : undefined,
        vehicleNumber: (f.vehicleNumber ?? '').trim() || undefined,
        maxJobsPerDay: Number(f.maxJobsPerDay) || 4,
      });
      onDone();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={tech ? `Edit ${tech.technicianName}` : 'Add technician'} onClose={onClose} onSubmit={submit} submitLabel="Save" busy={busy} error={error}>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">Name<input className={input} value={f.technicianName} onChange={set('technicianName')} required /></label>
        <label className="text-sm">Phone<input className={input} value={f.phone} onChange={set('phone')} required /></label>
        <label className="text-sm">Email<input type="email" className={input} value={f.email} onChange={set('email')} /></label>
        <label className="text-sm">Jobs per day<input type="number" min={1} max={20} className={input} value={f.maxJobsPerDay} onChange={set('maxJobsPerDay')} /></label>
        <label className="text-sm col-span-2">Skills (comma separated, e.g. repair, installation)<input className={input} value={f.skills} onChange={set('skills')} /></label>
        <label className="text-sm col-span-2">Product expertise<input className={input} value={f.productExpertise} onChange={set('productExpertise')} /></label>
        <label className="text-sm col-span-2">Service areas (cities)<input className={input} value={f.serviceAreas} onChange={set('serviceAreas')} /></label>
        <label className="text-sm">Base (lat,lng)<input className={input} value={f.baseLocation} onChange={set('baseLocation')} placeholder="9.9312,76.2673" /></label>
        <label className="text-sm">Experience (years)<input type="number" className={input} value={f.experienceYears} onChange={set('experienceYears')} /></label>
        <label className="text-sm">Vehicle number<input className={input} value={f.vehicleNumber} onChange={set('vehicleNumber')} /></label>
      </div>
    </Shell>
  );
}

/** Technician register (skills, areas, capacity, availability) and the week's schedule per technician. */
export function TechnicianRegister() {
  const [techs, setTechs] = useState<Technician[]>([]);
  const [jobs, setJobs] = useState<FieldJob[]>([]);
  const [weekStart, setWeekStart] = useState(() => {
    const d = new Date(`${today()}T00:00:00`);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
  });
  const [edit, setEdit] = useState<Technician | null | 'new'>(null);
  const [perf, setPerf] = useState<TechPerformance | null>(null);
  const [error, setError] = useState<string | null>(null);

  const days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i)),
    [weekStart],
  );
  const load = useCallback(async () => {
    setError(null);
    try {
      const [t, j] = await Promise.all([
        fieldService.technicians(),
        fieldService.list({ from: iso(days[0]), to: iso(days[6]), status: 'assigned,dispatched,in_progress,completed' }),
      ]);
      setTechs(t);
      setJobs(j);
    } catch (e: any) {
      setError(e.message);
    }
  }, [days]);
  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (t: Technician, s: TechAvailability) => {
    try {
      await fieldService.setTechnicianStatus(t.id, s);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const deactivate = async (t: Technician) => {
    if (!window.confirm(`Deactivate ${t.technicianName}?`)) return;
    try {
      await fieldService.deactivateTechnician(t.id);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const move = (n: number) => setWeekStart((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Engineer Schedule</h1>
          <p className="text-sm text-gray-500">Technicians, their availability and the week&apos;s visits</p>
        </div>
        <div className="flex gap-2 items-center">
          <button aria-label="Previous week" onClick={() => move(-7)} className="p-2 border rounded-lg bg-white"><ChevronLeft className="h-4 w-4" /></button>
          <span className="text-sm">{days[0].toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })} - {days[6].toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</span>
          <button aria-label="Next week" onClick={() => move(7)} className="p-2 border rounded-lg bg-white"><ChevronRight className="h-4 w-4" /></button>
          <button onClick={() => setEdit('new')} className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white inline-flex items-center gap-1"><Plus className="h-4 w-4" /> Add technician</button>
        </div>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr>
              <th className="px-3 py-2 text-left">Technician</th>
              {days.map((d) => (
                <th key={d.toISOString()} className="px-2 py-2 text-left whitespace-nowrap">{d.toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit' })}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {techs.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-6 text-center text-gray-500">No technicians yet. Add the first one.</td></tr>
            )}
            {techs.map((t) => (
              <tr key={t.id} className="border-t align-top">
                <td className="px-3 py-2 min-w-[220px]">
                  <button onClick={() => fieldService.performance(t.id).then(setPerf).catch((e) => setError(e.message))} className="font-medium text-blue-600">{t.technicianName}</button>
                  <p className="text-xs text-gray-500">{t.technicianCode} · {t.phone} · {t.maxJobsPerDay}/day</p>
                  <div className="flex flex-wrap gap-1 mt-1 items-center">
                    <select
                      aria-label="Availability"
                      value={t.availabilityStatus}
                      onChange={(e) => setStatus(t, e.target.value as TechAvailability)}
                      className={`text-xs rounded px-1 py-0.5 ${TECH_TONE[t.availabilityStatus]}`}
                    >
                      {(Object.keys(TECH_LABEL) as TechAvailability[]).map((s) => (
                        <option key={s} value={s}>{TECH_LABEL[s]}</option>
                      ))}
                    </select>
                    <button onClick={() => setEdit(t)} className="text-xs text-blue-600">Edit</button>
                    <button onClick={() => deactivate(t)} className="text-xs text-red-600">Deactivate</button>
                  </div>
                </td>
                {days.map((d) => {
                  const mine = jobs.filter((j) => j.technicianId === t.id && j.scheduledDate.slice(0, 10) === iso(d));
                  return (
                    <td key={d.toISOString()} className="px-2 py-2 min-w-[110px]">
                      {mine.map((j) => (
                        <Link key={j.id} href={`/after-sales-service/field-service/view/${j.id}`} className={`block mb-1 px-1.5 py-1 rounded text-xs ${FIELD_STATUS_TONE[j.status]}`}>
                          {j.scheduledTimeSlot?.slice(0, 5) ?? '--'} {j.customerName}
                        </Link>
                      ))}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {perf && (
        <div className="bg-white border rounded-lg p-4">
          <div className="flex justify-between">
            <h2 className="font-semibold">{perf.technician.technicianName}: performance</h2>
            <button onClick={() => setPerf(null)} className="text-sm text-gray-500">Close</button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-6 gap-2 mt-2 text-sm">
            <div><p className="text-xs text-gray-500">Completed</p><b>{perf.completed}</b></div>
            <div><p className="text-xs text-gray-500">Open</p><b>{perf.openJobs}</b></div>
            <div><p className="text-xs text-gray-500">First-time fix</p><b>{perf.firstTimeFixRate != null ? `${perf.firstTimeFixRate}%` : '-'}</b></div>
            <div><p className="text-xs text-gray-500">Rating</p><b>{perf.averageRating ?? '-'}</b></div>
            <div><p className="text-xs text-gray-500">Avg job</p><b>{perf.averageJobMinutes} min</b></div>
            <div><p className="text-xs text-gray-500">Hours worked</p><b>{perf.hoursWorked}</b></div>
          </div>
        </div>
      )}
      {edit && (
        <TechnicianDialog
          tech={edit === 'new' ? null : edit}
          onClose={() => setEdit(null)}
          onDone={() => {
            setEdit(null);
            load();
          }}
        />
      )}
    </div>
  );
}
