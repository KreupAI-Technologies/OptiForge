'use client';

import { useState } from 'react';
import { BarChart3, CalendarDays, HeartPulse, Users, AlertTriangle } from 'lucide-react';
import { LiveTabShell, StatCard, useLoader, money } from '@/components/ui/LiveTabShell';
import { LeaveAnalyticsService, LeaveGroup } from '@/services/leave-analytics.service';

const fyStartOf = (d: Date) => (d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1);
const fyLabel = (y: number) => `FY ${y}-${String((y + 1) % 100).padStart(2, '0')}`;
const pctText = (v: number | null) => (v === null ? '—' : `${v}%`);

function Bars({ rows, unit = 'days' }: { rows: { label: string; value: number }[]; unit?: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2 text-sm">
          <span className="w-32 shrink-0 truncate text-gray-700" title={r.label}>{r.label}</span>
          <div className="h-3 flex-1 rounded bg-gray-100">
            <div className="h-3 rounded bg-blue-500" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
          <span className="w-20 text-right text-gray-900">{r.value} {unit}</span>
        </div>
      ))}
    </div>
  );
}

function GroupTable({ rows }: { rows: LeaveGroup[] }) {
  return (
    <table className="min-w-full text-sm">
      <thead>
        <tr className="text-left text-xs uppercase text-gray-500">
          <th className="py-1">Name</th><th className="py-1 text-right">Days</th><th className="py-1 text-right">Applications</th><th className="py-1 text-right">Employees</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {rows.map((r) => (
          <tr key={r.name}>
            <td className="py-1 text-gray-800">{r.name}</td>
            <td className="py-1 text-right">{r.days}</td>
            <td className="py-1 text-right">{r.applications}</td>
            <td className="py-1 text-right">{r.employees}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Leave analytics of a financial year from approved applications, balances and encashments. */
export default function LeaveAnalyticsPage() {
  const current = fyStartOf(new Date());
  const [fy, setFy] = useState(current);
  const { data, loading, error, retry } = useLoader(() => LeaveAnalyticsService.get(fy), [fy]);
  const k = data?.kpis;

  return (
    <div className="p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <BarChart3 className="h-7 w-7 text-blue-600" /> Leave Analytics
          </h1>
          <p className="text-gray-600 mt-1">From leave applications, balances and encashments of the selected financial year.</p>
        </div>
        <select value={fy} onChange={(e) => setFy(Number(e.target.value))} className="px-3 py-2 border border-gray-300 rounded-lg text-sm">
          {[0, 1, 2].map((i) => <option key={i} value={current - i}>{fyLabel(current - i)}{i === 0 ? ' (current)' : ''}</option>)}
        </select>
      </div>

      <LiveTabShell
        title={data ? `FY ${data.financialYear}` : fyLabel(fy)}
        description={data ? `${data.period.from} to ${data.period.to}` : ''}
        href="/hr/leave/approvals"
        hrefLabel="Leave approvals"
        loading={loading}
        error={error}
        empty={!!data && data.kpis.applications === 0 && data.balanceHealth.employees === 0}
        emptyText="No leave applications or balances in this financial year."
        onRetry={retry}
      >
        {data && k && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <StatCard label="Leave utilisation (used of entitlement)" value={pctText(k.utilisation)} />
              <StatCard label="Approval rate (approved of decided)" value={pctText(k.approvalRate)} />
              <StatCard label="Days taken (approved)" value={k.daysTaken} />
              <StatCard label="Avg days per employee" value={k.avgDaysPerEmployee ?? '—'} />
              <StatCard label="Applications" value={k.applications} />
              <StatCard label="Awaiting decision" value={k.pending} tone={k.pending ? 'text-orange-600' : 'text-gray-900'} />
              <StatCard label="Avg days to decide" value={k.avgDecisionDays ?? '—'} />
              <StatCard label="Decided within 2 days" value={pctText(k.decidedWithin2DaysPct)} />
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <section className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
                <h2 className="mb-3 flex items-center gap-2 font-semibold text-gray-900"><CalendarDays className="h-5 w-5 text-blue-600" /> Days taken by month</h2>
                <Bars rows={(data.monthly ?? []).map((m) => ({ label: m.month, value: m.days }))} />
                <p className="mt-3 text-sm text-gray-600">
                  {(data.peakMonths ?? []).length ? <>Busiest: <strong>{(data.peakMonths ?? []).join(', ')}</strong>. </> : null}
                  {(data.quietMonths ?? []).length ? <>Quietest: <strong>{(data.quietMonths ?? []).join(', ')}</strong>.</> : null}
                </p>
              </section>

              <section className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
                <h2 className="mb-3 font-semibold text-gray-900">Year on year</h2>
                <Bars rows={(data.years ?? []).map((y) => ({ label: `FY ${y.label}`, value: y.daysTaken }))} />
                <p className="mt-2 text-xs text-gray-500">
                  {(data.years ?? []).map((y) => `FY ${y.label}: ${y.applications} application(s)`).join(' · ')}
                </p>
              </section>

              <section className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
                <h2 className="mb-3 font-semibold text-gray-900">By leave type</h2>
                {(data.byType ?? []).length ? <GroupTable rows={data.byType} /> : <p className="text-sm text-gray-500">No approved leave yet.</p>}
              </section>

              <section className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
                <h2 className="mb-3 font-semibold text-gray-900">By department</h2>
                {(data.byDepartment ?? []).length ? <GroupTable rows={data.byDepartment} /> : <p className="text-sm text-gray-500">No approved leave yet.</p>}
              </section>

              <section className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
                <h2 className="mb-3 flex items-center gap-2 font-semibold text-gray-900"><HeartPulse className="h-5 w-5 text-green-600" /> Balance health ({data.balanceHealth.employees} employees)</h2>
                <div className="grid grid-cols-3 gap-2 text-center text-sm">
                  <div className="rounded bg-orange-50 p-2"><div className="text-lg font-semibold text-orange-700">{pctText(data.balanceHealth.hoarding.pct)}</div><div className="text-gray-600">More than 75% unused</div></div>
                  <div className="rounded bg-green-50 p-2"><div className="text-lg font-semibold text-green-700">{pctText(data.balanceHealth.healthy.pct)}</div><div className="text-gray-600">Healthy</div></div>
                  <div className="rounded bg-red-50 p-2"><div className="text-lg font-semibold text-red-700">{pctText(data.balanceHealth.exhausted.pct)}</div><div className="text-gray-600">Under 10% left</div></div>
                </div>
                <p className="mt-3 text-sm text-gray-600">
                  Encashed this year: {data.encashment.requests} request(s), {data.encashment.days} day(s), ₹{money(data.encashment.amount)}.
                </p>
              </section>

              <section className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
                <h2 className="mb-3 flex items-center gap-2 font-semibold text-gray-900"><Users className="h-5 w-5 text-indigo-600" /> On approved leave in the next 30 days</h2>
                {data.upcoming.employees ? (
                  <Bars rows={(data.upcoming.byDepartment ?? []).map((d) => ({ label: d.name, value: d.employees }))} unit="people" />
                ) : (
                  <p className="text-sm text-gray-500">Nobody has approved leave in the next 30 days.</p>
                )}
              </section>
            </div>

            <section className="rounded-lg border border-gray-100 bg-white p-4 shadow-sm">
              <h2 className="mb-1 flex items-center gap-2 font-semibold text-gray-900"><AlertTriangle className="h-5 w-5 text-orange-600" /> Frequent short absences (Bradford factor)</h2>
              <p className="mb-3 text-xs text-gray-500">Score = spells² × days. Many short absences score far higher than one long one.</p>
              {(data.bradford ?? []).length ? (
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs uppercase text-gray-500">
                      <th className="py-1">Employee</th><th className="py-1">Department</th><th className="py-1 text-right">Spells</th><th className="py-1 text-right">Days</th><th className="py-1 text-right">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {(data.bradford ?? []).map((b) => (
                      <tr key={b.employeeId}>
                        <td className="py-1 text-gray-800">{b.name}</td>
                        <td className="py-1 text-gray-600">{b.department ?? '—'}</td>
                        <td className="py-1 text-right">{b.spells}</td>
                        <td className="py-1 text-right">{b.days}</td>
                        <td className="py-1 text-right font-semibold">{b.score}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="text-sm text-gray-500">No approved leave yet.</p>
              )}
            </section>
          </div>
        )}
      </LiveTabShell>
    </div>
  );
}
