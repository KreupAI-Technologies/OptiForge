'use client';

import React, { useState } from 'react';
import { Shell } from '@/components/sales/DialogShell';

export type ActivityKind = 'call' | 'email' | 'meeting' | 'task' | 'note';

/** The fields of a CRM activity record (crm_activity_records) the dialog edits. */
export interface ActivityRecordInput {
  type: ActivityKind;
  subject: string;
  description?: string | null;
  status?: string;
  priority?: string;
  relatedTo?: string | null;
  relatedType?: string | null;
  contactName?: string | null;
  assignedTo?: string | null;
  dueDate?: string | null;
  scheduledAt?: string | null;
  durationMinutes?: number | null;
  outcome?: string | null;
  direction?: string | null;
  location?: string | null;
  meetingLink?: string | null;
}

export const ACTIVITY_STATUSES: Record<ActivityKind, string[]> = {
  call: ['scheduled', 'completed', 'missed', 'cancelled'],
  email: ['draft', 'sent', 'delivered', 'opened', 'clicked', 'bounced'],
  meeting: ['scheduled', 'completed', 'cancelled', 'rescheduled'],
  task: ['todo', 'in_progress', 'completed', 'cancelled'],
  note: ['completed'],
};

const DIRECTIONS: Partial<Record<ActivityKind, string[]>> = {
  call: ['outbound', 'inbound', 'missed'],
  email: ['sent', 'received', 'draft'],
};

const LABEL: Record<ActivityKind, string> = {
  call: 'Call',
  email: 'Email',
  meeting: 'Meeting',
  task: 'Task',
  note: 'Note',
};

const input = 'w-full border border-gray-300 rounded-lg px-3 py-2 text-sm disabled:bg-gray-50';

/** ISO string → value for <input type="datetime-local"> (local time). */
function toLocalInput(value?: string | null): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const off = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - off).toISOString().slice(0, 16);
}

function fromLocalInput(value: string): string | null {
  return value ? new Date(value).toISOString() : null;
}

/**
 * Create, view or edit one CRM activity (call, email, meeting, task or note).
 * The caller persists the result through `onSave`, so the same form serves the
 * activity-record pages, the lead quick actions and the activity tracker.
 */
export function ActivityRecordDialog({
  mode: initialMode,
  type,
  initial,
  subtitle,
  onClose,
  onSave,
}: {
  mode: 'create' | 'edit' | 'view';
  type: ActivityKind;
  initial?: Partial<ActivityRecordInput>;
  subtitle?: string;
  onClose: () => void;
  onSave: (data: ActivityRecordInput) => Promise<unknown>;
}) {
  const [mode, setMode] = useState(initialMode);
  const statuses = ACTIVITY_STATUSES[type];
  const directions = DIRECTIONS[type];
  const [form, setForm] = useState(() => ({
    subject: initial?.subject ?? '',
    description: initial?.description ?? '',
    status: initial?.status && statuses.includes(initial.status) ? initial.status : statuses[0],
    priority: initial?.priority ?? 'medium',
    relatedType: initial?.relatedType ?? '',
    relatedTo: initial?.relatedTo ?? '',
    contactName: initial?.contactName ?? '',
    assignedTo: initial?.assignedTo ?? '',
    when: toLocalInput(type === 'task' ? initial?.dueDate : initial?.scheduledAt ?? initial?.dueDate),
    durationMinutes: initial?.durationMinutes != null ? String(initial.durationMinutes) : '',
    outcome: initial?.outcome ?? '',
    direction: initial?.direction ?? directions?.[0] ?? '',
    location: initial?.location ?? '',
    meetingLink: initial?.meetingLink ?? '',
  }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const readOnly = mode === 'view';
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async () => {
    if (readOnly) {
      setMode('edit');
      return;
    }
    if ((form.subject ?? '').trim().length < 2) {
      setError('Enter a subject');
      return;
    }
    const duration = (form.durationMinutes ?? '').trim() ? Number(form.durationMinutes) : null;
    if (duration != null && (!Number.isFinite(duration) || duration < 0)) {
      setError('Duration must be a positive number of minutes');
      return;
    }
    const when = fromLocalInput(form.when);
    const data: ActivityRecordInput = {
      type,
      subject: (form.subject ?? '').trim(),
      description: (form.description ?? '').trim() || null,
      status: form.status,
      priority: form.priority,
      relatedType: form.relatedType || null,
      relatedTo: (form.relatedTo ?? '').trim() || null,
      contactName: (form.contactName ?? '').trim() || null,
      assignedTo: (form.assignedTo ?? '').trim() || null,
      dueDate: type === 'task' ? when : null,
      scheduledAt: type === 'task' ? null : when,
      durationMinutes: duration,
      outcome: form.outcome || null,
      direction: directions ? form.direction || null : null,
      location: type === 'meeting' ? (form.location ?? '').trim() || null : null,
      meetingLink: type === 'meeting' ? (form.meetingLink ?? '').trim() || null : null,
    };
    setBusy(true);
    setError(null);
    try {
      await onSave(data);
    } catch (e: any) {
      setError(e?.message || 'Save failed');
    } finally {
      setBusy(false);
    }
  };

  const title = `${mode === 'create' ? (type === 'call' ? 'Log' : 'New') : mode === 'edit' ? 'Edit' : ''} ${LABEL[type]}`.trim();

  return (
    <Shell
      title={title}
      subtitle={subtitle}
      onClose={onClose}
      onSubmit={submit}
      submitLabel={readOnly ? 'Edit' : 'Save'}
      busy={busy}
      error={error}
    >
      <fieldset disabled={readOnly || busy} className="space-y-3">
        <label className="block text-sm">
          Subject
          <input className={input} value={form.subject} onChange={set('subject')} required />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            Status
            <select className={input} value={form.status} onChange={set('status')}>
              {statuses.map((s) => (
                <option key={s} value={s}>{s.replace('_', ' ')}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Priority
            <select className={input} value={form.priority} onChange={set('priority')}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </label>
          {directions && (
            <label className="text-sm">
              Direction
              <select className={input} value={form.direction} onChange={set('direction')}>
                {directions.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </label>
          )}
          <label className="text-sm">
            {type === 'task' ? 'Due' : 'When'}
            <input type="datetime-local" className={input} value={form.when} onChange={set('when')} />
          </label>
          {(type === 'call' || type === 'meeting' || type === 'task') && (
            <label className="text-sm">
              Duration (minutes)
              <input type="number" min={0} className={input} value={form.durationMinutes} onChange={set('durationMinutes')} />
            </label>
          )}
          {(type === 'call' || type === 'meeting') && (
            <label className="text-sm">
              Outcome
              <select className={input} value={form.outcome} onChange={set('outcome')}>
                <option value="">—</option>
                <option value="positive">Positive</option>
                <option value="neutral">Neutral</option>
                <option value="negative">Negative</option>
                {type === 'call' && <option value="no-answer">No answer</option>}
              </select>
            </label>
          )}
          <label className="text-sm">
            {type === 'email' ? 'To' : 'Contact'}
            <input className={input} value={form.contactName} onChange={set('contactName')} />
          </label>
          <label className="text-sm">
            {type === 'email' ? 'From' : 'Owner'}
            <input className={input} value={form.assignedTo} onChange={set('assignedTo')} />
          </label>
          <label className="text-sm">
            Related type
            <select className={input} value={form.relatedType} onChange={set('relatedType')}>
              <option value="">—</option>
              <option value="lead">Lead</option>
              <option value="opportunity">Opportunity</option>
              <option value="customer">Customer</option>
              <option value="internal">Internal</option>
            </select>
          </label>
          <label className="text-sm">
            Related to
            <input className={input} value={form.relatedTo} onChange={set('relatedTo')} />
          </label>
          {type === 'meeting' && (
            <>
              <label className="text-sm">
                Location
                <input className={input} value={form.location} onChange={set('location')} />
              </label>
              <label className="text-sm">
                Meeting link
                <input type="url" className={input} value={form.meetingLink} onChange={set('meetingLink')} />
              </label>
            </>
          )}
        </div>
        <label className="block text-sm">
          {type === 'email' ? 'Body' : type === 'note' ? 'Note' : 'Notes'}
          <textarea rows={4} className={input} value={form.description} onChange={set('description')} />
        </label>
      </fieldset>
    </Shell>
  );
}

export default ActivityRecordDialog;
