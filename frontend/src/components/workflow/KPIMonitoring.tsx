'use client'

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import { dateTimeText } from '@/lib/date-text';
import { CheckCircle, Clock, RefreshCw, TrendingDown, TrendingUp, Activity, XCircle, Zap } from 'lucide-react';
import apiClient from '@/lib/api-client'
import { useLoader } from '@/components/ui/LiveTabShell'

/** One approval workflow type, as GET api/workflow/analytics/metrics reports it. */
export interface WorkflowKPI {
  workflowType: string;
  total: number;
  completed: number;
  approved: number;
  rejected: number;
  pending: number;
  approvalRate: number | null;
  slaComplianceRate: number | null;
  averageHours: number | null;
  minHours: number | null;
  maxHours: number | null;
  lastStartedAt: string | null;
  startedLast7Days: number;
  startedPrior7Days: number;
}

export interface SystemMetrics {
  totalWorkflows: number;
  completedWorkflows: number;
  pendingWorkflows: number;
  rejectedWorkflows: number;
  averageCompletionTime: number;
  slaComplianceRate: number;
  byType: WorkflowKPI[];
  today: { startedToday: number; completedToday: number; rejectedToday: number; busiestHour: number | null };
}

const dash = '—'
const hours = (h: number | null) => (h === null ? dash : h < 1 ? `${Math.round(h * 60)} min` : `${h.toFixed(1)} h`)
const pct = (n: number | null) => (n === null ? dash : `${n.toFixed(1)}%`)
const hourRange = (h: number | null) => (h === null ? dash : `${String(h).padStart(2, '0')}:00 - ${String((h + 1) % 24).padStart(2, '0')}:00`)

function trendOf(kpi: WorkflowKPI): 'up' | 'down' | 'stable' {
  if (kpi.startedLast7Days > kpi.startedPrior7Days) return 'up'
  if (kpi.startedLast7Days < kpi.startedPrior7Days) return 'down'
  return 'stable'
}

const rateColor = (rate: number | null) =>
  rate === null ? 'text-gray-500' : rate >= 95 ? 'text-green-600' : rate >= 90 ? 'text-yellow-600' : 'text-red-600'
const rateBar = (rate: number | null) =>
  rate === null ? 'bg-gray-300' : rate >= 95 ? 'bg-green-600' : rate >= 90 ? 'bg-yellow-600' : 'bg-red-600'

/**
 * Approval workflow KPIs from the company's persisted approvals and their
 * steps: volumes, approval rate, SLA compliance and completion time per type.
 */
export default function KPIMonitoring() {
  const { data, loading, error, retry } = useLoader(
    async () => (await apiClient.get<{ data: SystemMetrics }>('/api/workflow/analytics/metrics')).data.data,
  )

  if (loading) return <div className="rounded-lg bg-white p-3 text-sm text-gray-500">Loading workflow metrics…</div>
  if (error || !data) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
        <span>{error ?? 'Workflow metrics are unavailable'}</span>
        <button onClick={retry} className="inline-flex items-center gap-1 font-medium hover:underline">
          <RefreshCw className="h-4 w-4" /> Retry
        </button>
      </div>
    )
  }

  const kpis = data.byType
  const decided = data.completedWorkflows
  const rejectionRate = decided ? (data.rejectedWorkflows / decided) * 100 : null
  const maxAvg = Math.max(1, ...kpis.map((k) => k.averageHours ?? 0))

  return (
    <div className="space-y-2">
      <div className="bg-white p-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-gray-900 flex items-center gap-3">
              KPI Monitoring Dashboard
            </h2>
            <p className="text-gray-600 mt-1">Approval workflow performance from recorded approvals and their steps</p>
          </div>
          <Button variant="outline" size="sm" onClick={retry}>
            <RefreshCw /> Refresh
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <div className="flex-shrink-0 text-gray-400">
            <Zap className="h-4 w-4" />
          </div>
          <div className="text-xl font-semibold text-gray-900 mb-1">{data.today.startedToday}</div>
          <div className="text-sm text-gray-600">Started Today</div>
          <div className="text-xs text-gray-500 mt-2">
            {data.today.completedToday} finished today • {data.pendingWorkflows} pending overall
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <div className="flex-shrink-0 text-gray-400">
            <CheckCircle className="h-4 w-4" />
          </div>
          <div className={`text-xl font-semibold mb-1 ${rateColor(data.totalWorkflows ? data.slaComplianceRate : null)}`}>
            {data.totalWorkflows ? pct(data.slaComplianceRate) : dash}
          </div>
          <div className="text-sm text-gray-600">SLA Compliance</div>
          <div className="text-xs text-gray-500 mt-2">{data.totalWorkflows} approvals measured</div>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <div className="flex-shrink-0 text-gray-400">
            <Clock className="h-4 w-4" />
          </div>
          <div className="text-xl font-semibold text-gray-900 mb-1">{decided ? hours(data.averageCompletionTime) : dash}</div>
          <div className="text-sm text-gray-600">Avg Completion Time</div>
          <div className="text-xs text-gray-500 mt-2">Busiest hour today: {hourRange(data.today.busiestHour)}</div>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <div className="flex-shrink-0 text-gray-400">
            <XCircle className="h-4 w-4" />
          </div>
          <div className="text-xl font-semibold text-red-600 mb-1">{pct(rejectionRate)}</div>
          <div className="text-sm text-gray-600">Rejection Rate</div>
          <div className="text-xs text-gray-500 mt-2">{data.rejectedWorkflows} of {decided} decided approvals</div>
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="p-3 bg-white border-b border-gray-200">
          <h3 className="text-sm font-semibold text-gray-900">Workflow Performance</h3>
          <p className="text-sm text-gray-600 mt-1">Per approval type. Trend compares runs started in the last 7 days with the 7 days before.</p>
        </div>

        {kpis.length === 0 ? (
          <div className="p-3 text-center text-sm text-gray-500">No approval workflows have run yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <DataGrid emptyText={null}>
              <thead>
                <tr>
                  {['Workflow Type', 'Runs', 'Approval Rate', 'Completion Time', 'SLA', 'Last Started', 'Trend'].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {kpis.map((kpi) => {
                  const trend = trendOf(kpi)
                  return (
                    <tr key={kpi.workflowType}>
                      <td className="font-medium text-gray-900">{kpi.workflowType}</td>
                      <td>
                        <div className="font-medium text-gray-900">{(kpi.total ?? 0).toLocaleString()}</div>
                        <div className="text-xs text-gray-500">
                          {kpi.approved} approved • {kpi.rejected} rejected • {kpi.pending} pending
                        </div>
                      </td>
                      <td>
                        <div className={`text-xl font-semibold ${rateColor(kpi.approvalRate)}`}>{pct(kpi.approvalRate)}</div>
                        <div className="w-full bg-gray-200 rounded-full h-2 mt-1">
                          <div className={`h-2 rounded-full ${rateBar(kpi.approvalRate)}`} style={{ width: `${kpi.approvalRate ?? 0}%` }} />
                        </div>
                      </td>
                      <td>
                        <div className="font-medium text-gray-900">{hours(kpi.averageHours)}</div>
                        <div className="text-xs text-gray-500">
                          {kpi.minHours === null ? dash : `${hours(kpi.minHours)} - ${hours(kpi.maxHours)}`}
                        </div>
                      </td>
                      <td className={`px-3 py-2 whitespace-nowrap font-medium ${rateColor(kpi.slaComplianceRate)}`}>{pct(kpi.slaComplianceRate)}</td>
                      <td className="text-gray-600">
                        {kpi.lastStartedAt ? dateTimeText(kpi.lastStartedAt) : dash}
                      </td>
                      <td>
                        <div className="flex items-center gap-1 text-gray-700">
                          {trend === 'up' ? <TrendingUp className="h-4 w-4 text-green-600" /> : trend === 'down' ? <TrendingDown className="h-4 w-4 text-red-600" /> : <Activity className="h-4 w-4 text-gray-600" />}
                          {kpi.startedLast7Days} vs {kpi.startedPrior7Days}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </DataGrid>
          </div>
        )}
      </div>

      {kpis.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
          <div className="bg-white border border-gray-200 rounded-lg p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">SLA Compliance by Type</h3>
            <div className="space-y-2">
              {kpis.slice(0, 5).map((kpi) => (
                <div key={kpi.workflowType}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm text-gray-700">{kpi.workflowType}</span>
                    <span className={`text-sm font-medium ${rateColor(kpi.slaComplianceRate)}`}>{pct(kpi.slaComplianceRate)}</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3">
                    <div className={`h-3 rounded-full ${rateBar(kpi.slaComplianceRate)}`} style={{ width: `${kpi.slaComplianceRate ?? 0}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-lg p-3">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Completion Time Comparison</h3>
            <div className="space-y-2">
              {kpis.slice(0, 5).map((kpi) => (
                <div key={kpi.workflowType}>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm text-gray-700">{kpi.workflowType}</span>
                    <span className="text-sm font-medium text-gray-900">{hours(kpi.averageHours)}</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-3">
                    <div
                      className="h-3 rounded-full bg-primary-600"
                      style={{ width: `${((kpi.averageHours ?? 0) / maxAvg) * 100}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
