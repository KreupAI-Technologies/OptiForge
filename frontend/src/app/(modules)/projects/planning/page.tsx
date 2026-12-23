'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { exportToCsv } from '@/lib/export';
import { projectManagementService, PmProjectPlan } from '@/services/ProjectManagementService';
import { Plus, Search, Eye, Edit, Trash2, FolderKanban, Calendar, Users, DollarSign, TrendingUp, Clock, CheckCircle, Download, Filter, ChevronLeft, ChevronRight, Target } from 'lucide-react';

interface ProjectPlan {
  id: string;
  projectCode: string;
  projectName: string;
  client: string;
  projectManager: string;
  startDate: string;
  endDate: string;
  estimatedBudget: number;
  actualBudget: number;
  status: 'planning' | 'approved' | 'in_execution' | 'on_hold' | 'completed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'critical';
  progressPercentage: number;
  phase: string;
  milestones: number;
  completedMilestones: number;
  teamSize: number;
  location: string;
  projectType: 'Commercial Kitchen' | 'Industrial Setup' | 'Hospital Equipment' | 'Institutional' | 'Residential' | 'Custom';
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  plannedHours: number;
  actualHours: number;
}

const statusColors = {
  planning: 'bg-blue-100 text-blue-700',
  approved: 'bg-purple-100 text-purple-700',
  in_execution: 'bg-yellow-100 text-yellow-700',
  on_hold: 'bg-orange-100 text-orange-700',
  completed: 'bg-green-100 text-green-700',
  cancelled: 'bg-red-100 text-red-700',
};

const priorityColors = {
  low: 'bg-gray-100 text-gray-600',
  medium: 'bg-blue-100 text-blue-600',
  high: 'bg-orange-100 text-orange-600',
  critical: 'bg-red-100 text-red-600',
};

const riskLevelColors = {
  low: 'bg-green-100 text-green-700',
  medium: 'bg-yellow-100 text-yellow-700',
  high: 'bg-orange-100 text-orange-700',
  critical: 'bg-red-100 text-red-700',
};

function mapPlan(p: PmProjectPlan): ProjectPlan {
  return {
    id: p.id,
    projectCode: p.projectCode ?? '',
    projectName: p.projectName ?? '',
    client: p.client ?? '',
    projectManager: p.projectManager ?? '',
    startDate: p.startDate ? String(p.startDate).slice(0, 10) : '',
    endDate: p.endDate ? String(p.endDate).slice(0, 10) : '',
    estimatedBudget: Number(p.estimatedBudget ?? 0),
    actualBudget: Number(p.actualBudget ?? 0),
    status: (p.status as ProjectPlan['status']) ?? 'planning',
    priority: (p.priority as ProjectPlan['priority']) ?? 'medium',
    progressPercentage: Number(p.progressPercentage ?? 0),
    phase: p.phase ?? '',
    milestones: Number(p.milestones ?? 0),
    completedMilestones: Number(p.completedMilestones ?? 0),
    teamSize: Number(p.teamSize ?? 0),
    location: p.location ?? '',
    projectType: (p.projectType as ProjectPlan['projectType']) ?? 'Custom',
    riskLevel: (p.riskLevel as ProjectPlan['riskLevel']) ?? 'low',
    plannedHours: Number(p.plannedHours ?? 0),
    actualHours: Number(p.actualHours ?? 0),
  };
}

export default function ProjectPlanningPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectPlan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const rows = await projectManagementService.listProjectPlans();
        if (!cancelled) setProjects((rows ?? []).map(mapPlan));
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load project plans');
          setProjects([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, []);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');

  const filteredProjects = projects.filter((project) => {
    const matchesSearch =
      (project.projectCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (project.projectName ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (project.client ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesStatus = statusFilter === 'all' || project.status === statusFilter;
    const matchesPriority = priorityFilter === 'all' || project.priority === priorityFilter;
    return matchesSearch && matchesStatus && matchesPriority;
  });


  const stats = {
    totalProjects: projects.length,
    inExecution: projects.filter((p) => p.status === 'in_execution').length,
    completed: projects.filter((p) => p.status === 'completed').length,
    totalBudget: projects.reduce((sum, p) => sum + (Number(p.estimatedBudget) || 0), 0),
  };

  const formatIndianCurrency = (amount: number) => {
    if (amount >= 10000000) {
      return `₹${(amount / 10000000).toFixed(2)} Cr`;
    } else if (amount >= 100000) {
      return `₹${(amount / 100000).toFixed(2)} L`;
    } else {
      return `₹${amount.toLocaleString('en-IN')}`;
    }
  };

  const [actionError, setActionError] = useState<string | null>(null);

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this project plan?')) return;
    setActionError(null);
    try {
      await projectManagementService.deleteProjectPlan(id);
      setProjects((rows) => rows.filter((p) => p.id !== id));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not delete the project plan');
    }
  };

  return (
    <div className="p-3">
      {isLoading && (<div className="mb-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">Loading project plans...</div>)}
      {actionError && (<div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</div>)}
      {loadError && !isLoading && (<div className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
      {/* Stats with Add Button */}
      <div className="mb-2 flex items-start gap-2">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-2 flex-1">
          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Projects</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.totalProjects}</p>
              </div>
              <FolderKanban className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">In Execution</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.inExecution}</p>
              </div>
              <TrendingUp className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Completed</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{stats.completed}</p>
              </div>
              <CheckCircle className="h-4 w-4 text-gray-400" />
            </div>
          </div>

          <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-600">Total Budget</p>
                <p className="text-xl font-semibold text-gray-900 mt-1">{formatIndianCurrency(stats.totalBudget)}</p>
              </div>
              <DollarSign className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>

        <Button
          onClick={() => router.push('/projects/planning/create')}
          className="flex-shrink-0"
        >
          <Plus />
          <span>Create Plan</span>
        </Button>
      </div>

      {/* Filters */}
      <div className="mb-3 flex gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search projects by code, name, or client..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Status</option>
          <option value="planning">Planning</option>
          <option value="approved">Approved</option>
          <option value="in_execution">In Execution</option>
          <option value="on_hold">On Hold</option>
          <option value="completed">Completed</option>
        </select>
        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          className="h-8 rounded border border-gray-300 px-2 text-sm"
        >
          <option value="all">All Priority</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="critical">Critical</option>
        </select>
        <Button
          onClick={() => exportToCsv('project-plans', filteredProjects as unknown as Record<string, unknown>[])}
        >
          <Download />
          <span>Export</span>
        </Button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <div className="overflow-x-auto max-h-[calc(100vh-400px)] overflow-y-auto">
          <DataGrid search={false}>
            <thead className="sticky top-0">
              <tr>
                <th>Project Details</th>
                <th>Client & Manager</th>
                <th>Timeline</th>
                <th>Budget</th>
                <th>Progress</th>
                <th>Milestones</th>
                <th>Risk</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredProjects.map((project) => (
                <tr key={project.id}>
                  <td>
                    <div className="font-medium text-gray-900">{project.projectCode}</div>
                    <div className="text-gray-700">{project.projectName}</div>
                    <div className="text-xs text-gray-500 mt-0.5">{project.location}</div>
                  </td>
                  <td>
                    <div className="text-gray-900">{project.client}</div>
                    <div className="text-xs text-blue-600 mt-0.5 flex items-center">
                      <Users className="h-3 w-3 mr-1" />
                      {project.projectManager}
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center text-xs text-gray-600">
                      <Calendar className="h-3 w-3 mr-1" />
                      <span>{project.startDate}</span>
                    </div>
                    <div className="flex items-center text-xs text-blue-600 mt-1">
                      <Clock className="h-3 w-3 mr-1" />
                      <span>{project.endDate}</span>
                    </div>
                  </td>
                  <td>
                    <div className="font-semibold text-gray-900">{formatIndianCurrency(project.estimatedBudget)}</div>
                    <div className="text-xs text-gray-500">Actual: {formatIndianCurrency(project.actualBudget)}</div>
                  </td>
                  <td>
                    <div className="w-full">
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-gray-700">{project.progressPercentage}%</span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-2">
                        <div
                          className={`h-2 rounded-full ${
                            project.progressPercentage === 100
                              ? 'bg-green-500'
                              : project.progressPercentage >= 50
                              ? 'bg-blue-500'
                              : 'bg-yellow-500'
                          }`}
                          style={{ width: `${project.progressPercentage}%` }}
                        ></div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Target className="h-4 w-4 text-gray-400" />
                      <span className="font-medium text-gray-900">
                        {project.completedMilestones}/{project.milestones}
                      </span>
                    </div>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${riskLevelColors[project.riskLevel]}`}>
                      {(project.riskLevel ?? '').charAt(0).toUpperCase() + (project.riskLevel ?? '').slice(1)}
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${priorityColors[project.priority]}`}>
                      {(project.priority ?? '').charAt(0).toUpperCase() + (project.priority ?? '').slice(1)}
                    </span>
                  </td>
                  <td>
                    <span className={`px-1.5 py-0.5 text-xs font-semibold rounded ${statusColors[project.status]}`}>
                      {(project.status ?? '').split('_').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                    </span>
                  </td>
                  <td>
                    <div className="flex items-center space-x-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.push(`/projects/planning/view/${project.id}`)}
                        className="h-7 w-7"
                      >
                        <Eye />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => router.push(`/projects/planning/edit/${project.id}`)}
                        className="h-7 w-7"
                      >
                        <Edit />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(project.id)}
                        className="text-red-700 h-7 w-7"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataGrid>
        </div>

        {/* Pagination */}
      </div>
    </div>
  );
}
