'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import {
    Clock,
    AlertTriangle,
    TrendingUp,
    Download,
    RefreshCw,
    ChevronRight,
} from 'lucide-react'
import { useState } from 'react'
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
} from 'recharts'
import { RecordDetailsDialog } from '@/components/logistics/RecordDialogs'
import { useLoader } from '@/components/ui/LiveTabShell'
import { exportReport } from '@/lib/report-export'
import { approvalLabel, getApprovalReport, hoursText } from '@/services/approval-report.service'

const RANGE_DAYS = { '7d': 7, '30d': 30, '90d': 90 } as const

export default function DelayAnalysisPage() {
    const [viewingDelay, setViewingDelay] = useState<Record<string, unknown> | null>(null)
    const [timeRange, setTimeRange] = useState<keyof typeof RANGE_DAYS>('30d')
    const [selectedStage, setSelectedStage] = useState<string>('all')
    const { data: report, loading, error, retry } = useLoader(
        () => getApprovalReport(RANGE_DAYS[timeRange]),
        [timeRange],
    )

    if (loading) {
        return (
            <div className="p-3 flex items-center justify-center min-h-screen">
                <RefreshCw className="h-5 w-5 text-blue-500 animate-spin" />
            </div>
        )
    }

    if (error || !report) {
        return (
            <div className="p-3">
                <div className="flex items-center justify-between bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg">
                    <div>
                        <p className="font-medium">Error loading delay analysis</p>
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

    const stages = ['all', ...Array.from(new Set(report.delays.map((d) => d.stage)))]
    // A stage picked for another period may have no delays in this one.
    const stage = stages.includes(selectedStage) ? selectedStage : 'all'
    const delays = report.delays
        .filter((d) => stage === 'all' || d.stage === stage)
        .map((d) => ({ ...d, workflow: approvalLabel(d.approvalType), stageName: approvalLabel(d.stage) }))

    const totalDelays = delays.reduce((sum, d) => sum + d.delayCount, 0)
    const averageDelay = totalDelays
        ? Math.round((delays.reduce((sum, d) => sum + d.averageDelayHours * d.delayCount, 0) / totalDelays) * 10) / 10
        : null
    const longestDelay = totalDelays ? Math.max(...delays.map((d) => d.maxDelayHours)) : null

    const chartData = delays.map((d) => ({
        name: `${d.workflow}: ${d.stageName}`,
        averageDelay: d.averageDelayHours,
        maxDelay: d.maxDelayHours,
    }))

    const detailsOf = (d: (typeof delays)[number]) => ({
        workflow: d.workflow,
        stage: d.stageName,
        lateSteps: d.delayCount,
        stillWaiting: d.stillWaiting,
        averageDelayHours: d.averageDelayHours,
        longestDelayHours: d.maxDelayHours,
        comments: d.comments.join(' | ') || null,
    })

    return (
        <div className="p-3 space-y-2">
            {viewingDelay && (
                <RecordDetailsDialog title="Delay details" record={viewingDelay} onClose={() => setViewingDelay(null)} />
            )}
            {/* Header */}
            <div className="flex justify-between items-start">
                <div>
                    <h1 className="text-xl font-semibold text-gray-900">Delay Analysis</h1>
                    <p className="text-gray-500 mt-1">Identify bottlenecks and common delay patterns</p>
                </div>
                <div className="flex gap-3">
                    <select
                        value={timeRange}
                        onChange={(e) => setTimeRange(e.target.value as keyof typeof RANGE_DAYS)}
                        className="h-8 rounded border border-gray-300 px-2 text-sm"
                    >
                        <option value="7d">Last 7 days</option>
                        <option value="30d">Last 30 days</option>
                        <option value="90d">Last 90 days</option>
                    </select>
                    <Button variant="outline" onClick={() => exportReport('Delay Analysis', delays.map(detailsOf))}>
                        <Download />
                        Export
                    </Button>
                    <Button
                        onClick={retry}
                    >
                        <RefreshCw />
                        Refresh
                    </Button>
                </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Late Approval Steps</p>
                            <p className="text-xl font-semibold text-gray-900 mt-2">{totalDelays}</p>
                            <p className="text-sm text-gray-500 mt-1">Approvals raised in the last {report.days} days</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <AlertTriangle className="h-4 w-4" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Average Delay Time</p>
                            <p className="text-xl font-semibold text-gray-900 mt-2">
                                {hoursText(averageDelay)}
                            </p>
                            <p className="text-sm text-gray-500 mt-1">Past the deadline, per late step</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <Clock className="h-4 w-4" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Maximum Delay</p>
                            <p className="text-xl font-semibold text-gray-900 mt-2">
                                {hoursText(longestDelay)}
                            </p>
                            <p className="text-sm text-gray-500 mt-1">Longest time past a deadline</p>
                        </div>
                        <div className="flex-shrink-0 text-gray-400">
                            <TrendingUp className="h-4 w-4" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Role filter */}
            <div className="bg-white p-3 rounded-lg border border-gray-200">
                <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-gray-700">Filter by approver role:</span>
                    {stages.map((option) => (
                        <button
                            key={option}
                            onClick={() => setSelectedStage(option)}
                            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${stage === option
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                                }`}
                        >
                            {option === 'all' ? 'All roles' : approvalLabel(option)}
                        </button>
                    ))}
                </div>
            </div>

            {/* Delay Chart */}
            <div className="bg-white p-3 rounded-lg border border-gray-200">
                <h3 className="text-sm font-semibold text-gray-900 mb-2">
                    Delay Comparison by Workflow
                </h3>
                <ResponsiveContainer width="100%" height={460}>
                    <BarChart data={chartData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" angle={-45} textAnchor="end" height={170} interval={0} tick={{ fontSize: 12 }} />
                        <YAxis label={{ value: 'Hours', angle: -90, position: 'insideLeft' }} />
                        <Tooltip />
                        <Legend verticalAlign="top" />
                        <Bar dataKey="averageDelay" fill="#f59e0b" name="Avg Delay (h)" />
                        <Bar dataKey="maxDelay" fill="#ef4444" name="Max Delay (h)" />
                    </BarChart>
                </ResponsiveContainer>
            </div>

            {/* Detailed Delay Table */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="p-3 border-b border-gray-200">
                    <h3 className="text-sm font-semibold text-gray-900">Delay Details</h3>
                    <p className="text-sm text-gray-500 mt-1">Late steps by workflow and approver role, with what approvers wrote when they decided</p>
                </div>
                <div className="overflow-x-auto">
                    <DataGrid>
                        <thead>
                            <tr>
                                <th>
                                    Workflow
                                </th>
                                <th>
                                    Approver Role
                                </th>
                                <th>
                                    Delay Count
                                </th>
                                <th>
                                    Avg Delay (h)
                                </th>
                                <th>
                                    Max Delay (h)
                                </th>
                                <th>
                                    Approver Comments
                                </th>
                                <th>
                                    Actions
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            {delays.length === 0 && (
                                <tr>
                                    <td colSpan={7} className="text-center text-gray-500">
                                        No approval step missed its deadline in this period.
                                    </td>
                                </tr>
                            )}
                            {delays.map((delay) => (
                                <tr key={`${delay.approvalType}-${delay.stage}`}>
                                    <td>
                                        <div className="font-medium text-gray-900">{delay.workflow}</div>
                                    </td>
                                    <td>
                                        <span className="inline-flex px-1.5 py-0.5 text-xs font-medium rounded bg-blue-100 text-blue-800">
                                            {delay.stageName}
                                        </span>
                                    </td>
                                    <td>
                                        <div className="flex items-center">
                                            <span className="font-semibold text-red-600">
                                                {delay.delayCount}
                                            </span>
                                            {delay.stillWaiting > 0 && (
                                                <span className="ml-2 text-xs text-gray-500">{delay.stillWaiting} still waiting</span>
                                            )}
                                        </div>
                                    </td>
                                    <td>
                                        <span className="text-gray-900">{delay.averageDelayHours}</span>
                                    </td>
                                    <td>
                                        <span className="font-medium text-red-600">
                                            {delay.maxDelayHours}
                                        </span>
                                    </td>
                                    <td>
                                        <div className="text-gray-600 space-y-1">
                                            {delay.comments.length === 0 && <span className="text-gray-400">None recorded</span>}
                                            {delay.comments.map((reason) => (
                                                <div key={reason} className="flex items-start gap-1">
                                                    <span className="text-gray-400">•</span>
                                                    <span>{reason}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </td>
                                    <td>
                                        <button onClick={() => setViewingDelay(detailsOf(delay))} className="text-blue-600 hover:text-blue-700 font-medium flex items-center gap-1">
                                            View Details
                                            <ChevronRight className="h-4 w-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </DataGrid>
                </div>
            </div>

            {/* Recommendations */}
            <div className="bg-white p-3 rounded-lg border border-blue-200">
                <h3 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-blue-600" />
                    Ways to Reduce Delays
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <div className="bg-white p-3 rounded-lg">
                        <h4 className="font-medium text-gray-900 mb-2">Automate Reminders</h4>
                        <p className="text-sm text-gray-600">
                            Remind approvers before a deadline passes with a workflow automation rule.
                        </p>
                    </div>
                    <div className="bg-white p-3 rounded-lg">
                        <h4 className="font-medium text-gray-900 mb-2">Delegate Authority</h4>
                        <p className="text-sm text-gray-600">
                            Allow backup approvers for high-workload periods to prevent bottlenecks.
                        </p>
                    </div>
                    <div className="bg-white p-3 rounded-lg">
                        <h4 className="font-medium text-gray-900 mb-2">Pre-Fill Data</h4>
                        <p className="text-sm text-gray-600">
                            Ask for complete data when a request is raised, so approvers do not have to send it back.
                        </p>
                    </div>
                    <div className="bg-white p-3 rounded-lg">
                        <h4 className="font-medium text-gray-900 mb-2">Parallel Approvals</h4>
                        <p className="text-sm text-gray-600">
                            Enable parallel approvals for non-dependent levels to reduce total cycle time.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    )
}
