'use client';

import { DataGrid } from '@/components/data-grid';
import { percentText } from '@/lib/date-text';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Download } from 'lucide-react';
import { fetchReportDataset } from '@/services/reports-management.service';
import { exportReport } from '@/lib/report-export';
import { compactMoney, currencySign } from '@/lib/currency';

interface StockAgingData {
    totalValue: number;
    slowMoving: number;
    obsolete: number;
    agingBuckets: { bucket: string; value: number; count: number }[];
    slowMovingItems: { item: string; qty: number; value: number; age: number; id: string }[];
}

const DEFAULT_DATA: StockAgingData = {
    totalValue: 0,
    slowMoving: 0,
    obsolete: 0,
    agingBuckets: [],
    slowMovingItems: [],
};

export default function StockAgingReport() {
    const router = useRouter();
    const [data, setData] = useState<StockAgingData>(DEFAULT_DATA);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const payload = await fetchReportDataset<Partial<StockAgingData>>('inventory.aging');
                if (cancelled) return;
                if (payload) {
                    setData({
                        totalValue: Number(payload.totalValue ?? DEFAULT_DATA.totalValue),
                        slowMoving: Number(payload.slowMoving ?? DEFAULT_DATA.slowMoving),
                        obsolete: Number(payload.obsolete ?? DEFAULT_DATA.obsolete),
                        agingBuckets: Array.isArray(payload.agingBuckets) ? payload.agingBuckets : DEFAULT_DATA.agingBuckets,
                        slowMovingItems: Array.isArray(payload.slowMovingItems) ? payload.slowMovingItems : DEFAULT_DATA.slowMovingItems,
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
                    <h1 className="text-xl font-semibold mb-2">Stock Aging Report</h1>
                    <p className="text-gray-600">Slow-moving and obsolete inventory analysis</p>
                </div>
                <Button variant="outline" onClick={() => exportReport('Stock Aging Report', data)}><Download className="mr-2 h-4 w-4" />Export</Button>
            </div>

            {isLoading && <p className="text-xs text-gray-400 mb-2">Loading latest figures…</p>}
            {loadError && <p className="text-xs text-amber-600 mb-2">Could not load live figures — {loadError}</p>}

            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                <Card><CardContent className="pt-3"><p className="text-sm text-gray-600">Total Stock Value</p><p className="text-xl font-semibold text-gray-900">{compactMoney(Number(data.totalValue) || 0)}</p></CardContent></Card>
                <Card><CardContent className="pt-3"><p className="text-sm text-gray-600">Slow-Moving</p><p className="text-xl font-semibold text-orange-600">{compactMoney(Number(data.slowMoving) || 0)}</p><p className="text-xs text-gray-500 mt-1">{percentText(data.slowMoving, data.totalValue, 0)}% of total</p></CardContent></Card>
                <Card><CardContent className="pt-3"><p className="text-sm text-gray-600">Obsolete</p><p className="text-xl font-semibold text-red-600">{compactMoney(Number(data.obsolete) || 0)}</p><p className="text-xs text-gray-500 mt-1">{percentText(data.obsolete, data.totalValue, 0)}% of total</p></CardContent></Card>
                <Card><CardContent className="pt-3"><p className="text-sm text-gray-600">Items at Risk</p><p className="text-xl font-semibold text-gray-900">{data.slowMovingItems.length}</p><p className="text-xs text-gray-500 mt-1">Slow-moving or obsolete</p></CardContent></Card>
            </div>

            <Card className="mb-3">
                <CardHeader><CardTitle>Inventory Aging Analysis - Click buckets to drill down</CardTitle></CardHeader>
                <CardContent>
                    <div className="space-y-2">
                        {(data.agingBuckets ?? []).map((bucket, idx) => (
                            <div
                                key={idx}
                                className="cursor-pointer hover:bg-gray-50 p-2 rounded transition-colors"
                                onClick={() => router.push(`/reports/inventory/aging/bucket?bucket=${encodeURIComponent(bucket.bucket)}`)}
                            >
                                <div className="flex justify-between mb-2">
                                    <span className="font-medium">{bucket.bucket}</span>
                                    <span className="text-sm"><span className="font-semibold">{compactMoney(Number(bucket.value) || 0)}</span><span className="text-gray-500 ml-2">({bucket.count} items)</span></span>
                                </div>
                                <div className="w-full bg-gray-200 rounded-full h-3">
                                    <div className={`h-3 rounded-full ${idx === 0 ? 'bg-green-600' : idx === 1 ? 'bg-blue-600' : idx === 2 ? 'bg-orange-600' : idx === 3 ? 'bg-red-500' : 'bg-red-700'}`} style={{ width: `${(bucket.value / (data.totalValue || 1)) * 100}%` }} />
                                </div>
                            </div>
                        ))}
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardHeader><CardTitle>Slow-Moving / Obsolete Items</CardTitle></CardHeader>
                <CardContent className="p-0">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>Item</th>
                                <th className="text-right">Quantity</th>
                                <th className="text-right">Value</th>
                                <th className="text-center">Age (Days)</th>
                                <th className="text-center">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {(data.slowMovingItems ?? []).map((item, idx) => (
                                <tr
                                    key={idx}
                                    className="cursor-pointer"
                                    onClick={() => router.push(`/inventory/items/${item.id}`)}
                                >
                                    <td className="font-medium text-blue-600">{item.item}</td>
                                    <td className="text-right">{item.qty}</td>
                                    <td className="text-right font-semibold">{currencySign()}{(item.value ?? 0).toLocaleString()}</td>
                                    <td className="text-center font-semibold">{item.age}</td>
                                    <td className="text-center">
                                        <Badge className={item.age > 365 ? 'bg-red-100 text-red-800' : item.age > 180 ? 'bg-orange-100 text-orange-800' : 'bg-yellow-100 text-yellow-800'}>
                                            {item.age > 365 ? 'Obsolete' : item.age > 180 ? 'Slow-Moving' : 'At Risk'}
                                        </Badge>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </DataGrid>
                </CardContent>
            </Card>
        </div>
    );
}
