'use client'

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
        <div className="p-6 space-y-3">
            {viewingDelay && (
                <RecordDetailsDialog title="Delay details" record={viewingDelay} onClose={() => setViewingDelay(null)} />
            )}
            {/* Header */}
            <div className="flex justify-between items-start">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">Delay Analysis</h1>
                    <p className="text-gray-500 mt-1">Identify bottlenecks and common delay patterns</p>
                </div>
                <div className="flex gap-3">
                    <select
                        value={timeRange}
                        onChange={(e) => setTimeRange(e.target.value as keyof typeof RANGE_DAYS)}
                        className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="7d">Last 7 days</option>
                        <option value="30d">Last 30 days</option>
                        <option value="90d">Last 90 days</option>
                    </select>
                    <button onClick={() => exportReport('Delay Analysis', delays.map(detailsOf))} className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2">
                        <Download className="h-4 w-4" />
                        Export
                    </button>
                    <button
                        onClick={retry}
                        className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2"
                    >
                        <RefreshCw className="h-4 w-4" />
                        Refresh
                    </button>
                </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Late Approval Steps</p>
                            <p className="text-3xl font-bold text-gray-900 mt-2">{totalDelays}</p>
                            <p className="text-sm text-gray-500 mt-1">Approvals raised in the last {report.days} days</p>
                        </div>
                        <div className="p-3 bg-red-100 rounded-full">
                            <AlertTriangle className="h-8 w-8 text-red-600" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Average Delay Time</p>
                            <p className="text-3xl font-bold text-gray-900 mt-2">
                                {hoursText(averageDelay)}
                            </p>
                            <p className="text-sm text-gray-500 mt-1">Past the deadline, per late step</p>
                        </div>
                        <div className="p-3 bg-orange-100 rounded-full">
                            <Clock className="h-8 w-8 text-orange-600" />
                        </div>
                    </div>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Maximum Delay</p>
                            <p className="text-3xl font-bold text-gray-900 mt-2">
                                {hoursText(longestDelay)}
                            </p>
                            <p className="text-sm text-gray-500 mt-1">Longest time past a deadline</p>
                        </div>
                        <div className="p-3 bg-red-100 rounded-full">
                            <TrendingUp className="h-8 w-8 text-red-600" />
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
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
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
                <div className="p-6 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">Delay Details</h3>
                    <p className="text-sm text-gray-500 mt-1">Late steps by workflow and approver role, with what approvers wrote when they decided</p>
                </div>
                <div className="overflow-x-auto">
                    <table className="min-w-full">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Workflow
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Approver Role
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Delay Count
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Avg Delay (h)
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Max Delay (h)
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Approver Comments
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Actions
                                </th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {delays.length === 0 && (
                                <tr>
                                    <td colSpan={7} className="px-3 py-6 text-center text-sm text-gray-500">
                                        No approval step missed its deadline in this period.
                                    </td>
                                </tr>
                            )}
                            {delays.map((delay) => (
                                <tr key={`${delay.approvalType}-${delay.stage}`} className="hover:bg-gray-50">
                                    <td className="px-3 py-2 whitespace-nowrap">
                                        <div className="text-sm font-medium text-gray-900">{delay.workflow}</div>
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap">
                                        <span className="inline-flex px-2 py-1 text-xs font-medium rounded-full bg-blue-100 text-blue-800">
                                            {delay.stageName}
                                        </span>
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap">
                                        <div className="flex items-center">
                                            <span className="text-sm font-semibold text-red-600">
                                                {delay.delayCount}
                                            </span>
                                            {delay.stillWaiting > 0 && (
                                                <span className="ml-2 text-xs text-gray-500">{delay.stillWaiting} still waiting</span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap">
                                        <span className="text-sm text-gray-900">{delay.averageDelayHours}</span>
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap">
                                        <span className="text-sm font-medium text-red-600">
                                            {delay.maxDelayHours}
                                        </span>
                                    </td>
                                    <td className="px-3 py-2">
                                        <div className="text-sm text-gray-600 space-y-1">
                                            {delay.comments.length === 0 && <span className="text-gray-400">None recorded</span>}
                                            {delay.comments.map((reason) => (
                                                <div key={reason} className="flex items-start gap-1">
                                                    <span className="text-gray-400">•</span>
                                                    <span>{reason}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap">
                                        <button onClick={() => setViewingDelay(detailsOf(delay))} className="text-blue-600 hover:text-blue-700 text-sm font-medium flex items-center gap-1">
                                            View Details
                                            <ChevronRight className="h-4 w-4" />
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Recommendations */}
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-3 rounded-lg border border-blue-200">
                <h3 className="text-lg font-semibold text-gray-900 mb-2 flex items-center gap-2">
                    <AlertTriangle className="h-5 w-5 text-blue-600" />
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
