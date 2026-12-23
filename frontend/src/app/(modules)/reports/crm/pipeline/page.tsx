'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
    Download,
    TrendingUp,
    User,
    BarChart3,
    ArrowUpRight,
    DollarSign,
    Briefcase,
    Target,
    Filter,
    Layers
} from 'lucide-react';
import { fetchReportDataset } from '@/services/reports-management.service';
import { exportReport } from '@/lib/report-export';

interface PipelineData {
    totalPipeline: number;
    openDeals: number;
    avgDealSize: number;
    winRate: number;
    weightedValue: number;
    pipelineVelocity: number;
}

const DEFAULT_DATA: PipelineData = {
    totalPipeline: 0,
    openDeals: 0,
    avgDealSize: 0,
    winRate: 0,
    weightedValue: 0,
    pipelineVelocity: 0
};

export default function PipelineAnalysisReport() {
    const router = useRouter();
    const [data, setData] = useState<PipelineData>(DEFAULT_DATA);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const payload = await fetchReportDataset<Partial<PipelineData>>('crm.pipeline');
                if (cancelled) return;
                if (payload) {
                    setData({
                        totalPipeline: Number(payload.totalPipeline ?? DEFAULT_DATA.totalPipeline),
                        openDeals: Number(payload.openDeals ?? DEFAULT_DATA.openDeals),
                        avgDealSize: Number(payload.avgDealSize ?? DEFAULT_DATA.avgDealSize),
                        winRate: Number(payload.winRate ?? DEFAULT_DATA.winRate),
                        weightedValue: Number(payload.weightedValue ?? DEFAULT_DATA.weightedValue),
                        pipelineVelocity: Number(payload.pipelineVelocity ?? DEFAULT_DATA.pipelineVelocity),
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
                            <h1 className="text-xl font-semibold text-gray-900 leading-none">Pipeline Analysis</h1>
                            <p className="text-gray-500 text-xs font-semibold mt-1">
                                Comprehensive forecast and sales funnel velocity mapping
                            </p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <Button variant="outline" className="font-semibold text-xs border-gray-200 capitalize" onClick={() => router.push('/reports/crm/pipeline/stage')}>
                            <Filter className="mr-2 h-4 w-4" /> Pipeline by Stage
                        </Button>
                        <Button className="bg-orange-600 hover:bg-orange-700 text-white font-semibold text-xs capitalize" onClick={() => exportReport('Pipeline Analysis', data)}>
                            <Download className="mr-2 h-4 w-4" /> Export Pipeline
                        </Button>
                    </div>
                </div>
            </div>

            {/* Main Content */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {isLoading && <p className="text-xs text-gray-400 mb-2">Loading latest figures…</p>}
                {loadError && <p className="text-xs text-amber-600 mb-2">Could not load live figures — {loadError}</p>}
                {/* Visual KPI Row */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    <Card
                        className="cursor-pointer border-l-4 border-l-blue-500"
                        onClick={() => router.push('/reports/crm/pipeline/stage')}
                    >
                        <CardContent className="p-3">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-xs font-semibold text-gray-400">Total Pipeline</p>
                                    <p className="text-xl font-semibold text-gray-900 mt-1 italic">${((Number(data.totalPipeline) || 0) / 1000000).toFixed(2)}M</p>
                                </div>
                                <div className="flex-shrink-0 text-gray-400">
                                    <DollarSign className="h-4 w-4" />
                                </div>
                            </div>
                            <p className="mt-3 text-xs font-semibold text-gray-400">Gross unweighted value</p>
                        </CardContent>
                    </Card>

                    <Card
                        className="cursor-pointer border-l-4 border-l-orange-500"
                        onClick={() => router.push('/reports/crm/pipeline/stage')}
                    >
                        <CardContent className="p-3">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-xs font-semibold text-gray-400">Active Deals</p>
                                    <p className="text-xl font-semibold text-gray-900 mt-1 italic">{data.openDeals}</p>
                                </div>
                                <div className="flex-shrink-0 text-gray-400">
                                    <Briefcase className="h-4 w-4" />
                                </div>
                            </div>
                            <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-green-600 font-mono">
                                <span>+5 new this week</span>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-l-4 border-l-green-500">
                        <CardContent className="p-3">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-xs font-semibold text-gray-400">Win Rate</p>
                                    <p className="text-xl font-semibold text-gray-900 mt-1 italic">{data.winRate}%</p>
                                </div>
                                <div className="flex-shrink-0 text-gray-400">
                                    <Target className="h-4 w-4" />
                                </div>
                            </div>
                            <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-gray-400 capitalize">
                                <span>Industry Avg: 28%</span>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="border-l-4 border-l-purple-500">
                        <CardContent className="p-3 text-white bg-gray-900 border-none rounded-lg">
                            <div className="flex justify-between items-start">
                                <div>
                                    <p className="text-xs font-semibold text-gray-400">Weighted Value</p>
                                    <p className="text-xl font-semibold text-white mt-1 italic">${((Number(data.weightedValue) || 0) / 1000000).toFixed(2)}M</p>
                                </div>
                                <div className="flex-shrink-0 text-gray-400">
                                    <BarChart3 className="h-4 w-4" />
                                </div>
                            </div>
                            <p className="mt-3 text-xs font-semibold text-orange-400">Forecast Confidence: High</p>
                        </CardContent>
                    </Card>
                </div>

                {/* Funnel & Distribution Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <Card className="overflow-hidden border-gray-100">
                        <CardHeader className="bg-white border-b border-gray-100 py-4 flex flex-row items-center justify-between">
                            <CardTitle className="text-sm font-semibold text-gray-900">Pipeline by Stage</CardTitle>
                            <Button variant="ghost" size="sm" onClick={() => router.push('/reports/crm/pipeline/stage')}>
                                <ArrowUpRight className="w-4 h-4" />
                            </Button>
                        </CardHeader>
                        <CardContent className="p-3">
                            <div
                                className="h-72 bg-white rounded-lg border border-blue-50 flex items-center justify-center cursor-pointer group"
                                onClick={() => router.push('/reports/crm/pipeline/stage')}
                            >
                                <div className="text-center">
                                    <Layers className="w-5 h-5 text-blue-500 mb-2" />
                                    <p className="text-blue-900 font-semibold">Funnel Visualization</p>
                                    <p className="text-xs text-blue-600 mt-1">Detailed conversion metrics by stage</p>
                                </div>
                            </div>
                            <div className="mt-3 space-y-2">
                                <div className="space-y-1.5">
                                    <div className="flex justify-between text-xs font-semibold capitalize">
                                        <span className="text-gray-400">Negotiation</span>
                                        <span className="text-gray-900">$840K (33%)</span>
                                    </div>
                                    <div className="w-full bg-gray-100 h-1.5 rounded-full">
                                        <div className="bg-blue-600 h-full w-[33%] rounded-full"></div>
                                    </div>
                                </div>
                                <div className="space-y-1.5">
                                    <div className="flex justify-between text-xs font-semibold capitalize">
                                        <span className="text-gray-400">Proposal</span>
                                        <span className="text-gray-900">$1.1M (45%)</span>
                                    </div>
                                    <div className="w-full bg-gray-100 h-1.5 rounded-full">
                                        <div className="bg-orange-500 h-full w-[45%] rounded-full"></div>
                                    </div>
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    <Card className="overflow-hidden border-gray-100">
                        <CardHeader className="bg-white border-b border-gray-100 py-4 flex flex-row items-center justify-between">
                            <CardTitle className="text-sm font-semibold text-gray-900">Sales Force Distribution</CardTitle>
                            <Button variant="ghost" size="sm" onClick={() => router.push('/reports/crm/pipeline/owner')}>
                                <ArrowUpRight className="w-4 h-4" />
                            </Button>
                        </CardHeader>
                        <CardContent className="p-3">
                            <div
                                className="h-72 bg-white rounded-lg border border-green-50 flex items-center justify-center cursor-pointer group"
                                onClick={() => router.push('/reports/crm/pipeline/owner')}
                            >
                                <div className="text-center">
                                    <User className="w-5 h-5 text-green-500 mb-2" />
                                    <p className="text-green-900 font-semibold">Team Performance</p>
                                    <p className="text-xs text-green-600 mt-1">Inventory of deals per representative</p>
                                </div>
                            </div>
                            <div className="mt-3 grid grid-cols-2 gap-2">
                                <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                                    <p className="text-xs font-semibold text-gray-400">Top Performer</p>
                                    <p className="text-sm font-semibold text-gray-900 mt-1">Eleanor Shellstrop</p>
                                    <p className="text-xs font-semibold text-green-600">$450K in Pipeline</p>
                                </div>
                                <div className="bg-gray-50 p-3 rounded-lg border border-gray-100">
                                    <p className="text-xs font-semibold text-gray-400">Velocity King</p>
                                    <p className="text-sm font-semibold text-gray-900 mt-1">Chidi Anagonye</p>
                                    <p className="text-xs font-semibold text-blue-600">12 Days Avg Cycle</p>
                                </div>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Velocity Insights Panel */}
                <div className="bg-gray-900 rounded-lg p-3 text-white flex items-center gap-3">
                    <div className="flex-shrink-0 text-gray-400">
                        <TrendingUp className="h-4 w-4" />
                    </div>
                    <div>
                        <h4 className="text-sm font-semibold text-orange-500 mb-1">Funnel Acceleration</h4>
                        <p className="text-xl font-semibold italic">Your pipeline velocity improved by {data.pipelineVelocity}% since Q3</p>
                        <p className="text-gray-400 text-xs mt-1 max-w-2xl font-medium">
                            Average deal closing time has decreased from 45 to 38 days. Focus on moving deals from 'Proposal' to 'Negotiation' to maintain this momentum.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}

