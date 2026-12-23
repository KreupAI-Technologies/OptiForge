'use client';

import { Button } from '@/components/ui/button';
import { dateText, percentOf } from '@/lib/date-text';
import React, { useState, useEffect } from 'react';
import { Search, Filter, Calendar, Clock, Users, Download, ChevronDown, ChevronRight } from 'lucide-react';
import { TimesheetService } from '@/services/timesheet.service';
import { exportToCsv } from '@/lib/export';

interface ProjectHours {
    id: string;
    projectName: string;
    projectCode: string;
    client: string;
    status: 'Active' | 'On Hold' | 'Completed';
    budgetHours: number;
    usedHours: number;
    remainingHours: number;
    teamSize: number;
    startDate: string;
    endDate: string;
    tasks: TaskHours[];
}

interface TaskHours {
    taskName: string;
    assignedTo: string;
    hours: number;
}

export default function ProjectHoursPage() {
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());
    const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));

    const [projects, setProjects] = useState<ProjectHours[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            setIsLoading(true); setLoadError(null);
            try {
                const raw = await TimesheetService.getTimesheets();
                const mapped: ProjectHours[] = (Array.isArray(raw) ? raw : []).map((r: any, i: number) => {
                    const budgetHours = r?.budgetHours ?? 0;
                    const usedHours = r?.usedHours ?? 0;
                    return {
                        id: String(r?.id ?? i),
                        projectName: r?.projectName ?? '',
                        projectCode: r?.projectCode ?? '',
                        client: r?.client ?? '',
                        status: (r?.status as ProjectHours['status']) ?? 'Active',
                        budgetHours,
                        usedHours,
                        remainingHours: r?.remainingHours ?? Math.max(0, budgetHours - usedHours),
                        teamSize: r?.teamSize ?? 0,
                        startDate: r?.startDate ?? '',
                        endDate: r?.endDate ?? '',
                        tasks: Array.isArray(r?.tasks) ? (r.tasks ?? []).map((t: any) => ({
                            taskName: t?.taskName ?? '',
                            assignedTo: t?.assignedTo ?? '',
                            hours: t?.hours ?? 0,
                        })) : [],
                    };
                });
                if (!cancelled) setProjects(mapped);
            } catch (e) {
                if (!cancelled) { setLoadError(e instanceof Error ? e.message : 'Failed to load'); setProjects([]); }
            } finally { if (!cancelled) setIsLoading(false); }
        })();
        return () => { cancelled = true; };
    }, []);

    const filteredProjects = projects.filter(project => {
        const matchesSearch = (project.projectName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (project.projectCode ?? '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'all' || project.status === statusFilter;
        return matchesSearch && matchesStatus;
    });

    const toggleExpand = (id: string) => {
        setExpandedProjects(prev => {
            const next = new Set(prev);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'Active': return 'bg-green-50 text-green-700';
            case 'On Hold': return 'bg-yellow-50 text-yellow-700';
            case 'Completed': return 'bg-blue-50 text-blue-700';
            default: return 'bg-gray-500/20 text-gray-600';
        }
    };

    const getProgressColor = (used: number, budget: number) => {
        const percentage = (used / budget) * 100;
        if (percentage >= 90) return 'bg-red-500';
        if (percentage >= 70) return 'bg-yellow-500';
        return 'bg-green-500';
    };

    const totalStats = {
        totalProjects: projects.length,
        activeProjects: projects.filter(p => p.status === 'Active').length,
        totalBudgetHours: projects.reduce((sum, p) => sum + (Number(p.budgetHours) || 0), 0),
        totalUsedHours: projects.reduce((sum, p) => sum + (Number(p.usedHours) || 0), 0)
    };

    return (
        <div className="p-3 bg-white">
            <div className="w-full space-y-2">
                {isLoading && (<div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading…</div>)}
                {loadError && !isLoading && (<div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900 flex items-center gap-3">
                            Project Hours
                        </h1>
                        <p className="text-gray-600 mt-1">Track time spent on projects</p>
                    </div>
                    <div className="flex gap-2">
                        <input
                            type="month"
                            value={selectedMonth}
                            onChange={(e) => setSelectedMonth(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        />
                        <Button
                            variant="outline"
                            onClick={() => exportToCsv(`project-hours-${selectedMonth}`, filteredProjects.map(({ tasks, ...p }) => ({ ...p, tasks: tasks.map((t) => `${t.taskName} (${t.assignedTo}): ${t.hours}h`).join('; ') })))}
                            disabled={filteredProjects.length === 0}
                        >
                            <Download />
                            Export
                        </Button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Total Projects</p>
                        <p className="text-xl font-semibold text-gray-900">{totalStats.totalProjects}</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Active Projects</p>
                        <p className="text-xl font-semibold text-gray-900">{totalStats.activeProjects}</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Budget Hours</p>
                        <p className="text-xl font-semibold text-gray-900">{totalStats.totalBudgetHours}h</p>
                    </div>
                    <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                        <p className="text-gray-600 text-sm">Hours Used</p>
                        <p className="text-xl font-semibold text-gray-900">{totalStats.totalUsedHours}h</p>
                        <p className="text-xs text-gray-600 mt-1">
                            {totalStats.totalBudgetHours > 0 ? percentOf(totalStats.totalUsedHours, totalStats.totalBudgetHours) : 0}% of budget
                        </p>
                    </div>
                </div>

                <div className="bg-white rounded-lg p-3 border border-gray-200 flex flex-wrap gap-2 items-center">
                    <div className="flex-1 min-w-[300px] relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600 w-4 h-4" />
                        <input
                            type="text"
                            placeholder="Search projects..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-8 w-full pl-8 placeholder-gray-400 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-gray-600" />
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-8 rounded border border-gray-300 px-2 text-sm"
                        >
                            <option value="all">All Status</option>
                            <option value="Active">Active</option>
                            <option value="On Hold">On Hold</option>
                            <option value="Completed">Completed</option>
                        </select>
                    </div>
                </div>

                <div className="space-y-2">
                    {filteredProjects.map((project) => {
                        const isExpanded = expandedProjects.has(project.id);
                        const usagePercentage = percentOf(project.usedHours, project.budgetHours);

                        return (
                            <div key={project.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden hover:border-gray-300">
                                <div
                                    className="p-3 cursor-pointer"
                                    onClick={() => toggleExpand(project.id)}
                                >
                                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                                        <div className="flex items-start gap-3">
                                            <div className="mt-1">
                                                {isExpanded ? (
                                                    <ChevronDown className="w-4 h-4 text-gray-600" />
                                                ) : (
                                                    <ChevronRight className="w-4 h-4 text-gray-600" />
                                                )}
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2 mb-1">
                                                    <h3 className="text-sm font-semibold text-gray-900">{project.projectName}</h3>
                                                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${getStatusColor(project.status)}`}>
                                                        {project.status}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-3 text-sm text-gray-600">
                                                    <span className="font-mono">{project.projectCode}</span>
                                                    <span>Client: {project.client}</span>
                                                    <div className="flex items-center gap-1">
                                                        <Users className="w-4 h-4" />
                                                        {project.teamSize} members
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-3">
                                            <div className="text-right">
                                                <p className="text-sm text-gray-600">Hours Used</p>
                                                <p className="text-xl font-semibold text-gray-900">
                                                    {project.usedHours}
                                                    <span className="text-sm text-gray-600 font-normal">/{project.budgetHours}h</span>
                                                </p>
                                            </div>
                                            <div className="w-32">
                                                <div className="flex justify-between text-xs mb-1">
                                                    <span className="text-gray-600">Progress</span>
                                                    <span className={`font-medium ${usagePercentage >= 90 ? 'text-red-700' : usagePercentage >= 70 ? 'text-yellow-700' : 'text-green-700'}`}>
                                                        {usagePercentage}%
                                                    </span>
                                                </div>
                                                <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                                                    <div
                                                        className={`h-full ${getProgressColor(project.usedHours, project.budgetHours)}`}
                                                        style={{ width: `${Math.min(usagePercentage, 100)}%` }}
                                                    ></div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {isExpanded && (
                                    <div className="border-t border-gray-200 p-3 bg-gray-100">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                            <div>
                                                <h4 className="text-gray-900 font-medium mb-2 flex items-center gap-2">
                                                    <Calendar className="w-4 h-4 text-gray-500" />
                                                    Project Timeline
                                                </h4>
                                                <div className="space-y-2 text-sm">
                                                    <div className="flex justify-between">
                                                        <span className="text-gray-600">Start Date</span>
                                                        <span className="text-gray-900">{dateText(project.startDate)}</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span className="text-gray-600">End Date</span>
                                                        <span className="text-gray-900">{dateText(project.endDate)}</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span className="text-gray-600">Remaining Hours</span>
                                                        <span className="text-green-700 font-medium">{project.remainingHours}h</span>
                                                    </div>
                                                </div>
                                            </div>

                                            <div>
                                                <h4 className="text-gray-900 font-medium mb-2 flex items-center gap-2">
                                                    <Clock className="w-4 h-4 text-gray-500" />
                                                    Task Breakdown
                                                </h4>
                                                <div className="space-y-2">
                                                    {(project.tasks ?? []).map((task, index) => (
                                                        <div key={index} className="flex items-center justify-between text-sm">
                                                            <div>
                                                                <span className="text-gray-900">{task.taskName}</span>
                                                                <span className="text-gray-500 ml-2">({task.assignedTo})</span>
                                                            </div>
                                                            <span className="text-blue-700 font-medium">{task.hours}h</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
