'use client';

import { Button } from '@/components/ui/button';
import { percentText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import {
  Calendar as CalendarIcon,
  UserCheck,
  UserX,
  AlertCircle,
  Search,
  Filter,
  Download,
  Save,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { AttendanceService, AttendanceStatus } from '@/services/attendance.service';
import { exportToCsv } from '@/lib/export';

const UI_TO_STATUS: Record<string, AttendanceStatus> = {
    Present: AttendanceStatus.PRESENT,
    Absent: AttendanceStatus.ABSENT,
    Late: AttendanceStatus.LATE,
    'Half Day': AttendanceStatus.HALF_DAY,
    'On Leave': AttendanceStatus.ON_LEAVE,
};

const pad2 = (n: number) => String(n).padStart(2, '0');
const fmtTime = (v: any): string | null => {
    if (!v) return null;
    const d = new Date(v);
    if (isNaN(d.getTime())) return null;
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
};
const mapAttStatus = (s: any): AttendanceRecord['status'] => {
    switch (String(s ?? '').toUpperCase()) {
        case 'PRESENT': return 'Present';
        case 'ABSENT': return 'Absent';
        case 'LATE': return 'Late';
        case 'HALF_DAY': return 'Half Day';
        case 'ON_LEAVE': return 'On Leave';
        default: return 'Present';
    }
};

interface AttendanceRecord {
    id: string;
    employeeId: string;
    employeeName: string;
    department: string;
    shift: string;
    checkIn: string | null;
    checkOut: string | null;
    status: 'Present' | 'Absent' | 'Late' | 'Half Day' | 'On Leave';
    workHours: string;
    overtime: string;
}

export default function DailyAttendancePage() {
    const [selectedDate, setSelectedDate] = useState(() => new Date().toLocaleDateString('en-CA'));
    const [searchTerm, setSearchTerm] = useState('');
    const [departmentFilter, setDepartmentFilter] = useState('all');
    const [statusFilter, setStatusFilter] = useState('all');

    const [attendanceData, setAttendanceData] = useState<AttendanceRecord[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    // Inline status edits keyed by record id; only dirty rows are persisted.
    const [editingId, setEditingId] = useState<string | null>(null);
    const [statusEdits, setStatusEdits] = useState<Record<string, AttendanceRecord['status']>>({});
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saveOk, setSaveOk] = useState<string | null>(null);

    const handleSaveChanges = async () => {
        const dirty = Object.entries(statusEdits);
        if (dirty.length === 0) { setSaveOk('No changes to save'); return; }
        setSaving(true); setSaveError(null); setSaveOk(null);
        try {
            await Promise.all(
                dirty.map(([id, status]) =>
                    AttendanceService.updateAttendance(id, { status: UI_TO_STATUS[status] })
                )
            );
            setAttendanceData((prev) =>
                prev.map((r) => (statusEdits[r.id] ? { ...r, status: statusEdits[r.id] } : r))
            );
            setStatusEdits({});
            setEditingId(null);
            setSaveOk(`Saved ${dirty.length} change(s)`);
        } catch (e) {
            setSaveError(e instanceof Error ? e.message : 'Failed to save');
        } finally {
            setSaving(false);
        }
    };

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true); setLoadError(null);
            try {
                const raw = await AttendanceService.getAttendance({ startDate: `${selectedDate}T00:00:00`, endDate: `${selectedDate}T23:59:59` });
                const mapped: AttendanceRecord[] = (raw as any[]).map((r) => ({
                    id: String(r?.id ?? ''),
                    employeeId: r?.employeeCode ?? r?.employeeId ?? '',
                    employeeName: r?.employeeName ?? '',
                    department: r?.departmentName ?? '',
                    shift: r?.shift ?? '',
                    checkIn: fmtTime(r?.checkInTime),
                    checkOut: fmtTime(r?.checkOutTime),
                    status: mapAttStatus(r?.status),
                    workHours: r?.totalHours != null ? `${r.totalHours}` : '00:00',
                    overtime: r?.overtimeHours != null ? `${r.overtimeHours}` : '00:00',
                }));
                if (!cancelled) setAttendanceData(mapped);
            } catch (e) {
                if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setAttendanceData([]); }
            } finally { if (!cancelled) setIsLoading(false); }
        })();
        return () => { cancelled = true; };
    }, [selectedDate]);

    const shiftDate = (days: number) => {
        // UTC throughout, so the calendar date does not drift in zones east of UTC.
        const d = new Date(`${selectedDate}T00:00:00Z`);
        d.setUTCDate(d.getUTCDate() + days);
        setSelectedDate(d.toISOString().split('T')[0]);
    };

    const filteredData = attendanceData.filter(record => {
        const matchesSearch = (record.employeeName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (record.employeeId ?? '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesDept = departmentFilter === 'all' || record.department === departmentFilter;
        const matchesStatus = statusFilter === 'all' || record.status === statusFilter;
        return matchesSearch && matchesDept && matchesStatus;
    });

    const getStatusBadge = (status: string) => {
        const styles = {
            Present: 'bg-green-500/20 text-green-400',
            Absent: 'bg-red-500/20 text-red-400',
            Late: 'bg-orange-500/20 text-orange-400',
            'Half Day': 'bg-yellow-500/20 text-yellow-400',
            'On Leave': 'bg-blue-500/20 text-blue-400'
        };
        return (
            <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${styles[status as keyof typeof styles]}`}>
                {status}
            </span>
        );
    };

    // Stats
    const totalEmployees = attendanceData.length;
    const presentCount = attendanceData.filter(r => r.status === 'Present' || r.status === 'Late').length;
    const absentCount = attendanceData.filter(r => r.status === 'Absent').length;
    const leaveCount = attendanceData.filter(r => r.status === 'On Leave').length;

    return (
        <div className="p-3 bg-gray-900">
            <div className="w-full space-y-2">

                {isLoading && (<div className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-sm text-blue-300">Loading…</div>)}
                {loadError && !isLoading && (<div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{loadError}</div>)}
                {saveError && (<div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{saveError}</div>)}
                {saveOk && (<div className="rounded-lg border border-green-500/30 bg-green-500/10 px-3 py-2 text-sm text-green-300">{saveOk}</div>)}

                {/* Header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-white flex items-center gap-3">
                            Daily Attendance
                        </h1>
                        <p className="text-gray-400 mt-1">Track employee attendance, check-ins, and work hours.</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <div className="flex items-center bg-gray-800 rounded-lg border border-gray-700 p-1">
                            <Button variant="ghost" size="icon" onClick={() => shiftDate(-1)} aria-label="Previous day">
                                <ChevronLeft />
                            </Button>
                            <input
                                type="date"
                                value={selectedDate}
                                onChange={(e) => setSelectedDate(e.target.value)}
                                className="bg-transparent border-none text-white text-sm px-2"
                            />
                            <Button variant="ghost" size="icon" onClick={() => shiftDate(1)} aria-label="Next day">
                                <ChevronRight />
                            </Button>
                        </div>
                        <Button
                            onClick={handleSaveChanges}
                            disabled={saving}
                        >
                            <Save />
                            {saving ? 'Saving…' : 'Save Changes'}
                        </Button>
                    </div>
                </div>

                {/* Stats Cards */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    <div className="bg-gray-800 rounded-lg p-3 border border-gray-700">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-gray-400 text-sm">Total Employees</p>
                                <h3 className="text-sm font-semibold text-white mt-1">{totalEmployees}</h3>
                            </div>
                            <div className="flex-shrink-0 text-gray-400">
                                <UserCheck className="h-4 w-4" />
                            </div>
                        </div>
                    </div>
                    <div className="bg-gray-800 rounded-lg p-3 border border-gray-700">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-gray-400 text-sm">Present Today</p>
                                <h3 className="text-sm font-semibold text-green-400 mt-1">{presentCount}</h3>
                                <p className="text-xs text-gray-500 mt-1">{percentText(presentCount, totalEmployees, 0)}% Attendance</p>
                            </div>
                            <div className="flex-shrink-0 text-gray-400">
                                <UserCheck className="h-4 w-4" />
                            </div>
                        </div>
                    </div>
                    <div className="bg-gray-800 rounded-lg p-3 border border-gray-700">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-gray-400 text-sm">On Leave</p>
                                <h3 className="text-sm font-semibold text-yellow-400 mt-1">{leaveCount}</h3>
                            </div>
                            <div className="flex-shrink-0 text-gray-400">
                                <CalendarIcon className="h-4 w-4" />
                            </div>
                        </div>
                    </div>
                    <div className="bg-gray-800 rounded-lg p-3 border border-gray-700">
                        <div className="flex justify-between items-start">
                            <div>
                                <p className="text-gray-400 text-sm">Absent</p>
                                <h3 className="text-sm font-semibold text-red-400 mt-1">{absentCount}</h3>
                            </div>
                            <div className="flex-shrink-0 text-gray-400">
                                <UserX className="h-4 w-4" />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Filters */}
                <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700 flex flex-wrap gap-2 items-center">
                    <div className="flex-1 min-w-[300px] relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                        <input
                            type="text"
                            placeholder="Search employee..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-8 w-full pl-8 bg-gray-700 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-gray-400" />
                        <select
                            value={departmentFilter}
                            onChange={(e) => setDepartmentFilter(e.target.value)}
                            className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                        >
                            <option value="all">All Departments</option>
                            <option value="Human Resources">Human Resources</option>
                            <option value="Production">Production</option>
                            <option value="Quality Assurance">Quality Assurance</option>
                            <option value="Procurement">Procurement</option>
                        </select>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                        >
                            <option value="all">All Status</option>
                            <option value="Present">Present</option>
                            <option value="Absent">Absent</option>
                            <option value="Late">Late</option>
                            <option value="On Leave">On Leave</option>
                        </select>
                        <Button variant="ghost" size="icon" onClick={() => exportToCsv(`attendance-${selectedDate}`, filteredData)} aria-label="Export attendance">
                            <Download />
                        </Button>
                    </div>
                </div>

                {/* Attendance Table */}
                <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="of-table">
                            <thead>
                                <tr>
                                    <th>Employee</th>
                                    <th>Shift</th>
                                    <th className="text-center">Check In</th>
                                    <th className="text-center">Check Out</th>
                                    <th className="text-center">Work Hours</th>
                                    <th className="text-center">Status</th>
                                    <th className="text-center">Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredData.map((record) => (
                                    <tr key={record.id} className="hover:bg-gray-700/50">
                                        <td>
                                            <div className="font-medium text-white">{record.employeeName}</div>
                                            <div className="text-xs text-gray-400 font-mono">{record.employeeId} • {record.department}</div>
                                        </td>
                                        <td className="text-gray-300">
                                            {record.shift}
                                        </td>
                                        <td className="text-center">
                                            <span className="font-mono text-white">{record.checkIn || '--:--'}</span>
                                        </td>
                                        <td className="text-center">
                                            <span className="font-mono text-white">{record.checkOut || '--:--'}</span>
                                        </td>
                                        <td className="text-center">
                                            <div className="font-mono text-white">{record.workHours}</div>
                                            {record.overtime !== '00:00' && (
                                                <div className="text-xs text-green-400">OT: {record.overtime}</div>
                                            )}
                                        </td>
                                        <td className="text-center">
                                            {editingId === record.id ? (
                                                <select
                                                    value={statusEdits[record.id] ?? record.status}
                                                    onChange={(e) => setStatusEdits((prev) => ({ ...prev, [record.id]: e.target.value as AttendanceRecord['status'] }))}
                                                    className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                                                >
                                                    <option value="Present">Present</option>
                                                    <option value="Absent">Absent</option>
                                                    <option value="Late">Late</option>
                                                    <option value="Half Day">Half Day</option>
                                                    <option value="On Leave">On Leave</option>
                                                </select>
                                            ) : (
                                                getStatusBadge(statusEdits[record.id] ?? record.status)
                                            )}
                                        </td>
                                        <td className="text-center">
                                            <button
                                                onClick={() => setEditingId(editingId === record.id ? null : record.id)}
                                                className="text-blue-400 hover:text-blue-300 font-medium"
                                            >
                                                {editingId === record.id ? 'Done' : 'Edit'}
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </div>
    );
}
