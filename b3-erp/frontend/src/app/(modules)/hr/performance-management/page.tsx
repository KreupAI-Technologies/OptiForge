'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Target, Star, MessageSquare, BarChart3, TrendingUp, AlertTriangle,
  Plus, Search, Award, Users, Calendar, ThumbsUp, Send, Activity, PieChart, ClipboardList,
} from 'lucide-react';
import {
  HrPerformanceService,
  num,
  type GoalRecord,
  type KpiRow,
  type PipRow,
  type RecognitionRow,
  type ReviewCycleRow,
  type ReviewRow,
} from '@/services/hr-performance.service';
import {
  CyclesPanel,
  FeedbackForm,
  FeedbackList,
  GoalForm,
  GoalsList,
  isGoal,
  KpiPanel,
  PipForm,
  PipList,
  RecognitionPanel,
  ReviewsPanel,
} from '@/components/hr/performance/PerformancePanels';

type PerformanceReview = ReviewRow;

type MainTab = 'goals' | 'reviews' | 'feedback' | 'kpis' | 'pip' | 'reports';
type ReportsSubTab = 'analytics' | 'distribution' | 'department' | 'trends';

// ============================================================================
// Performance Reports (real aggregate over /hr/performance-reviews)
// ============================================================================

function PerformanceReportsSection({
  reviews,
  subTab,
}: {
  reviews: PerformanceReview[];
  subTab: ReportsSubTab;
}) {
  const rated = reviews.filter((r) => r.finalRating != null);
  const total = reviews.length;
  const avgRating = rated.length
    ? rated.reduce((s, r) => s + Number(r.finalRating || 0), 0) / rated.length
    : 0;

  // Rating distribution (rounded to nearest whole 1-5)
  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  rated.forEach((r) => {
    const bucket = Math.min(5, Math.max(1, Math.round(Number(r.finalRating))));
    distribution[bucket] += 1;
  });

  // By department
  const byDept: Record<string, { count: number; sum: number; rated: number }> = {};
  reviews.forEach((r) => {
    const d = r.department || 'Unassigned';
    byDept[d] = byDept[d] || { count: 0, sum: 0, rated: 0 };
    byDept[d].count += 1;
    if (r.finalRating != null) {
      byDept[d].sum += Number(r.finalRating);
      byDept[d].rated += 1;
    }
  });

  // By status (trend proxy)
  const byStatus: Record<string, number> = {};
  reviews.forEach((r) => {
    const s = String(r.status || 'unknown');
    byStatus[s] = (byStatus[s] || 0) + 1;
  });

  if (total === 0) {
    return (
      <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
        <div className="text-center py-8 text-gray-400">
          <BarChart3 className="h-12 w-12 mx-auto mb-4 opacity-50" />
          <p>No performance review data yet</p>
          <p className="text-sm mt-2">Reports aggregate over performance review records.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
          <p className="text-2xl font-bold text-white">{total}</p>
          <p className="text-sm text-gray-400">Total Reviews</p>
        </div>
        <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
          <p className="text-2xl font-bold text-white">{rated.length}</p>
          <p className="text-sm text-gray-400">Finalised</p>
        </div>
        <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
          <p className="text-2xl font-bold text-white">{avgRating.toFixed(2)}</p>
          <p className="text-sm text-gray-400">Avg. Final Rating</p>
        </div>
        <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
          <p className="text-2xl font-bold text-white">{Object.keys(byDept).length}</p>
          <p className="text-sm text-gray-400">Departments</p>
        </div>
      </div>

      {(subTab === 'analytics' || subTab === 'distribution') && (
        <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
          <p className="text-sm text-gray-400 mb-3">Rating Distribution</p>
          <div className="space-y-3">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = distribution[star];
              const pct = rated.length ? (count / rated.length) * 100 : 0;
              return (
                <div key={star}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-gray-300 flex items-center gap-1">
                      {star} <Star className="h-3 w-3 text-yellow-400 fill-yellow-400" />
                    </span>
                    <span className="text-white">{count} ({pct.toFixed(0)}%)</span>
                  </div>
                  <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                    <div className="h-full bg-yellow-500 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {(subTab === 'analytics' || subTab === 'department') && (
        <div className="bg-gray-800 rounded-lg border border-gray-700 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-900">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Department</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Reviews</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase">Avg. Rating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700">
              {Object.entries(byDept).map(([dept, v]) => (
                <tr key={dept} className="hover:bg-gray-750">
                  <td className="px-4 py-3 text-white">{dept}</td>
                  <td className="px-4 py-3 text-gray-300">{v.count}</td>
                  <td className="px-4 py-3 text-gray-300">
                    {v.rated ? (v.sum / v.rated).toFixed(2) : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {subTab === 'trends' && (
        <div className="bg-gray-800 rounded-lg p-4 border border-gray-700">
          <p className="text-sm text-gray-400 mb-3">Reviews by Status</p>
          <div className="space-y-3">
            {Object.entries(byStatus).map(([status, count]) => (
              <div key={status}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-gray-300 capitalize">{status.replace(/_/g, ' ')}</span>
                  <span className="text-white">{count}</span>
                </div>
                <div className="h-2 bg-gray-700 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-blue-500 rounded-full"
                    style={{ width: `${total ? (count / total) * 100 : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Main Page Component
// ============================================================================

export default function PerformanceManagementPage() {
  const [mainTab, setMainTab] = useState<MainTab>('goals');
  const [sub, setSub] = useState<Record<MainTab, string>>({
    goals: 'my_goals',
    reviews: 'cycles',
    feedback: 'give_feedback',
    kpis: 'master',
    pip: 'tracking',
    reports: 'analytics',
  });
  const [records, setRecords] = useState<GoalRecord[]>([]);
  const [cycles, setCycles] = useState<ReviewCycleRow[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [recognitions, setRecognitions] = useState<RecognitionRow[]>([]);
  const [kpis, setKpis] = useState<KpiRow[]>([]);
  const [pips, setPips] = useState<PipRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const refresh = useCallback(async () => {
    setLoadError(null);
    const results = await Promise.allSettled([
      HrPerformanceService.records().then(setRecords),
      HrPerformanceService.cycles().then(setCycles),
      HrPerformanceService.reviews().then(setReviews),
      HrPerformanceService.recognitions().then(setRecognitions),
      HrPerformanceService.kpis().then(setKpis),
      HrPerformanceService.pips().then(setPips),
    ]);
    const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failed) setLoadError(failed.reason instanceof Error ? failed.reason.message : 'Some performance data failed to load');
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const q = search.trim().toLowerCase();
  const match = (...parts: unknown[]) => !q || parts.join(' ').toLowerCase().includes(q);
  const goals = records.filter((g) => isGoal(g) && match(g.title, g.data?.owner));
  const feedback = records.filter((g) => g.recordType === 'feedback-given' && match(g.data?.employee, g.data?.feedbackText));
  const fReviews = reviews.filter((r) => match(r.employeeName, r.employeeCode, r.department));

  const tabs: { id: MainTab; label: string; icon: any; subs: { id: string; label: string }[] }[] = [
    { id: 'goals', label: 'Goals & OKRs', icon: Target, subs: [
      { id: 'set_goals', label: 'Set Goals' }, { id: 'my_goals', label: 'Individual Goals' }, { id: 'team_goals', label: 'Team Goals' }, { id: 'department_goals', label: 'Department Goals' },
    ] },
    { id: 'reviews', label: 'Performance Reviews', icon: Star, subs: [
      { id: 'cycles', label: 'Review Cycles' }, { id: 'self_appraisal', label: 'Self Appraisal' }, { id: 'manager_review', label: 'Manager Review' }, { id: 'final_rating', label: 'HR Finalisation' }, { id: 'all', label: 'All Reviews' },
    ] },
    { id: 'feedback', label: 'Feedback & Recognition', icon: MessageSquare, subs: [
      { id: 'give_feedback', label: 'Give Feedback' }, { id: 'received', label: 'Feedback Log' }, { id: 'recognition', label: 'Recognition' },
    ] },
    { id: 'kpis', label: 'KPIs', icon: Activity, subs: [{ id: 'master', label: 'KPI Master' }] },
    { id: 'pip', label: 'Improvement Plans', icon: AlertTriangle, subs: [{ id: 'create', label: 'Create PIP' }, { id: 'tracking', label: 'PIP Tracking' }] },
    { id: 'reports', label: 'Performance Reports', icon: PieChart, subs: [
      { id: 'analytics', label: 'Performance Analytics' }, { id: 'distribution', label: 'Rating Distribution' }, { id: 'department', label: 'Department Performance' }, { id: 'trends', label: 'Trend Analysis' },
    ] },
  ];

  const go = (tab: MainTab, s: string) => {
    setMainTab(tab);
    setSub((x) => ({ ...x, [tab]: s }));
  };

  const content = () => {
    const s = sub[mainTab];
    switch (mainTab) {
      case 'goals': {
        if (s === 'set_goals') return <GoalForm onSaved={refresh} />;
        const type = s === 'team_goals' ? 'team-goal' : s === 'department_goals' ? 'department-goal' : null;
        const list = type ? goals.filter((g) => g.recordType === type) : goals.filter((g) => g.recordType === 'my-goal' || g.recordType === 'set-goal');
        return <GoalsList goals={list} title={tabs[0].subs.find((x) => x.id === s)?.label ?? 'Goals'} onChanged={refresh} onAdd={() => go('goals', 'set_goals')} />;
      }
      case 'reviews':
        if (s === 'cycles') return <CyclesPanel cycles={cycles} reviews={reviews} onChanged={refresh} />;
        return (
          <ReviewsPanel
            reviews={fReviews}
            cycles={cycles}
            stage={s === 'self_appraisal' ? 'Self Assessment' : s === 'manager_review' ? 'Manager Review' : s === 'final_rating' ? 'HR Review' : 'all'}
            title={tabs[1].subs.find((x) => x.id === s)?.label ?? 'Reviews'}
            onChanged={refresh}
          />
        );
      case 'feedback':
        if (s === 'give_feedback') return <FeedbackForm onSent={refresh} />;
        if (s === 'recognition') return <RecognitionPanel recognitions={recognitions} onChanged={refresh} />;
        return <FeedbackList items={feedback} />;
      case 'kpis':
        return <KpiPanel kpis={kpis} onChanged={refresh} />;
      case 'pip':
        if (s === 'create') return <PipForm onSaved={() => { refresh(); go('pip', 'tracking'); }} />;
        return <PipList pips={pips} onChanged={refresh} />;
      case 'reports':
        return <PerformanceReportsSection reviews={fReviews} subTab={s as ReportsSubTab} />;
      default:
        return null;
    }
  };

  const openReviews = reviews.filter((r) => !['Completed', 'Cancelled'].includes(r.status));
  const rated = reviews.filter((r) => r.finalRating != null);
  const tiles = [
    { icon: Target, tone: 'text-blue-400', value: goals.length, label: 'Goals', sub: `${goals.filter((g) => g.status === 'completed').length} completed` },
    { icon: Calendar, tone: 'text-yellow-400', value: cycles.filter((c) => c.status === 'active').length, label: 'Active cycles', sub: `${openReviews.length} reviews open` },
    { icon: Star, tone: 'text-green-400', value: rated.length ? (rated.reduce((s, r) => s + num(r.finalRating), 0) / rated.length).toFixed(2) : '-', label: 'Average rating', sub: `${rated.length} finalised` },
    { icon: Award, tone: 'text-purple-400', value: recognitions.length, label: 'Recognitions', sub: `${pips.filter((p) => ['active', 'extended'].includes(p.status)).length} open PIPs` },
  ];

  return (
    <div className="min-h-screen bg-gray-900 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-white">Performance Management</h1>
            <p className="text-gray-400">Goals, review cycles, ratings, feedback, KPIs and improvement plans</p>
          </div>
          <div className="relative">
            <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search people, goals, feedback…" className="pl-9 pr-4 py-2 bg-gray-800 text-white rounded-lg border border-gray-700 text-sm w-72" />
          </div>
        </div>
        {loadError && <div className="rounded-lg border border-red-900 bg-red-900/30 px-4 py-2 text-sm text-red-300">{loadError}</div>}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {tiles.map((t) => (
            <div key={t.label} className="bg-gray-800 rounded-lg p-4 border border-gray-700">
              <div className="flex items-center justify-between mb-2">
                <t.icon className={`h-5 w-5 ${t.tone}`} />
                <span className="text-2xl font-bold text-white">{t.value}</span>
              </div>
              <p className="text-sm text-gray-400">{t.label}</p>
              <p className="text-xs text-gray-500 mt-1">{t.sub}</p>
            </div>
          ))}
        </div>

        <div className="border-b border-gray-700">
          <div className="flex gap-1 overflow-x-auto">
            {tabs.map((t) => (
              <button
                key={t.id}
                onClick={() => setMainTab(t.id)}
                className={`flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 whitespace-nowrap ${mainTab === t.id ? 'border-blue-500 text-blue-400' : 'border-transparent text-gray-400 hover:text-gray-300'}`}
              >
                <t.icon className="h-4 w-4" />
                {t.label}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {tabs.find((t) => t.id === mainTab)!.subs.map((s) => (
            <button
              key={s.id}
              onClick={() => go(mainTab, s.id)}
              className={`px-3 py-2 text-sm rounded-lg ${sub[mainTab] === s.id ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-gray-300'}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div>{loading ? <p className="text-sm text-gray-400 py-8 text-center">Loading performance data…</p> : content()}</div>
      </div>
    </div>
  );
}
