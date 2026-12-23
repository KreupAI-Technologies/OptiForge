'use client'

import { DataGrid } from '@/components/data-grid';
import { Button, buttonVariants } from '@/components/ui/button';
import { dateText } from '@/lib/date-text';
import { useState, useEffect } from 'react'
import Link from 'next/link'
import {
    Plus,
    Search,
    Edit,
    Copy,
    Trash2,
    Power,
    PowerOff,
    Filter,
    Download,
    Upload,
    Settings,
    CheckCircle,
    Clock,
    Users,
    ChevronRight,
    BarChart3,
    Activity,
    AlertCircle,
} from 'lucide-react'
import { WorkflowService, WorkflowTemplate, WorkflowStatus } from '@/services/workflow.service'
import { exportReport } from '@/lib/report-export'

interface WorkflowChain {
    id: string
    name: string
    entityType: string
    isActive: boolean
    levelCount: number
    avgSlaHours: number
    createdAt: string
    updatedAt: string
    usageCount?: number
}

export default function WorkflowsListPage() {
    const [workflows, setWorkflows] = useState<WorkflowChain[]>([])
    const [filteredWorkflows, setFilteredWorkflows] = useState<WorkflowChain[]>([])
    const [searchTerm, setSearchTerm] = useState('')
    const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'inactive'>('all')
    const [filterPhase, setFilterPhase] = useState('all')
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState<string | null>(null)

    // Fetch workflows from service
    const [actionError, setActionError] = useState<string | null>(null)
    const [reload, setReload] = useState(0)

    useEffect(() => {
        const fetchWorkflows = async () => {
            setIsLoading(true)
            setError(null)
            try {
                const templates = await WorkflowService.getAllWorkflowTemplates()

                // Transform WorkflowTemplate to WorkflowChain format
                const transformedWorkflows: WorkflowChain[] = templates.map((template: WorkflowTemplate) => ({
                    id: template.id,
                    name: template.name,
                    entityType: template.entityType || (template.category ?? '').toLowerCase().replace(' ', '_'),
                    isActive: template.status === WorkflowStatus.ACTIVE,
                    levelCount: template.steps?.length ?? 0,
                    avgSlaHours: template.slaSettings?.warningDays ? template.slaSettings.warningDays * 24 : 48,
                    createdAt: new Date(template.createdAt).toISOString().split('T')[0],
                    updatedAt: new Date(template.updatedAt).toISOString().split('T')[0],
                    usageCount: template.instanceCount || 0,
                }))

                setWorkflows(transformedWorkflows)
                setFilteredWorkflows(transformedWorkflows)
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Failed to load workflows')
                console.error('Error fetching workflows:', err)
            } finally {
                setIsLoading(false)
            }
        }

        fetchWorkflows()
    }, [reload])

    // Filter workflows
    useEffect(() => {
        let filtered = [...workflows]

        // Search filter
        if (searchTerm) {
            filtered = filtered.filter(
                (wf) =>
                    (wf.name ?? '').toLowerCase().includes(searchTerm.toLowerCase()) ||
                    (wf.entityType ?? '').toLowerCase().includes(searchTerm.toLowerCase())
            )
        }

        // Status filter
        if (filterStatus !== 'all') {
            filtered = filtered.filter((wf) =>
                filterStatus === 'active' ? wf.isActive : !wf.isActive
            )
        }

        setFilteredWorkflows(filtered)
    }, [workflows, searchTerm, filterStatus, filterPhase])

    const act = async (run: () => Promise<unknown>, failure: string) => {
        setActionError(null)
        try {
            await run()
            setReload((n) => n + 1)
        } catch (err) {
            setActionError(err instanceof Error ? err.message : failure)
        }
    }

    const handleToggleActive = (id: string) => {
        const workflow = workflows.find((wf) => wf.id === id)
        if (!workflow) return
        void act(
            () => WorkflowService.updateTemplate(id, { isActive: !workflow.isActive } as any),
            'Could not change the workflow status',
        )
    }

    // Deleting archives the template on the server; running instances keep their copy.
    const handleDelete = (id: string) => {
        if (!confirm('Are you sure you want to delete this workflow?')) return
        void act(() => WorkflowService.deleteTemplate(id), 'Could not delete the workflow')
    }

    const handleDuplicate = (id: string) => {
        void act(async () => {
            const template = await WorkflowService.getTemplateById(id)
            await WorkflowService.importTemplate({
                ...template,
                name: `${template.name} (Copy)`,
                code: undefined,
                status: 'inactive',
                isActive: false,
            })
        }, 'Could not duplicate the workflow')
    }

    const stats = {
        total: workflows.length,
        active: workflows.filter((wf) => wf.isActive).length,
        inactive: workflows.filter((wf) => !wf.isActive).length,
        totalRuns: workflows.reduce((sum, wf) => sum + (wf.usageCount || 0), 0),
    }

    return (
        <div className="p-3 space-y-2">
            {(error || actionError) && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{actionError || error}</div>
            )}
            {/* Header */}
            <div className="flex justify-between items-start">
                <div>
                    <h1 className="text-xl font-semibold text-gray-900">Workflow Management</h1>
                    <p className="text-gray-500 mt-1">Configure and manage approval workflows</p>
                </div>
                <div className="flex gap-3">
                    <Button variant="outline" onClick={() => exportReport('Workflows', filteredWorkflows)}>
                        <Download />
                        Export
                    </Button>
                    <Link
                        href="/admin/workflows/builder"
                        className={buttonVariants()}
                    >
                        <Plus />
                        Create Workflow
                    </Link>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Total Workflows</p>
                            <p className="text-xl font-semibold text-gray-900">{stats.total}</p>
                        </div>
                        <Settings className="h-5 w-5 text-gray-400" />
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Active</p>
                            <p className="text-xl font-semibold text-green-600">{stats.active}</p>
                        </div>
                        <CheckCircle className="h-5 w-5 text-green-400" />
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Inactive</p>
                            <p className="text-xl font-semibold text-gray-600">{stats.inactive}</p>
                        </div>
                        <PowerOff className="h-5 w-5 text-gray-400" />
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Times Used</p>
                            <p className="text-xl font-semibold text-blue-600">{stats.totalRuns}</p>
                        </div>
                        <BarChart3 className="h-5 w-5 text-blue-400" />
                    </div>
                </div>
            </div>

            {/* Filters */}
            <div className="bg-white rounded-lg border border-gray-200 p-3">
                <div className="flex flex-col lg:flex-row gap-2">
                    {/* Search */}
                    <div className="flex-1 relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                            type="text"
                            placeholder="Search workflows..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="h-8 w-full pl-8 rounded border border-gray-300 px-2 text-sm"
                        />
                    </div>

                    {/* Status Filter */}
                    <select
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value as any)}
                        className="h-8 rounded border border-gray-300 px-2 text-sm"
                    >
                        <option value="all">All Status</option>
                        <option value="active">Active Only</option>
                        <option value="inactive">Inactive Only</option>
                    </select>

                    {/* Phase Filter */}
                    <select
                        value={filterPhase}
                        onChange={(e) => setFilterPhase(e.target.value)}
                        className="h-8 rounded border border-gray-300 px-2 text-sm"
                    >
                        <option value="all">All Phases</option>
                        <option value="sales">Sales</option>
                        <option value="design">Design</option>
                        <option value="bom">BOM</option>
                        <option value="procurement">Procurement</option>
                        <option value="production">Production</option>
                        <option value="quality">Quality</option>
                        <option value="logistics">Logistics</option>
                        <option value="installation">Installation</option>
                    </select>
                </div>
            </div>

            {/* Workflows Table */}
            {isLoading ? (
                <div className="bg-white rounded-lg border border-gray-200 p-3">
                    <div className="flex items-center justify-center">
                        <Activity className="h-5 w-5 text-gray-400 animate-spin" />
                    </div>
                </div>
            ) : (
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                    <DataGrid search={false} emptyText={null}>
                        <thead>
                            <tr>
                                <th>
                                    Workflow Name
                                </th>
                                <th>
                                    Entity Type
                                </th>
                                <th>
                                    Levels
                                </th>
                                <th>
                                    Avg SLA
                                </th>
                                <th>
                                    Usage
                                </th>
                                <th>
                                    Status
                                </th>
                                <th>
                                    Actions
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredWorkflows.map((workflow) => (
                                <tr key={workflow.id}>
                                    <td>
                                        <div>
                                            <div className="font-medium text-gray-900">{workflow.name}</div>
                                            <div className="text-xs text-gray-500">
                                                Updated {dateText(workflow.updatedAt)}
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium bg-purple-100 text-purple-800">
                                            {workflow.entityType}
                                        </span>
                                    </td>
                                    <td>
                                        <div className="flex items-center space-x-1 text-gray-900">
                                            <Users className="h-4 w-4 text-gray-400" />
                                            <span>{workflow.levelCount} levels</span>
                                        </div>
                                    </td>
                                    <td>
                                        <div className="flex items-center space-x-1 text-gray-900">
                                            <Clock className="h-4 w-4 text-gray-400" />
                                            <span>{workflow.avgSlaHours}h</span>
                                        </div>
                                    </td>
                                    <td className="text-gray-900">
                                        {workflow.usageCount || 0} times
                                    </td>
                                    <td>
                                        <button
                                            onClick={() => handleToggleActive(workflow.id)}
                                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${workflow.isActive
                                                ? 'bg-green-100 text-green-800'
                                                : 'bg-gray-100 text-gray-800'
                                                }`}
                                        >
                                            {workflow.isActive ? (
                                                <>
                                                    <Power className="h-3 w-3 mr-1" />
                                                    Active
                                                </>
                                            ) : (
                                                <>
                                                    <PowerOff className="h-3 w-3 mr-1" />
                                                    Inactive
                                                </>
                                            )}
                                        </button>
                                    </td>
                                    <td>
                                        <div className="flex items-center gap-2">
                                            <Link
                                                href={`/admin/workflows/builder?id=${workflow.id}`}
                                                className={buttonVariants({ variant: 'outline', size: 'sm' })}
                                            >
                                                <Edit />
                                                <span className="text-gray-700">Edit</span>
                                            </Link>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleDuplicate(workflow.id)}
                                            >
                                                <Copy />
                                            </Button>
                                            <Button
                                                variant="ghost"
                                                size="sm"
                                                onClick={() => handleDelete(workflow.id)}
                                            >
                                                <Trash2 />
                                            </Button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </DataGrid>

                    {filteredWorkflows.length === 0 && (
                        <div className="text-center py-6">
                            <AlertCircle className="mx-auto h-5 w-5 text-gray-400" />
                            <h3 className="mt-2 text-sm font-medium text-gray-900">No workflows found</h3>
                            <p className="mt-1 text-sm text-gray-500">
                                Try adjusting your search or filter criteria
                            </p>
                        </div>
                    )}
                </div>
            )}
        </div>
    )
}
