'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Building, Target, TrendingUp } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { HrPagesService, type PerformanceAnalytics } from '@/services/hr-pages.service';

const thisYear = new Date().getFullYear();
const LINE_COLOURS = ['#9333ea', '#10b981', '#3b82f6', '#f59e0b', '#ef4444'];

const scoreColour = (score: number | null) =>
  score == null ? 'bg-gray-100 text-gray-500' : score >= 4.2 ? 'bg-green-100 text-green-800' : score >= 3.5 ? 'bg-purple-100 text-purple-800' : 'bg-amber-100 text-amber-800';

/** Department comparison from performance reviews (ratings out of 5) and PIPs. */
export default function DepartmentPerformancePage() {
  const [year, setYear] = useState(thisYear);
  const [data, setData] = useState<PerformanceAnalytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    HrPagesService.performanceAnalytics(year)
      .then((d) => {
        if (!cancelled) {
          setData(d);
          setLoadError(null);
        }
      })
      .catch((e) => !cancelled && setLoadError(e instanceof Error ? e.message : 'Failed to load department data'))
      .finally(() => !cancelled && setIsLoading(false));
    return () => {
      cancelled = true;
    };
  }, [year]);

  const departments = data?.departmentScores ?? [];
  // Monthly lines for the five departments with the most completed reviews.
  const top = useMemo(() => [...departments].sort((a, b) => b.completed - a.completed).slice(0, 5).filter((d) => d.completed > 0), [departments]);
  const trend = useMemo(
    () =>
      (data?.trend ?? []).map((t, i) => ({
        month: t.month,
        ...Object.fromEntries(top.map((d) => [d.name, d.monthly[i]?.score ?? null])),
      })),
    [data, top],
  );

  return (
    <div className="p-6 space-y-3">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Building className="h-8 w-8 text-purple-600" />
            Department Performance
          </h1>
          <p className="text-gray-500 mt-1">Completed reviews by department, ratings out of 5.</p>
        </div>
        <select className="px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white" value={year} onChange={(e) => setYear(Number(e.target.value))}>
          {[thisYear, thisYear - 1, thisYear - 2].map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      </div>

      {isLoading && <p className="text-sm text-gray-500">Loading department data…</p>}
      {loadError && !isLoading && (
        <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}
      {!isLoading && !loadError && departments.length === 0 && <p className="text-sm text-gray-500">No performance reviews yet.</p>}

      {departments.length > 0 && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-3">
                Average rating, {year} vs {year - 1}
              </h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={departments} layout="vertical" margin={{ left: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f3f4f6" />
                    <XAxis type="number" domain={[0, 5]} axisLine={false} tickLine={false} />
                    <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} width={110} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="avgScore" name={String(year)} fill="#9333ea" radius={[0, 4, 4, 0]} barSize={20} />
                    <Bar dataKey="prevScore" name={String(year - 1)} fill="#e5e7eb" radius={[0, 4, 4, 0]} barSize={20} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-200">
              <h3 className="text-lg font-semibold text-gray-900 mb-3 flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-gray-500" />
                Monthly average (departments with most reviews)
              </h3>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trend}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: '#6b7280' }} />
                    <YAxis domain={[0, 5]} axisLine={false} tickLine={false} tick={{ fill: '#6b7280' }} />
                    <Tooltip />
                    <Legend />
                    {top.map((d, i) => (
                      <Line key={d.name} type="monotone" dataKey={d.name} stroke={LINE_COLOURS[i]} strokeWidth={2} connectNulls />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900 mb-3">Department KPIs ({year})</h3>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-sm text-gray-500">
                    <th className="pb-4 font-medium pl-4">Department</th>
                    <th className="pb-4 font-medium">Avg rating</th>
                    <th className="pb-4 font-medium">Review completion</th>
                    <th className="pb-4 font-medium">Active PIPs</th>
                    <th className="pb-4 font-medium">Recommended for promotion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {departments.map((d) => (
                    <tr key={d.name} className="hover:bg-gray-50">
                      <td className="py-4 pl-4 font-medium text-gray-900">
                        <span className="flex items-center gap-2">
                          <Building className="h-4 w-4 text-gray-400" />
                          {d.name}
                        </span>
                      </td>
                      <td className="py-4">
                        <span className={`px-2.5 py-1 rounded-lg text-sm font-medium ${scoreColour(d.avgScore)}`}>{d.avgScore ?? '—'}</span>
                      </td>
                      <td className="py-4">
                        <div className="flex items-center gap-2">
                          <div className="w-24 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-500 rounded-full" style={{ width: `${d.completionRate ?? 0}%` }} />
                          </div>
                          <span className="text-sm text-gray-600">
                            {d.completionRate == null ? '—' : `${d.completionRate}%`} ({d.completed} of {d.reviews})
                          </span>
                        </div>
                      </td>
                      <td className="py-4">
                        <span className={`text-sm ${d.activePips > 0 ? 'text-red-600 font-medium' : 'text-gray-600'}`}>{d.activePips}</span>
                      </td>
                      <td className="py-4">
                        <span className="flex items-center gap-1 text-purple-600 font-medium text-sm">
                          <Target className="h-4 w-4" />
                          {d.promotionReady}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
