'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle, Search, Send, Star, UserCheck } from 'lucide-react';
import { HrPerformanceService, type GoalRecord, type ReviewRow } from '@/services/hr-performance.service';
import { periodLabel } from '@/components/hr/performance/review-view';

/**
 * Manager review: reviews at "Manager Review" assigned to the signed-in
 * manager (the review cycle assigns each employee's reporting manager).
 * Submitting moves the review to HR for finalisation.
 */
const lines = (t: string) =>
  t
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

export default function ManagerReviewPage() {
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState<ReviewRow | null>(null);
  const [rating, setRating] = useState(0);
  const [comments, setComments] = useState('');
  const [strengths, setStrengths] = useState('');
  const [improve, setImprove] = useState('');
  const [promotion, setPromotion] = useState(false);
  const [busy, setBusy] = useState(false);
  const [peers, setPeers] = useState<GoalRecord[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setRows(await HrPerformanceService.managerQueue());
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
    return q ? rows.filter((r) => `${r.employeeName ?? ''} ${r.employeeCode ?? ''} ${r.department ?? ''}`.toLowerCase().includes(q)) : rows;
  }, [rows, search]);

  const start = (r: ReviewRow) => {
    setActive(r);
    setRating(0);
    setComments('');
    setStrengths((r.strengths ?? []).join('\n'));
    setImprove((r.areasOfImprovement ?? []).join('\n'));
    setPromotion(false);
    setNotice(null);
    setError(null);
    setPeers([]);
    HrPerformanceService.reviewPeerFeedback(r.id).then(setPeers).catch(() => setPeers([]));
  };

  const submit = async () => {
    if (!active) return;
    if (!rating) return setError('Choose a rating from 1 to 5');
    if (!comments.trim()) return setError('Add your comments');
    setBusy(true);
    setError(null);
    try {
      await HrPerformanceService.managerReview(active.id, {
        rating,
        comments: comments.trim(),
        strengths: lines(strengths),
        areasOfImprovement: lines(improve),
        promotionRecommended: promotion,
      });
      setNotice(`Review for ${active.employeeName ?? 'the employee'} sent to HR.`);
      setActive(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit the review');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-6 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <UserCheck className="w-7 h-7 text-blue-600" /> Manager Review
          </h1>
          <p className="text-sm text-gray-600">Self-assessments from your team waiting for your review.</p>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search employee…" className="pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm w-64" />
        </div>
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

      <div className="bg-white rounded-xl border border-gray-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-xs uppercase text-gray-500">
            <tr>
              <th className="px-3 py-2 text-left">Employee</th>
              <th className="px-3 py-2 text-left">Department</th>
              <th className="px-3 py-2 text-left">Period</th>
              <th className="px-3 py-2 text-right">Self rating</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading && (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-gray-500">Loading…</td></tr>
            )}
            {!loading && visible.length === 0 && (
              <tr><td colSpan={5} className="px-3 py-6 text-center text-gray-500">No reviews are waiting for you.</td></tr>
            )}
            {visible.map((r) => (
              <tr key={r.id} className="hover:bg-gray-50">
                <td className="px-3 py-2">
                  <p className="font-medium text-gray-900">{r.employeeName || '—'}</p>
                  <p className="text-xs text-gray-500">{r.employeeCode}</p>
                </td>
                <td className="px-3 py-2">{r.department || '—'}</td>
                <td className="px-3 py-2">{periodLabel(r.reviewPeriodFrom, r.reviewPeriodTo) || '—'}</td>
                <td className="px-3 py-2 text-right">{r.selfRating ?? '—'}</td>
                <td className="px-3 py-2 text-right">
                  <button onClick={() => start(r)} className="px-3 py-1.5 bg-blue-600 text-white rounded-lg text-xs hover:bg-blue-700">Review</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {active && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-4 space-y-3">
            <h2 className="text-lg font-bold text-gray-900">Review {active.employeeName}</h2>
            <div className="bg-gray-50 rounded-lg p-3 text-sm space-y-1">
              <p><span className="text-gray-500">Self rating:</span> {active.selfRating ?? '—'}</p>
              <p className="whitespace-pre-line"><span className="text-gray-500">Self-assessment:</span> {active.selfComments || '—'}</p>
              <p className="whitespace-pre-line"><span className="text-gray-500">Achievements:</span> {active.achievements || '—'}</p>
            </div>
            <div className="text-sm">
              <p className="font-medium text-gray-700 mb-1">Peer feedback ({peers.length})</p>
              {peers.length === 0 ? (
                <p className="text-gray-500">No colleague feedback yet.</p>
              ) : (
                <ul className="space-y-1">
                  {peers.map((p) => (
                    <li key={p.id} className="border border-gray-200 rounded p-2">
                      <p className="text-xs text-gray-500">
                        {p.data?.fromName} · teamwork {p.data?.teamwork}, technical {p.data?.technical}, communication {p.data?.communication}, reliability {p.data?.reliability}
                      </p>
                      <p className="whitespace-pre-line">{p.data?.comments}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Your rating</label>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} of 5`}>
                    <Star className={`w-7 h-7 ${n <= rating ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'}`} />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Comments</label>
              <textarea rows={4} value={comments} onChange={(e) => setComments(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Strengths (one per line)</label>
                <textarea rows={3} value={strengths} onChange={(e) => setStrengths(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Areas of improvement (one per line)</label>
                <textarea rows={3} value={improve} onChange={(e) => setImprove(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input type="checkbox" checked={promotion} onChange={(e) => setPromotion(e.target.checked)} /> Recommend for promotion
            </label>
            <div className="flex justify-end gap-2">
              <button onClick={() => setActive(null)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancel</button>
              <button disabled={busy} onClick={submit} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2">
                <Send className="w-4 h-4" /> {busy ? 'Submitting…' : 'Send to HR'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
