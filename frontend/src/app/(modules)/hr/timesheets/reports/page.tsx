'use client';

import { recentMonths } from '@/lib/periods';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { Filter, Calendar, Users, Printer, TrendingUp } from 'lucide-react';
import { TimesheetService } from '@/services/timesheet.service';

interface TimesheetReport {
    employeeId: string;
    employeeName: string;
    department: string;
    totalHours: number;
    billableHours: number;
    nonBillableHours: number;
    overtime: number;
    projects: number;
    utilizationRate: number;
}

export default function TimesheetReportsPage() {
    const [selectedMonth, setSelectedMonth] = useState(() => recentMonths(1)[0].value);
    const [departmentFilter, setDepartmentFilter] = useState('all');
    const [reportType, setReportType] = useState('summary');

    const [reports, setReports] = useState<TimesheetReport[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true); setLoadError(null);
            try {
                const raw = await TimesheetService.getTimesheets();
                const mapped: TimesheetReport[] = (Array.isArray(raw) ? raw : []).map((r: any, i: number) => ({
                    employeeId: r?.employeeCode ?? r?.employeeId ?? String(i),
                    employeeName: r?.employeeName ?? '',
                    department: r?.department ?? r?.departmentName ?? '',
                    totalHours: r?.totalHours ?? 0,
                    billableHours: r?.billableHours ?? 0,
                    nonBillableHours: r?.nonBillableHours ?? 0,
                    overtime: r?.overtime ?? r?.overtimeHours ?? 0,
                    projects: r?.projects ?? 0,
                    utilizationRate: r?.utilizationRate ?? 0,
                }));
                if (!cancelled) setReports(mapped);
            } catch (e) {
                if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setReports([]); }
            } finally { if (!cancelled) setIsLoading(false); }
        })();
        return () => { cancelled = true; };
    }, []);

    const departments = Array.from(new Set(reports.map(r => r.department)));

    const filteredReports = reports.filter(report =>
        departmentFilter === 'all' || report.department === departmentFilter
    );

    const totalStats = {
        totalHours: filteredReports.reduce((sum, r) => sum + (Number(r.totalHours) || 0), 0),
        billableHours: filteredReports.reduce((sum, r) => sum + (Number(r.billableHours) || 0), 0),
        nonBillableHours: filteredReports.reduce((sum, r) => sum + (Number(r.nonBillableHours) || 0), 0),
        overtime: filteredReports.reduce((sum, r) => sum + (Number(r.overtime) || 0), 0),
        avgUtilization: filteredReports.length ? Math.round(filteredReports.reduce((sum, r) => sum + (Number(r.utilizationRate) || 0), 0) / (filteredReports.length || 1)) : 0
    };

    const departmentStats = departments.map(dept => {
        const deptReports = reports.filter(r => r.department === dept);
        return {
            department: dept,
            employees: deptReports.length,
            totalHours: deptReports.reduce((sum, r) => sum + (Number(r.totalHours) || 0), 0),
            billableHours: deptReports.reduce((sum, r) => sum + (Number(r.billableHours) || 0), 0),
            avgUtilization: Math.round(deptReports.reduce((sum, r) => sum + (Number(r.utilizationRate) || 0), 0) / (deptReports.length || 1))
        };
    });


    const getUtilizationColor = (rate: number) => {
        if (rate >= 85) return 'text-green-700';
        if (rate >= 70) return 'text-yellow-700';
        return 'text-red-700';
    };

    return (
        <div className="p-3 bg-white">
            <div className="w-full space-y-2">
                {isLoading && (<div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading…</div>)}
                {loadError && !isLoading && (<div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
                            Timesheet Reports
                        </h1>
                        <p className="text-gray-600 mt-1">Analyze timesheet data and utilization</p>
                    </div>
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={() => window.print()}>
                            <Printer />
                            Print
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Total Hours</p>
                        <p className="text-xl font-semibold text-gray-900">{totalStats.totalHours}h</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Billable Hours</p>
                        <p className="text-xl font-semibold text-gray-900">{totalStats.billableHours}h</p>
                    </div>
                    <div className="bg-gray-500/10 border border-gray-500/30 rounded-lg p-3">
                        <p className="text-gray-600 text-sm">Non-Billable</p>
                        <p className="text-xl font-semibold text-gray-900">{totalStats.nonBillableHours}h</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Overtime</p>
                        <p className="text-xl font-semibold text-gray-900">{totalStats.overtime}h</p>
                    </div>
                    <div className="rounded-lg flex items-center gap-3 px-3 py-2 bg-white border border-gray-200">
                        <TrendingUp className="h-4 w-4 text-gray-400" />
                        <div>
                            <p className="text-gray-600 text-sm">Avg. Utilization</p>
                            <p className="text-xl font-semibold text-gray-900">{totalStats.avgUtilization}%</p>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg p-3 border border-gray-200 flex flex-wrap gap-2 items-center">
                    <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-gray-600" />
                        <input
                            type="month"
                            value={selectedMonth}
                            onChange={(e) => setSelectedMonth(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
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
                    <div className="flex items-center gap-2 ml-auto">
                        <button
                            onClick={() => setReportType('summary')}
                            className={`px-4 py-2 rounded-lg text-sm ${reportType === 'summary' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        >
                            Summary
                        </button>
                        <button
                            onClick={() => setReportType('department')}
                            className={`px-4 py-2 rounded-lg text-sm ${reportType === 'department' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        >
                            By Department
                        </button>
                        <button
                            onClick={() => setReportType('employee')}
                            className={`px-4 py-2 rounded-lg text-sm ${reportType === 'employee' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        >
                            By Employee
                        </button>
                    </div>
                </div>

                {reportType === 'employee' && (
                    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                        <DataGrid>
                            <thead>
                                <tr>
                                    <th>Employee</th>
                                    <th>Department</th>
                                    <th className="text-center">Total Hours</th>
                                    <th className="text-center">Billable</th>
                                    <th className="text-center">Non-Billable</th>
                                    <th className="text-center">Overtime</th>
                                    <th className="text-center">Projects</th>
                                    <th className="text-center">Utilization</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredReports.map((report) => (
                                    <tr key={report.employeeId}>
                                        <td>
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-full flex items-center justify-center font-semibold bg-primary-100 text-primary-800">
                                                    {(report.employeeName ?? '').charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="text-gray-900 font-medium">{report.employeeName}</p>
                                                    <p className="text-xs text-gray-600">{report.employeeId}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="text-gray-700">{report.department}</td>
                                        <td className="text-center text-gray-900 font-medium">{report.totalHours}h</td>
                                        <td className="text-center text-green-700 font-medium">{report.billableHours}h</td>
                                        <td className="text-center text-gray-600">{report.nonBillableHours}h</td>
                                        <td className="text-center">
                                            {report.overtime > 0 ? (
                                                <span className="text-orange-700 font-medium">{report.overtime}h</span>
                                            ) : (
                                                <span className="text-gray-500">-</span>
                                            )}
                                        </td>
                                        <td className="text-center text-blue-700">{report.projects}</td>
                                        <td className="text-center">
                                            <div className="flex items-center justify-center gap-2">
                                                <div className="w-16 h-2 bg-gray-100 rounded-full overflow-hidden">
                                                    <div
                                                        className={`h-full ${report.utilizationRate >= 85 ? 'bg-green-500' : report.utilizationRate >= 70 ? 'bg-yellow-500' : 'bg-red-500'}`}
                                                        style={{ width: `${report.utilizationRate}%` }}
                                                    ></div>
                                                </div>
                                                <span className={`font-medium ${getUtilizationColor(report.utilizationRate)}`}>
                                                    {report.utilizationRate}%
                                                </span>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataGrid>
                    </div>
                )}

                {reportType === 'department' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                        {departmentStats.map((dept) => (
                            <div key={dept.department} className="bg-white rounded-lg border border-gray-200 p-3 hover:border-blue-200">
                                <div className="flex justify-between items-start mb-2">
                                    <div>
                                        <h3 className="text-sm font-semibold text-gray-900">{dept.department}</h3>
                                        <div className="flex items-center gap-1 text-sm text-gray-600 mt-1">
                                            <Users className="w-4 h-4" />
                                            {dept.employees} employees
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-xl font-semibold text-gray-900">{dept.totalHours}h</p>
                                        <p className="text-sm text-gray-600">Total Hours</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2 mb-2">
                                    <div className="p-3 bg-gray-100 rounded-lg">
                                        <p className="text-xs text-gray-500">Billable Hours</p>
                                        <p className="text-xl font-semibold text-green-700">{dept.billableHours}h</p>
                                    </div>
                                    <div className="p-3 bg-gray-100 rounded-lg">
                                        <p className="text-xs text-gray-500">Avg. Utilization</p>
                                        <p className={`text-xl font-semibold ${getUtilizationColor(dept.avgUtilization)}`}>{dept.avgUtilization}%</p>
                                    </div>
                                </div>

                                <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
                                    <div
                                        className={`h-full ${dept.avgUtilization >= 85 ? 'bg-green-500' : dept.avgUtilization >= 70 ? 'bg-yellow-500' : 'bg-red-500'}`}
                                        style={{ width: `${dept.avgUtilization}%` }}
                                    ></div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                {reportType === 'summary' && (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                        <div className="bg-white rounded-lg border border-gray-200 p-3">
                            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                Hours Distribution
                            </h3>
                            <div className="space-y-2">
                                <div>
                                    <div className="flex justify-between text-sm mb-1">
                                        <span className="text-gray-600">Billable Hours</span>
                                        <span className="text-green-700 font-medium">{totalStats.billableHours}h ({percentOf(totalStats.billableHours, totalStats.totalHours)}%)</span>
                                    </div>
                                    <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
                                        <div className="h-full bg-green-500" style={{ width: `${(totalStats.billableHours / (totalStats.totalHours || 1)) * 100}%` }}></div>
                                    </div>
                                </div>
                                <div>
                                    <div className="flex justify-between text-sm mb-1">
                                        <span className="text-gray-600">Non-Billable Hours</span>
                                        <span className="text-gray-700 font-medium">{totalStats.nonBillableHours}h ({percentOf(totalStats.nonBillableHours, totalStats.totalHours)}%)</span>
                                    </div>
                                    <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
                                        <div className="h-full bg-gray-500" style={{ width: `${(totalStats.nonBillableHours / (totalStats.totalHours || 1)) * 100}%` }}></div>
                                    </div>
                                </div>
                                <div>
                                    <div className="flex justify-between text-sm mb-1">
                                        <span className="text-gray-600">Overtime Hours</span>
                                        <span className="text-orange-700 font-medium">{totalStats.overtime}h</span>
                                    </div>
                                    <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden">
                                        <div className="h-full bg-orange-500" style={{ width: `${(totalStats.overtime / (totalStats.totalHours || 1)) * 100}%` }}></div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="bg-white rounded-lg border border-gray-200 p-3">
                            <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                                Department Comparison
                            </h3>
                            <div className="space-y-2">
                                {departmentStats.map(dept => (
                                    <div key={dept.department} className="flex items-center gap-3">
                                        <div className="w-32 text-sm text-gray-700 truncate">{dept.department}</div>
                                        <div className="flex-1 h-3 bg-gray-100 rounded-full overflow-hidden">
                                            <div
                                                className={`h-full ${dept.avgUtilization >= 85 ? 'bg-green-500' : dept.avgUtilization >= 70 ? 'bg-yellow-500' : 'bg-red-500'}`}
                                                style={{ width: `${dept.avgUtilization}%` }}
                                            ></div>
                                        </div>
                                        <div className={`w-12 text-right text-sm font-medium ${getUtilizationColor(dept.avgUtilization)}`}>
                                            {dept.avgUtilization}%
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
