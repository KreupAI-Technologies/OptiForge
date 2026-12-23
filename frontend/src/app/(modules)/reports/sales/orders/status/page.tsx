'use client';

import { DataGrid } from '@/components/data-grid';
import React, { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { ReportDetailPage } from '@/components/reports/ReportDetailPage';
import { ClickableTableRow } from '@/components/reports/ClickableTableRow';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { fetchReportRows } from '@/services/reports-management.service';

interface OrderRow {
    id: string;
    number: string;
    date: string;
    customer: string;
    value: number;
    status: string;
}

function OrdersStatusContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const status = searchParams.get('status') || 'All';

    const [orders, setOrders] = useState<OrderRow[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const rows = await fetchReportRows<Partial<OrderRow>>('sales.orders.status');
                const mapped: OrderRow[] = (Array.isArray(rows) ? rows : []).map((r) => ({
                    id: String(r.id ?? ''),
                    number: String(r.number ?? r.id ?? ''),
                    date: String(r.date ?? ''),
                    customer: String(r.customer ?? ''),
                    value: Number(r.value ?? 0),
                    status: String(r.status ?? ''),
                }));
                if (!cancelled) setOrders(mapped);
            } catch (err) {
                if (!cancelled) {
                    setLoadError(err instanceof Error ? err.message : 'Failed to load orders');
                    setOrders([]);
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, []);

    const filteredOrders = status === 'All'
        ? orders
        : orders.filter(o => {
            if (status === 'Pending') return o.status === 'Pending' || o.status === 'Processing';
            return o.status === status;
        });

    return (
        <ReportDetailPage
            title={`Orders: ${status}`}
            description={`List of orders with status: ${status}`}
            breadcrumbs={[
                { label: 'Reports', href: '/reports' },
                { label: 'Sales', href: '/reports' },
                { label: 'Order Fulfillment', href: '/reports/sales/orders' },
                { label: status }
            ]}
        >
            <Card>
                <CardHeader>
                    <CardTitle>Order List</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>Order ID</th>
                                <th>Date</th>
                                <th>Customer</th>
                                <th className="text-right">Value</th>
                                <th>Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading && (
                                <tr><td colSpan={5} className="text-center text-gray-500">Loading orders…</td></tr>
                            )}
                            {!isLoading && loadError && (
                                <tr><td colSpan={5} className="text-center text-red-600">{loadError}</td></tr>
                            )}
                            {!isLoading && !loadError && filteredOrders.length === 0 && (
                                <tr><td colSpan={5} className="text-center text-gray-500">No orders found.</td></tr>
                            )}
                            {!isLoading && !loadError && filteredOrders.map((order) => (
                                <ClickableTableRow
                                    key={order.id}
                                    onClick={() => router.push(`/sales/orders/${order.id}`)}
                                >
                                    <td className="font-medium text-blue-600">{order.number}</td>
                                    <td className="text-gray-500">{order.date}</td>
                                    <td className="text-gray-900">{order.customer}</td>
                                    <td className="text-right font-medium">₹{((Number(order.value) || 0) / 1000).toFixed(0)}K</td>
                                    <td>
                                        <span className={`px-1.5 inline-flex text-xs leading-5 font-semibold rounded ${order.status === 'Delivered' ? 'bg-green-100 text-green-800' :
                                                order.status === 'Processing' || order.status === 'Pending' ? 'bg-orange-100 text-orange-800' :
                                                    'bg-blue-100 text-blue-800'
                                            }`}>
                                            {order.status}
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

export default function OrdersStatusPage() {
    return (
        <Suspense fallback={<div>Loading...</div>}>
            <OrdersStatusContent />
        </Suspense>
    );
}
