'use client';

import { monthWithRows, recentMonths } from '@/lib/periods';
import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { Filter, Calendar, Clock, Users, Banknote, Printer } from 'lucide-react';
import { HrSelfServiceService } from '@/services/hr-self-service.service';
import { companyCurrency } from '@/lib/currency';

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
    const [selectedMonth, setSelectedMonth] = useState(() => recentMonths(1)[0].value);
    const [departmentFilter, setDepartmentFilter] = useState('all');
    const [reportType, setReportType] = useState('employee');

    const [allRequests, setAllRequests] = useState<OvertimeReport[]>([]);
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
                if (!cancelled) {
                    setAllRequests(mapped);
                    setSelectedMonth(monthWithRows(mapped.map((m) => m.month)));
                }
            } catch (e) {
                if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setAllRequests([]); }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, []);

    // One row per employee for the chosen month.
    const employeeReports: OvertimeReport[] = Object.values(
        allRequests
            .filter((r) => !selectedMonth || r.month === selectedMonth)
            .reduce<Record<string, OvertimeReport>>((acc, r) => {
                const key = r.employeeId || r.employeeName;
                const row = acc[key];
                acc[key] = row
                    ? {
                        ...row,
                        totalHours: row.totalHours + r.totalHours,
                        paidHours: row.paidHours + r.paidHours,
                        compOffHours: row.compOffHours + r.compOffHours,
                        totalAmount: row.totalAmount + r.totalAmount,
                    }
                    : r;
                return acc;
            }, {}),
    );
    const departmentSummaries: DepartmentSummary[] = [...new Set(employeeReports.map((r) => r.department || 'Unassigned'))].map((department) => {
        const people = employeeReports.filter((r) => (r.department || 'Unassigned') === department);
        const totalHours = people.reduce((sum, r) => sum + r.totalHours, 0);
        return {
            department,
            totalHours,
            totalEmployees: people.length,
            totalCost: people.reduce((sum, r) => sum + r.totalAmount, 0),
            avgHoursPerEmployee: totalHours / people.length,
        };
    });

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


    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: companyCurrency(),
            minimumFractionDigits: 0
        }).format(value);
    };

    return (
        <div className="p-3 bg-white">
            <div className="w-full space-y-2">
                {isLoading && (<div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading…</div>)}
                {loadError && !isLoading && (<div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
                            Overtime Reports
                        </h1>
                        <p className="text-gray-600 mt-1">Analyze overtime trends and costs</p>
                    </div>
                    <div className="flex gap-2">
                        <Button variant="outline" onClick={() => window.print()}>
                            <Printer />
                            Print
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Total OT Hours</p>
                        <p className="text-xl font-semibold text-gray-900">{totalStats.totalHours}h</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Paid Hours</p>
                        <p className="text-xl font-semibold text-gray-900">{totalStats.paidHours}h</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Comp-Off Hours</p>
                        <p className="text-xl font-semibold text-gray-900">{totalStats.compOffHours}h</p>
                    </div>
                    <div className="rounded-lg flex items-center gap-3 px-3 py-2 bg-white border border-gray-200">
                        <Banknote className="h-4 w-4 text-gray-400" />
                        <div>
                            <p className="text-gray-600 text-sm">Total Cost</p>
                            <p className="text-xl font-semibold text-gray-900">{formatCurrency(totalStats.totalCost)}</p>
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
                            onClick={() => setReportType('employee')}
                            className={`px-4 py-2 rounded-lg text-sm ${reportType === 'employee' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        >
                            By Employee
                        </button>
                        <button
                            onClick={() => setReportType('department')}
                            className={`px-4 py-2 rounded-lg text-sm ${reportType === 'department' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        >
                            By Department
                        </button>
                    </div>
                </div>

                {reportType === 'employee' ? (
                    <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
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
                                    <tr key={report.id}>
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
                                        <td className="text-center">
                                            <span className="text-orange-700 font-medium">{report.totalHours}h</span>
                                        </td>
                                        <td className="text-center">
                                            <span className="text-green-700 font-medium">{report.paidHours}h</span>
                                        </td>
                                        <td className="text-center">
                                            <span className="text-purple-700 font-medium">{report.compOffHours}h</span>
                                        </td>
                                        <td className="text-right">
                                            <span className="text-blue-700 font-medium">{formatCurrency(report.totalAmount)}</span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr className="bg-gray-100">
                                    <td colSpan={2} className="text-gray-900 font-medium">Total</td>
                                    <td className="text-center text-orange-700 font-semibold">{totalStats.totalHours}h</td>
                                    <td className="text-center text-green-700 font-semibold">{totalStats.paidHours}h</td>
                                    <td className="text-center text-purple-700 font-semibold">{totalStats.compOffHours}h</td>
                                    <td className="text-right text-blue-700 font-semibold">{formatCurrency(totalStats.totalCost)}</td>
                                </tr>
                            </tfoot>
                        </DataGrid>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                        {departmentSummaries.map((dept) => (
                            <div key={dept.department} className="bg-white rounded-lg border border-gray-200 p-3 hover:border-blue-200">
                                <div className="flex justify-between items-start mb-2">
                                    <h3 className="text-sm font-semibold text-gray-900">{dept.department}</h3>
                                    <span className="text-xl font-semibold text-orange-700">{dept.totalHours}h</span>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                    <div className="p-3 bg-gray-100 rounded-lg">
                                        <div className="flex items-center gap-2 mb-1">
                                            <Users className="w-4 h-4 text-gray-500" />
                                            <span className="text-sm text-gray-600">Employees</span>
                                        </div>
                                        <p className="text-xl font-semibold text-gray-900">{dept.totalEmployees}</p>
                                    </div>
                                    <div className="p-3 bg-gray-100 rounded-lg">
                                        <div className="flex items-center gap-2 mb-1">
                                            <Clock className="w-4 h-4 text-gray-500" />
                                            <span className="text-sm text-gray-600">Avg Hours/Employee</span>
                                        </div>
                                        <p className="text-xl font-semibold text-gray-900">{Number(dept.avgHoursPerEmployee ?? 0).toFixed(1)}h</p>
                                    </div>
                                    <div className="col-span-2 rounded-lg px-3 py-2 bg-white border border-gray-200">
                                        <div className="flex items-center gap-2 mb-1">
                                            <Banknote className="h-4 w-4 text-gray-400" />
                                            <span className="text-sm text-gray-600">Total Cost</span>
                                        </div>
                                        <p className="text-xl font-semibold text-gray-900">{formatCurrency(dept.totalCost)}</p>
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
