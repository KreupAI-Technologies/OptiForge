'use client';

import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import { exportToCsv } from '@/lib/export';
import React, { useState, useEffect } from 'react';
import { Download } from 'lucide-react';
import { LeaveService } from '@/services/leave.service';

interface LeavePattern {
    day: string;
    requests: number;
}

export default function LeaveAnalyticsPage() {
    const [selectedPeriod, setSelectedPeriod] = useState('year');

    const [applications, setApplications] = useState<any[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true); setLoadError(null);
            try {
                const raw = await LeaveService.getAllLeaveApplicationsRaw();
                if (!cancelled) setApplications(Array.isArray(raw) ? raw : []);
            } catch (e) {
                if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setApplications([]); }
            } finally { if (!cancelled) setIsLoading(false); }
        })();
        return () => { cancelled = true; };
    }, []);

    const startOf = (a: any) => new Date(`${String(a?.fromDate ?? '').slice(0, 10)}T00:00:00`);
    const now = new Date();
    const inPeriod = (d: Date) => {
        if (isNaN(d.getTime()) || d.getFullYear() !== now.getFullYear()) return false;
        if (selectedPeriod === 'month') return d.getMonth() === now.getMonth();
        if (selectedPeriod === 'quarter') return Math.floor(d.getMonth() / 3) === Math.floor(now.getMonth() / 3);
        return true;
    };
    const dated = applications.filter((a) => !isNaN(startOf(a).getTime()));
    const apps = selectedPeriod === 'all' ? dated : dated.filter((a) => inPeriod(startOf(a)));

    const days = apps.reduce((sum, a) => sum + (Number(a.totalDays) || 0), 0);
    const people = new Set(apps.map((a) => a.employeeId)).size;
    const waiting = apps.filter((a) => ['submitted', 'pending'].includes(String(a.status).toLowerCase())).length;
    const metrics = [
        { label: 'Applications', value: String(apps.length) },
        { label: 'Days requested', value: days.toLocaleString('en-IN') },
        { label: 'Average days per employee', value: people ? (days / people).toFixed(1) : '-' },
        { label: 'Waiting for approval', value: apps.length ? `${waiting} (${percentOf(waiting, apps.length)}%)` : '-' },
    ];

    const count = (keys: string[]) => {
        const map = new Map<string, number>();
        keys.forEach((k) => map.set(k, (map.get(k) ?? 0) + 1));
        return map;
    };
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const byDay = count(apps.map((a) => dayNames[startOf(a).getDay()]));
    const weekdayPatterns: LeavePattern[] = dayNames
        .slice(1)
        .concat('Sunday')
        .map((day) => ({ day, requests: byDay.get(day) ?? 0 }));
    const byMonth = count(apps.map((a) => String(a.fromDate).slice(0, 7)));
    const monthlyTrends = Array.from(byMonth.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-12)
        .map(([month, value]) => ({
            month: new Date(`${month}-01T00:00:00`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit' }),
            value,
        }));
    const topLeaveReasons = Array.from(count(apps.map((a) => a.reason || 'Not given')).entries())
        .map(([reason, n]) => ({ reason, percentage: percentOf(n, apps.length) }))
        .sort((a, b) => b.percentage - a.percentage)
        .slice(0, 6);

    const maxRequests = weekdayPatterns.length ? Math.max(...weekdayPatterns.map(p => p.requests), 1) : 1;

    return (
        <div className="p-3 bg-white">
            <div className="w-full space-y-2">
                {isLoading && (<div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading…</div>)}
                {loadError && !isLoading && (<div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
                            Leave Analytics
                        </h1>
                        <p className="text-gray-600 mt-1">Patterns in leave applications, by start date</p>
                    </div>
                    <div className="flex gap-2">
                        <select
                            value={selectedPeriod}
                            onChange={(e) => setSelectedPeriod(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        >
                            <option value="month">This Month</option>
                            <option value="quarter">This Quarter</option>
                            <option value="year">This Year</option>
                            <option value="all">All</option>
                        </select>
                        <Button
                            variant="outline"
                            type="button"
                            onClick={() => exportToCsv('leave-weekday-patterns.csv', weekdayPatterns)}
                            disabled={!weekdayPatterns.length}
                        >
                            <Download />
                            Export
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    {metrics.map((metric) => (
                        <div key={metric.label} className="bg-white rounded-lg p-3 border border-gray-200">
                            <p className="text-gray-600 text-sm">{metric.label}</p>
                            <p className="mt-2 text-xl font-semibold text-gray-900">{metric.value}</p>
                        </div>
                    ))}
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                    <div className="bg-white rounded-lg p-3 border border-gray-200">
                        <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                            Leave Requests by Day of Week
                        </h3>
                        <div className="space-y-2">
                            {weekdayPatterns.map((pattern) => (
                                <div key={pattern.day} className="flex items-center gap-3">
                                    <span className="w-24 text-sm text-gray-600">{pattern.day}</span>
                                    <div className="flex-1 h-8 bg-gray-100 rounded overflow-hidden relative">
                                        <div
                                            className={`h-full bg-primary-600 rounded`}
                                            style={{ width: `${(pattern.requests / maxRequests) * 100}%` }}
                                        ></div>
                                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-sm text-gray-900">
                                            {pattern.requests}
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="bg-white rounded-lg p-3 border border-gray-200">
                        <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                            Top Leave Reasons
                        </h3>
                        <div className="space-y-2">
                            {topLeaveReasons.map((reason) => (
                                <div key={reason.reason}>
                                    <div className="flex justify-between text-sm mb-1">
                                        <span className="text-gray-700">{reason.reason}</span>
                                        <span className="text-gray-900 font-medium">{reason.percentage}%</span>
                                    </div>
                                    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                                        <div
                                            className="h-full bg-primary-600 rounded-full"
                                            style={{ width: `${reason.percentage}%` }}
                                        ></div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg p-3 border border-gray-200">
                    <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                        Monthly Trend
                    </h3>
                    <div className="flex items-end justify-between h-40 gap-2">
                        {monthlyTrends.map((month) => {
                            const maxValue = Math.max(...monthlyTrends.map(m => m.value), 1);
                            const height = (month.value / maxValue) * 100;
                            return (
                                <div key={month.month} className="flex-1 flex flex-col items-center">
                                    <div className="w-full flex flex-col items-center justify-end h-32">
                                        <span className="text-xs text-gray-600 mb-1">{month.value}</span>
                                        <div
                                            className="w-full bg-primary-600 rounded-t"
                                            style={{ height: `${height}%` }}
                                        ></div>
                                    </div>
                                    <span className="text-xs text-gray-500 mt-2">{month.month}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>

            </div>
        </div>
    );
}
