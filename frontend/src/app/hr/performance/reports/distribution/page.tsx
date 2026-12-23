'use client';

import { DataGrid } from '@/components/data-grid';
import { useEffect, useMemo, useState } from 'react';
import { Info, AlertCircle } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  ComposedChart, Line
} from 'recharts';
import { HrPagesService } from '@/services/hr-pages.service';
import { ratingDistribution, reviewScore, type RatedReview } from '@/lib/rating-distribution';

export default function PerformanceDistributionPage() {
  const [reviews, setReviews] = useState<RatedReview[]>([]);
  const { curve, departments, roles } = useMemo(() => ratingDistribution(reviews), [reviews]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [raw, employees] = await Promise.all([
          HrPagesService.performanceReviews(),
          HrPagesService.employees().catch(() => []),
        ]);
        const people = new Map((Array.isArray(employees) ? employees : []).map((e: any) => [e.id, e]));
        const rated = (Array.isArray(raw) ? raw : []).flatMap((r: any): RatedReview[] => {
          const score = reviewScore(r);
          if (score == null) return [];
          const person = people.get(r.employeeId);
          return [
            {
              score,
              department: r.department || person?.department?.name || 'Not set',
              role: r.designation || person?.designation?.title || person?.designation?.name || 'Not set',
            },
          ];
        });
        if (!cancelled) setReviews(rated);
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load distribution');
          setReviews([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="p-3 space-y-2">
      <div className="flex justify-between items-start">
        <div>
          <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-2">
            Rating Distribution
          </h1>
          <p className="text-gray-500 mt-1">Analyze performance spread and ensure grading fairness.</p>
        </div>
      </div>

      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading distribution…
        </div>
      )}
      {!isLoading && !loadError && reviews.length === 0 && (
        <p className="text-sm text-gray-500">No rated reviews yet.</p>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          <AlertCircle className="h-4 w-4" />
          {loadError}
        </div>
      )}

      {/* Bell Curve Section */}
      <div className="bg-white p-3 rounded-lg border border-gray-200">
        <div className="flex justify-between items-start mb-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Organization Bell Curve</h3>
            <p className="text-sm text-gray-500">Distribution of employee ratings across the standard 5-point scale</p>
          </div>
          <div className="flex items-center gap-2 px-3 py-1 bg-blue-50 text-blue-700 rounded-lg text-sm">
            <Info className="h-4 w-4" />
            <span>Normal Distribution Target: 10% - 20% - 40% - 20% - 10%</span>
          </div>
        </div>

        <div className="h-96">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={curve}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
              <XAxis dataKey="rating" axisLine={false} tickLine={false} tick={{ fill: 'var(--chart-5)', fontSize: 12 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--chart-5)' }} />
              <Tooltip
                cursor={{ fill: 'transparent' }}
                contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
              />
              <Bar dataKey="count" radius={[4, 4, 0, 0]} barSize={60} />
              <Line type="monotone" dataKey="count" stroke="var(--chart-3)" strokeWidth={3} dot={{ r: 6 }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {/* Department Breakdown */}
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
            Distribution by Department
          </h3>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={departments} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#f3f4f6" />
                <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: 'var(--chart-5)' }} />
                <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fill: 'var(--chart-5)' }} width={100} />
                <Tooltip />
                <Legend iconType="circle" />
                <Bar dataKey="low" name="Low (1-2)" stackId="a" fill="#fca5a5" />
                <Bar dataKey="mid" name="Mid (3)" stackId="a" fill="#d8b4fe" />
                <Bar dataKey="high" name="High (4-5)" stackId="a" fill="#86efac" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Role Analysis */}
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
            Average Score by Role Level
          </h3>
          <div className="overflow-x-auto">
            <DataGrid emptyText={null}>
              <thead>
                <tr className="text-gray-500">
                  <th className="pb-3">Role Level</th>
                  <th className="pb-3">Employees</th>
                  <th className="pb-3">Avg Score</th>
                </tr>
              </thead>
              <tbody>
                {roles.map((role) => (
                  <tr key={role.role}>
                    <td className="font-medium text-gray-900">{role.role}</td>
                    <td className="text-gray-600">{role.employees}</td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${role.avgScore >= 4 ? 'bg-green-500' :
                                role.avgScore >= 3.5 ? 'bg-purple-500' : 'bg-orange-500'
                              }`}
                            style={{ width: `${(role.avgScore / 5) * 100}%` }}
                          />
                        </div>
                        <span className="font-medium text-gray-700">{role.avgScore}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </DataGrid>
          </div>
        </div>
      </div>
    </div>
  );
}
