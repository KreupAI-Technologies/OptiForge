'use client'

import {
    Clock,
    CheckCircle,
    XCircle,
    Users,
    Download,
    RefreshCw,
} from 'lucide-react'
import { useState } from 'react'
import {
    LineChart,
    Line,
    PieChart,
    Pie,
    Cell,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
} from 'recharts'
import { useLoader } from '@/components/ui/LiveTabShell'
import { dateText } from '@/lib/date-text'
import { exportReport } from '@/lib/report-export'
import { approvalLabel, getApprovalReport, hoursText, rateText, rateTone } from '@/services/approval-report.service'

const RANGE_DAYS = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 } as const

const RATE_TEXT = { green: 'text-green-600', yellow: 'text-yellow-600', red: 'text-red-600', gray: 'text-gray-500' }
const RATE_BAR = { green: 'bg-green-500', yellow: 'bg-yellow-500', red: 'bg-red-500', gray: 'bg-gray-300' }
const RATE_BADGE = {
    green: 'bg-green-100 text-green-800',
    yellow: 'bg-yellow-100 text-yellow-800',
    red: 'bg-red-100 text-red-800',
    gray: 'bg-gray-100 text-gray-700',
}

const COLORS = {
    onTime: '#10b981',
    approaching: '#f59e0b',
    breached: '#ef4444',
    primary: '#3b82f6',
}

export default function SLAAnalyticsPage() {
    const [timeRange, setTimeRange] = useState<keyof typeof RANGE_DAYS>('30d')
    const { data: report, loading: isLoading, error, retry } = useLoader(
        () => getApprovalReport(RANGE_DAYS[timeRange]),
        [timeRange],
    )

    if (isLoading) {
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
                        <p className="font-medium">Error loading SLA analytics</p>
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

    const { summary: metrics, byType, approvers } = report
    const trendData = report.trend.map((t) => ({
        ...t,
        date: dateText(t.to, undefined, { day: 'numeric', month: 'short' }),
    }))
    const pieData = [
        { name: 'On Time', value: metrics.onTime, color: COLORS.onTime },
        { name: 'Approaching', value: metrics.approaching, color: COLORS.approaching },
        { name: 'Breached', value: metrics.breached, color: COLORS.breached },
    ].filter((slice) => slice.value > 0)

    const exportFigures = () =>
        exportReport('SLA Analytics', {
            summary: metrics,
            workflowPerformance: byType.map((w) => ({ ...w, approvalType: approvalLabel(w.approvalType) })),
            approverPerformance: approvers.map(({ approverId: _id, ...a }) => ({ ...a, role: approvalLabel(a.role) })),
            trend: report.trend,
        })

    return (
        <div className="p-6 space-y-3">
            {/* Header */}
            <div className="flex justify-between items-start">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">SLA Analytics Dashboard</h1>
                    <p className="text-gray-500 mt-1">Performance metrics and compliance tracking</p>
                </div>
                <div className="flex gap-3">
                    {/* Time Range Selector */}
                    <select
                        value={timeRange}
                        onChange={(e) => setTimeRange(e.target.value as keyof typeof RANGE_DAYS)}
                        className="px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                        <option value="7d">Last 7 days</option>
                        <option value="30d">Last 30 days</option>
                        <option value="90d">Last 90 days</option>
                        <option value="1y">Last year</option>
                    </select>
                    <button onClick={exportFigures} className="px-4 py-2 text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 flex items-center gap-2">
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

            {/* Key Metrics Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
                {/* Overall Compliance */}
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">SLA Compliance</p>
                            <p className="text-3xl font-bold text-gray-900 mt-2">{rateText(metrics.complianceRate)}</p>
                            <p className="text-sm text-gray-500 mt-1">Approvals that kept their deadlines</p>
                        </div>
                        <div className="p-3 bg-green-100 rounded-full">
                            <CheckCircle className="h-8 w-8 text-green-600" />
                        </div>
                    </div>
                </div>

                {/* On Time */}
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">On Time</p>
                            <p className="text-3xl font-bold text-gray-900 mt-2">{metrics.onTime}</p>
                            <p className="text-sm text-gray-500 mt-1">of {metrics.total} total</p>
                        </div>
                        <div className="p-3 bg-green-100 rounded-full">
                            <CheckCircle className="h-8 w-8 text-green-600" />
                        </div>
                    </div>
                </div>

                {/* Approaching */}
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Approaching SLA</p>
                            <p className="text-3xl font-bold text-gray-900 mt-2">{metrics.approaching}</p>
                            <p className="text-sm text-yellow-600 mt-1">Waiting, close to the deadline</p>
                        </div>
                        <div className="p-3 bg-yellow-100 rounded-full">
                            <Clock className="h-8 w-8 text-yellow-600" />
                        </div>
                    </div>
                </div>

                {/* Breached */}
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between">
                        <div>
                            <p className="text-sm text-gray-500">Breached</p>
                            <p className="text-3xl font-bold text-gray-900 mt-2">{metrics.breached}</p>
                            <p className="text-sm text-red-600 mt-1">Decided late or overdue now</p>
                        </div>
                        <div className="p-3 bg-red-100 rounded-full">
                            <XCircle className="h-8 w-8 text-red-600" />
                        </div>
                    </div>
                </div>
            </div>

            {/* Average Times */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between mb-2">
                        <h3 className="text-lg font-semibold text-gray-900">Average Approval Time</h3>
                        <Clock className="h-5 w-5 text-gray-400" />
                    </div>
                    <p className="text-4xl font-bold text-blue-600">{hoursText(metrics.averageApprovalHours)}</p>
                    <p className="text-sm text-gray-500 mt-2">From submission to completion</p>
                </div>

                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <div className="flex items-center justify-between mb-2">
                        <h3 className="text-lg font-semibold text-gray-900">Average Response Time</h3>
                        <Users className="h-5 w-5 text-gray-400" />
                    </div>
                    <p className="text-4xl font-bold text-blue-600">{hoursText(metrics.averageResponseHours)}</p>
                    <p className="text-sm text-gray-500 mt-2">Per approver action</p>
                </div>
            </div>

            {/* Charts Row 1 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {/* Status Distribution Pie Chart */}
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">Approval Status Distribution</h3>
                    {pieData.length === 0 && <p className="text-sm text-gray-500">No approvals were raised in this period.</p>}
                    <ResponsiveContainer width="100%" height={300}>
                        <PieChart>
                            <Pie
                                data={pieData}
                                cx="50%"
                                cy="50%"
                                labelLine={false}
                                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                                outerRadius={100}
                                fill="#8884d8"
                                dataKey="value"
                            >
                                {pieData.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={entry.color} />
                                ))}
                            </Pie>
                            <Tooltip />
                            <Legend />
                        </PieChart>
                    </ResponsiveContainer>
                </div>

                {/* Trend Line Chart */}
                <div className="bg-white p-3 rounded-lg border border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900 mb-2">SLA Compliance Trend</h3>
                    <ResponsiveContainer width="100%" height={300}>
                        <LineChart data={trendData}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="date" />
                            <YAxis domain={[0, 100]} unit="%" />
                            <Tooltip />
                            <Legend />
                            <Line connectNulls type="linear" dataKey="complianceRate" stroke="#3b82f6" strokeWidth={2} name="Compliance %" />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* Workflow Performance Table */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="p-6 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">Workflow Performance</h3>
                    <p className="text-sm text-gray-500 mt-1">Performance metrics by workflow type</p>
                </div>
                <div className="overflow-x-auto">
                    <table className="min-w-full">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Workflow
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Total
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    On Time
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Breached
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Avg Time (h)
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Compliance
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Status
                                </th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {byType.length === 0 && (
                                <tr>
                                    <td colSpan={7} className="px-3 py-6 text-center text-sm text-gray-500">
                                        No approvals were raised in this period.
                                    </td>
                                </tr>
                            )}
                            {byType.map((workflow) => (
                                <tr key={workflow.approvalType} className="hover:bg-gray-50">
                                    <td className="px-3 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                        {approvalLabel(workflow.approvalType)}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
                                        {workflow.total}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-sm text-green-600">
                                        {workflow.onTime}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-sm text-red-600">
                                        {workflow.breached}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
                                        {workflow.averageHours ?? '–'}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-sm font-medium">
                                        <span className={RATE_TEXT[rateTone(workflow.complianceRate)]}>
                                            {rateText(workflow.complianceRate)}
                                        </span>
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap">
                                        <div className="w-full bg-gray-200 rounded-full h-2">
                                            <div
                                                className={`h-2 rounded-full ${RATE_BAR[rateTone(workflow.complianceRate)]}`}
                                                style={{ width: `${workflow.complianceRate ?? 0}%` }}
                                            />
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Approver Performance */}
            <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                <div className="p-6 border-b border-gray-200">
                    <h3 className="text-lg font-semibold text-gray-900">Approver Performance</h3>
                    <p className="text-sm text-gray-500 mt-1">Individual approver metrics</p>
                </div>
                <div className="overflow-x-auto">
                    <table className="min-w-full">
                        <thead className="bg-gray-50">
                            <tr>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Approver
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Role
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Total Tasks
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    On Time
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Avg Response (h)
                                </th>
                                <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                                    Compliance
                                </th>
                            </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                            {approvers.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="px-3 py-6 text-center text-sm text-gray-500">
                                        No approver had a task in this period.
                                    </td>
                                </tr>
                            )}
                            {approvers.map((approver) => (
                                <tr key={approver.approverId} className="hover:bg-gray-50">
                                    <td className="px-3 py-2 whitespace-nowrap">
                                        <div className="flex items-center">
                                            <div className="flex-shrink-0 h-10 w-10 bg-blue-100 rounded-full flex items-center justify-center">
                                                <span className="text-blue-600 font-medium">
                                                    {approver.approverName.split(' ').map((n) => n[0]).join('').slice(0, 2)}
                                                </span>
                                            </div>
                                            <div className="ml-3">
                                                <div className="text-sm font-medium text-gray-900">{approver.approverName}</div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-500">
                                        {approvalLabel(approver.role)}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
                                        {approver.tasks}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-sm text-green-600">
                                        {approver.onTime}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap text-sm text-gray-900">
                                        {approver.averageResponseHours ?? '–'}
                                    </td>
                                    <td className="px-3 py-2 whitespace-nowrap">
                                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${RATE_BADGE[rateTone(approver.complianceRate)]}`}>
                                            {rateText(approver.complianceRate)}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    )
}
