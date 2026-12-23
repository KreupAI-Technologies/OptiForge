'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, RefreshCw, Share2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import apiClient from '@/lib/api-client';
import { exportToCsv } from '@/lib/export';
import { ModalWrapper } from '@/components/ui/ModalWrapper';
import { LiveTabShell, StatCard, useLoader } from '@/components/ui/LiveTabShell';

interface StageItem { id: string; name: string; status: string; assignee: string | null; due: string | null; delay: number; blocked: boolean }
interface Stage {
  stage: string; tasks: number; done: number; blocked: number; overdue: number; progress: number;
  planned: number | null; actual: number | null; variance: number | null; delayDays: number;
  start: string | null; end: string | null; offset: number | null; duration: number | null; items: StageItem[];
}
interface WorkflowReport {
  asOf: string;
  summary: { tasks: number; done: number; open: number; overdue: number; blocked: number; onTimeRate: number | null; avgDelayDays: number | null; baselined: number };
  stages: Stage[];
  bottlenecks: Array<{ stage: string; delayDays: number; overdue: number; blocked: number; impact: 'High' | 'Medium' | 'Low'; worst: StageItem[] }>;
  throughput: Array<{ month: string; completed: number; due: number }>;
  assignees: Array<{ assignee: string; open: number; overdue: number; done: number; onTime: number | null }>;
}

async function loadReport(months: number): Promise<WorkflowReport> {
  try {
    return (await apiClient.get<WorkflowReport>('/project-management/schedule/workflow-report', { params: { months } })).data;
  } catch (err: any) {
    const msg = err?.response?.data?.message;
    throw new Error((Array.isArray(msg) ? msg.join('; ') : msg) || err?.message || 'Failed to load the workflow report');
  }
}

const IMPACT: Record<string, string> = { High: 'bg-red-100 text-red-700', Medium: 'bg-yellow-100 text-yellow-700', Low: 'bg-gray-100 text-gray-700' };
const dash = (v: number | null, unit = '') => (v === null ? '—' : `${v}${unit}`);

export default function ManufacturingWorkflowReportPage() {
  const router = useRouter();
  const [months, setMonths] = useState(6);
  const [stage, setStage] = useState<Stage | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const { data, loading, error, retry } = useLoader(() => loadReport(months), [months]);

  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareNote('Link copied to the clipboard');
    } catch {
      setShareNote(`Copy this link: ${window.location.href}`);
    }
  };
  const s = data?.summary;
  const maxEnd = Math.max(1, ...(data?.stages ?? []).map((x) => (x.offset ?? 0) + (x.duration ?? 0)));

  return (
    <div className="p-3 space-y-2">
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" type="button" onClick={() => router.back()} aria-label="Back">
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Workflow Report</h1>
            <p className="text-sm text-gray-500">Project schedule by phase: timing against baseline, hold-ups, throughput and load.</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select value={months} onChange={(e) => setMonths(Number(e.target.value))} className="h-8 rounded border border-gray-300 px-2 text-sm">
            <option value={3}>Last 3 months</option>
            <option value={6}>Last 6 months</option>
            <option value={12}>Last 12 months</option>
          </select>
          <Button variant="outline" type="button" onClick={retry}>
            <RefreshCw /> Refresh
          </Button>
          <Button variant="outline" type="button" onClick={share}>
            <Share2 /> Share
          </Button>
          <Button
            type="button"
            disabled={!data?.stages.length}
            onClick={() => exportToCsv('workflow-report', (data?.stages ?? []).map((x) => ({
              phase: x.stage, tasks: x.tasks, done: x.done, overdue: x.overdue, blocked: x.blocked, progress: x.progress,
              plannedDays: x.planned ?? '', actualDays: x.actual ?? '', varianceDays: x.variance ?? '', delayDays: x.delayDays,
            })))}
          >
            <Download /> Export
          </Button>
        </div>
      </div>
      {shareNote && <p className="rounded bg-blue-50 p-2 text-sm text-blue-700">{shareNote}</p>}

      <LiveTabShell
        title={data ? `As of ${data.asOf}` : 'Workflow'}
        description="Planned days use the saved baseline where there is one. Delay: done tasks against their planned end, open tasks against today."
        href="/project-management/schedule"
        hrefLabel="Schedule"
        loading={loading}
        error={error}
        empty={!!data && (data.stages ?? []).length === 0}
        emptyText="No schedule tasks yet. Add tasks with a phase on the project schedule."
        onRetry={retry}
      >
        {data && s && (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
              <StatCard label="Tasks" value={s.tasks} />
              <StatCard label="Done" value={s.done} tone="text-green-600" />
              <StatCard label="Overdue" value={s.overdue} tone={s.overdue ? 'text-red-600' : 'text-gray-900'} />
              <StatCard label="Blocked / on hold" value={s.blocked} tone={s.blocked ? 'text-orange-600' : 'text-gray-900'} />
              <StatCard label="Finished on plan" value={dash(s.onTimeRate, '%')} />
              <StatCard label="Avg delay when late" value={dash(s.avgDelayDays, ' d')} />
            </div>
            {s.baselined === 0 && (
              <p className="rounded bg-amber-50 p-2 text-sm text-amber-800">No baseline saved yet, so planned days are the current dates. Save a baseline on the schedule to track slippage.</p>
            )}

            <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
              <div className="rounded-lg border bg-white p-3">
                <h3 className="mb-2 font-semibold">Average task days by phase: planned vs actual</h3>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.stages}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="stage" tick={{ fontSize: 11 }} />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="planned" name="Planned days" fill="var(--chart-5)" />
                      <Bar dataKey="actual" name="Actual days" fill="var(--chart-1)" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="rounded-lg border bg-white p-3">
                <h3 className="mb-2 font-semibold">Tasks completed vs due by month</h3>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.throughput}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="month" />
                      <YAxis allowDecimals={false} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="due" name="Due (planned end)" fill="#cbd5e1" />
                      <Bar dataKey="completed" name="Completed" fill="var(--chart-4)" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border bg-white">
              <h3 className="border-b p-3 font-semibold">Phases (select one for its tasks)</h3>
              <DataGrid emptyText={null}>
                <thead className="text-gray-500">
                  <tr>
                    <th>Phase</th><th className="text-right">Tasks</th><th className="text-right">Done</th><th className="text-right">Progress</th>
                    <th className="text-right">Planned d</th><th className="text-right">Actual d</th><th className="text-right">Variance</th>
                    <th className="text-right">Overdue</th><th className="text-right">Blocked</th><th>Span</th>
                  </tr>
                </thead>
                <tbody>
                  {(data.stages ?? []).map((x) => (
                    <tr key={x.stage} onClick={() => setStage(x)} className="cursor-pointer border-t">
                      <td className="font-medium">{x.stage}</td>
                      <td className="text-right">{x.tasks}</td>
                      <td className="text-right">{x.done}</td>
                      <td className="text-right">{x.progress}%</td>
                      <td className="text-right">{dash(x.planned)}</td>
                      <td className="text-right">{dash(x.actual)}</td>
                      <td className={`text-right ${x.variance !== null && x.variance > 0 ? 'text-red-600' : ''}`}>{x.variance === null ? '—' : `${x.variance > 0 ? '+' : ''}${x.variance}`}</td>
                      <td className="text-right">{x.overdue}</td>
                      <td className="text-right">{x.blocked}</td>
                      <td>
                        <div className="relative h-3 w-40 rounded bg-gray-100">
                          {x.offset !== null && x.duration !== null && (
                            <div
                              className={`absolute h-3 rounded ${x.overdue || x.blocked ? 'bg-red-400' : x.done === x.tasks ? 'bg-green-500' : 'bg-blue-500'}`}
                              style={{ left: `${(x.offset / maxEnd) * 100}%`, width: `${Math.max(2, (x.duration / maxEnd) * 100)}%` }}
                              title={`${x.start} to ${x.end}`}
                            />
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>

            <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">
              <div className="rounded-lg border bg-white p-3">
                <h3 className="mb-2 font-semibold">Bottlenecks</h3>
                {(data.bottlenecks ?? []).length === 0 && <p className="text-sm text-gray-500">No phase is late or blocked.</p>}
                <div className="space-y-2">
                  {(data.bottlenecks ?? []).map((b) => (
                    <div key={b.stage} className="rounded border p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-medium">{b.stage}</span>
                        <span className={`rounded px-2 py-0.5 text-xs font-semibold ${IMPACT[b.impact]}`}>{b.impact}</span>
                      </div>
                      <p className="mt-1 text-xs text-gray-500">{b.delayDays} delay days · {b.overdue} overdue · {b.blocked} blocked</p>
                      <ul className="mt-2 space-y-0.5 text-xs text-gray-700">
                        {(b.worst ?? []).map((w) => (
                          <li key={w.id}>{w.name}{w.assignee ? ` (${w.assignee})` : ''}: {w.blocked ? `${w.status}` : `${w.delay} d late`}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-lg border bg-white p-3">
                <h3 className="mb-2 font-semibold">Load by assignee</h3>
                <DataGrid emptyText={null}>
                  <thead className="text-gray-500">
                    <tr><th>Assignee</th><th className="text-right">Open</th><th className="text-right">Overdue</th><th className="text-right">Done</th><th className="text-right">On plan</th></tr>
                  </thead>
                  <tbody>
                    {(data.assignees ?? []).map((a) => (
                      <tr key={a.assignee} className="border-t">
                        <td>{a.assignee}</td>
                        <td className="text-right">{a.open}</td>
                        <td className={`text-right ${a.overdue ? 'text-red-600' : ''}`}>{a.overdue}</td>
                        <td className="text-right">{a.done}</td>
                        <td className="text-right">{dash(a.onTime, '%')}</td>
                      </tr>
                    ))}
                  </tbody>
                </DataGrid>
              </div>
            </div>
          </div>
        )}
      </LiveTabShell>

      <ModalWrapper isOpen={!!stage} onClose={() => setStage(null)} title={stage ? `${stage.stage}: ${stage.tasks} tasks` : ''} size="lg">
        {stage && (
          <DataGrid emptyText={null}>
            <thead className="text-gray-500">
              <tr><th>Task</th><th>Status</th><th>Assignee</th><th>Due</th><th className="text-right">Delay</th></tr>
            </thead>
            <tbody>
              {(stage.items ?? []).map((i) => (
                <tr key={i.id} className="border-t">
                  <td>{i.name}</td>
                  <td>{i.status}</td>
                  <td>{i.assignee ?? '—'}</td>
                  <td>{i.due ?? '—'}</td>
                  <td className={`text-right ${i.delay ? 'text-red-600' : ''}`}>{i.delay ? `${i.delay} d` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        )}
      </ModalWrapper>
    </div>
  );
}
