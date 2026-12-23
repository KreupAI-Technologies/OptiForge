'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { useState } from 'react';
import { Shell } from '@/components/sales/DialogShell';
import { crmService, type SavedReportRecord } from '@/services/crm.service';

/** Schedule a saved report: the server runs it and emails the CSV to the recipients. */
export function ReportScheduleDialog({
  report,
  defaultRecipient,
  onClose,
  onSaved,
}: {
  report: SavedReportRecord;
  defaultRecipient?: string;
  onClose: () => void;
  onSaved: (r: SavedReportRecord) => void;
}) {
  const [schedule, setSchedule] = useState<string>(report.schedule ?? 'weekly');
  const [recipients, setRecipients] = useState(
    (report.recipients?.length ? report.recipients : defaultRecipient ? [defaultRecipient] : []).join(', '),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    const list = recipients
      .split(/[,;\s]+/)
      .map((r) => r.trim())
      .filter(Boolean);
    if (schedule !== 'none' && list.length === 0) return setError('Add at least one recipient email.');
    setBusy(true);
    setError(null);
    try {
      const saved = await crmService.savedReports.update(report.id, {
        schedule: schedule === 'none' ? null : schedule,
        recipients: list,
      });
      onSaved(saved as SavedReportRecord);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save the schedule');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Shell
      title={`Schedule: ${report.name}`}
      subtitle="The report runs on current data and the CSV is emailed to each recipient"
      onClose={onClose}
      onSubmit={save}
      submitLabel="Save schedule"
      busy={busy}
      error={error}
    >
      <label className="block text-sm">
        <span className="block font-medium text-gray-700 mb-1">Frequency</span>
        <select className="h-8 w-full rounded border border-gray-300 px-2 text-sm" value={schedule} onChange={(e) => setSchedule(e.target.value)}>
          <option value="none">Not scheduled (run manually)</option>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
      </label>
      <label className="block text-sm">
        <span className="block font-medium text-gray-700 mb-1">Recipients (comma separated emails)</span>
        <textarea
          className="py-1.5 w-full rounded border border-gray-300 px-2 text-sm"
          rows={2}
          value={recipients}
          onChange={(e) => setRecipients(e.target.value)}
        />
      </label>
      {report.nextRunAt && <p className="text-xs text-gray-500">Next run: {dateTimeText(report.nextRunAt)}</p>}
      {report.lastError && <p className="text-xs text-red-600">Last scheduled run failed: {report.lastError}</p>}
    </Shell>
  );
}
