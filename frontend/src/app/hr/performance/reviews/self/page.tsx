'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, FileText, Send, Star } from 'lucide-react';
import { HrPerformanceService, type ReviewRow } from '@/services/hr-performance.service';
import { periodLabel } from '@/components/hr/performance/review-view';

/**
 * Self-appraisal: the signed-in employee's own reviews from the review
 * workflow. A review at "Scheduled" or "Self Assessment" takes the
 * self-assessment (rating, comments, achievements); a completed one can be
 * acknowledged. Reviews are created by launching a review cycle.
 */
const OPEN = ['Scheduled', 'Self Assessment'];

function RatingPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange(n)} aria-label={`${n} of 5`} aria-checked={value === n} role="radio">
          <Star className={`w-7 h-7 ${n <= value ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'}`} />
        </button>
      ))}
    </div>
  );
}

export default function SelfReviewPage() {
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [comments, setComments] = useState('');
  const [achievements, setAchievements] = useState('');
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setReviews(await HrPerformanceService.myReviews());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load your reviews');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const open = (r: ReviewRow) => {
    setActiveId(r.id);
    setRating(Number(r.selfRating) || 0);
    setComments(r.selfComments ?? '');
    setAchievements(r.achievements ?? '');
    setRemarks('');
    setNotice(null);
  };

  const submit = async (r: ReviewRow) => {
    if (!rating) return setError('Choose a rating from 1 to 5');
    if (!comments.trim()) return setError('Describe the period in your own words');
    setBusy(true);
    setError(null);
    try {
      await HrPerformanceService.selfAssessment(r.id, { rating, comments: comments.trim(), achievements: achievements.trim() || undefined });
      setNotice('Self-assessment submitted. It is now with your manager.');
      setActiveId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit');
    } finally {
      setBusy(false);
    }
  };

  const acknowledge = async (r: ReviewRow) => {
    setBusy(true);
    setError(null);
    try {
      await HrPerformanceService.acknowledge(r.id, remarks.trim() || undefined);
      setNotice('Review acknowledged.');
      setActiveId(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to acknowledge');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-6 space-y-3">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Self Appraisal</h1>
        <p className="text-sm text-gray-600">Your performance reviews. Submit your self-assessment while a review is open, and acknowledge it once HR completes it.</p>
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
      {loading && <p className="text-sm text-gray-600">Loading your reviews…</p>}
      {!loading && reviews.length === 0 && !error && (
        <div className="rounded-xl border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">
          You have no performance reviews. They appear here when HR launches a review cycle that includes you. If you expected one, check that your login is linked to your employee record.
        </div>
      )}

      <div className="space-y-3">
        {reviews.map((r) => {
          const canSelf = OPEN.includes(r.status);
          const canAck = r.status === 'Completed' && !r.isEmployeeAcknowledged;
          const isActive = activeId === r.id;
          return (
            <div key={r.id} className="bg-white rounded-xl border border-gray-200 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-gray-900 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-600" />
                    {r.reviewNumber || 'Review'} · {periodLabel(r.reviewPeriodFrom, r.reviewPeriodTo) || 'period not set'}
                  </p>
                  <p className="text-xs text-gray-500">
                    Status {r.status}
                    {r.reviewerName ? ` · Reviewer ${r.reviewerName}` : ''}
                    {r.selfRating ? ` · Your rating ${r.selfRating}` : ''}
                    {r.finalRating ? ` · Final ${r.finalRating}${r.overallRating ? ` (${r.overallRating})` : ''}` : ''}
                  </p>
                </div>
                {(canSelf || canAck) && !isActive && (
                  <button onClick={() => open(r)} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
                    {canSelf ? 'Write self-assessment' : 'Review and acknowledge'}
                  </button>
                )}
              </div>

              {isActive && canSelf && (
                <div className="mt-3 space-y-3 border-t border-gray-100 pt-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Overall self rating</label>
                    <RatingPicker value={rating} onChange={setRating} />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">How did the period go?</label>
                    <textarea rows={4} value={comments} onChange={(e) => setComments(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Key achievements</label>
                    <textarea rows={3} value={achievements} onChange={(e) => setAchievements(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button onClick={() => setActiveId(null)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancel</button>
                    <button disabled={busy} onClick={() => submit(r)} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2">
                      <Send className="w-4 h-4" /> {busy ? 'Submitting…' : 'Submit to manager'}
                    </button>
                  </div>
                </div>
              )}

              {isActive && canAck && (
                <div className="mt-3 space-y-3 border-t border-gray-100 pt-3 text-sm">
                  <p><span className="text-gray-500">Manager comments:</span> {r.managerComments || '—'}</p>
                  {r.strengths?.length ? <p><span className="text-gray-500">Strengths:</span> {(r.strengths ?? []).join('; ')}</p> : null}
                  {r.areasOfImprovement?.length ? <p><span className="text-gray-500">To improve:</span> {(r.areasOfImprovement ?? []).join('; ')}</p> : null}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Your remarks (optional)</label>
                    <textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm" />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button onClick={() => setActiveId(null)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm">Cancel</button>
                    <button disabled={busy} onClick={() => acknowledge(r)} className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 disabled:opacity-50">
                      {busy ? 'Saving…' : 'Acknowledge review'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
