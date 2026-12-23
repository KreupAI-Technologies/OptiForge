'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { use, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, BarChart3, Calendar, CheckCircle2, Clock, MapPin, Timer, TrendingUp, XCircle } from 'lucide-react';
import { AttendanceService, type Attendance } from '@/services/attendance.service';
import { EmployeeService } from '@/services/employee.service';
import { DayStatus, dayStatus, inMonth, monthSummary } from '@/components/hr/attendance-month';

const STATUS: Record<DayStatus, { label: string; color: string; icon: React.ReactNode }> = {
  present: { label: 'Present', color: 'bg-green-100 text-green-700', icon: <CheckCircle2 className="w-4 h-4" /> },
  absent: { label: 'Absent', color: 'bg-red-100 text-red-700', icon: <XCircle className="w-4 h-4" /> },
  half_day: { label: 'Half Day', color: 'bg-yellow-100 text-yellow-700', icon: <AlertTriangle className="w-4 h-4" /> },
  leave: { label: 'Leave', color: 'bg-blue-100 text-blue-700', icon: <Calendar className="w-4 h-4" /> },
  holiday: { label: 'Holiday / Off', color: 'bg-purple-100 text-purple-700', icon: <Calendar className="w-4 h-4" /> },
};

const hhmm = (d?: Date) => (d && !isNaN(new Date(d).getTime()) ? new Date(d).toTimeString().slice(0, 5) : '-');
const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const fmtDate = (ymd: string) => new Date(`${ymd}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const pct = (v: number | null) => (v === null ? '—' : `${v}%`);

function Row({ label, value, tone = 'text-gray-900' }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="flex justify-between text-sm py-1">
      <span className="text-gray-600">{label}</span>
      <span className={`font-semibold ${tone}`}>{value}</span>
    </div>
  );
}

/**
 * One employee's attendance month. The route id is an attendance row (from the
 * attendance list) or an employee id; a row opens its employee on its month.
 */
export default function ViewAttendancePage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter();
  const [employeeId, setEmployeeId] = useState<string | null>(null);
  const [employee, setEmployee] = useState<{ name: string; code: string; designation: string; department: string } | null>(null);
  const [month, setMonth] = useState(monthOf(new Date()));
  const [rows, setRows] = useState<Attendance[]>([]);
  const [activeTab, setActiveTab] = useState<'details' | 'summary' | 'analytics'>('details');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Resolve whose attendance this is.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const row = await AttendanceService.getAttendanceById(params.id);
        if (cancelled) return;
        setEmployeeId(row.employeeId);
        setMonth(monthOf(new Date(row.date)));
      } catch {
        if (!cancelled) setEmployeeId(params.id);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  useEffect(() => {
    if (!employeeId) return;
    let cancelled = false;
    EmployeeService.getEmployeeById(employeeId)
      .then((e: any) => {
        if (cancelled) return;
        setEmployee({
          name: e.fullName || [e.firstName, e.lastName].filter(Boolean).join(' ') || e.employeeCode,
          code: e.employeeCode ?? '',
          designation: e.designation ?? '',
          department: e.departmentName ?? e.department?.name ?? '',
        });
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : 'Employee not found'));
    return () => {
      cancelled = true;
    };
  }, [employeeId]);

  useEffect(() => {
    if (!employeeId) return;
    let cancelled = false;
    const [y, m] = month.split('-').map(Number);
    const last = new Date(y, m, 0).getDate();
    setLoading(true);
    AttendanceService.getAttendance({ employeeId, startDate: `${month}-01`, endDate: `${month}-${String(last).padStart(2, '0')}` })
      .then((list) => {
        if (!cancelled) {
          setRows(inMonth(list, month));
          setError(null);
        }
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : 'Failed to load attendance'))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [employeeId, month]);

  const s = useMemo(() => monthSummary(rows), [rows]);

  return (
    <div className="p-3">
      {error && <div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div className="mb-3 flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => router.push('/hr/attendance')}>
            <ArrowLeft />
            <span className="text-gray-700">Back</span>
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Attendance details</h1>
            <p className="text-gray-600 mt-1 text-sm">
              {employee ? [`${employee.name}${employee.code ? ` (${employee.code})` : ''}`, employee.designation, employee.department].filter(Boolean).join(' • ') : 'Loading…'}
            </p>
          </div>
        </div>
        <label className="text-sm font-medium text-gray-700">
          Month
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="h-8 ml-2 rounded border border-gray-300 px-2 text-sm" />
        </label>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-2">
        <div className="p-3 rounded-lg border border-gray-200 bg-white">
          <div className="text-xl font-semibold">{s.presentDays}</div>
          <div className="text-gray-600 text-sm">Present days</div>
        </div>
        <div className="p-3 rounded-lg border border-gray-200 bg-white">
          <div className="text-xl font-semibold">{s.absentDays}</div>
          <div className="text-gray-600 text-sm">Absent days</div>
        </div>
        <div className="p-3 rounded-lg border border-gray-200 bg-white">
          <div className="text-xl font-semibold">{pct(s.attendancePct)}</div>
          <div className="text-gray-600 text-sm">Attendance rate</div>
        </div>
        <div className="p-3 rounded-lg border border-gray-200 bg-white">
          <div className="text-xl font-semibold">{s.totalHours}</div>
          <div className="text-gray-600 text-sm">Hours worked</div>
        </div>
        <div className="p-3 rounded-lg border border-gray-200 bg-white">
          <div className="text-xl font-semibold">{s.overtimeHours}</div>
          <div className="text-gray-600 text-sm">Overtime hours</div>
        </div>
      </div>

      <div className="bg-white rounded-lg border border-gray-200">
        <div className="border-b border-gray-200 flex gap-3 px-3">
          {(
            [
              ['details', 'Daily details'],
              ['summary', 'Monthly summary'],
              ['analytics', 'Analytics'],
            ] as const
          ).map(([tab, label]) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`py-4 border-b-2 font-medium ${activeTab === tab ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-600 hover:text-gray-900'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="p-3">
          {loading && <p className="text-sm text-gray-500">Loading…</p>}
          {!loading && rows.length === 0 && <p className="text-sm text-gray-500">No attendance recorded for this month.</p>}

          {!loading && rows.length > 0 && activeTab === 'details' && (
            <div className="overflow-x-auto">
              <DataGrid emptyText={null}>
                <thead>
                  <tr>
                    {['Date', 'Day', 'Check in', 'Check out', 'Hours', 'Status', 'Location', 'Remarks'].map((h) => (
                      <th key={h}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const st = STATUS[dayStatus(r.status)];
                    const d = new Date(r.date);
                    return (
                      <tr key={r.id}>
                        <td className="font-semibold text-gray-900">{d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</td>
                        <td className="text-gray-600">{d.toLocaleDateString('en-IN', { weekday: 'long' })}</td>
                        <td>
                          <span className="inline-flex items-center gap-1">
                            {r.checkInTime && <Clock className="w-4 h-4 text-green-600" />}
                            {hhmm(r.checkInTime)}
                            {(r.lateByMinutes ?? 0) > 0 && <span className="px-2 py-0.5 bg-red-100 text-red-700 rounded text-xs">Late {r.lateByMinutes}m</span>}
                          </span>
                        </td>
                        <td>
                          <span className="inline-flex items-center gap-1">
                            {r.checkOutTime && <Clock className="w-4 h-4 text-red-600" />}
                            {hhmm(r.checkOutTime)}
                            {(r.earlyLeavingMinutes ?? 0) > 0 && (
                              <span className="px-2 py-0.5 bg-yellow-100 text-yellow-700 rounded text-xs">Early {r.earlyLeavingMinutes}m</span>
                            )}
                          </span>
                        </td>
                        <td>
                          {r.totalHours ? (
                            <>
                              {Number(r.totalHours ?? 0).toFixed(2)} hrs
                              {(r.overtimeHours ?? 0) > 0 && <div className="text-xs text-orange-600">+{r.overtimeHours!.toFixed(2)} OT</div>}
                            </>
                          ) : (
                            <span className="text-gray-400">-</span>
                          )}
                        </td>
                        <td>
                          <span className={`px-1.5 py-0.5 rounded text-xs font-medium inline-flex items-center gap-1 ${st.color}`}>
                            {st.icon}
                            {st.label}
                          </span>
                        </td>
                        <td className="text-gray-600">{r.location || '-'}</td>
                        <td className="text-gray-600">{r.remarks || '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </DataGrid>
            </div>
          )}

          {!loading && rows.length > 0 && activeTab === 'summary' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <div className="p-3 border border-gray-200 rounded-lg">
                <h4 className="font-semibold text-gray-900 mb-2">Days</h4>
                <Row label="Present" value={`${s.presentDays} days`} tone="text-green-600" />
                <Row label="Absent" value={`${s.absentDays} days`} tone="text-red-600" />
                <Row label="Half day" value={`${s.halfDays} days`} tone="text-yellow-600" />
                <Row label="Leave" value={`${s.leaveDays} days`} tone="text-blue-600" />
                <Row label="Holidays / week offs" value={`${s.holidays} days`} tone="text-purple-600" />
                <Row label="Working days recorded" value={`${s.workingDays} days`} />
              </div>
              <div className="p-3 border border-gray-200 rounded-lg">
                <h4 className="font-semibold text-gray-900 mb-2">Hours</h4>
                <Row label="Hours worked" value={`${s.totalHours} hrs`} />
                <Row label="Overtime" value={`${s.overtimeHours} hrs`} tone="text-orange-600" />
                <Row label="Average per day worked" value={s.avgHoursPerDay === null ? '—' : `${s.avgHoursPerDay} hrs`} />
                <Row label="Late arrivals" value={`${s.lateCount} times`} tone="text-red-600" />
                <Row label="Early leavings" value={`${s.earlyLeaveCount} times`} tone="text-yellow-600" />
              </div>
              <div className="p-3 border border-gray-200 rounded-lg">
                <h4 className="font-semibold text-gray-900 mb-2">Attendance rate</h4>
                <div className="text-xl font-semibold text-gray-900 mb-2">{pct(s.attendancePct)}</div>
                <div className="w-full bg-gray-200 rounded-full h-3">
                  <div className="bg-blue-600 h-3 rounded-full" style={{ width: `${Math.min(s.attendancePct ?? 0, 100)}%` }} />
                </div>
                <p className="text-xs text-gray-500 mt-2">Present days plus half of half days, over working days recorded (holidays and week offs excluded).</p>
              </div>
            </div>
          )}

          {!loading && rows.length > 0 && activeTab === 'analytics' && (
            <div className="space-y-2">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                  <h4 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <Timer className="h-4 w-4 text-gray-400" />
                    Punctuality
                  </h4>
                  <div className="text-xl font-semibold text-gray-900 mb-2">{pct(s.punctualityPct)}</div>
                  <Row label="On-time check-ins" value={`${s.onTimeCount} days`} tone="text-green-600" />
                  <Row label="Late arrivals" value={`${s.lateCount} days`} tone="text-red-600" />
                  <Row label="Perfect days (on time, full day)" value={`${s.perfectDays} days`} />
                </div>
                <div className="p-3 bg-orange-50 rounded-lg border border-orange-200">
                  <h4 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-orange-600" />
                    Exceptions
                  </h4>
                  {(s.lateRuns ?? []).length === 0 && (s.earlyLeaveDates ?? []).length === 0 && (s.absentDates ?? []).length === 0 ? (
                    <p className="text-sm text-gray-600 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-green-600" /> No exceptions this month.
                    </p>
                  ) : (
                    <ul className="space-y-2 text-sm">
                      {(s.lateRuns ?? []).map((r) => (
                        <li key={r[0]} className="p-2 bg-white rounded border border-red-200">
                          <span className="font-semibold">{r.length} late arrivals in a row</span>: {fmtDate(r[0])} to {fmtDate(r[r.length - 1])}
                        </li>
                      ))}
                      {(s.earlyLeaveDates ?? []).length > 0 && (
                        <li className="p-2 bg-white rounded border border-yellow-200">
                          <span className="font-semibold">Left early</span>: {(s.earlyLeaveDates ?? []).map(fmtDate).join(', ')}
                        </li>
                      )}
                      {(s.absentDates ?? []).length > 0 && (
                        <li className="p-2 bg-white rounded border border-red-200">
                          <span className="font-semibold">Absent without leave</span>: {(s.absentDates ?? []).map(fmtDate).join(', ')}
                        </li>
                      )}
                    </ul>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className="p-3 bg-purple-50 rounded-lg border border-purple-200">
                  <h4 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-purple-600" />
                    Check-in locations
                  </h4>
                  {(s.locations ?? []).map((l) => (
                    <Row key={l.location} label={l.location} value={`${l.days} days (${l.pct}%)`} />
                  ))}
                </div>
                <div className="p-3 bg-indigo-50 rounded-lg border border-indigo-200">
                  <h4 className="font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-indigo-600" />
                    Work pattern
                  </h4>
                  <Row label="Average hours per day worked" value={s.avgHoursPerDay === null ? '—' : s.avgHoursPerDay} />
                  <Row label="Overtime hours" value={s.overtimeHours} tone="text-orange-600" />
                  <Row
                    label="Overtime days"
                    value={rows.filter((r) => (r.overtimeHours ?? 0) > 0).length}
                    tone="text-orange-600"
                  />
                  <p className="text-xs text-gray-500 mt-2 flex items-center gap-1">
                    <TrendingUp className="w-3 h-3" /> From this month&apos;s attendance rows.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
