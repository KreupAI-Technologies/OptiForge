'use client';

import { dateText, dateTimeText } from '@/lib/date-text';
import { useNames } from '@/lib/names';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { Activity, Phone, Mail, Calendar, CheckCircle2, FileText, Clock, TrendingUp, Target, Bell } from 'lucide-react';
import { crmService, asArray, type CrmActivityRecord } from '@/services/crm.service';
import CrmDataState from './CrmDataState';
import { ActivityRecordDialog, type ActivityKind, type ActivityRecordInput } from './ActivityRecordDialog';
import { lookup } from '@/lib/lookup';

export interface Activity {
  id: string;
  type: 'call' | 'email' | 'meeting' | 'task' | 'note';
  subject: string;
  description: string;
  relatedTo: string;
  relatedType: 'lead' | 'contact' | 'account' | 'opportunity';
  assignedTo: string;
  dueDate: string;
  status: 'completed' | 'pending' | 'overdue';
  duration?: number;
  outcome?: string;
  emailOpened?: boolean;
  timestamp: string;
}

/** Statuses that mean the activity has happened (see ACTIVITY_STATUSES). */
const DONE = new Set(['completed', 'sent', 'delivered', 'opened', 'clicked']);

const activityIcons = {
  call: Phone,
  email: Mail,
  meeting: Calendar,
  task: CheckCircle2,
  note: FileText
};

const activityColors = {
  call: 'bg-blue-100 text-blue-700 border-blue-300',
  email: 'bg-purple-100 text-purple-700 border-purple-300',
  meeting: 'bg-green-100 text-green-700 border-green-300',
  task: 'bg-orange-100 text-orange-700 border-orange-300',
  note: 'bg-gray-100 text-gray-700 border-gray-300'
};

const statusColors = {
  completed: 'bg-green-100 text-green-700',
  pending: 'bg-yellow-100 text-yellow-700',
  overdue: 'bg-red-100 text-red-700'
};

export default function ActivityManagementTracking() {
  const nameOf = useNames('crm');
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [realTimeUpdate, setRealTimeUpdate] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [newActivity, setNewActivity] = useState<ActivityKind | null>(null);

  const saveActivity = async (data: ActivityRecordInput) => {
    await crmService.activityRecords.create({
      ...data,
      completedAt: DONE.has(data.status ?? '') ? new Date().toISOString() : null,
    });
    setNewActivity(null);
    setReloadKey((k) => k + 1);
  };

  useEffect(() => {
    const interval = setInterval(() => {
      setRealTimeUpdate(prev => prev + 1);
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const rows = asArray<CrmActivityRecord>(await crmService.activityRecords.getAll());
        const now = Date.now();
        const mapped: Activity[] = rows.map((a) => {
          const due = a.dueDate ?? a.scheduledAt ?? '';
          const done = !!a.completedAt || DONE.has(a.status);
          const relatedType: Activity['relatedType'] =
            a.relatedType === 'lead' || a.relatedType === 'contact' || a.relatedType === 'opportunity'
              ? a.relatedType
              : 'account';
          return {
            id: String(a.id ?? ''),
            type: (a.type ?? 'note') as Activity['type'],
            subject: a.subject ?? '',
            description: a.description ?? '',
            relatedTo: a.relatedTo ?? a.contactName ?? '',
            relatedType,
            assignedTo: a.assignedTo ?? '',
            dueDate: due,
            status: done ? 'completed' : due && new Date(due).getTime() < now ? 'overdue' : 'pending',
            duration: a.durationMinutes ?? undefined,
            outcome: a.outcome ?? undefined,
            emailOpened: a.type === 'email' ? ['opened', 'clicked'].includes(a.status) : undefined,
            timestamp: a.createdAt ?? a.updatedAt ?? '',
          };
        });
        if (mounted) { setActivities(mapped); setError(null); }
      } catch (e) {
        if (mounted) { setActivities([]); setError(e instanceof Error ? e.message : 'Failed to load activities'); }
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [reloadKey]);

  const filteredActivities = activities.filter(activity => {
    if (filterType !== 'all' && activity.type !== filterType) return false;
    if (filterStatus !== 'all' && activity.status !== filterStatus) return false;
    return true;
  });

  const stats = {
    totalActivities: activities.length,
    completedToday: activities.filter(a => a.status === 'completed' && a.timestamp.slice(0, 10) === new Date().toISOString().slice(0, 10)).length,
    pendingTasks: activities.filter(a => a.status === 'pending').length,
    overdueTasks: activities.filter(a => a.status === 'overdue').length,
    callsMade: activities.filter(a => a.type === 'call').length,
    emailsSent: activities.filter(a => a.type === 'email').length,
    emailOpenRate: activities.filter(a => a.type === 'email' && a.emailOpened).length / Math.max(activities.filter(a => a.type === 'email').length, 1) * 100
  };

  return (
    <div className="space-y-2">
      {/* Header */}
      <div>
        <h1 className="text-xl font-semibold text-gray-900">
          Activity Management & Tracking
        </h1>
        <p className="text-gray-600 mt-1">Email tracking, call logging, meeting scheduling with activity timeline</p>
      </div>

      <CrmDataState
        loading={loading}
        error={error}
        empty={!loading && !error && activities.length === 0}
        loadingText="Loading activities…"
        emptyText="No activities found."
      />

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-7 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Activities</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalActivities}</p>
            </div>
            <Activity className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Completed Today</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.completedToday}</p>
            </div>
            <CheckCircle2 className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Pending</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.pendingTasks}</p>
            </div>
            <Clock className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Overdue</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.overdueTasks}</p>
            </div>
            <Bell className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Calls Made</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.callsMade}</p>
            </div>
            <Phone className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Emails Sent</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{stats.emailsSent}</p>
            </div>
            <Mail className="h-4 w-4 text-gray-400" />
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Email Open Rate</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{Number(stats.emailOpenRate ?? 0).toFixed(0)}%</p>
            </div>
            <TrendingUp className="h-4 w-4 text-gray-400" />
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <div className="flex items-center space-x-3">
          <Button onClick={() => setNewActivity('call')}>
            <Phone />
            <span>Log Call</span>
          </Button>
          <Button onClick={() => setNewActivity('email')}>
            <Mail />
            <span>Log Email</span>
          </Button>
          <Button onClick={() => setNewActivity('meeting')}>
            <Calendar />
            <span>Schedule Meeting</span>
          </Button>
          <Button onClick={() => setNewActivity('task')}>
            <CheckCircle2 />
            <span>Create Task</span>
          </Button>
          <Button variant="outline" onClick={() => setNewActivity('note')}>
            <FileText />
            <span>Add Note</span>
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <div className="flex items-center space-x-3">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Types</option>
            <option value="call">Calls</option>
            <option value="email">Emails</option>
            <option value="meeting">Meetings</option>
            <option value="task">Tasks</option>
            <option value="note">Notes</option>
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="completed">Completed</option>
            <option value="pending">Pending</option>
            <option value="overdue">Overdue</option>
          </select>
          <div className="flex-1"></div>
          <span className="text-sm text-gray-600">{filteredActivities.length} activities</span>
        </div>
      </div>

      {/* Activity Timeline */}
      <div className="bg-white rounded-lg border border-gray-200 p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
          Activity Timeline
        </h3>

        <div className="space-y-2">
          {filteredActivities.map((activity, index) => {
            const ActivityIcon = activityIcons[activity.type] ?? FileText;
            const isLast = index === filteredActivities.length - 1;

            return (
              <div key={activity.id} className="relative">
                {/* Timeline connector */}
                {!isLast && (
                  <div className="absolute left-5 top-12 bottom-0 w-0.5 bg-gray-300"></div>
                )}

                <div className="flex items-start space-x-3">
                  {/* Activity Icon */}
                  <div className="flex-shrink-0 text-gray-400">
                    <ActivityIcon className="h-4 w-4" />
                  </div>

                  {/* Activity Content */}
                  <div className="flex-1 bg-gray-50 rounded-lg p-3 border border-gray-200">
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1">
                        <div className="flex items-center space-x-3 mb-1">
                          <h4 className="text-sm font-semibold text-gray-900">{activity.subject}</h4>
                          <span className={`px-1.5 py-0.5 text-xs font-semibold rounded capitalize ${statusColors[activity.status]}`}>
                            {activity.status}
                          </span>
                          {activity.emailOpened && (
                            <span className="px-1.5 py-0.5 text-xs font-semibold rounded bg-green-100 text-green-700">
                              Email Opened
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-700 mb-2">{activity.description}</p>
                        <div className="flex items-center space-x-3 text-xs text-gray-500">
                          <span>{activity.assignedTo}</span>
                          <span>{nameOf(activity.relatedTo)}</span>
                          <span>{dateText(activity.dueDate)}</span>
                          <span>{dateTimeText(activity.timestamp)}</span>
                        </div>
                        {activity.duration && (
                          <div className="mt-2 flex items-center space-x-1 text-xs text-gray-600">
                            <Clock className="h-3 w-3" />
                            <span>Duration: {activity.duration} minutes</span>
                          </div>
                        )}
                        {activity.outcome && (
                          <div className="mt-2 flex items-center space-x-1 text-xs text-green-700 bg-green-50 px-2 py-1 rounded inline-block">
                            <Target className="h-3 w-3" />
                            <span>Outcome: {activity.outcome}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sales Activity Reports */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
            Activity by Team Member
          </h3>
          <div className="space-y-2">
            {Array.from(new Set(activities.map((a) => a.assignedTo || 'Unassigned'))).sort().length === 0 && (
              <p className="text-sm text-gray-500">No activities yet.</p>
            )}
            {Array.from(new Set(activities.map((a) => a.assignedTo || 'Unassigned'))).sort().map((member) => {
              const memberActivities = activities.filter(a => (a.assignedTo || 'Unassigned') === member).length;
              return (
                <div key={member} className="flex items-center justify-between">
                  <span className="text-sm font-medium text-gray-700">{member}</span>
                  <div className="flex items-center space-x-3">
                    <div className="w-32 bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-blue-500 h-2 rounded-full"
                        style={{ width: `${activities.length ? (memberActivities / activities.length) * 100 : 0}%` }}
                      ></div>
                    </div>
                    <span className="text-sm font-semibold text-gray-900 w-8 text-right">{memberActivities}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-3">
          <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center">
            Activity Type Breakdown
          </h3>
          <div className="space-y-2">
            {['call', 'email', 'meeting', 'task', 'note'].map((type) => {
              const typeActivities = activities.filter(a => a.type === type).length;
              return (
                <div key={type} className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <div className={`h-3 w-3 rounded-full ${lookup(activityColors, type).split(' ')[0]}`}></div>
                    <span className="text-sm font-medium text-gray-700 capitalize">{type}s</span>
                  </div>
                  <div className="flex items-center space-x-3">
                    <div className="w-32 bg-gray-200 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${lookup(activityColors, type).split(' ')[0].replace('bg-', 'bg-').replace('-100', '-500')}`}
                        style={{ width: `${activities.length ? (typeActivities / activities.length) * 100 : 0}%` }}
                      ></div>
                    </div>
                    <span className="text-sm font-semibold text-gray-900 w-8 text-right">{typeActivities}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {newActivity && (
        <ActivityRecordDialog
          mode="create"
          type={newActivity}
          onClose={() => setNewActivity(null)}
          onSave={saveActivity}
        />
      )}
    </div>
  );
}
