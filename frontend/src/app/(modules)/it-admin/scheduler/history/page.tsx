'use client';

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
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
      <div className="mb-2 flex items-center gap-2">
        <Link href="/it-admin/scheduler/jobs" className={buttonVariants({ variant: 'ghost', size: 'icon' })}>
          <ArrowLeft />
        </Link>
        <div className="flex-1">
          <h1 className="text-xl font-semibold text-gray-900">Job Run History</h1>
          <p className="text-sm text-gray-600 mt-1">Every run of the scheduled jobs in the last 30 days</p>
        </div>
        <Button variant="outline" onClick={exportCsv} disabled={!shown.length}>
          <Download /> Export CSV
        </Button>
        <Button variant="outline" onClick={load}>
          <RefreshCw /> Refresh
        </Button>
      </div>

      {error && <div className="mb-2 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">{error}</div>}

      <div className="mb-2 flex flex-wrap items-center gap-3">
        <label className="text-sm text-gray-600">
          Job{' '}
          <select value={job} onChange={(e) => setJob(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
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
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 rounded border border-gray-300 px-2 text-sm">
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
          <p className="p-3 text-sm text-gray-500">Loading run history...</p>
        ) : shown.length === 0 ? (
          <p className="p-3 text-sm text-gray-500">No runs recorded.</p>
        ) : (
          <DataGrid emptyText={null}>
            <thead className="text-gray-500">
              <tr>
                <th>Job</th>
                <th>Started</th>
                <th>Finished</th>
                <th>Duration</th>
                <th>Status</th>
                <th>Error</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={`${r.jobName}-${r.slot}`} className="border-t align-top">
                  <td className="font-mono">{r.jobName}</td>
                  <td>{fmt(r.startedAt)}</td>
                  <td>{fmt(r.finishedAt)}</td>
                  <td>{dur(r.durationMs)}</td>
                  <td>
                    <span className={`px-1.5 py-0.5 rounded text-xs ${TONE[r.status] ?? 'bg-gray-100 text-gray-700'}`}>{r.status}</span>
                  </td>
                  <td className="text-red-600">{r.error ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        )}
      </div>
    </div>
  );
}

export default function JobHistoryPage() {
  return (
    <Suspense fallback={<p className="p-3 text-sm text-gray-500">Loading...</p>}>
      <HistoryView />
    </Suspense>
  );
}
