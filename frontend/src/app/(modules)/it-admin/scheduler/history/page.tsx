'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { ArrowLeft, Download, RefreshCw } from 'lucide-react';
import { ItAdminService, type ScheduledJobDto, type ScheduledJobRunDto } from '@/services/it-admin.service';
import { exportToCsv } from '@/lib/export';

/** Runs of the system's scheduled jobs (scheduled_job_runs, kept 30 days). */

const fmt = (v?: string | null) => (v ? dateTimeText(v) : '—');
const dur = (ms?: number | null) => (ms == null ? '—' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
const TONE: Record<string, string> = {
  done: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
  running: 'bg-blue-100 text-blue-700',
};

function HistoryView() {
  const params = useSearchParams();
  const [job, setJob] = useState(params.get('job') ?? '');
  const [status, setStatus] = useState('all');
  const [jobs, setJobs] = useState<ScheduledJobDto[]>([]);
  const [runs, setRuns] = useState<ScheduledJobRunDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [list, history] = await Promise.all([
        ItAdminService.getScheduledJobs(),
        ItAdminService.getScheduledJobRuns({ jobName: job || undefined, limit: '500' }),
      ]);
      setJobs(list);
      setRuns(history);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load run history');
      setRuns([]);
    } finally {
      setLoading(false);
    }
  }, [job]);

  useEffect(() => {
    load();
  }, [load]);

  const shown = runs.filter((r) => status === 'all' || r.status === status);

  const exportCsv = () =>
    exportToCsv('scheduled-job-runs', shown, [
      { key: 'jobName', label: 'Job' },
      { key: 'startedAt', label: 'Started' },
      { key: 'finishedAt', label: 'Finished' },
      { key: 'status', label: 'Status' },
      { key: 'durationMs', label: 'Duration (ms)' },
      { key: 'error', label: 'Error' },
    ]);

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2 w-full max-w-full">
      <div className="mb-3 flex items-center gap-2">
        <Link href="/it-admin/scheduler/jobs" className="p-2 hover:bg-gray-100 rounded-lg">
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </Link>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">Job Run History</h1>
          <p className="text-sm text-gray-600 mt-1">Every run of the scheduled jobs in the last 30 days</p>
        </div>
        <button onClick={exportCsv} disabled={!shown.length} className="px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm flex items-center gap-1 disabled:opacity-50">
          <Download className="w-4 h-4" /> Export CSV
        </button>
        <button onClick={load} className="px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 text-sm flex items-center gap-1">
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
      </div>

      {error && <div className="mb-3 rounded-lg bg-red-50 border border-red-200 px-4 py-2 text-sm text-red-700">{error}</div>}

      <div className="mb-2 flex flex-wrap items-center gap-3">
        <label className="text-sm text-gray-600">
          Job{' '}
          <select value={job} onChange={(e) => setJob(e.target.value)} className="border border-gray-300 rounded-lg px-2 py-1 text-sm">
            <option value="">All jobs</option>
            {jobs.map((j) => (
              <option key={j.jobName} value={j.jobName}>
                {j.jobName}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-gray-600">
          Status{' '}
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="border border-gray-300 rounded-lg px-2 py-1 text-sm">
            <option value="all">All</option>
            <option value="done">Succeeded</option>
            <option value="failed">Failed</option>
            <option value="running">Running</option>
          </select>
        </label>
        <span className="text-sm text-gray-500">{shown.length} runs</span>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-x-auto">
        {loading ? (
          <p className="p-4 text-sm text-gray-500">Loading run history...</p>
        ) : shown.length === 0 ? (
          <p className="p-4 text-sm text-gray-500">No runs recorded.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs text-gray-500">
              <tr>
                <th className="px-3 py-2">Job</th>
                <th className="px-3 py-2">Started</th>
                <th className="px-3 py-2">Finished</th>
                <th className="px-3 py-2">Duration</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Error</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={`${r.jobName}-${r.slot}`} className="border-t border-gray-100 align-top">
                  <td className="px-3 py-2 font-mono">{r.jobName}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmt(r.startedAt)}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmt(r.finishedAt)}</td>
                  <td className="px-3 py-2">{dur(r.durationMs)}</td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded-full text-xs ${TONE[r.status] ?? 'bg-gray-100 text-gray-700'}`}>{r.status}</span>
                  </td>
                  <td className="px-3 py-2 text-xs text-red-600">{r.error ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export default function JobHistoryPage() {
  return (
    <Suspense fallback={<p className="p-4 text-sm text-gray-500">Loading...</p>}>
      <HistoryView />
    </Suspense>
  );
}
