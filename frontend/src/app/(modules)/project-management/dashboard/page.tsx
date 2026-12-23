'use client';

import { Button, buttonVariants } from '@/components/ui/button';
import { dateText, percentOf } from '@/lib/date-text';
import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { exportToCsv } from '@/lib/export';
import { projectManagementService } from '@/services/ProjectManagementService';
import { getProjectPerformance, ProjectPerformance } from '@/services/project-performance.service';
import {
  TrendingUp,
  AlertTriangle,
  CheckCircle,
  DollarSign,
  Clock,
  Users,
  Calendar,
  Package,
  BarChart3,
  ArrowRight,
  Filter,
  RefreshCw,
  Layout,
  Download,
  Bell,
  Zap,
  Activity,
  Target,
} from 'lucide-react';
import {
  CreateProjectModal,
  QuickActionsModal,
  FilterDashboardModal,
  ExportDashboardModal,
  ViewAlertsModal,
  RefreshDashboardModal,
  ViewDetailsModal,
} from '@/components/project-management/DashboardModals';
import { StatStrip } from '@/components/dashboard/DashboardWidgets';
import { ProjectProfitabilityGauge } from '@/components/project-management/ProjectProfitabilityGauge';

interface RecentProject {
  id: string;
  name: string;
  progress: number;
  status: string;
  dueDate: string;
  manager: string;
  budget: number;
  spent: number;
}

interface ResourceRow {
  role: string;
  allocated: number;
  available: number;
  utilization: number;
}

export default function ProjectDashboardPage() {
  // Data + fetch states
  const [recentProjects, setRecentProjects] = useState<RecentProject[]>([]);
  const [resourceData, setResourceData] = useState<ResourceRow[]>([]);
  const [upcomingMilestones, setUpcomingMilestones] = useState<ProjectPerformance['upcomingMilestones']>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const router = useRouter();

  const loadDashboard = async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [utilRaw, perf] = await Promise.all([
          projectManagementService.getPmResourceUtilization(),
          getProjectPerformance(),
        ]);
        setUpcomingMilestones(perf.upcomingMilestones);
        const HEALTH_LABEL: Record<string, string> = {
          'on-track': 'On Track',
          'at-risk': 'At Risk',
          critical: 'Delayed',
          'not-started': 'Not Started',
          closed: 'Completed',
        };
        const projects: RecentProject[] = (perf.projects ?? []).map((p) => ({
          id: p.id,
          name: p.projectName,
          progress: p.progress,
          status: HEALTH_LABEL[p.status] ?? p.status,
          dueDate: p.end ?? '',
          manager: p.manager ?? '',
          budget: p.budget,
          spent: p.actualCost,
        }));
        const resources: ResourceRow[] = (utilRaw || []).map((r: any) => {
          const allocated = Number(r.allocated ?? r.allocatedCount ?? r.utilized ?? 0);
          const available = Number(r.available ?? r.availableCount ?? 0);
          return {
            role: r.role ?? r.resourceType ?? r.name ?? 'Resource',
            allocated,
            available,
            utilization: Number(
              r.utilization ?? r.utilizationPercentage ??
              (allocated + available > 0 ? percentOf(allocated, allocated + available) : 0),
            ),
          };
        });
        setRecentProjects(projects);
        setResourceData(resources);
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : 'Failed to load dashboard');
        setRecentProjects([]);
        setResourceData([]);
      } finally {
        setIsLoading(false);
      }
    };

  useEffect(() => { loadDashboard(); }, []);

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showQuickActionsModal, setShowQuickActionsModal] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showAlertsModal, setShowAlertsModal] = useState(false);
  const [showRefreshModal, setShowRefreshModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [selectedProject, setSelectedProject] = useState<any>(null);

  // Statistics — derived from fetched projects/resources where possible.
  const stats = useMemo(() => {
    const totalProjects = recentProjects.length;
    const activeProjects = recentProjects.filter(
      (p) => !/complete|closed|done/i.test(p.status),
    ).length;
    const completedProjects = recentProjects.filter((p) => /complete|closed|done/i.test(p.status)).length;
    const delayedProjects = recentProjects.filter((p) => /delay|at risk|overdue/i.test(p.status)).length;
    const totalBudget = recentProjects.reduce((s, p) => s + (p.budget || 0), 0);
    const spentAmount = recentProjects.reduce((s, p) => s + (p.spent || 0), 0);
    const resourceUtilization = resourceData.length
      ? Math.round(resourceData.reduce((s, r) => s + (r.utilization || 0), 0) / (resourceData.length || 1))
      : 0;
    const avgProjectHealth = totalProjects
      ? Math.round(recentProjects.reduce((s, p) => s + (p.progress || 0), 0) / totalProjects)
      : 0;
    return {
      totalProjects,
      activeProjects,
      completedProjects,
      delayedProjects,
      totalBudget,
      spentAmount,
      plannedRevenue: 0,
      actualRevenue: 0,
      resourceUtilization,
      avgProjectHealth,
    };
  }, [recentProjects, resourceData]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'On Track': return 'bg-green-100 text-green-700';
      case 'At Risk': return 'bg-yellow-100 text-yellow-700';
      case 'Delayed': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  // Handler functions
  const handleCreateProject = (_data: any) => {
    setShowCreateModal(false);
    router.push('/project-management/create');
  };

  const handleQuickAction = (action: string) => {
    setShowQuickActionsModal(false);
    if (action) router.push(action);
  };

  const handleApplyFilters = (_filters: any) => {
    // Filters apply to the client-side derived views; dismiss the modal.
    setShowFilterModal(false);
  };

  const handleExport = (_settings: any) => {
    exportToCsv('project-dashboard', recentProjects as unknown as Record<string, unknown>[]);
    setShowExportModal(false);
  };

  const handleRefresh = () => {
    loadDashboard();
    setShowRefreshModal(false);
  };

  const openDetailsModal = (project: any) => {
    setSelectedProject(project);
    setShowDetailsModal(true);
  };

  return (
    <div className="w-full min-h-screen px-3 py-2 space-y-2 bg-slate-50 overflow-x-hidden">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row justify-between items-start gap-3">
        <div className="flex items-start gap-3">
          <div>
            <h1 className="text-xl font-semibold text-gray-900 leading-none mb-1">
              Project Portfolio
            </h1>
            <p className="text-sm text-gray-500 font-medium">Real-time execution oversight and strategic metrics</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={() => setShowQuickActionsModal(true)}
          >
            <Zap />
            <span>Launch Action</span>
          </Button>
          <div className="h-6 w-[1px] bg-gray-200 hidden md:block"></div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowFilterModal(true)}
            title="Filter Insights"
          >
            <Filter />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowAlertsModal(true)}
            title="Alerts"
          >
            <Bell />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setShowRefreshModal(true)}
            title="Refresh Data"
          >
            <RefreshCw />
          </Button>
          <Link
            href="/project-management/create-enhanced"
            className={buttonVariants({ size: 'sm' })}
          >
            <Zap />
            <span>New Project</span>
          </Link>
        </div>
      </div>

      {/* Primary Metrics Grid */}
      <StatStrip
        items={[
          {
            label: 'Average Progress',
            value: `${stats.avgProjectHealth}%`,
            note: `${stats.activeProjects} live of ${stats.totalProjects} projects`,
          },
          {
            label: 'Budget Utilization',
            value: stats.totalBudget > 0 ? percentOf(stats.spentAmount, stats.totalBudget) + '%' : '—',
            note: `${formatCurrency(stats.spentAmount)} spent`,
          },
          { label: 'Resource Load', value: `${stats.resourceUtilization}%`, note: `${resourceData.length} resource groups` },
          { label: 'Delayed or At Risk', value: stats.delayedProjects, note: 'By schedule, cost, milestones and issues' },
        ]}
      />

      {/* Visual Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        <ProjectProfitabilityGauge
          income={stats.actualRevenue}
          expenditure={stats.spentAmount}
          profit={stats.actualRevenue - stats.spentAmount}
          margin={percentOf(stats.actualRevenue - stats.spentAmount, stats.actualRevenue)}
        />

        <div className="p-3">
          <div className="flex items-center justify-between mb-2">
            <div>
              <h3 className="text-sm font-semibold text-gray-900 leading-none mb-1">Resource Orbit</h3>
              <p className="text-xs text-gray-400 font-semibold">Deployment Efficiency</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="space-y-2">
            {resourceData.slice(0, 4).map((resource, index) => (
              <div key={index}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-semibold text-gray-700 capitalize">{resource.role}</span>
                  <span className="text-xs font-semibold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded-md">{resource.utilization}% UTILIZED</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${resource.utilization >= 85 ? 'bg-red-600' :
                      resource.utilization >= 75 ? 'bg-primary-600' :
                        'bg-green-600'
                      }`}
                    style={{ width: `${resource.utilization}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Projects and Milestones */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-2">
        <div className="lg:col-span-2 space-y-2">
          <div className="flex items-center justify-between bg-white p-2 rounded-lg border border-white/50">
            <h3 className="text-sm font-semibold text-gray-900">Focus Projects</h3>
            <Link href="/project-management" className="text-xs font-semibold text-blue-600 flex items-center gap-1 capitalize">
              Deep Dive <ArrowRight className="w-2.5 h-2.5" />
            </Link>
          </div>
          {loadError && (
            <div className="text-xs font-semibold text-red-600 bg-red-50 border border-red-100 rounded-lg p-2">
              {loadError}
            </div>
          )}
          {isLoading && !loadError && (
            <div className="text-xs font-semibold text-gray-400 p-2">Loading projects…</div>
          )}
          {!isLoading && !loadError && recentProjects.length === 0 && (
            <div className="text-xs font-semibold text-gray-400 p-2">No projects to display</div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {recentProjects.map((project) => (
              <div
                key={project.id}
                className="p-3 border-l-4 border-l-blue-600 group cursor-pointer hover:border-l-blue-400 rounded-lg"
                onClick={() => openDetailsModal(project)}
              >
                <div className="flex justify-between items-start mb-2">
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-gray-900 leading-tight mb-0.5 group-hover:text-blue-600 transition-colors truncate">{project.name}</h4>
                    <p className="text-xs text-gray-400 font-semibold capitalize">Lead: {project.manager}</p>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded-md text-xs font-semibold uppercase flex-shrink-0 ${getStatusColor(project.status).replace('bg-', 'bg-opacity-20 text-').replace('text-', 'text-opacity-100 ')}`}>
                    {project.status}
                  </span>
                </div>
                <div className="mb-2">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-semibold text-gray-400">EXECUTION PHASE</span>
                    <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded-md">{project.progress}%</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-primary-600 h-full rounded-full"
                      style={{ width: `${project.progress}%` }}
                    ></div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-gray-50">
                  <div className="flex items-center gap-1.5 text-gray-400">
                    <Calendar className="w-3 h-3" />
                    <span className="text-xs font-semibold">{project.dueDate ? dateText(project.dueDate, 'en-IN', { day: '2-digit', month: 'short' }) : 'No end date'}</span>
                  </div>
                  <p className="text-xs font-semibold text-gray-900 capitalize">BUDGET: {Math.round(project.spent / 100000)}L / {Math.round(project.budget / 100000)}L</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between bg-white p-2 rounded-lg border border-white/50">
            <h3 className="text-sm font-semibold text-gray-900">Milestone Watch</h3>
            <Target className="w-4 h-4 text-gray-400" />
          </div>
          <div className="space-y-2">
            {upcomingMilestones.length === 0 && (
              <div className="p-3 text-xs text-gray-500 rounded-lg">No open milestones overdue or due in the next 30 days.</div>
            )}
            {upcomingMilestones.map((milestone, index) => (
              <div key={index} className="p-3 flex items-start gap-3 hover:bg-white transition-colors cursor-pointer group rounded-lg">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${milestone.days < 0 ? 'bg-rose-600' :
                  milestone.days <= 7 ? 'bg-orange-600' :
                    'bg-blue-600'
                  }`}>
                  <Package className="w-4 h-4 text-white" />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="text-xs font-semibold text-gray-900 mb-0.5 group-hover:text-blue-600 transition-colors truncate capitalize">{milestone.milestone}</h4>
                  <p className="text-xs text-gray-500 font-semibold mb-2 truncate">{milestone.project}</p>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-gray-400">
                      <Calendar className="w-3 h-3" />
                      <span className="text-xs font-semibold">{dateText(milestone.date, 'en-IN', { day: '2-digit', month: 'short' })}</span>
                    </div>
                    <span className={`text-xs font-semibold uppercase px-1.5 py-0.5 rounded-md ${milestone.days < 0 ? 'bg-rose-50 text-rose-600' :
                      milestone.days === 0 ? 'bg-orange-50 text-orange-600' :
                        'bg-blue-50 text-blue-600'
                      }`}>
                      {milestone.days < 0 ? `${Math.abs(milestone.days)}D OVER` :
                        milestone.days === 0 ? 'DUE' :
                          `${milestone.days}D REM`}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <Link href="/project-management/milestone-timeline" className="block text-center w-full py-2 bg-white border border-gray-100 rounded-lg text-xs font-semibold text-gray-400 hover:text-blue-600 hover:border-blue-100">
            Exploded View
          </Link>
        </div>
      </div>

      {/* Modals */}
      <CreateProjectModal
        isOpen={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        onCreate={handleCreateProject}
      />

      <QuickActionsModal
        isOpen={showQuickActionsModal}
        onClose={() => setShowQuickActionsModal(false)}
        onAction={handleQuickAction}
      />

      <FilterDashboardModal
        isOpen={showFilterModal}
        onClose={() => setShowFilterModal(false)}
        onApply={handleApplyFilters}
      />

      <ExportDashboardModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        onExport={handleExport}
      />

      <ViewAlertsModal
        isOpen={showAlertsModal}
        projects={recentProjects}
        onClose={() => setShowAlertsModal(false)}
      />

      <RefreshDashboardModal
        isOpen={showRefreshModal}
        onClose={() => setShowRefreshModal(false)}
        onRefresh={handleRefresh}
      />

      <ViewDetailsModal
        isOpen={showDetailsModal}
        onClose={() => {
          setShowDetailsModal(false);
          setSelectedProject(null);
        }}
        project={selectedProject}
      />
    </div>
  );
}
