'use client';

import { useMemo, useState } from 'react';
import { BarChart3, Download, Search } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { exportToCsv } from '@/lib/export';
import { LiveTabShell, StatCard, money, useLoader } from '@/components/ui/LiveTabShell';
import { getProjectPerformance, ProjectHealth } from '@/services/project-performance.service';

const STATUS_STYLE: Record<ProjectHealth, string> = {
  'on-track': 'bg-green-50 text-green-700',
  'at-risk': 'bg-yellow-50 text-yellow-700',
  critical: 'bg-red-50 text-red-700',
  'not-started': 'bg-gray-50 text-gray-600',
  closed: 'bg-blue-50 text-blue-700',
};
const idx = (v: number | null) => (v === null ? '—' : v.toFixed(2));
const idxTone = (v: number | null) => (v === null ? 'text-gray-400' : v >= 1 ? 'text-green-600' : v >= 0.9 ? 'text-yellow-600' : 'text-red-600');
const pct = (v: number | null) => (v === null ? '—' : `${v}%`);

export default function PerformanceMetricsPage() {
  const { data, loading, error, retry } = useLoader(getProjectPerformance);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | ProjectHealth>('all');

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.projects ?? []).filter(
      (p) =>
        (status === 'all' || p.status === status) &&
        (!q || (p.projectCode ?? '').toLowerCase().includes(q) || (p.projectName ?? '').toLowerCase().includes(q)),
    );
  }, [data, search, status]);
  const s = data?.summary;

  return (
    <div className="space-y-3 p-6">
      <div>
        <h1 className="flex items-center gap-2 text-3xl font-bold text-gray-800">
          <BarChart3 className="h-8 w-8 text-teal-600" />
          Performance Metrics
        </h1>
        <p className="mt-2 text-gray-600">
          Schedule and cost indices, milestones, quality inspections and open issues for every project.
        </p>
      </div>

      <LiveTabShell
        title={data ? `As of ${data.asOf}` : 'Project performance'}
        description="SPI = progress ÷ share of the planned window elapsed. CPI = (progress × budget) ÷ actual cost. Blank when the dates, budget or cost are missing."
        href="/projects/tracking"
        hrefLabel="Project tracking"
        loading={loading}
        error={error}
        empty={!!data && (data.projects ?? []).length === 0}
        emptyText="No projects yet."
        onRetry={retry}
      >
        {s && data && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-8">
              <StatCard label="Live projects" value={s.live} />
              <StatCard label="On track" value={s.onTrack} tone="text-green-600" />
              <StatCard label="At risk" value={s.atRisk} tone="text-yellow-600" />
              <StatCard label="Critical" value={s.critical} tone="text-red-600" />
              <StatCard label="Avg SPI" value={idx(s.avgSPI)} tone={idxTone(s.avgSPI)} />
              <StatCard label="Avg CPI" value={idx(s.avgCPI)} tone={idxTone(s.avgCPI)} />
              <StatCard label="Milestones on time" value={pct(s.milestoneOnTime)} />
              <StatCard label="Inspection pass rate" value={pct(s.qualityPassRate)} />
            </div>

            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <h3 className="mb-3 font-semibold text-gray-900">Portfolio indicators</h3>
              <div className="grid grid-cols-1 gap-x-8 gap-y-2 text-sm md:grid-cols-2">
                {[
                  ['Cost variance (EV − actual cost)', s.costVariance === null ? '—' : `${money(s.costVariance)}${s.costVariancePct !== null ? ` (${s.costVariancePct}%)` : ''}`],
                  ['Milestones overdue', s.milestonesOverdue],
                  ['Milestones judged for on-time', s.milestonesJudged],
                  ['Defects per inspection', s.defectsPerInspection ?? '—'],
                  ['Critical defects found', s.criticalDefects],
                  ['Open issues (high priority)', `${s.openIssues} (${s.openHighIssues})`],
                  ['Tasks closed per week (last 8 weeks)', s.tasksClosedPerWeek],
                ].map(([k, v]) => (
                  <div key={String(k)} className="flex justify-between border-b border-gray-100 py-1">
                    <span className="text-gray-600">{k}</span>
                    <span className="font-medium text-gray-900">{v}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 bg-white p-3">
              <div className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search project code or name" className="w-full rounded-lg border border-gray-300 py-2 pl-9 pr-3 text-sm" />
              </div>
              <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} className="rounded-lg border border-gray-300 px-3 py-2 text-sm">
                <option value="all">All health states</option>
                <option value="on-track">On track</option>
                <option value="at-risk">At risk</option>
                <option value="critical">Critical</option>
                <option value="not-started">Not started</option>
                <option value="closed">Closed</option>
              </select>
              <button
                type="button"
                disabled={!rows.length}
                onClick={() => exportToCsv('project-performance', rows.map((r) => ({
                  code: r.projectCode, name: r.projectName, health: r.status, progress: r.progress, planned: r.plannedProgress ?? '',
                  spi: r.spi ?? '', cpi: r.cpi ?? '', budget: r.budget, actualCost: r.actualCost, milestonesOnTime: r.milestonesOnTime ?? '',
                  milestonesOverdue: r.milestonesOverdue, passRate: r.qualityPassRate ?? '', defects: r.defects, openIssues: r.openIssues,
                })))}
                className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-3 py-2 text-sm hover:bg-gray-50 disabled:opacity-50"
              >
                <Download className="h-4 w-4" /> Export
              </button>
            </div>

            <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                  <tr>
                    <th className="p-3">Project</th>
                    <th className="p-3 text-right">Progress / planned</th>
                    <th className="p-3 text-right">SPI</th>
                    <th className="p-3 text-right">CPI</th>
                    <th className="p-3 text-right">Milestones on time</th>
                    <th className="p-3 text-right">Overdue</th>
                    <th className="p-3 text-right">Pass rate</th>
                    <th className="p-3 text-right">Open issues</th>
                    <th className="p-3">Health</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-t">
                      <td className="p-3">
                        <div className="font-medium text-gray-900">{r.projectName}</div>
                        <div className="text-xs text-gray-500">{r.projectCode} · {r.projectStatus || 'no status'}</div>
                      </td>
                      <td className="p-3 text-right">{r.progress}% / {r.plannedProgress === null ? '—' : `${r.plannedProgress}%`}</td>
                      <td className={`p-3 text-right font-semibold ${idxTone(r.spi)}`}>{idx(r.spi)}</td>
                      <td className={`p-3 text-right font-semibold ${idxTone(r.cpi)}`}>{idx(r.cpi)}</td>
                      <td className="p-3 text-right">{pct(r.milestonesOnTime)} <span className="text-xs text-gray-400">({r.milestonesDone}/{r.milestones})</span></td>
                      <td className={`p-3 text-right ${r.milestonesOverdue ? 'text-red-600' : ''}`}>{r.milestonesOverdue}</td>
                      <td className="p-3 text-right">{pct(r.qualityPassRate)}{r.defects ? <span className="text-xs text-gray-400"> · {r.defects} defects</span> : null}</td>
                      <td className="p-3 text-right">{r.openIssues}{r.openHighIssues ? <span className="text-xs text-red-600"> ({r.openHighIssues} high)</span> : null}</td>
                      <td className="p-3">
                        <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_STYLE[r.status]}`}>{r.status}</span>
                        {(r.reasons ?? []).length > 0 && <div className="mt-1 text-xs text-gray-500">{(r.reasons ?? []).join(', ')}</div>}
                      </td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={9} className="p-4 text-center text-gray-500">No projects match.</td></tr>}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
              <div className="rounded-lg border border-gray-200 bg-white p-4">
                <h3 className="mb-3 font-semibold text-gray-900">Tasks closed per week</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.velocity}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Bar dataKey="tasksClosed" name="Tasks closed" fill="#0d9488" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="rounded-lg border border-gray-200 bg-white p-4">
                <h3 className="mb-3 font-semibold text-gray-900">Inspection quality by month</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data.quality}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="month" />
                      <YAxis yAxisId="rate" domain={[0, 100]} unit="%" />
                      <YAxis yAxisId="count" orientation="right" allowDecimals={false} />
                      <Tooltip />
                      <Legend />
                      <Bar yAxisId="count" dataKey="defects" name="Defects" fill="#f87171" radius={[4, 4, 0, 0]} />
                      <Line yAxisId="rate" dataKey="passRate" name="Pass rate %" stroke="#0d9488" strokeWidth={2} connectNulls />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="rounded-lg border border-gray-200 bg-white p-4">
                <h3 className="mb-3 font-semibold text-gray-900">SPI and CPI by project status</h3>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.byStage}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="stage" tick={{ fontSize: 11 }} />
                      <YAxis />
                      <Tooltip formatter={(v: any, name: any, item: any) => [v ?? '—', `${name} (${item?.payload?.projects ?? 0} projects)`]} />
                      <Legend />
                      <Bar dataKey="avgSPI" name="Avg SPI" fill="#3b82f6" />
                      <Bar dataKey="avgCPI" name="Avg CPI" fill="#10b981" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>
        )}
      </LiveTabShell>
    </div>
  );
}
