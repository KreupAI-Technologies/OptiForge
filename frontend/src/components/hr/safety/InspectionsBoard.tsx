'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, Download, Plus, RefreshCw, Search } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import {
  apiError,
  FindingInput,
  InspectionRecord,
  SafetyInspectionsService,
} from '@/services/safety-incidents.service';

export type InspectionsView = 'schedule' | 'inspections' | 'findings' | 'verification';

const INSPECTION_TYPES = ['Internal', 'Regulatory', 'Compliance', 'Fire', 'Electrical', 'Machine guarding', 'Housekeeping', 'Other'];
const FREQUENCIES = ['One-off', 'Weekly', 'Monthly', 'Quarterly', 'Half-yearly', 'Yearly'];
const LEVELS = ['Low', 'Medium', 'High', 'Critical'];
const TONE: Record<string, string> = {
  scheduled: 'bg-blue-100 text-blue-800',
  completed: 'bg-green-100 text-green-800',
  cancelled: 'bg-gray-100 text-gray-600',
  open: 'bg-red-100 text-red-800',
  resolved: 'bg-amber-100 text-amber-800',
  closed: 'bg-green-100 text-green-800',
};
const input = 'mt-1 w-full border rounded px-2 py-1.5';
const today = () => new Date().toISOString().slice(0, 10);

type Dialog =
  | { kind: 'schedule' }
  | { kind: 'complete'; row: InspectionRecord }
  | { kind: 'cancel'; row: InspectionRecord }
  | { kind: 'resolve'; row: InspectionRecord }
  | { kind: 'reject'; row: InspectionRecord };

/**
 * Safety inspections and their findings. `view` picks the list:
 * schedule (scheduled inspections), inspections (completed / cancelled),
 * findings (all findings) and verification (resolved findings to check).
 */
export default function InspectionsBoard({ view, title, subtitle }: { view: InspectionsView; title: string; subtitle: string }) {
  const findingsView = view === 'findings' || view === 'verification';
  const [rows, setRows] = useState<InspectionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = findingsView
        ? await SafetyInspectionsService.list('finding', view === 'verification' ? 'resolved' : undefined)
        : await SafetyInspectionsService.list('inspection,schedule', view === 'schedule' ? 'scheduled' : 'completed,cancelled');
      setRows(data);
    } catch (e) {
      setError(apiError(e, 'Could not load inspections'));
    } finally {
      setLoading(false);
    }
  }, [view, findingsView]);

  useEffect(() => {
    load();
  }, [load]);

  const done = (message: string) => {
    setDialog(null);
    setNotice(message);
    load();
  };

  const verify = async (r: InspectionRecord) => {
    setBusy(r.id);
    setError(null);
    try {
      await SafetyInspectionsService.verify(r.id, true);
      done(`${r.code ?? r.title} verified and closed`);
    } catch (e) {
      setError(apiError(e, 'Could not verify'));
    } finally {
      setBusy(null);
    }
  };

  const remove = async (r: InspectionRecord) => {
    if (!window.confirm(`Delete ${r.code ?? r.title}?`)) return;
    try {
      await SafetyInspectionsService.remove(r.id);
      done(`${r.code ?? r.title} deleted`);
    } catch (e) {
      setError(apiError(e, 'Could not delete'));
    }
  };

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q
      ? rows.filter((r) => `${r.code} ${r.title} ${r.area} ${r.auditor} ${r.assignedTo}`.toLowerCase().includes(q))
      : rows;
  }, [rows, search]);

  const stats = useMemo(() => {
    if (findingsView) {
      return [
        ['Findings', rows.length],
        ['Open', rows.filter((r) => r.status === 'open').length],
        ['Awaiting verification', rows.filter((r) => r.status === 'resolved').length],
        ['Overdue', rows.filter((r) => r.status === 'open' && (r.dueDate ?? '9') < today()).length],
      ] as const;
    }
    const completed = rows.filter((r) => r.status === 'completed');
    const avg = completed.length ? Math.round(completed.reduce((t, r) => t + Number(r.score || 0), 0) / (completed.length || 1)) : 0;
    return [
      ['Inspections', rows.length],
      [view === 'schedule' ? 'Due this week' : 'Completed', view === 'schedule'
        ? rows.filter((r) => (r.scheduledDate ?? '') <= new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10)).length
        : completed.length],
      [view === 'schedule' ? 'Overdue' : 'Average score', view === 'schedule' ? rows.filter((r) => (r.scheduledDate ?? '9') < today()).length : avg],
      ['Findings raised', rows.reduce((t, r) => t + (Number(r.findingsCount) || 0), 0)],
    ] as const;
  }, [rows, view, findingsView]);

  const handleExport = () =>
    exportToCsv(
      `safety-${view}`,
      shown.map((r) => ({
        code: r.code ?? '',
        title: r.title,
        type: r.auditType ?? '',
        area: r.area ?? '',
        auditor: r.auditor ?? '',
        scheduled: r.scheduledDate ?? '',
        completed: r.completedDate ?? '',
        score: r.score ?? '',
        severity: r.severity ?? '',
        owner: r.assignedTo ?? '',
        due: r.dueDate ?? '',
        status: r.status,
        correction: r.meta?.correction ?? '',
      })),
    );

  const btn = 'px-2 py-1 text-xs rounded border disabled:opacity-50';

  return (
    <div className="w-full h-full px-3 py-2 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <ClipboardCheck className="h-6 w-6 text-blue-600" /> {title}
          </h1>
          <p className="text-sm text-gray-600">{subtitle}</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <RefreshCw className="h-4 w-4" /> Refresh
          </button>
          <button onClick={handleExport} className="px-3 py-2 text-sm border rounded-lg flex items-center gap-1">
            <Download className="h-4 w-4" /> Export
          </button>
          {!findingsView && (
            <button onClick={() => setDialog({ kind: 'schedule' })} className="px-3 py-2 text-sm rounded-lg bg-blue-600 text-white flex items-center gap-1">
              <Plus className="h-4 w-4" /> Schedule inspection
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        {stats.map(([l, v]) => (
          <div key={l} className="bg-white border rounded-lg p-3">
            <div className="text-xs text-gray-500">{l}</div>
            <div className="text-xl font-semibold">{v}</div>
          </div>
        ))}
      </div>

      <div className="relative w-80">
        <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
        <input className="pl-8 pr-3 py-2 border rounded-lg text-sm w-full" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {error && <div className="p-2 text-sm rounded bg-red-50 text-red-700 border border-red-200">{error}</div>}
      {notice && <div className="p-2 text-sm rounded bg-green-50 text-green-700 border border-green-200">{notice}</div>}

      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-gray-600">
            {findingsView ? (
              <tr>
                <th className="px-3 py-2">Finding</th>
                <th className="px-3 py-2">Severity</th>
                <th className="px-3 py-2">Owner / due</th>
                <th className="px-3 py-2">Correction</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            ) : (
              <tr>
                <th className="px-3 py-2">Inspection</th>
                <th className="px-3 py-2">Type / area</th>
                <th className="px-3 py-2">Auditor</th>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Result</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            )}
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-gray-500">Loading…</td>
              </tr>
            )}
            {!loading && shown.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-6 text-center text-gray-500">Nothing here.</td>
              </tr>
            )}
            {shown.map((r) =>
              findingsView ? (
                <tr key={r.id} className="border-t align-top">
                  <td className="px-3 py-2 max-w-sm">
                    <div className="font-medium">{r.title}</div>
                    <div className="text-xs text-gray-500">
                      {r.code} {r.meta?.inspectionCode ? `· from ${r.meta.inspectionCode}` : ''} · {r.area ?? ''}
                    </div>
                  </td>
                  <td className="px-3 py-2">{r.severity ?? '—'}</td>
                  <td className="px-3 py-2">
                    {r.assignedTo ?? '—'}
                    <div className={`text-xs ${r.status === 'open' && (r.dueDate ?? '9') < today() ? 'text-red-600' : 'text-gray-500'}`}>due {r.dueDate ?? '—'}</div>
                  </td>
                  <td className="px-3 py-2 text-xs max-w-xs">
                    {r.meta?.correction ?? '—'}
                    {r.meta?.verificationNote && <div className="text-amber-700">Check: {r.meta.verificationNote}</div>}
                  </td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded-full text-xs ${TONE[r.status] ?? 'bg-gray-100'}`}>{r.status}</span>
                    {r.meta?.verifiedBy && <div className="text-xs text-gray-500">verified by {r.meta.verifiedBy}</div>}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      {r.status === 'open' && (
                        <button className={`${btn} bg-blue-600 text-white border-blue-600`} onClick={() => setDialog({ kind: 'resolve', row: r })}>
                          Record correction
                        </button>
                      )}
                      {r.status === 'resolved' && (
                        <>
                          <button className={`${btn} bg-green-600 text-white border-green-600`} disabled={busy === r.id} onClick={() => verify(r)}>
                            Verify &amp; close
                          </button>
                          <button className={btn} onClick={() => setDialog({ kind: 'reject', row: r })}>
                            Reopen
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                <tr key={r.id} className="border-t align-top">
                  <td className="px-3 py-2">
                    <div className="font-medium">{r.title}</div>
                    <div className="text-xs text-gray-500">
                      {r.code} {r.frequency ? `· ${r.frequency}` : ''} {r.priority ? `· ${r.priority} priority` : ''}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    {r.auditType ?? '—'}
                    <div className="text-xs text-gray-500">{r.area ?? ''}</div>
                  </td>
                  <td className="px-3 py-2">{r.auditor ?? '—'}</td>
                  <td className="px-3 py-2">
                    {r.completedDate ?? r.scheduledDate ?? '—'}
                    {r.status === 'scheduled' && (r.scheduledDate ?? '9') < today() && <div className="text-xs text-red-600">overdue</div>}
                  </td>
                  <td className="px-3 py-2">
                    <span className={`px-2 py-0.5 rounded-full text-xs ${TONE[r.status] ?? 'bg-gray-100'}`}>{r.status}</span>
                    {r.status === 'completed' && (
                      <div className="text-xs text-gray-600 mt-1">
                        Score {Number(r.score ?? 0)} · {r.findingsCount ?? 0} finding(s)
                      </div>
                    )}
                    {r.remarks && <div className="text-xs text-gray-500">{r.remarks}</div>}
                  </td>
                  <td className="px-3 py-2">
                    {r.status === 'scheduled' && (
                      <div className="flex flex-wrap gap-1">
                        <button className={`${btn} bg-green-600 text-white border-green-600`} onClick={() => setDialog({ kind: 'complete', row: r })}>
                          Record result
                        </button>
                        <button className={btn} onClick={() => setDialog({ kind: 'cancel', row: r })}>
                          Cancel
                        </button>
                        <button className={btn} onClick={() => remove(r)}>
                          Delete
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      </div>

      {dialog?.kind === 'schedule' && <ScheduleDialog onClose={() => setDialog(null)} onDone={(r) => done(`${r.code} scheduled for ${r.scheduledDate}`)} />}
      {dialog?.kind === 'complete' && (
        <CompleteDialog row={dialog.row} onClose={() => setDialog(null)} onDone={(n) => done(`${dialog.row.code} completed with ${n} finding(s)`)} />
      )}
      {dialog?.kind === 'cancel' && (
        <TextDialog
          title={`Cancel ${dialog.row.code}`}
          field="Reason"
          submitLabel="Cancel inspection"
          onClose={() => setDialog(null)}
          onSubmit={(t) => SafetyInspectionsService.cancel(dialog.row.id, t).then(() => done(`${dialog.row.code} cancelled`))}
        />
      )}
      {dialog?.kind === 'resolve' && (
        <TextDialog
          title={`Correction for ${dialog.row.code}`}
          field="What was done to correct it"
          submitLabel="Mark resolved"
          onClose={() => setDialog(null)}
          onSubmit={(t) => SafetyInspectionsService.resolve(dialog.row.id, t).then(() => done(`${dialog.row.code} resolved; awaiting verification`))}
        />
      )}
      {dialog?.kind === 'reject' && (
        <TextDialog
          title={`Reopen ${dialog.row.code}`}
          field="Why the correction is not accepted"
          submitLabel="Reopen"
          onClose={() => setDialog(null)}
          onSubmit={(t) => SafetyInspectionsService.verify(dialog.row.id, false, t).then(() => done(`${dialog.row.code} reopened`))}
        />
      )}
    </div>
  );
}

function ScheduleDialog({ onClose, onDone }: { onClose: () => void; onDone: (r: InspectionRecord) => void }) {
  const [f, setF] = useState({
    title: '',
    auditType: 'Internal',
    area: '',
    department: '',
    auditor: '',
    scheduledDate: today(),
    frequency: 'One-off',
    priority: 'Medium',
    description: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: string, v: string) => setF((x) => ({ ...x, [k]: v }));
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      onDone(await SafetyInspectionsService.schedule({ ...f, department: f.department || undefined, description: f.description || undefined }));
    } catch (e) {
      setError(apiError(e, 'Could not schedule'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title="Schedule an inspection" onClose={onClose} onSubmit={submit} submitLabel="Schedule" busy={busy} error={error} wide>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm col-span-2">
          Title
          <input required className={input} value={f.title} onChange={(e) => set('title', e.target.value)} />
        </label>
        <label className="text-sm">
          Type
          <select className={input} value={f.auditType} onChange={(e) => set('auditType', e.target.value)}>
            {INSPECTION_TYPES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Area
          <input required className={input} value={f.area} onChange={(e) => set('area', e.target.value)} />
        </label>
        <label className="text-sm">
          Department
          <input className={input} value={f.department} onChange={(e) => set('department', e.target.value)} />
        </label>
        <label className="text-sm">
          Auditor
          <input required className={input} value={f.auditor} onChange={(e) => set('auditor', e.target.value)} />
        </label>
        <label className="text-sm">
          Date
          <input type="date" required min={today()} className={input} value={f.scheduledDate} onChange={(e) => set('scheduledDate', e.target.value)} />
        </label>
        <label className="text-sm">
          Frequency
          <select className={input} value={f.frequency} onChange={(e) => set('frequency', e.target.value)}>
            {FREQUENCIES.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Priority
          <select className={input} value={f.priority} onChange={(e) => set('priority', e.target.value)}>
            {LEVELS.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className="text-sm col-span-2">
          Checklist / scope
          <textarea rows={3} className={input} value={f.description} onChange={(e) => set('description', e.target.value)} />
        </label>
      </div>
    </Shell>
  );
}

function CompleteDialog({ row, onClose, onDone }: { row: InspectionRecord; onClose: () => void; onDone: (findings: number) => void }) {
  const due = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const blank: FindingInput = { title: '', severity: 'Medium', assignedTo: '', dueDate: due };
  const [score, setScore] = useState(100);
  const [completedDate, setCompletedDate] = useState(today());
  const [remarks, setRemarks] = useState('');
  const [findings, setFindings] = useState<FindingInput[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const setFinding = (i: number, k: keyof FindingInput, v: string) => setFindings((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await SafetyInspectionsService.complete(row.id, {
        score,
        completedDate,
        remarks: remarks || undefined,
        findings: findings.filter((f) => f.title.trim()),
      });
      onDone(res.findings.length);
    } catch (e) {
      setError(apiError(e, 'Could not record the result'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={`Result of ${row.code}`} subtitle={row.title} onClose={onClose} onSubmit={submit} submitLabel="Complete inspection" busy={busy} error={error} wide>
      <div className="grid grid-cols-3 gap-3">
        <label className="text-sm">
          Score (0 to 100)
          <input type="number" min={0} max={100} required className={input} value={score} onChange={(e) => setScore(Number(e.target.value))} />
        </label>
        <label className="text-sm">
          Completed on
          <input type="date" max={today()} required className={input} value={completedDate} onChange={(e) => setCompletedDate(e.target.value)} />
        </label>
        <label className="text-sm">
          Remarks
          <input className={input} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
        </label>
      </div>
      <div className="space-y-2">
        <div className="text-sm font-medium">Findings</div>
        {findings.length === 0 && <p className="text-sm text-gray-500">No findings; add one for each non-conformity seen.</p>}
        {findings.map((f, i) => (
          <div key={i} className="grid grid-cols-12 gap-2">
            <input className="col-span-5 border rounded px-2 py-1.5 text-sm" placeholder="Finding" value={f.title} onChange={(e) => setFinding(i, 'title', e.target.value)} />
            <select className="col-span-2 border rounded px-2 py-1.5 text-sm" value={f.severity} onChange={(e) => setFinding(i, 'severity', e.target.value)}>
              {LEVELS.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
            <input className="col-span-3 border rounded px-2 py-1.5 text-sm" placeholder="Owner" value={f.assignedTo} onChange={(e) => setFinding(i, 'assignedTo', e.target.value)} />
            <input type="date" className="col-span-2 border rounded px-2 py-1.5 text-sm" value={f.dueDate} onChange={(e) => setFinding(i, 'dueDate', e.target.value)} />
          </div>
        ))}
        <button type="button" className="text-sm text-blue-600" onClick={() => setFindings((l) => [...l, { ...blank }])}>
          + Add finding
        </button>
      </div>
    </Shell>
  );
}

function TextDialog({
  title,
  field,
  submitLabel,
  onClose,
  onSubmit,
}: {
  title: string;
  field: string;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (text: string) => Promise<unknown>;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await onSubmit(text);
    } catch (e) {
      setError(apiError(e, 'The action failed'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell title={title} onClose={onClose} onSubmit={submit} submitLabel={submitLabel} busy={busy} error={error}>
      <label className="text-sm block">
        {field}
        <textarea required rows={3} className={input} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
    </Shell>
  );
}
