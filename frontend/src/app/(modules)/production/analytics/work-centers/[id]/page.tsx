'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { ArrowLeft, BarChart3, Clock, Users, Zap, Activity, Download } from 'lucide-react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
    LineChart,
    Line,
    Cell,
    PieChart,
    Pie
} from 'recharts';
import { workCenterService } from '@/services/work-center.service';
import { exportToCsv } from '@/lib/export';

export default function WorkCenterAnalyticsPage() {
    const router = useRouter();
    const params = useParams();
    const id = params?.id as string;

    const [analytics, setAnalytics] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [period, setPeriod] = useState<'day' | 'week' | 'month'>('week');

    useEffect(() => {
        const fetchAnalytics = async () => {
            if (!id) return;
            setLoading(true);
            try {
                const data = await workCenterService.getWorkCenterAnalytics(id, period);
                setAnalytics(data);
            } catch (error) {
                console.error('Error fetching analytics:', error);
            } finally {
                setLoading(false);
            }
        };
        fetchAnalytics();
    }, [id, period]);

    if (loading) return <div className="p-3 text-center">Loading analytics...</div>;
    if (!analytics) return <div className="p-3 text-center text-red-500">Analytics not found or failed to load.</div>;

    const hourData = [
        { name: 'Machine Hours', value: analytics.totalMachineHours, color: '#3b82f6' },
        { name: 'Labor Hours', value: analytics.totalLaborHours, color: '#8b5cf6' },
    ];

    const shiftData = Object.keys(analytics.shiftComparison).map(key => ({
        name: key,
        machine: analytics.shiftComparison[key].machineHours,
        labor: analytics.shiftComparison[key].laborHours,
    }));

    const handleExport = () =>
        exportToCsv(`work-center-${id}-${period}`, [
            ...hourData.map((h) => ({ section: 'total', name: h.name, machineHours: h.name === 'Machine Hours' ? h.value : '', laborHours: h.name === 'Labor Hours' ? h.value : '' })),
            ...shiftData.map((s) => ({ section: 'shift', name: s.name, machineHours: s.machine, laborHours: s.labor })),
        ]);

    return (
        <div className="p-3">
            {/* Header */}
            <div className="mb-2 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                <div className="flex items-center gap-3">
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.back()}
                    >
                        <ArrowLeft />
                    </Button>
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900">Work Center Analytics</h1>
                        <p className="text-sm text-gray-500">Productivity and OEE Tracking</p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <div className="bg-white border rounded-lg p-1 flex">
                        {(['day', 'week', 'month'] as const).map((p) => (
                            <button
                                key={p}
                                onClick={() => setPeriod(p)}
                                className={`px-3 py-1 rounded-md text-xs font-semibold ${period === p ? 'bg-blue-600 text-white' : 'text-gray-500 hover:text-gray-900'
                                    }`}
                            >
                                {p.toUpperCase()}
                            </button>
                        ))}
                    </div>
                    <Button variant="outline" onClick={handleExport}>
                        <Download />
                        Export
                    </Button>
                </div>
            </div>

            {/* Top Stats */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-gray-500">Overall OEE</span>
                        <Activity className="w-4 h-4 text-green-500" />
                    </div>
                    <div className="text-xl font-semibold text-gray-900">{(Number(analytics.oee) || 0).toFixed(1)}%</div>
                    <div className="mt-2 h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-green-500"
                            style={{ width: `${analytics.oee || 0}%` }}
                        />
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-gray-500">Total Machine Hours</span>
                        <Zap className="w-4 h-4 text-blue-500" />
                    </div>
                    <div className="text-xl font-semibold text-gray-900">{(Number(analytics.totalMachineHours) || 0).toFixed(1)}h</div>
                    <div className="text-xs text-blue-600 font-semibold mt-1">Active Run Time</div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-gray-500">Total Labor Hours</span>
                        <Users className="w-4 h-4 text-purple-500" />
                    </div>
                    <div className="text-xl font-semibold text-gray-900">{(Number(analytics.totalLaborHours) || 0).toFixed(1)}h</div>
                    <div className="text-xs text-purple-600 font-semibold mt-1">Person-hours invested</div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-gray-500">Uptime Percentage</span>
                        <Clock className="w-4 h-4 text-orange-500" />
                    </div>
                    <div className="text-xl font-semibold text-gray-900">{(Number(analytics.uptime) || 0).toFixed(1)}%</div>
                    <div className="text-xs text-orange-600 font-semibold mt-1">Scheduled vs Actual</div>
                </div>
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {/* Machine vs Labor Comparison */}
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                        Machine vs Labor Utilization
                    </h3>
                    <div className="h-[300px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={hourData} layout="vertical" margin={{ left: 20, right: 20 }}>
                                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f1f5f9" />
                                <XAxis type="number" hide />
                                <YAxis type="category" dataKey="name" stroke="#64748b" fontSize={12} fontWeight="bold" />
                                <Tooltip
                                    cursor={{ fill: '#f8fafc' }}
                                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                                />
                                <Bar dataKey="value" radius={[0, 8, 8, 0]} barSize={40}>
                                    {hourData.map((entry, index) => (
                                        <Cell key={`cell-${index}`} fill={entry.color} />
                                    ))}
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* Shift Performance */}
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                        Performance by Shift
                    </h3>
                    <div className="h-[300px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={shiftData}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                <XAxis dataKey="name" stroke="#64748b" fontSize={12} fontWeight="bold" />
                                <YAxis stroke="#64748b" fontSize={12} />
                                <Tooltip
                                    contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                                />
                                <Legend iconType="circle" />
                                <Bar dataKey="machine" name="Machine Hours" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                                <Bar dataKey="labor" name="Labor Hours" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>
        </div>
    );
}
