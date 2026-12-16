'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CalendarClock, Download, RefreshCw } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { Interview, InterviewStatus, recruitmentService as api } from '@/services/hr-recruitment.service';
import { FeedbackDialog, RescheduleDialog } from './CandidateDialogs';
import { Badge, RecruitmentTabs, errText, input, when, useAction } from './ui';

const FILTERS: Array<{ label: string; status?: InterviewStatus[] }> = [
  { label: 'Scheduled', status: ['Scheduled'] },
  { label: 'Completed', status: ['Completed'] },
  { label: 'Cancelled / no show', status: ['Cancelled', 'No Show'] },
  { label: 'All' },
];

/** HR > Recruitment > Interviews: the interview calendar with feedback capture. */
export default function InterviewsBoard() {
  const [filter, setFilter] = useState(0);
  const [rows, setRows] = useState<Interview[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialog, setDialog] = useState<{ kind: 'feedback' | 'reschedule'; i: Interview } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await api.interviews({ status: FILTERS[filter].status }));
    } finally {
      setLoading(false);
    }
  }, [filter]);
  const { busy, error, setError, run } = useAction(load);
  useEffect(() => {
    load().catch((e) => setError(errText(e)));
  }, [load, setError]);

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2"><CalendarClock className="h-6 w-6 text-blue-600" /> Interviews</h1>
        <div className="flex gap-2">
          <button onClick={() => load()} className="px-3 py-2 rounded-lg border text-sm flex items-center gap-1"><RefreshCw className="h-4 w-4" /> Refresh</button>
          <button
            onClick={() => exportToCsv('interviews', rows.map((i) => ({
              Candidate: i.candidateName ?? '', Round: i.round, Type: i.interviewType, When: when(i.scheduledAt), Interviewer: i.interviewer,
              Mode: i.mode, Status: i.status, Rating: i.rating ?? '', Recommendation: i.recommendation ?? '',
            })))}
            className="px-3 py-2 rounded-lg border text-sm flex items-center gap-1"
          >
            <Download className="h-4 w-4" /> Export
          </button>
        </div>
      </div>
      <RecruitmentTabs />
      <select className={`${input} w-56`} value={filter} onChange={(e) => setFilter(Number(e.target.value))}>
        {FILTERS.map((f, n) => <option key={f.label} value={n}>{f.label}</option>)}
      </select>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="bg-white border rounded-lg overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2">When</th>
              <th className="px-3 py-2">Candidate</th>
              <th className="px-3 py-2">Round</th>
              <th className="px-3 py-2">Interviewer</th>
              <th className="px-3 py-2">Status / outcome</th>
              <th className="px-3 py-2">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {loading && !rows.length ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-gray-500">Loading…</td></tr>
            ) : !rows.length ? (
              <tr><td colSpan={6} className="px-3 py-6 text-center text-gray-500">No interviews. Schedule them from a candidate.</td></tr>
            ) : (
              rows.map((i) => (
                <tr key={i.id} className="align-top">
                  <td className="px-3 py-2">{when(i.scheduledAt)}<p className="text-xs text-gray-500">{i.durationMinutes} min · {i.mode}{i.location ? ` · ${i.location}` : ''}</p></td>
                  <td className="px-3 py-2">{i.candidateName}<p className="text-xs text-gray-500">{i.candidateNumber}</p></td>
                  <td className="px-3 py-2">{i.round} · {i.interviewType}</td>
                  <td className="px-3 py-2">{i.interviewer}</td>
                  <td className="px-3 py-2"><Badge value={i.status} />{i.recommendation && <p className="text-xs mt-1">{i.recommendation} ({i.rating}/5)</p>}</td>
                  <td className="px-3 py-2">
                    {i.status === 'Scheduled' ? (
                      <div className="flex flex-wrap gap-2 text-xs font-medium">
                        <button onClick={() => setDialog({ kind: 'feedback', i })} className="text-blue-600 hover:underline">Feedback</button>
                        <button onClick={() => setDialog({ kind: 'reschedule', i })} className="text-gray-700 hover:underline">Reschedule</button>
                        <button disabled={busy === i.id} onClick={() => run(i.id, () => api.closeInterview(i.id, 'No Show'))} className="text-orange-600 hover:underline">No show</button>
                        <button disabled={busy === i.id} onClick={() => run(i.id, () => api.closeInterview(i.id, 'Cancelled'))} className="text-red-600 hover:underline">Cancel</button>
                      </div>
                    ) : (
                      <p className="text-xs text-gray-600 max-w-xs">{i.feedback ?? '—'}</p>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {dialog?.kind === 'feedback' && <FeedbackDialog i={dialog.i} onClose={() => setDialog(null)} onSaved={() => load()} />}
      {dialog?.kind === 'reschedule' && <RescheduleDialog i={dialog.i} onClose={() => setDialog(null)} onSaved={() => load()} />}
    </div>
  );
}
