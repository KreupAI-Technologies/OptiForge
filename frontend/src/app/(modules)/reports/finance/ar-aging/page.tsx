'use client';

import { DataGrid } from '@/components/data-grid';
import { percentText } from '@/lib/date-text';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Download, Users, Banknote, AlertTriangle } from 'lucide-react';
import { ClickableTableRow } from '@/components/reports/ClickableTableRow';
import { fetchReportDataset } from '@/services/reports-management.service';
import { exportToCsv } from '@/lib/export';
import { compactMoney, currencySign } from '@/lib/currency';

interface ARAgingData {
    totalAR: number;
    overdueAmount: number;
    dso: number;
    collectionRate: number;
    agingBuckets: { bucket: string; amount: number; count: number }[];
    topDebtors: { customer: string; current: number; overdue: number; total: number; days: number }[];
}

const DEFAULT_DATA: ARAgingData = {
    totalAR: 0,
    overdueAmount: 0,
    dso: 0,
    collectionRate: 0,
    agingBuckets: [],
    topDebtors: [],
};

export default function ARAgingReport() {
    const router = useRouter();
    const [data, setData] = useState<ARAgingData>(DEFAULT_DATA);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const payload = await fetchReportDataset<Partial<ARAgingData>>('finance.ar-aging');
                if (cancelled) return;
                if (payload) {
                    setData({
                        totalAR: Number(payload.totalAR ?? DEFAULT_DATA.totalAR),
                        overdueAmount: Number(payload.overdueAmount ?? DEFAULT_DATA.overdueAmount),
                        dso: Number(payload.dso ?? DEFAULT_DATA.dso),
                        collectionRate: Number(payload.collectionRate ?? DEFAULT_DATA.collectionRate),
                        agingBuckets: Array.isArray(payload.agingBuckets) ? payload.agingBuckets : DEFAULT_DATA.agingBuckets,
                        topDebtors: Array.isArray(payload.topDebtors) ? payload.topDebtors : DEFAULT_DATA.topDebtors,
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
                    <h1 className="text-xl font-semibold mb-2">Accounts Receivable Aging Report</h1>
                    <p className="text-gray-600">Customer payment tracking and collection analysis</p>
                </div>
                <Button variant="outline" onClick={() => exportToCsv('ar-aging', data.agingBuckets)} disabled={(data.agingBuckets ?? []).length === 0}><Download className="mr-2 h-4 w-4" />Export</Button>
            </div>

            {isLoading && <p className="text-xs text-gray-400 mb-2">Loading latest figures…</p>}
            {loadError && <p className="text-xs text-amber-600 mb-2">Could not load live figures — {loadError}</p>}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium text-gray-600">Total AR</CardTitle><Banknote className="h-4 w-4 text-blue-600" /></CardHeader><CardContent><div className="text-xl font-semibold text-gray-900">{compactMoney(Number(data.totalAR) || 0)}</div></CardContent></Card>
                <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium text-gray-600">Overdue</CardTitle><AlertTriangle className="h-4 w-4 text-red-600" /></CardHeader><CardContent><div className="text-xl font-semibold text-red-600">{compactMoney(Number(data.overdueAmount) || 0)}</div><p className="text-xs text-gray-500 mt-1">{percentText(data.overdueAmount, data.totalAR, 0)}% of total</p></CardContent></Card>
                <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium text-gray-600">DSO</CardTitle><Users className="h-4 w-4 text-orange-600" /></CardHeader><CardContent><div className="text-xl font-semibold text-orange-600">{data.dso}</div><p className="text-xs text-gray-500 mt-1">Days Sales Outstanding</p></CardContent></Card>
                <Card><CardHeader className="flex flex-row items-center justify-between pb-2"><CardTitle className="text-sm font-medium text-gray-600">Collection Rate</CardTitle><Banknote className="h-4 w-4 text-green-600" /></CardHeader><CardContent><div className="text-xl font-semibold text-green-600">{data.collectionRate}%</div><p className="text-xs text-gray-500 mt-1">Of the last 90 days' invoices</p></CardContent></Card>
            </div>

            <Card className="mb-3">
                <CardHeader><CardTitle>AR Aging Analysis - Click any bucket to drill down</CardTitle></CardHeader>
                <CardContent>
                    <div className="space-y-2">
                        {(data.agingBuckets ?? []).map((bucket, idx) => (
                            <div
                                key={idx}
                                className="cursor-pointer hover:bg-gray-50 p-2 rounded transition-colors"
                                onClick={() => router.push(`/reports/finance/ar-aging/bucket?bucket=${encodeURIComponent(bucket.bucket)}`)}
                            >
                                <div className="flex justify-between mb-2">
                                    <span className="font-medium">{bucket.bucket}</span>
                                    <span className="text-sm">
                                        <span className="font-semibold">{compactMoney(Number(bucket.amount) || 0)}</span>
                                        <span className="text-gray-500 ml-2">({bucket.count} invoices)</span>
                                    </span>
                                </div>
                                <div className="w-full bg-gray-200 rounded-full h-3">
                                    <div className={`h-3 rounded-full ${idx === 0 ? 'bg-green-600' : idx === 1 ? 'bg-blue-600' : idx === 2 ? 'bg-orange-600' : 'bg-red-600'}`} style={{ width: `${(bucket.amount / (data.totalAR || 1)) * 100}%` }} />
                                </div>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader><CardTitle>Top Debtors</CardTitle></CardHeader>
                <CardContent className="p-0">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>Customer</th>
                                <th className="text-right">Current</th>
                                <th className="text-right">Overdue</th>
                                <th className="text-right">Total</th>
                                <th className="text-center">Avg Days</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(data.topDebtors ?? []).map((debtor, idx) => (
                                <ClickableTableRow
                                    key={idx}
                                    onClick={() => router.push(`/reports/finance/ar-aging/bucket?customer=${encodeURIComponent(debtor.customer)}`)}
                                >
                                    <td className="font-medium">{debtor.customer}</td>
                                    <td className="text-right text-green-600">{currencySign()}{(debtor.current ?? 0).toLocaleString()}</td>
                                    <td className="text-right text-red-600">{debtor.overdue > 0 ? `${currencySign()}${(debtor.overdue ?? 0).toLocaleString()}` : '-'}</td>
                                    <td className="text-right font-semibold">{currencySign()}{(debtor.total ?? 0).toLocaleString()}</td>
                                    <td className="text-center">
                                        <span className={`font-semibold ${debtor.days > 90 ? 'text-red-600' : debtor.days > 60 ? 'text-orange-600' : 'text-green-600'}`}>
                                            {debtor.days} days
                                        </span>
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
