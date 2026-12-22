'use client';

import { dateText, dateTimeText } from '@/lib/date-text';
import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, ArrowLeft, CheckCircle, Copy, Database, HardDrive, Play, RefreshCw, Trash2, XCircle } from 'lucide-react';
import {
  BackupRecordDto,
  CleanupDuplicateGroupDto,
  CleanupTaskDto,
  ItAdminService,
} from '@/services/it-admin.service';

const impactStyle: Record<string, string> = {
  low: 'bg-green-100 text-green-700',
  medium: 'bg-yellow-100 text-yellow-700',
  high: 'bg-red-100 text-red-700',
};

export default function DatabaseCleanupPage() {
  const router = useRouter();
  const [tasks, setTasks] = useState<CleanupTaskDto[]>([]);
  const [history, setHistory] = useState<BackupRecordDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<{ task: CleanupTaskDto; groups: CleanupDuplicateGroupDto[] } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [rows, records] = await Promise.all([
        ItAdminService.getCleanupTasks(),
        ItAdminService.getBackupRecords({ type: 'cleanup' }).catch(() => [] as BackupRecordDto[]),
      ]);
      setTasks(rows ?? []);
      setHistory(records ?? []);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const purgeTasks = tasks.filter((t) => t.action === 'purge');
  const reviewTasks = tasks.filter((t) => t.action === 'review');
  const runnable = (t: CleanupTaskDto) => t.enabled && Number(t.recordCount) > 0;

  const toggleSelected = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const toggleEnabled = async (task: CleanupTaskDto) => {
    try {
      const updated = await ItAdminService.setCleanupTaskEnabled(task.id, !task.enabled);
      setTasks((list) => list.map((t) => (t.id === task.id ? { ...t, ...updated, action: t.action } : t)));
      if (task.enabled) setSelected((s) => s.filter((x) => x !== task.id));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const runSelected = async () => {
    setRunning(true);
    setError('');
    let total = 0;
    const failures: string[] = [];
    for (const id of selected) {
      try {
        total += (await ItAdminService.runCleanupTask(id)).recordsAffected;
      } catch (e) {
        failures.push((e as Error).message);
      }
    }
    setRunning(false);
    setConfirming(false);
    setSelected([]);
    setNotice(`Deleted ${total.toLocaleString()} rows.`);
    if (failures.length) setError(failures.join('; '));
    await load();
  };

  const openReport = async (task: CleanupTaskDto) => {
    try {
      setReport(await ItAdminService.getCleanupReport(task.id));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const selectedTasks = tasks.filter((t) => selected.includes(t.id));
  const selectedRows = selectedTasks.reduce((n, t) => n + Number(t.recordCount), 0);
  const purgeRows = purgeTasks.reduce((n, t) => n + Number(t.recordCount), 0);
  const duplicateRecords = reviewTasks.reduce((n, t) => n + Number(t.recordCount), 0);

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2 w-full max-w-full space-y-3">
      <div className="flex items-center gap-2">
        <button onClick={() => router.back()} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Back">
          <ArrowLeft className="w-5 h-5 text-gray-600" />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-gray-900">Database Cleanup</h1>
          <p className="text-sm text-gray-500 mt-1">
            Counts are measured now for your company. Purges delete only rows that are safe to drop; duplicate checks
            only list records for you to review.
          </p>
        </div>
        <button onClick={load} className="p-2 hover:bg-gray-100 rounded-lg" aria-label="Refresh">
          <RefreshCw className={`w-5 h-5 text-gray-600 ${loading ? 'animate-spin' : ''}`} />
        </button>
        <button
          onClick={() => setConfirming(true)}
          disabled={selected.length === 0}
          className="px-5 py-2.5 bg-red-600 text-white rounded-lg hover:bg-red-700 font-medium flex items-center gap-2 disabled:bg-gray-300 disabled:cursor-not-allowed"
        >
          <Play className="w-4 h-4" />
          Run cleanup {selected.length > 0 && `(${selected.length})`}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-lg border border-red-200 bg-red-50 text-sm text-red-700">
          <XCircle className="w-4 h-4 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2 p-3 rounded-lg border border-green-200 bg-green-50 text-sm text-green-700">
          <CheckCircle className="w-4 h-4 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
        <Stat icon={<Trash2 className="w-6 h-6 text-purple-600" />} label="Rows that can be purged" value={purgeRows.toLocaleString()} />
        <Stat icon={<Copy className="w-6 h-6 text-orange-600" />} label="Records in duplicate groups" value={duplicateRecords.toLocaleString()} />
        <Stat
          icon={<Database className="w-6 h-6 text-blue-600" />}
          label="Last cleanup"
          value={history[0]?.completedAt ? dateText(history[0].completedAt) : 'Never'}
        />
      </div>

      <section className="bg-white rounded-xl border border-gray-200 p-3">
        <h2 className="font-semibold text-gray-900 mb-2">Purges</h2>
        {loading && !tasks.length ? (
          <p className="text-sm text-gray-500">Measuring…</p>
        ) : (
          <div className="space-y-2">
            {purgeTasks.map((task) => (
              <div key={task.id} className={`border rounded-lg p-3 ${selected.includes(task.id) ? 'border-blue-500 bg-blue-50' : 'border-gray-200'}`}>
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    className="mt-1"
                    checked={selected.includes(task.id)}
                    disabled={!runnable(task)}
                    onChange={() => toggleSelected(task.id)}
                    aria-label={`Select ${task.name}`}
                  />
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-medium text-gray-900">{task.name}</h3>
                      <span className={`px-2 py-0.5 text-xs rounded ${impactStyle[task.impact] ?? impactStyle.low}`}>{task.impact} impact</span>
                    </div>
                    <p className="text-sm text-gray-600 mt-1">{task.description}</p>
                    <div className="flex flex-wrap gap-4 text-xs text-gray-600 mt-2">
                      <span>
                        Rows now: <strong>{Number(task.recordCount).toLocaleString()}</strong>
                      </span>
                      <span className="flex items-center gap-1">
                        <HardDrive className="w-3 h-3" /> {task.estimatedSpace || '0 B'}
                      </span>
                      <span>
                        Last run:{' '}
                        {task.lastRunAt
                          ? `${dateTimeText(task.lastRunAt)} (${Number(task.recordsAffected).toLocaleString()} rows)`
                          : 'never'}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => toggleEnabled(task)}
                    className={`px-3 py-1 text-xs rounded-lg border ${task.enabled ? 'border-green-300 text-green-700 bg-green-50' : 'border-gray-300 text-gray-600'}`}
                  >
                    {task.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="bg-white rounded-xl border border-gray-200 p-3">
        <h2 className="font-semibold text-gray-900 mb-2">Duplicate checks</h2>
        <div className="space-y-2">
          {reviewTasks.map((task) => (
            <div key={task.id} className="border border-gray-200 rounded-lg p-3 flex items-start gap-3">
              <div className="flex-1">
                <h3 className="font-medium text-gray-900">{task.name}</h3>
                <p className="text-sm text-gray-600 mt-1">{task.description}</p>
                <p className="text-xs text-gray-600 mt-2">
                  Records involved: <strong>{Number(task.recordCount).toLocaleString()}</strong>
                </p>
              </div>
              <button
                onClick={() => openReport(task)}
                disabled={Number(task.recordCount) === 0}
                className="px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
              >
                Review
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white rounded-xl border border-gray-200 p-3">
        <h2 className="font-semibold text-gray-900 mb-2">Cleanup history</h2>
        {history.length === 0 ? (
          <p className="text-sm text-gray-500">No cleanups run yet.</p>
        ) : (
          <table className="min-w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500">
                <th className="py-1">Task</th>
                <th className="py-1">Result</th>
                <th className="py-1">Finished</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id} className="border-t border-gray-100">
                  <td className="py-1">{h.name}</td>
                  <td className="py-1">{h.size ?? ''}</td>
                  <td className="py-1">{h.completedAt ? dateTimeText(h.completedAt) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {confirming && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-5">
            <div className="flex items-center gap-2 mb-3">
              <AlertTriangle className="w-6 h-6 text-red-600" />
              <h2 className="text-lg font-semibold">Delete {selectedRows.toLocaleString()} rows?</h2>
            </div>
            <ul className="text-sm text-gray-700 list-disc pl-5 mb-3">
              {selectedTasks.map((t) => (
                <li key={t.id}>
                  {t.name}: {Number(t.recordCount).toLocaleString()} rows
                </li>
              ))}
            </ul>
            <p className="text-sm text-gray-600 mb-4">This cannot be undone. Take a company export first if you may need these rows.</p>
            <div className="flex gap-2">
              <button
                onClick={runSelected}
                disabled={running}
                className="flex-1 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50"
              >
                {running ? 'Deleting…' : 'Delete'}
              </button>
              <button onClick={() => setConfirming(false)} disabled={running} className="flex-1 px-4 py-2 border border-gray-300 rounded-lg">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {report && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl max-w-2xl w-full p-5 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold">{report.task.name}</h2>
              <button onClick={() => setReport(null)} className="p-1 hover:bg-gray-100 rounded" aria-label="Close">
                <XCircle className="w-5 h-5 text-gray-500" />
              </button>
            </div>
            <div className="overflow-y-auto space-y-2">
              {(report.groups ?? []).length === 0 && <p className="text-sm text-gray-500">No duplicates now.</p>}
              {(report.groups ?? []).map((g, i) => (
                <div key={i} className="border border-gray-200 rounded-lg p-2">
                  <p className="text-xs text-gray-500">
                    Same {g.match}: <span className="font-medium text-gray-800">{g.value}</span>
                  </p>
                  <ul className="text-sm mt-1">
                    {(g.records ?? []).map((r) => (
                      <li key={r.id}>
                        <span className="font-mono text-xs text-gray-600">{r.code}</span> {r.name}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-3 flex items-center gap-3">
      <div className="p-3 bg-gray-50 rounded-lg">{icon}</div>
      <div>
        <p className="text-sm text-gray-600">{label}</p>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
      </div>
    </div>
  );
}
