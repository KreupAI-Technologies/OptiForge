'use client';

import { percentOf } from '@/lib/date-text';
import { HrPagesService } from '@/services/hr-pages.service';
import { LiveTabShell, StatCard, useLoader } from '@/components/ui/LiveTabShell';
import { talentMetrics } from './talent-analytics';

type Metrics = ReturnType<typeof talentMetrics>;

function Bars({ title, rows, total, empty }: { title: string; rows: Array<{ label: string; count: number }>; total: number; empty: string }) {
  return (
    <div className="rounded-lg bg-white p-4 shadow-sm">
      <h3 className="mb-3 font-semibold text-gray-900">{title}</h3>
      {total === 0 ? (
        <p className="text-sm text-gray-500">{empty}</p>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.label}>
              <div className="flex justify-between text-sm">
                <span className="text-gray-700">{r.label}</span>
                <span className="font-medium text-gray-900">{r.count} <span className="text-gray-400">({percentOf(r.count, total)}%)</span></span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-gray-100">
                <div className="h-2 rounded-full bg-indigo-500" style={{ width: `${(r.count / total) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Workforce metrics from the company's employee and performance review records. */
export default function TalentAnalytics() {
  const { data: m, loading, error, retry } = useLoader<Metrics>(async () => {
    const [employees, reviews, departments] = await Promise.all([
      HrPagesService.employees<any[]>(),
      HrPagesService.performanceReviews<any[]>(),
      HrPagesService.departments<any[]>(),
    ]);
    return talentMetrics(employees ?? [], reviews ?? [], departments ?? []);
  });
  return (
    <LiveTabShell
      title="Talent Analytics"
      description="Movement covers the last 12 months. Attrition = leavers ÷ average headcount over the period."
      href="/hr/employees"
      hrefLabel="Open employees"
      loading={loading}
      error={error}
      empty={!m || (m.headcount === 0 && m.leavers === 0)}
      emptyText="No employees yet."
      onRetry={retry}
    >
      {m && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label="Headcount" value={m.headcount} tone="text-blue-600" />
            <StatCard label="Net growth (12 mo)" value={m.netGrowth == null ? '—' : `${m.netGrowth > 0 ? '+' : ''}${m.netGrowth}%`} tone="text-green-600" />
            <StatCard label="Joiners / leavers (12 mo)" value={`${m.joiners} / ${m.leavers}`} />
            <StatCard label="Attrition (12 mo)" value={`${m.attrition}%`} tone={m.attrition > 15 ? 'text-red-600' : 'text-gray-900'} />
            <StatCard label="Average tenure" value={m.avgTenure == null ? '—' : `${m.avgTenure} yrs`} />
            <StatCard label="Average age" value={m.avgAge == null ? '—' : `${m.avgAge} yrs`} />
            <StatCard label="On probation" value={m.probation} tone="text-amber-600" />
            <StatCard label="Completed reviews" value={m.reviewed} tone="text-purple-600" />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Bars title="By department" rows={m.departments} total={m.headcount} empty="No employees." />
            <Bars title="Gender mix" rows={m.gender} total={m.headcount} empty="No employees." />
            <Bars title="Review ratings" rows={m.ratings} total={m.reviewed} empty="No completed performance reviews yet." />
          </div>
        </>
      )}
    </LiveTabShell>
  );
}
