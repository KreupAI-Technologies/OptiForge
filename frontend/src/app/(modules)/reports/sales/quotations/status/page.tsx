'use client';

import { DataGrid } from '@/components/data-grid';
import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ReportDetailPage } from '@/components/reports/ReportDetailPage';
import { ClickableTableRow } from '@/components/reports/ClickableTableRow';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fetchReportRows } from '@/services/reports-management.service';

interface QuotationRow {
    id: string;
    number: string;
    date: string;
    customer: string;
    value: number;
    status: string;
}

function QuotationsStatusContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const status = searchParams.get('status') || 'All';

    const [quotations, setQuotations] = useState<QuotationRow[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const rows = await fetchReportRows<Partial<QuotationRow>>('sales.quotations.status');
                const mapped: QuotationRow[] = (Array.isArray(rows) ? rows : []).map((r) => ({
                    id: String(r.id ?? ''),
                    number: String(r.number ?? r.id ?? ''),
                    date: String(r.date ?? ''),
                    customer: String(r.customer ?? ''),
                    value: Number(r.value ?? 0),
                    status: String(r.status ?? ''),
                }));
                if (!cancelled) setQuotations(mapped);
            } catch (err) {
                if (!cancelled) {
                    setLoadError(err instanceof Error ? err.message : 'Failed to load quotations');
                    setQuotations([]);
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, []);

    const filteredQuotations = status === 'All'
        ? quotations
        : quotations.filter(q => q.status === status);

    return (
        <ReportDetailPage
            title={`Quotations: ${status}`}
            description={`List of quotations with status: ${status}`}
            breadcrumbs={[
                { label: 'Reports', href: '/reports' },
                { label: 'Sales', href: '/reports' },
                { label: 'Quotation Analysis', href: '/reports/sales/quotations' },
                { label: status }
            ]}
        >
            <Card>
                <CardHeader>
                    <CardTitle>Quotation List</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>Quote ID</th>
                                <th>Date</th>
                                <th>Customer</th>
                                <th className="text-right">Value</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && (
                                <tr><td colSpan={5} className="text-center text-gray-500">Loading quotations…</td></tr>
                            )}
                            {!isLoading && loadError && (
                                <tr><td colSpan={5} className="text-center text-red-600">{loadError}</td></tr>
                            )}
                            {!isLoading && !loadError && filteredQuotations.length === 0 && (
                                <tr><td colSpan={5} className="text-center text-gray-500">No quotations found.</td></tr>
                            )}
                            {!isLoading && !loadError && filteredQuotations.map((quote) => (
                                <ClickableTableRow
                                    key={quote.id}
                                    onClick={() => router.push(`/sales/quotations/${quote.id}`)}
                                >
                                    <td className="font-medium text-blue-600">{quote.number}</td>
                                    <td className="text-gray-500">{quote.date}</td>
                                    <td className="text-gray-900">{quote.customer}</td>
                                    <td className="text-right font-medium">₹{((Number(quote.value) || 0) / 1000).toFixed(0)}K</td>
                                    <td>
                                        <span className={`px-1.5 inline-flex text-xs leading-5 font-semibold rounded ${quote.status === 'Accepted' ? 'bg-green-100 text-green-800' :
                                                quote.status === 'Sent' ? 'bg-blue-100 text-blue-800' :
                                                    'bg-red-100 text-red-800'
                                            }`}>
                                            {quote.status}
                                        </span>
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

export default function QuotationsStatusPage() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <QuotationsStatusContent />
        </Suspense>
    );
}
