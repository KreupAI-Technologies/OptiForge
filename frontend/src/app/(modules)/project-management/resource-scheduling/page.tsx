'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { pmPlanningService, ResourceConflict } from '@/services/pm-planning.service';
import { resourceDashboard } from '@/components/project-management/resource-dashboard';
import {
  Users,
  Calendar,
  AlertTriangle,
  CheckCircle,
  TrendingUp,
  ArrowRight,
  Plus,
  Clock,
  Briefcase,
  MoreHorizontal,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

const PIE_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#6b7280'];

type Dashboard = ReturnType<typeof resourceDashboard>;

export default function ResourceSchedulingDashboard() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [d, setD] = useState<Dashboard | null>(null);
  const [recentConflicts, setRecentConflicts] = useState<ResourceConflict[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [allocations, conflicts, requests, people] = await Promise.all([
          pmPlanningService.listAllocations({ status: 'active' }),
          pmPlanningService.listConflicts(),
          pmPlanningService.listResourceRequests(),
          pmPlanningService.listPeople(),
        ]);
        if (!cancelled) {
          setD(resourceDashboard(allocations, conflicts, requests, people.length, new Date().toISOString().slice(0, 10)));
          setRecentConflicts(conflicts.slice(0, 5));
        }
      } catch (e) {
        if (!cancelled) {
          setLoadError(e instanceof Error ? e.message : 'Failed to load');
          setD(null);
          setRecentConflicts([]);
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
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className=" px-3 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Resource Scheduling</h1>
              <p className="text-sm text-gray-500">Manage allocations, schedules, and capacity planning</p>
            </div>
            <div className="flex items-center gap-3">
              <Button onClick={() => router.push('/project-management/resource-scheduling/requests')}>
                Resource Requests
              </Button>
              <Button className="bg-blue-600 hover:bg-blue-700" onClick={() => router.push('/project-management/resource-scheduling/allocation')}>
                <Plus className="h-4 w-4 mr-2" />
                Allocate Resource
              </Button>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className="flex items-center gap-3 mt-6 border-b border-gray-100">
            <span aria-current="page" className="pb-3 border-b-2 border-blue-600 text-blue-600 font-medium text-sm">
              Dashboard
            </span>
            <button
              onClick={() => router.push('/project-management/resource-scheduling/calendar')}
              className="pb-3 border-b-2 border-transparent text-gray-500 hover:text-gray-700 font-medium text-sm transition-colors"
            >
              Master Schedule
            </button>
            <button
              onClick={() => router.push('/project-management/resource-scheduling/allocation')}
              className="pb-3 border-b-2 border-transparent text-gray-500 hover:text-gray-700 font-medium text-sm transition-colors"
            >
              Allocation Matrix
            </button>
            <button
              onClick={() => router.push('/project-management/resource-scheduling/conflicts')}
              className="pb-3 border-b-2 border-transparent text-gray-500 hover:text-gray-700 font-medium text-sm transition-colors"
            >
              Conflicts
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 sm:p-6 lg:p-8">
        <div className=" space-y-3">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-500">People</p>
                    <h3 className="text-2xl font-bold text-gray-900 mt-1">{d?.people ?? '—'}</h3>
                    <p className="text-xs text-green-600 flex items-center mt-1">
                      <CheckCircle className="h-3 w-3 mr-1" />
                      {d?.allocatedNow ?? 0} allocated today
                    </p>
                  </div>
                  <div className="p-3 bg-blue-100 rounded-lg">
                    <Users className="h-6 w-6 text-blue-600" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-500">Avg. Utilization</p>
                    <h3 className="text-2xl font-bold text-gray-900 mt-1">{d?.avgUtilization == null ? '—' : `${d.avgUtilization}%`}</h3>
                    <p className={`text-xs flex items-center mt-1 ${d?.overbooked ? 'text-red-600' : 'text-green-600'}`}>
                      <TrendingUp className="h-3 w-3 mr-1" />
                      {d?.overbooked ?? 0} over 100% today
                    </p>
                  </div>
                  <div className="p-3 bg-green-100 rounded-lg">
                    <ActivityIcon className="h-6 w-6 text-green-600" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-500">Active Conflicts</p>
                    <h3 className="text-2xl font-bold text-gray-900 mt-1">{d?.conflicts ?? '—'}</h3>
                    <p className="text-xs text-red-600 flex items-center mt-1">
                      <AlertTriangle className="h-3 w-3 mr-1" />
                      {d?.highConflicts ?? 0} high severity
                    </p>
                  </div>
                  <div className="p-3 bg-red-100 rounded-lg">
                    <AlertTriangle className="h-6 w-6 text-red-600" />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-500">Pending Requests</p>
                    <h3 className="text-2xl font-bold text-gray-900 mt-1">{d?.pendingRequests ?? '—'}</h3>
                    <p className="text-xs text-yellow-600 flex items-center mt-1">
                      <Clock className="h-3 w-3 mr-1" />
                      {d?.urgentRequests ?? 0} high priority
                    </p>
                  </div>
                  <div className="p-3 bg-yellow-100 rounded-lg">
                    <Briefcase className="h-6 w-6 text-yellow-600" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {/* Utilization Chart */}
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Utilization by Role (today)</CardTitle>
                <CardDescription>Average allocation of the people in each role vs what is left</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[300px]">
                  {isLoading ? (
                    <div className="flex items-center justify-center h-full text-sm text-gray-500">Loading utilization…</div>
                  ) : loadError ? (
                    <div className="flex items-center justify-center h-full text-sm text-red-600">{loadError}</div>
                  ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d?.byRole ?? []} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="name" axisLine={false} tickLine={false} />
                      <YAxis axisLine={false} tickLine={false} />
                      <Tooltip
                        contentStyle={{ backgroundColor: '#fff', borderRadius: '8px', border: '1px solid #e5e7eb' }}
                        cursor={{ fill: '#f3f4f6' }}
                      />
                      <Legend />
                      <Bar dataKey="allocated" name="Allocated %" stackId="a" fill="#3b82f6" radius={[0, 0, 4, 4]} />
                      <Bar dataKey="over" name="Over-allocated %" stackId="a" fill="#ef4444" />
                      <Bar dataKey="available" name="Available %" stackId="a" fill="#e5e7eb" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Allocation Distribution */}
            <Card className="lg:col-span-1">
              <CardHeader>
                <CardTitle>Allocation by Project</CardTitle>
                <CardDescription>People (FTE) allocated today per project</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="h-[300px] flex items-center justify-center">
                  {!d?.byProject.length ? (
                    <p className="text-sm text-gray-500">No allocations cover today.</p>
                  ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={d.byProject}
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={80}
                        paddingAngle={5}
                        dataKey="value"
                      >
                        {(d.byProject ?? []).map((entry, index) => (
                          <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend verticalAlign="bottom" height={36} />
                    </PieChart>
                  </ResponsiveContainer>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {/* Recent Conflicts */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Recent Conflicts</CardTitle>
                  <CardDescription>Issues requiring immediate attention</CardDescription>
                </div>
                <Button variant="ghost" size="sm" onClick={() => router.push('/project-management/resource-scheduling/conflicts')}>
                  View All
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {isLoading ? (
                    <div className="p-3 text-sm text-gray-500">Loading conflicts…</div>
                  ) : loadError ? (
                    <div className="p-3 text-sm text-red-600">{loadError}</div>
                  ) : recentConflicts.length === 0 ? (
                    <div className="p-3 text-sm text-gray-500">No conflicts to display.</div>
                  ) : recentConflicts.map((conflict) => (
                    <div key={conflict.id} className="flex items-center justify-between p-3 bg-red-50 rounded-lg border border-red-100">
                      <div className="flex items-start gap-3">
                        <div className="mt-1">
                          <AlertTriangle className="h-5 w-5 text-red-600" />
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">{conflict.resource}</p>
                          <p className="text-sm text-red-700">{conflict.description}</p>
                        </div>
                      </div>
                      <span className={`px-2 py-1 text-xs font-medium rounded-full ${conflict.severity === 'High' ? 'bg-red-200 text-red-800' :
                          conflict.severity === 'Medium' ? 'bg-orange-200 text-orange-800' :
                            'bg-yellow-200 text-yellow-800'
                        }`}>
                        {conflict.severity}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Upcoming Allocations */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Upcoming Allocations</CardTitle>
                  <CardDescription>Starting in the next 7 days</CardDescription>
                </div>
                <Button variant="ghost" size="sm" onClick={() => router.push('/project-management/resource-scheduling/calendar')}>
                  View Schedule
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {!d?.upcoming.length && <div className="p-3 text-sm text-gray-500">No allocations start in the next 7 days.</div>}
                  {(d?.upcoming ?? []).map((u) => (
                    <div key={u.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-100">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-bold">
                          {(u.name ?? '').split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-medium text-gray-900">{u.name}</p>
                          <p className="text-sm text-gray-500">{[u.role, u.project].filter(Boolean).join(' • ')}</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium text-gray-900">{u.inDays === 1 ? 'Starts tomorrow' : `Starts in ${u.inDays} days`}</p>
                        <p className="text-xs text-gray-500">{u.allocation}% allocation</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

function ActivityIcon(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
    </svg>
  );
}
