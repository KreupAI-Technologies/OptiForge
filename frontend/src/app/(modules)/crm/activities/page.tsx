'use client';

import { useNames } from '@/lib/names';
import { dateTimeText, percentText } from '@/lib/date-text';
import { useState, useEffect, useMemo } from 'react';
import { Activity, CheckSquare, Phone, Mail, Users, Clock, Target, AlertCircle, CheckCircle, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { crmService } from '@/services/crm.service';
import { teamActivity } from '@/components/crm/team-activity';
import { inNamedPeriod } from '@/lib/periods';

interface ActivityStats {
  type: string;
  count: number;
  completed: number;
  pending: number;
  overdue: number;
  icon: any;
  color: string;
  href: string;
}

interface RecentActivity {
  id: string;
  type: 'task' | 'meeting' | 'call' | 'email';
  title: string;
  description: string;
  assignedTo: string;
  relatedTo: string;
  status: 'completed' | 'pending' | 'overdue' | 'scheduled';
  priority: 'high' | 'medium' | 'low';
  dueDate: string;
  completedDate?: string;
  duration?: number;
}

interface TeamMember {
  id: string;
  name: string;
  avatar: string;
  role: string;
  tasksCompleted: number;
  tasksTotal: number;
  meetingsToday: number;
  callsToday: number;
  emailsSent: number;
  productivityScore: number;
}

// Presentation config per activity type; counts are derived from live activities.
const activityStatConfig: Array<{ type: string; key: RecentActivity['type']; icon: any; color: string; href: string }> = [
  { type: 'Tasks', key: 'task', icon: CheckSquare, color: 'blue', href: '/crm/activities/tasks' },
  { type: 'Meetings', key: 'meeting', icon: Users, color: 'purple', href: '/crm/activities/meetings' },
  { type: 'Calls', key: 'call', icon: Phone, color: 'green', href: '/crm/activities/calls' },
  { type: 'Emails', key: 'email', icon: Mail, color: 'orange', href: '/crm/activities/emails' },
];

export default function ActivitiesPage() {
  const nameOf = useNames('crm');
  const [allActivities, setActivities] = useState<RecentActivity[]>([]);
  const [timeFilter, setTimeFilter] = useState<'all' | 'today' | 'week' | 'month'>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const normalizeType = (t: string): RecentActivity['type'] => {
      const v = (t ?? '').toLowerCase();
      if (v === 'meeting' || v === 'call' || v === 'email' || v === 'task') return v;
      return 'task';
    };

    const normalizePriority = (p: string): RecentActivity['priority'] => {
      const v = (p ?? '').toLowerCase();
      if (v === 'high' || v === 'medium' || v === 'low') return v;
      return 'medium';
    };

    const normalizeStatus = (s: string, completedDate?: string): RecentActivity['status'] => {
      if (completedDate) return 'completed';
      const v = (s ?? '').toLowerCase();
      if (v === 'completed' || v === 'pending' || v === 'overdue' || v === 'scheduled') return v;
      return 'pending';
    };

    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const raw = await crmService.activityRecords.getAll();
        const list = Array.isArray(raw) ? raw : [];
        const mapped: RecentActivity[] = list.map((a) => ({
          id: String(a?.id ?? ''),
          type: normalizeType(a?.type),
          title: a?.subject ?? '',
          description: a?.description ?? '',
          assignedTo: a?.assignedTo ?? '',
          relatedTo: a?.relatedTo ?? a?.contactName ?? '',
          status: normalizeStatus(a?.status, a?.completedAt ?? undefined),
          priority: normalizePriority(a?.priority),
          dueDate: a?.dueDate ?? a?.scheduledAt ?? a?.createdAt ?? '',
          completedDate: a?.completedAt ?? undefined,
          duration: a?.durationMinutes ?? undefined,
        }));
        if (!cancelled) setActivities(mapped);
      } catch (err) {
        if (!cancelled) setLoadError('Failed to load activities. Please try again.');
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const activities = allActivities.filter((a) => inNamedPeriod(a.completedDate ?? a.dueDate, timeFilter));
  // Counted from the activities shown, per assignee.
  const teamMembers: TeamMember[] = teamActivity(activities);

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'task':
        return CheckSquare;
      case 'meeting':
        return Users;
      case 'call':
        return Phone;
      case 'email':
        return Mail;
      default:
        return Activity;
    }
  };

  const getActivityColor = (type: string) => {
    switch (type) {
      case 'task':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'meeting':
        return 'bg-purple-100 text-purple-700 border-purple-200';
      case 'call':
        return 'bg-green-100 text-green-700 border-green-200';
      case 'email':
        return 'bg-orange-100 text-orange-700 border-orange-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed':
        return 'bg-green-100 text-green-700 border-green-200';
      case 'pending':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'overdue':
        return 'bg-red-100 text-red-700 border-red-200';
      case 'scheduled':
        return 'bg-blue-100 text-blue-700 border-blue-200';
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'text-red-600';
      case 'medium':
        return 'text-yellow-600';
      case 'low':
        return 'text-green-600';
      default:
        return 'text-gray-600';
    }
  };

  const getProductivityColor = (score: number) => {
    if (score >= 90) return 'text-green-600';
    if (score >= 80) return 'text-blue-600';
    if (score >= 70) return 'text-yellow-600';
    return 'text-orange-600';
  };

  const activityStats: ActivityStats[] = useMemo(
    () =>
      activityStatConfig.map((cfg) => {
        const ofType = activities.filter((a) => a.type === cfg.key);
        return {
          type: cfg.type,
          count: ofType.length,
          completed: ofType.filter((a) => a.status === 'completed').length,
          pending: ofType.filter((a) => a.status === 'pending' || a.status === 'scheduled').length,
          overdue: ofType.filter((a) => a.status === 'overdue').length,
          icon: cfg.icon,
          color: cfg.color,
          href: cfg.href,
        };
      }),
    [activities]
  );

  const totalCount = activityStats.reduce((sum, stat) => sum + (Number(stat.count) || 0), 0);
  const totalStats = {
    totalActivities: totalCount,
    totalCompleted: activityStats.reduce((sum, stat) => sum + (Number(stat.completed) || 0), 0),
    totalPending: activityStats.reduce((sum, stat) => sum + (Number(stat.pending) || 0), 0),
    totalOverdue: activityStats.reduce((sum, stat) => sum + (Number(stat.overdue) || 0), 0),
    completionRate: totalCount > 0 ? (activityStats.reduce((sum, stat) => sum + (Number(stat.completed) || 0), 0) / totalCount) * 100 : 0,
  };

  return (
    <div className="p-3">
      {isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />
          Loading…
        </div>
      )}
      {loadError && !isLoading && (
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {loadError}
        </div>
      )}
      <div className="mb-2">
        <div className="flex justify-between items-center mb-2">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Activities Overview</h1>
            <p className="text-gray-600 mt-1">Track and manage all CRM activities</p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setTimeFilter('all')}
              className={`px-4 py-2 rounded-lg ${timeFilter === 'all' ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-700'}`}
            >
              All
            </button>
            <button
              onClick={() => setTimeFilter('today')}
              className={`px-4 py-2 rounded-lg ${timeFilter === 'today' ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-700'}`}
            >
              Today
            </button>
            <button
              onClick={() => setTimeFilter('week')}
              className={`px-4 py-2 rounded-lg ${timeFilter === 'week' ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-700'}`}
            >
              This Week
            </button>
            <button
              onClick={() => setTimeFilter('month')}
              className={`px-4 py-2 rounded-lg ${timeFilter === 'month' ? 'bg-blue-600 text-white' : 'bg-white border border-gray-300 text-gray-700'}`}
            >
              This Month
            </button>
          </div>
        </div>

        {/* Overall Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-5 gap-2 mb-2">
          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <Activity className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">{totalStats.totalActivities}</div>
            <div className="text-gray-600">Total Activities</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <CheckCircle className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">{totalStats.totalCompleted}</div>
            <div className="text-gray-600">Completed</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <Clock className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">{totalStats.totalPending}</div>
            <div className="text-gray-600">Pending</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <AlertCircle className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">{totalStats.totalOverdue}</div>
            <div className="text-gray-600">Overdue</div>
          </div>

          <div className="rounded-lg p-3 border border-gray-200 bg-white">
            <div className="flex items-center justify-between mb-2">
              <Target className="w-5 h-5" />
            </div>
            <div className="text-xl font-semibold mb-1">{Number(totalStats.completionRate ?? 0).toFixed(1)}%</div>
            <div className="text-gray-600">Completion Rate</div>
          </div>
        </div>

        {/* Activity Type Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
          {activityStats.map((stat) => {
            const Icon = stat.icon;
            return (
              <Link key={stat.type} href={stat.href}>
                <div className="bg-white rounded-lg border border-gray-200 p-3 cursor-pointer">
                  <div className="flex items-center justify-between mb-2">
                    <div className={`p-3 rounded-lg ${getActivityColor((stat.type ?? '').toLowerCase())}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <ArrowRight className="w-4 h-4 text-gray-400" />
                  </div>

                  <h3 className="text-sm font-semibold text-gray-900 mb-2">{stat.type}</h3>

                  <div className="space-y-2">
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-gray-600">Total</span>
                      <span className="text-base font-semibold text-gray-900">{stat.count}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-green-600">Completed</span>
                      <span className="text-base font-semibold text-green-600">{stat.completed}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-yellow-600">Pending</span>
                      <span className="text-base font-semibold text-yellow-600">{stat.pending}</span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-red-600">Overdue</span>
                      <span className="text-base font-semibold text-red-600">{stat.overdue}</span>
                    </div>
                  </div>

                  <div className="mt-3 pt-3 border-t border-gray-100">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs text-gray-600">Completion Rate</span>
                      <span className="text-xs font-semibold text-gray-900">
                        {stat.count > 0 ? percentText(stat.completed, stat.count, 0) : 0}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-green-600 h-2 rounded-full"
                        style={{ width: `${stat.count > 0 ? (stat.completed / stat.count) * 100 : 0}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
        {/* Recent Activities */}
        <div className="lg:col-span-2">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="flex justify-between items-center mb-2">
              <h2 className="text-base font-semibold text-gray-900">Recent Activities</h2>
              <Link href="/crm/activities/calendar" className="text-blue-600 hover:text-blue-700 text-sm font-medium">
                View Calendar
              </Link>
            </div>

            <div className="space-y-2">
              {!isLoading && !loadError && activities.length === 0 && (
                <div className="py-6 text-center text-gray-500 text-sm">No activities found.</div>
              )}
              {activities.map((activity) => {
                const Icon = getActivityIcon(activity.type);
                return (
                  <div key={activity.id} className="border border-gray-200 rounded-lg p-3 hover:bg-gray-50 transition-colors">
                    <div className="flex items-start gap-2">
                      <div className="flex-shrink-0 text-gray-400">
                        <Icon className="h-4 w-4" />
                      </div>

                      <div className="flex-1">
                        <div className="flex items-start justify-between mb-2">
                          <div>
                            <h3 className="font-semibold text-gray-900 mb-1">{activity.title}</h3>
                            <p className="text-sm text-gray-600">{activity.description}</p>
                          </div>
                          <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusColor(activity.status)}`}>
                            {activity.status}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <span>{activity.assignedTo}</span>
                          <span>•</span>
                          <span>{nameOf(activity.relatedTo)}</span>
                          <span>•</span>
                          <span className={`font-medium ${getPriorityColor(activity.priority)}`}>
                            {(activity.priority ?? '').toUpperCase()} Priority
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-gray-500 mt-2">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Due: {dateTimeText(activity.dueDate)}
                          </span>
                          {activity.completedDate && (
                            <span className="flex items-center gap-1 text-green-600">
                              <CheckCircle className="w-3 h-3" />
                              Completed: {dateTimeText(activity.completedDate)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Team Performance */}
        <div className="lg:col-span-1">
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <h2 className="text-base font-semibold text-gray-900 mb-2">Team Performance</h2>

            <div className="space-y-2">
              {!isLoading && teamMembers.length === 0 && (
                <div className="py-6 text-center text-gray-500 text-sm">No team performance data available.</div>
              )}
              {teamMembers.map((member) => (
                <div key={member.id} className="border border-gray-200 rounded-lg p-3">
                  <div className="flex items-start gap-3 mb-2">
                    <div className="w-10 h-10 rounded-full flex items-center justify-center font-semibold bg-primary-100 text-primary-800">
                      {member.avatar}
                    </div>
                    <div className="flex-1">
                      <h3 className="font-semibold text-gray-900">{member.name}</h3>
                      {member.role && <p className="text-xs text-gray-600">{member.role}</p>}
                    </div>
                  </div>

                  <div className="space-y-2 mb-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-600">Tasks</span>
                      <span className="font-medium">{member.tasksCompleted}/{member.tasksTotal}</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-1.5">
                      <div
                        className="bg-blue-600 h-1.5 rounded-full"
                        style={{ width: `${(member.tasksCompleted / (member.tasksTotal || 1)) * 100}%` }}
                      ></div>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center mb-2">
                    <div className="bg-purple-50 rounded p-2">
                      <div className="text-xs text-purple-600 mb-1">Meetings</div>
                      <div className="text-base font-semibold text-purple-900">{member.meetingsToday}</div>
                    </div>
                    <div className="bg-green-50 rounded p-2">
                      <div className="text-xs text-green-600 mb-1">Calls</div>
                      <div className="text-base font-semibold text-green-900">{member.callsToday}</div>
                    </div>
                    <div className="bg-orange-50 rounded p-2">
                      <div className="text-xs text-orange-600 mb-1">Emails</div>
                      <div className="text-base font-semibold text-orange-900">{member.emailsSent}</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                    <span className="text-xs text-gray-600">Productivity Score</span>
                    <span className={`text-base font-semibold ${getProductivityColor(member.productivityScore)}`}>
                      {member.productivityScore}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
