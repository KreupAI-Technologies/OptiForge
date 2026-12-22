'use client';

import React, { useMemo, useState } from 'react';
import {
  RealTimeCollaborationPanel,
  TeamChatIntegration,
  HandoffChecklists,
  CrossFunctionalTimeline,
  CustomerPortal
} from '@/components/industry4';
import type { ChatChannel, ChatMessage } from '@/components/industry4/TeamChatIntegration';
import { useAuth } from '@/context/AuthContext';
import { ProductionAdvancedService as api } from '@/services/production/production-advanced.service';
import { NoticeBar, useActionRunner, useApiList, usePolling } from '@/components/production/advanced/shared';
import {
  DEFAULT_CHANNEL,
  MILESTONE_STATUS_BACK,
  initials,
  toCollaboration,
  toCustomerOrders,
  toHandoffs,
  toProjects,
  toTeamChat,
} from '@/components/production/advanced/industry4-mappers';

type CollaborationTab = 'overview' | 'team' | 'chat' | 'handoff' | 'timeline' | 'customer';

function toRelativeTime(value?: string | Date): string {
  if (!value) return '';
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '';
  const diffMs = Date.now() - then;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

export default function CollaborationDashboardPage() {
  const [activeTab, setActiveTab] = useState<CollaborationTab>('overview');
  const { user } = useAuth();
  const me = { id: user?.id ?? 'unknown-user', name: user?.fullName || user?.username || 'Unknown user' };

  const activities = useApiList(() => api.getTeamActivities());
  const messages = useApiList(() => api.getTeamMessages());
  // Messages others send arrive without a reload: poll while the page is open.
  usePolling(() => messages.refresh(), 10_000);
  const handoffRows = useApiList(() => api.getShiftHandoffs());
  const portals = useApiList(() => api.getCustomerPortals());
  const { notice, setNotice } = useActionRunner();

  const collab = useMemo(() => toCollaboration(activities.items), [activities.items]);
  const chat = useMemo(() => toTeamChat(messages.items, me.id), [messages.items, me.id]);
  const handoffs = useMemo(() => toHandoffs(handoffRows.items), [handoffRows.items]);
  const projects = useMemo(() => toProjects(portals.items), [portals.items]);
  const orders = useMemo(() => toCustomerOrders(portals.items), [portals.items]);

  const online = (collab.users ?? []).filter((u) => u.status === 'online');
  const unread = (chat.messages ?? []).filter((m) => m.status !== 'read').length;
  const pendingApprovals = (portals.items ?? []).reduce(
    (n: number, p: any) => n + (p.pendingApprovals ?? []).filter((a: any) => a.status === 'pending').length,
    0,
  );
  const stats = {
    teamOnline: online.length,
    teamTotal: (collab.users ?? []).length,
    activeConversations: (chat.channels ?? []).filter((c) => c.lastMessage).length,
    unreadMessages: unread,
    pendingHandoffs: handoffs.filter((h) => h.status !== 'acknowledged').length,
    customerApprovals: pendingApprovals,
  };
  const allMilestones = projects.flatMap((p) => p.milestones);
  const activityFeed = collab.recent.slice(0, 6);
  const loadError = activities.error || messages.error || handoffRows.error || portals.error;

  // Actions — each one calls the API, then reloads the list it changed.
  const sendMessage = async (channel: ChatChannel, content: string, replyTo?: ChatMessage) => {
    const body = {
      channelId: channel.id,
      channelName: channel.name,
      channelType: channel.type === 'announcement' ? 'broadcast' : channel.type === 'direct' || channel.type === 'project' ? channel.type : 'department',
      senderId: me.id,
      senderName: me.name,
      senderAvatar: initials(me.name),
      messageType: 'text',
      content,
    };
    if (replyTo) await api.replyTeamMessage(replyTo.id, body);
    else await api.sendTeamMessage(body);
    await messages.reload();
  };
  const toggleReaction = async (message: ChatMessage, emoji: string, reacted: boolean) => {
    if (reacted) await api.removeTeamMessageReaction(message.id, { userId: me.id, emoji });
    else await api.addTeamMessageReaction(message.id, { userId: me.id, userName: me.name, emoji });
    await messages.reload();
  };
  const togglePin = async (message: ChatMessage) => {
    if (message.isPinned) await api.unpinTeamMessage(message.id);
    else await api.pinTeamMessage(message.id);
    await messages.reload();
  };
  const openChannel = async (_channel: ChatChannel, unreadMsgs: ChatMessage[]) => {
    await Promise.all(unreadMsgs.slice(0, 50).map((m) => api.markTeamMessageRead(m.id, me.id)));
    await messages.reload();
  };

  const handoffAction = async (label: string, fn: () => Promise<unknown>) => {
    await fn();
    await handoffRows.reload();
    setNotice({ kind: 'success', text: label });
  };

  const tabs: { id: CollaborationTab; label: string; icon: string }[] = [
    { id: 'overview', label: 'Overview', icon: '📊' },
    { id: 'team', label: 'Team Activity', icon: '👥' },
    { id: 'chat', label: 'Team Chat', icon: '💬' },
    { id: 'handoff', label: 'Shift Handoff', icon: '🔄' },
    { id: 'timeline', label: 'Project Timeline', icon: '📅' },
    { id: 'customer', label: 'Customer Portal', icon: '🌐' },
  ];

  const renderOverview = () => (
    <div className="space-y-3">
      {/* Hero Stats */}
      <div className="grid grid-cols-4 gap-2">
        <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl p-5 text-white">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-blue-100 text-sm">Team Online</p>
              <p className="text-4xl font-bold mt-1">{stats.teamOnline}</p>
              <p className="text-blue-100 text-xs mt-2">of {stats.teamTotal} team members</p>
            </div>
            <div className="text-3xl opacity-80">👥</div>
          </div>
        </div>
        <div className="bg-gradient-to-br from-green-500 to-green-600 rounded-xl p-5 text-white">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-green-100 text-sm">Active Conversations</p>
              <p className="text-4xl font-bold mt-1">{stats.activeConversations}</p>
              <p className="text-green-100 text-xs mt-2">{stats.unreadMessages} unread messages</p>
            </div>
            <div className="text-3xl opacity-80">💬</div>
          </div>
        </div>
        <div className="bg-gradient-to-br from-amber-500 to-amber-600 rounded-xl p-5 text-white">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-amber-100 text-sm">Pending Handoffs</p>
              <p className="text-4xl font-bold mt-1">{stats.pendingHandoffs}</p>
              <p className="text-amber-100 text-xs mt-2">Awaiting acknowledgement</p>
            </div>
            <div className="text-3xl opacity-80">🔄</div>
          </div>
        </div>
        <div className="bg-gradient-to-br from-purple-500 to-purple-600 rounded-xl p-5 text-white">
          <div className="flex justify-between items-start">
            <div>
              <p className="text-purple-100 text-sm">Customer Approvals</p>
              <p className="text-4xl font-bold mt-1">{stats.customerApprovals}</p>
              <p className="text-purple-100 text-xs mt-2">Awaiting response</p>
            </div>
            <div className="text-3xl opacity-80">✓</div>
          </div>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-3 gap-3">
        {/* Team Activity - Compact */}
        <div className="col-span-1">
          <RealTimeCollaborationPanel compact data={collab} onMessageUser={() => setActiveTab('chat')} />

          {/* Quick Actions */}
          <div className="mt-4 bg-white border border-gray-200 rounded-lg p-3">
            <h3 className="text-sm font-semibold text-gray-700 mb-3">Quick Actions</h3>
            <div className="space-y-2">
              <button
                onClick={() => setActiveTab('chat')}
                className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 transition-colors text-left"
              >
                <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center text-xl">💬</div>
                <div>
                  <div className="font-medium text-sm">Start Chat</div>
                  <div className="text-xs text-gray-500">Message your team</div>
                </div>
              </button>
              <button
                onClick={() => setActiveTab('handoff')}
                className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 transition-colors text-left"
              >
                <div className="w-10 h-10 bg-amber-100 rounded-lg flex items-center justify-center text-xl">🔄</div>
                <div>
                  <div className="font-medium text-sm">Shift Handoff</div>
                  <div className="text-xs text-gray-500">Start handoff checklist</div>
                </div>
              </button>
              <button
                onClick={() => setActiveTab('timeline')}
                className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 transition-colors text-left"
              >
                <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center text-xl">📅</div>
                <div>
                  <div className="font-medium text-sm">View Timeline</div>
                  <div className="text-xs text-gray-500">Project milestones</div>
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Recent Activity Feed */}
        <div className="col-span-2">
          <div className="bg-white border border-gray-200 rounded-lg p-3">
            <h3 className="text-sm font-semibold text-gray-700 mb-2">Activity Feed</h3>
            {loadError && (
              <p className="text-xs text-red-600 mb-2">Could not load collaboration data: {loadError}</p>
            )}
            <div className="space-y-2">
              {activityFeed.length === 0 && (
                <p className="text-sm text-gray-400 py-6 text-center">No recent activity.</p>
              )}
              {activityFeed.map((activity, idx) => (
                <div key={idx} className="flex items-start gap-3 p-3 hover:bg-gray-50 rounded-lg transition-colors">
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center text-white text-xs font-medium flex-shrink-0">
                    {activity.userAvatar}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm">
                      <span className="font-medium text-gray-800">{activity.userName}</span>
                      <span className="text-gray-600"> {activity.action} </span>
                      <span className="font-medium text-blue-600">{activity.resourceName}</span>
                    </div>
                    {activity.details && <div className="text-xs text-gray-500">{activity.details}</div>}
                    <div className="text-xs text-gray-400 mt-0.5">{toRelativeTime(activity.timestamp)}</div>
                  </div>
                </div>
              ))}
            </div>
            <button onClick={() => setActiveTab('team')} className="w-full mt-4 py-2 text-center text-sm text-blue-600 hover:bg-blue-50 rounded-lg transition-colors">
              View All Activity →
            </button>
          </div>
        </div>
      </div>

      {/* Feature Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div
          className="bg-white border border-gray-200 rounded-xl p-3 hover:shadow-lg transition-shadow cursor-pointer"
          onClick={() => setActiveTab('timeline')}
        >
          <div className="flex items-center gap-2 mb-2">
            <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center text-2xl">📅</div>
            <div>
              <h3 className="font-semibold text-gray-800">Cross-Functional Timeline</h3>
              <p className="text-sm text-gray-500">Unified view of all project milestones</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-4 border-t">
            <div className="text-center">
              <div className="text-xl font-bold text-blue-600">{projects.length}</div>
              <div className="text-xs text-gray-500">Projects</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold text-green-600">{allMilestones.filter((m) => m.status === 'completed').length}</div>
              <div className="text-xs text-gray-500">Milestones done</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold text-amber-600">{allMilestones.filter((m) => m.status !== 'completed').length}</div>
              <div className="text-xs text-gray-500">Open milestones</div>
            </div>
          </div>
        </div>

        <div
          className="bg-white border border-gray-200 rounded-xl p-3 hover:shadow-lg transition-shadow cursor-pointer"
          onClick={() => setActiveTab('customer')}
        >
          <div className="flex items-center gap-2 mb-2">
            <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center text-2xl">🌐</div>
            <div>
              <h3 className="font-semibold text-gray-800">Customer Portal</h3>
              <p className="text-sm text-gray-500">Client-facing project status & approvals</p>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2 pt-4 border-t">
            <div className="text-center">
              <div className="text-xl font-bold text-blue-600">{orders.filter((o) => o.status === 'active').length}</div>
              <div className="text-xs text-gray-500">Active Orders</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold text-amber-600">{pendingApprovals}</div>
              <div className="text-xs text-gray-500">Pending Approvals</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold text-green-600">{orders.reduce((n, o) => n + (o.documents?.length ?? 0), 0)}</div>
              <div className="text-xs text-gray-500">Documents Shared</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="p-6 bg-gray-50 min-h-screen">
      {/* Header */}
      <div className="mb-3">
        <div className="flex items-center gap-2 text-sm text-gray-500 mb-2">
          <span>Production</span>
          <span>/</span>
          <span className="text-gray-800">Collaborative Manufacturing</span>
        </div>
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-800">Collaborative Manufacturing</h1>
            <p className="text-gray-600 mt-1">Real-time team collaboration, communication, and customer engagement</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex -space-x-2">
              {online.slice(0, 5).map((u) => (
                <div
                  key={u.id}
                  title={u.name}
                  className="w-8 h-8 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center text-white text-xs font-medium border-2 border-white"
                >
                  {u.avatar}
                </div>
              ))}
              {online.length > 5 && (
                <div className="w-8 h-8 rounded-full bg-gray-200 flex items-center justify-center text-gray-600 text-xs font-medium border-2 border-white">
                  +{online.length - 5}
                </div>
              )}
            </div>
            <span className="text-sm text-gray-500">{online.length} online</span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-3">
        <div className="flex gap-2 border-b border-gray-200">
          {tabs.map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-3 text-sm font-medium transition-colors relative flex items-center gap-2 ${
                activeTab === tab.id
                  ? 'text-blue-600'
                  : 'text-gray-600 hover:text-gray-800'
              }`}
            >
              <span>{tab.icon}</span>
              {tab.label}
              {activeTab === tab.id && (
                <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-blue-600"></div>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-3">
        <NoticeBar notice={notice} onClose={() => setNotice(null)} />
      </div>

      {/* Content */}
      {activeTab === 'overview' && renderOverview()}
      {activeTab === 'team' && <RealTimeCollaborationPanel data={collab} onMessageUser={() => setActiveTab('chat')} />}
      {activeTab === 'chat' && (
        <TeamChatIntegration
          data={chat}
          defaultChannelId={chat.channels[0]?.id ?? DEFAULT_CHANNEL.id}
          currentUserId={me.id}
          onSendMessage={sendMessage}
          onToggleReaction={toggleReaction}
          onTogglePin={togglePin}
          onChannelOpen={openChannel}
        />
      )}
      {activeTab === 'handoff' && (
        <HandoffChecklists
          data={handoffs}
          onToggleItem={(h, item) =>
            handoffAction(item.isCompleted ? 'Checklist item reopened' : 'Checklist item completed', () =>
              api.updateHandoffChecklistItem(h.id, item.id, { isCompleted: !item.isCompleted, completedBy: me.name }),
            )
          }
          onStart={(h) => handoffAction('Handoff started', () => api.startShiftHandoff(h.id))}
          onComplete={(h) => handoffAction('Handoff completed', () => api.completeShiftHandoff(h.id))}
          onAcknowledge={(h, notes) =>
            handoffAction('Handoff acknowledged', () =>
              api.acknowledgeShiftHandoff(h.id, { incomingUserId: me.id, incomingUserName: me.name, notes: notes || undefined }),
            )
          }
          onSaveNotes={(h, notes) => handoffAction('Notes saved', () => api.updateShiftHandoff(h.id, { generalNotes: notes }))}
          onResolveIssue={(h, issue, resolution) =>
            handoffAction('Issue resolved', () => api.resolveHandoffIssue(h.id, issue.id, resolution))
          }
        />
      )}
      {activeTab === 'timeline' && (
        <CrossFunctionalTimeline
          data={projects}
          onUpdateMilestone={async (project, milestone, status) => {
            const body: Record<string, unknown> = { status: MILESTONE_STATUS_BACK[status] };
            if (status === 'completed') body.actualDate = new Date().toISOString();
            await api.updateCustomerMilestone(project.id, milestone.id, body);
            await portals.reload();
            setNotice({ kind: 'success', text: `${milestone.name} set to ${status.replace('_', ' ')}` });
          }}
        />
      )}
      {activeTab === 'customer' && (
        <CustomerPortal
          data={orders}
          onRespondApproval={async (order, milestone, status) => {
            if (!milestone.approvalId) return;
            await api.respondToCustomerApproval(order.id, milestone.approvalId, status);
            await portals.reload();
            setNotice({ kind: 'success', text: `${milestone.name}: ${status.replace('_', ' ')}` });
          }}
          onMarkUpdateRead={async (order, update) => {
            await api.markCustomerUpdateRead(order.id, update.id);
            await portals.reload();
          }}
        />
      )}
    </div>
  );
}
