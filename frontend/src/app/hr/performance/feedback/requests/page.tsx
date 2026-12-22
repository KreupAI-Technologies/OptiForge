'use client';

import { useCallback, useEffect, useState } from 'react';
import { Mail, Plus } from 'lucide-react';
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
    <div className="w-full px-3 py-2">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">
            <Mail className="h-6 w-6 text-teal-600" />
            Feedback Requests
          </h1>
          <p className="mt-1 text-sm text-gray-600">Ask colleagues for feedback on yourself, and answer the requests they send you.</p>
        </div>
        <button onClick={() => setAsking(true)} className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-700">
          <Plus className="h-4 w-4" /> Request feedback
        </button>
      </div>
      {ok && <Notice kind="ok">{ok}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {loading && <Notice kind="info">Loading…</Notice>}

      <h2 className="mb-2 text-lg font-semibold text-gray-900">Waiting for your answer ({pending.length})</h2>
      {answering && (
        <div className="mb-3">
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
      {!pending.length && <p className="mb-4 text-sm text-gray-500">No open requests.</p>}
      <div className="mb-5 space-y-2">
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
              <button onClick={() => setAnswering(r)} className="rounded-lg bg-teal-600 px-3 py-1.5 text-sm text-white hover:bg-teal-700">
                Give feedback
              </button>
              <button
                disabled={busyId === r.id}
                onClick={() => void act(r.id, () => HrPerformanceService.declineFeedbackRequest(r.id), `Declined ${r.requesterName}'s request.`)}
                className="rounded-lg border border-gray-300 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Decline
              </button>
            </div>
          </div>
        ))}
      </div>

      <h2 className="mb-2 text-lg font-semibold text-gray-900">Requests you sent ({sent.length})</h2>
      {!sent.length && <p className="text-sm text-gray-500">You haven&apos;t asked anyone for feedback yet.</p>}
      {sent.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-4 py-2">Colleague</th>
                <th className="px-4 py-2">Topics</th>
                <th className="px-4 py-2">Asked</th>
                <th className="px-4 py-2">Answer by</th>
                <th className="px-4 py-2">Status</th>
                <th className="px-4 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {sent.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2 font-medium text-gray-900">{r.responderName}</td>
                  <td className="px-4 py-2 text-gray-700">{(r.topics ?? []).map(categoryLabel).join(', ') || '—'}</td>
                  <td className="px-4 py-2 text-gray-700">{day(r.requestedAt)}</td>
                  <td className="px-4 py-2 text-gray-700">
                    {day(r.dueDate)}
                    {r.overdue && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-800">overdue</span>}
                  </td>
                  <td className="px-4 py-2">
                    <span className={`rounded-full px-2 py-0.5 text-xs ${REQUEST_TONE[r.status]}`}>{r.status}</span>
                    {r.declineReason && <span className="ml-2 text-xs text-gray-500">{r.declineReason}</span>}
                  </td>
                  <td className="px-4 py-2 text-right">
                    {r.status === 'pending' && (
                      <button
                        disabled={busyId === r.id}
                        onClick={() => void act(r.id, () => HrPerformanceService.withdrawFeedbackRequest(r.id), 'Request withdrawn.')}
                        className="text-sm text-gray-600 hover:underline disabled:opacity-50"
                      >
                        Withdraw
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
