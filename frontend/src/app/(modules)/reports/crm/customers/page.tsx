'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
    Download,
    UserPlus,
    Users,
    TrendingDown,
    ArrowUpRight,
    Calendar,
    Banknote
} from 'lucide-react';
import { fetchReportDataset } from '@/services/reports-management.service';
import { exportReport } from '@/lib/report-export';
import { compactMoney, currencySign } from '@/lib/currency';

interface CustomerGrowthData {
    totalCustomers: number;
    newCustomers: number;
    churnRate: number;
    ltv: number;
    retentionRate: number;
    growthRate: number;
}

const DEFAULT_DATA: CustomerGrowthData = {
    totalCustomers: 0,
    newCustomers: 0,
    churnRate: 0,
    ltv: 0,
    retentionRate: 0,
    growthRate: 0
};

export default function CustomerGrowthReport() {
    const router = useRouter();
    const [data, setData] = useState<CustomerGrowthData>(DEFAULT_DATA);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const payload = await fetchReportDataset<Partial<CustomerGrowthData>>('crm.customers');
                if (cancelled) return;
                if (payload) {
                    setData({
                        totalCustomers: Number(payload.totalCustomers ?? DEFAULT_DATA.totalCustomers),
                        newCustomers: Number(payload.newCustomers ?? DEFAULT_DATA.newCustomers),
                        churnRate: Number(payload.churnRate ?? DEFAULT_DATA.churnRate),
                        ltv: Number(payload.ltv ?? DEFAULT_DATA.ltv),
                        retentionRate: Number(payload.retentionRate ?? DEFAULT_DATA.retentionRate),
                        growthRate: Number(payload.growthRate ?? DEFAULT_DATA.growthRate),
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
        <div className="h-[calc(100vh-64px)] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-3 py-2 bg-white border-b border-gray-200 flex-shrink-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                        <div>
                            <h1 className="text-xl font-semibold text-gray-900 leading-none">Customer Growth</h1>
                            <p className="text-gray-500 text-xs font-semibold mt-1">
                                Track acquisition, retention, and lifetime value
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <span className="inline-flex items-center rounded-md border border-gray-200 px-3 py-2 font-semibold text-xs capitalize"><Calendar className="mr-2 h-4 w-4" /> New = last 90 days</span>
                        <Button className="text-xs capitalize" onClick={() => exportReport('Customer Growth', data)}>
                            <Download className="mr-2 h-4 w-4" /> Export Report
                        </Button>
                    </div>
                </div>
            </div>

            {/* Main Content */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {isLoading && <p className="text-xs text-gray-400 mb-2">Loading latest figures…</p>}
                {loadError && <p className="text-xs text-amber-600 mb-2">Could not load live figures — {loadError}</p>}
                {/* KPI Cards */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    <Card
                        className="cursor-pointer border border-gray-200"
                        onClick={() => router.push('/reports/crm/customers/acquisition')}
                    >
                        <CardContent className="p-3">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-xs font-semibold text-gray-400">Total Customers</p>
                                    <p className="text-xl font-semibold text-gray-900 mt-1 italic">{(data.totalCustomers ?? 0).toLocaleString()}</p>
                                </div>
                                <div className="flex-shrink-0 text-gray-400">
                                    <Users className="h-4 w-4" />
                                </div>
                            </div>
                            <p className="mt-3 text-xs font-semibold text-gray-400">{data.retentionRate}% retained</p>
                        </CardContent>
                    </Card>

                    <Card
                        className="cursor-pointer border border-gray-200"
                        onClick={() => router.push('/reports/crm/customers/acquisition')}
                    >
                        <CardContent className="p-3">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-xs font-semibold text-gray-400">New Acquisition</p>
                                    <p className="text-xl font-semibold text-gray-900 mt-1 italic">{data.newCustomers}</p>
                                </div>
                                <div className="flex-shrink-0 text-gray-400">
                                    <UserPlus className="h-4 w-4" />
                                </div>
                            </div>
                            <p className="mt-3 text-xs font-semibold text-gray-400">Last 90 days</p>
                        </CardContent>
                    </Card>

                    <Card className="border border-gray-200">
                        <CardContent className="p-3">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-xs font-semibold text-gray-400">Churn Rate</p>
                                    <p className="text-xl font-semibold text-gray-900 mt-1 italic">{data.churnRate}%</p>
                                </div>
                                <div className="flex-shrink-0 text-gray-400">
                                    <TrendingDown className="h-4 w-4" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border border-gray-200">
                        <CardContent className="p-3">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-xs font-semibold text-gray-400">Avg LTV</p>
                                    <p className="text-xl font-semibold text-gray-900 mt-1 italic">{compactMoney(Number(data.ltv) || 0)}</p>
                                </div>
                                <div className="flex-shrink-0 text-gray-400">
                                    <Banknote className="h-4 w-4" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Sub-Reports Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <Card className="overflow-hidden">
                        <CardHeader className="bg-white border-b border-gray-100 flex flex-row items-center justify-between py-4">
                            <CardTitle className="text-sm font-semibold text-gray-900">Acquisition Trends</CardTitle>
                            <Button variant="ghost" size="sm" onClick={() => router.push('/reports/crm/customers/acquisition')}>
                                <ArrowUpRight className="w-4 h-4" />
                            </Button>
                        </CardHeader>
                        <CardContent className="p-3">
                            <p className="text-sm text-gray-600">
                                {data.newCustomers} of {data.totalCustomers} customers were added in the last 90 days.
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="overflow-hidden">
                        <CardHeader className="bg-white border-b border-gray-100 flex flex-row items-center justify-between py-4">
                            <CardTitle className="text-sm font-semibold text-gray-900">Customer Segments</CardTitle>
                            <Button variant="ghost" size="sm" title="Customer segments" onClick={() => router.push('/crm/customers/segments')}>
                                <ArrowUpRight className="w-4 h-4" />
                            </Button>
                        </CardHeader>
                        <CardContent className="p-3">
                            <p className="text-sm text-gray-600">
                                The segments page groups customers by lifetime value, number of orders and class.
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Growth Summary Panel */}
                <div className="rounded-lg p-3 flex items-center justify-between overflow-hidden relative border border-gray-200 bg-white">
                    <div className="relative z-10">
                        <h4 className="text-sm font-semibold text-orange-500 mb-1">Customer growth</h4>
                        <p className="text-xl font-semibold italic">{data.growthRate}% in the last 90 days</p>
                        <p className="text-gray-500 text-sm mt-2 max-w-lg">
                            New customers in the last 90 days, compared with the customers you had before that.
                        </p>
                        <Button onClick={() => router.push('/reports/crm/customers/acquisition')} className="mt-3 bg-white text-gray-900 hover:bg-gray-100 font-semibold text-xs">
                            View Acquisition Detail
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
