'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { Download, Filter, Calendar, Users, FileText, Printer, TrendingUp } from 'lucide-react';
import { TimesheetService } from '@/services/timesheet.service';
import { exportToCsv } from '@/lib/export';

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
    const [selectedMonth, setSelectedMonth] = useState('2025-01');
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

    const handleExport = () => {
        if (!filteredReports.length) { alert('Nothing to export'); return; }
        exportToCsv('timesheet-reports', filteredReports.map(r => ({
            employeeId: r.employeeId,
            employeeName: r.employeeName,
            department: r.department,
            totalHours: r.totalHours,
            billableHours: r.billableHours,
            nonBillableHours: r.nonBillableHours,
            overtime: r.overtime,
            projects: r.projects,
            utilizationRate: r.utilizationRate,
        })));
    };

    const getUtilizationColor = (rate: number) => {
        if (rate >= 85) return 'text-green-400';
        if (rate >= 70) return 'text-yellow-400';
        return 'text-red-400';
    };

    return (
        <div className="p-3 bg-gray-900">
            <div className="w-full space-y-2">
                {isLoading && (<div className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-sm text-blue-300">Loading…</div>)}
                {loadError && !isLoading && (<div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{loadError}</div>)}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-white flex items-center gap-3">
                            Timesheet Reports
                        </h1>
                        <p className="text-gray-400 mt-1">Analyze timesheet data and utilization</p>
                    </div>
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={() => window.print()}>
                            <Printer />
                            Print
                        </Button>
                        <Button onClick={handleExport}>
                            <Download />
                            Export
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
                    <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3">
                        <p className="text-blue-400 text-sm">Total Hours</p>
                        <p className="text-xl font-semibold text-white">{totalStats.totalHours}h</p>
                    </div>
                    <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3">
                        <p className="text-green-400 text-sm">Billable Hours</p>
                        <p className="text-xl font-semibold text-white">{totalStats.billableHours}h</p>
                    </div>
                    <div className="bg-gray-500/10 border border-gray-500/30 rounded-lg p-3">
                        <p className="text-gray-400 text-sm">Non-Billable</p>
                        <p className="text-xl font-semibold text-white">{totalStats.nonBillableHours}h</p>
                    </div>
                    <div className="bg-orange-500/10 border border-orange-500/30 rounded-lg p-3">
                        <p className="text-orange-400 text-sm">Overtime</p>
                        <p className="text-xl font-semibold text-white">{totalStats.overtime}h</p>
                    </div>
                    <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-3 flex items-center gap-3">
                        <TrendingUp className="w-5 h-5 text-purple-400" />
                        <div>
                            <p className="text-purple-400 text-sm">Avg. Utilization</p>
                            <p className="text-xl font-semibold text-white">{totalStats.avgUtilization}%</p>
                        </div>
                    </div>
                </div>

                <div className="bg-gray-800/50 rounded-lg p-3 border border-gray-700 flex flex-wrap gap-2 items-center">
                    <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-gray-400" />
                        <input
                            type="month"
                            value={selectedMonth}
                            onChange={(e) => setSelectedMonth(e.target.value)}
                            className="h-8 bg-gray-700 rounded border border-gray-300 px-2 text-sm"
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
                    <div className="flex items-center gap-2 ml-auto">
                        <button
                            onClick={() => setReportType('summary')}
                            className={`px-4 py-2 rounded-lg text-sm ${reportType === 'summary' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
                        >
                            Summary
                        </button>
                        <button
                            onClick={() => setReportType('department')}
                            className={`px-4 py-2 rounded-lg text-sm ${reportType === 'department' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
                        >
                            By Department
                        </button>
                        <button
                            onClick={() => setReportType('employee')}
                            className={`px-4 py-2 rounded-lg text-sm ${reportType === 'employee' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
                        >
                            By Employee
                        </button>
                    </div>
                </div>

                {reportType === 'employee' && (
                    <div className="bg-gray-800/50 rounded-lg border border-gray-700 overflow-hidden">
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
                                    <tr key={report.employeeId} className="hover:bg-gray-700/30">
                                        <td>
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-full flex items-center justify-center font-semibold bg-primary-100 text-primary-800">
                                                    {(report.employeeName ?? '').charAt(0)}
                                                </div>
                                                <div>
                                                    <p className="text-white font-medium">{report.employeeName}</p>
                                                    <p className="text-xs text-gray-400">{report.employeeId}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="text-gray-300">{report.department}</td>
                                        <td className="text-center text-white font-medium">{report.totalHours}h</td>
                                        <td className="text-center text-green-400 font-medium">{report.billableHours}h</td>
                                        <td className="text-center text-gray-400">{report.nonBillableHours}h</td>
                                        <td className="text-center">
                                            {report.overtime > 0 ? (
                                                <span className="text-orange-400 font-medium">{report.overtime}h</span>
                                            ) : (
                                                <span className="text-gray-500">-</span>
                                            )}
                                        </td>
                                        <td className="text-center text-blue-400">{report.projects}</td>
                                        <td className="text-center">
                                            <div className="flex items-center justify-center gap-2">
                                                <div className="w-16 h-2 bg-gray-700 rounded-full overflow-hidden">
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
                            <div key={dept.department} className="bg-gray-800 rounded-lg border border-gray-700 p-3 hover:border-blue-500/50">
                                <div className="flex justify-between items-start mb-2">
                                    <div>
                                        <h3 className="text-sm font-semibold text-white">{dept.department}</h3>
                                        <div className="flex items-center gap-1 text-sm text-gray-400 mt-1">
                                            <Users className="w-4 h-4" />
                                            {dept.employees} employees
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-xl font-semibold text-white">{dept.totalHours}h</p>
                                        <p className="text-sm text-gray-400">Total Hours</p>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2 mb-2">
                                    <div className="p-3 bg-gray-700/30 rounded-lg">
                                        <p className="text-xs text-gray-500">Billable Hours</p>
                                        <p className="text-xl font-semibold text-green-400">{dept.billableHours}h</p>
                                    </div>
                                    <div className="p-3 bg-gray-700/30 rounded-lg">
                                        <p className="text-xs text-gray-500">Avg. Utilization</p>
                                        <p className={`text-xl font-semibold ${getUtilizationColor(dept.avgUtilization)}`}>{dept.avgUtilization}%</p>
                                    </div>
                                </div>

                                <div className="w-full h-3 bg-gray-700 rounded-full overflow-hidden">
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
                        <div className="bg-gray-800 rounded-lg border border-gray-700 p-3">
                            <h3 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                                Hours Distribution
                            </h3>
                            <div className="space-y-2">
                                <div>
                                    <div className="flex justify-between text-sm mb-1">
                                        <span className="text-gray-400">Billable Hours</span>
                                        <span className="text-green-400 font-medium">{totalStats.billableHours}h ({percentOf(totalStats.billableHours, totalStats.totalHours)}%)</span>
                                    </div>
                                    <div className="w-full h-3 bg-gray-700 rounded-full overflow-hidden">
                                        <div className="h-full bg-green-500" style={{ width: `${(totalStats.billableHours / totalStats.totalHours) * 100}%` }}></div>
                                    </div>
                                </div>
                                <div>
                                    <div className="flex justify-between text-sm mb-1">
                                        <span className="text-gray-400">Non-Billable Hours</span>
                                        <span className="text-gray-300 font-medium">{totalStats.nonBillableHours}h ({percentOf(totalStats.nonBillableHours, totalStats.totalHours)}%)</span>
                                    </div>
                                    <div className="w-full h-3 bg-gray-700 rounded-full overflow-hidden">
                                        <div className="h-full bg-gray-500" style={{ width: `${(totalStats.nonBillableHours / totalStats.totalHours) * 100}%` }}></div>
                                    </div>
                                </div>
                                <div>
                                    <div className="flex justify-between text-sm mb-1">
                                        <span className="text-gray-400">Overtime Hours</span>
                                        <span className="text-orange-400 font-medium">{totalStats.overtime}h</span>
                                    </div>
                                    <div className="w-full h-3 bg-gray-700 rounded-full overflow-hidden">
                                        <div className="h-full bg-orange-500" style={{ width: `${(totalStats.overtime / totalStats.totalHours) * 100}%` }}></div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="bg-gray-800 rounded-lg border border-gray-700 p-3">
                            <h3 className="text-sm font-semibold text-white mb-2 flex items-center gap-2">
                                Department Comparison
                            </h3>
                            <div className="space-y-2">
                                {departmentStats.map(dept => (
                                    <div key={dept.department} className="flex items-center gap-3">
                                        <div className="w-32 text-sm text-gray-300 truncate">{dept.department}</div>
                                        <div className="flex-1 h-3 bg-gray-700 rounded-full overflow-hidden">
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
