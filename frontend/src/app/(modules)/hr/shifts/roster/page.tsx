'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Filter, Sun, Moon, Sunrise, Clock } from 'lucide-react';
import { HrShiftsService } from '@/services/hr-shifts.service';

interface RosterEntry {
    employeeId: string;
    employeeName: string;
    department: string;
    shifts: { [key: string]: string };
}

export default function ShiftRosterPage() {
    const [selectedWeek, setSelectedWeek] = useState(new Date());
    const [departmentFilter, setDepartmentFilter] = useState('all');

    const departments = ['Production', 'Quality Assurance', 'Warehouse', 'IT', 'HR'];

    const [roster, setRoster] = useState<RosterEntry[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true); setLoadError(null);
            try {
                const raw = await HrShiftsService.getShiftRoster();
                const mapped: RosterEntry[] = (raw as any[]).map((r) => ({
                    employeeId: r.employeeId ?? '',
                    employeeName: r.employeeName ?? '',
                    department: r.department ?? '',
                    shifts: (r.shifts ?? {}) as { [key: string]: string },
                }));
                if (!cancelled) setRoster(mapped);
            } catch (e) {
                if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setRoster([]); }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, []);

    const filteredRoster = roster.filter(entry =>
        departmentFilter === 'all' || entry.department === departmentFilter
    );

    const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    const getShiftColor = (shift: string) => {
        switch (shift) {
            case 'DAY': return 'bg-blue-50 text-blue-700 border-blue-200';
            case 'MOR': return 'bg-yellow-50 text-yellow-700 border-yellow-200';
            case 'EVE': return 'bg-purple-50 text-purple-700 border-purple-200';
            case 'NGT': return 'bg-indigo-50 text-indigo-700 border-indigo-200';
            case 'OFF': return 'bg-gray-100 text-gray-500 border-gray-300';
            default: return 'bg-gray-100 text-gray-600 border-gray-300';
        }
    };

    const getShiftIcon = (shift: string) => {
        switch (shift) {
            case 'DAY': return <Sun className="w-3 h-3" />;
            case 'MOR': return <Sunrise className="w-3 h-3" />;
            case 'EVE': return <Clock className="w-3 h-3" />;
            case 'NGT': return <Moon className="w-3 h-3" />;
            default: return null;
        }
    };

    const navigateWeek = (direction: number) => {
        const newDate = new Date(selectedWeek);
        newDate.setDate(newDate.getDate() + (direction * 7));
        setSelectedWeek(newDate);
    };

    const getWeekDates = () => {
        const startOfWeek = new Date(selectedWeek);
        const day = startOfWeek.getDay();
        const diff = startOfWeek.getDate() - day + (day === 0 ? -6 : 1);
        startOfWeek.setDate(diff);

        return weekDays.map((_, index) => {
            const date = new Date(startOfWeek);
            date.setDate(startOfWeek.getDate() + index);
            return date.getDate();
        });
    };

    const weekDates = getWeekDates();


    const shiftCounts = {
        day: filteredRoster.reduce((sum, r) => sum + Object.values(r.shifts).filter(s => s === 'DAY').length, 0),
        morning: filteredRoster.reduce((sum, r) => sum + Object.values(r.shifts).filter(s => s === 'MOR').length, 0),
        evening: filteredRoster.reduce((sum, r) => sum + Object.values(r.shifts).filter(s => s === 'EVE').length, 0),
        night: filteredRoster.reduce((sum, r) => sum + Object.values(r.shifts).filter(s => s === 'NGT').length, 0)
    };

    return (
        <div className="p-3 bg-white">
            <div className="w-full space-y-2">
                {isLoading && (<div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading…</div>)}
                {loadError && !isLoading && (<div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
                            Shift Roster
                        </h1>
                        <p className="text-gray-600 mt-1">Weekly shift schedule overview</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => navigateWeek(-1)}
                        >
                            <ChevronLeft />
                        </Button>
                        <span className="text-gray-900 font-medium px-4 min-w-[200px] text-center">
                            Week of {selectedWeek.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                        <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => navigateWeek(1)}
                        >
                            <ChevronRight />
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Employees</p>
                        <p className="text-xl font-semibold text-gray-900">{filteredRoster.length}</p>
                    </div>
                    <div className="rounded-lg flex items-center gap-3 px-3 py-2 bg-white border border-gray-200">
                        <Sunrise className="h-4 w-4 text-gray-400" />
                        <div>
                            <p className="text-gray-600 text-sm">Morning Shifts</p>
                            <p className="text-xl font-semibold text-gray-900">{shiftCounts.morning}</p>
                        </div>
                    </div>
                    <div className="rounded-lg flex items-center gap-3 px-3 py-2 bg-white border border-gray-200">
                        <Sun className="h-4 w-4 text-gray-400" />
                        <div>
                            <p className="text-gray-600 text-sm">Day Shifts</p>
                            <p className="text-xl font-semibold text-gray-900">{shiftCounts.day}</p>
                        </div>
                    </div>
                    <div className="rounded-lg flex items-center gap-3 px-3 py-2 bg-white border border-gray-200">
                        <Clock className="h-4 w-4 text-gray-400" />
                        <div>
                            <p className="text-gray-600 text-sm">Evening Shifts</p>
                            <p className="text-xl font-semibold text-gray-900">{shiftCounts.evening}</p>
                        </div>
                    </div>
                    <div className="rounded-lg flex items-center gap-3 px-3 py-2 bg-white border border-gray-200">
                        <Moon className="h-4 w-4 text-gray-400" />
                        <div>
                            <p className="text-gray-600 text-sm">Night Shifts</p>
                            <p className="text-xl font-semibold text-gray-900">{shiftCounts.night}</p>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg p-3 border border-gray-200 flex items-center gap-3">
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
                    <div className="ml-auto flex items-center gap-3 text-sm">
                        <div className="flex items-center gap-2">
                            <div className="flex-shrink-0 text-gray-600">
                                <Sun className="h-4 w-4" />
                            </div>
                            <span className="text-gray-600">Day</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="flex-shrink-0 text-gray-600">
                                <Sunrise className="h-4 w-4" />
                            </div>
                            <span className="text-gray-600">Morning</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="flex-shrink-0 text-gray-600">
                                <Clock className="h-4 w-4" />
                            </div>
                            <span className="text-gray-600">Evening</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="flex-shrink-0 text-gray-600">
                                <Moon className="h-4 w-4" />
                            </div>
                            <span className="text-gray-600">Night</span>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th className="min-w-[200px]">Employee</th>
                                {weekDays.map((day, index) => (
                                    <th key={day} className="text-center">
                                        <div>{day}</div>
                                        <div className="text-xs text-gray-500">{weekDates[index]}</div>
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {filteredRoster.map((entry) => (
                                <tr key={entry.employeeId}>
                                    <td>
                                        <div className="flex items-center gap-3">
                                            <div className="w-10 h-10 rounded-full flex items-center justify-center font-semibold bg-primary-100 text-primary-800">
                                                {(entry.employeeName ?? '').charAt(0)}
                                            </div>
                                            <div>
                                                <p className="text-gray-900 font-medium">{entry.employeeName}</p>
                                                <p className="text-xs text-gray-600">{entry.department}</p>
                                            </div>
                                        </div>
                                    </td>
                                    {weekDays.map((day) => (
                                        <td key={day} className="text-center">
                                            <div className={`inline-flex items-center gap-1 px-3 py-1 rounded border ${getShiftColor(entry.shifts[day])}`}>
                                                {getShiftIcon(entry.shifts[day])}
                                                <span className="font-medium">{entry.shifts[day]}</span>
                                            </div>
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </DataGrid>
                </div>
            </div>
        </div>
    );
}
