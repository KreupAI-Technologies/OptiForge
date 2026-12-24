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

interface WarrantyData {
    totalClaims: number;
    approved: number;
    rejected: number;
    pending: number;
    claimValue: number;
    byProduct: { id: string; product: string; claims: number; approved: number; value: number }[];
}

const DEFAULT_DATA: WarrantyData = {
    totalClaims: 0,
    approved: 0,
    rejected: 0,
    pending: 0,
    claimValue: 0,
    byProduct: [],
};

export default function WarrantyClaimsReport() {
    const router = useRouter();
    const [data, setData] = useState<WarrantyData>(DEFAULT_DATA);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const payload = await fetchReportDataset<Partial<WarrantyData>>('after-sales.warranty');
                if (cancelled) return;
                if (payload) {
                    setData({
                        totalClaims: Number(payload.totalClaims ?? DEFAULT_DATA.totalClaims),
                        approved: Number(payload.approved ?? DEFAULT_DATA.approved),
                        rejected: Number(payload.rejected ?? DEFAULT_DATA.rejected),
                        pending: Number(payload.pending ?? DEFAULT_DATA.pending),
                        claimValue: Number(payload.claimValue ?? DEFAULT_DATA.claimValue),
                        byProduct: Array.isArray(payload.byProduct) ? payload.byProduct : DEFAULT_DATA.byProduct,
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
                    <h1 className="text-xl font-semibold mb-2">Warranty Claims Report</h1>
                    <p className="text-gray-600">Product warranty tracking</p>
                </div>
                <Button variant="outline" onClick={() => exportReport('Warranty Claims Report', data)}><Download className="mr-2 h-4 w-4" />Export</Button>
            </div>

            {isLoading && <p className="text-xs text-gray-400 mb-2">Loading latest figures…</p>}
            {loadError && <p className="text-xs text-amber-600 mb-2">Could not load live figures — {loadError}</p>}

            <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
                <ClickableKPICard
                    title="Total Claims"
                    value={data.totalClaims.toString()}
                    color="blue"
                    onClick={() => router.push('/reports/after-sales/warranty/product')}
                />
                <ClickableKPICard
                    title="Approved"
                    value={data.approved.toString()}
                    color="green"
                    onClick={() => router.push('/reports/after-sales/warranty/product?status=Approved')}
                />
                <ClickableKPICard
                    title="Rejected"
                    value={data.rejected.toString()}
                    color="red"
                    onClick={() => router.push('/reports/after-sales/warranty/product?status=Rejected')}
                />
                <ClickableKPICard
                    title="Pending"
                    value={data.pending.toString()}
                    color="orange"
                    onClick={() => router.push('/reports/after-sales/warranty/product?status=Pending')}
                />
                <ClickableKPICard
                    title="Claim Value"
                    value={`${compactMoney(Number(data.claimValue) || 0)}`}
                    color="purple"
                />
            </div>

            <Card>
                <CardHeader><CardTitle>Claims by Product</CardTitle></CardHeader>
                <CardContent className="p-0">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>Product</th>
                                <th className="text-center">Total Claims</th>
                                <th className="text-center">Approved</th>
                                <th className="text-right">Claim Value</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(data.byProduct ?? []).map((prod) => (
                                <ClickableTableRow
                                    key={prod.id}
                                    onClick={() => router.push(`/after-sales-service/warranties`)}
                                >
                                    <td className="font-medium text-blue-600">{prod.product}</td>
                                    <td className="text-center"><Badge variant="outline">{prod.claims}</Badge></td>
                                    <td className="text-center text-green-600 font-semibold">{prod.approved}</td>
                                    <td className="text-right font-semibold">{compactMoney(Number(prod.value) || 0)}</td>
                                </ClickableTableRow>
                            ))}
                        </tbody>
                    </DataGrid>
                </CardContent>
            </Card>
        </div>
    );
}
