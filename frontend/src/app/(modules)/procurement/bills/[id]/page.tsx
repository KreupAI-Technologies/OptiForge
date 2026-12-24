'use client';

import { DataGrid } from '@/components/data-grid';
import React, { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft, Download, Calendar, Banknote } from 'lucide-react';
import { procurementPurchaseInvoiceService } from '@/services/procurement-purchase-invoice.service';
import { printCurrentView } from '@/lib/export';
import { currencySign } from '@/lib/currency';

interface BillItem {
    description: string;
    quantity: number;
    rate: number;
    amount: number; currency?: string;
}

interface Bill {
    id: string;
    number: string;
    vendor: { name: string; id: string; address: string };
    date: string;
    dueDate: string;
    status: string;
    items: BillItem[];
    subtotal: number;
    tax: number;
    total: number;
    balanceDue: number; currency?: string;
}

export default function PurchaseBillDetailPage() {
    const params = useParams();
    const router = useRouter();
    const billId = params.id as string;

    const [bill, setBill] = useState<Bill | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [notFound, setNotFound] = useState(false);
    const [reloadKey, setReloadKey] = useState(0);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            setIsLoading(true);
            setLoadError(null);
            setNotFound(false);
            try {
                const raw = await procurementPurchaseInvoiceService.getInvoiceById(billId);
                if (cancelled) return;
                if (!raw || !raw.id) {
                    setNotFound(true);
                    return;
                }
                const items: BillItem[] = Array.isArray(raw.items)
                    ? (raw.items ?? []).map((it: any) => ({
                        description: it.itemName ?? it.description ?? '',
                        quantity: Number(it.invoicedQuantity ?? it.quantity ?? 0),
                        rate: Number(it.netUnitPrice ?? it.unitPrice ?? it.rate ?? 0),
                        amount: Number(it.lineTotal ?? it.totalAmount ?? it.amount ?? 0), currency: it.currency ?? raw.currency,
                    }))
                    : [];
                const total = Number(raw.totalAmount ?? raw.total ?? 0);
                setBill({
                    id: raw.id ?? billId,
                    number: raw.internalInvoiceNumber ?? raw.vendorInvoiceNumber ?? billId,
                    vendor: {
                        name: raw.vendorName ?? '',
                        id: raw.vendorId ?? '',
                        address: raw.vendorAddress ?? '',
                    },
                    date: (raw.invoiceDate ?? raw.date ?? '')?.toString().slice(0, 10),
                    dueDate: (raw.dueDate ?? '')?.toString().slice(0, 10),
                    status: raw.status ?? '',
                    items,
                    subtotal: Number(raw.subtotal ?? 0),
                    tax: Number(raw.totalTaxAmount ?? raw.taxAmount ?? 0),
                    total,
                    balanceDue: Number(raw.balanceAmount ?? total), currency: raw.currency,
                });
            } catch (err) {
                if (!cancelled) setLoadError(err instanceof Error ? err.message : 'Failed to load bill');
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };
        load();
        return () => { cancelled = true; };
    }, [billId, reloadKey]);

    if (isLoading) {
        return (
            <div className="w-full p-3">
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-700">Loading bill...</div>
            </div>
        );
    }

    if (loadError) {
        return (
            <div className="w-full p-3">
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-sm text-red-700 flex items-center justify-between">
                    <span>{loadError}</span>
                    <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => setReloadKey((k) => k + 1)}
                        className="ml-3"
                    >
                        Retry
                    </Button>
                </div>
            </div>
        );
    }

    if (notFound || !bill) {
        return (
            <div className="w-full p-3">
                <Button variant="ghost" onClick={() => router.back()} className="mb-2">
                    <ArrowLeft className="mr-2 h-4 w-4" />
                    Back
                </Button>
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm text-yellow-700">Bill not found.</div>
            </div>
        );
    }

    return (
        <div className="p-3">
            {/* Header */}
            <div className="flex items-center justify-between mb-2">
                <div>
                    <Button
                        variant="ghost"
                        onClick={() => router.back()}
                        className="mb-2"
                    >
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back
                    </Button>
                    <div className="flex items-center gap-3">
                        <h1 className="text-xl font-semibold">Bill {bill.number}</h1>
                        <Badge className="bg-orange-600">{bill.status}</Badge>
                    </div>
                    <p className="text-gray-600 mt-1">
                        Vendor: {bill.vendor.name} | Date: {bill.date}
                    </p>
                </div>

                <div className="flex gap-2">
                    {['Posted', 'Partially Paid', 'Overdue'].includes(bill.status) && bill.balanceDue > 0 && (
                        <Button
                            onClick={() =>
                                router.push(
                                    `/finance/payments/add?type=made&vendorId=${encodeURIComponent(bill.vendor.id)}&invoiceId=${encodeURIComponent(bill.id)}`,
                                )
                            }
                        >
                            <Banknote className="mr-2 h-4 w-4" />
                            Record Payment
                        </Button>
                    )}
                    <Button variant="outline" onClick={() => printCurrentView()}>
                        <Download className="mr-2 h-4 w-4" />
                        Print / PDF
                    </Button>
                </div>
            </div>

            {/* Bill Content */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
                <div className="lg:col-span-2">
                    <Card>
                        <CardHeader>
                            <CardTitle>Bill Details</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="mb-2 pb-3 border-b">
                                <h3 className="font-semibold mb-2">Vendor Details:</h3>
                                <p className="font-medium">{bill.vendor.name}</p>
                                <p className="text-sm text-gray-600">{bill.vendor.address}</p>
                            </div>

                            <DataGrid className="mb-3">
                                <thead>
                                    <tr>
                                        <th>Description</th>
                                        <th className="text-center">Qty</th>
                                        <th className="text-right">Rate</th>
                                        <th className="text-right">Amount</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(bill.items ?? []).map((item, idx) => (
                                        <tr key={idx}>
                                            <td>{item.description}</td>
                                            <td className="text-center">{item.quantity}</td>
                                            <td className="text-right">{currencySign(item.currency)}{(item.rate ?? 0).toLocaleString()}</td>
                                            <td className="text-right font-semibold">{currencySign(item.currency)}{(item.amount ?? 0).toLocaleString()}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </DataGrid>

                            <div className="flex justify-end">
                                <div className="w-64">
                                    <div className="flex justify-between py-2">
                                        <span className="text-gray-600">Subtotal:</span>
                                        <span className="font-semibold">{currencySign(bill.currency)}{(bill.subtotal ?? 0).toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between py-2">
                                        <span className="text-gray-600">Tax:</span>
                                        <span className="font-semibold">{currencySign(bill.currency)}{(bill.tax ?? 0).toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between py-2 border-t-2 border-gray-300">
                                        <span className="text-base font-semibold">Total:</span>
                                        <span className="text-base font-semibold text-blue-600">{currencySign(bill.currency)}{(bill.total ?? 0).toLocaleString()}</span>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                <div className="space-y-2">
                    <Card>
                        <CardHeader>
                            <CardTitle>Payment Status</CardTitle>
                        </CardHeader>
                        <CardContent>
                            <div className="text-center py-3">
                                <p className="text-sm text-gray-600 mb-1">Balance Due</p>
                                <p className="text-xl font-semibold text-red-600">{currencySign(bill.currency)}{(bill.balanceDue ?? 0).toLocaleString()}</p>
                                <div className="flex items-center justify-center gap-2 mt-3 text-sm text-orange-600">
                                    <Calendar className="w-4 h-4" />
                                    Due by {bill.dueDate}
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}
