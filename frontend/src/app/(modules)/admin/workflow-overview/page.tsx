'use client'

import {
    TrendingUp,
    Clock,
    AlertCircle,
    Settings,
    FileText,
    CheckCircle,
    BarChart3,
    ArrowRight,
    Activity,
    XCircle,
    RefreshCw,
} from 'lucide-react'
import Link from 'next/link'
import { useLoader } from '@/components/ui/LiveTabShell'
import { dateTimeText } from '@/lib/date-text'
import { approvalLabel, getApprovalReport, hoursText, rateText, type ApprovalReport } from '@/services/approval-report.service'
import { WorkflowService, WorkflowStatus } from '@/services/workflow.service'

const REPORT_DAYS = 30

type Activity = ApprovalReport['activity'][number]

const activityIcon: Record<Activity['type'], React.ReactNode> = {
    approved: <CheckCircle className="h-5 w-5 text-green-500" />,
    rejected: <XCircle className="h-5 w-5 text-red-500" />,
    cancelled: <XCircle className="h-5 w-5 text-gray-400" />,
    breached: <AlertCircle className="h-5 w-5 text-orange-500" />,
    created: <FileText className="h-5 w-5 text-blue-500" />,
}

function activityText({ type, actor }: Activity): string {
    switch (type) {
        case 'approved':
            return `Approved by ${actor}`
        case 'rejected':
            return `Rejected by ${actor}`
        case 'cancelled':
            return 'Cancelled'
        case 'breached':
            return `Deadline passed while waiting for ${actor}`
        default:
            return actor ? `Requested by ${actor}` : 'Requested'
    }
}

export default function WorkflowOverviewPage() {
    const { data, loading, error, retry } = useLoader(async () => {
        const [report, templates] = await Promise.all([
            getApprovalReport(REPORT_DAYS),
            WorkflowService.getAllWorkflowTemplates(),
        ])
        return { report, templates }
    })
    const report = data?.report

    if (loading) {
        return (
            <div className="p-6 flex items-center justify-center min-h-screen">
                <RefreshCw className="h-8 w-8 text-blue-500 animate-spin" />
            </div>
        )
    }

    if (error || !report) {
        return (
            <div className="p-6">
                <div className="flex items-center justify-between bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
                    <div>
                        <p className="font-medium">Error loading overview</p>
                        <p className="text-sm">{error ?? 'No data was returned'}</p>
                    </div>
                    <button onClick={retry} className="inline-flex items-center gap-1 text-sm font-medium hover:underline">
                        <RefreshCw className="h-4 w-4" />
                        Retry
                    </button>
                </div>
            </div>
        )
    }

    const { summary, waiting, activity } = report
    const totalWorkflows = data.templates.length
    const activeWorkflows = data.templates.filter((t) => t.status === WorkflowStatus.ACTIVE).length

    const quickLinks = [
        {
            title: 'Manage Workflows',
            description: 'View and edit all approval workflows',
            href: '/admin/workflows',
            icon: Settings,
            color: 'blue',
            stats: `${totalWorkflows} workflows`,
        },
        {
            title: 'SLA Analytics',
            description: 'Performance metrics and compliance tracking',
            href: '/admin/sla-analytics',
            icon: BarChart3,
            color: 'green',
            stats: summary.complianceRate === null ? 'No approvals yet' : `${rateText(summary.complianceRate)} compliance`,
        },
        {
            title: 'Delay Analysis',
            description: 'Identify bottlenecks and common delays',
            href: '/admin/delay-analysis',
            icon: Clock,
            color: 'orange',
            stats: `${summary.breached} approvals ran late`,
        },
        {
            title: 'Pending Approvals',
            description: 'Review and action pending requests',
            href: '/workflow/approvals',
            icon: CheckCircle,
            color: 'purple',
            stats: `${waiting.open} pending`,
        },
        {
            title: 'Workflow Builder',
            description: 'Create new approval workflows',
            href: '/admin/workflows/builder',
            icon: FileText,
            color: 'indigo',
            stats: 'Build workflow',
        },
        {
            title: 'Performance Reports',
            description: 'Export and share analytics reports',
            href: '/admin/sla-analytics',
            icon: TrendingUp,
            color: 'emerald',
            stats: 'Generate report',
        },
    ]

    return (
        <div className="p-6 space-y-3">
            {/* Header */}
            <div>
                <h1 className="text-2xl font-bold text-gray-900">Workflow Automation Overview</h1>
                <p className="text-gray-500 mt-1">
                    Centralized hub for approval workflows and analytics
                </p>
            </div>

            {/* Key Metrics */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Total Workflows</p>
                            <p className="text-3xl font-bold text-gray-900 mt-2">{totalWorkflows}</p>
                            <p className="text-sm text-gray-500 mt-1">{activeWorkflows} active</p>
                        </div>
                        <div className="p-3 bg-blue-100 rounded-full">
                            <Settings className="h-8 w-8 text-blue-600" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Total Approvals</p>
                            <p className="text-3xl font-bold text-gray-900 mt-2">{summary.total}</p>
                            <p className="text-sm text-gray-500 mt-1">Raised in the last {REPORT_DAYS} days</p>
                        </div>
                        <div className="p-3 bg-purple-100 rounded-full">
                            <Activity className="h-8 w-8 text-purple-600" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">SLA Compliance</p>
                            <p className="text-3xl font-bold text-gray-900 mt-2">{rateText(summary.complianceRate)}</p>
                            <p className="text-sm text-gray-500 mt-1">Approvals that kept their deadlines</p>
                        </div>
                        <div className="p-3 bg-green-100 rounded-full">
                            <BarChart3 className="h-8 w-8 text-green-600" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Avg Approval Time</p>
                            <p className="text-3xl font-bold text-gray-900 mt-2">{hoursText(summary.averageApprovalHours)}</p>
                            <p className="text-sm text-gray-500 mt-1">From request to decision</p>
                        </div>
                        <div className="p-3 bg-orange-100 rounded-full">
                            <Clock className="h-8 w-8 text-orange-600" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Quick Access Cards */}
            <div>
                <h2 className="text-lg font-semibold text-gray-900 mb-2">Quick Access</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                    {quickLinks.map((link, index) => {
                        const Icon = link.icon
                        const colorClasses = {
                            blue: 'bg-blue-50 text-blue-600 hover:bg-blue-100',
                            green: 'bg-green-50 text-green-600 hover:bg-green-100',
                            orange: 'bg-orange-50 text-orange-600 hover:bg-orange-100',
                            purple: 'bg-purple-50 text-purple-600 hover:bg-purple-100',
                            indigo: 'bg-indigo-50 text-indigo-600 hover:bg-indigo-100',
                            emerald: 'bg-emerald-50 text-emerald-600 hover:bg-emerald-100',
                        }

                        return (
                            <Link
                                key={index}
                                href={link.href}
                                className="bg-white p-3 rounded-lg border border-gray-200 hover:border-gray-300 hover:shadow-md transition-all group"
                            >
                                <div className="flex items-start justify-between">
                                    <div
                                        className={`p-3 rounded-lg ${colorClasses[link.color as keyof typeof colorClasses]}`}
                                    >
                                        <Icon className="h-6 w-6" />
                                    </div>
                                    <ArrowRight className="h-5 w-5 text-gray-400 group-hover:text-gray-600 transition-colors" />
                                </div>
                                <h3 className="text-lg font-semibold text-gray-900 mt-4">{link.title}</h3>
                                <p className="text-sm text-gray-500 mt-1">{link.description}</p>
                                <p className="text-sm font-medium text-gray-700 mt-3">{link.stats}</p>
                            </Link>
                        )
                    })}
                </div>
            </div>

            {/* Recent Activity */}
            <div className="bg-white rounded-lg border border-gray-200">
                <div className="p-6 border-b border-gray-200">
                    <h2 className="text-lg font-semibold text-gray-900">Recent Activity</h2>
                </div>
                <div className="divide-y divide-gray-200">
                    {activity.length === 0 && (
                        <p className="p-4 text-sm text-gray-500">No approvals were raised in the last {REPORT_DAYS} days.</p>
                    )}
                    {activity.map((entry) => (
                        <div key={`${entry.approvalId}-${entry.type}-${entry.at}`} className="p-4 hover:bg-gray-50 transition-colors">
                            <div className="flex items-start gap-2">
                                <div className="flex-shrink-0 mt-0.5">{activityIcon[entry.type]}</div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium text-gray-900">
                                        {entry.description || approvalLabel(entry.approvalType)}
                                    </p>
                                    <p className="text-sm text-gray-600">{activityText(entry)}</p>
                                </div>
                                <div className="flex-shrink-0">
                                    <p className="text-xs text-gray-500">{dateTimeText(entry.at)}</p>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Open approvals */}
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-3 rounded-lg border border-blue-200">
                <div className="flex items-start justify-between">
                    <div>
                        <h3 className="text-lg font-semibold text-gray-900 mb-2">Open Approvals</h3>
                        <ul className="space-y-2 text-sm text-gray-700">
                            <li>{waiting.open} waiting for a decision</li>
                            <li>{waiting.approaching} close to the deadline</li>
                            <li>{waiting.overdue} past the deadline</li>
                        </ul>
                    </div>
                    <div
                        className={`flex-shrink-0 px-4 py-2 rounded-lg text-sm font-medium ${
                            waiting.overdue ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                        }`}
                    >
                        {waiting.overdue ? 'Needs attention' : 'Nothing overdue'}
                    </div>
                </div>
            </div>
        </div>
    )
}
