'use client'
import { dateText } from '@/lib/date-text';
import Link from 'next/link'
import { use } from 'react';

import { useState, useEffect } from 'react'
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import {
  LayoutDashboard,
  Calendar,
  Users,
  DollarSign,
  CheckCircle,
  AlertTriangle,
  Clock,
  ArrowRight,
  MoreVertical,
  Flag,
  ChevronRight
} from 'lucide-react'
import { projectManagementService, Project, ProjectTask, ProjectResource, ProjectBudget } from '@/services/ProjectManagementService'
import { HandoverGate } from '@/components/project-management/HandoverGate'
import { DocumentControlWidget } from '@/components/project-management/DocumentControlWidget'
import { useProjectContext } from '@/context/ProjectContext'
import { Trophy } from 'lucide-react'

interface ProjectMetrics {
  progress: number
  tasks: {
    total: number
    completed: number
    inProgress: number
    blocked: number
  }
  budget: {
    allocated: number
    spent: number
    variance: number
  }
  resources: {
    count: number
    utilization: number
  }
  timeline: {
    startDate: string
    endDate: string
    daysRemaining: number
    status: 'on_track' | 'delayed' | 'at_risk'
  }
}

interface Milestone {
  id: string
  name: string
  date: string
  status: 'completed' | 'upcoming' | 'missed'
}

interface CriticalTask {
  id: string
  name: string
  assignee: string
  dueDate: string
  status: string
  priority: string
}

const COLORS = ['#10b981', '#f59e0b', '#ef4444', '#3b82f6']

export default function ProjectDashboardPage({ params: paramsPromise }: { params: Promise<{ id: string }> }) {
  const params = use(paramsPromise);
  const { loadProject } = useProjectContext()
  const [project, setProject] = useState<Project | null>(null)
  const [tasks, setTasks] = useState<ProjectTask[]>([])
  const [resources, setResources] = useState<ProjectResource[]>([])
  const [budgets, setBudgets] = useState<ProjectBudget[]>([])
  const [metrics, setMetrics] = useState<ProjectMetrics | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [milestones, setMilestones] = useState<Milestone[]>([])
  const [criticalTasks, setCriticalTasks] = useState<CriticalTask[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    fetchProjectData()
  }, [params.id])

  const fetchProjectData = async () => {
    setIsLoading(true)
    try {
      // Fetch all data in parallel using ProjectManagementService
      const [projectData, tasksData, resourcesData, budgetsData, milestonesData] = await Promise.all([
        projectManagementService.getProject(params.id),
        projectManagementService.getTasks(params.id),
        projectManagementService.getResources(params.id),
        projectManagementService.getBudgets(params.id),
        projectManagementService.getMilestones(params.id),
      ])

      setProject(projectData)
      setTasks(tasksData)
      setResources(resourcesData)
      setBudgets(budgetsData)

      // Initialize global ProjectContext
      loadProject({
        id: projectData.id,
        name: projectData.name,
        projectType: projectData.projectType || 'Commercial Kitchen',
        customerName: projectData.clientName,
        status: projectData.status
      })

      const completedTasks = tasksData.filter(t => t.status === 'Completed' || t.status === 'completed').length
      const inProgressTasks = tasksData.filter(t => t.status === 'In Progress' || t.status === 'in_progress').length
      const blockedTasks = tasksData.filter(t => t.status === 'Blocked' || t.status === 'blocked').length

      const totalBudgetAllocated = budgetsData.reduce((sum, b) => sum + (Number(b.budgetAllocated) || 0), 0)
      const totalBudgetSpent = budgetsData.reduce((sum, b) => sum + (Number(b.budgetSpent) || 0), 0)

      // Calculate days remaining
      const endDate = projectData.endDate ? new Date(projectData.endDate) : new Date()
      const today = new Date()
      const daysRemaining = Math.max(0, Math.ceil((endDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)))

      // Determine timeline status
      let timelineStatus: 'on_track' | 'delayed' | 'at_risk' = 'on_track'
      if (projectData.status === 'Delayed') {
        timelineStatus = 'delayed'
      } else if (daysRemaining < 30 && projectData.progress < 80) {
        timelineStatus = 'at_risk'
      }

      const allocated = totalBudgetAllocated || Number(projectData.budgetAllocated) || 0
      const spent = totalBudgetSpent || Number(projectData.budgetSpent) || 0
      setMetrics({
        progress: projectData.progress || 0,
        tasks: {
          total: tasksData.length,
          completed: completedTasks,
          inProgress: inProgressTasks,
          blocked: blockedTasks,
        },
        budget: {
          allocated,
          spent,
          variance: allocated - spent,
        },
        resources: {
          count: resourcesData.length,
          utilization: resourcesData.length > 0
            ? Math.round(resourcesData.reduce((sum: number, r: any) => sum + (r.allocationPercentage || 0), 0) / (resourcesData.length || 1))
            : 0,
        },
        timeline: {
          startDate: projectData.startDate || '',
          endDate: projectData.endDate || '',
          daysRemaining: projectData.endDate ? daysRemaining : 0,
          status: timelineStatus,
        },
      })

      setMilestones(
        (milestonesData ?? []).map((m: any) => ({
          id: m.id,
          name: m.name,
          date: m.dueDate || '',
          status: m.status === 'Completed' ? 'completed' : m.status === 'Missed' ? 'missed' : 'upcoming',
        })),
      )

      // Critical tasks: high priority or blocked
      setCriticalTasks(
        tasksData
          .filter(t => t.priority === 'High' || t.priority === 'critical' || t.status === 'Blocked' || t.status === 'blocked')
          .slice(0, 5)
          .map((t: ProjectTask) => ({
            id: t.id,
            name: t.name,
            assignee: t.assignedTo?.[0] || 'Unassigned',
            dueDate: t.endDate || '',
            status: (t.status ?? '').toLowerCase().replace(' ', '_'),
            priority: t.priority === 'High' ? 'critical' : 'high',
          })),
      )
    } catch (error) {
      console.error('Error fetching project data:', error)
      setLoadError(error instanceof Error ? error.message : 'Could not load this project.')
    } finally {
      setIsLoading(false)
    }
  }

  if (loadError && !isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center space-y-2">
          <p className="text-red-600">{loadError}</p>
          <button onClick={() => { setLoadError(null); fetchProjectData() }} className="px-4 py-2 border rounded-lg text-sm">Retry</button>
        </div>
      </div>
    )
  }

  if (isLoading || !metrics) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-2"></div>
          <p className="text-gray-600">Loading project dashboard...</p>
        </div>
      </div>
    )
  }

  const taskData = [
    { name: 'Completed', value: metrics.tasks.completed },
    { name: 'In Progress', value: metrics.tasks.inProgress },
    { name: 'Blocked', value: metrics.tasks.blocked },
    { name: 'Not Started', value: metrics.tasks.total - metrics.tasks.completed - metrics.tasks.inProgress - metrics.tasks.blocked },
  ]

  return (
    <div className="p-6 space-y-3">
      {/* Header */}
      <div className="flex justify-between items-start">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900">{project?.name || 'Project Dashboard'}</h1>
            <span className={`px-2 py-1 text-xs font-semibold rounded-full ${project?.status === 'Completed' ? 'bg-green-100 text-green-800' :
              project?.status === 'In Progress' ? 'bg-blue-100 text-blue-800' :
                project?.status === 'Delayed' ? 'bg-red-100 text-red-800' :
                  project?.status === 'On Hold' ? 'bg-yellow-100 text-yellow-800' :
                    'bg-gray-100 text-gray-800'
              }`}>
              {project?.status || 'Active'}
            </span>
          </div>
          <p className="text-gray-500 mt-1">
            Project ID: {project?.projectCode || params.id || 'PROJ-2024-001'} • Client: {project?.clientName || 'N/A'}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/project-management/schedule" className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2">
            <Calendar className="h-4 w-4" />
            Schedule
          </Link>
          <Link href={`/project-management/edit/${encodeURIComponent(params.id)}`} className="px-4 py-2 text-white bg-blue-600 rounded-lg hover:bg-blue-700 flex items-center gap-2">
            <LayoutDashboard className="h-4 w-4" />
            Project Settings
          </Link>
        </div>
      </div>

      {/* Key Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        {/* Progress Card */}
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-gray-500">Overall Progress</h3>
            <div className="p-2 bg-blue-50 rounded-lg">
              <CheckCircle className="h-5 w-5 text-blue-600" />
            </div>
          </div>
          <div className="flex items-end gap-2">
            <span className="text-3xl font-bold text-gray-900">{metrics.progress}%</span>
            <span className="text-sm text-gray-500 mb-1">completed</span>
          </div>
          <div className="mt-4 w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-blue-600 h-2 rounded-full transition-all duration-500"
              style={{ width: `${metrics.progress}%` }}
            ></div>
          </div>
        </div>

        {/* Budget Card */}
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-gray-500">Budget Status</h3>
            <div className="p-2 bg-green-50 rounded-lg">
              <DollarSign className="h-5 w-5 text-green-600" />
            </div>
          </div>
          <div className="flex items-end gap-2">
            <span className="text-3xl font-bold text-gray-900">
              ${((Number(metrics.budget.spent) || 0) / 1000).toFixed(1)}k
            </span>
            <span className="text-sm text-gray-500 mb-1">
              of ${((Number(metrics.budget.allocated) || 0) / 1000).toFixed(1)}k
            </span>
          </div>
          <p className={`text-sm mt-2 ${metrics.budget.variance < 0 ? 'text-green-600' : 'text-red-600'}`}>
            {metrics.budget.variance < 0 ? 'Under budget' : 'Over budget'} by ${Math.abs(metrics.budget.variance)}
          </p>
        </div>

        {/* Timeline Card */}
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-gray-500">Timeline</h3>
            <div className="p-2 bg-purple-50 rounded-lg">
              <Clock className="h-5 w-5 text-purple-600" />
            </div>
          </div>
          <div className="flex items-end gap-2">
            <span className="text-3xl font-bold text-gray-900">{metrics.timeline.daysRemaining}</span>
            <span className="text-sm text-gray-500 mb-1">days remaining</span>
          </div>
          <p className="text-sm text-gray-500 mt-2">
            Due: {dateText(metrics.timeline.endDate)}
          </p>
        </div>

        {/* Resources Card */}
        <div className="bg-white p-3 rounded-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-medium text-gray-500">Team Utilization</h3>
            <div className="p-2 bg-orange-50 rounded-lg">
              <Users className="h-5 w-5 text-orange-600" />
            </div>
          </div>
          <div className="flex items-end gap-2">
            <span className="text-3xl font-bold text-gray-900">{metrics.resources.utilization}%</span>
            <span className="text-sm text-gray-500 mb-1">avg utilization</span>
          </div>
          <p className="text-sm text-gray-500 mt-2">
            {metrics.resources.count} active members
          </p>
        </div>
      </div>

      {/* Handover Gate Section - Only show if not approved */}
      {(project?.handoverStatus as string) !== 'approved' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <div className="lg:col-span-2">
            <HandoverGate
              projectName={project?.name || 'New Project'}
              status={(project?.handoverStatus as string) === 'approved' ? 'APPROVED' : 'PENDING'}
              reviewHref={`/project-management/${params.id}/verification/site-survey`}
              onInitiate={async () => {
                await projectManagementService.updateHandoverStatus(params.id, 'approved');
                fetchProjectData();
              }}
            />
          </div>
          <div className="lg:col-span-1">
            <DocumentControlWidget projectId={params.id} category="CONFIRMATION" />
          </div>
        </div>
      )}
      <div className="lg:col-span-1 space-y-3">
        <div className="bg-blue-600 rounded-2xl p-6 text-white shadow-xl shadow-blue-200">
          <h3 className="text-lg font-black uppercase tracking-wider italic">Strategic Notice</h3>
          <p className="text-xs font-bold text-blue-100 mt-2 leading-relaxed">
            The Handover Gate ensures that all technical and commercial prerequisites are met before production begins.
            Completion of this gate is mandatory for ISO-9001 compliance.
          </p>
          <div className="mt-4 flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center">
              <Flag className="w-4 h-4" />
            </div>
            <span className="text-[10px] font-black uppercase tracking-widest text-white/80">Goal: Project Completed</span>
          </div>
        </div>
        <div className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm">
          <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">Linked Assets</h4>
          <div className="space-y-2">
            <a href={`/project-management/${params.id}/boq`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-gray-700">Project BOQ</span>
              <ChevronRight className="w-4 h-4 text-gray-300" />
            </a>
            <a href={`/project-management/${params.id}/design-assets`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-gray-700">Design Drawings</span>
              <ChevronRight className="w-4 h-4 text-gray-300" />
            </a>
            <div className="h-px bg-gray-50 my-1"></div>
            <a href={`/project-management/${params.id}/verification/comparison`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-blue-600">Verification Engine</span>
              <ChevronRight className="w-4 h-4 text-blue-300" />
            </a>
            <a href={`/project-management/${params.id}/verification/site-survey`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-blue-600">Site Assessment</span>
              <ChevronRight className="w-4 h-4 text-blue-300" />
            </a>
            <a href={`/project-management/${params.id}/technical/bom`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-gray-700">Detailed BOM</span>
              <ChevronRight className="w-4 h-4 text-gray-300" />
            </a>
            <a href={`/project-management/technical/workload`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-gray-700">Designer Workload</span>
              <ChevronRight className="w-4 h-4 text-gray-300" />
            </a>
            <a href={`/project-management/${params.id}/procurement`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-gray-700">Procurement Control</span>
              <ChevronRight className="w-4 h-4 text-gray-300" />
            </a>
            <a href={`/project-management/${params.id}/procurement/receipt`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-gray-700">Receive Goods (GRN)</span>
              <ChevronRight className="w-4 h-4 text-gray-300" />
            </a>
            <a href={`/project-management/${params.id}/production`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-gray-700">Factory Floor Dashboard</span>
              <ChevronRight className="w-4 h-4 text-gray-300" />
            </a>
            <a href={`/project-management/${params.id}/production/nesting`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-gray-700">Nesting Drawings</span>
              <ChevronRight className="w-4 h-4 text-gray-300" />
            </a>
            <a href={`/project-management/${params.id}/qc`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-gray-700">Final QC Audit</span>
              <ChevronRight className="w-4 h-4 text-gray-300" />
            </a>
            <a href={`/project-management/${params.id}/packaging`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-gray-700">Packaging Control</span>
              <ChevronRight className="w-4 h-4 text-gray-300" />
            </a>
            <a href={`/project-management/${params.id}/logistics`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-gray-700">Dispatch & Logistics</span>
              <ChevronRight className="w-4 h-4 text-gray-300" />
            </a>
            <a href={`/project-management/${params.id}/installation/readiness`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-gray-700">Site Readiness Portal</span>
              <ChevronRight className="w-4 h-4 text-gray-300" />
            </a>
            <a href={`/project-management/${params.id}/installation/field`} className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 border border-transparent hover:border-gray-100 transition-all">
              <span className="text-xs font-bold text-gray-700">Field Agent Terminal</span>
              <ChevronRight className="w-4 h-4 text-gray-300" />
            </a>
            <a href={`/project-management/${params.id}/closure`} className="flex items-center justify-between p-2 rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition-all shadow-lg shadow-slate-100">
              <span className="text-xs font-black uppercase italic tracking-widest">Project Finalization & Handover</span>
              <Trophy className="w-4 h-4 text-amber-400" />
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}
