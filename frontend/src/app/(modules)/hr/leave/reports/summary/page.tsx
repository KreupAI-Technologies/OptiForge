'use client';

import { DataGrid } from '@/components/data-grid';
import { percentOf } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { LeaveService } from '@/services/leave.service';
import { ListSelect } from '@/components/ui/ListSelect';

interface LeaveSummary {
    leaveType: string;
    totalDays: number;
    usedDays: number;
    pendingDays: number;
    utilizationRate: number;
    employeesUsed: number;
}

interface MonthlyTrend {
    month: string;
    annual: number;
    sick: number;
    casual: number;
    other: number;
}

export default function LeaveSummaryPage() {
    const [selectedYear, setSelectedYear] = useState(() => String(new Date().getFullYear()));
    const [departmentFilter, setDepartmentFilter] = useState('all');

    const [leaveSummary, setLeaveSummary] = useState<LeaveSummary[]>([]);
    const [monthlyTrends, setMonthlyTrends] = useState<MonthlyTrend[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true); setLoadError(null);
            try {
                const raw = await LeaveService.getAllLeaveApplicationsRaw();
                const apps = (Array.isArray(raw) ? raw : []).filter((a: any) =>
                    String(a?.fromDate ?? '').startsWith(selectedYear) &&
                    (departmentFilter === 'all' || a?.employee?.department?.name === departmentFilter));

                // Derive summary rows grouped by leave type
                const byType: Record<string, { used: number; pending: number; total: number; emps: Set<string> }> = {};
                apps.forEach((a: any) => {
                    const type = a?.leaveTypeName ?? a?.leaveType?.name ?? 'Other';
                    const days = Number(a?.totalDays) || 0;
                    const status = String(a?.status ?? '').toUpperCase();
                    if (!byType[type]) byType[type] = { used: 0, pending: 0, total: 0, emps: new Set() };
                    byType[type].total += days;
                    if (status === 'APPROVED') byType[type].used += days;
                    else if (status === 'PENDING' || status === 'SUBMITTED') byType[type].pending += days;
                    if (a?.employeeId) byType[type].emps.add(String(a.employeeId));
                });
                const summary: LeaveSummary[] = Object.entries(byType).map(([leaveType, v]) => ({
                    leaveType,
                    totalDays: v.total,
                    usedDays: v.used,
                    pendingDays: v.pending,
                    utilizationRate: v.total > 0 ? percentOf(v.used, v.total) : 0,
                    employeesUsed: v.emps.size,
                }));

                // Derive monthly trends by leave-type bucket
                const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                const byMonth: Record<string, MonthlyTrend> = {};
                apps.forEach((a: any) => {
                    const d = a?.fromDate ? new Date(a.fromDate) : null;
                    if (!d || isNaN(d.getTime())) return;
                    const m = monthNames[d.getMonth()];
                    if (!byMonth[m]) byMonth[m] = { month: m, annual: 0, sick: 0, casual: 0, other: 0 };
                    const code = String(a?.leaveType?.name ?? a?.leaveTypeName ?? '').toUpperCase();
                    const days = Number(a?.totalDays) || 0;
                    if (code.includes('ANNUAL')) byMonth[m].annual += days;
                    else if (code.includes('SICK')) byMonth[m].sick += days;
                    else if (code.includes('CASUAL')) byMonth[m].casual += days;
                    else byMonth[m].other += days;
                });
                const trends: MonthlyTrend[] = monthNames.filter((m) => byMonth[m]).map((m) => byMonth[m]);

                if (!cancelled) { setLeaveSummary(summary); setMonthlyTrends(trends); }
            } catch (e) {
                if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setLeaveSummary([]); setMonthlyTrends([]); }
            } finally { if (!cancelled) setIsLoading(false); }
        })();
        return () => { cancelled = true; };
    }, [selectedYear, departmentFilter]);

    const totalUsed = leaveSummary.reduce((sum, l) => sum + (Number(l.usedDays) || 0), 0);
    const totalPending = leaveSummary.reduce((sum, l) => sum + (Number(l.pendingDays) || 0), 0);
    const avgUtilization = leaveSummary.length ? Math.round(leaveSummary.reduce((sum, l) => sum + (Number(l.utilizationRate) || 0), 0) / (leaveSummary.length || 1)) : 0;

    const getUtilizationColor = (rate: number) => {
        if (rate >= 50) return 'text-green-400 bg-green-500';
        if (rate >= 30) return 'text-yellow-400 bg-yellow-500';
        return 'text-red-400 bg-red-500';
    };

    return (
        <div className="p-3 bg-white">
            <div className="w-full space-y-2">
                {isLoading && (<div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading…</div>)}
                {loadError && !isLoading && (<div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
                            Leave Summary
                        </h1>
                        <p className="text-gray-600 mt-1">Overview of leave usage across the organization</p>
                    </div>
                    <div className="flex gap-2">
                        <select
                            value={selectedYear}
                            onChange={(e) => setSelectedYear(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        >
                          {[0, 1, 2].map((k) => String(new Date().getFullYear() - k)).map((y) => <option key={y} value={y}>{y}</option>)}
                        </select>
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
                        <p className="text-gray-600 text-sm">Total Leave Days</p>
                        <p className="text-xl font-semibold text-gray-900">{leaveSummary.reduce((sum, l) => sum + (Number(l.totalDays) || 0), 0).toLocaleString()}</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Days Used</p>
                        <p className="text-xl font-semibold text-gray-900">{totalUsed.toLocaleString()}</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Pending Approval</p>
                        <p className="text-xl font-semibold text-gray-900">{totalPending}</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Avg. Utilization</p>
                        <p className="text-xl font-semibold text-gray-900">{avgUtilization}%</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                    <div className="bg-white rounded-lg p-3 border border-gray-200">
                        <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                            Leave Type Breakdown
                        </h3>
                        <div className="space-y-2">
                            {leaveSummary.map((leave) => (
                                <div key={leave.leaveType}>
                                    <div className="flex justify-between text-sm mb-1">
                                        <span className="text-gray-900">{leave.leaveType}</span>
                                        <span className="text-gray-600">{leave.usedDays} / {leave.totalDays} days ({leave.utilizationRate}%)</span>
                                    </div>
                                    <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
                                        <div
                                            className={`h-full ${getUtilizationColor(leave.utilizationRate).split(' ')[1]} rounded-full`}
                                            style={{ width: `${leave.utilizationRate}%` }}
                                        ></div>
                                    </div>
                                    <div className="flex justify-between text-xs text-gray-500 mt-1">
                                        <span>{leave.employeesUsed} employees</span>
                                        <span>{leave.pendingDays} pending</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="bg-white rounded-lg p-3 border border-gray-200">
                        <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                            Monthly Trend (Days Used)
                        </h3>
                        <div className="space-y-2">
                            {monthlyTrends.map((month) => {
                                const total = month.annual + month.sick + month.casual + month.other;
                                const maxTotal = Math.max(...monthlyTrends.map(m => m.annual + m.sick + m.casual + m.other));
                                return (
                                    <div key={month.month} className="flex items-center gap-3">
                                        <span className="w-8 text-sm text-gray-600">{month.month}</span>
                                        <div className="flex-1 flex h-6 bg-gray-100 rounded overflow-hidden">
                                            <div
                                                className="bg-blue-500"
                                                style={{ width: `${(month.annual / (maxTotal || 1)) * 100}%` }}
                                                title={`Annual: ${month.annual}`}
                                            ></div>
                                            <div
                                                className="bg-red-500"
                                                style={{ width: `${(month.sick / (maxTotal || 1)) * 100}%` }}
                                                title={`Sick: ${month.sick}`}
                                            ></div>
                                            <div
                                                className="bg-green-500"
                                                style={{ width: `${(month.casual / (maxTotal || 1)) * 100}%` }}
                                                title={`Casual: ${month.casual}`}
                                            ></div>
                                            <div
                                                className="bg-purple-500"
                                                style={{ width: `${(month.other / (maxTotal || 1)) * 100}%` }}
                                                title={`Other: ${month.other}`}
                                            ></div>
                                        </div>
                                        <span className="w-12 text-right text-sm text-gray-900">{total}</span>
                                    </div>
                                );
                            })}
                        </div>
                        <div className="flex flex-wrap gap-3 mt-3 pt-3 border-t border-gray-200">
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-blue-500 rounded"></div>
                                <span className="text-xs text-gray-600">Annual</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-red-500 rounded"></div>
                                <span className="text-xs text-gray-600">Sick</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-green-500 rounded"></div>
                                <span className="text-xs text-gray-600">Casual</span>
                            </div>
                            <div className="flex items-center gap-2">
                                <div className="w-3 h-3 bg-purple-500 rounded"></div>
                                <span className="text-xs text-gray-600">Other</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <div className="p-3 border-b border-gray-200">
                        <h3 className="text-sm font-semibold text-gray-900">Leave Usage by Type</h3>
                    </div>
                    <div className="overflow-x-auto">
                        <DataGrid>
                            <thead>
                                <tr>
                                    <th>Leave Type</th>
                                    <th className="text-center">Total Allotted</th>
                                    <th className="text-center">Used</th>
                                    <th className="text-center">Pending</th>
                                    <th className="text-center">Available</th>
                                    <th className="text-center">Utilization</th>
                                    <th className="text-center">Employees</th>
                                </tr>
                            </thead>
                            <tbody>
                                {leaveSummary.map((leave) => (
                                    <tr key={leave.leaveType}>
                                        <td className="text-gray-900 font-medium">{leave.leaveType}</td>
                                        <td className="text-center text-gray-700">{(leave.totalDays ?? 0).toLocaleString()}</td>
                                        <td className="text-center text-green-700">{(leave.usedDays ?? 0).toLocaleString()}</td>
                                        <td className="text-center text-yellow-700">{leave.pendingDays}</td>
                                        <td className="text-center text-blue-700">{(leave.totalDays - leave.usedDays - leave.pendingDays).toLocaleString()}</td>
                                        <td className="text-center">
                                            <span className={`px-2 py-1 rounded ${getUtilizationColor(leave.utilizationRate).split(' ')[0]} bg-opacity-20`}>
                                                {leave.utilizationRate}%
                                            </span>
                                        </td>
                                        <td className="text-center text-gray-700">{leave.employeesUsed}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataGrid>
                    </div>
                </div>
            </div>
        </div>
    );
}
