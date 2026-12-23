'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import React, { useEffect, useState } from 'react';
import { projectManagementService } from '@/services/ProjectManagementService';
import { Shell } from '@/components/sales/DialogShell';
import { Clock, User, Calendar, CheckCircle2, AlertTriangle, ArrowUpRight, Search, Filter } from 'lucide-react';

interface Task {
    id: string;
    name: string;
    project: string;
    assignee: string;
    targetDate: string;
    status: 'In Progress' | 'Completed' | 'Pending Review' | 'Delayed';
    progress: number;
}

export default function DesignerWorkloadPage() {
    const [tasks, setTasks] = useState<Task[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [showFilter, setShowFilter] = useState(false);
    const [statusFilter, setStatusFilter] = useState('All');
    const [editing, setEditing] = useState<Task | null>(null);
    const [busy, setBusy] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    const visible = tasks.filter((t) => {
        const q = search.toLowerCase();
        const hit = !q || [t.name, t.project, t.assignee].some((v) => v.toLowerCase().includes(q));
        return hit && (statusFilter === 'All' || t.status === statusFilter);
    });
    const active = tasks.filter((t) => t.status !== 'Completed');
    const assignees = new Set(active.map((t) => t.assignee).filter(Boolean));
    const done = tasks.filter((t) => t.status === 'Completed').length;

    const saveTask = async () => {
        if (!editing) return;
        setBusy(true);
        setSaveError(null);
        try {
            const saved = await projectManagementService.updateDesignerTask(editing.id, {
                status: editing.status,
                progress: editing.progress,
                targetDate: editing.targetDate,
            } as any);
            if (!saved) throw new Error('Save failed');
            setTasks((ts) => ts.map((t) => (t.id === editing.id ? editing : t)));
            setEditing(null);
        } catch (e) {
            setSaveError(e instanceof Error ? e.message : 'Save failed');
        } finally {
            setBusy(false);
        }
    };

    useEffect(() => {
        let active = true;
        (async () => {
            try {
                setLoading(true);
                const rows = await projectManagementService.listDesignerTasks();
                if (!active) return;
                if (rows && rows.length > 0) {
                    setTasks(rows.map((r) => ({
                        id: r.id,
                        name: r.name || '',
                        project: r.project || '',
                        assignee: r.assignee || '',
                        targetDate: r.targetDate || '',
                        status: (r.status as Task['status']) || 'Pending Review',
                        progress: r.progress ?? 0,
                    })));
                }
                setError(null);
            } catch (e) {
                if (active) setError('Failed to load workload tasks');
            } finally {
                if (active) setLoading(false);
            }
        })();
        return () => { active = false; };
    }, []);

    return (
        <div className="p-3 space-y-2">
            {error && (
                <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-3 py-2 rounded-lg">{error}</div>
            )}
            {loading && (
                <div className="bg-slate-50 border border-slate-200 text-slate-500 text-xs font-semibold px-3 py-2 rounded-lg">Loading tasks…</div>
            )}
            {/* Header */}
            <div className="flex items-center justify-between bg-white p-3 rounded-lg border border-gray-100">
                <div className="flex items-center gap-3">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 leading-none">Engineering Workload</h1>
                        <p className="text-xs text-gray-400 font-semibold mt-1">Global Design Capacity | Phase 3.6</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search tasks or engineers..."
                            className="h-8 pl-8 bg-slate-50 w-64 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => setShowFilter((v) => !v)}
                        title="Filter by status"
                    >
                        <Filter />
                    </Button>
                    {showFilter && (
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        >
                            {['All', 'In Progress', 'Pending Review', 'Delayed', 'Completed'].map((s) => (
                                <option key={s} value={s}>{s}</option>
                            ))}
                        </select>
                    )}
                </div>
            </div>

            {/* Metrics Overview */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                {[
                    { label: 'Total Active Tasks', value: String(active.length), icon: CheckCircle2, color: 'text-blue-600', bg: 'bg-blue-50' },
                    { label: 'Delayed Tasks', value: String(tasks.filter((t) => t.status === 'Delayed').length), icon: AlertTriangle, color: 'text-rose-600', bg: 'bg-rose-50' },
                    { label: 'Avg. Load / Designer', value: assignees.size ? (active.length / assignees.size).toFixed(1) : '0', icon: User, color: 'text-indigo-600', bg: 'bg-indigo-50' },
                    { label: 'Completed', value: tasks.length ? `${percentOf(done, tasks.length)}%` : '0%', icon: Clock, color: 'text-emerald-600', bg: 'bg-emerald-50' },
                ].map((stat, idx) => (
                    <div key={idx} className="bg-white p-3 rounded-lg border border-gray-100 flex items-center justify-between">
                        <div>
                            <div className="text-xs font-semibold text-gray-400 capitalize">{stat.label}</div>
                            <div className={`text-xl font-semibold mt-1 ${stat.color}`}>{stat.value}</div>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <stat.icon className="h-4 w-4" />
                        </div>
                    </div>
                ))}
            </div>

            {/* Task Table */}
            <div className="bg-white rounded-lg border border-gray-100 overflow-hidden">
                <div className="p-3 border-b border-gray-50 flex items-center justify-between">
                    <h2 className="text-base font-semibold text-slate-500">Live Task Stream</h2>
                    <span className="text-xs font-semibold text-rose-600 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-100 italic">Auto-Sync Active</span>
                </div>
                <div className="overflow-x-auto">
                    <DataGrid search={false}>
                        <thead>
                            <tr className="bg-slate-50/50">
                                <th>Task Details</th>
                                <th>Assignee</th>
                                <th>Progress</th>
                                <th>Target Date</th>
                                <th className="text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {visible.map(task => (
                                <tr key={task.id} className="group">
                                    <td>
                                        <div className="space-y-1">
                                            <div className="text-xs font-semibold text-gray-900 group-hover:text-rose-600 transition-colors">{task.name}</div>
                                            <div className="text-xs text-gray-400 font-semibold">{task.project}</div>
                                        </div>
                                    </td>
                                    <td>
                                        <div className="flex items-center gap-2">
                                            <div className="w-6 h-6 rounded-full bg-slate-200 flex items-center justify-center text-xs font-semibold text-slate-500">
                                                {(task.assignee ?? '').split(' ').map(n => n[0]).join('')}
                                            </div>
                                            <span className="text-xs font-semibold text-gray-700">{task.assignee}</span>
                                        </div>
                                    </td>
                                    <td className="w-48">
                                        <div className="space-y-2">
                                            <div className="flex justify-between text-xs font-semibold text-gray-400 capitalize">
                                                <span>{task.status}</span>
                                                <span>{task.progress}%</span>
                                            </div>
                                            <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full rounded-full ${task.status === 'Delayed' ? 'bg-rose-500' : 'bg-rose-500'
                                                        }`}
                                                    style={{ width: `${task.progress}%` }}
                                                />
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        <div className={`flex items-center gap-2 text-xs font-semibold ${task.status === 'Delayed' ? 'text-rose-600 animate-pulse' : 'text-gray-600'}`}>
                                            <Calendar className="w-3.5 h-3.5" />
                                            {task.targetDate}
                                        </div>
                                    </td>
                                    <td className="text-right">
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            onClick={() => { setSaveError(null); setEditing(task); }}
                                            title="Update progress"
                                            className="h-7 w-7"
                                        >
                                            <ArrowUpRight />
                                        </Button>
                                    </td>
                                </tr>
                            ))}
                            {!loading && visible.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="text-center font-semibold text-gray-400">No tasks found.</td>
                                </tr>
                            )}
                        </tbody>
                    </DataGrid>
                </div>
            </div>
            {editing && (
                <Shell title="Update Task" subtitle={editing.name} onClose={() => setEditing(null)} onSubmit={saveTask} submitLabel="Save" busy={busy} error={saveError}>
                    <label className="block text-sm">Status
                        <select className="h-8 w-full rounded border border-gray-300 px-2 text-sm" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value as Task['status'] })}>
                            {['In Progress', 'Pending Review', 'Delayed', 'Completed'].map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                    </label>
                    <label className="block text-sm">Progress (%)
                        <input type="number" min={0} max={100} className="h-8 w-full rounded border border-gray-300 px-2 text-sm" value={editing.progress} onChange={(e) => setEditing({ ...editing, progress: Math.max(0, Math.min(100, Number(e.target.value))) })} />
                    </label>
                    <label className="block text-sm">Target date
                        <input type="date" className="h-8 w-full rounded border border-gray-300 px-2 text-sm" value={editing.targetDate?.slice(0, 10) ?? ''} onChange={(e) => setEditing({ ...editing, targetDate: e.target.value })} />
                    </label>
                </Shell>
            )}
        </div>
    );
}
