'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
    CheckCircle2,
    AlertCircle,
    Camera,
    ListTodo,
    ChevronRight,
    ChevronDown,
    Loader2,
    Plus,
    Ban,
    Play,
} from 'lucide-react';
import { useParams } from 'next/navigation';
import { projectManagementService } from '@/services/ProjectManagementService';
import { AttachmentsService } from '@/services/attachments.service';
import { Shell } from '@/components/sales/DialogShell';
import { useToast } from '@/hooks/use-toast';

type TaskStatus = 'todo' | 'in_progress' | 'done' | 'blocked';

interface FieldTask {
    id: string;
    name: string;
    status: TaskStatus;
    progress: number;
    photos: string[];
    snagNotes: string;
}

const STATUS_LABEL: Record<TaskStatus, string> = {
    todo: 'To do',
    in_progress: 'In progress',
    done: 'Done',
    blocked: 'Blocked',
};

/** Attachments for field evidence are linked to the installation task. */
const EVIDENCE_ENTITY = 'installation-task';

const errorText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export default function FieldAgentInstallerUI() {
    const params = useParams();
    const projectId = String(params?.id ?? '');
    const { toast } = useToast();

    const [tasks, setTasks] = useState<FieldTask[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [expanded, setExpanded] = useState<string | null>(null);
    const [busyTask, setBusyTask] = useState<string | null>(null);

    // Dialog state
    const [progressTask, setProgressTask] = useState<FieldTask | null>(null);
    const [progressValue, setProgressValue] = useState(0);
    const [snagOpen, setSnagOpen] = useState(false);
    const [snag, setSnag] = useState({ taskId: '', title: '', severity: 'Medium', description: '' });
    const [newTaskOpen, setNewTaskOpen] = useState(false);
    const [newTaskName, setNewTaskName] = useState('');
    const [completeOpen, setCompleteOpen] = useState(false);
    const [completeNotes, setCompleteNotes] = useState('');
    const [dialogBusy, setDialogBusy] = useState(false);
    const [dialogError, setDialogError] = useState<string | null>(null);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const evidenceTaskRef = useRef<FieldTask | null>(null);

    const mapTask = (r: any): FieldTask => ({
        id: String(r.id),
        name: r.taskName ?? r.name ?? 'Untitled Task',
        status: (r.status ?? 'todo') as TaskStatus,
        progress: Number(r.progress ?? 0),
        photos: Array.isArray(r.completionPhotos) ? r.completionPhotos : [],
        snagNotes: r.snagNotes ?? '',
    });

    const load = useCallback(async () => {
        if (!projectId) { setIsLoading(false); return; }
        setIsLoading(true);
        setLoadError(null);
        try {
            const raw = await projectManagementService.getInstallationTasks(projectId);
            setTasks((raw || []).map(mapTask));
        } catch (e) {
            setLoadError(errorText(e, 'Failed to load'));
            setTasks([]);
        } finally {
            setIsLoading(false);
        }
    }, [projectId]);

    useEffect(() => { load(); }, [load]);

    const replaceTask = (row: any) => {
        const t = mapTask(row);
        setTasks((prev) => prev.map((p) => (p.id === t.id ? t : p)));
    };

    const updateTask = async (task: FieldTask, data: Parameters<typeof projectManagementService.updateInstallationTask>[1], done: string) => {
        setBusyTask(task.id);
        try {
            replaceTask(await projectManagementService.updateInstallationTask(task.id, data));
            toast({ title: done, description: task.name });
        } catch (e) {
            toast({ variant: 'destructive', title: 'Update failed', description: errorText(e, 'Could not update the task.') });
        } finally {
            setBusyTask(null);
        }
    };

    const openDialog = (open: () => void) => {
        setDialogError(null);
        open();
    };

    // --- Log evidence: photo upload to the attachments module ---
    const pickEvidence = (task: FieldTask) => {
        evidenceTaskRef.current = task;
        fileInputRef.current?.click();
    };

    const onEvidenceChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const task = evidenceTaskRef.current;
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        if (!task || files.length === 0) return;
        setBusyTask(task.id);
        try {
            const uploaded = await Promise.all(files.map((f) => AttachmentsService.upload(f, EVIDENCE_ENTITY, task.id)));
            const row = await projectManagementService.updateInstallationTask(task.id, {
                completionPhotos: [...task.photos, ...uploaded.map((a) => a.id)],
            });
            replaceTask(row);
            toast({ title: 'Evidence logged', description: `${files.length} photo(s) added to ${task.name}` });
        } catch (err) {
            toast({ variant: 'destructive', title: 'Upload failed', description: errorText(err, 'Could not upload evidence.') });
        } finally {
            setBusyTask(null);
        }
    };

    // --- Update % ---
    const saveProgress = async () => {
        if (!progressTask) return;
        setDialogBusy(true);
        setDialogError(null);
        try {
            replaceTask(await projectManagementService.updateInstallationTask(progressTask.id, { progress: progressValue }));
            toast({ title: 'Progress updated', description: `${progressTask.name}: ${progressValue}%` });
            setProgressTask(null);
        } catch (e) {
            setDialogError(errorText(e, 'Could not save progress.'));
        } finally {
            setDialogBusy(false);
        }
    };

    // --- Log snag: a site issue, noted on the task when one is chosen ---
    const saveSnag = async () => {
        if ((snag.title ?? '').trim().length < 3) { setDialogError('Describe the snag in a few words.'); return; }
        setDialogBusy(true);
        setDialogError(null);
        try {
            const task = tasks.find((t) => t.id === snag.taskId);
            const issue = await projectManagementService.createSiteIssue({
                projectId,
                issueTitle: (snag.title ?? '').trim(),
                issueType: 'Installation Snag',
                severity: snag.severity,
                description: (snag.description ?? '').trim() || undefined,
                location: task?.name,
                reportedDate: new Date().toISOString().slice(0, 10),
                status: 'Open',
            });
            if (!issue) throw new Error('The site issue could not be saved.');
            if (task) {
                const notes = [task.snagNotes, `${snag.severity}: ${(snag.title ?? '').trim()}`].filter(Boolean).join('\n');
                replaceTask(await projectManagementService.updateInstallationTask(task.id, { snagNotes: notes }));
            }
            toast({ title: 'Snag logged', description: `${(snag.title ?? '').trim()} recorded as a site issue.` });
            setSnagOpen(false);
            setSnag({ taskId: '', title: '', severity: 'Medium', description: '' });
        } catch (e) {
            setDialogError(errorText(e, 'Could not log the snag.'));
        } finally {
            setDialogBusy(false);
        }
    };

    // --- Add task ---
    const saveNewTask = async () => {
        if (newTaskName.trim().length < 2) { setDialogError('Enter a task name.'); return; }
        setDialogBusy(true);
        setDialogError(null);
        try {
            const row = await projectManagementService.addInstallationTask(projectId, { taskName: newTaskName.trim() });
            setTasks((prev) => [...prev, mapTask(row)]);
            setNewTaskOpen(false);
            setNewTaskName('');
        } catch (e) {
            setDialogError(errorText(e, 'Could not add the task.'));
        } finally {
            setDialogBusy(false);
        }
    };

    // --- Complete site ---
    const completeSite = async () => {
        setDialogBusy(true);
        setDialogError(null);
        try {
            await projectManagementService.completeInstallationSite(projectId, { notes: completeNotes.trim() || undefined });
            toast({ title: 'Site completed', description: 'Installation recorded at 100%. Proceed to final inspection.' });
            setCompleteOpen(false);
            setCompleteNotes('');
        } catch (e) {
            setDialogError(errorText(e, 'Could not complete the site.'));
        } finally {
            setDialogBusy(false);
        }
    };

    const doneCount = tasks.filter((t) => t.status === 'done').length;

    return (
        <div className="w-full max-w-2xl mx-auto space-y-4 px-3 py-4 pb-28 bg-slate-50 min-h-screen">
            <input ref={fileInputRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={onEvidenceChosen} />

            <div className="flex items-center justify-between mb-4">
                <div>
                    <h1 className="text-xl font-black text-slate-900 leading-none italic uppercase tracking-tighter">Installation Feed</h1>
                    <p className="text-[10px] text-indigo-600 font-bold uppercase tracking-widest mt-1">
                        Field Terminal | {doneCount}/{tasks.length} tasks done
                    </p>
                </div>
                <button
                    onClick={() => openDialog(() => setNewTaskOpen(true))}
                    className="flex items-center gap-1 px-3 py-1.5 bg-white rounded-full border border-slate-200 text-[9px] font-black uppercase text-slate-600"
                >
                    <Plus className="w-3 h-3" /> Add Task
                </button>
            </div>

            {isLoading && (
                <div className="flex items-center gap-2 text-slate-400 text-xs font-black uppercase tracking-widest py-8 justify-center">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading tasks...
                </div>
            )}
            {loadError && !isLoading && (
                <div className="bg-rose-50 border border-rose-100 text-rose-600 rounded-2xl p-4 text-[10px] font-black uppercase tracking-widest">
                    {loadError}
                </div>
            )}
            {!isLoading && !loadError && tasks.length === 0 && (
                <div className="bg-white border border-gray-100 text-slate-400 rounded-2xl p-6 text-center text-[10px] font-black uppercase tracking-widest">
                    No installation tasks found
                </div>
            )}

            {/* Task Stream */}
            <div className="space-y-3">
                {tasks.map((task) => {
                    const open = expanded === task.id;
                    const busy = busyTask === task.id;
                    return (
                        <div key={task.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden group">
                            <div className="p-4 flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${task.status === 'done' ? 'bg-emerald-50 text-emerald-600' : task.status === 'blocked' ? 'bg-rose-50 text-rose-600' : 'bg-slate-50 text-slate-400 group-hover:bg-indigo-50 group-hover:text-indigo-600'}`}>
                                        {busy ? <Loader2 className="w-5 h-5 animate-spin" /> : <ListTodo className="w-5 h-5" />}
                                    </div>
                                    <div>
                                        <h3 className="text-xs font-black text-slate-900 uppercase tracking-tight">{task.name}</h3>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <div className="w-24 h-1 bg-gray-100 rounded-full overflow-hidden">
                                                <div className="h-full bg-indigo-600" style={{ width: `${task.progress}%` }}></div>
                                            </div>
                                            <span className="text-[8px] font-black text-slate-400 italic">{task.progress}%</span>
                                            <span className="text-[8px] font-black text-slate-500 uppercase">{STATUS_LABEL[task.status] ?? task.status}</span>
                                            {(task.photos ?? []).length > 0 && (
                                                <span className="text-[8px] font-black text-indigo-500 uppercase flex items-center gap-0.5">
                                                    <Camera className="w-2.5 h-2.5" /> {(task.photos ?? []).length}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setExpanded(open ? null : task.id)}
                                    aria-label={open ? 'Hide task actions' : 'Show task actions'}
                                    className="p-2 hover:bg-slate-50 rounded-lg transition-all text-slate-300"
                                >
                                    {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                </button>
                            </div>

                            {(open || task.status === 'in_progress') && (
                                <div className="px-4 pb-4 space-y-2">
                                    {task.snagNotes && (
                                        <p className="text-[10px] text-rose-600 font-bold whitespace-pre-line">{task.snagNotes}</p>
                                    )}
                                    <div className="flex gap-2">
                                        <button
                                            disabled={busy}
                                            onClick={() => pickEvidence(task)}
                                            className="flex-1 py-2 bg-slate-900 text-white rounded-xl text-[8px] font-black uppercase tracking-widest flex items-center justify-center gap-2 disabled:opacity-50"
                                        >
                                            <Camera className="w-3.5 h-3.5" /> Log Evidence
                                        </button>
                                        <button
                                            disabled={busy}
                                            onClick={() => openDialog(() => { setProgressTask(task); setProgressValue(task.progress); })}
                                            className="px-4 py-2 bg-slate-50 text-indigo-600 rounded-xl text-[8px] font-black uppercase tracking-widest disabled:opacity-50"
                                        >
                                            Update %
                                        </button>
                                        {task.status === 'blocked' ? (
                                            <button
                                                disabled={busy}
                                                onClick={() => updateTask(task, { status: 'in_progress' }, 'Task resumed')}
                                                className="px-3 py-2 bg-emerald-50 text-emerald-600 rounded-xl text-[8px] font-black uppercase flex items-center gap-1 disabled:opacity-50"
                                            >
                                                <Play className="w-3 h-3" /> Resume
                                            </button>
                                        ) : task.status !== 'done' && (
                                            <button
                                                disabled={busy}
                                                onClick={() => updateTask(task, { status: 'blocked' }, 'Task blocked')}
                                                className="px-3 py-2 bg-rose-50 text-rose-600 rounded-xl text-[8px] font-black uppercase flex items-center gap-1 disabled:opacity-50"
                                            >
                                                <Ban className="w-3 h-3" /> Block
                                            </button>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-3 fixed bottom-6 left-3 right-3 max-w-2xl mx-auto">
                <button
                    onClick={() => openDialog(() => setSnagOpen(true))}
                    className="py-4 bg-rose-50 text-rose-600 border border-rose-100 rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg shadow-rose-100"
                >
                    <AlertCircle className="w-4 h-4" /> Log Snag
                </button>
                <button
                    onClick={() => openDialog(() => setCompleteOpen(true))}
                    disabled={tasks.length === 0}
                    className="py-4 bg-slate-900 text-white rounded-2xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 shadow-lg shadow-slate-200 disabled:opacity-50"
                >
                    <CheckCircle2 className="w-4 h-4" /> Complete Site
                </button>
            </div>

            {progressTask && (
                <Shell
                    title="Update progress"
                    subtitle={progressTask.name}
                    onClose={() => setProgressTask(null)}
                    onSubmit={saveProgress}
                    submitLabel="Save progress"
                    busy={dialogBusy}
                    error={dialogError}
                >
                    <label className="block text-sm text-gray-700">
                        Completion: <span className="font-semibold">{progressValue}%</span>
                        <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={progressValue}
                            onChange={(e) => setProgressValue(Number(e.target.value))}
                            className="w-full mt-2"
                        />
                    </label>
                    <p className="text-xs text-gray-500">100% marks the task done.</p>
                </Shell>
            )}

            {snagOpen && (
                <Shell
                    title="Log snag"
                    subtitle="Recorded as a site issue for this project"
                    onClose={() => setSnagOpen(false)}
                    onSubmit={saveSnag}
                    submitLabel="Log snag"
                    busy={dialogBusy}
                    error={dialogError}
                >
                    <label className="block text-sm text-gray-700">
                        Task
                        <select
                            value={snag.taskId}
                            onChange={(e) => setSnag({ ...snag, taskId: e.target.value })}
                            className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
                        >
                            <option value="">Whole site</option>
                            {tasks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                    </label>
                    <label className="block text-sm text-gray-700">
                        What is wrong
                        <input
                            value={snag.title}
                            onChange={(e) => setSnag({ ...snag, title: e.target.value })}
                            className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
                            placeholder="e.g. Sink cabinet door misaligned"
                            required
                        />
                    </label>
                    <label className="block text-sm text-gray-700">
                        Severity
                        <select
                            value={snag.severity}
                            onChange={(e) => setSnag({ ...snag, severity: e.target.value })}
                            className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
                        >
                            {['Low', 'Medium', 'High', 'Critical'].map((s) => <option key={s}>{s}</option>)}
                        </select>
                    </label>
                    <label className="block text-sm text-gray-700">
                        Details
                        <textarea
                            value={snag.description}
                            onChange={(e) => setSnag({ ...snag, description: e.target.value })}
                            rows={3}
                            className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
                        />
                    </label>
                </Shell>
            )}

            {newTaskOpen && (
                <Shell
                    title="Add installation task"
                    onClose={() => setNewTaskOpen(false)}
                    onSubmit={saveNewTask}
                    submitLabel="Add task"
                    busy={dialogBusy}
                    error={dialogError}
                >
                    <label className="block text-sm text-gray-700">
                        Task name
                        <input
                            value={newTaskName}
                            onChange={(e) => setNewTaskName(e.target.value)}
                            className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
                            placeholder="e.g. Chimney ducting"
                            required
                        />
                    </label>
                </Shell>
            )}

            {completeOpen && (
                <Shell
                    title="Complete site"
                    subtitle={`${doneCount} of ${tasks.length} tasks done`}
                    onClose={() => setCompleteOpen(false)}
                    onSubmit={completeSite}
                    submitLabel="Complete site"
                    busy={dialogBusy}
                    error={dialogError}
                >
                    <p className="text-sm text-gray-600">
                        Every task must be done. This records the installation at 100% for final inspection and handover.
                    </p>
                    <label className="block text-sm text-gray-700">
                        Notes
                        <textarea
                            value={completeNotes}
                            onChange={(e) => setCompleteNotes(e.target.value)}
                            rows={3}
                            className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
                        />
                    </label>
                </Shell>
            )}
        </div>
    );
}
