'use client';

import { dateText, percentOf } from '@/lib/date-text';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ChevronRight,
  Frown,
  Heart,
  Loader2,
  Meh,
  MessageCircle,
  MessageSquare,
  PieChart,
  Search,
  Share2,
  Smile,
  Sparkles,
  Star,
  TrendingUp,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { Complaint, NpsData, Rating, csvDownload, feedbackApi } from '@/services/after-sales-feedback.service';

type Sentiment = 'Positive' | 'Neutral' | 'Negative';

interface FeedItem {
  id: string;
  kind: 'Rating' | 'NPS';
  reference: string;
  customer: string;
  /** Rating 1-5, NPS 0-10. */
  score: number;
  outOf: number;
  sentiment: Sentiment;
  comment: string | null;
  context: string | null;
  serviceRequestId: string | null;
  date: string;
}

const PAGE = 10;
const STOPWORDS = new Set(
  'the a an and or but to of in on for with was were is are be been it this that my our we you they he she i me at by as from not no very so too have has had did do does just than then there their them his her its also all any can could would should will about into after before when what which who'.split(
    ' ',
  ),
);

const ratingSentiment = (score: number): Sentiment => (score >= 4 ? 'Positive' : score === 3 ? 'Neutral' : 'Negative');
const npsSentiment = (score: number): Sentiment => (score >= 9 ? 'Positive' : score >= 7 ? 'Neutral' : 'Negative');

function ago(iso: string): string {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins}m ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h ago`;
  if (mins < 60 * 24 * 30) return `${Math.round(mins / 1440)}d ago`;
  return dateText(iso, 'en-IN');
}

export default function CustomerFeedbackLoop() {
  const { toast } = useToast();
  const [ratings, setRatings] = useState<Rating[]>([]);
  const [nps, setNps] = useState<NpsData | null>(null);
  const [complaints, setComplaints] = useState<Complaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sentiment, setSentiment] = useState<'all' | Sentiment>('all');
  const [shown, setShown] = useState(PAGE);
  const [following, setFollowing] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [r, n, c] = await Promise.all([feedbackApi.ratings(), feedbackApi.nps(), feedbackApi.complaints()]);
      setRatings(r);
      setNps(n);
      setComplaints(c);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load customer feedback');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const feed: FeedItem[] = useMemo(
    () =>
      [
        ...ratings.map((r) => ({
          id: `r-${r.id}`,
          kind: 'Rating' as const,
          reference: r.serviceRequestNumber ?? r.reference,
          customer: r.customerName,
          score: r.score,
          outOf: 5,
          sentiment: ratingSentiment(r.score),
          comment: r.comment,
          context: [r.serviceType, r.technician].filter(Boolean).join(' · ') || null,
          serviceRequestId: r.serviceRequestId,
          date: r.date,
        })),
        ...(nps?.responses ?? []).map((r) => ({
          id: `n-${r.id}`,
          kind: 'NPS' as const,
          reference: r.reference,
          customer: r.customerName,
          score: r.score,
          outOf: 10,
          sentiment: npsSentiment(r.score),
          comment: r.comment,
          context: [r.serviceType, r.region].filter(Boolean).join(' · ') || null,
          serviceRequestId: null,
          date: r.date,
        })),
      ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [ratings, nps],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return feed.filter(
      (f) =>
        (sentiment === 'all' || f.sentiment === sentiment) &&
        (!q || [f.customer, f.reference, f.comment ?? '', f.context ?? ''].some((s) => s.toLowerCase().includes(q))),
    );
  }, [feed, search, sentiment]);

  const counts = useMemo(() => {
    const c = { Positive: 0, Neutral: 0, Negative: 0 };
    feed.forEach((f) => (c[f.sentiment] += 1));
    return c;
  }, [feed]);
  const share = (n: number) => (feed.length ? percentOf(n, feed.length) : 0);
  const csat = ratings.length ? ratings.reduce((s, r) => s + (Number(r.score) || 0), 0) / (ratings.length || 1) : null;
  const openComplaints = complaints.filter((c) => !['resolved', 'closed'].includes(c.status));

  const keywords = useMemo(() => {
    const freq = new Map<string, number>();
    feed.forEach((f) =>
      (f.comment ?? '')
        .toLowerCase()
        .split(/[^a-z]+/)
        .filter((w) => w.length > 3 && !STOPWORDS.has(w))
        .forEach((w) => freq.set(w, (freq.get(w) ?? 0) + 1)),
    );
    return [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  }, [feed]);

  const topComplaintCategory = useMemo(() => {
    const m = new Map<string, number>();
    openComplaints.forEach((c) => m.set(c.category, (m.get(c.category) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;
  }, [openComplaints]);

  const followedUp = (f: FeedItem) => complaints.some((c) => c.subject.includes(f.reference));

  const followUp = async (f: FeedItem) => {
    setFollowing(f.id);
    try {
      const c = await feedbackApi.createComplaint({
        customerName: f.customer,
        subject: `Low ${f.kind === 'NPS' ? 'NPS score' : 'rating'} follow-up: ${f.reference}`,
        description: `${f.kind} ${f.score}/${f.outOf}${f.comment ? `: "${f.comment}"` : ''}`,
        category: 'General',
        priority: f.score <= (f.outOf === 5 ? 1 : 3) ? 'high' : 'medium',
        serviceRequestId: f.serviceRequestId ?? undefined,
      });
      setComplaints((cs) => [c, ...cs]);
      toast({ title: 'Follow-up opened', description: `${c.reference} raised for ${f.customer}` });
    } catch (err) {
      toast({
        title: 'Could not open a follow-up',
        description: err instanceof Error ? err.message : 'Please try again',
        variant: 'destructive',
      });
    } finally {
      setFollowing(null);
    }
  };

  const exportInsights = () => {
    if (filtered.length === 0) {
      toast({ title: 'Nothing to export', description: 'No feedback matches the current filters.' });
      return;
    }
    csvDownload(
      'customer-feedback',
      ['Date', 'Type', 'Reference', 'Customer', 'Score', 'Out of', 'Sentiment', 'Context', 'Comment'],
      filtered.map((f) => [new Date(f.date).toISOString().slice(0, 10), f.kind, f.reference, f.customer, f.score, f.outOf, f.sentiment, f.context, f.comment]),
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20 text-slate-500">
        <Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading customer feedback…
      </div>
    );
  }
  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 flex items-center justify-between">
        <span>{error}</span>
        <button onClick={load} className="text-sm font-bold underline">
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-3xl shadow-sm border border-slate-200 p-8 flex flex-col md:flex-row md:items-center justify-between gap-3 relative overflow-hidden">
        <div className="relative z-10 flex items-center gap-3">
          <div className="p-4 bg-yellow-400 rounded-3xl shadow-xl shadow-yellow-100">
            <Heart className="h-8 w-8 text-white fill-white" />
          </div>
          <div>
            <h2 className="text-3xl font-black text-slate-900 tracking-tight">Customer Voice Hub</h2>
            <div className="flex items-center gap-3 text-slate-500 mt-1 font-bold text-sm">
              <span className="flex items-center gap-1.5">
                <Star className="h-4 w-4 text-yellow-500 fill-yellow-500" /> {csat === null ? '—' : csat.toFixed(1)} Avg Rating
              </span>
              <span className="text-slate-300">•</span>
              <span>{feed.length} Total Feedbacks</span>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 relative z-10">
          <button
            onClick={exportInsights}
            className="px-3 py-2 bg-slate-900 text-white rounded-2xl font-black hover:bg-black transition-all shadow-lg active:scale-95 flex items-center gap-2"
          >
            <Share2 className="h-4 w-4" />
            Export Insights
          </button>
        </div>
        <Sparkles className="absolute -right-6 -top-6 h-48 w-48 text-slate-50 pointer-events-none" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {[
          { label: 'Overall CSAT', value: csat === null ? '—' : csat.toFixed(1), icon: Star, color: 'text-yellow-600', bg: 'bg-yellow-50', note: `${ratings.length} ratings` },
          { label: 'Positive Sentiment', value: feed.length ? `${share(counts.Positive)}%` : '—', icon: Smile, color: 'text-green-600', bg: 'bg-green-50', note: `${counts.Positive} of ${feed.length}` },
          { label: 'Open Complaints', value: String(openComplaints.length), icon: MessageCircle, color: 'text-blue-600', bg: 'bg-blue-50', note: `${complaints.length} total` },
          { label: 'NPS Score', value: nps?.summary.nps ?? '—', icon: TrendingUp, color: 'text-indigo-600', bg: 'bg-indigo-50', note: `${nps?.summary.responses ?? 0} responses` },
        ].map((stat) => (
          <div key={stat.label} className="bg-white p-3 rounded-2xl shadow-sm border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <div className={`p-3 ${stat.bg} rounded-2xl`}>
                <stat.icon className={`h-6 w-6 ${stat.color}`} />
              </div>
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">{stat.note}</span>
            </div>
            <div className="text-3xl font-black text-slate-900 mb-1">{stat.value}</div>
            <div className="text-sm font-bold text-slate-400 uppercase tracking-tight">{stat.label}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-3">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-indigo-600" />
                Feedback Stream
              </h3>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="h-4 w-4 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setShown(PAGE);
                    }}
                    placeholder="Search feedback"
                    className="pl-7 pr-2 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                  />
                </div>
                <select
                  aria-label="Sentiment"
                  value={sentiment}
                  onChange={(e) => {
                    setSentiment(e.target.value as typeof sentiment);
                    setShown(PAGE);
                  }}
                  className="py-1.5 px-2 bg-slate-50 border border-slate-200 rounded-lg text-sm"
                >
                  <option value="all">All sentiment</option>
                  <option value="Positive">Positive</option>
                  <option value="Neutral">Neutral</option>
                  <option value="Negative">Negative</option>
                </select>
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="p-10 text-center text-slate-500 text-sm">
                {feed.length === 0
                  ? 'No ratings or NPS answers recorded yet.'
                  : 'No feedback matches the current filters.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-50">
                {filtered.slice(0, shown).map((rev) => (
                  <div key={rev.id} className="p-6 hover:bg-slate-50/50 transition-colors">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2">
                        <div
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                            rev.sentiment === 'Positive'
                              ? 'bg-green-100 text-green-600'
                              : rev.sentiment === 'Negative'
                                ? 'bg-red-100 text-red-600'
                                : 'bg-slate-100 text-slate-500'
                          }`}
                        >
                          {rev.sentiment === 'Positive' ? (
                            <Smile className="h-6 w-6" />
                          ) : rev.sentiment === 'Negative' ? (
                            <Frown className="h-6 w-6" />
                          ) : (
                            <Meh className="h-6 w-6" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <h4 className="font-bold text-slate-900">{rev.customer}</h4>
                            <span className="text-slate-300">•</span>
                            <span className="text-xs font-bold text-slate-400">{ago(rev.date)}</span>
                          </div>
                          {rev.kind === 'Rating' ? (
                            <div className="flex gap-0.5 mb-2">
                              {[...Array(5)].map((_, i) => (
                                <Star key={i} className={`h-3 w-3 ${i < rev.score ? 'text-yellow-400 fill-yellow-400' : 'text-slate-200'}`} />
                              ))}
                            </div>
                          ) : (
                            <div className="text-xs font-bold text-slate-500 mb-2">NPS {rev.score}/10</div>
                          )}
                          {rev.comment && <p className="text-slate-600 text-sm leading-relaxed mb-3">&ldquo;{rev.comment}&rdquo;</p>}
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">{rev.reference}</span>
                            {rev.context && (
                              <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">{rev.context}</span>
                            )}
                          </div>
                        </div>
                      </div>
                      {rev.sentiment === 'Negative' &&
                        (followedUp(rev) ? (
                          <span className="text-xs font-bold text-green-600 whitespace-nowrap">Follow-up open</span>
                        ) : (
                          <button
                            onClick={() => followUp(rev)}
                            disabled={following !== null}
                            className="text-xs font-bold text-red-600 border border-red-200 rounded-lg px-2 py-1 hover:bg-red-50 whitespace-nowrap disabled:opacity-50"
                          >
                            {following === rev.id ? 'Opening…' : 'Open follow-up'}
                          </button>
                        ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {filtered.length > shown && (
              <div className="p-6 bg-slate-50 border-t border-slate-100 text-center">
                <button
                  onClick={() => setShown((s) => s + PAGE)}
                  className="text-sm font-bold text-slate-600 hover:text-slate-900 flex items-center justify-center gap-2 mx-auto"
                >
                  Load More ({filtered.length - shown} more) <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-3">
            <h3 className="font-bold text-slate-900 mb-3 flex items-center gap-2">
              <PieChart className="h-5 w-5 text-purple-600" />
              Sentiment Breakdown
            </h3>
            <div className="flex items-center gap-8 mb-8">
              <div className="relative w-24 h-24">
                <svg className="w-full h-full" viewBox="0 0 36 36">
                  <path d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" fill="none" stroke="#f1f5f9" strokeWidth="4" />
                  <path
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                    fill="none"
                    stroke="#22c55e"
                    strokeWidth="4"
                    strokeDasharray={`${share(counts.Positive)}, 100`}
                  />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center flex-col">
                  <span className="text-xl font-black text-slate-900">{feed.length ? `${share(counts.Positive)}%` : '—'}</span>
                </div>
              </div>
              <div className="space-y-3 flex-1">
                {(
                  [
                    ['Positive', 'bg-green-500'],
                    ['Neutral', 'bg-slate-300'],
                    ['Negative', 'bg-red-400'],
                  ] as const
                ).map(([label, dot]) => (
                  <div key={label} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className={`w-2 h-2 ${dot} rounded-full`} />
                      <span className="text-xs font-bold text-slate-500 uppercase">{label}</span>
                    </div>
                    <span className="text-xs font-black text-slate-900">{share(counts[label])}%</span>
                  </div>
                ))}
              </div>
            </div>
            <Link
              href="/after-sales-service/dashboard/analytics"
              className="block text-center w-full py-3 border-2 border-slate-100 rounded-xl text-slate-600 font-bold hover:bg-slate-50 transition-all text-sm"
            >
              Full Analysis Report
            </Link>
          </div>

          <div className="bg-slate-900 rounded-2xl p-3 text-white overflow-hidden relative shadow-xl">
            <h4 className="font-bold text-slate-200 mb-3 flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-yellow-400" />
              Most Mentioned Words
            </h4>
            {keywords.length === 0 ? (
              <p className="text-xs text-slate-400">Words from customer comments appear here.</p>
            ) : (
              <div className="flex flex-wrap gap-2 relative z-10">
                {keywords.map(([word, count], idx) => (
                  <button
                    key={word}
                    title={`${count} mention${count === 1 ? '' : 's'}: show matching feedback`}
                    onClick={() => {
                      setSearch(word);
                      setShown(PAGE);
                    }}
                    className={`px-3 py-1.5 rounded-full font-bold transition-all hover:scale-110 ${
                      idx === 0 ? 'text-xl bg-white/20 text-white' : idx < 3 ? 'text-sm bg-white/10 text-slate-300' : 'text-[10px] bg-white/5 text-slate-400'
                    }`}
                  >
                    {word}
                  </button>
                ))}
              </div>
            )}
            <TrendingUp className="absolute -right-6 -bottom-6 h-32 w-32 text-indigo-500 opacity-20 pointer-events-none" />
          </div>

          <div className="bg-indigo-50 rounded-2xl p-3 border border-indigo-100">
            <p className="text-xs font-black text-indigo-500 uppercase tracking-widest mb-2 flex items-center gap-1">
              <AlertTriangle className="h-3 w-3" /> Needs attention
            </p>
            {openComplaints.length === 0 ? (
              <p className="text-xs text-indigo-700 leading-relaxed mb-2">No open complaints. Low ratings can be turned into a follow-up from the stream.</p>
            ) : (
              <>
                <h4 className="font-bold text-indigo-900 mb-1">
                  {openComplaints.length} open complaint{openComplaints.length === 1 ? '' : 's'}
                </h4>
                {topComplaintCategory && (
                  <p className="text-xs text-indigo-700 leading-relaxed mb-2">
                    Most common: {topComplaintCategory[0]} ({topComplaintCategory[1]}).{' '}
                    {openComplaints.filter((c) => c.priority === 'critical' || c.priority === 'high').length} high or critical priority.
                  </p>
                )}
              </>
            )}
            <Link
              href="/after-sales-service/feedback/complaints"
              className="flex items-center gap-1 text-xs font-black text-indigo-900 hover:gap-2 transition-all"
            >
              Work the complaints <ChevronRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
