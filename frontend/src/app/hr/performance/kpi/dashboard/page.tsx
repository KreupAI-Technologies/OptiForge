'use client';

import { percentOf } from '@/lib/date-text';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, BarChart3, CheckCircle2, Target, TrendingUp } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { HrPagesService, type KpiSummary } from '@/services/hr-pages.service';

function Tile({ label, value, note, icon }: { label: string; value: React.ReactNode; note?: string; icon: React.ReactNode }) {
  return (
    <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-200">
      <div className="flex justify-between items-start">
        <div>
          <p className="text-sm font-medium text-gray-500">{label}</p>
          <p className="text-3xl font-bold text-gray-900">{value}</p>
          {note && <p className="text-xs text-gray-500 mt-1">{note}</p>}
        </div>
        <div className="p-2 bg-purple-50 rounded-lg text-purple-600">{icon}</div>
      </div>
    </div>
  );
}

/** KPI dashboard from KPI assignments and their recorded values (achievement capped at 100%, weighted by weightage). */
export default function KPIDashboardPage() {
  const [s, setS] = useState<KpiSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    HrPagesService.kpiSummary()
      .then((d) => !cancelled && setS(d))
      .catch((e) => !cancelled && setLoadError(e instanceof Error ? e.message : 'Failed to load KPIs'))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const pct = (n: number) => (s && s.total ? `${percentOf(n, s.total)}%` : '—');

  return (
    <div className="p-6 space-y-3">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <BarChart3 className="h-8 w-8 text-purple-600" />
            KPI Dashboard
          </h1>
          <p className="text-gray-500 mt-1">
            From assigned KPIs and the values recorded in <Link className="text-purple-600 underline" href="/hr/performance/kpi/tracking">KPI tracking</Link>.
          </p>
        </div>
      </div>
      {isLoading && <p className="text-sm text-gray-500">Loading KPIs…</p>}
      {loadError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {loadError}
        </div>
      )}

      {s && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <Tile label="Average achievement" value={s.avgProgress == null ? '—' : `${s.avgProgress}%`} note={`${s.measured} of ${s.total} KPIs measured`} icon={<Target className="h-5 w-5" />} />
            <Tile label="Completed" value={s.completed} note={pct(s.completed)} icon={<CheckCircle2 className="h-5 w-5" />} />
            <Tile label="On track" value={s.onTrack} note={pct(s.onTrack)} icon={<TrendingUp className="h-5 w-5" />} />
            <Tile label="At risk or missed" value={s.atRisk + s.missed} note={`${s.notStarted} not started`} icon={<AlertTriangle className="h-5 w-5" />} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            <div className="lg:col-span-2 bg-white p-3 rounded-xl shadow-sm border border-gray-200">
              <h3 className="font-semibold text-gray-900 mb-3">Achievement by period</h3>
              {(s.periods ?? []).length === 0 ? (
                <p className="text-sm text-gray-500">No KPIs assigned yet.</p>
              ) : (
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={s.periods}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                      <XAxis dataKey="period" axisLine={false} tickLine={false} />
                      <YAxis domain={[0, 100]} axisLine={false} tickLine={false} />
                      <Tooltip />
                      <Bar dataKey="score" name="Achievement %" fill="#9333ea" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
            <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-200">
              <h3 className="font-semibold text-gray-900 mb-3">Top performers</h3>
              {(s.topPerformers ?? []).length === 0 ? (
                <p className="text-sm text-gray-500">No KPI values recorded yet.</p>
              ) : (
                <div className="space-y-2">
                  {(s.topPerformers ?? []).map((p, i) => (
                    <div key={p.employeeId} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-purple-100 text-purple-700 text-xs flex items-center justify-center font-bold">{i + 1}</span>
                        <div>
                          <p className="text-sm font-medium text-gray-900">{p.employeeName || p.employeeId}</p>
                          <p className="text-xs text-gray-500">
                            {[p.department, `${p.kpis} KPIs`].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                      </div>
                      <span className="text-sm font-bold text-gray-900">{p.score}%</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-200">
            <h3 className="font-semibold text-gray-900 mb-3">Departments</h3>
            {(s.departments ?? []).length === 0 ? (
              <p className="text-sm text-gray-500">No KPIs assigned yet.</p>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                {(s.departments ?? []).map((d) => (
                  <div key={d.name} className="p-3 bg-gray-50 rounded-lg">
                    <p className="text-gray-500 font-medium text-sm mb-1">{d.name}</p>
                    <p className="text-2xl font-bold text-gray-900">{d.score == null ? '—' : `${d.score}%`}</p>
                    <p className={`text-xs ${d.atRisk ? 'text-red-600' : 'text-gray-500'}`}>
                      {d.kpis} KPIs{d.atRisk ? ` · ${d.atRisk} at risk or missed` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
