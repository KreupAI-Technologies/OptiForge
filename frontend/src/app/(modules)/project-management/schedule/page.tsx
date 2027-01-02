'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { exportToCsv, printCurrentView } from '@/lib/export';
import { projectManagementService } from '@/services/ProjectManagementService';
import {
  ZoomIn,
  ZoomOut,
  Download,
  Filter,
  Plus,
  TrendingUp,
  Layers, Link2, CalendarClock,
  Target,
  Printer,
} from 'lucide-react';
import {
 ResourceLoadingModal,
 BaselineComparisonModal,
 AddTaskLinkModal,
} from '@/components/project-management/GanttChartModals';
import {
 AddMilestoneDialog,
 CriticalPathDialog,
 EditDatesDialog,
 EditDependenciesDialog,
 NO_FILTER,
 RescheduleDialog,
 ScheduleFilterDialog,
 type DependencyInput,
 type MilestoneInput,
 type RescheduleInput,
 type ScheduleFilter,
 type ScheduleTask,
} from '@/components/project-management/ScheduleDialogs';
import { followers, shiftDate, slackDays } from '@/lib/schedule-path';

type Task = ScheduleTask;

export default function ScheduleGanttPage() {
 const [tasks, setTasks] = useState<Task[]>([]);
 const [loading, setLoading] = useState(true);
 const [loadError, setLoadError] = useState<string | null>(null);
 const [submitting, setSubmitting] = useState(false);
 const [actionError, setActionError] = useState<string | null>(null);
 const [actionSuccess, setActionSuccess] = useState<string | null>(null);

 const refreshTasks = async () => {
  const rows = await projectManagementService.listScheduleTasks();
  setTasks(Array.isArray(rows) ? (rows as unknown as Task[]) : []);
 };

 useEffect(() => {
  let active = true;
  (async () => {
   setLoading(true);
   setLoadError(null);
   try {
    await refreshTasks();
   } catch (e) {
    if (active) setLoadError(e instanceof Error ? e.message : 'Failed to load schedule');
   } finally {
    if (active) setLoading(false);
   }
  })();
  return () => { active = false; };
 }, []);

 const runAction = async (fn: () => Promise<void>, success: string, close: () => void) => {
  setSubmitting(true);
  setActionError(null);
  setActionSuccess(null);
  try {
   await fn();
   await refreshTasks();
   setActionSuccess(success);
   close();
  } catch (err) {
   setActionError(err instanceof Error ? err.message : 'Action failed');
  } finally {
   setSubmitting(false);
  }
 };

 const [viewMode, setViewMode] = useState<'days' | 'weeks' | 'months'>('weeks');
 const [currentDate, setCurrentDate] = useState(() => new Date());
 const [filterPhase, setFilterPhase] = useState('All');
 const [filter, setFilter] = useState<ScheduleFilter>(NO_FILTER);

 // Modal states
 const [showAddMilestone, setShowAddMilestone] = useState(false);
 const [showEditDependencies, setShowEditDependencies] = useState(false);
 const [showResourceLoading, setShowResourceLoading] = useState(false);
 const [showTimelineFilter, setShowTimelineFilter] = useState(false);
 const [showBaselineComparison, setShowBaselineComparison] = useState(false);
 const [showCriticalPath, setShowCriticalPath] = useState(false);
 const [showAddTaskLink, setShowAddTaskLink] = useState(false);
 const [showEditDuration, setShowEditDuration] = useState(false);
 const [showReschedule, setShowReschedule] = useState(false);
 const [selectedTask, setSelectedTask] = useState<Task | null>(null);

 // The timeline spans the scheduled tasks (a week either side), or this quarter when there are none.
 const taskTimes = tasks.flatMap((t) => [t.startDate, t.endDate]).map((d) => new Date(d).getTime()).filter((n) => Number.isFinite(n));
 const projectStart = new Date((taskTimes.length ? Math.min(...taskTimes) : Date.now() - 30 * 86_400_000) - 7 * 86_400_000);
 const projectEnd = new Date((taskTimes.length ? Math.max(...taskTimes) : Date.now() + 60 * 86_400_000) + 7 * 86_400_000);
 const ZOOM: Array<'months' | 'weeks' | 'days'> = ['months', 'weeks', 'days'];
 const zoom = (dir: 1 | -1) => setViewMode((m) => ZOOM[Math.min(ZOOM.length - 1, Math.max(0, ZOOM.indexOf(m) + dir))]);

 // Generate timeline dates based on view mode
 const generateTimeline = () => {
  const timeline: Date[] = [];
  const current = new Date(projectStart);

  if (viewMode === 'days') {
   while (current <= projectEnd) {
    timeline.push(new Date(current));
    current.setDate(current.getDate() + 1);
   }
  } else if (viewMode === 'weeks') {
   while (current <= projectEnd) {
    timeline.push(new Date(current));
    current.setDate(current.getDate() + 7);
   }
  } else {
   while (current <= projectEnd) {
    timeline.push(new Date(current));
    current.setMonth(current.getMonth() + 1);
   }
  }

  return timeline;
 };

 const timeline = generateTimeline();

 const calculateBarPosition = (task: Task) => {
  const taskStart = new Date(task.startDate);
  const taskEnd = new Date(task.endDate);
  const totalDays = Math.ceil((projectEnd.getTime() - projectStart.getTime()) / (1000 * 60 * 60 * 24));
  const startOffset = Math.ceil((taskStart.getTime() - projectStart.getTime()) / (1000 * 60 * 60 * 24));
  const duration = Math.ceil((taskEnd.getTime() - taskStart.getTime()) / (1000 * 60 * 60 * 24));

  return {
   left: `${(startOffset / (totalDays || 1)) * 100}%`,
   width: `${(duration / (totalDays || 1)) * 100}%`,
  };
 };

 const formatDate = (date: Date, mode: 'days' | 'weeks' | 'months') => {
  if (mode === 'days') {
   return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
  } else if (mode === 'weeks') {
   return `Week ${Math.ceil((date.getTime() - projectStart.getTime()) / (1000 * 60 * 60 * 24 * 7)) + 1}`;
  } else {
   return date.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
  }
 };

 const getStatusColor = (status: string) => {
  switch (status) {
   case 'Completed': return 'bg-green-500';
   case 'In Progress': return 'bg-blue-500';
   case 'Delayed': return 'bg-red-500';
   case 'Not Started': return 'bg-gray-400';
   default: return 'bg-gray-400';
  }
 };

 const phases = Array.from(new Set(tasks.map(t => t.phase)));
 const slack = slackDays(tasks);
 const filteredTasks = tasks.filter(
  (t) =>
   (filterPhase === 'All' || t.phase === filterPhase) &&
   (!filter.phases.length || filter.phases.includes(t.phase)) &&
   (!filter.statuses.length || filter.statuses.includes(t.status)) &&
   (!filter.from || t.endDate >= filter.from) &&
   (!filter.to || t.startDate <= filter.to) &&
   (!filter.criticalOnly || slack.get(t.id) === 0) &&
   (filter.showMilestones || !t.milestoneCategory),
 );

 // Calculate today's position
 const today = new Date();
 const todayOffset = Math.ceil((today.getTime() - projectStart.getTime()) / (1000 * 60 * 60 * 24));
 const totalDays = Math.ceil((projectEnd.getTime() - projectStart.getTime()) / (1000 * 60 * 60 * 24));
 const todayPosition = `${(todayOffset / (totalDays || 1)) * 100}%`;

 // Modal handlers
 const handleAddMilestone = (m: MilestoneInput) =>
  runAction(
   () =>
    projectManagementService.createScheduleTask({
     name: m.name.trim(),
     startDate: m.date,
     endDate: m.date,
     progress: 0,
     assignee: '',
     dependencies: m.dependencies,
     phase: 'Milestone',
     status: 'Not Started',
     description: m.description,
     milestoneCategory: m.category,
     isCritical: m.critical,
    }).then(() => undefined),
   'Milestone added',
   () => setShowAddMilestone(false),
  );

 const handleEditDependencies = (d: DependencyInput) => {
  const task = selectedTask;
  if (!task) return;
  runAction(
   () => projectManagementService.updateScheduleTask(task.id, d).then(() => undefined),
   'Dependencies updated',
   () => { setShowEditDependencies(false); setSelectedTask(null); },
  );
 };

 const handleExport = () =>
  exportToCsv(
   'schedule',
   filteredTasks.map((t) => ({
    task: t.name,
    phase: t.phase,
    status: t.status,
    start: t.startDate,
    end: t.endDate,
    progress: t.progress,
    assignee: t.assignee,
    comesAfter: (t.dependencies ?? []).map((id) => tasks.find((x) => x.id === id)?.name ?? id).join('; '),
    slackDays: slack.get(t.id) ?? '',
   })),
  );

 const handleAddTaskLink = (link: any) => {
  // A task link is a dependency between two schedule tasks.
  const fromId = String(link?.fromTask ?? '');
  const toId = String(link?.toTask ?? '');
  const target = tasks.find((t) => t.id === toId);
  if (!target || !fromId || fromId === toId) { setActionError('Choose two different tasks to link.'); setShowAddTaskLink(false); return; }
  runAction(
   () =>
    projectManagementService.updateScheduleTask(target.id, {
     dependencies: Array.from(new Set([...(target.dependencies ?? []), fromId])),
     dependencyType: link?.linkType,
    }).then(() => undefined),
   'Task link added',
   () => setShowAddTaskLink(false)
  );
 };

 const handleEditDates = (dates: { startDate: string; endDate: string }) => {
  const task = selectedTask;
  if (!task) return;
  runAction(
   () => projectManagementService.updateScheduleTask(task.id, dates).then(() => undefined),
   'Dates updated',
   () => { setShowEditDuration(false); setSelectedTask(null); },
  );
 };

 const handleReschedule = ({ from, days, includeFollowers }: RescheduleInput) => {
  const open = tasks.filter((t) => t.status !== 'Completed');
  const first = open.filter((t) => t.startDate >= from).map((t) => t.id);
  const ids = includeFollowers ? followers(tasks, first) : new Set(first);
  const moved = open.filter((t) => ids.has(t.id));
  if (!moved.length) { setActionError('No unfinished task starts on or after that date.'); setShowReschedule(false); return; }
  runAction(
   async () => {
    for (const t of moved) {
     await projectManagementService.updateScheduleTask(t.id, { startDate: shiftDate(t.startDate, days), endDate: shiftDate(t.endDate, days) });
    }
   },
   `${moved.length} task(s) moved by ${days} day(s)`,
   () => setShowReschedule(false),
  );
 };

 const openEditDependencies = (task: Task) => {
  setSelectedTask(task);
  setShowEditDependencies(true);
 };

 const openEditDuration = (task: Task) => {
  setSelectedTask(task);
  setShowEditDuration(true);
 };

 return (
  <div className="w-full h-screen overflow-y-auto overflow-x-hidden">
   <div className="px-3 py-2 space-y-2">
    {loading && (
     <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading schedule…</div>
    )}
    {loadError && !loading && (
     <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>
    )}
    {!loading && !loadError && tasks.length === 0 && (
     <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">No scheduled tasks yet.</div>
    )}
    {tasks.length > 0 && filteredTasks.length === 0 && (
     <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">No task matches the filter.</div>
    )}
    {actionError && (
     <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>
    )}
    {actionSuccess && (
     <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{actionSuccess}</div>
    )}
    {/* Header Actions */}
    <div className="flex justify-between items-center mb-2">
     <div className="flex items-center gap-3">
      <Button
       onClick={() => setShowAddMilestone(true)}
       disabled={submitting}
      >
       <Plus />
       {submitting ? 'Saving…' : 'Add Milestone'}
      </Button>
      <Button
       variant="outline"
       onClick={() => setShowTimelineFilter(true)}
      >
       <Filter />
       Filter
      </Button>
      <Button
       variant="outline"
       onClick={() => setShowResourceLoading(true)}
      >
       <TrendingUp />
       Resource Loading
      </Button>
      <Button
       variant="outline"
       onClick={() => setShowBaselineComparison(true)}
      >
       <Layers />
       Baseline
      </Button>
      <Button variant="outline" onClick={() => setShowAddTaskLink(true)} disabled={submitting || tasks.length < 2}>
       <Link2 />
       Link Tasks
      </Button>
      <Button variant="outline" onClick={() => setShowReschedule(true)} disabled={submitting || !tasks.length}>
       <CalendarClock />
       Reschedule
      </Button>
     </div>
     <div className="flex items-center gap-3">
      <Button
       variant="outline"
       onClick={() => setShowCriticalPath(true)}
      >
       <Target />
       Critical Path
      </Button>
      <Button
       variant="outline"
       onClick={() => printCurrentView()}
      >
       <Printer />
       Print
      </Button>
      <Button
       variant="outline"
       onClick={handleExport}
      >
       <Download />
       Export
      </Button>
     </div>
    </div>

    {/* Controls */}
    <div className="bg-white rounded-lg border border-gray-200 p-3">
    <div className="flex items-center justify-between">
     <div className="flex items-center gap-2">
      {/* View Mode Toggle */}
      <div className="flex items-center gap-2 bg-gray-100 rounded-lg p-1">
       <button
        onClick={() => setViewMode('days')}
        className={`px-3 py-1 text-sm rounded-md transition-colors ${
         viewMode === 'days' ? 'bg-white text-blue-600 font-medium' : 'text-gray-600 hover:text-gray-900'
        }`}
       >
        Days
       </button>
       <button
        onClick={() => setViewMode('weeks')}
        className={`px-3 py-1 text-sm rounded-md transition-colors ${
         viewMode === 'weeks' ? 'bg-white text-blue-600 font-medium' : 'text-gray-600 hover:text-gray-900'
        }`}
       >
        Weeks
       </button>
       <button
        onClick={() => setViewMode('months')}
        className={`px-3 py-1 text-sm rounded-md transition-colors ${
         viewMode === 'months' ? 'bg-white text-blue-600 font-medium' : 'text-gray-600 hover:text-gray-900'
        }`}
       >
        Months
       </button>
      </div>

      {/* Phase Filter */}
      <select
       value={filterPhase}
       onChange={(e) => setFilterPhase(e.target.value)}
       className="h-8 rounded border border-gray-300 px-2 text-sm"
      >
       <option value="All">All Phases</option>
       {phases.map(phase => (
        <option key={phase} value={phase}>{phase}</option>
       ))}
      </select>
     </div>

     <div className="flex items-center gap-2">
      <Button variant="outline" onClick={() => zoom(-1)} disabled={viewMode === 'months'}>
       <ZoomOut />
       <span className="text-gray-700">Zoom Out</span>
      </Button>
      <Button variant="outline" onClick={() => zoom(1)} disabled={viewMode === 'days'}>
       <ZoomIn />
       <span className="text-gray-700">Zoom In</span>
      </Button>
     </div>
    </div>
   </div>

   {/* Gantt Chart */}
   <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
    <div className="overflow-x-auto">
     <div className="min-w-[1200px]">
      {/* Timeline Header */}
      <div className="flex border-b border-gray-200 bg-gray-50">
       {/* Task Name Column */}
       <div className="w-80 p-3 border-r border-gray-200 flex-shrink-0">
        <p className="text-xs font-medium text-gray-600">Task Name</p>
       </div>

       {/* Timeline Grid */}
       <div className="flex-1 relative">
        <div className="flex">
         {timeline.map((date, index) => (
          <div
           key={index}
           className="flex-1 p-2 text-center border-r border-gray-200 min-w-[60px]"
          >
           <p className="text-xs font-medium text-gray-600">
            {formatDate(date, viewMode)}
           </p>
          </div>
         ))}
        </div>
       </div>
      </div>

      {/* Task Rows */}
      <div className="relative">
       {filteredTasks.map((task, index) => (
        <div key={task.id} className="flex border-b border-gray-200 hover:bg-gray-50 transition-colors">
         {/* Task Info Column */}
         <div className="w-80 p-3 border-r border-gray-200 flex-shrink-0">
          <div>
           <p className="text-sm font-medium text-gray-900">{task.name}</p>
           <div className="flex items-center gap-2 mt-1">
            <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${
             task.status === 'Completed' ? 'bg-green-100 text-green-700' :
             task.status === 'In Progress' ? 'bg-blue-100 text-blue-700' :
             task.status === 'Delayed' ? 'bg-red-100 text-red-700' :
             'bg-gray-100 text-gray-700'
            }`}>
             {task.progress}%
            </span>
            <span className="text-xs text-gray-500">{task.assignee}</span>
            <button type="button" className="text-xs text-blue-600 hover:underline" onClick={() => openEditDuration(task)}>Dates</button>
            <button type="button" className="text-xs text-blue-600 hover:underline" onClick={() => openEditDependencies(task)}>Dependencies</button>
           </div>
          </div>
         </div>

         {/* Gantt Bar */}
         <div className="flex-1 relative p-2">
          {/* Background Grid */}
          <div className="absolute inset-0 flex">
           {timeline.map((_, idx) => (
            <div key={idx} className="flex-1 border-r border-gray-100 min-w-[60px]"></div>
           ))}
          </div>

          {/* Today Line */}
          {index === 0 && (
           <div
            className="absolute top-0 bottom-0 w-0.5 bg-red-500 z-10"
            style={{ left: todayPosition }}
           >
            <div className="absolute -top-2 left-1/2 -translate-x-1/2">
             <div className="bg-red-500 text-white text-xs px-2 py-0.5 rounded whitespace-nowrap">
              Today
             </div>
            </div>
           </div>
          )}

          {/* Task Bar */}
          <div className="relative h-8">
           <div
            className={`absolute h-8 rounded-lg ${getStatusColor(task.status)} `}
            style={calculateBarPosition(task)}
           >
            {/* Progress Indicator */}
            <div
             className="h-full bg-white bg-opacity-30 rounded-l-lg"
             style={{ width: `${task.progress}%` }}
            ></div>

            {/* Task Label */}
            <div className="absolute inset-0 flex items-center px-2">
             <span className="text-xs font-medium text-white truncate">
              {task.progress}%
             </span>
            </div>
           </div>

           {/* Dependencies */}
           {(task.dependencies ?? []).length > 0 && (
            <div className="absolute -left-2 top-1/2 -translate-y-1/2">
             <div className="w-2 h-2 bg-gray-400 rounded-full"></div>
            </div>
           )}
          </div>
         </div>
        </div>
       ))}
      </div>
     </div>
    </div>

    {/* Legend */}
    <div className="bg-gray-50 p-3 border-t border-gray-200">
     <div className="flex items-center gap-3 text-sm">
      <div className="flex items-center gap-2">
       <div className="w-4 h-4 bg-green-500 rounded"></div>
       <span className="text-gray-700">Completed</span>
      </div>
      <div className="flex items-center gap-2">
       <div className="w-4 h-4 bg-blue-500 rounded"></div>
       <span className="text-gray-700">In Progress</span>
      </div>
      <div className="flex items-center gap-2">
       <div className="w-4 h-4 bg-red-500 rounded"></div>
       <span className="text-gray-700">Delayed</span>
      </div>
      <div className="flex items-center gap-2">
       <div className="w-4 h-4 bg-gray-400 rounded"></div>
       <span className="text-gray-700">Not Started</span>
      </div>
      <div className="flex items-center gap-2 ml-auto">
       <div className="w-0.5 h-4 bg-red-500"></div>
       <span className="text-gray-700">Today</span>
      </div>
     </div>
    </div>
   </div>

   {/* Summary Stats */}
   <div className="grid grid-cols-4 gap-2">
    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <p className="text-sm text-gray-600">Total Tasks</p>
     <p className="text-xl font-semibold text-gray-900 mt-1">{tasks.length}</p>
    </div>
    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <p className="text-sm text-gray-600">Completed</p>
     <p className="text-xl font-semibold text-green-900 mt-1">
      {tasks.filter(t => t.status === 'Completed').length}
     </p>
    </div>
    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <p className="text-sm text-gray-600">In Progress</p>
     <p className="text-xl font-semibold text-gray-900 mt-1">
      {tasks.filter(t => t.status === 'In Progress').length}
     </p>
    </div>
    <div className="bg-white rounded-lg border border-gray-200 p-3">
     <p className="text-sm text-gray-600">Overall Progress</p>
     <p className="text-xl font-semibold text-gray-900 mt-1">
      {Math.round(tasks.reduce((sum, t) => sum + (Number(t.progress) || 0), 0) / (tasks.length || 1))}%
     </p>
    </div>
   </div>

   {/* Modals */}
   {showAddMilestone && (
    <AddMilestoneDialog tasks={tasks} onClose={() => setShowAddMilestone(false)} onAdd={handleAddMilestone} />
   )}
   {showEditDependencies && selectedTask && (
    <EditDependenciesDialog task={selectedTask} tasks={tasks} onClose={() => setShowEditDependencies(false)} onSave={handleEditDependencies} />
   )}
   {showEditDuration && selectedTask && (
    <EditDatesDialog task={selectedTask} onClose={() => setShowEditDuration(false)} onSave={handleEditDates} />
   )}
   {showTimelineFilter && (
    <ScheduleFilterDialog
     filter={filter}
     phases={phases}
     onClose={() => setShowTimelineFilter(false)}
     onApply={(f) => { setFilter(f); setShowTimelineFilter(false); }}
    />
   )}
   {showCriticalPath && <CriticalPathDialog tasks={tasks} onClose={() => setShowCriticalPath(false)} />}
   {showReschedule && <RescheduleDialog onClose={() => setShowReschedule(false)} onSave={handleReschedule} />}

   <ResourceLoadingModal
    isOpen={showResourceLoading}
    onClose={() => setShowResourceLoading(false)}
   />

   <BaselineComparisonModal
    isOpen={showBaselineComparison}
    onClose={() => setShowBaselineComparison(false)}
   />

   <AddTaskLinkModal
    tasks={tasks}
    isOpen={showAddTaskLink}
    onClose={() => setShowAddTaskLink(false)}
    onAdd={handleAddTaskLink}
   />

   </div>
  </div>
 );
}
