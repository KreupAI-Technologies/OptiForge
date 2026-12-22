'use client';

import { dateTimeText } from '@/lib/date-text';
import React, { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Edit, Download, User, Building2, Calendar, Star, Target, Award, AlertCircle, ThumbsUp, MessageSquare, Clock, Workflow } from 'lucide-react';
import { printCurrentView } from '@/lib/export';
import { PerformanceManagementService } from '@/services/performance-management.service';
import { reviewActivity, toReviewView, type ReviewActivity, type ReviewView } from '@/components/hr/performance/review-view';

const stageClass: Record<ReviewView['stage'], string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  in_progress: 'bg-blue-100 text-blue-800',
  completed: 'bg-green-100 text-green-800',
  overdue: 'bg-red-100 text-red-800',
  cancelled: 'bg-gray-100 text-gray-700',
};

const fmt = (n: number | null, digits = 1) => (n === null ? '—' : n.toFixed(digits));

function Stars({ rating }: { rating: number | null }) {
  const r = rating ?? 0;
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`w-4 h-4 ${i <= Math.round(r) ? 'fill-yellow-400 text-yellow-400' : 'text-gray-300'}`} />
      ))}
    </div>
  );
}

function Section({ title, icon: Icon, children }: { title: string; icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-3">
      <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
        <Icon className="w-5 h-5 text-blue-600" />
        {title}
      </h3>
      {children}
    </div>
  );
}

const Empty = ({ text }: { text: string }) => <p className="text-sm text-gray-500">{text}</p>;

export default function ViewPerformancePage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'overview' | 'ratings' | 'feedback' | 'activity'>('overview');
  const [review, setReview] = useState<ReviewView | null>(null);
  const [activity, setActivity] = useState<ReviewActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const raw = await PerformanceManagementService.getHrPerformanceReviewById(params.id);
        if (cancelled) return;
        setReview(toReviewView(raw));
        setActivity(reviewActivity(raw));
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

  if (loading) {
    return <div className="p-6 text-sm text-gray-600">Loading review…</div>;
  }
  if (error || !review) {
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

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'ratings', label: 'Ratings' },
    { id: 'feedback', label: 'Feedback' },
    { id: 'activity', label: 'Activity' },
  ] as const;

  return (
    <div className="min-h-screen bg-gray-50 p-3">
      <div className="w-full space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <button onClick={() => router.back()} className="p-2 hover:bg-white rounded-lg" aria-label="Back">
              <ArrowLeft className="w-5 h-5 text-gray-600" />
            </button>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{review.reviewNumber || 'Performance review'}</h1>
              <p className="text-sm text-gray-600">
                {review.employeeName || review.employeeCode} {review.period && `· ${review.period}`}
              </p>
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-semibold ${stageClass[review.stage]}`}>{review.status || '—'}</span>
          </div>
          <div className="flex gap-2">
            <button onClick={() => printCurrentView()} className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm flex items-center gap-2">
              <Download className="w-4 h-4" /> Print
            </button>
            <button onClick={() => router.push('/hr/performance-management')} className="px-4 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 text-sm flex items-center gap-2">
              <Workflow className="w-4 h-4" /> Review workflow
            </button>
            {review.stage !== 'cancelled' && (
              <button onClick={() => router.push(`/hr/performance/edit/${params.id}`)} className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm flex items-center gap-2">
                <Edit className="w-4 h-4" /> Edit notes
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <p className="text-xs text-gray-500 flex items-center gap-1"><User className="w-3 h-3" /> Employee</p>
            <p className="font-semibold text-gray-900">{review.employeeName || '—'}</p>
            <p className="text-xs text-gray-500">{review.employeeCode}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <p className="text-xs text-gray-500 flex items-center gap-1"><Building2 className="w-3 h-3" /> Department</p>
            <p className="font-semibold text-gray-900">{review.department || '—'}</p>
            <p className="text-xs text-gray-500">Reviewer: {review.reviewer || '—'}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <p className="text-xs text-gray-500 flex items-center gap-1"><Calendar className="w-3 h-3" /> Dates</p>
            <p className="text-sm text-gray-900">Scheduled {review.scheduledDate || '—'}</p>
            <p className="text-xs text-gray-500">Next review {review.nextReviewDate || '—'}</p>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-3">
            <p className="text-xs text-gray-500 flex items-center gap-1"><Star className="w-3 h-3" /> Current rating</p>
            <p className="text-2xl font-bold text-gray-900">{fmt(review.rating)}</p>
            <p className="text-xs text-gray-500">{review.ratingLabel || (review.rating === null ? 'Not rated yet' : '')}</p>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200">
          <div className="flex border-b border-gray-200">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`px-4 py-3 text-sm font-medium border-b-2 ${activeTab === t.id ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-600 hover:text-gray-900'}`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="p-3 space-y-3">
            {activeTab === 'overview' && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Section title="Strengths" icon={ThumbsUp}>
                    {(review.strengths ?? []).length ? (
                      <ul className="list-disc pl-5 text-sm text-gray-700 space-y-1">{(review.strengths ?? []).map((s, i) => <li key={i}>{s}</li>)}</ul>
                    ) : <Empty text="None recorded." />}
                  </Section>
                  <Section title="Areas of improvement" icon={AlertCircle}>
                    {(review.areasOfImprovement ?? []).length ? (
                      <ul className="list-disc pl-5 text-sm text-gray-700 space-y-1">{(review.areasOfImprovement ?? []).map((s, i) => <li key={i}>{s}</li>)}</ul>
                    ) : <Empty text="None recorded." />}
                  </Section>
                </div>
                <Section title="Achievements" icon={Award}>
                  {review.achievements ? <p className="text-sm text-gray-700 whitespace-pre-line">{review.achievements}</p> : <Empty text="None recorded." />}
                </Section>
                <Section title="Goals" icon={Target}>
                  {(review.goals ?? []).length ? (
                    <table className="w-full text-sm">
                      <thead className="text-xs text-gray-500 uppercase"><tr><th className="text-left py-1">Goal</th><th className="text-left">Target date</th><th className="text-right">Achievement</th><th className="text-right">Rating</th></tr></thead>
                      <tbody className="divide-y divide-gray-100">
                        {(review.goals ?? []).map((g, i) => (
                          <tr key={i}><td className="py-1">{g.description}</td><td>{g.targetDate || '—'}</td><td className="text-right">{g.achievement === null ? '—' : `${g.achievement}%`}</td><td className="text-right">{fmt(g.rating)}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  ) : <Empty text="No goals on this review." />}
                </Section>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Section title="Development" icon={Target}>
                    <p className="text-sm text-gray-700"><span className="text-gray-500">Needs:</span> {review.developmentNeeds || '—'}</p>
                    <p className="text-sm text-gray-700 mt-1"><span className="text-gray-500">Career aspirations:</span> {review.careerAspirations || '—'}</p>
                    <p className="text-sm text-gray-700 mt-1"><span className="text-gray-500">Plan:</span> {review.careerDevelopmentPlan || '—'}</p>
                    {review.promotionRecommended && <p className="text-sm text-green-700 mt-2 font-medium">Promotion recommended</p>}
                  </Section>
                  <Section title="Attendance in period" icon={Clock}>
                    {review.attendance.workingDays === null ? <Empty text="Not recorded on this review." /> : (
                      <div className="grid grid-cols-5 gap-2 text-center text-sm">
                        {[['Working', review.attendance.workingDays], ['Present', review.attendance.present], ['Absent', review.attendance.absent], ['Late', review.attendance.late], ['Leave', review.attendance.leaves]].map(([l, v]) => (
                          <div key={String(l)}><p className="font-bold text-gray-900">{v ?? '—'}</p><p className="text-xs text-gray-500">{l}</p></div>
                        ))}
                      </div>
                    )}
                  </Section>
                </div>
              </>
            )}

            {activeTab === 'ratings' && (
              <>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {[['Self rating', review.selfRating], ['Manager rating', review.managerRating], ['Final rating', review.finalRating]].map(([label, value]) => (
                    <div key={String(label)} className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-500">{label}</p>
                      <p className="text-xl font-bold text-gray-900">{fmt(value as number | null)}</p>
                      <Stars rating={value as number | null} />
                    </div>
                  ))}
                </div>
                <Section title="Competencies" icon={Star}>
                  {(review.competencies ?? []).length ? (
                    <table className="w-full text-sm">
                      <thead className="text-xs text-gray-500 uppercase"><tr><th className="text-left py-1">Competency</th><th className="text-left">Category</th><th className="text-right">Self</th><th className="text-right">Manager</th><th className="text-right">Rating</th></tr></thead>
                      <tbody className="divide-y divide-gray-100">
                        {(review.competencies ?? []).map((c, i) => (
                          <tr key={i}><td className="py-1">{c.name}</td><td>{c.category || '—'}</td><td className="text-right">{fmt(c.selfRating)}</td><td className="text-right">{fmt(c.managerRating)}</td><td className="text-right">{fmt(c.rating)}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  ) : <Empty text="No competencies on this review." />}
                </Section>
                <Section title="KPIs" icon={Target}>
                  {(review.kpis ?? []).length ? (
                    <table className="w-full text-sm">
                      <thead className="text-xs text-gray-500 uppercase"><tr><th className="text-left py-1">KPI</th><th className="text-right">Target</th><th className="text-right">Actual</th><th className="text-right">Score</th></tr></thead>
                      <tbody className="divide-y divide-gray-100">
                        {(review.kpis ?? []).map((k, i) => (
                          <tr key={i}><td className="py-1">{k.name}</td><td className="text-right">{k.target ?? '—'} {k.unit}</td><td className="text-right">{k.actual ?? '—'} {k.unit}</td><td className="text-right">{fmt(k.score)}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  ) : <Empty text="No KPIs on this review." />}
                </Section>
              </>
            )}

            {activeTab === 'feedback' && (
              <div className="space-y-3">
                {[['Employee self-assessment', review.selfComments], ['Manager', review.managerComments], ['HR / calibration', review.hrComments], ['Employee acknowledgement', review.employeeRemarks]].map(([label, text]) => (
                  <Section key={String(label)} title={String(label)} icon={MessageSquare}>
                    {text ? <p className="text-sm text-gray-700 whitespace-pre-line">{text}</p> : <Empty text="Nothing recorded yet." />}
                  </Section>
                ))}
              </div>
            )}

            {activeTab === 'activity' && (
              activity.length ? (
                <ul className="space-y-2">
                  {activity.map((a, i) => (
                    <li key={i} className="flex items-start gap-3 border border-gray-200 rounded-lg p-3">
                      <Clock className="w-4 h-4 text-gray-400 mt-0.5" />
                      <div className="flex-1">
                        <p className="text-sm font-medium text-gray-900">{a.action}</p>
                        {a.details && <p className="text-xs text-gray-600">{a.details}</p>}
                      </div>
                      <span className="text-xs text-gray-500">{dateTimeText(a.at, 'en-IN')}</span>
                    </li>
                  ))}
                </ul>
              ) : <Empty text="No recorded steps yet." />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
