'use client';

import { Button } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Filter } from 'lucide-react';
import { LeaveService, leaveStatusKey } from '@/services/leave.service';
import { ListSelect } from '@/components/ui/ListSelect';

const capitalizeStatus = (s: any): TeamLeave['status'] =>
    String(s ?? '').toUpperCase() === 'APPROVED' ? 'Approved' : 'Pending';

interface TeamLeave {
    id: string;
    employeeName: string;
    leaveType: string;
    startDate: string;
    endDate: string;
    status: 'Approved' | 'Pending';
    department: string;
}

export default function TeamLeaveCalendarPage() {
    const [currentMonth, setCurrentMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    const [departmentFilter, setDepartmentFilter] = useState('all');

    const [allLeaves, setTeamLeaves] = useState<TeamLeave[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const fmtDate = (v: any): string => {
            if (!v) return '';
            const d = new Date(v);
            return isNaN(d.getTime()) ? String(v) : d.toISOString().split('T')[0];
        };
        (async () => {
            setIsLoading(true); setLoadError(null);
            try {
                const raw = await LeaveService.getLeaveApplications();
                const live = raw.filter((r) => ['pending', 'approved'].includes(leaveStatusKey(r.status)));
                const mapped: TeamLeave[] = live.map((r, i) => ({
                    id: String(r?.id ?? i),
                    employeeName: r?.employeeName ?? '',
                    leaveType: r?.leaveTypeName ?? '',
                    startDate: fmtDate(r?.startDate),
                    endDate: fmtDate(r?.endDate),
                    status: capitalizeStatus(r?.status),
                    department: r?.departmentName ?? '',
                }));
                if (!cancelled) setTeamLeaves(mapped);
            } catch (e) {
                if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setTeamLeaves([]); }
            } finally { if (!cancelled) setIsLoading(false); }
        })();
        return () => { cancelled = true; };
    }, []);

    const teamLeaves = allLeaves.filter((l) => departmentFilter === 'all' || l.department === departmentFilter);

    const getDaysInMonth = (date: Date) => {
        return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    };

    const getFirstDayOfMonth = (date: Date) => {
        return new Date(date.getFullYear(), date.getMonth(), 1).getDay();
    };

    const navigateMonth = (direction: number) => {
        setCurrentMonth(prev => new Date(prev.getFullYear(), prev.getMonth() + direction, 1));
    };

    const getLeavesForDate = (day: number) => {
        const dateStr = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        return teamLeaves.filter(leave => {
            const start = new Date(leave.startDate);
            const end = new Date(leave.endDate);
            const current = new Date(dateStr);
            return current >= start && current <= end;
        });
    };

    const daysInMonth = getDaysInMonth(currentMonth);
    const firstDay = getFirstDayOfMonth(currentMonth);
    const weekDays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const getLeaveColor = (leaveType: string) => {
        switch (leaveType) {
            case 'Annual Leave': return 'bg-blue-500';
            case 'Sick Leave': return 'bg-red-500';
            case 'Casual Leave': return 'bg-green-500';
            case 'Compensatory Off': return 'bg-purple-500';
            default: return 'bg-gray-500';
        }
    };

    const upcomingLeaves = teamLeaves.filter(leave => new Date(leave.startDate) >= new Date()).slice(0, 5);

    return (
        <div className="p-3 bg-white">
            <div className="w-full space-y-2">
                {isLoading && (<div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading…</div>)}
                {loadError && !isLoading && (<div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
                            Team Leave Calendar
                        </h1>
                        <p className="text-gray-600 mt-1">View team members&apos; leave schedule</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-gray-600" />
                        <ListSelect list="departments" keepEmpty
                            value={departmentFilter}
                            onChange={(e) => setDepartmentFilter(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        >
                          <option value="all">All Departments</option>
                        </ListSelect>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full bg-blue-500"></div>
                            <p className="text-gray-600 text-sm">Annual Leave</p>
                        </div>
                        <p className="text-xl font-semibold text-gray-900 mt-1">{teamLeaves.filter(l => l.leaveType === 'Annual Leave').length}</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full bg-red-500"></div>
                            <p className="text-gray-600 text-sm">Sick Leave</p>
                        </div>
                        <p className="text-xl font-semibold text-gray-900 mt-1">{teamLeaves.filter(l => l.leaveType === 'Sick Leave').length}</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full bg-green-500"></div>
                            <p className="text-gray-600 text-sm">Casual Leave</p>
                        </div>
                        <p className="text-xl font-semibold text-gray-900 mt-1">{teamLeaves.filter(l => l.leaveType === 'Casual Leave').length}</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full bg-purple-500"></div>
                            <p className="text-gray-600 text-sm">Comp Off</p>
                        </div>
                        <p className="text-xl font-semibold text-gray-900 mt-1">{teamLeaves.filter(l => l.leaveType === 'Compensatory Off').length}</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-4 gap-2">
                    <div className="lg:col-span-3 bg-white rounded-lg p-3 border border-gray-200">
                        <div className="flex items-center justify-between mb-2">
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => navigateMonth(-1)}
                            >
                                <ChevronLeft />
                            </Button>
                            <h2 className="text-base font-semibold text-gray-900">
                                {currentMonth.toLocaleString('default', { month: 'long', year: 'numeric' })}
                            </h2>
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => navigateMonth(1)}
                            >
                                <ChevronRight />
                            </Button>
                        </div>

                        <div className="grid grid-cols-7 gap-1">
                            {weekDays.map(day => (
                                <div key={day} className="p-2 text-center text-gray-600 font-medium text-sm">
                                    {day}
                                </div>
                            ))}

                            {Array.from({ length: firstDay }).map((_, index) => (
                                <div key={`empty-${index}`} className="p-2 min-h-[80px]"></div>
                            ))}

                            {Array.from({ length: daysInMonth }).map((_, index) => {
                                const day = index + 1;
                                const dayLeaves = getLeavesForDate(day);
                                const isWeekend = (firstDay + index) % 7 === 0 || (firstDay + index) % 7 === 6;

                                return (
                                    <div
                                        key={day}
                                        className={`p-1 min-h-[80px] border border-gray-200 rounded-lg ${isWeekend ? 'bg-white' : 'bg-white'}`}
                                    >
                                        <p className={`text-sm font-medium ${isWeekend ? 'text-gray-500' : 'text-gray-900'}`}>{day}</p>
                                        <div className="space-y-1 mt-1">
                                            {dayLeaves.slice(0, 2).map(leave => (
                                                <div
                                                    key={leave.id}
                                                    className={`${getLeaveColor(leave.leaveType)} px-1 py-0.5 rounded text-xs text-gray-900 truncate ${leave.status === 'Pending' ? 'opacity-60' : ''}`}
                                                    title={`${leave.employeeName} - ${leave.leaveType}`}
                                                >
                                                    {(leave.employeeName ?? '').split(' ')[0]}
                                                </div>
                                            ))}
                                            {dayLeaves.length > 2 && (
                                                <p className="text-xs text-gray-600">+{dayLeaves.length - 2} more</p>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="bg-white rounded-lg p-3 border border-gray-200">
                        <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                            Upcoming Leaves
                        </h3>
                        <div className="space-y-2">
                            {upcomingLeaves.map(leave => (
                                <div key={leave.id} className="p-3 bg-gray-100 rounded-lg">
                                    <div className="flex items-center gap-2 mb-1">
                                        <div className={`w-2 h-2 rounded-full ${getLeaveColor(leave.leaveType)}`}></div>
                                        <p className="text-gray-900 font-medium text-sm">{leave.employeeName}</p>
                                    </div>
                                    <p className="text-xs text-gray-600">{leave.leaveType}</p>
                                    <p className="text-xs text-gray-500 mt-1">
                                        {dateText(leave.startDate)} - {dateText(leave.endDate)}
                                    </p>
                                    <span className={`inline-block mt-2 px-2 py-0.5 rounded text-xs ${leave.status === 'Approved' ? 'bg-green-50 text-green-700' : 'bg-yellow-50 text-yellow-700'}`}>
                                        {leave.status}
                                    </span>
                                </div>
                            ))}
                        </div>

                        <div className="mt-3 pt-3 border-t border-gray-200">
                            <h4 className="text-sm font-medium text-gray-600 mb-2">Legend</h4>
                            <div className="space-y-2">
                                <div className="flex items-center gap-2">
                                    <div className="w-3 h-3 rounded bg-blue-500"></div>
                                    <span className="text-xs text-gray-600">Annual Leave</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-3 h-3 rounded bg-red-500"></div>
                                    <span className="text-xs text-gray-600">Sick Leave</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-3 h-3 rounded bg-green-500"></div>
                                    <span className="text-xs text-gray-600">Casual Leave</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-3 h-3 rounded bg-purple-500"></div>
                                    <span className="text-xs text-gray-600">Comp Off</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
