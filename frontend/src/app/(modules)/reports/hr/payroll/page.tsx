'use client';

import { DataGrid } from '@/components/data-grid';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Banknote, Users, TrendingUp } from 'lucide-react';
import ClickableKPICard from '@/components/reports/ClickableKPICard';
import ClickableTableRow from '@/components/reports/ClickableTableRow';
import { fetchReportDataset } from '@/services/reports-management.service';
import { exportReport } from '@/lib/report-export';
import { compactMoney, currencySign } from '@/lib/currency';

interface PayrollData {
    totalPayroll: number;
    totalEmployees: number;
    avgSalary: number;
    totalDeductions: number;
    netPayroll: number;
    byDepartment: { dept: string; employees: number; gross: number; deductions: number; net: number }[];
    deductionBreakdown: { type: string; amount: number }[];
}

const DEFAULT_DATA: PayrollData = {
    totalPayroll: 0,
    totalEmployees: 0,
    avgSalary: 0,
    totalDeductions: 0,
    netPayroll: 0,
    byDepartment: [],
    deductionBreakdown: [],
};

export default function PayrollReport() {
    const router = useRouter();
    const [data, setData] = useState<PayrollData>(DEFAULT_DATA);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const payload = await fetchReportDataset<Partial<PayrollData>>('hr.payroll');
                if (cancelled) return;
                if (payload) {
                    setData({
                        totalPayroll: Number(payload.totalPayroll ?? DEFAULT_DATA.totalPayroll),
                        totalEmployees: Number(payload.totalEmployees ?? DEFAULT_DATA.totalEmployees),
                        avgSalary: Number(payload.avgSalary ?? DEFAULT_DATA.avgSalary),
                        totalDeductions: Number(payload.totalDeductions ?? DEFAULT_DATA.totalDeductions),
                        netPayroll: Number(payload.netPayroll ?? DEFAULT_DATA.netPayroll),
                        byDepartment: Array.isArray(payload.byDepartment) ? payload.byDepartment : DEFAULT_DATA.byDepartment,
                        deductionBreakdown: Array.isArray(payload.deductionBreakdown) ? payload.deductionBreakdown : DEFAULT_DATA.deductionBreakdown,
                    });
                }
            } catch (e) {
                if (!cancelled) setLoadError(e instanceof Error ? e.message : 'Failed to load report');
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, []);

    return (
        <div className="p-3">
            <div className="flex justify-between items-center mb-2">
                <div>
                    <h1 className="text-xl font-semibold mb-2">Payroll Report</h1>
                    <p className="text-gray-600">Employee compensation analysis</p>
                </div>
                <Button variant="outline" onClick={() => exportReport('Payroll Report', data)}><Download className="mr-2 h-4 w-4" />Export</Button>
            </div>

            {isLoading && <p className="text-xs text-gray-400 mb-2">Loading latest figures…</p>}
            {loadError && <p className="text-xs text-amber-600 mb-2">Could not load live figures — {loadError}</p>}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                <ClickableKPICard
                    title="Total Payroll"
                    value={`${compactMoney(Number(data.totalPayroll) || 0)}`}
                    icon={Banknote}
                    onClick={() => router.push('/reports/hr/payroll/department')}
                />
                <ClickableKPICard
                    title="Total Deductions"
                    value={`${compactMoney(Number(data.totalDeductions) || 0)}`}
                    icon={TrendingUp}
                    onClick={() => router.push('/reports/hr/payroll/department?status=Deductions')}
                />
                <ClickableKPICard
                    title="Net Payroll"
                    value={`${compactMoney(Number(data.netPayroll) || 0)}`}
                    icon={Banknote}
                    onClick={() => router.push('/reports/hr/payroll/department')}
                />
                <ClickableKPICard
                    title="Avg Salary"
                    value={`${currencySign()}${(data.avgSalary ?? 0).toLocaleString()}`}
                    icon={Users}
                    onClick={() => router.push('/reports/hr/payroll/department')}
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2 mb-2">
                <Card>
                    <CardHeader><CardTitle>Deduction Breakdown</CardTitle></CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            {(data.deductionBreakdown ?? []).map((item, idx) => (
                                <div key={idx}>
                                    <div className="flex justify-between mb-2">
                                        <span className="font-medium">{item.type}</span>
                                        <span className="font-semibold">{compactMoney(Number(item.amount) || 0)}</span>
                                    </div>
                                    <div className="w-full bg-gray-200 rounded-full h-2">
                                        <div className="bg-red-600 h-2 rounded-full" style={{ width: `${(item.amount / (data.totalDeductions || 1)) * 100}%` }} />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader><CardTitle>Payroll by Department</CardTitle></CardHeader>
                <CardContent className="p-0">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>Department</th>
                                <th className="text-center">Employees</th>
                                <th className="text-right">Gross</th>
                                <th className="text-right">Deductions</th>
                                <th className="text-right">Net</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(data.byDepartment ?? []).map((dept, idx) => (
                                <ClickableTableRow
                                    key={idx}
                                    id={dept.dept}
                                    basePath="/reports/hr/payroll/department"
                                    queryParam="department"
                                >
                                    <td className="font-medium">{dept.dept}</td>
                                    <td className="text-center">{dept.employees}</td>
                                    <td className="text-right text-blue-600">{compactMoney(Number(dept.gross) || 0)}</td>
                                    <td className="text-right text-red-600">{compactMoney(Number(dept.deductions) || 0)}</td>
                                    <td className="text-right font-semibold text-green-600">{compactMoney(Number(dept.net) || 0)}</td>
                                </ClickableTableRow>
                            ))}
                        </tbody>
                    </DataGrid>
                </CardContent>
            </Card>
        </div>
    );
}
