'use client';

import { dateText, percentOf } from '@/lib/date-text';
import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { exportToCsv } from '@/lib/export';
import {
    Search,
    Filter,
    Plus,
    FolderKanban,
    Calendar,
    Users,
    DollarSign,
    AlertCircle,
    CheckCircle,
    Clock,
    TrendingUp,
    Eye,
    Edit,
    MoreVertical,
    Package,
    MapPin,
    Download,
    Copy,
    Archive,
    UserPlus,
    StickyNote,
    BarChart3,
} from 'lucide-react';
import { useProjectContext } from '@/context/ProjectContext';
import {
    AdvancedFilterModal,
    BulkUpdateModal,
    CloneProjectModal,
    QuickViewModal,
    AssignManagerModal,
    ExportProjectsModal,
    ArchiveProjectModal,
    ProjectTimelineModal,
    TeamMembersModal,
    QuickNotesModal,
} from '@/components/project-management/ProjectListModals';
import { ProjectRoadmapModal } from '@/components/project-management/ProjectRoadmapModal';
import { WorkflowQuickActions } from '@/components/project-management/WorkflowQuickActions';
import {
    projectPortfolioService,
    ProjectRow,
    STATUS_LABEL,
    STATUS_VALUE,
    PRIORITY_LABEL,
    PRIORITY_VALUE,
} from '@/services/project-portfolio.service';
import { DocumentControlWidget } from '@/components/project-management/DocumentControlWidget';

interface Project {
    id: string;
    projectNumber: string;
    projectName: string;
    projectType: 'Commercial Kitchen' | 'Cold Room' | 'Switchgear' | 'HVAC System' | 'Modular Kitchen';
    customer: string;
    location: string;
    salesOrderNumber: string;
    projectManager: string;
    startDate: string;
    endDate: string;
    actualEndDate?: string;
    status: 'Planning' | 'In Progress' | 'On Hold' | 'Delayed' | 'Completed' | 'Cancelled' | 'Archived';
    rawStatus: string;
    progress: number;
    budget: number;
    actualCost: number;
    phase: string;
    priority: 'P1' | 'P2' | 'P3';
    awardDate?: string;
    clientContactPerson?: string;
    clientContactEmail?: string;
    handoverStatus?: 'pending' | 'approved' | 'rejected' | 'n/a';
    team: number;
    deliverables: number;
    completedDeliverables: number;
}

export default function ProjectsListPage() {
    const { loadProject, activeProject, clearProject } = useProjectContext();
    const [projects, setProjects] = useState<Project[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('All');
    const [typeFilter, setTypeFilter] = useState('All');
    const [priorityFilter, setPriorityFilter] = useState('All');
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    const [scope, setScope] = useState<'active' | 'archived'>('active');
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [advanced, setAdvanced] = useState<any | null>(null);

    const toRow = (p: ProjectRow): Project => {
        const label = STATUS_LABEL[p.status] ?? p.status ?? 'Planning';
        const overdue = p.endDate && new Date(p.endDate) < new Date() && (p.status === 'active' || p.status === 'planning');
        return {
            id: p.id,
            projectNumber: p.projectCode || p.id.slice(0, 8),
            projectName: p.name,
            projectType: (p.projectType as Project['projectType']) || 'Commercial Kitchen',
            customer: p.clientName || '',
            location: p.location || '',
            salesOrderNumber: p.salesOrderId || '',
            projectManager: p.projectManagerId || 'Unassigned',
            startDate: p.startDate || '',
            endDate: p.endDate || '',
            status: (overdue ? 'Delayed' : label) as Project['status'],
            rawStatus: p.status,
            progress: Number(p.progress) || 0,
            budget: p.budgetAllocated,
            actualCost: p.budgetSpent,
            phase: p.metadata?.phase || label,
            priority: (PRIORITY_LABEL[p.priority] ?? 'P2') as Project['priority'],
            awardDate: p.awardDate,
            clientContactPerson: p.clientContactPerson,
            clientContactEmail: p.clientContactEmail,
            handoverStatus: p.handoverStatus as Project['handoverStatus'],
            team: 0,
            deliverables: 0,
            completedDeliverables: 0,
        };
    };

    const reload = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            setProjects((await projectPortfolioService.list(scope)).map(toRow));
        } catch (e) {
            setError((e as Error).message);
            setProjects([]);
        } finally {
            setLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [scope]);

    useEffect(() => {
        reload();
        setSelectedProjects([]);
    }, [reload]);

    /** Runs a project action, reports the outcome and reloads the list. */
    const act = async (label: string, fn: () => Promise<unknown>) => {
        setError(null);
        try {
            await fn();
            setNotice(label);
            await reload();
        } catch (e) {
            setError((e as Error).message);
        }
    };

    // Modal states
    const [showAdvancedFilter, setShowAdvancedFilter] = useState(false);
    const [showBulkUpdate, setShowBulkUpdate] = useState(false);
    const [showCloneProject, setShowCloneProject] = useState(false);
    const [showQuickView, setShowQuickView] = useState(false);
    const [showAssignManager, setShowAssignManager] = useState(false);
    const [showExport, setShowExport] = useState(false);
    const [showArchive, setShowArchive] = useState(false);
    const [showTimeline, setShowTimeline] = useState(false);
    const [showTeamMembers, setShowTeamMembers] = useState(false);
    const [showQuickNotes, setShowQuickNotes] = useState(false);
    const [showRoadmap, setShowRoadmap] = useState(false);
    const [selectedProject, setSelectedProject] = useState<Project | null>(null);
    const [selectedProjects, setSelectedProjects] = useState<Project[]>([]);

    // Load project into global context when selected locally
    useEffect(() => {
        if (selectedProject) {
            loadProject({
                id: selectedProject.id,
                name: selectedProject.projectName,
                projectType: selectedProject.projectType,
                customerName: selectedProject.customer,
                status: selectedProject.status
            });
        }
    }, [selectedProject, loadProject]);

    // Calculate statistics
    const stats = {
        total: projects.length,
        inProgress: projects.filter(p => p.status === 'In Progress').length,
        delayed: projects.filter(p => p.status === 'Delayed').length,
        completed: projects.filter(p => p.status === 'Completed').length,
        totalBudget: projects.reduce((sum, p) => sum + (Number(p.budget) || 0), 0),
        totalActualCost: projects.reduce((sum, p) => sum + (Number(p.actualCost) || 0), 0),
    };

    /** The Advanced Filter dialog's criteria (empty fields are ignored). */
    const matchesAdvanced = (p: Project) => {
        const f = advanced;
        if (!f) return true;
        const inRange = (v: number, r: { min?: string; max?: string }) =>
            (!r?.min || v >= Number(r.min)) && (!r?.max || v <= Number(r.max));
        const inDates = (d: string, r: { from?: string; to?: string }) =>
            (!r?.from || (d && d >= r.from)) && (!r?.to || (d && d.slice(0, 10) <= r.to));
        const inList = (v: string, list: string[]) => !list?.length || list.includes(v);
        return (
            inRange(p.budget, f.budget) &&
            inRange(p.progress, f.progress) &&
            inDates(p.startDate, f.startDate) &&
            inDates(p.endDate, f.endDate) &&
            inList(p.status, f.statuses) &&
            inList(p.projectType, f.types) &&
            inList(p.priority, f.priorities) &&
            inList(p.projectManager, f.managers) &&
            inList(p.customer, f.customers) &&
            inList(p.location, f.locations)
        );
    };
    const distinct = (vals: string[]) => Array.from(new Set(vals.filter((v) => v && v !== 'Unassigned'))).sort();

    // Filter projects
    const filteredProjects = projects.filter(project => {
        const matchesSearch =
            (project.projectName ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (project.projectNumber ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (project.customer ?? '').toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'All' || project.status === statusFilter;
        const matchesType = typeFilter === 'All' || project.projectType === typeFilter;
        const matchesPriority = priorityFilter === 'All' || project.priority === priorityFilter;
        return matchesSearch && matchesStatus && matchesType && matchesPriority && matchesAdvanced(project);
    });

    // Pagination
    const totalPages = Math.ceil(filteredProjects.length / itemsPerPage);
    const startIndex = (currentPage - 1) * itemsPerPage;
    const paginatedProjects = filteredProjects.slice(startIndex, startIndex + itemsPerPage);

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'Completed': return 'bg-green-100 text-green-700';
            case 'In Progress': return 'bg-blue-100 text-blue-700';
            case 'Planning': return 'bg-purple-100 text-purple-700';
            case 'Delayed': return 'bg-red-100 text-red-700';
            case 'On Hold': return 'bg-yellow-100 text-yellow-700';
            case 'Cancelled': return 'bg-gray-100 text-gray-700';
            default: return 'bg-gray-100 text-gray-700';
        }
    };

    const getHandoverStatusColor = (status: string) => {
        switch (status) {
            case 'approved': return 'bg-emerald-100 text-emerald-700 border-emerald-200';
            case 'pending': return 'bg-amber-100 text-amber-700 border-amber-200';
            case 'rejected': return 'bg-rose-100 text-rose-700 border-rose-200';
            case 'n/a': return 'bg-slate-100 text-slate-700 border-slate-200';
            default: return 'bg-gray-100 text-gray-700 border-gray-200';
        }
    };

    const getPriorityColor = (priority: string) => {
        switch (priority) {
            case 'P1': return 'bg-red-100 text-red-700';
            case 'P2': return 'bg-orange-100 text-orange-700';
            case 'P3': return 'bg-yellow-100 text-yellow-700';
            default: return 'bg-gray-100 text-gray-700';
        }
    };

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'INR',
            minimumFractionDigits: 0,
        }).format(amount);
    };

    const formatDate = (dateString: string) => {
        if (!dateString) return '—';
        return dateText(dateString, 'en-IN', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
        });
    };

    // Modal handlers: each one calls the projects API.
    const handleAdvancedFilter = (filters: any) => {
        setAdvanced(filters);
        setCurrentPage(1);
        setShowAdvancedFilter(false);
    };

    const handleBulkUpdate = (updates: { status?: string; priority?: string; manager?: string; notes?: string }) =>
        act(`${selectedProjects.length} project(s) updated`, async () => {
            const res = await projectPortfolioService.bulkUpdate({
                ids: selectedProjects.map((p) => p.id),
                status: updates.status ? STATUS_VALUE[updates.status] ?? (updates.status ?? '').toLowerCase().replace(/\s+/g, '_') : undefined,
                priority: updates.priority ? PRIORITY_VALUE[updates.priority] ?? (updates.priority ?? '').toLowerCase() : undefined,
                projectManager: updates.manager || undefined,
                notes: updates.notes || undefined,
            });
            setShowBulkUpdate(false);
            setSelectedProjects([]);
            if ((res.failed ?? []).length) throw new Error(`${(res.done ?? []).length} updated; ${(res.failed ?? []).length} failed: ${(res.failed ?? []).map((f) => f.error).join('; ')}`);
        });

    const handleCloneProject = (options: { newProjectName: string; newProjectNumber?: string; includeBudget?: boolean; adjustDates?: boolean; newStartDate?: string }) =>
        selectedProject &&
        act(`Cloned as ${options.newProjectName}`, async () => {
            await projectPortfolioService.clone(selectedProject.id, {
                name: options.newProjectName,
                projectCode: options.newProjectNumber || undefined,
                includeBudget: options.includeBudget,
                newStartDate: options.adjustDates && options.newStartDate ? options.newStartDate : undefined,
            });
            setShowCloneProject(false);
        });

    const handleAssignManager = (manager: string, notes: string) =>
        selectedProject &&
        act(`${manager} now manages ${selectedProject.projectName}`, async () => {
            await projectPortfolioService.assignManager(selectedProject.id, manager, notes);
            setShowAssignManager(false);
        });

    const handleExport = (options: any) => {
        exportToCsv('projects', (selectedProjects.length ? selectedProjects : filteredProjects) as unknown as Record<string, unknown>[]);
        setShowExport(false);
    };

    const handleArchive = (reason: string, _preserveData: boolean) =>
        selectedProject &&
        act(`${selectedProject.projectName} archived`, async () => {
            await projectPortfolioService.archive(selectedProject.id, reason);
            setShowArchive(false);
        });

    const handleRestore = (project: Project) =>
        act(`${project.projectName} restored`, () => projectPortfolioService.restore(project.id));

    const handleDelete = (project: Project) => {
        if (!window.confirm(`Delete ${project.projectName}? This cannot be undone.`)) return;
        act(`${project.projectName} deleted`, () => projectPortfolioService.remove(project.id));
    };

    const handleSaveNote = async (note: { text: string; category: string; pinned: boolean }) => {
        if (!selectedProject) return;
        const saved = await projectPortfolioService.addNote(selectedProject.id, note);
        return saved.metadata?.notes ?? [];
    };

    const handleDeleteNote = async (noteId: string) => {
        if (!selectedProject) return;
        const saved = await projectPortfolioService.removeNote(selectedProject.id, noteId);
        return saved.metadata?.notes ?? [];
    };

    const toggleSelected = (project: Project) =>
        setSelectedProjects((prev) =>
            prev.some((p) => p.id === project.id) ? prev.filter((p) => p.id !== project.id) : [...prev, project],
        );

    const openQuickView = (project: Project) => {
        setSelectedProject(project);
        setShowQuickView(true);
    };

    const openCloneModal = (project: Project) => {
        setSelectedProject(project);
        setShowCloneProject(true);
    };

    const openAssignManager = (project: Project) => {
        setSelectedProject(project);
        setShowAssignManager(true);
    };

    const openArchiveModal = (project: Project) => {
        setSelectedProject(project);
        setShowArchive(true);
    };

    const openTimelineModal = (project: Project) => {
        setSelectedProject(project);
        setShowTimeline(true);
    };

    const openTeamMembersModal = (project: Project) => {
        setSelectedProject(project);
        setShowTeamMembers(true);
    };

    const openQuickNotesModal = (project: Project) => {
        setSelectedProject(project);
        setShowQuickNotes(true);
    };

    const openRoadmapModal = (project: Project) => {
        setSelectedProject(project);
        setShowRoadmap(true);
    };

    return (
        <div className="w-full min-h-screen px-3 py-2 space-y-3">
            {error && <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</div>}
            {notice && (
                <div className="flex justify-between text-sm bg-green-50 border border-green-200 text-green-800 rounded px-3 py-2">
                    <span>{notice}</span>
                    <button onClick={() => setNotice(null)}>✕</button>
                </div>
            )}
            {/* One-Line Header: Actions & Filters */}
            <div className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-lg border border-gray-200 shadow-sm relative z-10">
                {/* Search */}
                <div className="relative flex-1 min-w-[200px]">
                    <Search className="absolute left-2.5 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
                    <input
                        type="text"
                        placeholder="Search projects..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-8 pr-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    />
                </div>

                {/* Filters */}
                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                    <option value="All">All Status</option>
                    <option value="Planning">Planning</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Delayed">Delayed</option>
                    <option value="On Hold">On Hold</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                </select>

                <select
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                    <option value="All">All Types</option>
                    <option value="Commercial Kitchen">Kitchen</option>
                    <option value="Cold Room">Cold Room</option>
                    <option value="Switchgear">Switchgear</option>
                    <option value="HVAC System">HVAC</option>
                    <option value="Modular Kitchen">Modular</option>
                </select>

                <select
                    value={priorityFilter}
                    onChange={(e) => setPriorityFilter(e.target.value)}
                    className="px-2 py-1.5 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                    <option value="All">All Priority</option>
                    <option value="P1">P1 - High</option>
                    <option value="P2">P2 - Med</option>
                    <option value="P3">P3 - Low</option>
                </select>

                <div className="flex items-center gap-1.5 ml-auto">
                    <button
                        onClick={() => setScope(scope === 'active' ? 'archived' : 'active')}
                        className={`flex items-center gap-1.5 border px-2.5 py-1.5 text-sm rounded-lg transition-colors ${scope === 'archived' ? 'bg-gray-800 text-white border-gray-800' : 'bg-white border-gray-300 text-gray-700 hover:bg-gray-50'}`}
                        title="Show archived projects"
                    >
                        <Archive className="w-4 h-4" />
                        <span className="hidden xl:inline">{scope === 'archived' ? 'Archived' : 'Active'}</span>
                    </button>
                    {advanced && (
                        <button
                            onClick={() => setAdvanced(null)}
                            className="px-2.5 py-1.5 text-sm rounded-lg bg-blue-50 text-blue-700 border border-blue-200"
                            title="Clear advanced filters"
                        >
                            Filters on ✕
                        </button>
                    )}
                    <button
                        onClick={() => setShowAdvancedFilter(true)}
                        className="flex items-center gap-1.5 bg-white border border-gray-300 text-gray-700 px-2.5 py-1.5 text-sm rounded-lg hover:bg-gray-50 transition-colors"
                        title="Advanced Filters"
                    >
                        <Filter className="w-4 h-4" />
                        <span className="hidden xl:inline">Filters</span>
                    </button>

                    <button
                        onClick={() => setShowExport(true)}
                        className="flex items-center gap-1.5 bg-white border border-gray-300 text-gray-700 px-2.5 py-1.5 text-sm rounded-lg hover:bg-gray-50 transition-colors"
                        title="Export"
                    >
                        <Download className="w-4 h-4" />
                        <span className="hidden xl:inline">Export</span>
                    </button>

                    {selectedProjects.length > 0 && (
                        <button
                            onClick={() => setShowBulkUpdate(true)}
                            className="flex items-center gap-1.5 bg-purple-600 text-white px-2.5 py-1.5 text-sm rounded-lg hover:bg-purple-700 transition-colors"
                        >
                            <Edit className="w-4 h-4" />
                            <span>Update ({selectedProjects.length})</span>
                        </button>
                    )}

                    <Link
                        href="/project-management/create-enhanced"
                        className="flex items-center gap-1.5 bg-blue-600 text-white px-3 py-1.5 text-sm font-semibold rounded-lg hover:bg-blue-700 transition-colors shadow-sm"
                    >
                        <Plus className="w-4 h-4" />
                        <span>New Project</span>
                    </Link>
                </div>
            </div>

            {/* Statistics Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-tight">Total Projects</p>
                            <p className="text-xl font-black text-gray-900 leading-none mt-1">{stats.total}</p>
                        </div>
                        <div className="w-8 h-8 bg-blue-50 rounded flex items-center justify-center">
                            <FolderKanban className="w-4 h-4 text-blue-600" />
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-tight">In Progress</p>
                            <p className="text-xl font-black text-blue-900 leading-none mt-1">{stats.inProgress}</p>
                        </div>
                        <div className="w-8 h-8 bg-blue-50 rounded flex items-center justify-center">
                            <Clock className="w-4 h-4 text-blue-600" />
                        </div>
                    </div>
                    <p className="text-[10px] text-red-500 font-bold mt-1">{stats.delayed} delayed items</p>
                </div>

                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-tight">Total Budget</p>
                            <p className="text-xl font-black text-emerald-700 leading-none mt-1">{formatCurrency(stats.totalBudget)}</p>
                        </div>
                        <div className="w-8 h-8 bg-emerald-50 rounded flex items-center justify-center">
                            <DollarSign className="w-4 h-4 text-emerald-600" />
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-3">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-[11px] font-bold text-gray-500 uppercase tracking-tight">Completion</p>
                            <p className="text-xl font-black text-green-900 leading-none mt-1">
                                {percentOf(stats.completed, stats.total)}%
                            </p>
                        </div>
                        <div className="w-8 h-8 bg-green-50 rounded flex items-center justify-center">
                            <CheckCircle className="w-4 h-4 text-green-600" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Workflow Quick Actions - Enhanced Forms Navigation */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                <div className="lg:col-span-2">
                    <WorkflowQuickActions variant="compact" />
                </div>
                <div>
                    <DocumentControlWidget projectId={activeProject?.id || ''} />
                </div>
            </div>


            {/* Projects Table */}
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden relative z-0">
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-3 py-2 w-8">
                                    <input
                                        type="checkbox"
                                        aria-label="Select all on this page"
                                        checked={paginatedProjects.length > 0 && paginatedProjects.every((p) => selectedProjects.some((s) => s.id === p.id))}
                                        onChange={(e) =>
                                            setSelectedProjects(e.target.checked
                                                ? [...selectedProjects, ...paginatedProjects.filter((p) => !selectedProjects.some((s) => s.id === p.id))]
                                                : selectedProjects.filter((s) => !paginatedProjects.some((p) => p.id === s.id)))
                                        }
                                    />
                                </th>
                                <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wider">Project Details</th>
                                <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wider">Client & PM</th>
                                <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wider">Schedule</th>
                                <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wider">Status & Progress</th>
                                <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wider">Handover Gate</th>
                                <th className="px-3 py-2 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wider">Financials</th>
                                <th className="px-3 py-2 text-right text-[10px] font-bold text-gray-500 uppercase tracking-wider">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {paginatedProjects.map((project) => (
                                <tr key={project.id} className="hover:bg-gray-50">
                                    <td className="px-3 py-2">
                                        <input
                                            type="checkbox"
                                            aria-label={`Select ${project.projectName}`}
                                            checked={selectedProjects.some((s) => s.id === project.id)}
                                            onChange={() => toggleSelected(project)}
                                        />
                                    </td>
                                    <td className="px-3 py-2">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 bg-blue-50 rounded flex items-center justify-center flex-shrink-0">
                                                <Package className="w-4 h-4 text-blue-600" />
                                            </div>
                                            <div>
                                                <div className="text-sm font-bold text-gray-900 leading-tight truncate max-w-[200px]">{project.projectName}</div>
                                                <div className="flex items-center gap-1.5 mt-0.5">
                                                    <span className="text-[10px] font-black text-gray-400">{project.projectNumber}</span>
                                                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${getPriorityColor(project.priority)}`}>{project.priority}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-3 py-2">
                                        <div className="text-sm font-semibold text-gray-800 leading-tight">{project.customer}</div>
                                        <div className="text-[10px] text-gray-500 font-medium">PM: {project.projectManager}</div>
                                    </td>
                                    <td className="px-3 py-2">
                                        <div className="text-xs font-bold text-gray-700">{formatDate(project.startDate)}</div>
                                        <div className="text-[10px] text-gray-400 uppercase font-black tracking-tighter">to {formatDate(project.endDate)}</div>
                                        {project.awardDate && (
                                            <div className="mt-1 text-[10px] text-blue-600 font-bold bg-blue-50 px-1.5 py-0.5 rounded-sm inline-block">
                                                Awarded: {formatDate(project.awardDate)}
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-3 py-2">
                                        <div className="flex items-center gap-2">
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${getStatusColor(project.status)}`}>
                                                {project.status}
                                            </span>
                                            <span className="text-xs font-black text-gray-900">{project.progress}%</span>
                                        </div>
                                        <div className="w-24 bg-gray-100 rounded-full h-1 mt-1">
                                            <div className="bg-blue-600 h-1 rounded-full" style={{ width: `${project.progress}%` }}></div>
                                        </div>
                                    </td>
                                    <td className="px-3 py-2">
                                        <div className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-black uppercase ${getHandoverStatusColor(project.handoverStatus || 'pending')}`}>
                                            {project.handoverStatus === 'approved' && <CheckCircle className="w-2.5 h-2.5" />}
                                            {project.handoverStatus || 'pending'}
                                        </div>
                                    </td>
                                    <td className="px-3 py-2">
                                        <div className="text-xs font-black text-emerald-700">{formatCurrency(project.budget)}</div>
                                        <div className="text-[10px] text-gray-500 font-bold">{formatCurrency(project.actualCost)} spent</div>
                                    </td>
                                    <td className="px-3 py-2 text-right">
                                        <div className="flex items-center justify-end gap-1">
                                            <button onClick={() => openQuickView(project)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded-md transition-colors" title="Quick View">
                                                <Eye className="w-3.5 h-3.5" />
                                            </button>
                                            <Link href={`/project-management/edit/${project.id}`} className="p-1.5 text-gray-600 hover:bg-gray-100 rounded-md transition-colors" title="Edit">
                                                <Edit className="w-3.5 h-3.5" />
                                            </Link>
                                            <button onClick={() => openTimelineModal(project)} className="p-1.5 text-purple-600 hover:bg-purple-50 rounded-md transition-colors" title="Timeline">
                                                <Calendar className="w-3.5 h-3.5" />
                                            </button>
                                            <button onClick={() => openTeamMembersModal(project)} className="p-1.5 text-orange-600 hover:bg-orange-50 rounded-md transition-colors" title="Team">
                                                <Users className="w-3.5 h-3.5" />
                                            </button>
                                            <div className="relative group">
                                                <button
                                                    onClick={(e) => (e.currentTarget as HTMLButtonElement).focus()}
                                                    className="p-1.5 text-gray-400 hover:bg-gray-100 rounded-md transition-colors"
                                                    title="More actions"
                                                >
                                                    <MoreVertical className="w-3.5 h-3.5" />
                                                </button>
                                                {/* Action Dropdown */}
                                                <div className="absolute right-0 top-full mt-1 w-48 bg-white rounded-xl shadow-2xl border border-slate-200 py-1.5 opacity-0 invisible group-hover:opacity-100 group-hover:visible group-focus-within:opacity-100 group-focus-within:visible transition-all z-50">
                                                    <button
                                                        onClick={() => openRoadmapModal(project)}
                                                        className="w-full text-left px-4 py-2 text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-600 flex items-center gap-2"
                                                    >
                                                        <BarChart3 className="w-3.5 h-3.5" />
                                                        Interactive Roadmap
                                                    </button>
                                                    <button
                                                        onClick={() => openTimelineModal(project)}
                                                        className="w-full text-left px-4 py-2 text-xs font-bold text-slate-700 hover:bg-purple-50 hover:text-purple-600 flex items-center gap-2"
                                                    >
                                                        <Calendar className="w-3.5 h-3.5" />
                                                        Schedule View
                                                    </button>
                                                    <button
                                                        onClick={() => openTeamMembersModal(project)}
                                                        className="w-full text-left px-4 py-2 text-xs font-bold text-slate-700 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2"
                                                    >
                                                        <UserPlus className="w-3.5 h-3.5" />
                                                        Assign Resources
                                                    </button>
                                                    <button
                                                        onClick={() => openAssignManager(project)}
                                                        className="w-full text-left px-4 py-2 text-xs font-bold text-slate-700 hover:bg-orange-50 hover:text-orange-600 flex items-center gap-2"
                                                    >
                                                        <Users className="w-3.5 h-3.5" />
                                                        Assign Manager
                                                    </button>
                                                    <button
                                                        onClick={() => openCloneModal(project)}
                                                        className="w-full text-left px-4 py-2 text-xs font-bold text-slate-700 hover:bg-blue-50 hover:text-blue-600 flex items-center gap-2"
                                                    >
                                                        <Copy className="w-3.5 h-3.5" />
                                                        Clone Project
                                                    </button>
                                                    <button
                                                        onClick={() => openQuickNotesModal(project)}
                                                        className="w-full text-left px-4 py-2 text-xs font-bold text-slate-700 hover:bg-yellow-50 hover:text-yellow-700 flex items-center gap-2"
                                                    >
                                                        <StickyNote className="w-3.5 h-3.5" />
                                                        Notes
                                                    </button>
                                                    {project.rawStatus === 'archived' ? (
                                                        <button
                                                            onClick={() => handleRestore(project)}
                                                            className="w-full text-left px-4 py-2 text-xs font-bold text-slate-700 hover:bg-green-50 hover:text-green-700 flex items-center gap-2"
                                                        >
                                                            <Archive className="w-3.5 h-3.5" />
                                                            Restore
                                                        </button>
                                                    ) : (
                                                        <button
                                                            onClick={() => openArchiveModal(project)}
                                                            className="w-full text-left px-4 py-2 text-xs font-bold text-slate-700 hover:bg-gray-100 flex items-center gap-2"
                                                        >
                                                            <Archive className="w-3.5 h-3.5" />
                                                            Archive / Close
                                                        </button>
                                                    )}
                                                    {project.rawStatus === 'planning' && (
                                                        <button
                                                            onClick={() => handleDelete(project)}
                                                            className="w-full text-left px-4 py-2 text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2"
                                                        >
                                                            <AlertCircle className="w-3.5 h-3.5" />
                                                            Delete
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {!loading && paginatedProjects.length === 0 && (
                                <tr>
                                    <td colSpan={9} className="px-3 py-10 text-center text-sm font-bold text-gray-400">No projects found.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Pagination */}
                <div className="bg-gray-50 px-3 py-2 border-t border-gray-200 flex items-center justify-between">
                    <div className="text-sm text-gray-700">
                        Showing {startIndex + 1} to {Math.min(startIndex + itemsPerPage, filteredProjects.length)} of{' '}
                        {filteredProjects.length} projects
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                            disabled={currentPage === 1}
                            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            Previous
                        </button>
                        <button
                            onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                            disabled={currentPage === totalPages}
                            className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-white disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            Next
                        </button>
                    </div>
                </div>
            </div>

            {/* Modals */}
            <AdvancedFilterModal
                isOpen={showAdvancedFilter}
                onClose={() => setShowAdvancedFilter(false)}
                onApply={handleAdvancedFilter}
                options={{
                    managers: distinct(projects.map((p) => p.projectManager)),
                    customers: distinct(projects.map((p) => p.customer)),
                    locations: distinct(projects.map((p) => p.location)),
                }}
            />

            <BulkUpdateModal
                isOpen={showBulkUpdate}
                onClose={() => setShowBulkUpdate(false)}
                selectedProjects={selectedProjects}
                onUpdate={handleBulkUpdate}
            />

            {
                selectedProject && (
                    <>
                        <CloneProjectModal
                            isOpen={showCloneProject}
                            onClose={() => setShowCloneProject(false)}
                            project={selectedProject}
                            onClone={handleCloneProject}
                        />

                        <QuickViewModal
                            isOpen={showQuickView}
                            onClose={() => setShowQuickView(false)}
                            project={selectedProject}
                        />

                        <AssignManagerModal
                            isOpen={showAssignManager}
                            onClose={() => setShowAssignManager(false)}
                            project={selectedProject}
                            onAssign={handleAssignManager}
                        />

                        <ArchiveProjectModal
                            isOpen={showArchive}
                            onClose={() => setShowArchive(false)}
                            project={selectedProject}
                            onArchive={handleArchive}
                        />

                        <ProjectRoadmapModal
                            isOpen={showRoadmap}
                            onClose={() => setShowRoadmap(false)}
                            project={selectedProject}
                        />

                        <ProjectTimelineModal
                            isOpen={showTimeline}
                            onClose={() => setShowTimeline(false)}
                            project={selectedProject}
                        />

                        <TeamMembersModal
                            isOpen={showTeamMembers}
                            onClose={() => setShowTeamMembers(false)}
                            project={selectedProject}
                        />

                        <QuickNotesModal
                            isOpen={showQuickNotes}
                            onClose={() => setShowQuickNotes(false)}
                            project={selectedProject}
                            onSaveNote={handleSaveNote}
                            onDeleteNote={handleDeleteNote}
                        />
                    </>
                )
            }

            <ExportProjectsModal
                isOpen={showExport}
                onClose={() => setShowExport(false)}
                selectedProjects={selectedProjects.length ? selectedProjects : filteredProjects}
                onExport={handleExport}
            />
        </div >
    );
}
