'use client';

import { DataGrid } from '@/components/data-grid';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Users } from 'lucide-react';
import { ClickableKPICard } from '@/components/reports/ClickableKPICard';
import { ClickableTableRow } from '@/components/reports/ClickableTableRow';
import { fetchReportDataset } from '@/services/reports-management.service';
import { exportReport } from '@/lib/report-export';

interface ResourceAllocationData {
    totalResources: number;
    allocated: number;
    available: number;
    utilizationRate: number;
    byProject: { id: string; project: string; resources: number; hours: number; utilization: number }[];
}

const DEFAULT_DATA: ResourceAllocationData = {
    totalResources: 0,
    allocated: 0,
    available: 0,
    utilizationRate: 0,
    byProject: [],
};

export default function ResourceAllocationReport() {
    const router = useRouter();
    const [data, setData] = useState<ResourceAllocationData>(DEFAULT_DATA);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const payload = await fetchReportDataset<Partial<ResourceAllocationData>>('project-management.resources');
                if (cancelled) return;
                if (payload) {
                    setData({
                        totalResources: Number(payload.totalResources ?? DEFAULT_DATA.totalResources),
                        allocated: Number(payload.allocated ?? DEFAULT_DATA.allocated),
                        available: Number(payload.available ?? DEFAULT_DATA.available),
                        utilizationRate: Number(payload.utilizationRate ?? DEFAULT_DATA.utilizationRate),
                        byProject: Array.isArray(payload.byProject) ? payload.byProject : DEFAULT_DATA.byProject,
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
                    <h1 className="text-xl font-semibold mb-2">Resource Allocation Report</h1>
                    <p className="text-gray-600">Project resource distribution</p>
                </div>
                <Button variant="outline" onClick={() => exportReport('Resource Allocation Report', data)}><Download className="mr-2 h-4 w-4" />Export</Button>
            </div>

            {isLoading && <p className="text-xs text-gray-400 mb-2">Loading latest figures…</p>}
            {loadError && <p className="text-xs text-amber-600 mb-2">Could not load live figures — {loadError}</p>}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                <ClickableKPICard
                    title="Total Resources"
                    value={data.totalResources.toString()}
                    color="blue"
                    onClick={() => router.push('/reports/project-management/resources/role')}
                />
                <ClickableKPICard
                    title="Allocated"
                    value={data.allocated.toString()}
                    color="blue"
                    onClick={() => router.push('/reports/project-management/resources/role?status=Allocated')}
                />
                <ClickableKPICard
                    title="Available"
                    value={data.available.toString()}
                    color="green"
                    onClick={() => router.push('/reports/project-management/resources/role?status=Available')}
                />
                <ClickableKPICard
                    title="Utilization"
                    value={`${data.utilizationRate}%`}
                    color="purple"
                />
            </div>

            <Card>
                <CardHeader><CardTitle>Resource Allocation by Project</CardTitle></CardHeader>
                <CardContent className="p-0">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>Project</th>
                                <th className="text-center">Resources</th>
                                <th className="text-right">Hours Allocated</th>
                                <th className="text-center">Utilization</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(data.byProject ?? []).map((proj) => (
                                <ClickableTableRow
                                    key={proj.id}
                                    onClick={() => router.push(`/project-management/${proj.id}`)}
                                >
                                    <td className="font-medium text-blue-600">{proj.project}</td>
                                    <td className="text-center">{proj.resources}</td>
                                    <td className="text-right">{(proj.hours ?? 0).toLocaleString()} hrs</td>
                                    <td className="text-center">
                                        <div className="flex items-center justify-center gap-2">
                                            <div className="w-16 bg-gray-200 rounded-full h-2">
                                                <div className={`h-2 rounded-full ${proj.utilization >= 90 ? 'bg-green-600' : proj.utilization >= 80 ? 'bg-blue-600' : 'bg-orange-600'}`} style={{ width: `${proj.utilization}%` }} />
                                            </div>
                                            <span className="font-semibold">{proj.utilization}%</span>
                                        </div>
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
