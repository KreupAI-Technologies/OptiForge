'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Installation, installations, INSTALL_STATUS_TONE } from '@/services/installation.service';
import { isoDay } from '@/services/warranty.service';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Month view of scheduled installations, by scheduled date. */
export function InstallationCalendar() {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [rows, setRows] = useState<Installation[]>([]);
  const [error, setError] = useState<string | null>(null);

  const days = useMemo(() => {
    const first = new Date(month);
    const offset = (first.getDay() + 6) % 7;
    const start = new Date(first.getFullYear(), first.getMonth(), 1 - offset);
    return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  }, [month]);

  useEffect(() => {
    setError(null);
    installations
      .list({ from: isoDay(days[0]), to: isoDay(days[41]), status: 'scheduled,in_progress,completed,handed_over' })
      .then(setRows)
      .catch((e) => setError(e.message));
  }, [days]);

  const byDay = useMemo(() => {
    const m = new Map<string, Installation[]>();
    for (const r of rows) {
      if (!r.scheduledDate) continue;
      const k = isoDay(new Date(r.scheduledDate));
      m.set(k, [...(m.get(k) ?? []), r]);
    }
    return m;
  }, [rows]);

  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const today = isoDay();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Installation Calendar</h1>
          <p className="text-sm text-gray-500">Scheduled installations by day and slot</p>
        </div>
        <div className="flex items-center gap-2">
          <button aria-label="Previous month" onClick={() => shift(-1)} className="p-2 border rounded-lg bg-white">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-medium w-40 text-center">{month.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</span>
          <button aria-label="Next month" onClick={() => shift(1)} className="p-2 border rounded-lg bg-white">
            <ChevronRight className="w-4 h-4" />
          </button>
          <Link href="/after-sales-service/installations/pending" className="px-3 py-2 text-sm rounded-lg border bg-white">
            Unscheduled
          </Link>
        </div>
      </div>
      {error && <p className="text-red-600 text-sm">{error}</p>}
      <div className="grid grid-cols-7 gap-px bg-gray-200 border rounded-lg overflow-hidden">
        {WEEKDAYS.map((d) => (
          <div key={d} className="bg-gray-50 text-xs font-medium text-gray-600 px-2 py-1">
            {d}
          </div>
        ))}
        {days.map((d) => {
          const k = isoDay(d);
          const list = byDay.get(k) ?? [];
          const inMonth = d.getMonth() === month.getMonth();
          return (
            <div key={k} className={`bg-white min-h-[96px] p-1 ${inMonth ? '' : 'opacity-50'}`}>
              <div className={`text-xs mb-1 ${k === today ? 'font-bold text-blue-600' : 'text-gray-500'}`}>{d.getDate()}</div>
              <div className="space-y-1">
                {list
                  .sort((a, b) => (a.scheduledTimeSlot ?? '').localeCompare(b.scheduledTimeSlot ?? ''))
                  .map((r) => (
                    <Link
                      key={r.id}
                      href={`/after-sales-service/installations/view/${r.id}`}
                      className={`block text-[11px] rounded px-1 py-0.5 truncate ${INSTALL_STATUS_TONE[r.status]}`}
                      title={`${r.installationNumber} · ${r.customerName} · ${r.leadTechnician ?? ''}`}
                    >
                      {r.scheduledTimeSlot?.slice(0, 5)} {r.customerName}
                    </Link>
                  ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
