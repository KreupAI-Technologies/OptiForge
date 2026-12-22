'use client';

import React, { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Save, AlertCircle, Info } from 'lucide-react';
import { PerformanceManagementService } from '@/services/performance-management.service';
import { toast } from '@/hooks/use-toast';
import { toReviewView, type ReviewView } from '@/components/hr/performance/review-view';

/**
 * Edits the review's notes. Ratings, comments and status belong to the review
 * workflow (self-assessment, manager review, HR finalisation) and the API
 * refuses them here, so they are shown read-only with a link to the workflow.
 */
interface NotesForm {
  reviewerName: string;
  nextReviewDate: string;
  strengths: string;
  areasOfImprovement: string;
  achievements: string;
  developmentNeeds: string;
  careerAspirations: string;
  careerDevelopmentPlan: string;
}

const lines = (text: string) =>
  text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

export default function EditPerformancePage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter();
  const [review, setReview] = useState<ReviewView | null>(null);
  const [form, setForm] = useState<NotesForm | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const v = toReviewView(await PerformanceManagementService.getHrPerformanceReviewById(params.id));
        if (cancelled) return;
        setReview(v);
        setForm({
          reviewerName: v.reviewer,
          nextReviewDate: v.nextReviewDate,
          strengths: (v.strengths ?? []).join('\n'),
          areasOfImprovement: (v.areasOfImprovement ?? []).join('\n'),
          achievements: v.achievements,
          developmentNeeds: v.developmentNeeds,
          careerAspirations: v.careerAspirations,
          careerDevelopmentPlan: v.careerDevelopmentPlan,
        });
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load the review');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [params.id]);

  const set = (key: keyof NotesForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => (f ? { ...f, [key]: e.target.value } : f));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      await PerformanceManagementService.updateHrPerformanceReview(params.id, {
        reviewerName: (form.reviewerName ?? '').trim() || null,
        nextReviewDate: form.nextReviewDate || null,
        strengths: lines(form.strengths),
        areasOfImprovement: lines(form.areasOfImprovement),
        achievements: (form.achievements ?? '').trim() || null,
        developmentNeeds: (form.developmentNeeds ?? '').trim() || null,
        careerAspirations: (form.careerAspirations ?? '').trim() || null,
        careerDevelopmentPlan: (form.careerDevelopmentPlan ?? '').trim() || null,
      });
      toast({ title: 'Review notes saved' });
      router.push(`/hr/performance/view/${params.id}`);
    } catch (err) {
      toast({
        title: 'Could not save the review',
        description: err instanceof Error ? err.message : 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="p-6 text-sm text-gray-600">Loading review…</div>;
  if (error || !review || !form) {
    return (
      <div className="p-6">
        <button onClick={() => router.back()} className="mb-3 inline-flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {error ?? 'Review not found'}
        </div>
      </div>
    );
  }

  const field = 'w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500';
  const area = (key: keyof NotesForm, label: string, hint?: string) => (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1">{label}</label>
      <textarea rows={3} value={form[key]} onChange={set(key)} className={field} />
      {hint && <p className="text-xs text-gray-500 mt-1">{hint}</p>}
    </div>
  );

  return (
    <div className="min-h-screen bg-gray-50 p-3">
      <div className="w-full max-w-4xl space-y-3">
        <div className="flex items-center gap-3">
          <button onClick={() => router.back()} className="p-2 hover:bg-white rounded-lg" aria-label="Back">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Edit review notes</h1>
            <p className="text-sm text-gray-600">
              {review.reviewNumber} · {review.employeeName || review.employeeCode} {review.period && `· ${review.period}`}
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          <Info className="h-4 w-4 mt-0.5" />
          <div>
            Ratings and comments are recorded through the review workflow (status: {review.status || '—'}; current rating{' '}
            {review.rating === null ? 'not given yet' : Number(review.rating ?? 0).toFixed(1)}).{' '}
            <button type="button" onClick={() => router.push('/hr/performance-management')} className="underline font-medium">
              Open the review workflow
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-gray-200 p-3 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Reviewer</label>
              <input value={form.reviewerName} onChange={set('reviewerName')} className={field} />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Next review date</label>
              <input type="date" value={form.nextReviewDate} onChange={set('nextReviewDate')} className={field} />
            </div>
          </div>
          {area('strengths', 'Strengths', 'One per line.')}
          {area('areasOfImprovement', 'Areas of improvement', 'One per line.')}
          {area('achievements', 'Achievements')}
          {area('developmentNeeds', 'Development needs')}
          {area('careerAspirations', 'Career aspirations')}
          {area('careerDevelopmentPlan', 'Career development plan')}
          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <button type="button" onClick={() => router.back()} className="px-4 py-2 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 disabled:opacity-50 flex items-center gap-2">
              <Save className="w-4 h-4" />
              {saving ? 'Saving…' : 'Save notes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
