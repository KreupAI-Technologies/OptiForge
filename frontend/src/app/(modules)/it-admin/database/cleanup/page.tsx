'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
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
    <div className="p-3 space-y-2">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router.back()} aria-label="Back">
          <ArrowLeft />
        </Button>
        <div className="flex-1">
          <h1 className="text-xl font-semibold text-gray-900">Database Cleanup</h1>
          <p className="text-sm text-gray-500 mt-1">
            Counts are measured now for your company. Purges delete only rows that are safe to drop; duplicate checks
            only list records for you to review.
          </p>
        </div>
        <Button variant="ghost" size="icon" onClick={load} aria-label="Refresh">
          <RefreshCw className={`w-5 h-5 text-gray-600 ${loading ? 'animate-spin' : ''}`} />
        </Button>
        <Button
          variant="destructive"
          onClick={() => setConfirming(true)}
          disabled={selected.length === 0}
        >
          <Play />
          Run cleanup {selected.length > 0 && `(${selected.length})`}
        </Button>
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
        <Stat icon={<Trash2 className="w-4 h-4 text-purple-600" />} label="Rows that can be purged" value={purgeRows.toLocaleString()} />
        <Stat icon={<Copy className="w-4 h-4 text-orange-600" />} label="Records in duplicate groups" value={duplicateRecords.toLocaleString()} />
        <Stat
          icon={<Database className="w-4 h-4 text-blue-600" />}
          label="Last cleanup"
          value={history[0]?.completedAt ? dateText(history[0].completedAt) : 'Never'}
        />
      </div>

      <section className="bg-white rounded-lg border border-gray-200 p-3">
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
                    <div className="flex flex-wrap gap-3 text-xs text-gray-600 mt-2">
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

      <section className="bg-white rounded-lg border border-gray-200 p-3">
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
              <Button
                variant="outline"
                size="sm"
                onClick={() => openReport(task)}
                disabled={Number(task.recordCount) === 0}
              >
                Review
              </Button>
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white rounded-lg border border-gray-200 p-3">
        <h2 className="font-semibold text-gray-900 mb-2">Cleanup history</h2>
        {history.length === 0 ? (
          <p className="text-sm text-gray-500">No cleanups run yet.</p>
        ) : (
          <DataGrid emptyText={null}>
            <thead>
              <tr className="text-gray-500">
                <th>Task</th>
                <th>Result</th>
                <th>Finished</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h) => (
                <tr key={h.id} className="border-t">
                  <td>{h.name}</td>
                  <td>{h.size ?? ''}</td>
                  <td>{h.completedAt ? dateTimeText(h.completedAt) : ''}</td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        )}
      </section>

      {confirming && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg max-w-md w-full p-3">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle className="w-4 h-4 text-red-600" />
              <h2 className="text-base font-semibold">Delete {selectedRows.toLocaleString()} rows?</h2>
            </div>
            <ul className="text-sm text-gray-700 list-disc pl-5 mb-3">
              {selectedTasks.map((t) => (
                <li key={t.id}>
                  {t.name}: {Number(t.recordCount).toLocaleString()} rows
                </li>
              ))}
            </ul>
            <p className="text-sm text-gray-600 mb-2">This cannot be undone. Take a company export first if you may need these rows.</p>
            <div className="flex gap-2">
              <Button
                variant="destructive"
                onClick={runSelected}
                disabled={running}
                className="flex-1"
              >
                {running ? 'Deleting…' : 'Delete'}
              </Button>
              <Button variant="outline" onClick={() => setConfirming(false)} disabled={running} className="flex-1">
                Cancel
              </Button>
            </div>
          </div>
        </div>
      )}

      {report && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg max-w-2xl w-full p-3 max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-semibold">{report.task.name}</h2>
              <Button variant="ghost" size="icon" onClick={() => setReport(null)} aria-label="Close">
                <XCircle />
              </Button>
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
    <div className="bg-white rounded-lg border border-gray-200 p-3 flex items-center gap-3">
      <div className="p-3 bg-gray-50 rounded-lg">{icon}</div>
      <div>
        <p className="text-sm text-gray-600">{label}</p>
        <p className="text-xl font-semibold text-gray-900">{value}</p>
      </div>
    </div>
  );
}
