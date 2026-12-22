'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Clock, Play, RefreshCw, CheckCircle2, XCircle, AlertCircle, History } from 'lucide-react';
import { ItAdminService, type ScheduledJobDto } from '@/services/it-admin.service';

/**
 * The system's scheduled jobs: the background jobs that really run (overdue
 * invoices, payment reminders, report e-mails, SLA checks, ...), with their
 * schedule, next run and last result. Each firing runs on one server only.
 * Only a system administrator can start a job early, because jobs work
 * across all companies.
 */

const fmt = (v?: string | null) => (v ? dateTimeText(v) : '—');
const dur = (ms?: number | null) => (ms == null ? '—' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

const CRON_WORDS: Record<string, string> = {
  '0 * * * *': 'Every hour',
  '0 0-23/1 * * *': 'Every hour',
  '*/10 * * * *': 'Every 10 minutes',
  '0 */10 * * * *': 'Every 10 minutes',
  '*/30 * * * *': 'Every 30 minutes',
  '0 */30 * * * *': 'Every 30 minutes',
  '0 0 * * *': 'Daily at midnight',
  '0 0 0 * * *': 'Daily at midnight',
  '0 1 * * *': 'Daily at 1:00',
  '0 01 * * *': 'Daily at 1:00',
  '0 0 1 * * *': 'Daily at 1:00',
};

function StatusBadge({ status }: { status?: string }) {
  if (!status) return <span className="text-xs text-gray-500">Never run</span>;
  const tone =
    status === 'done'
      ? 'bg-green-100 text-green-700'
      : status === 'failed'
        ? 'bg-red-100 text-red-700'
        : 'bg-blue-100 text-blue-700';
  const Icon = status === 'done' ? CheckCircle2 : status === 'failed' ? XCircle : Clock;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${tone}`}>
      <Icon className="w-3 h-3" />
      {status === 'done' ? 'Succeeded' : status === 'failed' ? 'Failed' : 'Running'}
    </span>
  );
}

export default function ScheduledJobsPage() {
  const [jobs, setJobs] = useState<ScheduledJobDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [moduleFilter, setModuleFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setJobs(await ItAdminService.getScheduledJobs());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load scheduled jobs');
      setJobs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const modules = useMemo(() => Array.from(new Set(jobs.map((j) => j.module))).sort(), [jobs]);
  const shown = jobs.filter((j) => moduleFilter === 'all' || j.module === moduleFilter);
  const failing = jobs.filter((j) => j.lastRun?.status === 'failed').length;
  const runs = jobs.reduce((s, j) => s + (Number(j.runs30d) || 0), 0);
  const failed = jobs.reduce((s, j) => s + (Number(j.failed30d) || 0), 0);

  const runNow = async (job: ScheduledJobDto) => {
    if (!window.confirm(`Run ${job.jobName} now? It works across all companies.`)) return;
    setRunning(job.jobName);
    setError(null);
    setNotice(null);
    try {
      const res = await ItAdminService.runScheduledJob(job.jobName);
      setNotice(res.message);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to run the job');
    } finally {
      setRunning(null);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2 w-full max-w-full">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Scheduled Jobs</h1>
          <p className="text-sm text-gray-600 mt-1">
            Background jobs the system runs on a schedule. Each firing runs on one server only; history is kept for 30 days.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/it-admin/scheduler/history" className="px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm flex items-center gap-1">
            <History className="w-4 h-4" /> Run history
          </Link>
          <button onClick={load} className="px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm flex items-center gap-1">
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>
      </div>

      {error && <div className="mb-3 rounded-lg bg-red-50 border border-red-200 px-4 py-2 text-sm text-red-700">{error}</div>}
      {notice && <div className="mb-3 rounded-lg bg-green-50 border border-green-200 px-4 py-2 text-sm text-green-700">{notice}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <p className="text-xs text-gray-500">Jobs</p>
          <p className="text-2xl font-bold text-gray-900">{jobs.length}</p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <p className="text-xs text-gray-500">Last run failed</p>
          <p className={`text-2xl font-bold ${failing ? 'text-red-600' : 'text-gray-900'}`}>{failing}</p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <p className="text-xs text-gray-500">Runs, last 30 days</p>
          <p className="text-2xl font-bold text-gray-900">{runs}</p>
        </div>
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <p className="text-xs text-gray-500">Failed runs, last 30 days</p>
          <p className={`text-2xl font-bold ${failed ? 'text-red-600' : 'text-gray-900'}`}>{failed}</p>
        </div>
      </div>

      <div className="mb-2 flex items-center gap-2">
        <label className="text-sm text-gray-600">Module</label>
        <select value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} className="border border-gray-300 rounded-lg px-2 py-1 text-sm">
          <option value="all">All</option>
          {modules.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
        {loading ? (
          <p className="p-4 text-sm text-gray-500">Loading scheduled jobs...</p>
        ) : shown.length === 0 ? (
          <p className="p-4 text-sm text-gray-500">No scheduled jobs.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-3 py-2">Job</th>
                <th className="px-3 py-2">Schedule</th>
                <th className="px-3 py-2">Next run</th>
                <th className="px-3 py-2">Last run</th>
                <th className="px-3 py-2">Result</th>
                <th className="px-3 py-2">30 days</th>
                <th className="px-3 py-2">Avg time</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {shown.map((j) => (
                <tr key={j.jobName} className="border-t border-gray-100 align-top">
                  <td className="px-3 py-2">
                    <p className="font-mono text-gray-900">{j.jobName}</p>
                    <p className="text-xs text-gray-500">{j.module}</p>
                  </td>
                  <td className="px-3 py-2">
                    {j.cron ? CRON_WORDS[j.cron] ?? <span className="font-mono">{j.cron}</span> : '—'}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmt(j.nextRun)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmt(j.lastRun?.startedAt)}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={j.lastRun?.status} />
                    {j.lastRun?.error && (
                      <p className="mt-1 text-xs text-red-600 flex items-start gap-1">
                        <AlertCircle className="w-3 h-3 mt-0.5 flex-shrink-0" />
                        {j.lastRun.error}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {j.runs30d} runs{j.failed30d ? <span className="text-red-600">, {j.failed30d} failed</span> : null}
                  </td>
                  <td className="px-3 py-2">{dur(j.avgDurationMs)}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    <Link href={`/it-admin/scheduler/history?job=${encodeURIComponent(j.jobName)}`} className="text-xs text-blue-600 hover:underline mr-3">
                      History
                    </Link>
                    <button
                      onClick={() => runNow(j)}
                      disabled={running === j.jobName}
                      title="System administrators only"
                      className="inline-flex items-center gap-1 px-2 py-1 text-xs border border-gray-300 rounded hover:bg-gray-50 disabled:opacity-50"
                    >
                      <Play className="w-3 h-3" /> {running === j.jobName ? 'Running...' : 'Run now'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
