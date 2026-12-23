'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
    Download,
    PieChart,
    Users,
    TrendingUp,
    ArrowUpRight,
    BarChart3,
    Zap,
    Target,
    Filter,
    Calendar
} from 'lucide-react';
import { fetchReportDataset } from '@/services/reports-management.service';
import { exportReport } from '@/lib/report-export';

interface LeadAnalysisData {
    totalLeads: number;
    newLeads: number;
    qualifiedCount: number;
    conversionRate: number;
    activeCampaigns: number;
    costPerLead: number;
    bySource: Array<{ source: string; count: number; share: number; won: number; conversionRate: number }>;
    byStatus: Array<{ status: string; count: number; share: number; avgIdleDays: number | null }>;
    bestSource: { source: string; conversionRate: number; won: number } | null;
    slowestStatus: { status: string; avgIdleDays: number | null; count: number } | null;
}

const DEFAULT_DATA: LeadAnalysisData = {
    totalLeads: 0,
    newLeads: 0,
    qualifiedCount: 0,
    conversionRate: 0,
    activeCampaigns: 0,
    costPerLead: 0,
    bySource: [],
    byStatus: [],
    bestSource: null,
    slowestStatus: null,
};

const SOURCE_COLOURS = ['bg-blue-500', 'bg-orange-500', 'bg-green-500', 'bg-purple-500', 'bg-gray-400'];
const label = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function LeadAnalysisReport() {
    const router = useRouter();
    const [data, setData] = useState<LeadAnalysisData>(DEFAULT_DATA);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const payload = await fetchReportDataset<Partial<LeadAnalysisData>>('crm.leads');
                if (cancelled) return;
                if (payload) {
                    setData({
                        totalLeads: Number(payload.totalLeads ?? DEFAULT_DATA.totalLeads),
                        newLeads: Number(payload.newLeads ?? DEFAULT_DATA.newLeads),
                        qualifiedCount: Number(payload.qualifiedCount ?? DEFAULT_DATA.qualifiedCount),
                        conversionRate: Number(payload.conversionRate ?? DEFAULT_DATA.conversionRate),
                        activeCampaigns: Number(payload.activeCampaigns ?? DEFAULT_DATA.activeCampaigns),
                        costPerLead: Number(payload.costPerLead ?? DEFAULT_DATA.costPerLead),
                        bySource: Array.isArray(payload.bySource) ? payload.bySource : [],
                        byStatus: Array.isArray(payload.byStatus) ? payload.byStatus : [],
                        bestSource: payload.bestSource ?? null,
                        slowestStatus: payload.slowestStatus ?? null,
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
                            <h1 className="text-xl font-semibold text-gray-900 leading-none">Lead Analysis</h1>
                            <p className="text-gray-500 text-xs font-semibold mt-1">
                                Track lead generation, conversion, and funnel velocity
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <Button variant="outline" className="font-semibold text-xs border-gray-200 capitalize" onClick={() => router.push('/reports/crm/leads/source')}>
                            <Filter className="mr-2 h-4 w-4" /> Leads by Source
                        </Button>
                        <Button className="bg-orange-600 hover:bg-orange-700 text-white font-semibold text-xs capitalize" onClick={() => exportReport('Lead Analysis', data)}>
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
                <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <Card
                        className="cursor-pointer border-l-4 border-l-blue-500"
                        onClick={() => router.push('/reports/crm/leads/status?status=All')}
                    >
                        <CardContent className="p-3">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-xs font-semibold text-gray-400">Total Leads</p>
                                    <p className="text-xl font-semibold text-gray-900 mt-1 italic">{(data.totalLeads ?? 0).toLocaleString()}</p>
                                </div>
                                <div className="flex-shrink-0 text-gray-400">
                                    <Users className="h-4 w-4" />
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card
                        className="cursor-pointer border-l-4 border-l-green-500"
                        onClick={() => router.push('/reports/crm/leads/status?period=month')}
                    >
                        <CardContent className="p-3">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-xs font-semibold text-gray-400">New / Current</p>
                                    <p className="text-xl font-semibold text-gray-900 mt-1 italic">{data.newLeads}</p>
                                </div>
                                <div className="flex-shrink-0 text-gray-400">
                                    <Zap className="h-4 w-4" />
                                </div>
                            </div>
                            <p className="mt-3 text-xs font-semibold text-gray-400">Unprocessed</p>
                        </CardContent>
                    </Card>

                    <Card
                        className="cursor-pointer border-l-4 border-l-purple-500"
                        onClick={() => router.push('/reports/crm/leads/status?status=Qualified')}
                    >
                        <CardContent className="p-3">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-xs font-semibold text-gray-400">SQL (Qualified)</p>
                                    <p className="text-xl font-semibold text-gray-900 mt-1 italic">{data.qualifiedCount}</p>
                                </div>
                                <div className="flex-shrink-0 text-gray-400">
                                    <Target className="h-4 w-4" />
                                </div>
                            </div>
                            <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-purple-600">
                                <TrendingUp className="w-4 h-4" />
                                <span>26.7% qualification rate</span>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-l-4 border-l-orange-500">
                        <CardContent className="p-3">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-xs font-semibold text-gray-400">Conv. Rate</p>
                                    <p className="text-xl font-semibold text-gray-900 mt-1 italic">{data.conversionRate}%</p>
                                </div>
                                <div className="flex-shrink-0 text-gray-400">
                                    <BarChart3 className="h-4 w-4" />
                                </div>
                            </div>
                            <p className="mt-3 text-xs font-semibold text-orange-600">Benchmark Met</p>
                        </CardContent>
                    </Card>
                </div>

                {/* Analytical Charts Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <Card className="overflow-hidden border-gray-100">
                        <CardHeader className="bg-white border-b border-gray-100 py-4 flex flex-row items-center justify-between">
                            <CardTitle className="text-sm font-semibold text-gray-900">Source Attribution</CardTitle>
                            <Button variant="ghost" size="sm" onClick={() => router.push('/reports/crm/leads/source')}>
                                <ArrowUpRight className="w-4 h-4" />
                            </Button>
                        </CardHeader>
                        <CardContent className="p-3">
                            <div
                                className="h-64 bg-white rounded-lg border border-blue-100 flex items-center justify-center cursor-pointer group"
                                onClick={() => router.push('/reports/crm/leads/source')}
                            >
                                <div className="text-center">
                                    <PieChart className="w-5 h-5 text-blue-500 mb-3" />
                                    <p className="text-blue-900 font-semibold">Lead sources</p>
                                    <p className="text-xs text-blue-600 mt-1">Click to view multi-channel attribution</p>
                                </div>
                            </div>
                            <div className="mt-3 space-y-2">
                                {(data.bySource ?? []).length === 0 && <p className="text-xs text-gray-500">No leads yet.</p>}
                                {data.bySource.slice(0, 5).map((src, i) => (
                                    <div key={src.source} className="flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <div className={`w-3 h-3 rounded-sm ${SOURCE_COLOURS[i % SOURCE_COLOURS.length]}`}></div>
                                            <span className="text-xs font-semibold text-gray-500">{src.source}</span>
                                            <span className="text-xs text-gray-400">{src.count} leads · {src.conversionRate}% won of closed</span>
                                        </div>
                                        <span className="text-xs font-semibold">{src.share}%</span>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="overflow-hidden border-gray-100">
                        <CardHeader className="bg-white border-b border-gray-100 py-4 flex flex-row items-center justify-between">
                            <CardTitle className="text-sm font-semibold text-gray-900">Status Throughput</CardTitle>
                            <Button variant="ghost" size="sm" onClick={() => router.push('/reports/crm/leads/status?status=All')}>
                                <ArrowUpRight className="w-4 h-4" />
                            </Button>
                        </CardHeader>
                        <CardContent className="p-3">
                            <div className="h-64 bg-white rounded-lg border border-purple-100 flex items-center justify-center">
                                <div className="text-center">
                                    <Users className="w-5 h-5 text-purple-500 mb-3" />
                                    <p className="text-purple-900 font-semibold">Pipeline Health</p>
                                    <p className="text-xs text-purple-600 mt-1">Status distribution heatmap</p>
                                </div>
                            </div>
                            <div className="mt-3 grid grid-cols-3 gap-2">
                                {(data.byStatus ?? []).length === 0 && <p className="col-span-3 text-xs text-gray-500">No leads yet.</p>}
                                {(data.byStatus ?? []).map((st) => (
                                    <div key={st.status} className="bg-gray-50 p-2 rounded text-center">
                                        <p className="text-xs font-semibold text-gray-400 capitalize">{label(st.status)}</p>
                                        <p className="text-sm font-semibold text-gray-900">{st.share}%</p>
                                        <p className="text-xs text-gray-400">{st.count} leads</p>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Insights Panel */}
                <div className="bg-white border border-gray-100 rounded-lg p-3 flex items-start gap-3 relative overflow-hidden">
                    <div className="w-1.5 bg-orange-600 absolute left-0 top-0 bottom-0"></div>
                    <div className="flex-1">
                        <h4 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2 capitalize">
                            <TrendingUp className="w-4 h-4 text-orange-600" /> Operational Insights
                        </h4>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            <div>
                                <p className="text-sm font-semibold text-gray-700">Best converting source</p>
                                <p className="text-xs text-gray-500 mt-1">
                                    {data.bestSource ? (
                                        <>
                                            <span className="text-orange-600 font-semibold">{data.bestSource.source}</span> wins {data.bestSource.conversionRate}% of its closed leads ({data.bestSource.won} won).
                                        </>
                                    ) : (
                                        'No lead has been won yet.'
                                    )}
                                </p>
                            </div>
                            <div>
                                <p className="text-sm font-semibold text-gray-700">Where open leads wait longest</p>
                                <p className="text-xs text-gray-500 mt-1">
                                    {data.slowestStatus ? (
                                        <>
                                            {data.slowestStatus.count} lead(s) in <span className="text-red-600 font-semibold">{label(data.slowestStatus.status)}</span> have gone {data.slowestStatus.avgIdleDays} days on average since their last update.
                                        </>
                                    ) : (
                                        'No open leads.'
                                    )}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

