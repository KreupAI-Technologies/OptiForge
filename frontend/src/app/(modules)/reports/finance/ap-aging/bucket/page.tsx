'use client';

import { DataGrid } from '@/components/data-grid';
import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ReportDetailPage } from '@/components/reports/ReportDetailPage';
import { ClickableTableRow } from '@/components/reports/ClickableTableRow';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fetchReportRows } from '@/services/reports-management.service';
import { exportToCsv } from '@/lib/export';
import { currencySign } from '@/lib/currency';

interface BillRow {
    id: string;
    billId: string;
    bucket: string;
    vendor: string;
    date: string;
    dueDate: string;
    amount: number;
    status: string;
}

function AgingBucketContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const bucket = searchParams.get('bucket') || 'All';

    const [bills, setBills] = useState<BillRow[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const rows = await fetchReportRows<Partial<BillRow>>('finance.ap-aging.bucket');
                const mapped: BillRow[] = (Array.isArray(rows) ? rows : []).map((r) => ({
                    id: String(r.id ?? ''),
                    billId: String(r.billId ?? ''),
                    bucket: String(r.bucket ?? ''),
                    vendor: String(r.vendor ?? ''),
                    date: String(r.date ?? ''),
                    dueDate: String(r.dueDate ?? ''),
                    amount: Number(r.amount ?? 0),
                    status: String(r.status ?? ''),
                }));
                if (!cancelled) setBills(bucket === 'All' ? mapped : mapped.filter((r) => r.bucket === bucket));
            } catch (err) {
                if (!cancelled) {
                    setLoadError(err instanceof Error ? err.message : 'Failed to load bills');
                    setBills([]);
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, [bucket]);

    return (
        <ReportDetailPage
            title={`Aging Bucket: ${bucket}`}
            description={`Bills falling into the ${bucket} aging category`}
            onBack={() => router.back()}
            onExport={() => exportToCsv(`ap-aging-${bucket}`, bills)}
        >
            <Card>
                <CardHeader>
                    <CardTitle>Bills in {bucket}</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>Bill #</th>
                                <th>Vendor</th>
                                <th>Bill Date</th>
                                <th>Due Date</th>
                                <th>Status</th>
                                <th className="text-right">Amount</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && (
                                <tr><td colSpan={6} className="text-center text-gray-500">Loading bills…</td></tr>
                            )}
                            {!isLoading && loadError && (
                                <tr><td colSpan={6} className="text-center text-red-600">{loadError}</td></tr>
                            )}
                            {!isLoading && !loadError && bills.length === 0 && (
                                <tr><td colSpan={6} className="text-center text-gray-500">No bills found.</td></tr>
                            )}
                            {!isLoading && !loadError && bills.map((bill) => (
                                <ClickableTableRow
                                    key={bill.id}
                                    onClick={() => router.push(`/procurement/bills/${bill.billId}`)}
                                >
                                    <td className="font-medium text-blue-600">{bill.id}</td>
                                    <td className="text-gray-900">{bill.vendor}</td>
                                    <td className="text-gray-500">{bill.date}</td>
                                    <td className="text-gray-500">{bill.dueDate}</td>
                                    <td>
                                        <span className={`px-1.5 inline-flex text-xs leading-5 font-semibold rounded ${bill.status === 'Overdue' ? 'bg-red-100 text-red-800' : 'bg-green-100 text-green-800'
                                            }`}>
                                            {bill.status}
                                        </span>
                                    </td>
                                    <td className="text-right font-medium">
                                        {currencySign()}{(bill.amount ?? 0).toLocaleString()}
                                    </td>
                                </ClickableTableRow>
                            ))}
                        </tbody>
                    </DataGrid>
                </CardContent>
            </Card>
        </ReportDetailPage>
    );
}

export default function AgingBucketPage() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <AgingBucketContent />
        </Suspense>
    );
}
