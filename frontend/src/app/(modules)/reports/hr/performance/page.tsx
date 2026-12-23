'use client';

import { DataGrid } from '@/components/data-grid';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, TrendingUp, Users, Award, AlertCircle } from 'lucide-react';
import ClickableKPICard from '@/components/reports/ClickableKPICard';
import ClickableTableRow from '@/components/reports/ClickableTableRow';
import { fetchReportDataset } from '@/services/reports-management.service';
import { exportReport } from '@/lib/report-export';

interface PerformanceData {
    avgRating: number;
    totalEmployees: number;
    highPerformers: number;
    lowPerformers: number;
    reviewsDue: number;
    byDepartment: { dept: string; employees: number; avgRating: number; high: number; low: number }[];
}

const DEFAULT_DATA: PerformanceData = {
    avgRating: 0,
    totalEmployees: 0,
    highPerformers: 0,
    lowPerformers: 0,
    reviewsDue: 0,
    byDepartment: [],
};

export default function PerformanceReport() {
    const router = useRouter();
    const [data, setData] = useState<PerformanceData>(DEFAULT_DATA);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const payload = await fetchReportDataset<Partial<PerformanceData>>('hr.performance');
                if (cancelled) return;
                if (payload) {
                    setData({
                        avgRating: Number(payload.avgRating ?? DEFAULT_DATA.avgRating),
                        totalEmployees: Number(payload.totalEmployees ?? DEFAULT_DATA.totalEmployees),
                        highPerformers: Number(payload.highPerformers ?? DEFAULT_DATA.highPerformers),
                        lowPerformers: Number(payload.lowPerformers ?? DEFAULT_DATA.lowPerformers),
                        reviewsDue: Number(payload.reviewsDue ?? DEFAULT_DATA.reviewsDue),
                        byDepartment: Array.isArray(payload.byDepartment) ? payload.byDepartment : DEFAULT_DATA.byDepartment,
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
                    <h1 className="text-xl font-semibold mb-2">Performance Metrics</h1>
                    <p className="text-gray-600">Employee performance evaluation analysis</p>
                </div>
                <Button variant="outline" onClick={() => exportReport('Performance Metrics', data)}><Download className="mr-2 h-4 w-4" />Export</Button>
            </div>

            {isLoading && <p className="text-xs text-gray-400 mb-2">Loading latest figures…</p>}
            {loadError && <p className="text-xs text-amber-600 mb-2">Could not load live figures — {loadError}</p>}

            <div className="grid grid-cols-1 md://grid-cols-4 gap-2 mb-2">
                <ClickableKPICard
                    title="Avg Rating"
                    value={data.avgRating.toString()}
                    icon={TrendingUp}
                    trend="+0.2 vs last qtr"
                    trendUp={true}
                    onClick={() => router.push('/reports/hr/performance/department')}
                />
                <ClickableKPICard
                    title="High Performers"
                    value={data.highPerformers.toString()}
                    icon={Award}
                    subtext="Rating > 4.5"
                    onClick={() => router.push('/reports/hr/performance/department?status=High')}
                />
                <ClickableKPICard
                    title="Low Performers"
                    value={data.lowPerformers.toString()}
                    icon={AlertCircle}
                    subtext="Rating < 3.0"
                    onClick={() => router.push('/reports/hr/performance/department?status=Low')}
                />
                <ClickableKPICard
                    title="Reviews Due"
                    value={data.reviewsDue.toString()}
                    icon={Users}
                    subtext="This Month"
                    onClick={() => router.push('/reports/hr/performance/department?status=Due')}
                />
            </div>

            <Card>
                <CardHeader><CardTitle>Performance by Department</CardTitle></CardHeader>
                <CardContent className="p-0">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>Department</th>
                                <th className="text-center">Employees</th>
                                <th className="text-center">Avg Rating</th>
                                <th className="text-center">High Performers</th>
                                <th className="text-center">Low Performers</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(data.byDepartment ?? []).map((dept, idx) => (
                                <ClickableTableRow
                                    key={idx}
                                    id={dept.dept}
                                    basePath="/reports/hr/performance/department"
                                    queryParam="department"
                                >
                                    <td className="font-medium">{dept.dept}</td>
                                    <td className="text-center">{dept.employees}</td>
                                    <td className="text-center">
                                        <span className={`font-semibold ${dept.avgRating >= 4.0 ? 'text-green-600' : 'text-orange-600'}`}>
                                            {dept.avgRating}
                                        </span>
                                    </td>
                                    <td className="text-center text-green-600">{dept.high}</td>
                                    <td className="text-center text-red-600">{dept.low}</td>
                                </ClickableTableRow>
                            ))}
                        </tbody>
                    </DataGrid>
                </CardContent>
            </Card>
        </div>
    );
}
