'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, AlertTriangle, Award, BarChart3, CheckCircle2, Star } from 'lucide-react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { HrPagesService, type PerformanceAnalytics } from '@/services/hr-pages.service';

const thisYear = new Date().getFullYear();

function Kpi({ label, value, note, icon }: { label: string; value: React.ReactNode; note?: string; icon: React.ReactNode }) {
  return (
    <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-200">
      <div className="flex justify-between items-start">
        <div>
          <p className="text-sm font-medium text-gray-500">{label}</p>
          <h3 className="text-3xl font-bold text-gray-900 mt-2">{value}</h3>
          {note && <p className="text-xs text-gray-500 mt-1">{note}</p>}
        </div>
        <div className="p-2 bg-purple-50 rounded-lg text-purple-600">{icon}</div>
      </div>
    </div>
  );
}

/** Performance analytics from completed reviews (score = calibrated, else final, else manager rating, 1-5). */
export default function PerformanceAnalyticsPage() {
  const [year, setYear] = useState(thisYear);
  const [department, setDepartment] = useState('');
  const [data, setData] = useState<PerformanceAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    HrPagesService.performanceAnalytics(year, department || undefined)
      .then((d) => {
        if (!cancelled) {
          setData(d);
          setLoadError(null);
        }
      })
      .catch((e) => !cancelled && setLoadError(e instanceof Error ? e.message : 'Failed to load analytics'))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [year, department]);

  const k = data?.kpis;
  const delta = k?.avgScore != null && k?.prevAvgScore != null ? Math.round((k.avgScore - k.prevAvgScore) * 100) / 100 : null;

  return (
    <div className="p-6 space-y-3">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <BarChart3 className="h-8 w-8 text-purple-600" />
            Performance Analytics
          </h1>
          <p className="text-gray-500 mt-1">From performance reviews completed in the year (ratings out of 5).</p>
        </div>
        <div className="flex gap-3">
          <select className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white" value={year} onChange={(e) => setYear(Number(e.target.value))}>
            {[thisYear, thisYear - 1, thisYear - 2].map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <select className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white" value={department} onChange={(e) => setDepartment(e.target.value)}>
            <option value="">All departments</option>
            {(data?.departments ?? []).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loadError && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" /> {loadError}
        </div>
      )}
      {isLoading && <p className="text-sm text-gray-500">Loading…</p>}

      {data && k && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <Kpi
              label="Average rating"
              value={k.avgScore == null ? '—' : <>{k.avgScore}<span className="text-lg text-gray-400">/5</span></>}
              note={delta == null ? 'No previous-year reviews' : `${delta >= 0 ? '+' : ''}${delta} vs ${year - 1}`}
              icon={<Star className="h-5 w-5" />}
            />
            <Kpi
              label="Review completion"
              value={k.completionRate == null ? '—' : `${k.completionRate}%`}
              note={`${k.completed} of ${k.reviews} reviews`}
              icon={<CheckCircle2 className="h-5 w-5" />}
            />
            <Kpi
              label="Exceeds or outstanding"
              value={k.highPerformerShare == null ? '—' : `${k.highPerformerShare}%`}
              note={`${k.promotionRecommended} recommended for promotion`}
              icon={<Award className="h-5 w-5" />}
            />
            <Kpi label="Active PIPs" value={k.activePips} icon={<AlertTriangle className="h-5 w-5" />} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Average rating by month{department ? ` (${department} vs organisation)` : ''}</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.trend}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#6b7280' }} />
                    <YAxis domain={[0, 5]} axisLine={false} tickLine={false} tick={{ fill: '#6b7280' }} />
                    <Tooltip />
                    <Legend />
                    <Area type="monotone" dataKey="score" name={department || 'Organisation'} stroke="#9333ea" fill="#ede9fe" connectNulls />
                    {department && <Area type="monotone" dataKey="organisation" name="Organisation" stroke="#9ca3af" strokeDasharray="5 5" fill="none" connectNulls />}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Rating distribution</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.distribution}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                    <XAxis dataKey="rating" axisLine={false} tickLine={false} tick={{ fill: '#6b7280', fontSize: 10 }} interval={0} />
                    <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: '#6b7280' }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Reviews" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Departments, {year} vs {year - 1}</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.departmentScores} barGap={8}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fill: '#6b7280' }} />
                    <YAxis domain={[0, 5]} axisLine={false} tickLine={false} tick={{ fill: '#6b7280' }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="avgScore" name={String(year)} fill="#9333ea" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="prevScore" name={String(year - 1)} fill="#e5e7eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">Competencies{department ? ` (${department} vs organisation)` : ''}</h3>
              {(data.competencies ?? []).length === 0 ? (
                <p className="text-sm text-gray-500">No competency ratings on completed reviews.</p>
              ) : (
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadarChart data={data.competencies}>
                      <PolarGrid />
                      <PolarAngleAxis dataKey="competency" tick={{ fontSize: 11 }} />
                      <PolarRadiusAxis domain={[0, 5]} />
                      <Radar name={department || 'Organisation'} dataKey="selected" stroke="#9333ea" fill="#9333ea" fillOpacity={0.3} />
                      {department && <Radar name="Organisation" dataKey="organisation" stroke="#9ca3af" fill="#9ca3af" fillOpacity={0.1} />}
                      <Legend />
                      <Tooltip />
                    </RadarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
