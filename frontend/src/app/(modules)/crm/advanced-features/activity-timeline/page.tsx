'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ConfirmDialog } from '@/components/ui';
import { CollaborativeTimeline } from '@/components/crm';
import type { TimelineActivity } from '@/components/crm';
import { CommentModal, type Comment } from '@/components/modals';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ViewDialog from '@/components/sales/ViewDialog';
import { crmService } from '@/services/crm.service';
import { currentActorId, currentActorName } from '@/lib/current-actor';
import { useEmployeeOptions } from '@/lib/use-employee-options';

const normalizeType = (t: string): TimelineActivity['type'] => {
  const v = (t ?? '').toLowerCase();
  if (
    v === 'email' ||
    v === 'call' ||
    v === 'meeting' ||
    v === 'note' ||
    v === 'task' ||
    v === 'status_change' ||
    v === 'assignment' ||
    v === 'document' ||
    v === 'video_call'
  ) {
    return v;
  }
  return 'note';
};

const mapActivity = (a: any, likes: string[] = []): TimelineActivity => ({
  id: String(a?.id ?? ''),
  type: normalizeType(a?.type),
  title: a?.subject ?? '',
  description: a?.description ?? '',
  timestamp: a?.createdAt ?? a?.dueDate ?? a?.startDate ?? '',
  user: {
    id: String(a?.assignedToId ?? ''),
    name: a?.assignedToName ?? '',
  },
  likes,
});

export default function ActivityTimelinePage() {
  const router = useRouter();
  const [me, setMe] = useState({ id: '', name: '' });
  useEffect(() => setMe({ id: currentActorId(), name: currentActorName() }), []);
  const employees = useEmployeeOptions();
  const [timelineActivities, setTimelineActivities] = useState<TimelineActivity[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [showCommentModal, setShowCommentModal] = useState(false);
  const [editing, setEditing] = useState<{ id: string; subject: string; description: string } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const load = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const raw = (await crmService.activityRecords.getAll()) as any[];
      const list = Array.isArray(raw) ? raw : [];
      // Fetch the set of likers for each activity so the like state renders
      // accurately on load. Failures per-activity degrade to an empty set.
      const likesPerActivity = await Promise.all(
        list.map(async (a) => {
          try {
            const likers = await crmService.activityRecords.getLikes(String(a?.id ?? ''));
            return Array.isArray(likers) ? likers : [];
          } catch {
            return [];
          }
        }),
      );
      setTimelineActivities(list.map((a, i) => mapActivity(a, likesPerActivity[i])));
    } catch (err) {
      setLoadError('Failed to load activity timeline. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!cancelled) await load();
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [currentActivityId, setCurrentActivityId] = useState<string | undefined>();
  const [deleteTarget, setDeleteTarget] = useState<{ type: string; id: string } | null>(null);

  const handleAddComment = (activityId: string, comment: string, mentions: string[]) => {
    setCurrentActivityId(activityId);
    setShowCommentModal(true);
  };

  const handleSaveComment = async (comment: Comment) => {
    if (!currentActivityId) {
      setShowCommentModal(false);
      return;
    }
    setActionError(null);
    try {
      // No dedicated comment sub-resource exists; persist the comment as a
      // linked "note" activity record that references the parent activity.
      await crmService.activityRecords.create({
        type: 'note',
        subject: 'Comment',
        description: comment.content,
        relatedTo: currentActivityId,
        relatedType: 'activity',
        tags: comment.mentions,
      });
      setShowCommentModal(false);
      setCurrentActivityId(undefined);
      await load();
    } catch (err) {
      setActionError('Failed to save comment. Please try again.');
    }
  };

  // Toggle the current user's like on an activity and reflect the returned
  // liker set in local state.
  const handleLikeActivity = async (activityId: string) => {
    setActionError(null);
    try {
      const res = await crmService.activityRecords.toggleLike(activityId, me.id);
      setTimelineActivities((prev) =>
        prev.map((a) =>
          a.id === activityId ? { ...a, likes: res?.likes ?? a.likes ?? [] } : a,
        ),
      );
    } catch (err) {
      setActionError('Failed to update like. Please try again.');
    }
  };

  const handleEditActivity = (activityId: string) => {
    const a = timelineActivities.find((x) => x.id === activityId);
    if (a) setEditing({ id: a.id, subject: a.title, description: a.description ?? '' });
  };

  const handleSaveEdit = async () => {
    if (!editing || !editing.subject.trim()) return;
    setSavingEdit(true);
    setEditError(null);
    try {
      await crmService.activityRecords.update(editing.id, {
        subject: editing.subject.trim(),
        description: editing.description,
      });
      setEditing(null);
      await load();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not save the activity');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteActivity = (activityId: string) => {
    setDeleteTarget({ type: 'activity', id: activityId });
    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const { id } = deleteTarget;
    try {
      await crmService.activityRecords.delete(id);
      setTimelineActivities((prev) => prev.filter((a) => a.id !== id));
    } catch (err) {
      setLoadError('Failed to delete activity. Please try again.');
    } finally {
      setDeleteTarget(null);
      setShowDeleteConfirm(false);
    }
  };

  return (
    <div className="w-full h-full flex flex-col">

      <div className="flex-1 px-3 py-2 overflow-auto">
        <button
          onClick={() => router.push('/crm/advanced-features')}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-3"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Advanced Features
        </button>

        {isLoading && (
          <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
            Loading…
          </div>
        )}
        {loadError && !isLoading && (
          <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {loadError}
          </div>
        )}
        {actionError && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <span>{actionError}</span>
            <button onClick={() => setActionError(null)} className="text-red-500 hover:text-red-700">
              ×
            </button>
          </div>
        )}

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h2 className="text-base font-semibold text-gray-900 mb-2">Collaborative Activity Timeline</h2>
          <p className="text-gray-600 mb-2">
            Complete interaction history with comments, likes, @mentions, and attachments for full team
            collaboration.
          </p>
          <CollaborativeTimeline
            activities={timelineActivities}
            currentUser={me}
            teamMembers={employees.map((e) => ({ id: e.id, name: e.name, role: e.designation }))}
            onAddComment={handleAddComment}
            onLike={handleLikeActivity}
            onEdit={handleEditActivity}
            onDelete={handleDeleteActivity}
            showComments={true}
            showActions={true}
          />
        </div>
      </div>

      {editing && (
        <ViewDialog
          title="Edit activity"
          onClose={() => {
            setEditing(null);
            setEditError(null);
          }}
          actions={
            <Button type="button" onClick={handleSaveEdit} disabled={savingEdit || !editing.subject.trim()}>
              {savingEdit ? 'Saving…' : 'Save'}
            </Button>
          }
        >
          {editError && <p className="mb-2 text-red-600">{editError}</p>}
          <label className="block">
            <span className="text-xs text-gray-600">Subject</span>
            <input
              className="w-full rounded border border-gray-300 px-2 py-1.5"
              value={editing.subject}
              onChange={(e) => setEditing({ ...editing, subject: e.target.value })}
            />
          </label>
          <label className="mt-2 block">
            <span className="text-xs text-gray-600">Description</span>
            <textarea
              rows={5}
              className="w-full rounded border border-gray-300 px-2 py-1.5"
              value={editing.description}
              onChange={(e) => setEditing({ ...editing, description: e.target.value })}
            />
          </label>
        </ViewDialog>
      )}

      <CommentModal
        isOpen={showCommentModal}
        onClose={() => {
          setShowCommentModal(false);
          setCurrentActivityId(undefined);
        }}
        onSave={handleSaveComment}
        mode="add"
      />

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        onClose={() => {
          setShowDeleteConfirm(false);
          setDeleteTarget(null);
        }}
        onConfirm={handleConfirmDelete}
        title="Confirm Delete"
        message={`Are you sure you want to delete this ${deleteTarget?.type}? This action cannot be undone.`}
        confirmLabel="Delete"
        cancelLabel="Cancel"
        variant="danger"
      />
    </div>
  );
}
