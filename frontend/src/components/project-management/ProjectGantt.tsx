'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Gantt, Task, ViewMode } from 'gantt-task-react';
import 'gantt-task-react/dist/index.css';
import { Calendar, Plus, Download, Filter, Link2 } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import { apiError, ScheduleTask, taskService } from '@/services/pm-planning.service';

const STATUSES = ['not_started', 'in_progress', 'completed', 'on_hold'];
const PRIORITIES = ['low', 'medium', 'high', 'critical'];
const label = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
const iso = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const input = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm';

/**
 * Gantt chart of a project's tasks. Dragging a bar saves its dates, dragging
 * the progress handle saves progress, deleting removes the task, and the
 * dependency panel saves finish-to-start links (cycles are refused by the API).
 */
export function ProjectGantt({ projectId }: { projectId: string }) {
  const [rows, setRows] = useState<ScheduleTask[]>([]);
  const [viewMode, setViewMode] = useState<ViewMode>(ViewMode.Day);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState('all');
  const [showFilter, setShowFilter] = useState(false);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deps, setDeps] = useState<string[]>([]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      setRows(await taskService.list(projectId));
      setError(null);
    } catch (e) {
      setError(apiError(e, 'Failed to load tasks'));
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const selected = rows.find((r) => r.id === selectedId) ?? null;
  useEffect(() => setDeps(selected?.dependencies ?? []), [selected]);

  const visible = rows.filter((r) => statusFilter === 'all' || r.status === statusFilter);
  const ganttTasks: Task[] = useMemo(() => {
    const ids = new Set(visible.map((r) => r.id));
    const hasKids = new Set(visible.map((r) => r.parentTaskId).filter(Boolean) as string[]);
    return visible.map((t) => {
      const start = new Date(`${t.startDate ?? iso(new Date())}T00:00:00`);
      const endRaw = new Date(`${t.endDate ?? t.startDate ?? iso(new Date())}T00:00:00`);
      const end = endRaw <= start ? new Date(start.getTime() + 86_400_000) : endRaw;
      return {
        id: t.id,
        name: t.name,
        start,
        end,
        progress: t.progress,
        type: t.milestone ? 'milestone' : hasKids.has(t.id) ? 'project' : 'task',
        project: t.parentTaskId && ids.has(t.parentTaskId) ? t.parentTaskId : undefined,
        dependencies: (t.dependencies ?? []).filter((d) => ids.has(d)),
        hideChildren: collapsed.has(t.id),
        isDisabled: false,
        styles: {
          progressColor: t.status === 'completed' || t.progress >= 100 ? '#10b981' : '#3b82f6',
          progressSelectedColor: '#2563eb',
        },
      } as Task;
    });
  }, [visible, collapsed]);

  // load() clears the error once the GET succeeds, so a rejected change (a
  // cyclic dependency, say) is re-shown after the refresh.
  const persist = async (fn: () => Promise<unknown>) => {
    let failure: string | null = null;
    try {
      await fn();
    } catch (e) {
      failure = apiError(e, 'Save failed');
    }
    await load();
    if (failure) setError(failure);
  };

  const onDateChange = (task: Task) =>
    persist(() => taskService.update(task.id, { startDate: iso(task.start), endDate: iso(task.end) }));
  const onProgressChange = (task: Task) =>
    persist(() => taskService.update(task.id, { progress: Math.round(task.progress) }));
  const onDelete = (task: Task) => {
    if (!window.confirm(`Delete task: ${task.name}?`)) return;
    persist(() => taskService.remove(task.id));
  };

  const addTask = async () => {
    setBusy(true);
    setFormError(null);
    try {
      await taskService.create({
        projectId,
        name: form.name ?? '',
        startDate: form.startDate || undefined,
        endDate: form.endDate || undefined,
        status: form.status || 'not_started',
        priority: form.priority || 'medium',
        parentTaskId: form.parentTaskId || undefined,
        estimatedHours: form.estimatedHours ? Number(form.estimatedHours) : undefined,
        milestone: form.milestone === 'yes',
      });
      setAdding(false);
      await load();
    } catch (e) {
      setFormError(apiError(e, 'Could not add the task'));
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = () =>
    exportToCsv(
      'gantt-tasks',
      rows.map((t) => ({
        name: t.name,
        start: t.startDate,
        end: t.endDate,
        progress: t.progress,
        status: t.status,
        priority: t.priority,
        dependsOn: (t.dependencies ?? []).map((d) => rows.find((r) => r.id === d)?.name ?? d).join('; '),
      })) as unknown as Record<string, unknown>[],
    );

  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2 justify-end">
        <button
          onClick={() => {
            setForm({ status: 'not_started', priority: 'medium' });
            setFormError(null);
            setAdding(true);
          }}
          className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2"
        >
          <Plus className="h-4 w-4" />
          Add Task
        </button>
        <button
          onClick={() => setShowFilter((v) => !v)}
          className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2"
        >
          <Filter className="h-4 w-4" />
          Filter
        </button>
        {showFilter && (
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
            <option value="all">All statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {label(s)}
              </option>
            ))}
          </select>
        )}
        <button onClick={exportCsv} className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2">
          <Download className="h-4 w-4" />
          Export
        </button>
      </div>

      {error && <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

      <div className="bg-white p-3 rounded-lg border border-gray-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Calendar className="h-5 w-5 text-gray-500" />
          <span className="text-sm font-medium text-gray-700">View Mode:</span>
          {[ViewMode.Day, ViewMode.Week, ViewMode.Month].map((m) => (
            <button
              key={m}
              onClick={() => setViewMode(m)}
              className={`px-3 py-1.5 text-sm rounded-lg ${viewMode === m ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
            >
              {m}
            </button>
          ))}
        </div>
        <span className="text-sm text-gray-600">
          Total Tasks: {rows.length} · Completed: {rows.filter((t) => t.progress >= 100).length}
        </span>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        {loading && <div className="p-6 text-sm text-gray-500">Loading Gantt chart…</div>}
        {!loading && ganttTasks.length === 0 && (
          <div className="p-12 text-center text-gray-500">
            <p className="mb-3">No tasks scheduled yet.</p>
            <button
              onClick={() => {
                setForm({ status: 'not_started', priority: 'medium' });
                setAdding(true);
              }}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg"
            >
              Create First Task
            </button>
          </div>
        )}
        {!loading && ganttTasks.length > 0 && (
          <Gantt
            tasks={ganttTasks}
            viewMode={viewMode}
            onDateChange={onDateChange}
            onProgressChange={onProgressChange}
            onDelete={onDelete}
            onSelect={(task, isSelected) => setSelectedId(isSelected ? task.id : null)}
            onExpanderClick={(task) =>
              setCollapsed((c) => {
                const n = new Set(c);
                if (n.has(task.id)) n.delete(task.id);
                else n.add(task.id);
                return n;
              })
            }
            listCellWidth="200px"
            columnWidth={viewMode === ViewMode.Month ? 300 : viewMode === ViewMode.Week ? 250 : 65}
            ganttHeight={600}
            barBackgroundColor="#e5e7eb"
            barProgressColor="#3b82f6"
            barProgressSelectedColor="#2563eb"
            arrowColor="#6b7280"
            fontSize="14px"
            todayColor="rgba(239, 68, 68, 0.2)"
          />
        )}
      </div>

      {selected && (
        <div className="bg-white p-3 rounded-lg border border-gray-200 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-semibold text-gray-900">{selected.name}</h3>
            <span className="text-sm text-gray-500">
              {selected.startDate} – {selected.endDate} · {selected.progress}% · {label(selected.status)}
            </span>
          </div>
          <div className="flex flex-wrap gap-3 items-center">
            <label className="text-sm">
              Status{' '}
              <select
                value={selected.status}
                onChange={(e) => persist(() => taskService.update(selected.id, { status: e.target.value }))}
                className="px-2 py-1 border rounded"
              >
                {Array.from(new Set([...STATUSES, selected.status])).map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div>
            <p className="text-sm font-medium text-gray-700 flex items-center gap-1 mb-1">
              <Link2 className="h-4 w-4" /> Starts after (finish-to-start)
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-1">
              {rows
                .filter((r) => r.id !== selected.id)
                .map((r) => (
                  <label key={r.id} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={deps.includes(r.id)}
                      onChange={() => setDeps((d) => (d.includes(r.id) ? d.filter((x) => x !== r.id) : [...d, r.id]))}
                    />
                    {r.name}
                  </label>
                ))}
            </div>
            <button
              onClick={() => persist(() => taskService.update(selected.id, { dependencies: deps }))}
              className="mt-2 px-3 py-1.5 text-sm bg-blue-600 text-white rounded-lg"
            >
              Save dependencies
            </button>
          </div>
        </div>
      )}

      {adding && (
        <Shell title="Add Task" onClose={() => setAdding(false)} onSubmit={addTask} submitLabel="Add Task" busy={busy} error={formError} wide>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label className="text-sm md:col-span-2">
              Name *
              <input required className={input} value={form.name ?? ''} onChange={set('name')} />
            </label>
            <label className="text-sm">
              Start *
              <input required type="date" className={input} value={form.startDate ?? ''} onChange={set('startDate')} />
            </label>
            <label className="text-sm">
              End *
              <input required type="date" className={input} value={form.endDate ?? ''} onChange={set('endDate')} />
            </label>
            <label className="text-sm">
              Status
              <select className={input} value={form.status} onChange={set('status')}>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Priority
              <select className={input} value={form.priority} onChange={set('priority')}>
                {PRIORITIES.map((s) => (
                  <option key={s} value={s}>
                    {label(s)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Parent task
              <select className={input} value={form.parentTaskId ?? ''} onChange={set('parentTaskId')}>
                <option value="">— none —</option>
                {rows.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              Estimated hours
              <input type="number" min={0} className={input} value={form.estimatedHours ?? ''} onChange={set('estimatedHours')} />
            </label>
            <label className="text-sm">
              Milestone
              <select className={input} value={form.milestone ?? 'no'} onChange={set('milestone')}>
                <option value="no">No</option>
                <option value="yes">Yes</option>
              </select>
            </label>
          </div>
        </Shell>
      )}
    </div>
  );
}
