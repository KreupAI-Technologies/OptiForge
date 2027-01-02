'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import {
  Clock,
  Search,
  Filter,
  LogIn,
  LogOut,
  AlertCircle,
  CheckCircle,
  Edit,
} from 'lucide-react';
import { AttendanceService, AttendanceStatus, CheckInMethod } from '@/services/attendance.service';

interface DailyPunch {
    id: string;
    employeeId: string;
    employeeName: string;
    department: string;
    date: string;
    /** HH:MM, empty when not punched. */
    punchIn: string;
    punchOut: string;
    totalHours: number;
    overtimeHours: number;
    status: AttendanceStatus;
    method: string;
}

const STATUS_TEXT: Record<AttendanceStatus, string> = {
    [AttendanceStatus.PRESENT]: 'Present',
    [AttendanceStatus.ABSENT]: 'Absent',
    [AttendanceStatus.HALF_DAY]: 'Half Day',
    [AttendanceStatus.LATE]: 'Late',
    [AttendanceStatus.ON_LEAVE]: 'On Leave',
    [AttendanceStatus.WORK_FROM_HOME]: 'Work From Home',
    [AttendanceStatus.HOLIDAY]: 'Holiday',
    [AttendanceStatus.WEEKEND]: 'Week Off',
};

const pad = (n: number) => String(n).padStart(2, '0');
const clock = (d?: Date) => (d ? `${pad(d.getHours())}:${pad(d.getMinutes())}` : '');
const dayOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const toPunch = (r: Awaited<ReturnType<typeof AttendanceService.getAttendance>>[number]): DailyPunch => ({
    id: r.id,
    employeeId: r.employeeCode ?? r.employeeId,
    employeeName: r.employeeName ?? '',
    department: r.departmentName ?? '',
    date: dayOf(r.date),
    punchIn: clock(r.checkInTime),
    punchOut: clock(r.checkOutTime),
    totalHours: r.totalHours ?? 0,
    overtimeHours: r.overtimeHours ?? 0,
    status: r.status,
    method: r.checkInMethod === CheckInMethod.BIOMETRIC ? 'Biometric' : 'Manual',
});

export default function DailyPunchPage() {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedDate, setSelectedDate] = useState(() => dayOf(new Date()));
    const [departmentFilter, setDepartmentFilter] = useState('all');

    const [punches, setPunches] = useState<DailyPunch[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [savingId, setSavingId] = useState<string | null>(null);
    const [actionError, setActionError] = useState<string | null>(null);

    const patchPunch = (id: string, patch: Partial<DailyPunch>) =>
        setPunches((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));

    const handleSavePunch = async (punch: DailyPunch) => {
        setSavingId(punch.id); setActionError(null);
        try {
            const saved = await AttendanceService.updateAttendance(punch.id, {
                status: punch.status,
                checkInTime: punch.punchIn,
                checkOutTime: punch.punchOut,
            });
            const { totalHours, overtimeHours, status } = toPunch(saved);
            patchPunch(punch.id, { totalHours, overtimeHours, status });
            setEditingId(null);
        } catch (e) {
            setActionError(e instanceof Error ? e.message : 'Failed to save punch');
        } finally {
            setSavingId(null);
        }
    };

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true); setLoadError(null);
            try {
                const mapped = (await AttendanceService.getAttendance()).map(toPunch);
                if (!cancelled) {
                    setPunches(mapped);
                    // Nothing punched today yet: open on the latest day that has punches.
                    const days = mapped.map((m) => m.date.slice(0, 10)).filter(Boolean).sort();
                    setSelectedDate((d) => (!days.length || days.includes(d) ? d : days[days.length - 1]));
                }
            } catch (e) {
                if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setPunches([]); }
            } finally { if (!cancelled) setIsLoading(false); }
        })();
        return () => { cancelled = true; };
    }, []);

    const dayPunches = punches.filter((p) => !selectedDate || p.date.slice(0, 10) === selectedDate);

    const departments = Array.from(new Set(punches.map(p => p.department)));

    const filteredPunches = dayPunches.filter(punch => {
        const matchesSearch = (punch.employeeName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (punch.employeeId ?? '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesDept = departmentFilter === 'all' || punch.department === departmentFilter;
        return matchesSearch && matchesDept;
    });

    const getStatusColor = (status: string) => {
        switch (status) {
            case AttendanceStatus.PRESENT: return 'bg-green-50 text-green-700';
            case AttendanceStatus.ABSENT: return 'bg-red-50 text-red-700';
            case AttendanceStatus.HALF_DAY: return 'bg-orange-50 text-orange-700';
            case AttendanceStatus.LATE: return 'bg-yellow-50 text-yellow-700';
            default: return 'bg-gray-500/20 text-gray-600';
        }
    };

    const stats = {
        present: dayPunches.filter(p => p.status === AttendanceStatus.PRESENT).length,
        late: dayPunches.filter(p => p.status === AttendanceStatus.LATE).length,
        absent: dayPunches.filter(p => p.status === AttendanceStatus.ABSENT).length,
        notPunched: dayPunches.filter(p => p.punchIn && !p.punchOut).length
    };

    return (
        <div className="p-3 bg-white">
            <div className="w-full space-y-2">
                {isLoading && (<div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading…</div>)}
                {loadError && !isLoading && (<div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
                {actionError && (<div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>)}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
                            Daily Punch Records
                        </h1>
                        <p className="text-gray-600 mt-1">View and manage daily attendance punches</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <input
                            type="date"
                            value={selectedDate}
                            onChange={(e) => setSelectedDate(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    <div className="rounded-lg flex items-center gap-3 px-3 py-2 bg-white border border-gray-200">
                        <CheckCircle className="h-4 w-4 text-gray-400" />
                        <div>
                            <p className="text-gray-600 text-sm">Present</p>
                            <p className="text-xl font-semibold text-gray-900">{stats.present}</p>
                        </div>
                    </div>
                    <div className="rounded-lg flex items-center gap-3 px-3 py-2 bg-white border border-gray-200">
                        <AlertCircle className="h-4 w-4 text-gray-400" />
                        <div>
                            <p className="text-gray-600 text-sm">Late</p>
                            <p className="text-xl font-semibold text-gray-900">{stats.late}</p>
                        </div>
                    </div>
                    <div className="rounded-lg flex items-center gap-3 px-3 py-2 bg-white border border-gray-200">
                        <LogOut className="h-4 w-4 text-gray-400" />
                        <div>
                            <p className="text-gray-600 text-sm">Absent</p>
                            <p className="text-xl font-semibold text-gray-900">{stats.absent}</p>
                        </div>
                    </div>
                    <div className="bg-gray-500/10 border border-gray-500/30 rounded-lg p-3 flex items-center gap-3">
                        <Clock className="w-4 h-4 text-gray-600" />
                        <div>
                            <p className="text-gray-600 text-sm">Not Punched Out</p>
                            <p className="text-xl font-semibold text-gray-900">{stats.notPunched}</p>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg p-3 border border-gray-200 flex flex-wrap gap-2 items-center">
                    <div className="flex-1 min-w-[300px] relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 w-4 h-4" />
                        <input
                            type="text"
                            placeholder="Search employees..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-8 w-full pl-8 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-gray-600" />
                        <select
                            value={departmentFilter}
                            onChange={(e) => setDepartmentFilter(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        >
                            <option value="all">All Departments</option>
                            {departments.map(dept => (
                                <option key={dept} value={dept}>{dept}</option>
                            ))}
                        </select>
                    </div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <table className="of-table">
                        <thead>
                            <tr>
                                <th>Employee</th>
                                <th>Department</th>
                                <th className="text-center">Punch In</th>
                                <th className="text-center">Punch Out</th>
                                <th className="text-center">Total Hours</th>
                                <th className="text-center">OT</th>
                                <th className="text-center">Status</th>
                                <th className="text-center">Recorded By</th>
                                <th className="text-center">Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredPunches.map((punch) => (
                                <tr key={punch.id}>
                                    <td>
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-full flex items-center justify-center font-semibold bg-primary-100 text-primary-800">
                                                {(punch.employeeName ?? '').charAt(0)}
                                            </div>
                                            <div>
                                                <p className="text-gray-900 font-medium">{punch.employeeName}</p>
                                                <p className="text-xs text-gray-600">{punch.employeeId}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="text-gray-700">{punch.department}</td>
                                    <td className="text-center">
                                        {editingId === punch.id ? (
                                            <input
                                                type="time"
                                                aria-label="Punch in"
                                                value={punch.punchIn}
                                                onChange={(e) => patchPunch(punch.id, { punchIn: e.target.value })}
                                                className="h-8 rounded border border-gray-300 px-2 text-sm"
                                            />
                                        ) : punch.punchIn ? (
                                            <div className="flex items-center justify-center gap-1 text-green-700">
                                                <LogIn className="w-4 h-4" />
                                                {punch.punchIn}
                                            </div>
                                        ) : (
                                            <span className="text-gray-500">-</span>
                                        )}
                                    </td>
                                    <td className="text-center">
                                        {editingId === punch.id ? (
                                            <input
                                                type="time"
                                                aria-label="Punch out"
                                                value={punch.punchOut}
                                                onChange={(e) => patchPunch(punch.id, { punchOut: e.target.value })}
                                                className="h-8 rounded border border-gray-300 px-2 text-sm"
                                            />
                                        ) : punch.punchOut ? (
                                            <div className="flex items-center justify-center gap-1 text-red-700">
                                                <LogOut className="w-4 h-4" />
                                                {punch.punchOut}
                                            </div>
                                        ) : (
                                            <span className="text-gray-500">-</span>
                                        )}
                                    </td>
                                    <td className="text-center text-gray-900 font-medium">
                                        {punch.totalHours > 0 ? `${punch.totalHours}h` : '-'}
                                    </td>
                                    <td className="text-center">
                                        {punch.overtimeHours > 0 ? (
                                            <span className="text-orange-700">{punch.overtimeHours}h</span>
                                        ) : (
                                            <span className="text-gray-500">-</span>
                                        )}
                                    </td>
                                    <td className="text-center">
                                        {editingId === punch.id ? (
                                            <select
                                                value={punch.status}
                                                onChange={(e) => patchPunch(punch.id, { status: e.target.value as AttendanceStatus })}
                                                className="h-8 rounded border border-gray-300 px-2 text-sm"
                                            >
                                                {Object.values(AttendanceStatus).map((s) => (
                                                    <option key={s} value={s}>{STATUS_TEXT[s]}</option>
                                                ))}
                                            </select>
                                        ) : (
                                            <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(punch.status)}`}>
                                                {STATUS_TEXT[punch.status]}
                                            </span>
                                        )}
                                    </td>
                                    <td className="text-center">
                                        <span className="text-xs text-gray-600">{punch.method}</span>
                                    </td>
                                    <td className="text-center">
                                        {editingId === punch.id ? (
                                            <Button
                                                size="sm"
                                                onClick={() => handleSavePunch(punch)}
                                                disabled={savingId === punch.id}
                                            >
                                                {savingId === punch.id ? 'Saving…' : 'Save'}
                                            </Button>
                                        ) : (
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                onClick={() => setEditingId(punch.id)}
                                                className="h-7 w-7"
                                            >
                                                <Edit />
                                            </Button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
