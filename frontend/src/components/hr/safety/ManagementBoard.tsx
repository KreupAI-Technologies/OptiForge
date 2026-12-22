'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ClipboardList } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Shell } from '@/components/sales/DialogShell';
import {
  apiError,
  COMMITTEE_ROLES,
  ManagementRecord,
  POLICY_CATEGORIES,
  PolicyInput,
  SafetyManagementService,
  TRAINING_CATEGORIES,
} from '@/services/safety-health.service';
import { BoardHeader, btn, btnGood, btnPrimary, Field, inputCls, Notices, Pill, SearchBox, StatGrid, TableShell, today, useBoardAction } from './BoardKit';

export type ManagementView = 'policies' | 'training' | 'committee';

type Dialog =
  | { kind: 'policy'; row?: ManagementRecord }
  | { kind: 'text'; action: 'revise' | 'retire' | 'cancel' | 'end-term' | 'action-done'; row: ManagementRecord }
  | { kind: 'training' }
  | { kind: 'complete'; row: ManagementRecord }
  | { kind: 'member' }
  | { kind: 'meeting' }
  | { kind: 'minutes'; row: ManagementRecord };

const TEXT_LABEL: Record<string, [string, string]> = {
  revise: ['Start a new version', 'What changes in this version?'],
  retire: ['Retire policy', 'Reason'],
  cancel: ['Cancel training', 'Reason'],
  'end-term': ['End committee term', 'Reason'],
  'action-done': ['Close action item', 'What was done?'],
};

/**
 * Safety management. policies: draft, publish (not by the author), new
 * versions, staff acknowledgement, download, retire; training: schedule a
 * safety training per employee, record pass / fail (certificate validity),
 * expiry tracking; committee: roster, meetings with minutes and action items.
 */
export default function ManagementBoard({ view, title, subtitle }: { view: ManagementView; title: string; subtitle: string }) {
  const [rows, setRows] = useState<ManagementRecord[]>([]);
  const [meetings, setMeetings] = useState<ManagementRecord[]>([]);
  const [actions, setActions] = useState<ManagementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showAllActions, setShowAllActions] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (view === 'committee') {
        const [m, mt, a] = await Promise.all([
          SafetyManagementService.list('committee'),
          SafetyManagementService.list('committee-meeting'),
          SafetyManagementService.list('committee-action'),
        ]);
        setRows(m);
        setMeetings(mt);
        setActions(a);
      } else {
        setRows(await SafetyManagementService.list(view === 'policies' ? 'policy' : 'training'));
      }
    } catch (e) {
      act.setError(apiError(e, 'Could not load'));
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  const act = useBoardAction(load, apiError);

  useEffect(() => {
    load();
  }, [load]);

  const q = search.trim().toLowerCase();
  const shown = useMemo(
    () => (q ? rows.filter((r) => `${r.code} ${r.title} ${r.category} ${r.memberName} ${r.owner} ${r.trainer} ${r.department} ${r.role}`.toLowerCase().includes(q)) : rows),
    [rows, q],
  );
  const expired = (r: ManagementRecord) => r.status === 'completed' && !!r.reviewDate && r.reviewDate < today();
  const soon = (r: ManagementRecord) => r.status === 'completed' && !!r.reviewDate && r.reviewDate >= today() && r.reviewDate <= new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);

  const stats =
    view === 'policies'
      ? ([
          ['Policies', rows.length],
          ['Active', rows.filter((r) => r.status === 'active').length],
          ['Awaiting publication', rows.filter((r) => r.status === 'draft').length],
          ['Review overdue', rows.filter((r) => r.status === 'active' && (r.reviewDate ?? '9') < today()).length],
        ] as const)
      : view === 'training'
        ? ([
            ['Training records', rows.length],
            ['Scheduled', rows.filter((r) => r.status === 'scheduled').length],
            ['Certificates expiring in 30 days', rows.filter(soon).length],
            ['Expired', rows.filter(expired).length],
          ] as const)
        : ([
            ['Active members', rows.filter((r) => r.status === 'active').length],
            ['Meetings held', meetings.filter((m) => m.status === 'completed').length],
            ['Open action items', actions.filter((a) => a.status === 'open').length],
            ['Overdue actions', actions.filter((a) => a.status === 'open' && (a.reviewDate ?? '9') < today()).length],
          ] as const);

  const exportRows = () =>
    exportToCsv(
      `safety-${view}`,
      view === 'policies'
        ? shown.map((r) => ({ code: r.code ?? '', title: r.title ?? '', category: r.category ?? '', version: r.version ?? '', owner: r.owner ?? '', effective: r.effectiveDate ?? '', review: r.reviewDate ?? '', acknowledged: (r.meta?.acknowledgements ?? []).length, status: r.status }))
        : view === 'training'
          ? shown.map((r) => ({ code: r.code ?? '', employee: r.memberName ?? '', course: r.title ?? '', category: r.category ?? '', trainer: r.trainer ?? '', scheduled: r.scheduledDate ?? '', completed: r.completedDate ?? '', score: r.compliancePercent ?? '', validUntil: r.reviewDate ?? '', status: r.status }))
          : actions.map((a) => ({ code: a.code ?? '', action: a.title ?? '', owner: a.owner ?? '', due: a.reviewDate ?? '', priority: a.meta?.priority ?? '', status: a.status })),
    );

  const downloadPolicy = (p: ManagementRecord) => {
    const text = [
      `${p.code} ${p.title} v${p.version}`,
      `Category: ${p.category}   Owner: ${p.owner}   Status: ${p.status}`,
      `Effective: ${p.effectiveDate ?? '—'}   Next review: ${p.reviewDate ?? '—'}`,
      '',
      p.description ?? '',
    ].join('\n');
    const blob = new Blob([text], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${p.code}-v${p.version}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const remove = (r: ManagementRecord) => {
    if (!window.confirm(`Delete ${r.code}?`)) return;
    act.run(() => SafetyManagementService.remove(r.id), `${r.code} deleted`);
  };

  const headerAction: Record<ManagementView, [string, Dialog]> = {
    policies: ['New policy', { kind: 'policy' }],
    training: ['Schedule training', { kind: 'training' }],
    committee: ['Schedule meeting', { kind: 'meeting' }],
  };

  const shownActions = showAllActions ? actions : actions.filter((a) => a.status === 'open');

  return (
    <div className="w-full h-full px-3 py-2 space-y-3">
      <BoardHeader
        icon={<ClipboardList className="h-6 w-6 text-orange-600" />}
        title={title}
        subtitle={subtitle}
        onRefresh={load}
        onExport={exportRows}
        actionLabel={headerAction[view][0]}
        onAction={() => setDialog(headerAction[view][1])}
      />
      <StatGrid stats={stats} />
      <SearchBox value={search} onChange={setSearch} />
      <Notices error={act.error} notice={act.notice} />

      {view === 'policies' && (
        <TableShell head={['Policy', 'Category', 'Version', 'Effective / review', 'Acknowledged', 'Status', 'Actions']} loading={loading} empty={!shown.length}>
          {shown.map((r) => (
            <tr key={r.id} className="border-t align-top">
              <td className="px-3 py-2 max-w-sm">
                <div className="font-medium">{r.title}</div>
                <div className="text-xs text-gray-500">
                  {r.code} · owner {r.owner}
                </div>
                {r.status === 'draft' && r.meta?.changeNote && <div className="text-xs text-amber-700">Change: {r.meta.changeNote}</div>}
              </td>
              <td className="px-3 py-2">{r.category}</td>
              <td className="px-3 py-2">v{r.version}</td>
              <td className="px-3 py-2">
                {r.effectiveDate ?? '—'}
                {r.reviewDate && <div className={`text-xs ${r.status === 'active' && r.reviewDate < today() ? 'text-red-600' : 'text-gray-500'}`}>review {r.reviewDate}</div>}
              </td>
              <td className="px-3 py-2">{r.status === 'active' ? `${(r.meta?.acknowledgements ?? []).length} people` : '—'}</td>
              <td className="px-3 py-2">
                <Pill value={r.status} />
              </td>
              <td className="px-3 py-2">
                <div className="flex flex-wrap gap-1">
                  <button className={btn} onClick={() => downloadPolicy(r)}>
                    Download
                  </button>
                  {r.status === 'draft' && (
                    <>
                      <button className={btn} onClick={() => setDialog({ kind: 'policy', row: r })}>
                        Edit
                      </button>
                      <button className={btnGood} disabled={act.busy} onClick={() => act.run(() => SafetyManagementService.publishPolicy(r.id), `${r.code} v${r.version} published`)}>
                        Publish
                      </button>
                    </>
                  )}
                  {r.status === 'active' && (
                    <>
                      <button className={btnPrimary} disabled={act.busy} onClick={() => act.run(() => SafetyManagementService.acknowledgePolicy(r.id), `You acknowledged ${r.code} v${r.version}`)}>
                        Acknowledge
                      </button>
                      <button className={btn} onClick={() => setDialog({ kind: 'text', action: 'revise', row: r })}>
                        New version
                      </button>
                    </>
                  )}
                  {r.status !== 'retired' && (
                    <button className={btn} onClick={() => setDialog({ kind: 'text', action: 'retire', row: r })}>
                      Retire
                    </button>
                  )}
                  {r.status === 'draft' && !(r.meta?.history ?? []).length && (
                    <button className={`${btn} text-red-700`} onClick={() => remove(r)}>
                      Delete
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </TableShell>
      )}

      {view === 'training' && (
        <TableShell head={['Employee', 'Training', 'Trainer', 'Date', 'Result / valid until', 'Status', 'Actions']} loading={loading} empty={!shown.length}>
          {shown.map((r) => (
            <tr key={r.id} className="border-t align-top">
              <td className="px-3 py-2">
                {r.memberName}
                {r.department && <div className="text-xs text-gray-500">{r.department}</div>}
              </td>
              <td className="px-3 py-2">
                <div className="font-medium">{r.title}</div>
                <div className="text-xs text-gray-500">
                  {r.code} · {r.category}
                </div>
              </td>
              <td className="px-3 py-2">{r.trainer}</td>
              <td className="px-3 py-2">{r.completedDate ?? r.scheduledDate}</td>
              <td className="px-3 py-2">
                {r.compliancePercent != null && r.compliancePercent !== '' ? `${Number(r.compliancePercent)}%` : '—'}
                {r.reviewDate && (
                  <div className={`text-xs ${expired(r) ? 'text-red-600 font-medium' : soon(r) ? 'text-amber-700' : 'text-gray-500'}`}>
                    {expired(r) ? 'expired' : 'valid until'} {r.reviewDate}
                  </div>
                )}
              </td>
              <td className="px-3 py-2">
                <Pill value={expired(r) ? 'expired' : r.status} />
              </td>
              <td className="px-3 py-2">
                <div className="flex flex-wrap gap-1">
                  {r.status === 'scheduled' && (
                    <>
                      <button className={btnGood} onClick={() => setDialog({ kind: 'complete', row: r })}>
                        Record result
                      </button>
                      <button className={btn} onClick={() => setDialog({ kind: 'text', action: 'cancel', row: r })}>
                        Cancel
                      </button>
                    </>
                  )}
                  {['cancelled', 'scheduled'].includes(r.status) && (
                    <button className={`${btn} text-red-700`} onClick={() => remove(r)}>
                      Delete
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </TableShell>
      )}

      {view === 'committee' && (
        <>
          <div className="flex justify-between items-center">
            <h2 className="font-semibold text-gray-800">Committee roster</h2>
            <div className="flex gap-2">
              <button className={btnPrimary} onClick={() => setDialog({ kind: 'member' })}>
                Manage roster: add member
              </button>
              <Link href="/hr/safety/incidents/near-miss" className={`${btn} inline-flex items-center`}>
                Submit observation
              </Link>
            </div>
          </div>
          <TableShell head={['Member', 'Role', 'Department', 'Term', 'Status', 'Actions']} loading={loading} empty={!shown.length}>
            {shown.map((r) => (
              <tr key={r.id} className="border-t align-top">
                <td className="px-3 py-2">
                  {r.memberName}
                  <div className="text-xs text-gray-500">{r.code}</div>
                </td>
                <td className="px-3 py-2">{r.role}</td>
                <td className="px-3 py-2">{r.department ?? '—'}</td>
                <td className="px-3 py-2">
                  {r.effectiveDate} → {r.reviewDate}
                </td>
                <td className="px-3 py-2">
                  <Pill value={r.status} />
                </td>
                <td className="px-3 py-2">
                  {r.status === 'active' && (
                    <button className={btn} onClick={() => setDialog({ kind: 'text', action: 'end-term', row: r })}>
                      End term
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </TableShell>

          <h2 className="font-semibold text-gray-800">Meetings</h2>
          <TableShell head={['Meeting', 'When / where', 'Minutes', 'Status', 'Actions']} loading={loading} empty={!meetings.length}>
            {meetings.map((m) => (
              <tr key={m.id} className="border-t align-top">
                <td className="px-3 py-2">
                  <div className="font-medium">{m.title}</div>
                  <div className="text-xs text-gray-500">{m.code}</div>
                  {m.description && <div className="text-xs text-gray-500 max-w-xs">Agenda: {m.description}</div>}
                </td>
                <td className="px-3 py-2">
                  {m.scheduledDate} {m.meta?.time ?? ''}
                  {m.meta?.room && <div className="text-xs text-gray-500">{m.meta.room}</div>}
                </td>
                <td className="px-3 py-2 text-xs max-w-sm">
                  {m.meta?.minutes ?? '—'}
                  {m.meta?.attendees && <div className="text-gray-500">{(m.meta.attendees ?? []).length} attended · {m.meta.actionCount ?? 0} action(s)</div>}
                </td>
                <td className="px-3 py-2">
                  <Pill value={m.status} />
                </td>
                <td className="px-3 py-2">
                  {m.status === 'scheduled' && (
                    <div className="flex gap-1">
                      <button className={btnGood} disabled={(m.scheduledDate ?? '') > today()} title={(m.scheduledDate ?? '') > today() ? 'After the meeting' : ''} onClick={() => setDialog({ kind: 'minutes', row: m })}>
                        Record minutes
                      </button>
                      <button className={`${btn} text-red-700`} onClick={() => remove(m)}>
                        Delete
                      </button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </TableShell>

          <div className="flex justify-between items-center">
            <h2 className="font-semibold text-gray-800">Action items</h2>
            <button className={btn} onClick={() => setShowAllActions(!showAllActions)}>
              {showAllActions ? 'Show open only' : 'View all action items'}
            </button>
          </div>
          <TableShell head={['Action', 'Owner', 'Due', 'Priority', 'Status', '']} loading={loading} empty={!shownActions.length}>
            {shownActions.map((a) => (
              <tr key={a.id} className="border-t align-top">
                <td className="px-3 py-2">
                  {a.title}
                  <div className="text-xs text-gray-500">
                    {a.code} {a.meta?.note ? `· ${a.meta.note}` : ''}
                  </div>
                </td>
                <td className="px-3 py-2">{a.owner}</td>
                <td className={`px-3 py-2 ${a.status === 'open' && (a.reviewDate ?? '9') < today() ? 'text-red-600' : ''}`}>{a.reviewDate}</td>
                <td className="px-3 py-2">
                  <Pill value={a.meta?.priority} />
                </td>
                <td className="px-3 py-2">
                  <Pill value={a.status} />
                </td>
                <td className="px-3 py-2">
                  {a.status === 'open' && (
                    <button className={btnGood} onClick={() => setDialog({ kind: 'text', action: 'action-done', row: a })}>
                      Done
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </TableShell>
        </>
      )}

      {dialog?.kind === 'text' && (
        <TextDialog
          title={`${TEXT_LABEL[dialog.action][0]}: ${dialog.row.code}`}
          label={TEXT_LABEL[dialog.action][1]}
          optional={dialog.action === 'action-done'}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(text) => {
            const id = dialog.row.id;
            const fn = {
              revise: () => SafetyManagementService.revisePolicy(id, text),
              retire: () => SafetyManagementService.retire(id, text),
              cancel: () => SafetyManagementService.cancelTraining(id, text),
              'end-term': () => SafetyManagementService.endTerm(id, text),
              'action-done': () => SafetyManagementService.completeAction(id, text || undefined),
            }[dialog.action];
            act.run(fn, `${dialog.row.code} updated`, () => setDialog(null));
          }}
        />
      )}
      {dialog?.kind === 'policy' && (
        <PolicyDialog
          row={dialog.row}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(b) =>
            act.run(
              () => (dialog.row ? SafetyManagementService.updatePolicy(dialog.row.id, b) : SafetyManagementService.createPolicy(b)),
              dialog.row ? `${b.title} saved` : `${b.title} drafted; someone else publishes it`,
              () => setDialog(null),
            )
          }
        />
      )}
      {dialog?.kind === 'training' && (
        <TrainingDialog busy={act.busy} error={act.error} onClose={() => setDialog(null)} onSave={(b) => act.run(() => SafetyManagementService.scheduleTraining(b), `${b.title} scheduled for ${b.memberName}`, () => setDialog(null))} />
      )}
      {dialog?.kind === 'complete' && (
        <CompleteTrainingDialog
          row={dialog.row}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(b) => act.run(() => SafetyManagementService.completeTraining(dialog.row.id, b), `${dialog.row.code} recorded`, () => setDialog(null))}
        />
      )}
      {dialog?.kind === 'member' && (
        <MemberDialog busy={act.busy} error={act.error} onClose={() => setDialog(null)} onSave={(b) => act.run(() => SafetyManagementService.addMember(b), `${b.memberName} added`, () => setDialog(null))} />
      )}
      {dialog?.kind === 'meeting' && (
        <MeetingDialog busy={act.busy} error={act.error} onClose={() => setDialog(null)} onSave={(b) => act.run(() => SafetyManagementService.scheduleMeeting(b), `${b.title} scheduled`, () => setDialog(null))} />
      )}
      {dialog?.kind === 'minutes' && (
        <MinutesDialog
          row={dialog.row}
          members={rows.filter((r) => r.status === 'active').map((r) => r.memberName ?? '')}
          busy={act.busy}
          error={act.error}
          onClose={() => setDialog(null)}
          onSave={(b) => act.run(() => SafetyManagementService.recordMinutes(dialog.row.id, b), `Minutes recorded for ${dialog.row.code}`, () => setDialog(null))}
        />
      )}
    </div>
  );
}

type P<T> = { busy: boolean; error: string | null; onClose: () => void; onSave: (b: T) => void };

function TextDialog({ title, label, optional, ...p }: { title: string; label: string; optional?: boolean } & P<string>) {
  const [text, setText] = useState('');
  return (
    <Shell title={title} onClose={p.onClose} busy={p.busy} error={p.error} submitLabel="Save" onSubmit={() => p.onSave(text.trim())}>
      <Field label={label}>
        <textarea className={inputCls} rows={3} required={!optional} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
    </Shell>
  );
}

function PolicyDialog({ row, ...p }: { row?: ManagementRecord } & P<PolicyInput>) {
  const [f, setF] = useState({
    title: row?.title ?? '',
    category: row?.category ?? POLICY_CATEGORIES[0],
    owner: row?.owner ?? '',
    description: row?.description ?? '',
    reviewEveryMonths: String(row?.meta?.reviewEveryMonths ?? 12),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title={row ? `Edit ${row.code} v${row.version}` : 'New safety policy'}
      subtitle="Someone other than the author publishes it"
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Save draft"
      wide
      onSubmit={() =>
        p.onSave({ title: (f.title ?? '').trim(), category: f.category, owner: (f.owner ?? '').trim(), description: (f.description ?? '').trim() || undefined, reviewEveryMonths: Number(f.reviewEveryMonths) || 12 })
      }
    >
      <Field label="Title">
        <input className={inputCls} required value={f.title} onChange={set('title')} />
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Category">
          <select className={inputCls} value={f.category} onChange={set('category')}>
            {POLICY_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Owner">
          <input className={inputCls} required value={f.owner} onChange={set('owner')} />
        </Field>
        <Field label="Review every (months)">
          <input className={inputCls} type="number" min={1} max={36} value={f.reviewEveryMonths} onChange={set('reviewEveryMonths')} />
        </Field>
      </div>
      <Field label="Policy text">
        <textarea className={inputCls} rows={8} value={f.description} onChange={set('description')} />
      </Field>
    </Shell>
  );
}

function TrainingDialog(p: P<Parameters<typeof SafetyManagementService.scheduleTraining>[0]>) {
  const [f, setF] = useState({ title: '', category: TRAINING_CATEGORIES[0], memberName: '', department: '', trainer: '', scheduledDate: today(), validityMonths: '12', duration: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title="Schedule safety training"
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Schedule"
      onSubmit={() =>
        p.onSave({
          title: (f.title ?? '').trim(),
          category: f.category,
          memberName: (f.memberName ?? '').trim(),
          department: (f.department ?? '').trim() || undefined,
          trainer: (f.trainer ?? '').trim(),
          scheduledDate: f.scheduledDate,
          validityMonths: Number(f.validityMonths) || 12,
          duration: (f.duration ?? '').trim() || undefined,
        })
      }
    >
      <div className="grid grid-cols-2 gap-2">
        <Field label="Training">
          <input className={inputCls} required value={f.title} onChange={set('title')} />
        </Field>
        <Field label="Category">
          <select className={inputCls} value={f.category} onChange={set('category')}>
            {TRAINING_CATEGORIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field label="Employee">
          <input className={inputCls} required value={f.memberName} onChange={set('memberName')} />
        </Field>
        <Field label="Department">
          <input className={inputCls} value={f.department} onChange={set('department')} />
        </Field>
        <Field label="Trainer">
          <input className={inputCls} required value={f.trainer} onChange={set('trainer')} />
        </Field>
        <Field label="Date">
          <input className={inputCls} type="date" min={today()} required value={f.scheduledDate} onChange={set('scheduledDate')} />
        </Field>
        <Field label="Certificate valid (months)">
          <input className={inputCls} type="number" min={1} max={120} value={f.validityMonths} onChange={set('validityMonths')} />
        </Field>
        <Field label="Duration">
          <input className={inputCls} value={f.duration} onChange={set('duration')} placeholder="e.g. 4 h" />
        </Field>
      </div>
    </Shell>
  );
}

function CompleteTrainingDialog({ row, ...p }: { row: ManagementRecord } & P<{ completedDate?: string; passed: boolean; score?: number; certificateNo?: string }>) {
  const [completedDate, setCompletedDate] = useState(today());
  const [passed, setPassed] = useState(true);
  const [score, setScore] = useState('');
  const [certificateNo, setCertificateNo] = useState('');
  return (
    <Shell
      title={`Record ${row.code}`}
      subtitle={`${row.title} for ${row.memberName}`}
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Record result"
      onSubmit={() => p.onSave({ completedDate, passed, score: score === '' ? undefined : Number(score), certificateNo: certificateNo.trim() || undefined })}
    >
      <div className="grid grid-cols-2 gap-2">
        <Field label="Completed on">
          <input className={inputCls} type="date" max={today()} value={completedDate} onChange={(e) => setCompletedDate(e.target.value)} />
        </Field>
        <Field label="Result">
          <select className={inputCls} value={passed ? 'pass' : 'fail'} onChange={(e) => setPassed(e.target.value === 'pass')}>
            <option value="pass">Passed</option>
            <option value="fail">Failed</option>
          </select>
        </Field>
        <Field label="Score (%)">
          <input className={inputCls} type="number" min={0} max={100} value={score} onChange={(e) => setScore(e.target.value)} />
        </Field>
        <Field label="Certificate no.">
          <input className={inputCls} value={certificateNo} onChange={(e) => setCertificateNo(e.target.value)} />
        </Field>
      </div>
    </Shell>
  );
}

function MemberDialog(p: P<{ memberName: string; role: string; department?: string; termEnds: string }>) {
  const [f, setF] = useState({ memberName: '', role: 'Member', department: '', termEnds: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title="Add committee member"
      subtitle="One chairperson and one secretary at a time"
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Add"
      onSubmit={() => p.onSave({ memberName: (f.memberName ?? '').trim(), role: f.role, department: (f.department ?? '').trim() || undefined, termEnds: f.termEnds })}
    >
      <div className="grid grid-cols-2 gap-2">
        <Field label="Name">
          <input className={inputCls} required value={f.memberName} onChange={set('memberName')} />
        </Field>
        <Field label="Role">
          <select className={inputCls} value={f.role} onChange={set('role')}>
            {COMMITTEE_ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </Field>
        <Field label="Department">
          <input className={inputCls} value={f.department} onChange={set('department')} />
        </Field>
        <Field label="Term ends">
          <input className={inputCls} type="date" min={today()} required value={f.termEnds} onChange={set('termEnds')} />
        </Field>
      </div>
    </Shell>
  );
}

function MeetingDialog(p: P<{ title: string; scheduledDate: string; time?: string; room?: string; agenda?: string }>) {
  const [f, setF] = useState({ title: '', scheduledDate: today(), time: '', room: '', agenda: '' });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });
  return (
    <Shell
      title="Schedule committee meeting"
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Schedule"
      onSubmit={() => p.onSave({ title: (f.title ?? '').trim(), scheduledDate: f.scheduledDate, time: f.time || undefined, room: (f.room ?? '').trim() || undefined, agenda: (f.agenda ?? '').trim() || undefined })}
    >
      <Field label="Title">
        <input className={inputCls} required value={f.title} onChange={set('title')} />
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label="Date">
          <input className={inputCls} type="date" min={today()} required value={f.scheduledDate} onChange={set('scheduledDate')} />
        </Field>
        <Field label="Time">
          <input className={inputCls} type="time" value={f.time} onChange={set('time')} />
        </Field>
        <Field label="Room">
          <input className={inputCls} value={f.room} onChange={set('room')} />
        </Field>
      </div>
      <Field label="Agenda">
        <textarea className={inputCls} rows={3} value={f.agenda} onChange={set('agenda')} />
      </Field>
    </Shell>
  );
}

function MinutesDialog({ row, members, ...p }: { row: ManagementRecord; members: string[] } & P<{ minutes: string; attendees: string[]; actions?: Array<{ title: string; owner: string; due: string; priority: string }> }>) {
  const [minutes, setMinutes] = useState('');
  const [attendees, setAttendees] = useState(members.join(', '));
  const [items, setItems] = useState<Array<{ title: string; owner: string; due: string; priority: string }>>([]);
  return (
    <Shell
      title={`Minutes: ${row.title}`}
      subtitle={`${row.code} on ${row.scheduledDate}`}
      wide
      onClose={p.onClose}
      busy={p.busy}
      error={p.error}
      submitLabel="Record minutes"
      onSubmit={() =>
        p.onSave({
          minutes: minutes.trim(),
          attendees: attendees.split(',').map((s) => s.trim()).filter(Boolean),
          actions: items.filter((i) => (i.title ?? '').trim()),
        })
      }
    >
      <Field label="Attendees (comma separated)">
        <input className={inputCls} required value={attendees} onChange={(e) => setAttendees(e.target.value)} />
      </Field>
      <Field label="Minutes">
        <textarea className={inputCls} rows={4} required value={minutes} onChange={(e) => setMinutes(e.target.value)} />
      </Field>
      <div className="flex justify-between items-center">
        <span className="text-sm text-gray-700">Action items</span>
        <button type="button" className={btn} onClick={() => setItems([...items, { title: '', owner: '', due: today(), priority: 'Medium' }])}>
          Add action
        </button>
      </div>
      {items.map((it, i) => (
        <div key={i} className="grid grid-cols-6 gap-1">
          <input className={`${inputCls} col-span-2`} placeholder="Action" value={it.title} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
          <input className={inputCls} placeholder="Owner" value={it.owner} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, owner: e.target.value } : x)))} />
          <input className={inputCls} type="date" value={it.due} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, due: e.target.value } : x)))} />
          <select className={inputCls} value={it.priority} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, priority: e.target.value } : x)))}>
            {['Low', 'Medium', 'High', 'Critical'].map((pr) => (
              <option key={pr}>{pr}</option>
            ))}
          </select>
          <button type="button" className={btn} onClick={() => setItems(items.filter((_, j) => j !== i))}>
            Remove
          </button>
        </div>
      ))}
    </Shell>
  );
}
