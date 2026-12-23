'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { percentOf } from '@/lib/date-text';
import React, { useState, useMemo } from 'react';

// Types
export type WorkloadStatus = 'underloaded' | 'optimal' | 'overloaded' | 'critical';
export type TimeframeType = 'day' | 'week' | 'month';

export interface TeamMember {
  id: string;
  name: string;
  role: string;
  department: string;
  avatar?: string;
  capacity: number; // hours available
  allocated: number; // hours allocated
  completed: number; // hours completed
  efficiency: number; // percentage
}

export interface WorkloadTask {
  id: string;
  name: string;
  assignedTo: string;
  estimatedHours: number;
  completedHours: number;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  dueDate: Date | null;
  status: 'pending' | 'in_progress' | 'completed';
}

export interface TeamWorkload {
  teamId: string;
  teamName: string;
  members: TeamMember[];
  totalCapacity: number;
  totalAllocated: number;
  avgEfficiency: number;
}

export interface WorkloadBalanceChartsProps {
  teams: TeamWorkload[];
  tasks: WorkloadTask[];
  timeframe: TimeframeType;
  onTimeframeChange: (timeframe: TimeframeType) => void;
  loading?: boolean;
  /** Open operations with no operator; not on anyone's load. */
  unassignedTasks?: number;
  onMemberClick?: (member: TeamMember) => void;
  /** Moves one open task to another team member. Rebalancing is hidden without it. */
  onReassign?: (task: WorkloadTask, toMember: TeamMember) => Promise<void> | void;
  busy?: boolean;
  className?: string;
}

export function WorkloadBalanceCharts({
  teams,
  tasks,
  timeframe,
  onTimeframeChange,
  loading = false,
  unassignedTasks = 0,
  onMemberClick,
  onReassign,
  busy = false,
  className = '',
}: WorkloadBalanceChartsProps) {

  const [selectedTeam, setSelectedTeam] = useState<string | null>(teams[0]?.teamId || null);
  const [view, setView] = useState<'overview' | 'detailed' | 'tasks'>('overview');
  const [showRebalanceModal, setShowRebalanceModal] = useState<{ from: TeamMember; to?: TeamMember; taskId?: string } | null>(null);

  const currentTeam = useMemo(
    () => teams.find(t => t.teamId === selectedTeam) ?? teams[0],
    [teams, selectedTeam]
  );

  const getWorkloadStatus = (member: TeamMember): WorkloadStatus => {
    const ratio = member.capacity > 0 ? member.allocated / member.capacity : 0;
    if (ratio < 0.7) return 'underloaded';
    if (ratio <= 1.0) return 'optimal';
    if (ratio <= 1.2) return 'overloaded';
    return 'critical';
  };

  const getStatusColor = (status: WorkloadStatus) => {
    switch (status) {
      case 'underloaded': return { bg: 'bg-blue-600', text: 'text-blue-700', border: 'border-blue-600' };
      case 'optimal': return { bg: 'bg-green-600', text: 'text-green-700', border: 'border-green-600' };
      case 'overloaded': return { bg: 'bg-yellow-600', text: 'text-yellow-700', border: 'border-yellow-600' };
      case 'critical': return { bg: 'bg-red-600', text: 'text-red-700', border: 'border-red-600' };
    }
  };

  const allMembers = useMemo(() => teams.flatMap(t => t.members), [teams]);

  const workloadStats = useMemo(() => {
    const underloaded = allMembers.filter(m => getWorkloadStatus(m) === 'underloaded').length;
    const optimal = allMembers.filter(m => getWorkloadStatus(m) === 'optimal').length;
    const overloaded = allMembers.filter(m => getWorkloadStatus(m) === 'overloaded').length;
    const critical = allMembers.filter(m => getWorkloadStatus(m) === 'critical').length;
    return { underloaded, optimal, overloaded, critical, total: allMembers.length };
  }, [allMembers]);

  const renderOverview = () => (
    <div className="space-y-2">
      {/* Summary Stats */}
      <div className="grid grid-cols-4 gap-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <span className="text-xl"></span>
            <span className="text-xl font-semibold text-gray-900">{workloadStats.underloaded}</span>
          </div>
          <p className="text-gray-600 mt-2">Underloaded</p>
          <p className="text-xs text-gray-600">&lt; 70% capacity</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            
            <span className="text-xl font-semibold text-gray-900">{workloadStats.optimal}</span>
          </div>
          <p className="text-gray-600 mt-2">Optimal</p>
          <p className="text-xs text-gray-600">70-100% capacity</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            
            <span className="text-xl font-semibold text-gray-900">{workloadStats.overloaded}</span>
          </div>
          <p className="text-gray-600 mt-2">Overloaded</p>
          <p className="text-xs text-gray-600">100-120% capacity</p>
        </div>
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <span className="text-xl"></span>
            <span className="text-xl font-semibold text-gray-900">{workloadStats.critical}</span>
          </div>
          <p className="text-gray-600 mt-2">Critical</p>
          <p className="text-xs text-gray-600">&gt; 120% capacity</p>
        </div>
      </div>

      {/* Team Comparison Chart */}
      <div className="bg-white rounded-lg p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Team Workload Comparison</h3>
        <div className="space-y-2">
          {teams.map(team => {
            const utilizationPercent = percentOf(team.totalAllocated, team.totalCapacity);
            return (
              <div
                key={team.teamId}
                className={`p-3 rounded-lg cursor-pointer transition-colors ${selectedTeam === team.teamId ? 'bg-gray-100 ring-2 ring-blue-500' : 'bg-gray-100 hover:bg-gray-100'
                  }`}
                onClick={() => setSelectedTeam(team.teamId)}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <span className="text-xl">
                      {team.teamName.includes('CNC') ? '' :
                        team.teamName.includes('Assembly') ? '' : ''}
                    </span>
                    <div>
                      <p className="text-gray-900 font-medium">{team.teamName}</p>
                      <p className="text-sm text-gray-600">{(team.members ?? []).length} members</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-semibold text-gray-900">{utilizationPercent}%</p>
                    <p className="text-sm text-gray-600">
                      {team.totalAllocated}h / {team.totalCapacity}h
                    </p>
                  </div>
                </div>
                <div className="h-3 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${utilizationPercent > 100 ? 'bg-red-600' :
                        utilizationPercent > 90 ? 'bg-yellow-600' : 'bg-green-600'
                      }`}
                    style={{ width: `${Math.min(utilizationPercent, 100)}%` }}
                  />
                </div>
                {utilizationPercent > 100 && (
                  <p className="text-xs text-red-700 mt-1">
                    {utilizationPercent - 100}% over capacity
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Balance Recommendations */}
      <div className="bg-white rounded-lg p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Balance Recommendations</h3>
        <div className="space-y-2">
          {allMembers
            .filter(m => getWorkloadStatus(m) === 'critical' || getWorkloadStatus(m) === 'overloaded')
            .slice(0, 3)
            .map(member => {
              const potentialHelpers = allMembers.filter(
                m => m.id !== member.id &&
                  getWorkloadStatus(m) === 'underloaded' &&
                  m.department === member.department
              );
              const excessHours = member.allocated - member.capacity;

              return (
                <div key={member.id} className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-yellow-600 rounded-full flex items-center justify-center text-white font-semibold">
                        {(member.name ?? '').split(' ').map(n => n[0]).join('')}
                      </div>
                      <div>
                        <p className="text-gray-900 font-medium">{member.name}</p>
                        <p className="text-sm text-yellow-700">
                          {excessHours > 0 ? `${Math.round(excessHours * 10) / 10}h over capacity` : 'Approaching capacity'}
                        </p>
                      </div>
                    </div>
                    {onReassign && potentialHelpers.length > 0 && tasks.some(t => t.assignedTo === member.id) && (
                      <Button
                        onClick={() => setShowRebalanceModal({ from: member })}
                      >
                        Rebalance
                      </Button>
                    )}
                  </div>
                  {potentialHelpers.length > 0 && (
                    <p className="text-sm text-gray-600 mt-2">
                      Suggest transferring work to: {potentialHelpers.slice(0, 2).map(h => h.name).join(', ')}
                    </p>
                  )}
                </div>
              );
            })}
          {workloadStats.overloaded + workloadStats.critical === 0 && (
            <div className="rounded-lg text-center px-3 py-2 bg-white border border-gray-200">
              
              <p className="text-gray-600 mt-2">All team members have balanced workloads</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderDetailed = () => {
    if (!currentTeam) return null;

    return (
      <div className="space-y-2">
        {/* Team Header */}
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">{currentTeam.teamName}</h3>
            <p className="text-gray-600">{(currentTeam.members ?? []).length} team members</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-right">
              <p className="text-sm text-gray-600">Team Utilization</p>
              <p className="text-xl font-semibold text-gray-900">
                {percentOf(currentTeam.totalAllocated, currentTeam.totalCapacity)}%
              </p>
            </div>
            <div className="text-right">
              <p className="text-sm text-gray-600">Avg Efficiency</p>
              <p className="text-xl font-semibold text-green-700">{currentTeam.avgEfficiency}%</p>
            </div>
          </div>
        </div>

        {/* Member Workload Bars */}
        <div className="bg-white rounded-lg p-3">
          <h4 className="text-sm font-semibold text-gray-900 mb-2">Individual Workload</h4>
          <div className="space-y-2">
            {(currentTeam.members ?? []).map(member => {
              const status = getWorkloadStatus(member);
              const colors = getStatusColor(status);
              const utilization = percentOf(member.allocated, member.capacity);

              return (
                <div
                  key={member.id}
                  className={`p-3 bg-gray-100 rounded-lg cursor-pointer hover:bg-gray-650 transition-colors border ${colors.border}`}
                  onClick={() => onMemberClick?.(member)}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-3">
                      <div className={`w-10 h-10 ${colors.bg} rounded-full flex items-center justify-center text-gray-900 font-semibold`}>
                        {(member.name ?? '').split(' ').map(n => n[0]).join('')}
                      </div>
                      <div>
                        <p className="text-gray-900 font-medium">{member.name}</p>
                        <p className="text-sm text-gray-600">{member.role}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`text-base font-semibold ${colors.text}`}>
                        {utilization}%
                      </p>
                      <p className="text-xs text-gray-600">
                        {member.allocated}h / {member.capacity}h
                      </p>
                    </div>
                  </div>

                  {/* Stacked Bar */}
                  <div className="h-6 bg-gray-200 rounded-full overflow-hidden flex">
                    <div
                      className="h-full bg-green-600"
                      style={{ width: `${(member.completed / member.capacity) * 100}%` }}
                      title={`Completed: ${member.completed}h`}
                    />
                    <div
                      className="h-full bg-blue-600"
                      style={{ width: `${(Math.max(0, member.allocated - member.completed) / member.capacity) * 100}%` }}
                      title={`Remaining: ${Math.max(0, Math.round((member.allocated - member.completed) * 10) / 10)}h`}
                    />
                  </div>

                  <div className="flex items-center justify-between mt-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="flex items-center gap-1">
                        <span className="w-3 h-3 bg-green-600 rounded" />
                        <span className="text-gray-600">Completed: {member.completed}h</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="w-3 h-3 bg-blue-600 rounded" />
                        <span className="text-gray-600">Remaining: {member.allocated - member.completed}h</span>
                      </span>
                    </div>
                    <span className="text-gray-600">Efficiency: {member.efficiency}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Team Distribution Chart */}
        <div className="bg-white rounded-lg p-3">
          <h4 className="text-sm font-semibold text-gray-900 mb-2">Workload Distribution</h4>
          {(() => {
            const scale = Math.max(1, ...currentTeam.members.map(m => Math.max(m.allocated, m.capacity))) * 1.1;
            return (
              <div className="flex items-end justify-around h-48 px-3">
                {(currentTeam.members ?? []).map(member => {
                  const colors = getStatusColor(getWorkloadStatus(member));
                  return (
                    <div key={member.id} className="flex-1 flex flex-col items-center gap-2 max-w-16 h-full justify-end">
                      <div className="relative w-full h-full flex items-end">
                        <div
                          className={`w-full ${colors.bg} rounded-t`}
                          style={{ height: `${(member.allocated / scale) * 100}%`, minHeight: '2px' }}
                          title={`${member.allocated}h allocated of ${member.capacity}h`}
                        />
                        <div
                          className="absolute w-full border-t-2 border-dashed border-gray-400"
                          style={{ bottom: `${(member.capacity / scale) * 100}%` }}
                        />
                      </div>
                      <span className="text-xs text-gray-600 truncate w-full text-center" title={member.name}>
                        {(member.name ?? '').split(' ')[0]}
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })()}
          <div className="flex items-center justify-center gap-2 mt-3 pt-3 border-t border-gray-200">
            <span className="text-xs text-gray-600">--- each operator&apos;s capacity for the period</span>
          </div>
        </div>
      </div>
    );
  };

  const renderTasks = () => (
    <div className="space-y-2">
      <div className="bg-white rounded-lg p-3">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Active Tasks</h3>
        <div className="overflow-x-auto">
          <DataGrid emptyText={null}>
            <thead>
              <tr>
                <th>Task</th>
                <th>Assigned To</th>
                <th className="text-center">Progress</th>
                <th className="text-center">Priority</th>
                <th className="text-center">Due</th>
                <th className="text-center">Status</th>
              </tr>
            </thead>
            <tbody>
              {tasks.map(task => {
                const assignee = allMembers.find(m => m.id === task.assignedTo);
                const progress = task.estimatedHours > 0
                  ? Math.min(100, percentOf(task.completedHours, task.estimatedHours))
                  : 0;

                return (
                  <tr key={task.id}>
                    <td>
                      <p className="text-gray-900 font-medium">{task.name}</p>
                      <p className="text-xs text-gray-600">
                        {task.estimatedHours > 0 ? `${task.estimatedHours}h standard` : 'No standard time'}
                      </p>
                    </td>
                    <td>
                      {assignee && (
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center text-white text-xs font-semibold">
                            {(assignee.name ?? '').split(' ').map(n => n[0]).join('')}
                          </div>
                          <span className="text-gray-900">{assignee.name}</span>
                        </div>
                      )}
                    </td>
                    <td>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-blue-600 rounded-full"
                            style={{ width: `${progress}%` }}
                          />
                        </div>
                        <span className="text-gray-900">{progress}%</span>
                      </div>
                    </td>
                    <td className="text-center">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${task.priority === 'urgent' ? 'bg-red-600 text-white' :
                          task.priority === 'high' ? 'bg-orange-600 text-white' :
                            task.priority === 'medium' ? 'bg-yellow-600 text-white' :
                              'bg-gray-200 text-gray-900'
                        }`}>
                        {(task.priority ?? '').toUpperCase()}
                      </span>
                    </td>
                    <td className="text-center text-gray-900">
                      {task.dueDate ? task.dueDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                    </td>
                    <td className="text-center">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${task.status === 'completed' ? 'bg-green-600 text-white' :
                          task.status === 'in_progress' ? 'bg-blue-600 text-white' :
                            'bg-gray-200 text-gray-900'
                        }`}>
                        {(task.status ?? '').replace('_', ' ').toUpperCase()}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </DataGrid>
        </div>
      </div>
    </div>
  );

  return (
    <div className={`bg-white rounded-lg p-3 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div>
          <h2 className="text-base font-semibold text-gray-900">Workload Balance</h2>
          <p className="text-gray-600">
            Open and completed shop-floor operations per operator, by work centre
            {unassignedTasks > 0 ? ` · ${unassignedTasks} open operation${unassignedTasks === 1 ? '' : 's'} without an operator` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Timeframe Selector */}
          <select
            value={timeframe}
            onChange={e => onTimeframeChange(e.target.value as TimeframeType)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="day">Last 24 hours</option>
            <option value="week">Last 7 days</option>
            <option value="month">Last 30 days</option>
          </select>

          {/* View Tabs */}
          <div className="flex bg-white rounded-lg p-1">
            {[
              { id: 'overview', label: 'Overview', icon: '' },
              { id: 'detailed', label: 'Detailed', icon: '' },
              { id: 'tasks', label: 'Tasks', icon: '' },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setView(tab.id as typeof view)}
                className={`px-4 py-2 rounded-lg font-medium transition-colors ${view === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                  }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Team Selector (for detailed view) */}
      {view === 'detailed' && (
        <div className="flex gap-2 mb-2">
          {teams.map(team => (
            <button
              key={team.teamId}
              onClick={() => setSelectedTeam(team.teamId)}
              className={`px-4 py-2 rounded-lg font-medium transition-colors ${selectedTeam === team.teamId
                  ? 'bg-blue-600 text-white'
                  : 'bg-white text-gray-600 hover:text-gray-900'
                }`}
            >
              {team.teamName}
            </button>
          ))}
        </div>
      )}

      {/* Content */}
      {loading && teams.length === 0 ? (
        <div className="p-3 text-center text-gray-600">Loading shop-floor workload…</div>
      ) : teams.length === 0 ? (
        <div className="p-3 text-center text-gray-600">
          No operators found. Assign operators to work centres or log shop-floor operations to see workload here.
        </div>
      ) : (
        <>
          {view === 'overview' && renderOverview()}
          {view === 'detailed' && currentTeam && renderDetailed()}
          {view === 'tasks' && renderTasks()}
        </>
      )}

      {/* Rebalance Modal */}
      {showRebalanceModal && (
        <div className="fixed inset-0 bg-gray-950/40 flex items-center justify-center z-50 p-3">
          <div className="bg-white rounded-lg p-3 w-full max-w-lg">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Rebalance Workload</h3>

            <div className="mb-2">
              <label className="text-gray-600 text-sm">Transfer from</label>
              <div className="flex items-center gap-3 p-3 bg-gray-100 rounded-lg mt-1">
                <div className="w-10 h-10 bg-yellow-600 rounded-full flex items-center justify-center text-white font-semibold">
                  {(showRebalanceModal.from.name ?? '').split(' ').map(n => n[0]).join('')}
                </div>
                <div>
                  <p className="text-gray-900 font-medium">{showRebalanceModal.from.name}</p>
                  <p className="text-sm text-gray-600">
                    {showRebalanceModal.from.allocated}h / {showRebalanceModal.from.capacity}h
                  </p>
                </div>
              </div>
            </div>

            <div className="mb-2">
              <label className="text-gray-600 text-sm">Operation to move</label>
              <select
                value={showRebalanceModal.taskId ?? ''}
                onChange={e => setShowRebalanceModal({ ...showRebalanceModal, taskId: e.target.value || undefined })}
                className="h-8 w-full mt-1 rounded border border-gray-300 px-2 text-sm"
              >
                <option value="">Select an open operation…</option>
                {tasks
                  .filter(t => t.assignedTo === showRebalanceModal.from.id)
                  .map(t => (
                    <option key={t.id} value={t.id}>
                      {t.name}{t.estimatedHours > 0 ? ` (${t.estimatedHours}h)` : ''}
                    </option>
                  ))}
              </select>
            </div>

            <div className="mb-2">
              <label className="text-gray-600 text-sm">Transfer to</label>
              <div className="space-y-2 mt-1">
                {allMembers
                  .filter(m =>
                    m.id !== showRebalanceModal.from.id &&
                    getWorkloadStatus(m) === 'underloaded' &&
                    m.department === showRebalanceModal.from.department
                  )
                  .map(member => (
                    <button
                      key={member.id}
                      onClick={() => setShowRebalanceModal({ ...showRebalanceModal, to: member })}
                      className={`w-full flex items-center gap-3 p-3 rounded-lg transition-colors ${showRebalanceModal.to?.id === member.id
                          ? 'bg-blue-600'
                          : 'bg-gray-100 hover:bg-gray-200'
                        }`}
                    >
                      <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white font-semibold">
                        {(member.name ?? '').split(' ').map(n => n[0]).join('')}
                      </div>
                      <div className="text-left">
                        <p className="text-gray-900 font-medium">{member.name}</p>
                        <p className="text-sm text-gray-600">
                          {member.allocated}h / {member.capacity}h ({Math.round((member.capacity - member.allocated) * 10) / 10}h available)
                        </p>
                      </div>
                    </button>
                  ))}
              </div>
            </div>

            <div className="flex gap-3 mt-3">
              <button
                onClick={() => setShowRebalanceModal(null)}
                className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-900 font-medium rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  const task = tasks.find(t => t.id === showRebalanceModal.taskId);
                  if (task && showRebalanceModal.to && onReassign) {
                    await onReassign(task, showRebalanceModal.to);
                    setShowRebalanceModal(null);
                  }
                }}
                disabled={busy || !showRebalanceModal.to || !showRebalanceModal.taskId}
                className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-200 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors"
              >
                {busy ? 'Moving…' : 'Move operation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default WorkloadBalanceCharts;
