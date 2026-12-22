'use client';

import { timeText } from '@/lib/date-text';
import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Users, Shield, Settings, Database, Server, Activity, AlertTriangle, CheckCircle, TrendingUp, HardDrive, Cpu, Network } from 'lucide-react';
import {
  ItAdminService,
  type ComplianceControlsDto,
  type ErrorStatsDto,
  type PlatformHealth,
  type SecurityAlertSummary,
  type ServerInstanceDto,
  type UserSessionStatsDto,
} from '@/services/it-admin.service';

interface RecentActivity {
  user: string;
  action: string;
  time: string;
  type: string;
}

function relativeTime(iso?: string): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.max(0, Date.now() - then);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min${mins === 1 ? '' : 's'} ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

function activityType(severity?: string, status?: string): string {
  const s = (severity || status || '').toLowerCase();
  if (s.includes('error') || s.includes('critical') || s.includes('fail')) return 'warning';
  if (s.includes('warn')) return 'warning';
  if (s.includes('success') || s.includes('ok')) return 'success';
  return 'info';
}

export default function ITAdminDashboard() {
  const router = useRouter();

  const stats = useDashboardStats();

  const quickActions = [
    { title: 'Create User', icon: Users, link: '/it-admin/users/create', color: 'bg-blue-500' },
    { title: 'Manage Roles', icon: Shield, link: '/it-admin/roles', color: 'bg-purple-500' },
    { title: 'System Settings', icon: Settings, link: '/it-admin/settings', color: 'bg-green-500' },
    { title: 'Database Backup', icon: Database, link: '/it-admin/backup', color: 'bg-orange-500' },
    { title: 'Server Status', icon: Server, link: '/it-admin/servers', color: 'bg-cyan-500' },
    { title: 'Audit Trail', icon: Activity, link: '/it-admin/audit', color: 'bg-indigo-500' }
  ];

  const [recentActivities, setRecentActivities] = useState<RecentActivity[]>([]);
  const [isLoadingActivities, setIsLoadingActivities] = useState(true);
  const [activitiesError, setActivitiesError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoadingActivities(true);
      setActivitiesError(null);
      try {
        const res = await ItAdminService.getAuditLogs({ limit: '5', page: '1' });
        const logs = Array.isArray(res?.data) ? res.data : [];
        {
          const mapped: RecentActivity[] = logs.map((log) => ({
            user: log.userName || log.userId || 'System',
            action:
              log.description ||
              [log.action, log.module].filter(Boolean).join(' - ') ||
              'Activity recorded',
            time: relativeTime(log.createdAt),
            type: activityType(log.severity, log.status),
          }));
          if (!cancelled) setRecentActivities(mapped);
        }
      } catch (err) {
        if (!cancelled) {
          setActivitiesError(
            err instanceof Error ? err.message : 'Failed to load recent activities',
          );
        }
      } finally {
        if (!cancelled) setIsLoadingActivities(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const [health, setHealth] = useState<PlatformHealth | null>(null);
  useEffect(() => {
    let cancelled = false;
    ItAdminService.getPlatformHealth().then((h) => {
      if (!cancelled) setHealth(h);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const CHECK_LABELS: Record<string, string> = { database: 'Database', redis: 'Redis (background jobs)' };
  const formatUptime = (seconds: number) => {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    return d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
  };
  const systemHealth = health
    ? [
        {
          name: 'Application Server',
          status: health.reachable ? 'healthy' : 'critical',
          detail: health.uptimeSeconds != null ? `Up ${formatUptime(health.uptimeSeconds)}` : 'Not answering',
        },
        ...health.checks.map((c) => ({
          name: CHECK_LABELS[c.name] ?? c.name,
          status: c.up ? 'healthy' : 'critical',
          detail: c.detail ?? (c.up ? 'Responding' : 'Down'),
        })),
      ]
    : [];

  const getActivityIcon = (type: string) => {
    switch (type) {
      case 'success': return <CheckCircle className="w-4 h-4 text-green-600" />;
      case 'warning': return <AlertTriangle className="w-4 h-4 text-yellow-600" />;
      case 'info': return <Activity className="w-4 h-4 text-blue-600" />;
      default: return <Activity className="w-4 h-4 text-gray-600" />;
    }
  };

  const getHealthColor = (status: string) => {
    switch (status) {
      case 'healthy': return 'bg-green-100 text-green-700 border-green-200';
      case 'warning': return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      case 'critical': return 'bg-red-100 text-red-700 border-red-200';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 px-3 py-2">
      <div className="mb-3">
        <h1 className="text-3xl font-bold text-gray-900">IT Administration</h1>
        <p className="text-sm text-gray-500 mt-1">System overview and management dashboard</p>
      </div>

      {/* System Overview Stats: each figure links to the screen it comes from */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2 mb-3">
        <StatTile icon={Users} label="Users" value={stats.users?.total} href="/it-admin/users" onGo={router.push} />
        <StatTile icon={CheckCircle} label="Active users" value={stats.users?.active} href="/it-admin/users/active" onGo={router.push} />
        <StatTile icon={Network} label="Signed in now" value={stats.sessions?.activeSessions} href="/it-admin/security/sessions" onGo={router.push} />
        <StatTile
          icon={Server}
          label="Servers online"
          value={stats.servers ? `${(stats.servers ?? []).filter((x) => x.online).length}/${(stats.servers ?? []).length}` : undefined}
          href="/it-admin/servers"
          onGo={router.push}
        />
        <StatTile icon={AlertTriangle} label="Open security alerts" value={stats.alerts?.open} href="/it-admin/security/alerts" onGo={router.push} />
        <StatTile icon={Activity} label="Open errors" value={stats.errors?.open} href="/it-admin/monitoring/errors" onGo={router.push} />
        <StatTile
          icon={Shield}
          label="Compliance score"
          value={stats.compliance ? `${stats.compliance.score}%` : undefined}
          href="/it-admin/audit/compliance"
          onGo={router.push}
        />
      </div>

      {/* Resource usage of this server, from its latest telemetry sample */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-2 mb-3">
        <UsageCard icon={HardDrive} label="Disk" pct={stats.current?.latest?.diskPct} />
        <UsageCard icon={Cpu} label="CPU" pct={stats.current?.latest?.cpuPct} />
        <UsageCard icon={Activity} label="Memory" pct={stats.current?.latest?.memPct} />
        <div className="bg-white rounded-xl border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-gray-700" />
              <h3 className="font-semibold text-gray-900">Response time (p95)</h3>
            </div>
            <span className="text-2xl font-bold text-gray-900">
              {stats.current?.latest?.p95Ms != null ? `${Math.round(stats.current.latest.p95Ms)} ms` : '—'}
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {stats.current
              ? `${stats.current.latest?.requests ?? 0} requests in the last sample on ${stats.current.hostname}`
              : 'No telemetry sample yet'}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 mb-3">
        {/* Quick Actions */}
        <div className="bg-white rounded-xl border border-gray-200 p-3">
          <h2 className="text-lg font-bold text-gray-900 mb-2">Quick Actions</h2>
          <div className="grid grid-cols-2 gap-3">
            {quickActions.map((action, idx) => (
              <button
                key={idx}
                onClick={() => router.push(action.link)}
                className="flex flex-col items-center justify-center gap-2 p-3 rounded-lg border-2 border-gray-200 hover:border-blue-500 hover:bg-blue-50 transition-all"
              >
                <div className={`${action.color} p-3 rounded-lg`}>
                  <action.icon className="w-6 h-6 text-white" />
                </div>
                <span className="text-xs font-medium text-gray-700 text-center">{action.title}</span>
              </button>
            ))}
          </div>
        </div>

        {/* System Health */}
        <div className="bg-white rounded-xl border border-gray-200 p-3">
          <h2 className="text-lg font-bold text-gray-900 mb-2">System Health</h2>
          {!health && <p className="text-xs text-gray-400 mb-2">Checking...</p>}
          {health && (
            <p className="text-xs text-gray-400 mb-2">
              Checked {timeText(health.checkedAt)}
            </p>
          )}
          <div className="space-y-3">
            {systemHealth.map((system, idx) => (
              <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div className="flex-1">
                  <p className="text-sm font-semibold text-gray-900">{system.name}</p>
                  <p className="text-xs text-gray-500 mt-0.5">{system.detail}</p>
                </div>
                <div className="text-right">
                  <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium border ${getHealthColor(system.status)}`}>
                    {system.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Activities */}
        <div className="bg-white rounded-xl border border-gray-200 p-3">
          <h2 className="text-lg font-bold text-gray-900 mb-2">Recent Activities</h2>
          {isLoadingActivities && (
            <p className="text-xs text-gray-400 mb-2">Loading activities...</p>
          )}
          {activitiesError && (
            <p className="text-xs text-red-500 mb-2">{activitiesError}</p>
          )}
          {!isLoadingActivities && !activitiesError && recentActivities.length === 0 && (
            <p className="text-sm text-gray-500">No activity recorded yet.</p>
          )}
          <div className="space-y-3">
            {recentActivities.map((activity, idx) => (
              <div key={idx} className="flex items-start gap-3 p-3 bg-gray-50 rounded-lg">
                <div className="mt-0.5">
                  {getActivityIcon(activity.type)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{activity.user}</p>
                  <p className="text-xs text-gray-600 mt-0.5">{activity.action}</p>
                  <p className="text-xs text-gray-400 mt-1">{activity.time}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* User Management Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="bg-white rounded-xl border border-gray-200 p-3">
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-lg font-bold text-gray-900">User Management</h2>
            <button
              onClick={() => router.push('/it-admin/users/create')}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
            >
              Create User
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => router.push('/it-admin/users/active')}
              className="p-4 border-2 border-gray-200 rounded-lg hover:border-green-500 hover:bg-green-50 transition-all text-left"
            >
              <p className="text-3xl font-bold text-green-600 mb-1">{show(stats.users?.active)}</p>
              <p className="text-sm text-gray-600">Active Users</p>
            </button>
            <button
              onClick={() => router.push('/it-admin/users/inactive')}
              className="p-4 border-2 border-gray-200 rounded-lg hover:border-red-500 hover:bg-red-50 transition-all text-left"
            >
              <p className="text-3xl font-bold text-red-600 mb-1">{show(stats.users?.inactive)}</p>
              <p className="text-sm text-gray-600">Inactive Users</p>
            </button>
            <button
              onClick={() => router.push('/it-admin/users')}
              className="p-4 border-2 border-gray-200 rounded-lg hover:border-purple-500 hover:bg-purple-50 transition-all text-left"
            >
              <p className="text-3xl font-bold text-purple-600 mb-1">{show(stats.users?.pending)}</p>
              <p className="text-sm text-gray-600">Pending activation</p>
            </button>
            <button
              onClick={() => router.push('/it-admin/users/bulk')}
              className="p-4 border-2 border-gray-200 rounded-lg hover:border-blue-500 hover:bg-blue-50 transition-all text-left"
            >
              <p className="text-sm font-medium text-blue-600 mb-1">Bulk Operations</p>
              <p className="text-xs text-gray-600">Import/Export Users</p>
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-3">
          <h2 className="text-lg font-bold text-gray-900 mb-2">Last 24 hours</h2>
          <div className="space-y-2">
            <SummaryRow label="New security alerts" value={stats.alerts?.last24h} icon={AlertTriangle} />
            <SummaryRow label="New errors" value={stats.errors?.new24h} icon={Activity} />
            <SummaryRow label="Error occurrences" value={stats.errors?.occurrences24h} icon={Activity} />
          </div>
        </div>
      </div>
    </div>
  );
}

type Icon = typeof Users;

interface DashboardStats {
  users?: { total: number; active: number; inactive: number; pending: number };
  sessions?: UserSessionStatsDto;
  servers?: ServerInstanceDto[];
  current?: ServerInstanceDto;
  alerts?: SecurityAlertSummary;
  errors?: ErrorStatsDto;
  compliance?: ComplianceControlsDto;
}

/** Each figure loads on its own; one the signed-in role can't read stays "—". */
function useDashboardStats(): DashboardStats {
  const [stats, setStats] = useState<DashboardStats>({});
  useEffect(() => {
    let cancelled = false;
    const put = (patch: DashboardStats) => {
      if (!cancelled) setStats((s) => ({ ...s, ...patch }));
    };
    const ignore = () => undefined;
    ItAdminService.getUsers()
      .then((list) => {
        const rows = Array.isArray(list) ? list : [];
        const active = rows.filter((u) => u.status === 'Active').length;
        const pending = rows.filter((u) => u.status === 'Pending Activation').length;
        put({ users: { total: rows.length, active, pending, inactive: rows.length - active - pending } });
      })
      .catch(ignore);
    ItAdminService.getSessionStats().then((sessions) => put({ sessions })).catch(ignore);
    ItAdminService.getServerInstances()
      .then((servers) => put({ servers, current: servers.find((x) => x.current) ?? servers.find((x) => x.online) }))
      .catch(ignore);
    ItAdminService.getSecurityAlertSummary().then((alerts) => put({ alerts })).catch(ignore);
    ItAdminService.getErrorStats().then((errors) => put({ errors })).catch(ignore);
    ItAdminService.getComplianceControls().then((compliance) => put({ compliance })).catch(ignore);
    return () => {
      cancelled = true;
    };
  }, []);
  return stats;
}

function show(v: number | string | null | undefined): string {
  return v == null ? '—' : String(v);
}

function StatTile({
  icon: I,
  label,
  value,
  href,
  onGo,
}: {
  icon: Icon;
  label: string;
  value: number | string | undefined;
  href: string;
  onGo: (href: string) => void;
}) {
  return (
    <button
      onClick={() => onGo(href)}
      className="bg-white border border-gray-200 rounded-xl p-3 text-left hover:border-blue-400 hover:bg-blue-50 transition-all"
    >
      <div className="flex items-center justify-between mb-2">
        <I className="w-6 h-6 text-gray-500" />
        <span className="text-3xl font-bold text-gray-900">{show(value)}</span>
      </div>
      <p className="text-sm font-medium text-gray-700">{label}</p>
    </button>
  );
}

function UsageCard({ icon: I, label, pct }: { icon: Icon; label: string; pct: number | null | undefined }) {
  const v = pct == null ? null : Math.max(0, Math.min(100, Math.round(pct)));
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-3">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <I className="w-5 h-5 text-gray-700" />
          <h3 className="font-semibold text-gray-900">{label}</h3>
        </div>
        <span className="text-2xl font-bold text-gray-900">{v == null ? '—' : `${v}%`}</span>
      </div>
      <div className="w-full bg-gray-200 rounded-full h-3">
        <div className="bg-blue-600 h-3 rounded-full" style={{ width: `${v ?? 0}%` }} />
      </div>
      <p className="text-xs text-gray-500 mt-2">{v == null ? 'Not measured on this server' : 'Latest sample, this server'}</p>
    </div>
  );
}

function SummaryRow({ label, value, icon: I }: { label: string; value: number | undefined; icon: Icon }) {
  return (
    <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
      <div>
        <p className="text-sm text-gray-600">{label}</p>
        <p className="text-2xl font-bold text-gray-900">{show(value)}</p>
      </div>
      <I className="w-8 h-8 text-gray-500" />
    </div>
  );
}
