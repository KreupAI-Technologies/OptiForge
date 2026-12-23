'use client';

import { DataGrid } from '@/components/data-grid';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download, Truck, Users, DollarSign } from 'lucide-react';
import { ClickableKPICard } from '@/components/reports/ClickableKPICard';
import { ClickableTableRow } from '@/components/reports/ClickableTableRow';
import { fetchReportDataset } from '@/services/reports-management.service';
import { exportReport } from '@/lib/report-export';

interface FleetData {
    totalVehicles: number;
    avgUtilization: number;
    totalMileage: number;
    maintenanceCost: number;
    vehicles: { id: string; vehicle: string; type: string; utilization: number; mileage: number; fuel: number; status: string }[];
}

const DEFAULT_DATA: FleetData = {
    totalVehicles: 0,
    avgUtilization: 0,
    totalMileage: 0,
    maintenanceCost: 0,
    vehicles: [],
};

export default function FleetUtilizationReport() {
    const router = useRouter();
    const [data, setData] = useState<FleetData>(DEFAULT_DATA);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const payload = await fetchReportDataset<Partial<FleetData>>('logistics.fleet');
                if (cancelled) return;
                if (payload) {
                    setData({
                        totalVehicles: Number(payload.totalVehicles ?? DEFAULT_DATA.totalVehicles),
                        avgUtilization: Number(payload.avgUtilization ?? DEFAULT_DATA.avgUtilization),
                        totalMileage: Number(payload.totalMileage ?? DEFAULT_DATA.totalMileage),
                        maintenanceCost: Number(payload.maintenanceCost ?? DEFAULT_DATA.maintenanceCost),
                        vehicles: Array.isArray(payload.vehicles) ? payload.vehicles : DEFAULT_DATA.vehicles,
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
                    <h1 className="text-xl font-semibold mb-2">Fleet Utilization Report</h1>
                    <p className="text-gray-600">Vehicle fleet performance tracking</p>
                </div>
                <Button variant="outline" onClick={() => exportReport('Fleet Utilization Report', data)}><Download className="mr-2 h-4 w-4" />Export</Button>
            </div>

            {isLoading && <p className="text-xs text-gray-400 mb-2">Loading latest figures…</p>}
            {loadError && <p className="text-xs text-amber-600 mb-2">Could not load live figures — {loadError}</p>}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                <ClickableKPICard
                    title="Total Vehicles"
                    value={data.totalVehicles.toString()}
                    color="blue"
                    onClick={() => router.push('/reports/logistics/fleet/status?status=All')}
                />
                <ClickableKPICard
                    title="Avg Utilization"
                    value={`${data.avgUtilization}%`}
                    color={data.avgUtilization >= 75 ? 'green' : 'orange'}
                />
                <ClickableKPICard
                    title="Total Mileage"
                    value={(data.totalMileage ?? 0).toLocaleString()}
                    color="blue"
                />
                <ClickableKPICard
                    title="Maintenance Cost"
                    value={`$${((Number(data.maintenanceCost) || 0) / 1000).toFixed(0)}K`}
                    color="orange"
                    onClick={() => router.push('/reports/logistics/fleet/status?status=Maintenance')}
                />
            </div>

            <Card>
                <CardHeader><CardTitle>Fleet Performance</CardTitle></CardHeader>
                <CardContent className="p-0">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>Vehicle</th>
                                <th>Type</th>
                                <th className="text-center">Utilization</th>
                                <th className="text-right">Mileage</th>
                                <th className="text-right">Fuel Cost</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(data.vehicles ?? []).map((vehicle) => (
                                <ClickableTableRow
                                    key={vehicle.id}
                                    onClick={() => router.push(`/logistics/vehicle-master`)}
                                >
                                    <td className="font-medium text-blue-600">{vehicle.vehicle}</td>
                                    <td>{vehicle.type}</td>
                                    <td className="text-center">
                                        <div className="flex items-center justify-center gap-2">
                                            <div className="w-16 bg-gray-200 rounded-full h-2">
                                                <div className={`h-2 rounded-full ${vehicle.utilization >= 80 ? 'bg-green-600' : 'bg-orange-600'}`} style={{ width: `${vehicle.utilization}%` }} />
                                            </div>
                                            <span className="font-semibold">{vehicle.utilization}%</span>
                                        </div>
                                    </td>
                                    <td className="text-right">{(vehicle.mileage ?? 0).toLocaleString()}</td>
                                    <td className="text-right font-semibold">${vehicle.fuel}</td>
                                </ClickableTableRow>
                            ))}
                        </tbody>
                    </DataGrid>
                </CardContent>
            </Card>
        </div>
    );
}
