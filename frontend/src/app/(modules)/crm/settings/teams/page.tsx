'use client';

import { dateText } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  Shield,
  TrendingUp,
  DollarSign,
  Target,
  Plus,
  Edit,
  Trash2,
  Search,
  Filter,
  Star,
  Award,
  BarChart3,
  Settings,
  Mail,
  Phone,
  Calendar,
  CheckCircle,
  Clock,
  AlertCircle,
  Eye,
  Crown,
  Zap,
  Activity,
  MapPin
} from 'lucide-react';
import { crmService } from '@/services/crm.service';
import { RecordFormDialog, type FieldDef } from '@/components/crm/RecordFormDialog';

const TEAM_FIELDS: FieldDef[] = [
  { key: 'name', label: 'Team name', required: true },
  { key: 'type', label: 'Type', type: 'select', required: true, options: [
    { value: 'sales', label: 'Sales' },
    { value: 'account_management', label: 'Account management' },
    { value: 'customer_success', label: 'Customer success' },
    { value: 'business_development', label: 'Business development' },
    { value: 'sales_ops', label: 'Sales ops' },
  ] },
  { key: 'manager', label: 'Manager' },
  { key: 'status', label: 'Status', type: 'select', required: true, options: ['active', 'inactive'] },
  { key: 'territories', label: 'Territories', type: 'tags', wide: true },
  { key: 'description', label: 'Description', type: 'textarea' },
];

const ROLE_OPTIONS = [
  { value: 'sales_rep', label: 'Sales rep' },
  { value: 'account_executive', label: 'Account executive' },
  { value: 'sdr', label: 'SDR' },
  { value: 'team_lead', label: 'Team lead' },
  { value: 'sales_manager', label: 'Sales manager' },
  { value: 'director', label: 'Director' },
  { value: 'vp_sales', label: 'VP sales' },
];

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0]?.toUpperCase())
    .join('');

interface TeamMember {
  id: string;
  name: string;
  email: string;
  phone: string;
  avatar: string;
  role: 'sales_rep' | 'sales_manager' | 'team_lead' | 'director' | 'vp_sales' | 'account_executive' | 'sdr';
  team: string;
  teamId: string;
  department: string;
  status: 'active' | 'inactive' | 'on_leave';
  location: string;
  timezone: string;
  hireDate: string;
  performance: {
    dealsWon: number;
    revenue: number;
    quota: number;
    quotaAttainment: number;
    activePipeline: number;
    pipelineValue: number;
    winRate: number;
    avgDealSize: number;
    salesCycle: number;
  };
  activities: {
    calls: number;
    emails: number;
    meetings: number;
    tasks: number;
  };
  metrics: {
    leadConversion: number;
    customerSatisfaction: number;
    responseTime: number; // hours
  };
  manager: string;
  directReports?: number;
  specializations: string[];
  certifications: string[];
  isTopPerformer: boolean;
  rank?: number;
}

interface Team {
  id: string;
  name: string;
  description: string;
  type: 'sales' | 'account_management' | 'customer_success' | 'business_development' | 'sales_ops';
  manager: string;
  members: number;
  status: 'active' | 'inactive';
  performance: {
    totalRevenue: number;
    totalQuota: number;
    quotaAttainment: number;
    activeDeals: number;
    wonDeals: number;
    avgWinRate: number;
  };
  territories: string[];
  createdAt: string;
}

export default function TeamsPage() {
  const [view, setView] = useState<'teams' | 'members'>('teams');
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [teams, setTeams] = useState<Team[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [teamDialog, setTeamDialog] = useState<{ mode: 'edit' | 'view'; team?: Team } | null>(null);
  const [memberDialog, setMemberDialog] = useState<{ mode: 'edit' | 'view'; member?: TeamMember } | null>(null);

  const saveTeam = async (values: Record<string, any>) => {
    if (teamDialog?.team) await crmService.salesTeams.update(teamDialog.team.id, values);
    else await crmService.salesTeams.create(values);
    setTeamDialog(null);
    setShowAddModal(false);
    setReloadKey((k) => k + 1);
  };

  const saveMember = async (values: Record<string, any>) => {
    const payload = { ...values, teamId: values.teamId || null };
    if (memberDialog?.member) await crmService.teamMembers.update(memberDialog.member.id, payload);
    else await crmService.teamMembers.create(payload);
    setMemberDialog(null);
    setShowAddModal(false);
    setReloadKey((k) => k + 1);
  };

  const removeMember = async (member: TeamMember) => {
    if (!window.confirm(`Remove ${member.name} from the sales teams?`)) return;
    setActionError(null);
    try {
      await crmService.teamMembers.delete(member.id);
      setReloadKey((k) => k + 1);
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Could not remove the member');
    }
  };

  const memberFields: FieldDef[] = [
    { key: 'name', label: 'Name', required: true },
    { key: 'email', label: 'Email (matches lead / activity owner)', type: 'email' },
    { key: 'phone', label: 'Phone' },
    { key: 'role', label: 'Role', type: 'select', required: true, options: ROLE_OPTIONS },
    { key: 'teamId', label: 'Team', type: 'select', options: [] as { value: string; label: string }[] },
    { key: 'status', label: 'Status', type: 'select', required: true, options: [
      { value: 'active', label: 'Active' },
      { value: 'on_leave', label: 'On leave' },
      { value: 'inactive', label: 'Inactive' },
    ] },
    { key: 'quota', label: 'Revenue quota', type: 'number', min: 0 },
    { key: 'hireDate', label: 'Hire date', type: 'date' },
    { key: 'manager', label: 'Manager' },
    { key: 'location', label: 'Location' },
    { key: 'timezone', label: 'Time zone' },
    { key: 'specializations', label: 'Specializations', type: 'tags' },
    { key: 'certifications', label: 'Certifications', type: 'tags' },
  ];

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [raw, memberRows, summaries] = await Promise.all([
          crmService.salesTeams.getAll() as Promise<any[]>,
          crmService.teamMembers.getAll(),
          crmService.teamMembers.teamSummaries(),
        ]);
        const mapped: Team[] = (Array.isArray(raw) ? raw : []).map((t: any) => ({
          id: String(t.id ?? ''),
          name: t.name ?? t.teamName ?? '',
          description: t.description ?? '',
          type: (t.type ?? 'sales') as Team['type'],
          manager: t.manager ?? t.managerName ?? '',
          members: Number(summaries?.[t.id]?.members ?? 0),
          status: (t.status ?? 'active') as Team['status'],
          // Computed from the members' leads (see crm/sales-team-members/team-summaries).
          performance: {
            totalRevenue: Number(summaries?.[t.id]?.totalRevenue ?? 0),
            totalQuota: Number(summaries?.[t.id]?.totalQuota ?? 0),
            quotaAttainment: Number(summaries?.[t.id]?.quotaAttainment ?? 0),
            activeDeals: Number(summaries?.[t.id]?.activeDeals ?? 0),
            wonDeals: Number(summaries?.[t.id]?.wonDeals ?? 0),
            avgWinRate: Number(summaries?.[t.id]?.avgWinRate ?? 0),
          },
          territories: Array.isArray(t.territories) ? (t.territories ?? []).map((x: any) => String(x)) : [],
          createdAt: t.createdAt ?? '',
        }));
        const teamName = new Map(mapped.map((t) => [t.id, t.name]));
        const ranked = [...(memberRows ?? [])]
          .filter((m: any) => Number(m.performance?.revenue) > 0)
          .sort((a: any, b: any) => Number(b.performance.revenue) - Number(a.performance.revenue))
          .slice(0, 3)
          .map((m: any) => m.id);
        const mappedMembers: TeamMember[] = (memberRows ?? []).map((m: any) => {
          const p = m.performance ?? {};
          const rank = ranked.indexOf(m.id) + 1;
          return {
            id: String(m.id),
            name: m.name ?? '',
            email: m.email ?? '',
            phone: m.phone ?? '',
            avatar: initials(m.name ?? ''),
            role: (m.role ?? 'sales_rep') as TeamMember['role'],
            team: teamName.get(m.teamId) ?? '',
            teamId: m.teamId ?? '',
            department: 'Sales',
            status: (m.status ?? 'active') as TeamMember['status'],
            location: m.location ?? '',
            timezone: m.timezone ?? '',
            hireDate: m.hireDate ?? m.createdAt ?? '',
            performance: {
              dealsWon: Number(p.dealsWon ?? 0),
              revenue: Number(p.revenue ?? 0),
              quota: Number(p.quota ?? m.quota ?? 0),
              quotaAttainment: Number(p.quotaAttainment ?? 0),
              activePipeline: Number(p.activePipeline ?? 0),
              pipelineValue: Number(p.pipelineValue ?? 0),
              winRate: Number(p.winRate ?? 0),
              avgDealSize: Number(p.avgDealSize ?? 0),
              salesCycle: Number(p.salesCycle ?? 0),
            },
            activities: {
              calls: Number(p.activities?.calls ?? 0),
              emails: Number(p.activities?.emails ?? 0),
              meetings: Number(p.activities?.meetings ?? 0),
              tasks: Number(p.activities?.tasks ?? 0),
            },
            metrics: { leadConversion: Number(p.leadConversion ?? 0), customerSatisfaction: 0, responseTime: 0 },
            manager: m.manager ?? '',
            specializations: Array.isArray(m.specializations) ? m.specializations : [],
            certifications: Array.isArray(m.certifications) ? m.certifications : [],
            isTopPerformer: rank > 0,
            rank: rank > 0 ? rank : undefined,
          };
        });
        if (!cancelled) {
          setTeams(mapped);
          setMembers(mappedMembers);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load teams');
          setTeams([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const filteredMembers = members.filter(member => {
    const matchesSearch = (member.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (member.email ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (member.team ?? '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRole = roleFilter === 'all' || member.role === roleFilter;
    const matchesStatus = statusFilter === 'all' || member.status === statusFilter;
    return matchesSearch && matchesRole && matchesStatus;
  });

  const stats = [
    {
      label: 'Total Teams',
      value: teams.length,
      subtitle: `${teams.filter(t => t.status === 'active').length} active`,
      icon: Users,
      color: 'from-blue-500 to-blue-600'
    },
    {
      label: 'Total Members',
      value: members.length,
      subtitle: `${members.filter(m => m.status === 'active').length} active`,
      icon: UserPlus,
      color: 'from-purple-500 to-purple-600'
    },
    {
      label: 'Team Revenue',
      value: '$' + (teams.reduce((sum, t) => sum + (Number(t.performance.totalRevenue) || 0), 0) / 1000000).toFixed(1) + 'M',
      subtitle: 'Total YTD',
      icon: DollarSign,
      color: 'from-green-500 to-green-600'
    },
    {
      label: 'Avg Quota Attainment',
      value: (teams.length ? Math.round(teams.reduce((sum, t) => sum + (Number(t.performance.quotaAttainment) || 0), 0) / (teams.length || 1)) : 0) + '%',
      subtitle: `${members.filter(m => m.performance.quotaAttainment >= 100).length} over quota`,
      icon: Target,
      color: 'from-orange-500 to-orange-600'
    }
  ];

  const getRoleColor = (role: string) => {
    switch (role) {
      case 'vp_sales':
      case 'director': return 'bg-purple-100 text-purple-700';
      case 'sales_manager':
      case 'team_lead': return 'bg-blue-100 text-blue-700';
      case 'account_executive': return 'bg-green-100 text-green-700';
      case 'sales_rep': return 'bg-gray-100 text-gray-700';
      case 'sdr': return 'bg-orange-100 text-orange-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-700';
      case 'inactive': return 'bg-gray-100 text-gray-700';
      case 'on_leave': return 'bg-yellow-100 text-yellow-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const getPerformanceBadge = (quotaAttainment: number) => {
    if (quotaAttainment >= 100) return { icon: Crown, color: 'text-yellow-500', label: 'Exceeds Quota' };
    if (quotaAttainment >= 80) return { icon: CheckCircle, color: 'text-green-500', label: 'On Track' };
    return { icon: AlertCircle, color: 'text-orange-500', label: 'Needs Attention' };
  };

  return (
    <div className="w-full h-full px-3 py-2  space-y-3">
      {isLoading && (<div className="mb-3 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading teams…</div>)}
      {loadError && !isLoading && (<div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{loadError}</div>)}
      {/* Header */}
      <div className="flex items-center justify-end">
        <div className="flex items-center gap-3">
          <div className="flex gap-2 bg-gray-100 p-1 rounded-lg">
            <button
              onClick={() => setView('teams')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                view === 'teams'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <Users className="w-4 h-4 inline mr-2" />
              Teams
            </button>
            <button
              onClick={() => setView('members')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                view === 'members'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <UserPlus className="w-4 h-4 inline mr-2" />
              Members
            </button>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-lg hover:from-blue-700 hover:to-blue-800 transition-all"
          >
            <Plus className="w-5 h-5" />
            {view === 'teams' ? 'Add Team' : 'Add Member'}
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {stats.map((stat, index) => {
          const Icon = stat.icon;
          return (
            <div key={index} className={`bg-gradient-to-br ${stat.color} rounded-xl p-3 text-white`}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-white/80 text-sm">{stat.label}</p>
                  <p className="text-3xl font-bold mt-1">{stat.value}</p>
                  <p className="text-white/70 text-xs mt-1">{stat.subtitle}</p>
                </div>
                <Icon className="w-12 h-12 text-white/30" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Teams View */}
      {view === 'teams' && (
        <div className="space-y-2">
          {teams.map((team) => {
            const quotaProgress = team.performance.quotaAttainment;

            return (
              <div key={team.id} className="bg-white rounded-lg border-2 border-gray-200 hover:border-blue-300 transition-all">
                <div className="p-6">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-start gap-2 flex-1">
                      <div className="p-3 bg-blue-50 rounded-xl">
                        <Users className="w-8 h-8 text-blue-600" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <h3 className="text-xl font-bold text-gray-900">{team.name}</h3>
                          <span className={`px-2 py-1 text-xs font-medium rounded ${getStatusColor(team.status)}`}>
                            {(team.status ?? '').toUpperCase()}
                          </span>
                        </div>
                        <p className="text-sm text-gray-600 mb-3">{team.description}</p>
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <div className="flex items-center gap-1">
                            <Shield className="w-4 h-4" />
                            <span>Manager: <strong className="text-gray-900">{team.manager}</strong></span>
                          </div>
                          <span>•</span>
                          <div className="flex items-center gap-1">
                            <Users className="w-4 h-4" />
                            <span><strong className="text-gray-900">{team.members}</strong> members</span>
                          </div>
                          <span>•</span>
                          <span>Territories: <strong className="text-gray-900">{(team.territories ?? []).join(', ')}</strong></span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button onClick={() => setTeamDialog({ mode: 'view', team })} title="View team" className="p-2 hover:bg-blue-50 rounded-lg transition-colors">
                        <Eye className="w-5 h-5 text-blue-600" />
                      </button>
                      <button onClick={() => setTeamDialog({ mode: 'edit', team })} title="Edit team" className="p-2 hover:bg-purple-50 rounded-lg transition-colors">
                        <Edit className="w-5 h-5 text-purple-600" />
                      </button>
                      <button
                        onClick={() => {
                          setSearchTerm(team.name);
                          setView('members');
                        }}
                        title="Team members"
                        className="p-2 hover:bg-gray-50 rounded-lg transition-colors"
                      >
                        <Users className="w-5 h-5 text-gray-600" />
                      </button>
                    </div>
                  </div>

                  {/* Team Performance */}
                  <div className="grid grid-cols-6 gap-2 mb-2">
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Revenue</p>
                      <p className="text-lg font-bold text-gray-900">
                        ${((Number(team.performance.totalRevenue) || 0) / 1000000).toFixed(1)}M
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Quota</p>
                      <p className="text-lg font-bold text-gray-900">
                        ${((Number(team.performance.totalQuota) || 0) / 1000000).toFixed(1)}M
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Attainment</p>
                      <p className={`text-lg font-bold ${
                        quotaProgress >= 100 ? 'text-green-600' : quotaProgress >= 80 ? 'text-blue-600' : 'text-orange-600'
                      }`}>
                        {quotaProgress.toFixed(1)}%
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Active Deals</p>
                      <p className="text-lg font-bold text-gray-900">{team.performance.activeDeals}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Won Deals</p>
                      <p className="text-lg font-bold text-gray-900">{team.performance.wonDeals}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-500 mb-1">Win Rate</p>
                      <p className="text-lg font-bold text-gray-900">{team.performance.avgWinRate}%</p>
                    </div>
                  </div>

                  {/* Quota Progress */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-gray-600">Quota Progress</span>
                      <span className={`text-xs font-bold ${
                        quotaProgress >= 100 ? 'text-green-600' : quotaProgress >= 80 ? 'text-blue-600' : 'text-orange-600'
                      }`}>
                        {quotaProgress.toFixed(1)}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full transition-all ${
                          quotaProgress >= 100
                            ? 'bg-gradient-to-r from-green-500 to-green-600'
                            : quotaProgress >= 80
                            ? 'bg-gradient-to-r from-blue-500 to-blue-600'
                            : 'bg-gradient-to-r from-orange-500 to-orange-600'
                        }`}
                        style={{ width: `${Math.min(quotaProgress, 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Members View */}
      {view === 'members' && (
        <>
          {/* Filters */}
          <div className="bg-white rounded-lg border border-gray-200 p-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Search className="w-4 h-4 inline mr-1" />
                  Search Members
                </label>
                <input
                  type="text"
                  placeholder="Search by name, email, or team..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  <Filter className="w-4 h-4 inline mr-1" />
                  Role
                </label>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="all">All Roles</option>
                  <option value="director">Director</option>
                  <option value="sales_manager">Sales Manager</option>
                  <option value="team_lead">Team Lead</option>
                  <option value="account_executive">Account Executive</option>
                  <option value="sales_rep">Sales Rep</option>
                  <option value="sdr">SDR</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Status</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="on_leave">On Leave</option>
                </select>
              </div>
            </div>
          </div>

          {/* Members Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {filteredMembers.map((member) => {
              const performanceBadge = getPerformanceBadge(member.performance.quotaAttainment);
              const PerformanceIcon = performanceBadge.icon;

              return (
                <div key={member.id} className="bg-white rounded-lg border-2 border-gray-200 hover:border-blue-300 transition-all">
                  <div className="p-6">
                    {/* Header */}
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-start gap-3 flex-1">
                        <div className="relative">
                          <div className="w-14 h-14 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white font-bold text-lg">
                            {member.avatar}
                          </div>
                          {member.isTopPerformer && (
                            <div className="absolute -top-1 -right-1 w-6 h-6 bg-yellow-400 rounded-full flex items-center justify-center">
                              {member.rank === 1 ? <Crown className="w-4 h-4 text-yellow-900" /> : <Star className="w-3 h-3 text-yellow-900" />}
                            </div>
                          )}
                        </div>
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <h3 className="text-lg font-bold text-gray-900">{member.name}</h3>
                            {member.isTopPerformer && member.rank && (
                              <span className="px-2 py-0.5 bg-yellow-100 text-yellow-700 text-xs font-medium rounded">
                                #{member.rank} Top Performer
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 mb-2">
                            <span className={`px-2 py-0.5 text-xs font-medium rounded ${getRoleColor(member.role)}`}>
                              {(member.role ?? '').replace('_', ' ').toUpperCase()}
                            </span>
                            <span className={`px-2 py-0.5 text-xs font-medium rounded ${getStatusColor(member.status)}`}>
                              {(member.status ?? '').replace('_', ' ').toUpperCase()}
                            </span>
                          </div>
                          <p className="text-sm text-gray-600">{member.team}</p>
                        </div>
                      </div>
                      <PerformanceIcon className={`w-6 h-6 ${performanceBadge.color}`} />
                    </div>

                    {/* Contact Info */}
                    <div className="space-y-1 mb-2 pb-4 border-b border-gray-200">
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <Mail className="w-4 h-4" />
                        <span>{member.email}</span>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <Phone className="w-4 h-4" />
                        <span>{member.phone}</span>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <MapPin className="w-4 h-4" />
                        <span>{member.location} ({member.timezone})</span>
                      </div>
                    </div>

                    {/* Performance Metrics */}
                    <div className="grid grid-cols-3 gap-3 mb-2">
                      <div>
                        <p className="text-xs text-gray-500">Revenue</p>
                        <p className="text-lg font-bold text-gray-900">
                          ${((Number(member.performance.revenue) || 0) / 1000000).toFixed(2)}M
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Quota %</p>
                        <p className={`text-lg font-bold ${
                          member.performance.quotaAttainment >= 100 ? 'text-green-600' : 'text-gray-900'
                        }`}>
                          {Number(member.performance.quotaAttainment ?? 0).toFixed(0)}%
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Win Rate</p>
                        <p className="text-lg font-bold text-gray-900">{member.performance.winRate}%</p>
                      </div>
                    </div>

                    {/* Quota Progress */}
                    <div className="mb-2">
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${
                            member.performance.quotaAttainment >= 100
                              ? 'bg-gradient-to-r from-green-500 to-green-600'
                              : 'bg-gradient-to-r from-blue-500 to-blue-600'
                          }`}
                          style={{ width: `${Math.min(member.performance.quotaAttainment, 100)}%` }}
                        />
                      </div>
                    </div>

                    {/* Activity Stats */}
                    <div className="grid grid-cols-4 gap-2 mb-2 pb-4 border-b border-gray-200">
                      <div className="text-center">
                        <p className="text-xs text-gray-500">Calls</p>
                        <p className="text-sm font-semibold text-gray-900">{member.activities.calls}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-gray-500">Emails</p>
                        <p className="text-sm font-semibold text-gray-900">{member.activities.emails}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-gray-500">Meetings</p>
                        <p className="text-sm font-semibold text-gray-900">{member.activities.meetings}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-xs text-gray-500">Tasks</p>
                        <p className="text-sm font-semibold text-gray-900">{member.activities.tasks}</p>
                      </div>
                    </div>

                    {/* Specializations */}
                    <div className="mb-2">
                      <p className="text-xs font-medium text-gray-500 mb-2">SPECIALIZATIONS</p>
                      <div className="flex flex-wrap gap-1">
                        {(member.specializations ?? []).map((spec, idx) => (
                          <span key={idx} className="px-2 py-1 bg-blue-50 text-blue-700 text-xs rounded">
                            {spec}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                      <div className="text-xs text-gray-500">
                        Joined {dateText(member.hireDate, 'en-US', { month: 'short', year: 'numeric' })}
                      </div>
                      <div className="flex items-center gap-2">
                        <button onClick={() => setMemberDialog({ mode: 'view', member })} title="View member" className="p-2 hover:bg-blue-50 rounded-lg transition-colors">
                          <Eye className="w-4 h-4 text-blue-600" />
                        </button>
                        <button onClick={() => setMemberDialog({ mode: 'edit', member })} title="Edit member" className="p-2 hover:bg-purple-50 rounded-lg transition-colors">
                          <Edit className="w-4 h-4 text-purple-600" />
                        </button>
                        <button onClick={() => removeMember(member)} title="Remove member" className="p-2 hover:bg-red-50 rounded-lg transition-colors">
                          <Trash2 className="w-4 h-4 text-red-600" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {actionError && (
        <div className="fixed bottom-4 right-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}</div>
      )}
      {(teamDialog || (showAddModal && view === 'teams')) && (
        <RecordFormDialog
          title={teamDialog?.team ? (teamDialog.mode === 'view' ? teamDialog.team.name : `Edit ${teamDialog.team.name}`) : 'Add team'}
          fields={TEAM_FIELDS}
          mode={teamDialog?.mode ?? 'edit'}
          initial={teamDialog?.team ?? { type: 'sales', status: 'active' }}
          wide
          onClose={() => {
            setTeamDialog(null);
            setShowAddModal(false);
          }}
          onSave={saveTeam}
        />
      )}
      {(memberDialog || (showAddModal && view === 'members')) && (
        <RecordFormDialog
          title={memberDialog?.member ? (memberDialog.mode === 'view' ? memberDialog.member.name : `Edit ${memberDialog.member.name}`) : 'Add member'}
          fields={memberFields.map((f) => (f.key === 'teamId' ? { ...f, options: teams.map((t) => ({ value: t.id, label: t.name })) } : f))}
          mode={memberDialog?.mode ?? 'edit'}
          initial={
            memberDialog?.member
              ? { ...memberDialog.member, quota: memberDialog.member.performance.quota }
              : { role: 'sales_rep', status: 'active' }
          }
          wide
          onClose={() => {
            setMemberDialog(null);
            setShowAddModal(false);
          }}
          onSave={saveMember}
        />
      )}
    </div>
  );
}
