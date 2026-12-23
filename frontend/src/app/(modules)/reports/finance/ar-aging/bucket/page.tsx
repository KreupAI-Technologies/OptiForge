'use client';

import { DataGrid } from '@/components/data-grid';
import React, { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ReportDetailPage } from '@/components/reports/ReportDetailPage';
import { exportToCsv } from '@/lib/export';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ClickableTableRow } from '@/components/reports/ClickableTableRow';
import { Badge } from '@/components/ui/badge';
import { fetchReportRows } from '@/services/reports-management.service';

import { Suspense } from 'react';

interface InvoiceRow {
    id: string;
    customer: string;
    invoiceDate: string;
    dueDate: string;
    amount: number;
    age: number;
    status: string;
}

function ARAgingBucketDetailContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const bucket = searchParams.get('bucket') || '0-30';

    const [invoicesData, setInvoicesData] = useState<InvoiceRow[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const rows = await fetchReportRows<Partial<InvoiceRow>>('finance.ar-aging.bucket');
                const mapped: InvoiceRow[] = (Array.isArray(rows) ? rows : []).map((r) => ({
                    id: String(r.id ?? ''),
                    customer: String(r.customer ?? ''),
                    invoiceDate: String(r.invoiceDate ?? ''),
                    dueDate: String(r.dueDate ?? ''),
                    amount: Number(r.amount ?? 0),
                    age: Number(r.age ?? 0),
                    status: String(r.status ?? ''),
                }));
                if (!cancelled) setInvoicesData(mapped);
            } catch (err) {
                if (!cancelled) {
                    setLoadError(err instanceof Error ? err.message : 'Failed to load invoices');
                    setInvoicesData([]);
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, []);

    const handleInvoiceClick = (invoiceId: string) => {
        router.push(`/sales/invoices/${invoiceId}`);
    };

    return (
        <ReportDetailPage
            title={`AR Aging: ${bucket} Days`}
            description="Invoices in this aging bucket"
            breadcrumbs={[
                { label: 'Reports', href: '/reports' },
                { label: 'Finance', href: '/reports' },
                { label: 'AR Aging', href: '/reports/finance/ar-aging' },
                { label: `${bucket} Days` },
            ]}
            onBack={() => router.back()}
            onExport={() => exportToCsv('ar-aging-bucket', invoicesData as unknown as Record<string, unknown>[])}
        >
            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <Card>
                    <CardContent className="pt-3">
                        <p className="text-sm text-gray-600">Total Amount</p>
                        <p className="text-xl font-semibold text-blue-600">₹{(invoicesData.reduce((s, i) => s + (Number(i.amount) || 0), 0) / 100000).toFixed(2)}L</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-3">
                        <p className="text-sm text-gray-600">Invoices</p>
                        <p className="text-xl font-semibold">{invoicesData.length}</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-3">
                        <p className="text-sm text-gray-600">Avg Age</p>
                        <p className="text-xl font-semibold text-orange-600">{invoicesData.length ? Math.round(invoicesData.reduce((s, i) => s + (Number(i.age) || 0), 0) / (invoicesData.length || 1)) : 0} days</p>
                    </CardContent>
                </Card>
                <Card>
                    <CardContent className="pt-3">
                        <p className="text-sm text-gray-600">Customers</p>
                        <p className="text-xl font-semibold">{new Set(invoicesData.map((i) => i.customer)).size}</p>
                    </CardContent>
                </Card>
            </div>

            {/* Invoices Table */}
            <Card>
                <CardHeader>
                    <CardTitle>Outstanding Invoices</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>Invoice</th>
                                <th>Customer</th>
                                <th>Invoice Date</th>
                                <th>Due Date</th>
                                <th className="text-center">Age</th>
                                <th className="text-right">Amount</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && (
                                <tr><td colSpan={6} className="text-center text-gray-500">Loading invoices…</td></tr>
                            )}
                            {!isLoading && loadError && (
                                <tr><td colSpan={6} className="text-center text-red-600">{loadError}</td></tr>
                            )}
                            {!isLoading && !loadError && invoicesData.length === 0 && (
                                <tr><td colSpan={6} className="text-center text-gray-500">No invoices in this bucket.</td></tr>
                            )}
                            {!isLoading && !loadError && invoicesData.map((item) => (
                                <ClickableTableRow
                                    key={item.id}
                                    onClick={() => handleInvoiceClick(item.id)}
                                >
                                    <td className="font-medium text-blue-600">{item.id}</td>
                                    <td>{item.customer}</td>
                                    <td>{item.invoiceDate}</td>
                                    <td>{item.dueDate}</td>
                                    <td className="text-center">
                                        <Badge variant="outline">{item.age} days</Badge>
                                    </td>
                                    <td className="text-right font-semibold">
                                        ₹{((Number(item.amount) || 0) / 1000).toFixed(0)}K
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

export default function ARAgingBucketDetail() {
    return (
        <Suspense fallback={<div>Loading aging bucket...</div>}>
            <ARAgingBucketDetailContent />
        </Suspense>
    );
}
