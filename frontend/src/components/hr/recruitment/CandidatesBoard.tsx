'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Download, Plus, RefreshCw, Search, Users, X } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import {
  Candidate,
  CandidateDetail,
  CandidateStage,
  Interview,
  PIPELINE,
  Requisition,
  recruitmentService as api,
} from '@/services/hr-recruitment.service';
import { CandidateDialog, FeedbackDialog, HireDialog, OfferDialog, ScheduleDialog } from './CandidateDialogs';
import { Badge, ReasonDialog, RecruitmentTabs, day, errText, input, money, when, useAction } from './ui';

type Dialog =
  | { kind: 'add' }
  | { kind: 'edit' | 'schedule' | 'hire'; c: Candidate }
  | { kind: 'offer'; c: CandidateDetail }
  | { kind: 'reject' | 'withdraw'; c: Candidate }
  | { kind: 'feedback'; i: Interview };

const ALL_STAGES: CandidateStage[] = [...PIPELINE, 'Rejected', 'Withdrawn'];

/** HR > Recruitment > Candidates: the pipeline, with each candidate's next step. */
export default function CandidatesBoard() {
  const params = useSearchParams();
  const [requisitionId, setRequisitionId] = useState(params.get('requisitionId') ?? '');
  const [stage, setStage] = useState<string>('');
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState<Candidate[]>([]);
  const [requisitions, setRequisitions] = useState<Requisition[]>([]);
  const [selected, setSelected] = useState<CandidateDetail | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDetail = useCallback(async (id?: string) => {
    if (!id) return;
    setSelected(await api.candidate(id));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [c, r] = await Promise.all([api.candidates({ requisitionId: requisitionId || undefined }), api.requisitions()]);
      setRows(c);
      setRequisitions(r);
    } finally {
      setLoading(false);
    }
  }, [requisitionId]);

  const reload = useCallback(async () => {
    await load();
    if (selected) await loadDetail(selected.id);
  }, [load, loadDetail, selected]);
  const { busy, error, setError, run } = useAction(reload);

  useEffect(() => {
    load().catch((e) => setError(errText(e)));
  }, [load, setError]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (c) =>
        (!stage || c.stage === stage) &&
        (!q || [c.firstName, c.lastName, c.email, c.candidateNumber, c.skills].some((v) => v?.toLowerCase().includes(q))),
    );
  }, [rows, stage, search]);

  const counts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const c of rows) out[c.stage] = (out[c.stage] ?? 0) + 1;
    return out;
  }, [rows]);

  const openReqs = requisitions.filter((r) => r.status === 'Open');
  const open = (c: Candidate) => loadDetail(c.id).catch((e) => setError(errText(e)));

  const nextSteps = (c: CandidateDetail) => {
    const b = (label: string, fn: () => void, tone = 'bg-blue-600 text-white') => (
      <button key={label} disabled={busy === c.id} onClick={fn} className={`px-3 py-1.5 rounded-lg text-xs font-medium ${tone} disabled:opacity-50`}>
        {label}
      </button>
    );
    const out: React.ReactNode[] = [];
    const accepted = (c.offers ?? []).find((o) => o.status === 'Accepted');
    if (c.stage === 'Applied') out.push(b('Move to screening', () => run(c.id, () => api.moveCandidate(c.id, 'Screening'))));
    if (['Applied', 'Screening', 'Interview'].includes(c.stage)) out.push(b('Schedule interview', () => setDialog({ kind: 'schedule', c })));
    if (c.stage === 'Interview') out.push(b('Make offer', () => setDialog({ kind: 'offer', c }), 'bg-green-600 text-white'));
    if (c.stage === 'Offer' && accepted) out.push(b('Hire', () => setDialog({ kind: 'hire', c }), 'bg-green-600 text-white'));
    if (['Applied', 'Screening', 'Interview', 'Offer'].includes(c.stage)) {
      out.push(b('Edit', () => setDialog({ kind: 'edit', c }), 'border bg-white text-gray-700'));
      out.push(b('Reject', () => setDialog({ kind: 'reject', c }), 'border border-red-300 bg-white text-red-600'));
      out.push(b('Withdrawn', () => setDialog({ kind: 'withdraw', c }), 'border bg-white text-gray-600'));
    }
    return out;
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><Users className="h-6 w-6 text-blue-600" /> Candidates</h1>
          <p className="text-sm text-gray-500">Applied → screening → interviews → offer → hired.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => reload()} className="px-3 py-2 rounded-lg border text-sm flex items-center gap-1"><RefreshCw className="h-4 w-4" /> Refresh</button>
          <button
            onClick={() =>
              exportToCsv('candidates', shown.map((c) => ({
                Number: c.candidateNumber, Name: `${c.firstName} ${c.lastName}`, Email: c.email, Phone: c.phone ?? '',
                Requisition: c.requisitionNumber ?? '', Stage: c.stage, Source: c.source, Experience: c.experienceYears ?? '',
                'Expected CTC': c.expectedSalary ?? '', Applied: day(c.createdAt),
              })))
            }
            className="px-3 py-2 rounded-lg border text-sm flex items-center gap-1"
          >
            <Download className="h-4 w-4" /> Export
          </button>
          <button onClick={() => setDialog({ kind: 'add' })} disabled={!openReqs.length} title={openReqs.length ? '' : 'No open requisition'}
            className="px-3 py-2 rounded-lg bg-blue-600 text-white text-sm flex items-center gap-1 disabled:opacity-50">
            <Plus className="h-4 w-4" /> Add candidate
          </button>
        </div>
      </div>
      <RecruitmentTabs />

      <div className="flex flex-wrap gap-2">
        {ALL_STAGES.map((s) => (
          <button key={s} onClick={() => setStage(stage === s ? '' : s)}
            className={`px-3 py-1.5 rounded-full text-xs border ${stage === s ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-700'}`}>
            {s} ({counts[s] ?? 0})
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative">
          <Search className="h-4 w-4 absolute left-2 top-2.5 text-gray-400" />
          <input className={`${input} pl-8 w-64`} placeholder="Search name, email, skills" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className={`${input} w-72`} value={requisitionId} onChange={(e) => setRequisitionId(e.target.value)}>
          <option value="">All requisitions</option>
          {requisitions.map((r) => <option key={r.id} value={r.id}>{r.requisitionNumber} — {r.title} ({r.status})</option>)}
        </select>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      {notice && <p className="text-sm text-green-700">{notice}</p>}

      <div className="flex gap-4 items-start">
        <div className="flex-1 bg-white border rounded-lg overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">Candidate</th>
                <th className="px-3 py-2">Requisition</th>
                <th className="px-3 py-2">Experience</th>
                <th className="px-3 py-2">Expected CTC</th>
                <th className="px-3 py-2">Source</th>
                <th className="px-3 py-2">Stage</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {loading && !rows.length ? (
                <tr><td colSpan={6} className="px-3 py-6 text-center text-gray-500">Loading…</td></tr>
              ) : !shown.length ? (
                <tr><td colSpan={6} className="px-3 py-6 text-center text-gray-500">No candidates.</td></tr>
              ) : (
                shown.map((c) => (
                  <tr key={c.id} onClick={() => open(c)} className={`cursor-pointer hover:bg-blue-50 ${selected?.id === c.id ? 'bg-blue-50' : ''}`}>
                    <td className="px-3 py-2">
                      <p className="font-medium text-gray-900">{c.firstName} {c.lastName}</p>
                      <p className="text-xs text-gray-500">{c.candidateNumber} · {c.email}</p>
                    </td>
                    <td className="px-3 py-2 text-xs">{c.requisitionNumber}<p className="text-gray-500">{c.requisitionTitle}</p></td>
                    <td className="px-3 py-2">{c.experienceYears != null ? `${c.experienceYears} yrs` : '—'}</td>
                    <td className="px-3 py-2">{money(c.expectedSalary)}</td>
                    <td className="px-3 py-2">{c.source}</td>
                    <td className="px-3 py-2"><Badge value={c.stage} /></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {selected && (
          <aside className="w-[26rem] shrink-0 bg-white border rounded-lg p-4 space-y-3">
            <div className="flex justify-between items-start">
              <div>
                <h2 className="font-semibold text-gray-900">{selected.firstName} {selected.lastName}</h2>
                <p className="text-xs text-gray-500">{selected.candidateNumber} · {selected.email}{selected.phone ? ` · ${selected.phone}` : ''}</p>
                <p className="text-xs text-gray-500">{selected.requisition?.requisitionNumber} — {selected.requisition?.title}</p>
              </div>
              <button onClick={() => setSelected(null)} aria-label="Close" className="p-1 rounded hover:bg-gray-100"><X className="h-4 w-4" /></button>
            </div>
            <div className="flex items-center gap-2"><Badge value={selected.stage} />{selected.rating ? <span className="text-xs text-gray-600">Rating {selected.rating}/5</span> : null}</div>
            {selected.rejectionReason && <p className="text-xs text-red-600">{selected.rejectionReason}</p>}
            {selected.employeeId && (
              <p className="text-sm text-green-700">
                Hired as <Link className="underline" href={`/hr/employees/view/${selected.employeeId}`}>{selected.employeeCode}</Link>
              </p>
            )}
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
              <dt className="text-gray-500">Current</dt><dd>{[selected.currentDesignation, selected.currentCompany].filter(Boolean).join(' at ') || '—'}</dd>
              <dt className="text-gray-500">Experience</dt><dd>{selected.experienceYears ?? '—'} yrs</dd>
              <dt className="text-gray-500">Current / expected</dt><dd>{money(selected.currentSalary)} / {money(selected.expectedSalary)}</dd>
              <dt className="text-gray-500">Notice</dt><dd>{selected.noticePeriodDays != null ? `${selected.noticePeriodDays} days` : '—'}</dd>
              <dt className="text-gray-500">Skills</dt><dd>{selected.skills || '—'}</dd>
              <dt className="text-gray-500">Resume</dt>
              <dd>{selected.resumeUrl ? <a href={selected.resumeUrl} target="_blank" rel="noreferrer" className="text-blue-600 underline">Open</a> : '—'}</dd>
            </dl>
            <div className="flex flex-wrap gap-2">{nextSteps(selected)}</div>

            <div>
              <h3 className="text-sm font-semibold text-gray-800 mb-1">Interviews</h3>
              {!selected.interviews.length && <p className="text-xs text-gray-500">None scheduled.</p>}
              <ul className="space-y-2">
                {(selected.interviews ?? []).map((i) => (
                  <li key={i.id} className="border rounded p-2 text-xs">
                    <div className="flex justify-between"><span className="font-medium">Round {i.round} · {i.interviewType}</span><Badge value={i.status} /></div>
                    <p className="text-gray-600">{when(i.scheduledAt)} · {i.mode} · {i.interviewer}</p>
                    {i.recommendation && <p className="text-gray-700">{i.recommendation} ({i.rating}/5): {i.feedback}</p>}
                    {i.status === 'Scheduled' && (
                      <div className="flex gap-2 mt-1">
                        <button onClick={() => setDialog({ kind: 'feedback', i: { ...i, candidateName: `${selected.firstName} ${selected.lastName}` } })} className="text-blue-600 hover:underline">Record feedback</button>
                        <button onClick={() => run(i.id, () => api.closeInterview(i.id, 'No Show'))} className="text-orange-600 hover:underline">No show</button>
                        <button onClick={() => run(i.id, () => api.closeInterview(i.id, 'Cancelled'))} className="text-red-600 hover:underline">Cancel</button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-gray-800 mb-1">Offers</h3>
              {!selected.offers.length && <p className="text-xs text-gray-500">No offer yet.</p>}
              <ul className="space-y-2">
                {(selected.offers ?? []).map((o) => (
                  <li key={o.id} className="border rounded p-2 text-xs">
                    <div className="flex justify-between"><span className="font-medium">{o.offerNumber} · {money(o.annualCtc)}</span><Badge value={o.status} /></div>
                    <p className="text-gray-600">Joining {day(o.joiningDate)} · valid until {day(o.expiryDate)}</p>
                    {(o.declineReason || o.withdrawReason) && <p className="text-gray-600">{o.declineReason || o.withdrawReason}</p>}
                  </li>
                ))}
              </ul>
              {(selected.offers ?? []).some((o) => ['Draft', 'Sent'].includes(o.status)) && (
                <Link href="/hr/recruitment/offers" className="text-xs text-blue-600 hover:underline">Release or record the response on the Offers tab</Link>
              )}
            </div>
          </aside>
        )}
      </div>

      {dialog?.kind === 'add' && <CandidateDialog requisitions={openReqs} defaultRequisitionId={requisitionId} onClose={() => setDialog(null)} onSaved={() => reload()} />}
      {dialog?.kind === 'edit' && <CandidateDialog candidate={dialog.c} requisitions={requisitions} onClose={() => setDialog(null)} onSaved={() => reload()} />}
      {dialog?.kind === 'schedule' && <ScheduleDialog c={dialog.c} onClose={() => setDialog(null)} onSaved={() => reload()} />}
      {dialog?.kind === 'feedback' && <FeedbackDialog i={dialog.i} onClose={() => setDialog(null)} onSaved={() => reload()} />}
      {dialog?.kind === 'offer' && <OfferDialog c={dialog.c} onClose={() => setDialog(null)} onSaved={() => reload()} />}
      {dialog?.kind === 'hire' && <HireDialog c={dialog.c} onClose={() => setDialog(null)} onSaved={(m) => { setNotice(m); reload(); }} />}
      {dialog?.kind === 'reject' && (
        <ReasonDialog title={`Reject ${dialog.c.firstName} ${dialog.c.lastName}`} submitLabel="Reject" onClose={() => setDialog(null)}
          onSubmit={(r) => api.rejectCandidate(dialog.c.id, r).then(reload)} />
      )}
      {dialog?.kind === 'withdraw' && (
        <ReasonDialog title={`${dialog.c.firstName} ${dialog.c.lastName} withdrew`} optional submitLabel="Mark withdrawn" onClose={() => setDialog(null)}
          onSubmit={(r) => api.withdrawCandidate(dialog.c.id, r || undefined).then(reload)} />
      )}
    </div>
  );
}
