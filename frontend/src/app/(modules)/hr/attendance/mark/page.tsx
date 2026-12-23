'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import {
    CheckCircle,
    XCircle,
    Clock,
    Search,
    Filter,
    Calendar,
    Users,
    MapPin,
    Wifi,
    Save
} from 'lucide-react';
import { EmployeeService } from '@/services/employee.service';
import { AttendanceService, AttendanceStatus, CheckInMethod, MarkAttendanceDto } from '@/services/attendance.service';

interface Employee {
    id: string;
    employeeId: string;
    name: string;
    department: string;
    designation: string;
    status: 'Present' | 'Absent' | 'Late' | 'Half Day' | 'On Leave' | 'Not Marked';
    checkIn?: string;
    checkOut?: string;
    workHours?: string;
}

const UI_TO_STATUS: Record<string, AttendanceStatus> = {
    Present: AttendanceStatus.PRESENT,
    Absent: AttendanceStatus.ABSENT,
    Late: AttendanceStatus.LATE,
    'Half Day': AttendanceStatus.HALF_DAY,
    'On Leave': AttendanceStatus.ON_LEAVE,
    'Not Marked': AttendanceStatus.PRESENT,
};

export default function MarkAttendancePage() {
    const [searchTerm, setSearchTerm] = useState('');
    const [departmentFilter, setDepartmentFilter] = useState('all');
    const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);

    const [employees, setEmployees] = useState<Employee[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    // Per-row editable attendance draft, keyed by employee id.
    const [drafts, setDrafts] = useState<Record<string, { checkIn: string; checkOut: string; status: string }>>({});
    const [saving, setSaving] = useState<string | null>(null);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saveOk, setSaveOk] = useState<string | null>(null);

    const setDraft = (id: string, patch: Partial<{ checkIn: string; checkOut: string; status: string }>) => {
        setDrafts((prev) => ({
            ...prev,
            [id]: { ...{ checkIn: '', checkOut: '', status: 'Present' }, ...prev[id], ...patch },
        }));
    };

    const buildDto = (emp: Employee): MarkAttendanceDto => {
        const draft = drafts[emp.id] ?? { checkIn: '', checkOut: '', status: emp.status };
        const toIso = (t: string) => (t ? new Date(`${selectedDate}T${t}:00`).toISOString() : undefined);
        return {
            employeeId: emp.id,
            date: selectedDate,
            checkInTime: toIso(draft.checkIn),
            checkOutTime: toIso(draft.checkOut),
            status: UI_TO_STATUS[draft.status] ?? AttendanceStatus.PRESENT,
            checkInMethod: draft.checkIn ? CheckInMethod.MANUAL : undefined,
            checkOutMethod: draft.checkOut ? CheckInMethod.MANUAL : undefined,
        };
    };

    const handleSave = async (emp: Employee) => {
        setSaving(emp.id); setSaveError(null); setSaveOk(null);
        try {
            await AttendanceService.markAttendance(buildDto(emp));
            setSaveOk(`Saved attendance for ${emp.name}`);
        } catch (e) {
            setSaveError(e instanceof Error ? e.message : 'Failed to save');
        } finally {
            setSaving(null);
        }
    };

    const handleSaveAll = async () => {
        setSaving('__all__'); setSaveError(null); setSaveOk(null);
        try {
            await AttendanceService.bulkMarkAttendance(filteredEmployees.map(buildDto));
            setSaveOk(`Saved attendance for ${filteredEmployees.length} employees`);
        } catch (e) {
            setSaveError(e instanceof Error ? e.message : 'Failed to save');
        } finally {
            setSaving(null);
        }
    };

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true); setLoadError(null);
            try {
                const raw = await EmployeeService.getAllEmployeesRaw();
                const mapped: Employee[] = (raw as any[]).map((r) => {
                    const fullName = r?.fullName ?? [r?.firstName, r?.lastName].filter(Boolean).join(' ').trim();
                    return {
                        id: String(r?.id ?? ''),
                        employeeId: r?.employeeCode ?? '',
                        name: fullName || '',
                        department: r?.departmentName ?? r?.department?.name ?? r?.department ?? '',
                        designation: r?.designation ?? '',
                        status: 'Not Marked' as Employee['status'],
                    };
                });
                if (!cancelled) setEmployees(mapped);
            } catch (e) {
                if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setEmployees([]); }
            } finally { if (!cancelled) setIsLoading(false); }
        })();
        return () => { cancelled = true; };
    }, []);

    const departments = Array.from(new Set(employees.map(e => e.department)));

    const filteredEmployees = employees.filter(emp => {
        const matchesSearch = (emp.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (emp.employeeId ?? '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesDept = departmentFilter === 'all' || emp.department === departmentFilter;
        return matchesSearch && matchesDept;
    });

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'Present': return 'bg-green-500/20 text-green-400';
            case 'Absent': return 'bg-red-500/20 text-red-400';
            case 'Late': return 'bg-yellow-500/20 text-yellow-400';
            case 'Half Day': return 'bg-orange-500/20 text-orange-400';
            case 'On Leave': return 'bg-purple-500/20 text-purple-400';
            default: return 'bg-gray-500/20 text-gray-400';
        }
    };

    const getStatusIcon = (status: string) => {
        switch (status) {
            case 'Present': return <CheckCircle className="w-4 h-4 text-green-400" />;
            case 'Absent': return <XCircle className="w-4 h-4 text-red-400" />;
            case 'Late': return <Clock className="w-4 h-4 text-yellow-400" />;
            default: return <Clock className="w-4 h-4 text-gray-400" />;
        }
    };

    const stats = {
        present: employees.filter(e => e.status === 'Present').length,
        absent: employees.filter(e => e.status === 'Absent').length,
        late: employees.filter(e => e.status === 'Late').length,
        onLeave: employees.filter(e => e.status === 'On Leave').length,
        notMarked: employees.filter(e => e.status === 'Not Marked').length
    };

    return (
        <div className="p-3 bg-gray-900">
            <div className="w-full space-y-2">
                {isLoading && (<div className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-sm text-blue-300">Loading…</div>)}
                {loadError && !isLoading && (<div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{loadError}</div>)}
                {saveError && (<div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{saveError}</div>)}
                {saveOk && (<div className="rounded-lg border border-green-500/30 bg-green-500/10 px-3 py-2 text-sm text-green-300">{saveOk}</div>)}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-white flex items-center gap-3">
                            <CheckCircle className="w-5 h-5 text-green-500" />
                            Mark Attendance
                        </h1>
                        <p className="text-gray-400 mt-1">Record daily employee attendance</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <input
                            type="date"
                            value={selectedDate}
                            onChange={(e) => setSelectedDate(e.target.value)}
                            className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                        />
                        <Button
                            onClick={handleSaveAll}
                            disabled={saving !== null || filteredEmployees.length === 0}
                        >
                            <Save />
                            {saving === '__all__' ? 'Saving…' : 'Save All'}
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
                    <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3">
                        <p className="text-green-400 text-sm">Present</p>
                        <p className="text-xl font-semibold text-white">{stats.present}</p>
                    </div>
                    <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3">
                        <p className="text-red-400 text-sm">Absent</p>
                        <p className="text-xl font-semibold text-white">{stats.absent}</p>
                    </div>
                    <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3">
                        <p className="text-yellow-400 text-sm">Late</p>
                        <p className="text-xl font-semibold text-white">{stats.late}</p>
                    </div>
                    <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-3">
                        <p className="text-purple-400 text-sm">On Leave</p>
                        <p className="text-xl font-semibold text-white">{stats.onLeave}</p>
                    </div>
                    <div className="bg-gray-500/10 border border-gray-500/30 rounded-lg p-3">
                        <p className="text-gray-400 text-sm">Not Marked</p>
                        <p className="text-xl font-semibold text-white">{stats.notMarked}</p>
                    </div>
                </div>

                <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700 flex flex-wrap gap-2 items-center">
                    <div className="flex-1 min-w-[300px] relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-4 h-4" />
                        <input
                            type="text"
                            placeholder="Search employees..."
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
                            {departments.map(dept => (
                                <option key={dept} value={dept}>{dept}</option>
                            ))}
                        </select>
                    </div>
                </div>

                <div className="bg-gray-800/50 rounded-lg border border-gray-700 overflow-hidden">
                    <table className="of-table">
                        <thead>
                            <tr>
                                <th>Employee</th>
                                <th>Department</th>
                                <th>Check In</th>
                                <th>Check Out</th>
                                <th>Work Hours</th>
                                <th>Status</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredEmployees.map((emp) => (
                                <tr key={emp.id} className="hover:bg-gray-700/30">
                                    <td>
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-full flex items-center justify-center font-semibold bg-primary-100 text-primary-800">
                                                {(emp.name ?? '').charAt(0)}
                                            </div>
                                            <div>
                                                <p className="text-white font-medium">{emp.name}</p>
                                                <p className="text-gray-400">{emp.employeeId}</p>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="text-gray-300">{emp.department}</td>
                                    <td>
                                        <input
                                            type="time"
                                            value={drafts[emp.id]?.checkIn ?? emp.checkIn ?? ''}
                                            onChange={(e) => setDraft(emp.id, { checkIn: e.target.value })}
                                            className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                                        />
                                    </td>
                                    <td>
                                        <input
                                            type="time"
                                            value={drafts[emp.id]?.checkOut ?? emp.checkOut ?? ''}
                                            onChange={(e) => setDraft(emp.id, { checkOut: e.target.value })}
                                            className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm"
                                        />
                                    </td>
                                    <td className="text-gray-300">{emp.workHours || '-'}</td>
                                    <td>
                                        <select
                                            value={drafts[emp.id]?.status ?? emp.status}
                                            onChange={(e) => setDraft(emp.id, { status: e.target.value })}
                                            className={`px-1.5 py-0.5 rounded text-xs font-medium border-0 ${getStatusColor(drafts[emp.id]?.status ?? emp.status)}`}
                                        >
                                            <option value="Present">Present</option>
                                            <option value="Absent">Absent</option>
                                            <option value="Late">Late</option>
                                            <option value="Half Day">Half Day</option>
                                            <option value="On Leave">On Leave</option>
                                        </select>
                                    </td>
                                    <td>
                                        <Button
                                            size="sm"
                                            onClick={() => handleSave(emp)}
                                            disabled={saving !== null}
                                        >
                                            {saving === emp.id ? 'Saving…' : 'Save'}
                                        </Button>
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
