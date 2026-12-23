'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Target,
  ChevronDown,
  ChevronUp,
  Zap,
  Shield,
  Info,
} from 'lucide-react';

// Types
interface Task {
  id: string;
  name: string;
  workOrderNumber?: string;
  startDate: Date;
  endDate: Date;
  duration: number; // in days
  progress: number;
  dependencies: string[];
  assignee?: string;
  workCenter?: string;
  status: 'not-started' | 'in-progress' | 'completed' | 'delayed';
  slack: number; // float/slack time in days
  isCritical?: boolean;
  earlyStart?: Date;
  earlyFinish?: Date;
  lateStart?: Date;
  lateFinish?: Date;
}

interface CriticalPathHighlightProps {
  tasks: Task[];
  projectStartDate?: Date;
  projectEndDate?: Date;
  onTaskClick?: (taskId: string) => void;
  showGantt?: boolean;
  showNetwork?: boolean;
  highlightMode?: 'critical' | 'near-critical' | 'all';
}

/**
 * CriticalPathHighlight - Visualizes critical path in project schedules
 * Highlights tasks with zero slack that determine project duration
 */
export function CriticalPathHighlight({
  tasks,
  projectStartDate,
  projectEndDate,
  onTaskClick,
  showGantt = true,
  showNetwork = false,
  highlightMode: initialMode = 'critical',
}: CriticalPathHighlightProps) {
  const [highlightMode, setHighlightMode] = useState(initialMode);
  const [expandedView, setExpandedView] = useState(false);
  const [selectedTask, setSelectedTask] = useState<string | null>(null);


  // Calculate critical path statistics
  const stats = useMemo(() => {
    const criticalTasks = tasks.filter(t => t.isCritical);
    const nearCriticalTasks = tasks.filter(t => !t.isCritical && t.slack <= 2);
    const criticalDuration = criticalTasks.reduce((sum, t) => sum + (Number(t.duration) || 0), 0);
    const totalDuration = Math.max(...tasks.map(t => {
      const daysDiff = (t.endDate.getTime() - tasks[0].startDate.getTime()) / (1000 * 60 * 60 * 24);
      return daysDiff;
    }));

    const delayedCritical = criticalTasks.filter(t => t.status === 'delayed').length;
    const atRisk = criticalTasks.filter(t => t.progress < 50 && t.status === 'in-progress').length;

    return {
      criticalCount: criticalTasks.length,
      nearCriticalCount: nearCriticalTasks.length,
      totalTasks: tasks.length,
      criticalDuration,
      totalDuration: Math.round(totalDuration),
      delayedCritical,
      atRisk,
      criticalPath: criticalTasks.map(t => t.id),
    };
  }, [tasks]);

  // Get timeline range
  const timelineRange = useMemo(() => {
    const start = projectStartDate || new Date(Math.min(...tasks.map(t => t.startDate.getTime())));
    const end = projectEndDate || new Date(Math.max(...tasks.map(t => t.endDate.getTime())));
    const days: Date[] = [];

    const current = new Date(start);
    while (current <= end) {
      days.push(new Date(current));
      current.setDate(current.getDate() + 1);
    }

    return { start, end, days, totalDays: days.length };
  }, [tasks, projectStartDate, projectEndDate]);

  // Calculate task position on timeline
  const getTaskPosition = (task: Task) => {
    const startOffset = (task.startDate.getTime() - timelineRange.start.getTime()) / (1000 * 60 * 60 * 24);
    const duration = (task.endDate.getTime() - task.startDate.getTime()) / (1000 * 60 * 60 * 24);

    return {
      left: (startOffset / (timelineRange.totalDays || 1)) * 100,
      width: (duration / (timelineRange.totalDays || 1)) * 100,
    };
  };

  // Filter tasks based on highlight mode
  const filteredTasks = useMemo(() => {
    switch (highlightMode) {
      case 'critical':
        return tasks.filter(t => t.isCritical);
      case 'near-critical':
        return tasks.filter(t => t.isCritical || t.slack <= 2);
      default:
        return tasks;
    }
  }, [tasks, highlightMode]);

  const handleTaskClick = (taskId: string) => {
    setSelectedTask(selectedTask === taskId ? null : taskId);
    onTaskClick?.(taskId);
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700">
      {/* Header */}
      <div className="p-3 border-b border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-semibold text-gray-900 dark:text-white">Critical Path Analysis</h2>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                {stats.criticalCount} critical tasks • {stats.totalDuration} days total duration
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <select
              className="h-8 dark:bg-gray-700 text-gray-700 dark:text-gray-300 rounded border border-gray-300 px-2 text-sm"
              value={highlightMode}
              onChange={(e) => setHighlightMode(e.target.value as typeof highlightMode)}
            >
              <option value="critical">Critical Only</option>
              <option value="near-critical">Near Critical (≤2 days slack)</option>
              <option value="all">All Tasks</option>
            </select>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          <div className="dark:bg-red-900/20 rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center gap-2 mb-1">
              <Zap className="h-4 w-4 text-gray-400" />
              <span className="text-xs font-medium text-gray-600 dark:text-gray-600">Critical Tasks</span>
            </div>
            <div className="text-xl font-semibold text-gray-900">{stats.criticalCount}</div>
          </div>

          <div className="dark:bg-orange-900/20 rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center gap-2 mb-1">
              <AlertTriangle className="h-4 w-4 text-gray-400" />
              <span className="text-xs font-medium text-gray-600 dark:text-gray-600">Near Critical</span>
            </div>
            <div className="text-xl font-semibold text-gray-900">{stats.nearCriticalCount}</div>
          </div>

          <div className="dark:bg-blue-900/20 rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center gap-2 mb-1">
              <Calendar className="h-4 w-4 text-gray-400" />
              <span className="text-xs font-medium text-gray-600 dark:text-gray-600">Project Duration</span>
            </div>
            <div className="text-xl font-semibold text-gray-900">{stats.totalDuration} days</div>
          </div>

          <div className="dark:bg-purple-900/20 rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center gap-2 mb-1">
              <Target className="h-4 w-4 text-gray-400" />
              <span className="text-xs font-medium text-gray-600 dark:text-gray-600">At Risk</span>
            </div>
            <div className="text-xl font-semibold text-gray-900">{stats.atRisk}</div>
          </div>

          <div className="dark:bg-green-900/20 rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center gap-2 mb-1">
              <Shield className="h-4 w-4 text-gray-400" />
              <span className="text-xs font-medium text-gray-600 dark:text-gray-600">Total Float</span>
            </div>
            <div className="text-xl font-semibold text-gray-900">
              {tasks.reduce((sum, t) => sum + (Number(t.slack) || 0), 0)} days
            </div>
          </div>
        </div>
      </div>

      {/* Critical Path Info Banner */}
      <div className="px-3 py-2 bg-red-50 dark:bg-red-900/10 border-b border-red-100 dark:border-red-900/30">
        <div className="flex items-start gap-3">
          <Info className="w-4 h-4 text-red-500 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm text-red-800 dark:text-red-300">
              <strong>Critical Path:</strong> Tasks with zero slack that determine the minimum project duration.
              Any delay in these tasks will directly delay the project completion.
            </p>
          </div>
        </div>
      </div>

      {/* Gantt Chart View */}
      {showGantt && (
        <div className="p-3">
          <div className="overflow-x-auto">
            <div className="min-w-[900px]">
              {/* Timeline Header */}
              <div className="flex border-b border-gray-200 dark:border-gray-700 mb-2">
                <div className="w-64 flex-shrink-0 p-2 font-medium text-sm text-gray-700 dark:text-gray-300">
                  Task / Work Order
                </div>
                <div className="flex-1 relative">
                  <div className="flex">
                    {(timelineRange.days ?? []).filter((_, i) => i % 7 === 0).map((date, idx) => (
                      <div
                        key={idx}
                        className="flex-1 text-center text-xs text-gray-500 py-1 border-l border-gray-100 dark:border-gray-700"
                      >
                        {date.toLocaleDateString('en-GB', { month: 'short', day: 'numeric' })}
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Task Rows */}
              <div className="space-y-1">
                {(expandedView ? tasks : filteredTasks).map((task, idx) => {
                  const position = getTaskPosition(task);
                  const isSelected = selectedTask === task.id;

                  return (
                    <div
                      key={task.id}
                      onClick={() => handleTaskClick(task.id)}
                      className={`flex items-center hover:bg-gray-50 dark:hover:bg-gray-700/50 rounded-lg cursor-pointer transition-colors ${
                        isSelected ? 'bg-blue-50 dark:bg-blue-900/20' : ''
                      }`}
                    >
                      {/* Task Info */}
                      <div className={`w-64 flex-shrink-0 p-2 border-l-4 ${
                        task.isCritical
                          ? 'border-red-500 bg-red-50/50 dark:bg-red-900/10'
                          : task.slack <= 2
                          ? 'border-orange-400'
                          : 'border-gray-200 dark:border-gray-600'
                      }`}>
                        <div className="flex items-center gap-2">
                          {task.isCritical && <Zap className="w-3 h-3 text-red-500" />}
                          <span className="text-sm font-medium text-gray-900 dark:text-white truncate">
                            {task.name}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-xs text-gray-500">{task.workOrderNumber}</span>
                          <span className="text-xs text-gray-400">•</span>
                          <span className={`text-xs ${
                            task.slack === 0 ? 'text-red-600 font-medium' : 'text-gray-500'
                          }`}>
                            {task.slack === 0 ? 'No slack' : `${task.slack}d slack`}
                          </span>
                        </div>
                      </div>

                      {/* Gantt Bar */}
                      <div className="flex-1 relative h-10 px-2">
                        {/* Grid lines */}
                        <div className="absolute inset-0 flex">
                          {(timelineRange.days ?? []).filter((_, i) => i % 7 === 0).map((_, idx) => (
                            <div key={idx} className="flex-1 border-l border-gray-100 dark:border-gray-700" />
                          ))}
                        </div>

                        {/* Task Bar */}
                        <div
                          className={`absolute top-1 h-8 rounded-md flex items-center overflow-hidden ${
                            task.isCritical
                              ? 'bg-red-500'
                              : task.slack <= 2
                              ? 'bg-orange-400'
                              : 'bg-blue-400'
                          }`}
                          style={{
                            left: `${position.left}%`,
                            width: `${Math.max(position.width, 2)}%`,
                          }}
                        >
                          {/* Progress fill */}
                          <div
                            className="absolute inset-0 bg-white/30"
                            style={{ width: `${task.progress}%` }}
                          />

                          {/* Task label */}
                          <span className="relative px-2 text-xs font-medium text-white truncate">
                            {task.duration}d • {task.progress}%
                          </span>

                          {/* Critical indicator */}
                          {task.isCritical && (
                            <div className="absolute right-1 top-1/2 -translate-y-1/2">
                              <Zap className="w-3 h-3 text-white/80" />
                            </div>
                          )}
                        </div>

                        {/* Dependency arrows would go here */}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Show More/Less */}
              {filteredTasks.length !== tasks.length && (
                <button
                  onClick={() => setExpandedView(!expandedView)}
                  className="mt-3 flex items-center gap-2 text-sm text-blue-600 hover:text-blue-700"
                >
                  {expandedView ? (
                    <>
                      <ChevronUp className="w-4 h-4" />
                      Show Critical Path Only
                    </>
                  ) : (
                    <>
                      <ChevronDown className="w-4 h-4" />
                      Show All Tasks ({tasks.length - filteredTasks.length} more)
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Critical Path Chain */}
      <div className="px-3 pb-3">
        <h3 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Critical Path Chain</h3>
        <div className="flex items-center gap-2 overflow-x-auto pb-2">
          {tasks.filter(t => t.isCritical).map((task, idx, arr) => (
            <React.Fragment key={task.id}>
              <button
                onClick={() => handleTaskClick(task.id)}
                className={`flex-shrink-0 px-3 py-2 rounded-lg border-2 transition-colors ${
                  selectedTask === task.id
                    ? 'border-red-500 bg-red-50 dark:bg-red-900/20'
                    : 'border-red-200 dark:border-red-800 hover:border-red-400 bg-white dark:bg-gray-700'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Zap className="w-3 h-3 text-red-500" />
                  <span className="text-sm font-medium text-gray-900 dark:text-white">{task.name}</span>
                </div>
                <div className="text-xs text-gray-500 mt-0.5">{task.duration} days</div>
              </button>
              {idx < arr.length - 1 && (
                <ArrowRight className="w-4 h-4 text-red-400 flex-shrink-0" />
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Selected Task Details */}
      {selectedTask && (
        <div className="px-3 pb-3">
          {tasks.filter(t => t.id === selectedTask).map(task => (
            <div
              key={task.id}
              className={`p-3 rounded-lg border-l-4 ${
                task.isCritical
                  ? 'border-red-500 bg-red-50 dark:bg-red-900/10'
                  : 'border-blue-500 bg-blue-50 dark:bg-blue-900/10'
              }`}
            >
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="font-semibold text-gray-900 dark:text-white flex items-center gap-2">
                    {task.isCritical && <Zap className="w-4 h-4 text-red-500" />}
                    {task.name}
                  </h4>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                    {task.workOrderNumber} • {task.workCenter || 'General'}
                  </p>
                </div>
                <span className={`px-1.5 py-0.5 text-xs font-medium rounded ${
                  task.status === 'completed' ? 'bg-green-100 text-green-700' :
                  task.status === 'in-progress' ? 'bg-blue-100 text-blue-700' :
                  task.status === 'delayed' ? 'bg-red-100 text-red-700' :
                  'bg-gray-100 text-gray-700'
                }`}>
                  {(task.status ?? '').replace('-', ' ')}
                </span>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-3">
                <div>
                  <p className="text-xs text-gray-500">Duration</p>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">{task.duration} days</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Float/Slack</p>
                  <p className={`text-sm font-medium ${task.slack === 0 ? 'text-red-600' : 'text-gray-900 dark:text-white'}`}>
                    {task.slack} days
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Progress</p>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">{task.progress}%</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Assignee</p>
                  <p className="text-sm font-medium text-gray-900 dark:text-white">{task.assignee || '-'}</p>
                </div>
              </div>

              <div className="mt-3">
                <p className="text-xs text-gray-500 mb-1">Timeline</p>
                <p className="text-sm text-gray-700 dark:text-gray-300">
                  {task.startDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} → {task.endDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                </p>
              </div>

              {(task.dependencies ?? []).length > 0 && (
                <div className="mt-3">
                  <p className="text-xs text-gray-500 mb-1">Dependencies</p>
                  <div className="flex gap-2">
                    {(task.dependencies ?? []).map(depId => {
                      const depTask = tasks.find(t => t.id === depId);
                      return (
                        <span
                          key={depId}
                          className="px-2 py-0.5 text-xs bg-gray-100 dark:bg-gray-700 rounded"
                        >
                          {depTask?.name || depId}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Legend */}
      <div className="px-3 pb-3">
        <div className="flex flex-wrap gap-2 text-sm">
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-red-500" />
            <span className="text-gray-600 dark:text-gray-400">Critical (0 slack)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-orange-400" />
            <span className="text-gray-600 dark:text-gray-400">Near-Critical (≤2d slack)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-4 h-4 rounded bg-blue-400" />
            <span className="text-gray-600 dark:text-gray-400">Non-Critical</span>
          </div>
          <div className="flex items-center gap-2">
            <Zap className="w-4 h-4 text-red-500" />
            <span className="text-gray-600 dark:text-gray-400">Critical Path Indicator</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CriticalPathHighlight;
