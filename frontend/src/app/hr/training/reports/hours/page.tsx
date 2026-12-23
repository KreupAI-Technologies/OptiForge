'use client';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import { exportToCsv } from '@/lib/export';

import React, { useState, useEffect, useMemo } from 'react';
import { trainingHoursReport, type EnrollmentRow, type TrainingRange } from '@/components/hr/training-hours';
import { Download, AlertCircle } from 'lucide-react';
import { HrPagesService } from '@/services/hr-pages.service';
import {
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

const MODE_COLORS = ['var(--chart-3)', 'var(--chart-6)', 'var(--chart-2)', 'var(--chart-1)', 'var(--chart-4)', 'var(--chart-5)'];

export default function TrainingHoursPage() {
  const [timeRange, setTimeRange] = useState<TrainingRange>('Last 6 Months');
  const [enrollments, setEnrollments] = useState<EnrollmentRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = (await HrPagesService.trainingEnrollments()) as EnrollmentRow[];
        if (!cancelled) setEnrollments(Array.isArray(raw) ? raw : []);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load training hours');
          setEnrollments([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const report = useMemo(() => trainingHoursReport(enrollments, timeRange), [enrollments, timeRange]);
  const change =
    report.previousTotalHours > 0
      ? percentOf(report.totalHours - report.previousTotalHours, report.previousTotalHours)
      : null;
  const fmt = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 1 });

  return (
    <div className="p-3 space-y-3">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            Training Hours Analysis
          </h1>
          <p className="text-gray-500 mt-1">Track training volume and engagement over time</p>
        </div>
        <div className="flex gap-3">
          <select
            className="h-8 text-gray-700 block rounded border border-gray-300 px-2 text-sm"
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value as TrainingRange)}
          >
            <option>Last 6 Months</option>
            <option>Year to Date</option>
          </select>
          <Button variant="outline" type="button" onClick={() => exportToCsv('training-hours', report.months)}>
            <Download />
            Export Data
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading training hours…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="bg-white p-3 rounded-lg border border-gray-200 text-center">
          <h3 className="text-gray-500 text-sm font-medium">Total Training Hours</h3>
          <p className="text-xl font-semibold text-gray-900 mt-2">{fmt(report.totalHours)}</p>
          <p className="text-xs text-gray-500 mt-1">
            {change == null ? 'No hours in the previous period' : `${change >= 0 ? '+' : ''}${change}% vs previous period`}
          </p>
        </div>
        <div className="bg-white p-3 rounded-lg border border-gray-200 text-center">
          <h3 className="text-gray-500 text-sm font-medium">Avg Hours / Employee</h3>
          <p className="text-xl font-semibold text-gray-900 mt-2">{fmt(report.avgPerEmployee)}</p>
          <p className="text-xs text-gray-400 mt-1">{report.employees} employees trained</p>
        </div>
        <div className="bg-white p-3 rounded-lg border border-gray-200 text-center">
          <h3 className="text-gray-500 text-sm font-medium">Peak Month</h3>
          <p className="text-xl font-semibold text-gray-900 mt-2">{report.peakMonth?.month ?? '—'}</p>
          <p className="text-xs text-gray-400 mt-1">
            {report.peakMonth ? `${fmt(report.peakMonth.hours)} hours logged` : 'No hours logged'}
          </p>
        </div>
        <div className="bg-white p-3 rounded-lg border border-gray-200 text-center">
          <h3 className="text-gray-500 text-sm font-medium">Most Used Mode</h3>
          <p className="text-xl font-semibold text-gray-900 mt-2">{report.topMode?.name ?? '—'}</p>
          <p className="text-xs text-gray-400 mt-1">{report.topMode ? `${report.topMode.share}% of total time` : 'No hours logged'}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
        {/* Monthly Trend Chart */}
        <div className="lg:col-span-2 bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-sm font-semibold text-gray-900 mb-2">Monthly Training Volume Trend</h3>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={report.months} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorTech" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-3)" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="var(--chart-3)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorSoft" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="var(--chart-6)" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="var(--chart-6)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: 'var(--chart-5)' }} dy={10} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--chart-5)' }} />
                <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb' }} />
                <Legend verticalAlign="top" height={36} />
                <Area type="monotone" dataKey="technical" stackId="1" stroke="var(--chart-3)" fill="url(#colorTech)" name="Technical Skills" />
                <Area type="monotone" dataKey="softSkills" stackId="1" stroke="var(--chart-6)" fill="url(#colorSoft)" name="Soft Skills" />
                <Area type="monotone" dataKey="compliance" stackId="1" stroke="var(--chart-2)" fill="var(--chart-2)" name="Compliance" />
                <Area type="monotone" dataKey="other" stackId="1" stroke="var(--chart-5)" fill="#d1d5db" name="Other" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Training Type Breakdown */}
        <div className="bg-white rounded-lg border border-gray-200 p-3 flex flex-col items-center justify-center">
          <h3 className="text-sm font-semibold text-gray-900 mb-2 w-full text-left">Hours by Delivery Mode</h3>
          <div className="w-full h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={report.byMode}
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {(report.byMode ?? []).map((entry, index) => (
                    <Cell key={entry.name} fill={MODE_COLORS[index % MODE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend verticalAlign="bottom" height={36} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
