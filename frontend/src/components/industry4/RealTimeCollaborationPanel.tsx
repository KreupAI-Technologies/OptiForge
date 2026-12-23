'use client';

import { Button } from '@/components/ui/button';
import React, { useState } from 'react';

// Types
export type UserStatus = 'online' | 'away' | 'busy' | 'offline';
export type ActivityType = 'viewing' | 'editing' | 'commenting' | 'approving';
export type ResourceType = 'work_order' | 'project' | 'document' | 'drawing' | 'bom' | 'schedule';

export interface ActiveUser {
  id: string;
  name: string;
  avatar: string;
  role: string;
  department: string;
  status: UserStatus;
  lastActive: Date;
  currentActivity: {
    type: ActivityType;
    resourceType: ResourceType;
    resourceId: string;
    resourceName: string;
    startedAt: Date;
  } | null;
}

export interface ResourceActivity {
  resourceId: string;
  resourceName: string;
  resourceType: ResourceType;
  viewers: ActiveUser[];
  editors: ActiveUser[];
  lastModified: Date;
  modifiedBy: string;
}

export interface RecentActivity {
  id: string;
  userId: string;
  userName: string;
  userAvatar: string;
  action: string;
  resourceType: ResourceType;
  resourceId?: string;
  resourceName: string;
  timestamp: Date;
  details?: string;
}

export interface CollaborationData {
  users: ActiveUser[];
  resources: ResourceActivity[];
  recent: RecentActivity[];
}

interface RealTimeCollaborationPanelProps {
  className?: string;
  compact?: boolean;
  /** Presence and activity derived from /production/collaboration/team-activities. */
  data?: CollaborationData;
  /** Opens a conversation with the user (the page switches to Team Chat). */
  onMessageUser?: (user: ActiveUser) => void;
}

const RealTimeCollaborationPanel: React.FC<RealTimeCollaborationPanelProps> = ({ className = '', compact = false, data, onMessageUser }) => {
  const activeUsers = data?.users ?? [];
  const resourceActivities = data?.resources ?? [];
  const recentActivities = data?.recent ?? [];
  const [activeTab, setActiveTab] = useState<'users' | 'resources' | 'activity'>('users');
  const [selectedDepartment, setSelectedDepartment] = useState<string>('all');

  const getStatusColor = (status: UserStatus): string => {
    switch (status) {
      case 'online': return 'var(--chart-4)';
      case 'away': return 'var(--chart-2)';
      case 'busy': return 'var(--chart-6)';
      case 'offline': return 'var(--chart-5)';
    }
  };

  const getActivityColor = (type: ActivityType): string => {
    switch (type) {
      case 'viewing': return 'var(--chart-1)';
      case 'editing': return 'var(--chart-2)';
      case 'commenting': return 'var(--chart-3)';
      case 'approving': return 'var(--chart-4)';
    }
  };

  const getResourceIcon = (type: ResourceType): string => {
    switch (type) {
      case 'work_order': return '';
      case 'project': return '';
      case 'document': return '';
      case 'drawing': return '';
      case 'bom': return '';
      case 'schedule': return '';
    }
  };

  const formatTimeAgo = (date: Date): string => {
    const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (seconds < 60) return 'just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    return date.toLocaleDateString();
  };

  const departments = ['all', ...Array.from(new Set(activeUsers.map(u => u.department)))];
  const filteredUsers = activeUsers.filter(u =>
    selectedDepartment === 'all' || u.department === selectedDepartment
  );

  const onlineCount = activeUsers.filter(u => u.status === 'online').length;
  const busyCount = activeUsers.filter(u => u.status === 'busy').length;

  const renderUsers = () => (
    <div className="space-y-2">
      {/* Department Filter */}
      <div className="flex gap-1 flex-wrap">
        {departments.map(dept => (
          <button
            key={dept}
            onClick={() => setSelectedDepartment(dept)}
            className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
              selectedDepartment === dept
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            {dept === 'all' ? 'All Teams' : dept}
          </button>
        ))}
      </div>

      {/* User List */}
      <div className="space-y-2">
        {filteredUsers.length === 0 && (
          <p className="text-sm text-gray-400 text-center py-3">No team activity recorded yet.</p>
        )}
        {filteredUsers.map(user => (
          <div
            key={user.id}
            className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 transition-colors"
          >
            {/* Avatar */}
            <div className="relative">
              <div className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-medium bg-primary-100 text-primary-800">
                {user.avatar}
              </div>
              <div
                className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white"
                style={{ backgroundColor: getStatusColor(user.status) }}
              ></div>
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-medium text-sm text-gray-800 truncate">{user.name}</span>
                {user.currentActivity && (
                  <span
                    className="px-1.5 py-0.5 rounded text-xs font-medium text-white"
                    style={{ backgroundColor: getActivityColor(user.currentActivity.type) }}
                  >
                    {user.currentActivity.type}
                  </span>
                )}
              </div>
              <div className="text-xs text-gray-500 truncate">
                {user.currentActivity ? (
                  <span className="flex items-center gap-1">
                    <span>{getResourceIcon(user.currentActivity.resourceType)}</span>
                    {user.currentActivity.resourceName}
                  </span>
                ) : (
                  <span>{user.role} • {formatTimeAgo(user.lastActive)}</span>
                )}
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-1">
              <Button
                variant="ghost"
                onClick={() => onMessageUser?.(user)}
                title={`Message ${user.name}`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderResources = () => (
    <div className="space-y-2">
      {resourceActivities.length === 0 && (
        <p className="text-sm text-gray-400 text-center py-3">No resources with recent activity.</p>
      )}
      {resourceActivities.map(resource => (
        <div
          key={resource.resourceId}
          className="bg-white border border-gray-200 rounded-lg p-3"
        >
          <div className="flex items-start justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="text-base">{getResourceIcon(resource.resourceType)}</span>
              <div>
                <div className="font-medium text-sm text-gray-800">{resource.resourceName}</div>
                <div className="text-xs text-gray-500">{resource.resourceId}</div>
              </div>
            </div>
          </div>

          {/* Active Users on Resource */}
          <div className="flex items-center gap-2 mt-2">
            {(resource.editors ?? []).length > 0 && (
              <div className="flex items-center gap-1">
                <span className="text-xs text-amber-600 font-medium">Editing:</span>
                <div className="flex -space-x-2">
                  {(resource.editors ?? []).map(user => (
                    <div
                      key={user.id}
                      className="w-6 h-6 rounded-full bg-amber-500 flex items-center justify-center text-white text-xs font-medium border-2 border-white"
                      title={user.name}
                    >
                      {user.avatar}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {(resource.viewers ?? []).length > 0 && (
              <div className="flex items-center gap-1">
                <span className="text-xs text-blue-600 font-medium">Viewing:</span>
                <div className="flex -space-x-2">
                  {(resource.viewers ?? []).map(user => (
                    <div
                      key={user.id}
                      className="w-6 h-6 rounded-full bg-blue-500 flex items-center justify-center text-white text-xs font-medium border-2 border-white"
                      title={user.name}
                    >
                      {user.avatar}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="text-xs text-gray-400 mt-2">
            Last modified by {resource.modifiedBy} • {formatTimeAgo(resource.lastModified)}
          </div>
        </div>
      ))}
    </div>
  );

  const renderActivity = () => (
    <div className="space-y-2">
      {recentActivities.length === 0 && (
        <p className="text-sm text-gray-400 text-center py-3">No recent activity.</p>
      )}
      {recentActivities.map(activity => (
        <div
          key={activity.id}
          className="flex items-start gap-3 p-2 hover:bg-gray-50 rounded-lg transition-colors"
        >
          <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium flex-shrink-0 bg-primary-100 text-primary-800">
            {activity.userAvatar}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm">
              <span className="font-medium text-gray-800">{activity.userName}</span>
              <span className="text-gray-600"> {activity.action} </span>
              <span className="font-medium text-blue-600">{activity.resourceName}</span>
            </div>
            {activity.details && (
              <div className="text-xs text-gray-500 mt-0.5">{activity.details}</div>
            )}
            <div className="text-xs text-gray-400 mt-0.5">{formatTimeAgo(activity.timestamp)}</div>
          </div>
          <span className="text-base flex-shrink-0">{getResourceIcon(activity.resourceType)}</span>
        </div>
      ))}
    </div>
  );

  if (compact) {
    return (
      <div className={`bg-white border border-gray-200 rounded-lg p-3 ${className}`}>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-gray-800">Team Activity</h3>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1">
              <div className="w-2 h-2 rounded-full bg-green-500"></div>
              <span className="text-xs text-gray-600">{onlineCount} online</span>
            </div>
          </div>
        </div>
        <div className="flex -space-x-2">
          {activeUsers.filter(u => u.status === 'online').slice(0, 5).map(user => (
            <div
              key={user.id}
              className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-medium border-2 border-white bg-primary-100 text-primary-800"
              title={`${user.name} - ${user.currentActivity?.resourceName || 'Active'}`}
            >
              {user.avatar}
            </div>
          ))}
          {onlineCount > 5 && (
            <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center text-gray-600 text-xs font-medium border-2 border-white">
              +{onlineCount - 5}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`bg-gray-50 rounded-lg p-3 ${className}`}>
      <div className="flex justify-between items-center mb-2">
        <div>
          <h2 className="text-base font-semibold text-gray-800">Real-Time Collaboration</h2>
          <p className="text-sm text-gray-600">See who&apos;s working on what right now</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-3 text-sm">
            <div className="flex items-center gap-1">
              <div className="w-2.5 h-2.5 rounded-full bg-green-500"></div>
              <span className="text-gray-600">{onlineCount} online</span>
            </div>
            <div className="flex items-center gap-1">
              <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
              <span className="text-gray-600">{busyCount} busy</span>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 mb-2">
        {(['users', 'resources', 'activity'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === tab
                ? 'bg-blue-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100'
            }`}
          >
            {tab === 'users' && 'Team'}
            {tab === 'resources' && 'Resources'}
            {tab === 'activity' && 'Activity'}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="bg-white border border-gray-200 rounded-lg p-3 max-h-96 overflow-y-auto">
        {activeTab === 'users' && renderUsers()}
        {activeTab === 'resources' && renderResources()}
        {activeTab === 'activity' && renderActivity()}
      </div>
    </div>
  );
};

export default RealTimeCollaborationPanel;
