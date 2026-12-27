'use client';

import { DataGrid } from '@/components/data-grid';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download } from 'lucide-react';
import { ClickableKPICard } from '@/components/reports/ClickableKPICard';
import { ClickableTableRow } from '@/components/reports/ClickableTableRow';
import { fetchReportDataset } from '@/services/reports-management.service';
import { exportReport } from '@/lib/report-export';
import { compactMoney } from '@/lib/currency';
import { projectManagementService } from '@/services/ProjectManagementService';

interface ProjectPerformanceData {
    totalProjects: number;
    activeProjects: number;
    onBudget: number;
    onSchedule: number;
    byStatus: { status: string; count: number }[];
    projects: { id: string; name: string; budget: number; actual: number; progress: number; schedule: number; status: string }[];
}

const DEFAULT_DATA: ProjectPerformanceData = {
    totalProjects: 0,
    activeProjects: 0,
    onBudget: 0,
    onSchedule: 0,
    byStatus: [],
    projects: [],
};

export default function ProjectPerformanceReport() {
    const router = useRouter();
    const [people, setPeople] = useState<number | null>(null);
    useEffect(() => {
        projectManagementService.getResourcePeople().then((rows) => setPeople(rows.length)).catch(() => setPeople(null));
    }, []);
    const [period, setPeriod] = useState('all-active');

    const [data, setData] = useState<ProjectPerformanceData>(DEFAULT_DATA);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const payload = await fetchReportDataset<Partial<ProjectPerformanceData>>('project-management.performance');
                if (cancelled) return;
                if (payload) {
                    setData({
                        totalProjects: Number(payload.totalProjects ?? DEFAULT_DATA.totalProjects),
                        activeProjects: Number(payload.activeProjects ?? DEFAULT_DATA.activeProjects),
                        onBudget: Number(payload.onBudget ?? DEFAULT_DATA.onBudget),
                        onSchedule: Number(payload.onSchedule ?? DEFAULT_DATA.onSchedule),
                        byStatus: Array.isArray(payload.byStatus) ? payload.byStatus : DEFAULT_DATA.byStatus,
                        projects: Array.isArray(payload.projects) ? payload.projects : DEFAULT_DATA.projects,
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
            <div className="flex justify-between items-center mb-3">
                <div>
                    <h1 className="text-xl font-semibold mb-2">Project Performance Report</h1>
                    <p className="text-gray-600">Project tracking and performance metrics</p>
                </div>
                <div className="flex gap-2">
                    <select value={period} onChange={(e) => setPeriod(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
                        <option value="all-active">All Active</option>
                        <option value="this-quarter">This Quarter</option>
                    </select>
                    <Button variant="outline" onClick={() => exportReport('Project Performance Report', data)}><Download className="mr-2 h-4 w-4" />Export</Button>
                </div>
            </div>

            {isLoading && <p className="text-xs text-gray-400 mb-2">Loading latest figures…</p>}
            {loadError && <p className="text-xs text-amber-600 mb-2">Could not load live figures — {loadError}</p>}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                <ClickableKPICard
                    title="Total Projects"
                    value={data.totalProjects.toString()}
                    color="blue"
                    description={`${data.activeProjects} active`}
                    onClick={() => router.push('/reports/project-management/performance/status?status=All')}
                />
                <ClickableKPICard
                    title="On Budget"
                    value={`${data.onBudget}%`}
                    color="green"
                    onClick={() => router.push('/reports/project-management/performance/status?status=On Budget')}
                />
                <ClickableKPICard
                    title="On Schedule"
                    value={`${data.onSchedule}%`}
                    color="purple"
                    onClick={() => router.push('/reports/project-management/performance/status?status=On Schedule')}
                />
                <ClickableKPICard
                    title="Team Members"
                    value={people === null ? '-' : String(people)}
                    color="orange"
                    description="People available to projects"
                    onClick={() => router.push('/reports/project-management/resources/role')}
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2 mb-2">
                <Card>
                    <CardHeader><CardTitle>Projects by Status</CardTitle></CardHeader>
                    <CardContent>
                        <div className="space-y-2">
                            {(data.byStatus ?? []).map((item, idx) => (
                                <div key={idx} className="flex items-center justify-between cursor-pointer hover:bg-gray-50 p-1 rounded" onClick={() => router.push(`/reports/project-management/performance/status?status=${item.status}`)}>
                                    <span className="font-medium">{item.status}</span>
                                    <div className="flex items-center gap-3">
                                        <div className="w-24 bg-gray-200 rounded-full h-2">
                                            <div className="bg-blue-600 h-2 rounded-full" style={{ width: `${(item.count / (data.totalProjects || 1)) * 100}%` }} />
                                        </div>
                                        <span className="font-semibold w-8 text-right">{item.count}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader><CardTitle>Project Details</CardTitle></CardHeader>
                <CardContent className="p-0">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>Project</th>
                                <th className="text-right">Budget vs Actual</th>
                                <th className="text-center">Progress</th>
                                <th className="text-center">Schedule</th>
                                <th className="text-center">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(data.projects ?? []).map((proj) => (
                                <ClickableTableRow
                                    key={proj.id}
                                    onClick={() => router.push(`/project-management/view/${proj.id}`)}
                                >
                                    <td className="font-medium text-blue-600">{proj.name}</td>
                                    <td className="text-right">
                                        <div>{compactMoney(Number(proj.budget) || 0)} / {compactMoney(Number(proj.actual) || 0)}</div>
                                        <div className={`text-xs ${proj.actual > proj.budget ? 'text-red-600' : 'text-green-600'}`}>
                                            {proj.actual > proj.budget ? '+' : ''}{((proj.actual - proj.budget) / 1000).toFixed(0)}K
                                        </div>
                                    </td>
                                    <td className="text-center">
                                        <div className="flex items-center justify-center gap-2">
                                            <div className="w-16 bg-gray-200 rounded-full h-2">
                                                <div className="bg-blue-600 h-2 rounded-full" style={{ width: `${proj.progress}%` }} />
                                            </div>
                                            <span className="font-semibold">{proj.progress}%</span>
                                        </div>
                                    </td>
                                    <td className="text-center">
                                        <span className={`font-semibold ${proj.schedule >= 95 ? 'text-green-600' : proj.schedule >= 85 ? 'text-orange-600' : 'text-red-600'}`}>
                                            {proj.schedule}%
                                        </span>
                                    </td>
                                    <td className="text-center">
                                        <Badge className={proj.status === 'On Track' ? 'bg-green-100 text-green-800' : proj.status === 'Over Budget' ? 'bg-red-100 text-red-800' : 'bg-orange-100 text-orange-800'}>
                                            {proj.status}
                                        </Badge>
                                    </td>
                                </ClickableTableRow>
                            ))}
                        </tbody>
                    </DataGrid>
                </CardContent>
            </Card>
        </div>
    );
}
