'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { Download, Filter, Calendar, Clock, Users, TrendingUp, DollarSign, FileText, Printer } from 'lucide-react';
import { HrSelfServiceService } from '@/services/hr-self-service.service';
import { exportToCsv } from '@/lib/export';

interface OvertimeReport {
    id: string;
    employeeId: string;
    employeeName: string;
    department: string;
    totalHours: number;
    paidHours: number;
    compOffHours: number;
    totalAmount: number;
    month: string;
}

interface DepartmentSummary {
    department: string;
    totalHours: number;
    totalEmployees: number;
    totalCost: number;
    avgHoursPerEmployee: number;
}

export default function OvertimeReportsPage() {
    const [selectedMonth, setSelectedMonth] = useState('2025-01');
    const [departmentFilter, setDepartmentFilter] = useState('all');
    const [reportType, setReportType] = useState('employee');

    const [employeeReports, setEmployeeReports] = useState<OvertimeReport[]>([]);
    const [departmentSummaries, setDepartmentSummaries] = useState<DepartmentSummary[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true); setLoadError(null);
            try {
                const raw = await HrSelfServiceService.getOvertimeRequests();
                const mapped: OvertimeReport[] = (raw as any[]).map((r) => {
                    const totalHours = Number(r.overtimeHours ?? 0);
                    return {
                        id: String(r.id ?? r.requestId ?? ''),
                        employeeId: r.employeeCode ?? '',
                        employeeName: r.employeeName ?? '',
                        department: r.department ?? '',
                        totalHours,
                        paidHours: totalHours,
                        compOffHours: 0,
                        totalAmount: Number(r.calculatedAmount ?? 0),
                        month: (r.date ?? '').slice(0, 7),
                    };
                });
                // Derive department summaries from the per-employee rows.
                const byDept = new Map<string, DepartmentSummary>();
                for (const rep of mapped) {
                    const key = rep.department || 'Unassigned';
                    const existing = byDept.get(key) ?? { department: key, totalHours: 0, totalEmployees: 0, totalCost: 0, avgHoursPerEmployee: 0 };
                    existing.totalHours += rep.totalHours;
                    existing.totalEmployees += 1;
                    existing.totalCost += rep.totalAmount;
                    byDept.set(key, existing);
                }
                const summaries = Array.from(byDept.values()).map((d) => ({
                    ...d,
                    avgHoursPerEmployee: d.totalEmployees > 0 ? d.totalHours / d.totalEmployees : 0,
                }));
                if (!cancelled) { setEmployeeReports(mapped); setDepartmentSummaries(summaries); }
            } catch (e) {
                if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setEmployeeReports([]); setDepartmentSummaries([]); }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, []);

    const departments = Array.from(new Set(employeeReports.map(r => r.department)));

    const filteredReports = employeeReports.filter(report =>
        departmentFilter === 'all' || report.department === departmentFilter
    );

    const totalStats = {
        totalHours: employeeReports.reduce((sum, r) => sum + (Number(r.totalHours) || 0), 0),
        paidHours: employeeReports.reduce((sum, r) => sum + (Number(r.paidHours) || 0), 0),
        compOffHours: employeeReports.reduce((sum, r) => sum + (Number(r.compOffHours) || 0), 0),
        totalCost: employeeReports.reduce((sum, r) => sum + (Number(r.totalAmount) || 0), 0)
    };

    const handleExport = () => {
        if (reportType === 'department') {
            if (!departmentSummaries.length) { alert('Nothing to export'); return; }
            exportToCsv('overtime-report-by-department', departmentSummaries.map(d => ({
                department: d.department,
                totalHours: d.totalHours,
                totalEmployees: d.totalEmployees,
                totalCost: d.totalCost,
                avgHoursPerEmployee: d.avgHoursPerEmployee,
            })));
            return;
        }
        if (!filteredReports.length) { alert('Nothing to export'); return; }
        exportToCsv('overtime-report-by-employee', filteredReports.map(r => ({
            employeeId: r.employeeId,
            employeeName: r.employeeName,
            department: r.department,
            month: r.month,
            totalHours: r.totalHours,
            paidHours: r.paidHours,
            compOffHours: r.compOffHours,
            totalAmount: r.totalAmount,
        })));
    };

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
            minimumFractionDigits: 0
        }).format(value);
    };

    return (
        <div className="p-3 bg-gray-900">
            <div className="w-full space-y-2">
                {isLoading && (<div className="mb-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-sm text-blue-300">Loading…</div>)}
                {loadError && !isLoading && (<div className="mb-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">{loadError}</div>)}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-white flex items-center gap-3">
                            Overtime Reports
                        </h1>
                        <p className="text-gray-400 mt-1">Analyze overtime trends and costs</p>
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

                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    <div className="bg-orange-500/10 border border-orange-500/30 rounded-lg p-3">
                        <p className="text-orange-400 text-sm">Total OT Hours</p>
                        <p className="text-xl font-semibold text-white">{totalStats.totalHours}h</p>
                    </div>
                    <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3">
                        <p className="text-green-400 text-sm">Paid Hours</p>
                        <p className="text-xl font-semibold text-white">{totalStats.paidHours}h</p>
                    </div>
                    <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-3">
                        <p className="text-purple-400 text-sm">Comp-Off Hours</p>
                        <p className="text-xl font-semibold text-white">{totalStats.compOffHours}h</p>
                    </div>
                    <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3 flex items-center gap-3">
                        <DollarSign className="w-5 h-5 text-blue-400" />
                        <div>
                            <p className="text-blue-400 text-sm">Total Cost</p>
                            <p className="text-xl font-semibold text-white">{formatCurrency(totalStats.totalCost)}</p>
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
                            onClick={() => setReportType('employee')}
                            className={`px-4 py-2 rounded-lg text-sm ${reportType === 'employee' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
                        >
                            By Employee
                        </button>
                        <button
                            onClick={() => setReportType('department')}
                            className={`px-4 py-2 rounded-lg text-sm ${reportType === 'department' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-300 hover:bg-gray-600'}`}
                        >
                            By Department
                        </button>
                    </div>
                </div>

                {reportType === 'employee' ? (
                    <div className="bg-gray-800/50 rounded-lg border border-gray-700 overflow-hidden">
                        <DataGrid>
                            <thead>
                                <tr>
                                    <th>Employee</th>
                                    <th>Department</th>
                                    <th className="text-center">Total Hours</th>
                                    <th className="text-center">Paid Hours</th>
                                    <th className="text-center">Comp-Off Hours</th>
                                    <th className="text-right">Amount</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredReports.map((report) => (
                                    <tr key={report.id} className="hover:bg-gray-700/30">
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
                                        <td className="text-center">
                                            <span className="text-orange-400 font-medium">{report.totalHours}h</span>
                                        </td>
                                        <td className="text-center">
                                            <span className="text-green-400 font-medium">{report.paidHours}h</span>
                                        </td>
                                        <td className="text-center">
                                            <span className="text-purple-400 font-medium">{report.compOffHours}h</span>
                                        </td>
                                        <td className="text-right">
                                            <span className="text-blue-400 font-medium">{formatCurrency(report.totalAmount)}</span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr className="bg-gray-700/30">
                                    <td colSpan={2} className="text-white font-medium">Total</td>
                                    <td className="text-center text-orange-400 font-semibold">{totalStats.totalHours}h</td>
                                    <td className="text-center text-green-400 font-semibold">{totalStats.paidHours}h</td>
                                    <td className="text-center text-purple-400 font-semibold">{totalStats.compOffHours}h</td>
                                    <td className="text-right text-blue-400 font-semibold">{formatCurrency(totalStats.totalCost)}</td>
                                </tr>
                            </tfoot>
                        </DataGrid>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                        {departmentSummaries.map((dept) => (
                            <div key={dept.department} className="bg-gray-800 rounded-lg border border-gray-700 p-3 hover:border-blue-500/50">
                                <div className="flex justify-between items-start mb-2">
                                    <h3 className="text-sm font-semibold text-white">{dept.department}</h3>
                                    <span className="text-xl font-semibold text-orange-400">{dept.totalHours}h</span>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                    <div className="p-3 bg-gray-700/30 rounded-lg">
                                        <div className="flex items-center gap-2 mb-1">
                                            <Users className="w-4 h-4 text-gray-500" />
                                            <span className="text-sm text-gray-400">Employees</span>
                                        </div>
                                        <p className="text-xl font-semibold text-white">{dept.totalEmployees}</p>
                                    </div>
                                    <div className="p-3 bg-gray-700/30 rounded-lg">
                                        <div className="flex items-center gap-2 mb-1">
                                            <Clock className="w-4 h-4 text-gray-500" />
                                            <span className="text-sm text-gray-400">Avg Hours/Employee</span>
                                        </div>
                                        <p className="text-xl font-semibold text-white">{Number(dept.avgHoursPerEmployee ?? 0).toFixed(1)}h</p>
                                    </div>
                                    <div className="col-span-2 p-3 bg-blue-500/10 rounded-lg">
                                        <div className="flex items-center gap-2 mb-1">
                                            <DollarSign className="w-4 h-4 text-blue-400" />
                                            <span className="text-sm text-blue-400">Total Cost</span>
                                        </div>
                                        <p className="text-xl font-semibold text-white">{formatCurrency(dept.totalCost)}</p>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
