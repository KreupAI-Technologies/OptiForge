'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, AlertCircle } from 'lucide-react';
import { ActivityQuickEntry } from '@/components/crm/ActivityQuickEntry';
import { crmService, type CrmActivityRecord } from '@/services/crm.service';

export default function ActivityQuickEntryPage() {
  const router = useRouter();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleSubmit = async (activity: {
    type: string;
    contact: { id: string; name: string; company: string; email: string; phone: string };
    subject: string;
    notes: string;
    outcome?: string;
    priority?: string;
    duration?: number;
    scheduledDate?: Date;
  }) => {
    setSubmitError(null);
    try {
      const contact = activity.contact?.id ? activity.contact : null;
      const payload: Partial<CrmActivityRecord> = {
        type: activity.type,
        // Calls, emails and notes are logged after the fact; meetings and tasks are still to do.
        status: ['call', 'email', 'note'].includes(activity.type)
          ? 'completed'
          : activity.type === 'meeting'
            ? 'scheduled'
            : 'todo',
        subject: activity.subject || activity.notes?.slice(0, 80) || `${activity.type} activity`,
        description: activity.notes || undefined,
        contactId: contact?.id,
        contactName: contact?.name || undefined,
        relatedType: contact ? 'contact' : undefined,
        relatedId: contact?.id,
        relatedTo: contact ? contact.company || contact.name : undefined,
        outcome: activity.outcome || undefined,
        priority: activity.priority || undefined,
        // The entry's call timer counts seconds; activities store minutes.
        durationMinutes: activity.duration ? Math.max(1, Math.round(activity.duration / 60)) : undefined,
        scheduledAt: activity.scheduledDate ? activity.scheduledDate.toISOString() : undefined,
        completedAt: ['call', 'email', 'note'].includes(activity.type) ? new Date().toISOString() : undefined,
      };
      const saved = await crmService.activityRecords.create(payload);
      return { id: saved?.id };
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to save activity. Please try again.');
      throw err;
    }
  };

  return (
    <div className="min-h-screen dark:bg-gray-900">
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 px-3 py-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => router.back()}
            className="flex items-center gap-2 text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
          <div className="h-6 w-px bg-gray-300 dark:bg-gray-600" />
          <div>
            <h1 className="text-xl font-semibold text-gray-900 dark:text-white">Activity Quick Entry</h1>
            <p className="text-sm text-gray-600 dark:text-gray-400">One-click logging for calls, emails, meetings, and tasks</p>
          </div>
        </div>
      </div>

      {/* Activity Quick Entry Component */}
      <div className="p-3">
        {submitError && (
          <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertCircle className="h-4 w-4" />
            {submitError}
          </div>
        )}
        <ActivityQuickEntry onSubmit={handleSubmit} />
      </div>
    </div>
  );
}
