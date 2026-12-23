'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useCallback, useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { HrPerformanceService, type FeedbackRequestItem } from '@/services/hr-performance.service';
import { GiveFeedbackForm, Notice, REQUEST_TONE, RequestFeedbackDialog, categoryLabel } from '@/components/hr/performance/FeedbackKit';

const day = (s: string | null) => (s ? s.slice(0, 10) : '—');

export default function Page() {
  const [sent, setSent] = useState<FeedbackRequestItem[]>([]);
  const [inbox, setInbox] = useState<FeedbackRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [answering, setAnswering] = useState<FeedbackRequestItem | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    HrPerformanceService.feedbackRequests()
      .then((r) => {
        setSent(r?.sent ?? []);
        setInbox(r?.inbox ?? []);
        setError(null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load requests'))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => load(), [load]);

  const act = async (id: string, fn: () => Promise<unknown>, msg: string) => {
    setBusyId(id);
    setError(null);
    try {
      await fn();
      setOk(msg);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The action failed');
    } finally {
      setBusyId(null);
    }
  };

  const pending = inbox.filter((r) => r.status === 'pending');
  return (
    <div className="p-3">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-gray-900">
            Feedback Requests
          </h1>
          <p className="mt-1 text-sm text-gray-600">Ask colleagues for feedback on yourself, and answer the requests they send you.</p>
        </div>
        <Button onClick={() => setAsking(true)}>
          <Plus /> Request feedback
        </Button>
      </div>
      {ok && <Notice kind="ok">{ok}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {loading && <Notice kind="info">Loading…</Notice>}

      <h2 className="mb-2 text-base font-semibold text-gray-900">Waiting for your answer ({pending.length})</h2>
      {answering && (
        <div className="mb-2">
          <GiveFeedbackForm
            request={answering}
            onCancel={() => setAnswering(null)}
            onSent={(m) => {
              setAnswering(null);
              setOk(m);
              load();
            }}
          />
        </div>
      )}
      {!pending.length && <p className="mb-2 text-sm text-gray-500">No open requests.</p>}
      <div className="mb-2 space-y-2">
        {pending.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 bg-white p-3">
            <div className="text-sm">
              <span className="font-medium text-gray-900">{r.requesterName}</span>
              <span className="text-gray-600">
                {(r.topics ?? []).length ? ` · ${(r.topics ?? []).map(categoryLabel).join(', ')}` : ''} · asked {day(r.requestedAt)} · answer by {day(r.dueDate)}
              </span>
              {r.overdue && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-800">overdue</span>}
              {r.message && <div className="text-gray-600 italic">“{r.message}”</div>}
            </div>
            <div className="flex gap-2">
              <Button size="sm" onClick={() => setAnswering(r)}>
                Give feedback
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={busyId === r.id}
                onClick={() => void act(r.id, () => HrPerformanceService.declineFeedbackRequest(r.id), `Declined ${r.requesterName}'s request.`)}
              >
                Decline
              </Button>
            </div>
          </div>
        ))}
      </div>

      <h2 className="mb-2 text-base font-semibold text-gray-900">Requests you sent ({sent.length})</h2>
      {!sent.length && <p className="text-sm text-gray-500">You haven&apos;t asked anyone for feedback yet.</p>}
      {sent.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <DataGrid emptyText={null}>
            <thead className="text-gray-500">
              <tr>
                <th>Colleague</th>
                <th>Topics</th>
                <th>Asked</th>
                <th>Answer by</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {sent.map((r) => (
                <tr key={r.id}>
                  <td className="font-medium text-gray-900">{r.responderName}</td>
                  <td className="text-gray-700">{(r.topics ?? []).map(categoryLabel).join(', ') || '—'}</td>
                  <td className="text-gray-700">{day(r.requestedAt)}</td>
                  <td className="text-gray-700">
                    {day(r.dueDate)}
                    {r.overdue && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-800">overdue</span>}
                  </td>
                  <td>
                    <span className={`rounded px-1.5 py-0.5 text-xs ${REQUEST_TONE[r.status]}`}>{r.status}</span>
                    {r.declineReason && <span className="ml-2 text-xs text-gray-500">{r.declineReason}</span>}
                  </td>
                  <td className="text-right">
                    {r.status === 'pending' && (
                      <button
                        disabled={busyId === r.id}
                        onClick={() => void act(r.id, () => HrPerformanceService.withdrawFeedbackRequest(r.id), 'Request withdrawn.')}
                        className="text-gray-600 hover:underline disabled:opacity-50"
                      >
                        Withdraw
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>
      )}

      {asking && (
        <RequestFeedbackDialog
          onClose={() => setAsking(false)}
          onSent={(n) => {
            setAsking(false);
            setOk(`Request sent to ${n} colleague${n === 1 ? '' : 's'}.`);
            load();
          }}
        />
      )}
    </div>
  );
}
