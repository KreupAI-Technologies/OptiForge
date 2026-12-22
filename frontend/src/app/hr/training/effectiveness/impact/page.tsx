'use client';

import React, { useState } from 'react';
import { Download, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { exportToCsv } from '@/lib/export';
import { LiveTabShell, StatCard, money, useLoader } from '@/components/ui/LiveTabShell';
import { HrTrainingService, TrainingImpact } from '@/services/hr-training.service';

const p = (n: number | null) => (n === null ? '—' : `${n}%`);
const s = (n: number | null) => (n === null ? '—' : n.toFixed(2));

function Compare({ title, trained, untrained, note }: { title: string; trained: string; untrained: string; note: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
      <h3 className="text-sm font-medium text-gray-500">{title}</h3>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <div>
          <p className="text-xs text-purple-600">Completed training</p>
          <p className="text-2xl font-bold text-gray-900">{trained}</p>
        </div>
        <div>
          <p className="text-xs text-gray-500">No training</p>
          <p className="text-2xl font-bold text-gray-500">{untrained}</p>
        </div>
      </div>
      <p className="mt-2 text-xs text-gray-400">{note}</p>
    </div>
  );
}

export default function ImpactPage() {
  const [department, setDepartment] = useState('');
  const { data, loading, error, retry } = useLoader<TrainingImpact>(() => HrTrainingService.impact(department), [department]);
  const d = data;

  return (
    <div className="space-y-3 p-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <TrendingUp className="h-8 w-8 text-purple-600" />
            Impact Analysis
          </h1>
          <p className="mt-1 text-gray-500">
            Last 12 months: how employees who completed training compare with those who did not. These are comparisons, not proof of cause.
          </p>
        </div>
        <div className="flex gap-3">
          <select className="rounded-lg border border-gray-300 bg-white p-2.5 text-sm" value={department} onChange={(e) => setDepartment(e.target.value)}>
            <option value="">All departments</option>
            {(d?.departments ?? []).map((x) => <option key={x} value={x}>{x}</option>)}
          </select>
          <button
            type="button"
            disabled={!d?.scatter.length}
            onClick={() => exportToCsv('training-impact', (d?.scatter ?? []).map((x) => ({ employeeId: x.employeeId, trainingHours: x.trainingHours, reviewScore: x.score })))}
            className="inline-flex items-center rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            <Download className="mr-2 h-4 w-4" /> Export
          </button>
        </div>
      </div>

      <LiveTabShell
        title={d ? `${d.window.from} to ${d.window.to}${d.department ? ` · ${d.department}` : ''}` : 'Training impact'}
        description="Completions from enrolments; scores from each employee's latest performance review in the window (1-5)."
        href="/hr/training/budget/costs"
        hrefLabel="Training costs"
        loading={loading}
        error={error}
        empty={!!d && d.enrollments === 0 && (d.scatter ?? []).length === 0}
        emptyText="No training enrolments or performance reviews in the last 12 months."
        onRetry={retry}
      >
        {d && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <StatCard label={`Completions (${d.trainedEmployees} people)`} value={d.completions} />
              <StatCard label="Completion rate" value={p(d.completionRate)} />
              <StatCard label="Pass rate" value={p(d.passRate)} />
              <StatCard label={`Cost per completion (spend ${money(d.spend)})`} value={d.costPerCompletion === null ? '—' : money(d.costPerCompletion)} />
              <StatCard label={`Feedback (${d.feedback.responses}) · would recommend`} value={<>{s(d.feedback.avgRating)} <span className="text-sm text-gray-500">/ 5 · {p(d.feedback.recommendRate)}</span></>} />
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <Compare
                title="Retention"
                trained={p(d.retention.trained.retention)}
                untrained={p(d.retention.untrained.retention)}
                note={`Employees on the books at the start: ${d.retention.trained.employees} trained (${d.retention.trained.left} left), ${d.retention.untrained.employees} untrained (${d.retention.untrained.left} left).`}
              />
              <Compare
                title="Average review score"
                trained={s(d.reviews.trained.avgScore)}
                untrained={s(d.reviews.untrained.avgScore)}
                note={`Reviewed: ${d.reviews.trained.reviewed} trained, ${d.reviews.untrained.reviewed} untrained.`}
              />
              <Compare
                title="Recommended for promotion"
                trained={p(d.reviews.trained.promotionRecommended)}
                untrained={p(d.reviews.untrained.promotionRecommended)}
                note="Share of reviewed employees whose review recommends promotion."
              />
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
              <div className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
                <h3 className="mb-3 font-bold text-gray-900">Training hours vs review score</h3>
                <div className="h-72">
                  {(d.scatter ?? []).length === 0 ? (
                    <p className="text-sm text-gray-500">No performance reviews in the window.</p>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ top: 10, right: 20, bottom: 10, left: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis type="number" dataKey="trainingHours" name="Training hours" unit="h" />
                        <YAxis type="number" dataKey="score" name="Review score" domain={[0, 5]} />
                        <Tooltip cursor={{ strokeDasharray: '3 3' }} />
                        <Scatter data={d.scatter} fill="#8b5cf6" />
                      </ScatterChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
                <h3 className="mb-3 font-bold text-gray-900">Average review score by training hours</h3>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d.buckets}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="bucket" />
                      <YAxis domain={[0, 5]} />
                      <Tooltip formatter={(v: number, _k, item) => [`${v ?? '—'} (${item?.payload?.employees ?? 0} people)`, 'Avg score']} />
                      <Bar dataKey="avgScore" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-gray-200 bg-white p-3 shadow-sm">
              <h3 className="mb-3 font-bold text-gray-900">Spend and completions by month</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={d.trend}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" />
                    <YAxis yAxisId="spend" tickFormatter={(v) => money(v)} />
                    <YAxis yAxisId="count" orientation="right" allowDecimals={false} />
                    <Tooltip formatter={(v: number, k: string) => (k === 'Spend' ? money(v) : v)} />
                    <Legend />
                    <Bar yAxisId="spend" dataKey="spend" name="Spend" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                    <Line yAxisId="count" type="monotone" dataKey="completions" name="Completions" stroke="#10b981" strokeWidth={2} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}
      </LiveTabShell>
    </div>
  );
}
