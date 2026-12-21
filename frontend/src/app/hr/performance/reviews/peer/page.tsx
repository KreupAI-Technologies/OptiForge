'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle, Clock, Search, Star, Users } from 'lucide-react';
import { HrPerformanceService, type ReviewRow } from '@/services/hr-performance.service';
import { periodLabel } from '@/components/hr/performance/review-view';

/**
 * Peer reviews: colleagues whose performance review is open. Feedback is
 * stored once per person per review and shown to the manager and HR.
 */
type Row = ReviewRow & { feedbackGiven: boolean };
const CRITERIA = [
  ['teamwork', 'Teamwork'],
  ['technical', 'Technical skills'],
  ['communication', 'Communication'],
  ['reliability', 'Reliability'],
] as const;
type Ratings = Record<(typeof CRITERIA)[number][0], number>;
const EMPTY: Ratings = { teamwork: 0, technical: 0, communication: 0, reliability: 0 };

export default function PeerReviewsPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'pending' | 'given'>('all');
  const [active, setActive] = useState<Row | null>(null);
  const [ratings, setRatings] = useState<Ratings>(EMPTY);
  const [comments, setComments] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await HrPerformanceService.peerRequests());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load reviews');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (filter === 'all' || (filter === 'given') === r.feedbackGiven) &&
        (!q || `${r.employeeName ?? ''} ${r.department ?? ''}`.toLowerCase().includes(q)),
    );
  }, [rows, search, filter]);

  const stats = { total: rows.length, given: rows.filter((r) => r.feedbackGiven).length };

  const submit = async () => {
    if (!active) return;
    if (Object.values(ratings).some((v) => !v)) return setError('Rate all four areas');
    if (!comments.trim()) return setError('Add a comment');
    setBusy(true);
    setError(null);
    try {
      await HrPerformanceService.peerFeedback(active.id, { ...ratings, comments: comments.trim() });
      setNotice(`Feedback for ${active.employeeName ?? 'your colleague'} submitted.`);
      setActive(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit feedback');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-6 space-y-3">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Users className="w-7 h-7 text-purple-600" /> Peer Reviews
        </h1>
        <p className="text-sm text-gray-600">Give feedback on colleagues whose performance review is open.</p>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          ['Open reviews', stats.total, Users],
          ['Feedback given', stats.given, CheckCircle],
          ['Still to give', stats.total - stats.given, Clock],
        ].map(([label, value, Icon]: any) => (
          <div key={label} className="bg-white rounded-xl border border-gray-200 p-3">
            <p className="text-sm text-gray-600 flex items-center gap-2"><Icon className="w-4 h-4" /> {label}</p>
            <p className="text-2xl font-bold text-gray-900">{value}</p>
          </div>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          <CheckCircle className="h-4 w-4" /> {notice}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search colleague…" className="pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm w-64" />
        </div>
        <select value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          <option value="all">All</option>
          <option value="pending">Still to give</option>
          <option value="given">Given</option>
        </select>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2 text-left">Colleague</th>
              <th className="px-3 py-2 text-left">Department</th>
              <th className="px-3 py-2 text-left">Period</th>
              <th className="px-3 py-2 text-left">Review due</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading && <tr><td colSpan={5} className="px-3 py-6 text-center text-gray-500">Loading…</td></tr>}
            {!loading && visible.length === 0 && <tr><td colSpan={5} className="px-3 py-6 text-center text-gray-500">No open reviews to give feedback on.</td></tr>}
            {visible.map((r) => (
              <tr key={r.id} className="hover:bg-gray-50">
                <td className="px-3 py-2 font-medium text-gray-900">{r.employeeName || r.employeeCode || '—'}</td>
                <td className="px-3 py-2">{r.department || '—'}</td>
                <td className="px-3 py-2">{periodLabel(r.reviewPeriodFrom, r.reviewPeriodTo) || '—'}</td>
                <td className="px-3 py-2">{r.scheduledDate ? String(r.scheduledDate).slice(0, 10) : '—'}</td>
                <td className="px-3 py-2 text-right">
                  {r.feedbackGiven ? (
                    <span className="text-xs text-green-700 font-medium">Given</span>
                  ) : (
                    <button
                      onClick={() => {
                        setActive(r);
                        setRatings(EMPTY);
                        setComments('');
                        setNotice(null);
                        setError(null);
                      }}
                      className="px-3 py-1.5 bg-purple-600 text-white rounded-lg text-xs hover:bg-purple-700"
                    >
                      Give feedback
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {active && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-4 space-y-3">
            <h2 className="text-lg font-bold text-gray-900">Feedback for {active.employeeName}</h2>
            {CRITERIA.map(([key, label]) => (
              <div key={key} className="flex items-center justify-between">
                <span className="text-sm text-gray-700">{label}</span>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button key={n} type="button" onClick={() => setRatings((r) => ({ ...r, [key]: n }))} aria-label={`${label} ${n} of 5`}>
                      <Star className={`w-6 h-6 ${n <= ratings[key] ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'}`} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
            <textarea rows={4} value={comments} onChange={(e) => setComments(e.target.value)} placeholder="What should they keep doing, and what could they do better?" className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            <div className="flex justify-end gap-2">
              <button onClick={() => setActive(null)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancel</button>
              <button disabled={busy} onClick={submit} className="px-4 py-2 bg-purple-600 text-white rounded-lg text-sm hover:bg-purple-700 disabled:opacity-50">
                {busy ? 'Submitting…' : 'Submit feedback'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
