'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
    Download,
    UserPlus,
    Users,
    TrendingUp,
    TrendingDown,
    ArrowUpRight,
    Target,
    BarChart3,
    Calendar,
    AlertTriangle,
    DollarSign
} from 'lucide-react';
import { fetchReportDataset } from '@/services/reports-management.service';
import { exportReport } from '@/lib/report-export';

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
                        <Button className="bg-orange-600 hover:bg-orange-700 text-white font-semibold text-xs capitalize" onClick={() => exportReport('Customer Growth', data)}>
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
                        className="cursor-pointer border-l-4 border-l-blue-500"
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
                            <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-green-600">
                                <TrendingUp className="w-4 h-4" />
                                <span>+8.2% from last year</span>
                            </div>
                        </CardContent>
                    </Card>

                    <Card
                        className="cursor-pointer border-l-4 border-l-green-500"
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
                            <p className="mt-3 text-xs font-semibold text-gray-400">This current month</p>
                        </CardContent>
                    </Card>

                    <Card className="border-l-4 border-l-red-500">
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
                            <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-red-600">
                                <AlertTriangle className="w-4 h-4" />
                                <span>Higher than industry avg</span>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-l-4 border-l-purple-500">
                        <CardContent className="p-3">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-xs font-semibold text-gray-400">Avg LTV</p>
                                    <p className="text-xl font-semibold text-gray-900 mt-1 italic">${((Number(data.ltv) || 0) / 1000).toFixed(1)}K</p>
                                </div>
                                <div className="flex-shrink-0 text-gray-400">
                                    <DollarSign className="h-4 w-4" />
                                </div>
                            </div>
                            <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-green-600">
                                <TrendingUp className="w-4 h-4" />
                                <span>+$1.2K per customer</span>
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
                            <div
                                className="h-64 bg-white rounded-lg border border-blue-100 flex items-center justify-center cursor-pointer group"
                                onClick={() => router.push('/reports/crm/customers/acquisition')}
                            >
                                <div className="text-center">
                                    <BarChart3 className="w-5 h-5 text-blue-500 mb-3" />
                                    <p className="text-blue-900 font-semibold">Analysis Pending</p>
                                    <p className="text-xs text-blue-600 mt-1">Click to view deep-dive acquisition metrics</p>
                                </div>
                            </div>
                            <div className="mt-3 space-y-2">
                                <div className="flex justify-between items-center text-sm">
                                    <span className="text-gray-500">Organic Growth</span>
                                    <span className="font-semibold text-gray-900">65%</span>
                                </div>
                                <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                                    <div className="bg-blue-500 h-full w-[65%]"></div>
                                </div>
                                <div className="flex justify-between items-center text-sm">
                                    <span className="text-gray-500">Paid Acquisition</span>
                                    <span className="font-semibold text-gray-900">35%</span>
                                </div>
                                <div className="w-full bg-gray-100 h-2 rounded-full overflow-hidden">
                                    <div className="bg-purple-500 h-full w-[35%]"></div>
                                </div>
                            </div>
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
                            <div className="h-64 bg-white rounded-lg border border-purple-100 flex items-center justify-center">
                                <div className="text-center">
                                    <Target className="w-5 h-5 text-purple-500 mb-3" />
                                    <p className="text-purple-900 font-semibold">Market Segmentation</p>
                                    <p className="text-xs text-purple-600 mt-1">Interactive heatmap available in full report</p>
                                </div>
                            </div>
                            <div className="mt-3 grid grid-cols-2 gap-2">
                                <div className="p-3 bg-gray-50 rounded-lg">
                                    <p className="text-xs font-semibold text-gray-400">Enterprise</p>
                                    <p className="text-xl font-semibold text-gray-900 italic">42%</p>
                                </div>
                                <div className="p-3 bg-gray-50 rounded-lg">
                                    <p className="text-xs font-semibold text-gray-400">Mid-Market</p>
                                    <p className="text-xl font-semibold text-gray-900 italic">38%</p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Growth Summary Panel */}
                <div className="bg-gray-900 text-white rounded-lg p-3 flex items-center justify-between overflow-hidden relative">
                    <div className="relative z-10">
                        <h4 className="text-sm font-semibold text-orange-500 mb-1">Growth Forecast</h4>
                        <p className="text-xl font-semibold italic">Sustained expansion at {data.growthRate}% annually</p>
                        <p className="text-gray-400 text-sm mt-2 max-w-lg">
                            Based on current acquisition rates and improved LTV, revenue from current customer base is expected to double in 3.5 years.
                        </p>
                        <Button onClick={() => router.push('/reports/crm/customers/acquisition')} className="mt-3 bg-white text-gray-900 hover:bg-gray-100 font-semibold text-xs">
                            View Acquisition Detail
                        </Button>
                    </div>
                    <div className="absolute right-0 bottom-0 top-0 w-1/3 bg-orange-600 pointer-events-none"></div>
                    <TrendingUp className="w-5 h-5 text-white/5 absolute -right-4 -bottom-4" />
                </div>
            </div>
        </div>
    );
}
