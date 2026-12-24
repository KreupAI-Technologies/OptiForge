'use client';

import { Button } from '@/components/ui/button';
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
import { ListSelect } from '@/components/ui/ListSelect';
import { listStart } from '@/lib/option-lists';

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
    const [snag, setSnag] = useState({ taskId: '', title: '', severity: listStart('severity_planning'), description: '' });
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
            setSnag({ taskId: '', title: '', severity: listStart('severity_planning'), description: '' });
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
        <div className="p-3 max-w-2xl space-y-2 bg-slate-50">
            <input ref={fileInputRef} type="file" accept="image/*" capture="environment" multiple className="hidden" onChange={onEvidenceChosen} />

            <div className="flex items-center justify-between mb-2">
                <div>
                    <h1 className="text-xl font-semibold text-slate-900 leading-none">Installation Feed</h1>
                    <p className="text-xs text-indigo-600 font-semibold mt-1 capitalize">
                        Field Terminal | {doneCount}/{tasks.length} tasks done
                    </p>
                </div>
                <button
                    onClick={() => openDialog(() => setNewTaskOpen(true))}
                    className="flex items-center gap-1 px-1.5 py-0.5 bg-white rounded border border-slate-200 text-xs font-semibold text-slate-600 capitalize"
                >
                    <Plus className="w-3 h-3" /> Add Task
                </button>
            </div>

            {isLoading && (
                <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold py-6 justify-center capitalize">
                    <Loader2 className="w-4 h-4 animate-spin" /> Loading tasks...
                </div>
            )}
            {loadError && !isLoading && (
                <div className="bg-rose-50 border border-rose-100 text-rose-600 rounded-lg p-3 text-xs font-semibold capitalize">
                    {loadError}
                </div>
            )}
            {!isLoading && !loadError && tasks.length === 0 && (
                <div className="bg-white border border-gray-100 text-slate-400 rounded-lg p-3 text-center text-xs font-semibold">
                    No installation tasks found
                </div>
            )}

            {/* Task Stream */}
            <div className="space-y-2">
                {tasks.map((task) => {
                    const open = expanded === task.id;
                    const busy = busyTask === task.id;
                    return (
                        <div key={task.id} className="bg-white rounded-lg border border-gray-100 overflow-hidden group">
                            <div className="p-3 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center transition-colors ${task.status === 'done' ? 'bg-emerald-50 text-emerald-600' : task.status === 'blocked' ? 'bg-rose-50 text-rose-600' : 'bg-slate-50 text-slate-700 group-hover:bg-indigo-50 group-hover:text-indigo-600'}`}>
                                        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ListTodo className="w-4 h-4" />}
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-semibold text-slate-900 capitalize">{task.name}</h3>
                                        <div className="flex items-center gap-2 mt-0.5">
                                            <div className="w-24 h-1 bg-gray-100 rounded-full overflow-hidden">
                                                <div className="h-full bg-indigo-600" style={{ width: `${task.progress}%` }}></div>
                                            </div>
                                            <span className="text-xs font-semibold text-slate-400 italic">{task.progress}%</span>
                                            <span className="text-xs font-semibold text-slate-500 capitalize">{STATUS_LABEL[task.status] ?? task.status}</span>
                                            {(task.photos ?? []).length > 0 && (
                                                <span className="text-xs font-semibold text-indigo-500 flex items-center gap-0.5 capitalize">
                                                    <Camera className="w-2.5 h-2.5" /> {(task.photos ?? []).length}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <Button
                                    variant="ghost"
                                    onClick={() => setExpanded(open ? null : task.id)}
                                    aria-label={open ? 'Hide task actions' : 'Show task actions'}
                                >
                                    {open ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                                </Button>
                            </div>

                            {(open || task.status === 'in_progress') && (
                                <div className="px-3 pb-3 space-y-2">
                                    {task.snagNotes && (
                                        <p className="text-xs text-rose-600 font-semibold whitespace-pre-line">{task.snagNotes}</p>
                                    )}
                                    <div className="flex gap-2">
                                        <button
                                            disabled={busy}
                                            onClick={() => pickEvidence(task)}
                                            className="flex-1 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50 capitalize"
                                        >
                                            <Camera className="w-3.5 h-3.5" /> Log Evidence
                                        </button>
                                        <Button
                                            variant="outline"
                                            disabled={busy}
                                            onClick={() => openDialog(() => { setProgressTask(task); setProgressValue(task.progress); })}
                                        >
                                            Update %
                                        </Button>
                                        {task.status === 'blocked' ? (
                                            <Button
                                                variant="outline"
                                                disabled={busy}
                                                onClick={() => updateTask(task, { status: 'in_progress' }, 'Task resumed')}
                                            >
                                                <Play /> Resume
                                            </Button>
                                        ) : task.status !== 'done' && (
                                            <Button
                                                variant="outline"
                                                disabled={busy}
                                                onClick={() => updateTask(task, { status: 'blocked' }, 'Task blocked')}
                                                className="text-red-700"
                                            >
                                                <Ban /> Block
                                            </Button>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-2 gap-2 fixed bottom-6 left-3 right-3 max-w-2xl mx-auto">
                <button
                    onClick={() => openDialog(() => setSnagOpen(true))}
                    className="py-4 bg-rose-50 text-rose-600 border border-rose-100 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 capitalize"
                >
                    <AlertCircle className="w-4 h-4" /> Log Snag
                </button>
                <button
                    onClick={() => openDialog(() => setCompleteOpen(true))}
                    disabled={tasks.length === 0}
                    className="py-4 bg-slate-900 text-white rounded-lg text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50 capitalize"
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
                            className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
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
                            className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                            placeholder="e.g. Sink cabinet door misaligned"
                            required
                        />
                    </label>
                    <label className="block text-sm text-gray-700">
                        Severity
                        <ListSelect list="severity_planning"
                            value={snag.severity}
                            onChange={(e) => setSnag({ ...snag, severity: e.target.value })}
                            className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm" />
                    </label>
                    <label className="block text-sm text-gray-700">
                        Details
                        <textarea
                            value={snag.description}
                            onChange={(e) => setSnag({ ...snag, description: e.target.value })}
                            rows={3}
                            className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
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
                            className="h-8 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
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
                            className="py-1.5 mt-1 w-full rounded border border-gray-300 px-2 text-sm"
                        />
                    </label>
                </Shell>
            )}
        </div>
    );
}
