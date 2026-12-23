'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useCallback, useEffect, useState } from 'react';
import { Download, RefreshCw } from 'lucide-react';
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
    <div className="p-3 space-y-3">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2"> Interviews</h1>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => load()}><RefreshCw /> Refresh</Button>
          <Button
            variant="outline"
            onClick={() => exportToCsv('interviews', rows.map((i) => ({
              Candidate: i.candidateName ?? '', Round: i.round, Type: i.interviewType, When: when(i.scheduledAt), Interviewer: i.interviewer,
              Mode: i.mode, Status: i.status, Rating: i.rating ?? '', Recommendation: i.recommendation ?? '',
            })))}
          >
            <Download /> Export
          </Button>
        </div>
      </div>
      <RecruitmentTabs />
      <select className={`${input} w-56`} value={filter} onChange={(e) => setFilter(Number(e.target.value))}>
        {FILTERS.map((f, n) => <option key={f.label} value={n}>{f.label}</option>)}
      </select>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="bg-white border rounded-lg overflow-x-auto">
        <DataGrid>
          <thead className="text-gray-500">
            <tr>
              <th>When</th>
              <th>Candidate</th>
              <th>Round</th>
              <th>Interviewer</th>
              <th>Status / outcome</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && !rows.length ? (
              <tr><td colSpan={6} className="text-center text-gray-500">Loading…</td></tr>
            ) : !rows.length ? (
              <tr><td colSpan={6} className="text-center text-gray-500">No interviews. Schedule them from a candidate.</td></tr>
            ) : (
              rows.map((i) => (
                <tr key={i.id} className="align-top">
                  <td>{when(i.scheduledAt)}<p className="text-xs text-gray-500">{i.durationMinutes} min · {i.mode}{i.location ? ` · ${i.location}` : ''}</p></td>
                  <td>{i.candidateName}<p className="text-xs text-gray-500">{i.candidateNumber}</p></td>
                  <td>{i.round} · {i.interviewType}</td>
                  <td>{i.interviewer}</td>
                  <td><Badge value={i.status} />{i.recommendation && <p className="text-xs mt-1">{i.recommendation} ({i.rating}/5)</p>}</td>
                  <td>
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
        </DataGrid>
      </div>
      {dialog?.kind === 'feedback' && <FeedbackDialog i={dialog.i} onClose={() => setDialog(null)} onSaved={() => load()} />}
      {dialog?.kind === 'reschedule' && <RescheduleDialog i={dialog.i} onClose={() => setDialog(null)} onSaved={() => load()} />}
    </div>
  );
}
