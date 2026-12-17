'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageToolbar, ConfirmDialog } from '@/components/ui';
import { TaskBoard } from '@/components/crm';
import type { Task as CRMTask } from '@/components/crm';
import { TaskModal, type Task as ModalTask } from '@/components/modals';
import { ArrowLeft } from 'lucide-react';
import crmService from '@/services/crm.service';
import { useAuth } from '@/context/AuthContext';

/** crm_tasks.relatedTo is free text; tasks created from a record store it as JSON. */
function parseRelatedTo(value: unknown): CRMTask['relatedTo'] {
  if (!value || typeof value !== 'string') return undefined;
  try {
    const v = JSON.parse(value);
    if (v && typeof v === 'object' && v.type && v.name) return v;
  } catch {
    /* plain text */
  }
  return { type: 'account', id: '', name: value } as CRMTask['relatedTo'];
}

export default function TaskManagementPage() {
  const router = useRouter();
  const [tasks, setTasks] = useState<CRMTask[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const { user } = useAuth();
  const currentUser = { id: user?.id ?? '', name: user?.fullName || user?.username || 'Me' };

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        setIsLoading(true);
        setLoadError(null);
        const rows = await crmService.tasks.getAll();
        if (cancelled) return;
        const mapped: CRMTask[] = (rows ?? []).map((r: any) => ({
          id: r.id,
          title: r.title,
          description: r.description,
          status: r.status as any,
          priority: r.priority as any,
          assignedTo:
            r.assignedToId || r.assignedToName
              ? { id: r.assignedToId ?? '', name: r.assignedToName ?? '' }
              : undefined,
          dueDate: r.dueDate,
          createdBy: { id: r.createdById ?? '', name: r.createdByName ?? 'Unknown' },
          createdAt: r.createdAt,
          relatedTo: parseRelatedTo(r.relatedTo),
          tags: r.tags ?? [],
          comments: Number(r.comments ?? 0),
          attachments: Number(r.attachments ?? 0),
        } as CRMTask));
        setTasks(mapped);
      } catch (err) {
        if (cancelled) return;
        setTasks([]);
        setLoadError('Failed to load tasks. Please try again.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const run = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await fn();
      setReloadKey((k) => k + 1);
      return true;
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'The change could not be saved');
      return false;
    }
  };

  const [showTaskModal, setShowTaskModal] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [editingTask, setEditingTask] = useState<CRMTask | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<{ type: string; id: string } | null>(null);

  // Conversion helpers
  const crmTaskToModalTask = (task: CRMTask): ModalTask => ({
    id: task.id,
    title: task.title,
    description: task.description,
    assignee: task.assignedTo?.name,
    dueDate: task.dueDate,
    priority: task.priority === 'critical' ? 'urgent' : task.priority,
    status: task.status === 'completed' ? 'done' : task.status,
    tags: task.tags,
  });

  /** TaskModal fields → crm_tasks columns. */
  const modalTaskToPayload = (modalTask: ModalTask, existingTask?: CRMTask) => ({
    title: modalTask.title,
    description: modalTask.description || null,
    status: modalTask.status === 'done' ? 'completed' : modalTask.status,
    priority: modalTask.priority === 'urgent' ? 'critical' : modalTask.priority,
    assignedToName: modalTask.assignee || existingTask?.assignedTo?.name || null,
    assignedToId: modalTask.assignee ? (existingTask?.assignedTo?.name === modalTask.assignee ? existingTask.assignedTo.id : null) : existingTask?.assignedTo?.id ?? null,
    dueDate: modalTask.dueDate || null,
    tags: modalTask.tags ?? [],
    ...(existingTask ? {} : { createdById: currentUser.id || null, createdByName: currentUser.name }),
  });

  const handleAddTask = () => {
    setEditingTask(undefined);
    setShowTaskModal(true);
  };

  const handleEditTask = (id: string) => {
    const task = tasks.find(t => t.id === id);
    if (task) {
      setEditingTask(task);
      setShowTaskModal(true);
    }
  };

  const handleDeleteTask = (id: string) => {
    setDeleteTarget({ type: 'task', id });
    setShowDeleteConfirm(true);
  };

  // The board's card opens the task's full details in the task form.
  const handleViewTask = (id: string) => handleEditTask(id);

  const handleStatusChange = async (id: string, status: string) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, status: status as CRMTask['status'] } : t)));
    await run(() => crmService.tasks.update(id, { status }));
  };

  const handleSaveTask = async (modalTask: ModalTask) => {
    const ok = await run(() =>
      editingTask
        ? crmService.tasks.update(editingTask.id, modalTaskToPayload(modalTask, editingTask))
        : crmService.tasks.create(modalTaskToPayload(modalTask)),
    );
    if (ok) {
      setShowTaskModal(false);
      setEditingTask(undefined);
    }
  };

  const handleConfirmDelete = async () => {
    if (deleteTarget && deleteTarget.type === 'task') {
      const id = deleteTarget.id;
      await run(() => crmService.tasks.delete(id));
      setDeleteTarget(null);
      setShowDeleteConfirm(false);
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-gray-50">

      <div className="flex-1 px-3 py-2 overflow-auto">
        <button
          onClick={() => router.push('/crm/advanced-features')}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-3"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Advanced Features
        </button>

        {isLoading && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
            Loading tasks…
          </div>
        )}
        {actionError && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {actionError}
          </div>
        )}
        {loadError && !isLoading && (
          <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {loadError}
          </div>
        )}

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-xl font-bold text-gray-900 mb-2">Task Management & Collaboration</h2>
          <p className="text-gray-600 mb-2">
            Kanban-style task board with priorities, assignments, due dates, and integration with CRM
            records.
          </p>
          <TaskBoard
            tasks={tasks}
            currentUser={currentUser}
            onAddTask={handleAddTask}
            onEditTask={handleEditTask}
            onDeleteTask={handleDeleteTask}
            onViewTask={handleViewTask}
            onStatusChange={handleStatusChange}
            showFilters={true}
            viewMode="board"
          />
        </div>
      </div>

      <TaskModal
        isOpen={showTaskModal}
        onClose={() => {
          setShowTaskModal(false);
          setEditingTask(undefined);
        }}
        onSave={handleSaveTask}
        task={editingTask ? crmTaskToModalTask(editingTask) : undefined}
        mode={editingTask ? 'edit' : 'add'}
      />

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        onClose={() => {
          setShowDeleteConfirm(false);
          setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Confirm Delete"
        message={`Are you sure you want to delete this task? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
      />
    </div>
  );
}
