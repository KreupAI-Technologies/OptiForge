'use client';

import React, { useState, useMemo } from 'react';

// Types
export type UserRole = 'operator' | 'supervisor' | 'manager' | 'executive';

export interface RoleConfig {
  id: UserRole;
  name: string;
  description: string;
  icon: string;
  primaryColor: string;
  features: string[];
  restrictions: string[];
}

export interface QuickAction {
  id: string;
  label: string;
  icon: string;
  action: string;
  color: string;
  roles: UserRole[];
}

export interface DashboardSection {
  id: string;
  title: string;
  type: 'metrics' | 'chart' | 'list' | 'actions' | 'alerts';
  roles: UserRole[];
  priority: number;
  content: React.ReactNode;
}

export interface RoleMetricTile {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'good' | 'warn' | 'bad' | 'neutral';
}

export interface RoleMetricList {
  title: string;
  items: { label: string; value: string }[];
  emptyText?: string;
}

export interface RoleDashboard {
  tiles: RoleMetricTile[];
  lists?: RoleMetricList[];
}

export interface RoleBasedViewsProps {
  currentRole?: UserRole;
  userName?: string;
  /** Live figures per role, computed by the page from production records. */
  dashboards?: Partial<Record<UserRole, RoleDashboard>>;
  loading?: boolean;
  lastUpdated?: Date | null;
  onRefresh?: () => void;
  onRoleChange?: (role: UserRole) => void;
  onActionClick?: (action: QuickAction) => void;
  className?: string;
}

// Role configurations
const roleConfigs: RoleConfig[] = [
  {
    id: 'operator',
    name: 'Operator',
    description: 'Shop floor production tasks',
    icon: '🔧',
    primaryColor: 'blue',
    features: [
      'View assigned work orders',
      'Log production data',
      'Report quality issues',
      'Request materials',
      'View machine status',
    ],
    restrictions: [
      'Cannot modify schedules',
      'Cannot approve orders',
      'Limited reporting access',
    ],
  },
  {
    id: 'supervisor',
    name: 'Supervisor',
    description: 'Team and shift management',
    icon: '👷',
    primaryColor: 'green',
    features: [
      'All operator features',
      'Assign work orders',
      'Manage team schedules',
      'Approve time entries',
      'View shift performance',
      'Escalate issues',
    ],
    restrictions: [
      'Cannot modify production plans',
      'Limited financial access',
    ],
  },
  {
    id: 'manager',
    name: 'Manager',
    description: 'Production planning and oversight',
    icon: '📊',
    primaryColor: 'purple',
    features: [
      'All supervisor features',
      'Production planning',
      'Resource allocation',
      'Performance analytics',
      'Quality management',
      'Maintenance scheduling',
    ],
    restrictions: ['Limited executive reporting'],
  },
  {
    id: 'executive',
    name: 'Executive',
    description: 'Strategic overview and decisions',
    icon: '🎯',
    primaryColor: 'amber',
    features: [
      'Full system access',
      'Strategic dashboards',
      'Financial analytics',
      'Cross-plant visibility',
      'Executive reporting',
      'Budget approval',
    ],
    restrictions: [],
  },
];

// Quick actions per role
const quickActions: QuickAction[] = [
  // Operator actions
  { id: 'start-job', label: 'Start Job', icon: '▶️', action: 'startJob', color: 'green', roles: ['operator', 'supervisor'] },
  { id: 'pause-job', label: 'Pause Job', icon: '⏸️', action: 'pauseJob', color: 'yellow', roles: ['operator', 'supervisor'] },
  { id: 'complete-job', label: 'Complete Job', icon: '✅', action: 'completeJob', color: 'blue', roles: ['operator', 'supervisor'] },
  { id: 'log-defect', label: 'Log Defect', icon: '⚠️', action: 'logDefect', color: 'red', roles: ['operator', 'supervisor', 'manager'] },
  { id: 'request-material', label: 'Request Material', icon: '📦', action: 'requestMaterial', color: 'purple', roles: ['operator', 'supervisor'] },
  { id: 'call-maintenance', label: 'Call Maintenance', icon: '🔧', action: 'callMaintenance', color: 'orange', roles: ['operator', 'supervisor'] },

  // Supervisor actions
  { id: 'assign-work', label: 'Assign Work', icon: '📋', action: 'assignWork', color: 'green', roles: ['supervisor', 'manager'] },
  { id: 'approve-time', label: 'Approve Time', icon: '⏰', action: 'approveTime', color: 'blue', roles: ['supervisor', 'manager'] },
  { id: 'shift-report', label: 'Shift Report', icon: '📝', action: 'shiftReport', color: 'purple', roles: ['supervisor', 'manager'] },

  // Manager actions
  { id: 'create-schedule', label: 'Create Schedule', icon: '📅', action: 'createSchedule', color: 'green', roles: ['manager', 'executive'] },
  { id: 'view-analytics', label: 'View Analytics', icon: '📊', action: 'viewAnalytics', color: 'blue', roles: ['manager', 'executive'] },
  { id: 'manage-resources', label: 'Manage Resources', icon: '👥', action: 'manageResources', color: 'purple', roles: ['manager', 'executive'] },

  // Executive actions
  { id: 'strategic-view', label: 'Strategic View', icon: '🎯', action: 'strategicView', color: 'amber', roles: ['executive'] },
  { id: 'financial-dashboard', label: 'Financial Dashboard', icon: '💰', action: 'financialDashboard', color: 'green', roles: ['executive'] },
  { id: 'cross-plant', label: 'Cross-Plant View', icon: '🏭', action: 'crossPlantView', color: 'blue', roles: ['executive'] },
];

export function RoleBasedViews({
  currentRole = 'operator',
  userName = 'User',
  onRoleChange,
  onActionClick,
  dashboards = {},
  loading = false,
  lastUpdated = null,
  onRefresh,
  className = '',
}: RoleBasedViewsProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>(currentRole);
  const [showRoleSelector, setShowRoleSelector] = useState(false);

  const currentRoleConfig = useMemo(
    () => roleConfigs.find(r => r.id === selectedRole) || roleConfigs[0],
    [selectedRole]
  );

  const availableActions = useMemo(
    () => quickActions.filter(a => a.roles.includes(selectedRole)),
    [selectedRole]
  );


  const handleRoleChange = (role: UserRole) => {
    setSelectedRole(role);
    setShowRoleSelector(false);
    onRoleChange?.(role);
  };

  const handleActionClick = (action: QuickAction) => {
    onActionClick?.(action);
  };

  const getColorClass = (color: string) => {
    const colors: Record<string, string> = {
      blue: 'bg-blue-600 hover:bg-blue-700',
      green: 'bg-green-600 hover:bg-green-700',
      yellow: 'bg-yellow-600 hover:bg-yellow-700',
      red: 'bg-red-600 hover:bg-red-700',
      purple: 'bg-purple-600 hover:bg-purple-700',
      orange: 'bg-orange-600 hover:bg-orange-700',
      amber: 'bg-amber-600 hover:bg-amber-700',
    };
    return colors[color] || colors.blue;
  };

  const toneClass = (tone?: RoleMetricTile['tone']) =>
    tone === 'good' ? 'text-green-400' : tone === 'warn' ? 'text-yellow-400' : tone === 'bad' ? 'text-red-400' : 'text-white';

  const renderDashboardContent = () => {
    const dashboard = dashboards[selectedRole];
    if (loading && !dashboard) {
      return <div className="bg-gray-800 rounded-lg p-6 text-gray-400">Loading…</div>;
    }
    if (!dashboard || (dashboard.tiles ?? []).length === 0) {
      return <div className="bg-gray-800 rounded-lg p-6 text-gray-400">No figures available for this role yet.</div>;
    }
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {(dashboard.tiles ?? []).map(tile => (
            <div key={tile.label} className="bg-gray-800 rounded-lg p-3">
              <p className="text-sm text-gray-400">{tile.label}</p>
              <p className={`text-2xl font-bold ${toneClass(tile.tone)}`}>{tile.value}</p>
              {tile.hint && <p className="text-xs text-gray-500 mt-1">{tile.hint}</p>}
            </div>
          ))}
        </div>
        {(dashboard.lists ?? []).length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(dashboard.lists ?? []).map(list => (
              <div key={list.title} className="bg-gray-800 rounded-lg p-3">
                <h3 className="text-lg font-semibold text-white mb-2">{list.title}</h3>
                {(list.items ?? []).length === 0 ? (
                  <p className="text-sm text-gray-500">{list.emptyText ?? 'Nothing to show.'}</p>
                ) : (
                  <ul className="space-y-2">
                    {(list.items ?? []).map((item, i) => (
                      <li key={i} className="flex justify-between gap-3 p-2 bg-gray-700 rounded">
                        <span className="text-gray-300 truncate">{item.label}</span>
                        <span className="text-white font-medium whitespace-nowrap">{item.value}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={`bg-gray-900 rounded-xl p-3 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="relative">
            <button
              onClick={() => setShowRoleSelector(!showRoleSelector)}
              className="flex items-center gap-3 bg-gray-800 rounded-lg px-4 py-3 hover:bg-gray-700 transition-colors"
            >
              <span className="text-2xl">{currentRoleConfig.icon}</span>
              <div className="text-left">
                <p className="text-white font-semibold">{userName}</p>
                <p className="text-sm text-gray-400">{currentRoleConfig.name} View</p>
              </div>
              <svg className="w-5 h-5 text-gray-400 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>

            {/* Role Selector Dropdown */}
            {showRoleSelector && (
              <div className="absolute top-full left-0 mt-2 w-64 bg-gray-800 rounded-lg shadow-xl border border-gray-700 z-50">
                {roleConfigs.map(role => (
                  <button
                    key={role.id}
                    onClick={() => handleRoleChange(role.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-700 transition-colors first:rounded-t-lg last:rounded-b-lg ${
                      selectedRole === role.id ? 'bg-gray-700' : ''
                    }`}
                  >
                    <span className="text-xl">{role.icon}</span>
                    <div className="text-left">
                      <p className="text-white font-medium">{role.name}</p>
                      <p className="text-xs text-gray-400">{role.description}</p>
                    </div>
                    {selectedRole === role.id && (
                      <svg className="w-5 h-5 text-green-400 ml-auto" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="h-8 w-px bg-gray-700" />

          <div>
            <p className="text-sm text-gray-400">Dashboard optimized for</p>
            <p className="text-white font-medium">{currentRoleConfig.description}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-400">Last updated:</span>
          <span className="text-white">{lastUpdated ? lastUpdated.toLocaleTimeString() : '—'}</span>
          <button
            onClick={onRefresh}
            disabled={!onRefresh || loading}
            title="Refresh"
            className="ml-4 p-2 bg-gray-800 rounded-lg hover:bg-gray-700 transition-colors disabled:opacity-50"
          >
            <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="mb-3">
        <h3 className="text-sm font-medium text-gray-400 mb-3">Quick Actions</h3>
        <div className="flex flex-wrap gap-2">
          {availableActions.map(action => (
            <button
              key={action.id}
              onClick={() => handleActionClick(action)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-white font-medium transition-colors ${getColorClass(action.color)}`}
            >
              <span>{action.icon}</span>
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Role-Specific Dashboard */}
      {renderDashboardContent()}

      {/* Role Features Footer */}
      <div className="mt-6 pt-6 border-t border-gray-800">
        <div className="flex items-start justify-between">
          <div>
            <h4 className="text-sm font-medium text-gray-400 mb-2">Available Features</h4>
            <div className="flex flex-wrap gap-2">
              {currentRoleConfig.features.slice(0, 4).map((feature, i) => (
                <span key={i} className="px-2 py-1 bg-gray-800 rounded text-xs text-gray-300">
                  {feature}
                </span>
              ))}
              {(currentRoleConfig.features ?? []).length > 4 && (
                <span className="px-2 py-1 bg-gray-700 rounded text-xs text-gray-400">
                  +{(currentRoleConfig.features ?? []).length - 4} more
                </span>
              )}
            </div>
          </div>
          {(currentRoleConfig.restrictions ?? []).length > 0 && (
            <div className="text-right">
              <h4 className="text-sm font-medium text-gray-400 mb-2">Restrictions</h4>
              <p className="text-xs text-gray-500">{currentRoleConfig.restrictions[0]}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default RoleBasedViews;
