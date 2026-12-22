'use client';

import React, { useState } from 'react';

// Types
export type HealthStatus = 'healthy' | 'degraded' | 'at_risk' | 'critical';
export type ProcessCategory = 'production' | 'supply_chain' | 'it_systems' | 'workforce' | 'facilities' | 'logistics' | 'finance' | 'customer_service';
export type RecoveryPriority = 'critical' | 'high' | 'medium' | 'low';

export interface CriticalProcess {
  id: string;
  name: string;
  category: ProcessCategory;
  description: string;
  status: HealthStatus;
  healthScore: number; // 0-100
  rto: number; // Recovery Time Objective in hours
  rpo: number; // Recovery Point Objective in hours
  mtpd: number; // Maximum Tolerable Period of Disruption in hours
  lastTested: Date | null;
  nextDrill?: Date | null;
  hasRecoveryPlan?: boolean;
  recoveryPriority: RecoveryPriority;
  dependencies: string[];
  backupProcedure: string;
  responsibleTeam: string;
  metrics: {
    uptime: number | null; // percentage
    incidentCount: number; // last 30 days
    avgRecoveryTime: number; // hours
  };
}

export interface IncidentHistory {
  id: string;
  processId: string;
  processName: string;
  type: 'outage' | 'degradation' | 'near_miss' | 'drill';
  severity: HealthStatus;
  startTime: Date;
  endTime: Date | null;
  duration: number; // hours
  rootCause: string;
  lessonsLearned: string;
  resolved: boolean;
}

export interface RecoveryPlan {
  id: string;
  processId: string;
  processName: string;
  steps: {
    order: number;
    action: string;
    responsible: string;
    estimatedTime: number; // minutes
    completed: boolean;
  }[];
  lastUpdated: Date;
  approvedBy: string;
}

export interface ContinuityMetric {
  name: string;
  value: number;
  target: number;
  unit: string;
  trend: 'up' | 'down' | 'stable';
  status: 'good' | 'warning' | 'critical';
}

export interface DrillStats {
  drillsYTD: number;
  avgRecoveryHours: number | null;
  avgRto: number | null;
  successRate: number | null;
}

export interface BusinessContinuityData {
  processes: CriticalProcess[];
  incidents: IncidentHistory[];
  metrics: ContinuityMetric[];
  drills: DrillStats;
}

interface BusinessContinuityStatusProps {
  className?: string;
  /** Plans from /production/resilience/business-continuity. */
  data?: BusinessContinuityData;
  /** Sets the next drill date of a process. */
  onScheduleDrill?: (process: CriticalProcess, date: Date) => Promise<void>;
  /** Loads a process's recovery plan (steps, owners). */
  onLoadRecoveryPlan?: (process: CriticalProcess) => Promise<RecoveryPlan>;
}

const EMPTY_DRILLS: DrillStats = { drillsYTD: 0, avgRecoveryHours: null, avgRto: null, successRate: null };

const BusinessContinuityStatus: React.FC<BusinessContinuityStatusProps> = ({ className = '', data, onScheduleDrill, onLoadRecoveryPlan }) => {
  const [activeView, setActiveView] = useState<'dashboard' | 'processes' | 'incidents' | 'drills'>('dashboard');
  const processes = data?.processes ?? [];
  const incidents = data?.incidents ?? [];
  const metrics = data?.metrics ?? [];
  const drills = data?.drills ?? EMPTY_DRILLS;
  const [selectedCategory, setSelectedCategory] = useState<ProcessCategory | 'all'>('all');
  const [scheduling, setScheduling] = useState<{ process: CriticalProcess; date: string } | null>(null);
  const [plan, setPlan] = useState<RecoveryPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const getHealthColor = (status: HealthStatus): string => {
    switch (status) {
      case 'healthy': return '#22c55e';
      case 'degraded': return '#eab308';
      case 'at_risk': return '#f59e0b';
      case 'critical': return '#dc2626';
    }
  };

  const getPriorityColor = (priority: RecoveryPriority): string => {
    switch (priority) {
      case 'critical': return '#dc2626';
      case 'high': return '#f59e0b';
      case 'medium': return '#3b82f6';
      case 'low': return '#22c55e';
    }
  };

  const getCategoryIcon = (category: ProcessCategory): string => {
    switch (category) {
      case 'production': return '🏭';
      case 'supply_chain': return '🔗';
      case 'it_systems': return '💻';
      case 'workforce': return '👥';
      case 'facilities': return '🏢';
      case 'logistics': return '🚚';
      case 'finance': return '💰';
      case 'customer_service': return '🎧';
      default: return '📁';
    }
  };

  const getIncidentTypeColor = (type: IncidentHistory['type']): string => {
    switch (type) {
      case 'outage': return '#dc2626';
      case 'degradation': return '#f59e0b';
      case 'near_miss': return '#eab308';
      case 'drill': return '#3b82f6';
    }
  };

  const filteredProcesses = processes.filter(p =>
    selectedCategory === 'all' || p.category === selectedCategory
  );

  const statusCounts = {
    healthy: processes.filter(p => p.status === 'healthy').length,
    degraded: processes.filter(p => p.status === 'degraded').length,
    at_risk: processes.filter(p => p.status === 'at_risk').length,
    critical: processes.filter(p => p.status === 'critical').length
  };

  const overallHealth = processes.length ? processes.reduce((sum, p) => sum + (Number(p.healthScore) || 0), 0) / (processes.length || 1) : 0;

  const renderDashboard = () => (
    <div className="space-y-3">
      {/* Overall Health Gauge */}
      <div className="grid grid-cols-3 gap-3">
        <div className="col-span-1 bg-white border border-gray-200 rounded-lg p-3">
          <h3 className="text-sm font-semibold text-gray-700 mb-2 text-center">Overall BCP Health</h3>
          <div className="relative w-40 h-40">
            <svg viewBox="0 0 100 100" className="w-full h-full transform -rotate-90">
              <circle cx="50" cy="50" r="40" fill="none" stroke="#e5e7eb" strokeWidth="12" />
              <circle
                cx="50"
                cy="50"
                r="40"
                fill="none"
                stroke={getHealthColor(overallHealth >= 80 ? 'healthy' : overallHealth >= 60 ? 'degraded' : overallHealth >= 40 ? 'at_risk' : 'critical')}
                strokeWidth="12"
                strokeDasharray={`${overallHealth * 2.51} 251`}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-center">
                <div className="text-3xl font-bold text-gray-800">{overallHealth.toFixed(0)}%</div>
                <div className="text-xs text-gray-500">Health Score</div>
              </div>
            </div>
          </div>
        </div>

        <div className="col-span-2 bg-white border border-gray-200 rounded-lg p-3">
          <h3 className="text-sm font-semibold text-gray-700 mb-2">Process Status Summary</h3>
          <div className="grid grid-cols-4 gap-3">
            {(['healthy', 'degraded', 'at_risk', 'critical'] as HealthStatus[]).map(status => (
              <div
                key={status}
                className="rounded-lg p-3 text-center"
                style={{ backgroundColor: `${getHealthColor(status)}15` }}
              >
                <div className="text-3xl font-bold" style={{ color: getHealthColor(status) }}>
                  {statusCounts[status]}
                </div>
                <div className="text-xs font-medium capitalize" style={{ color: getHealthColor(status) }}>
                  {status.replace('_', ' ')}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-4 pt-4 border-t">
            <div className="flex justify-between text-sm mb-2">
              <span className="text-gray-600">Process Health Distribution</span>
            </div>
            <div className="h-4 bg-gray-100 rounded-full overflow-hidden flex">
              {(['healthy', 'degraded', 'at_risk', 'critical'] as HealthStatus[]).map(status => {
                const width = processes.length ? (statusCounts[status] / processes.length) * 100 : 0;
                return width > 0 ? (
                  <div
                    key={status}
                    className="h-full transition-all"
                    style={{ width: `${width}%`, backgroundColor: getHealthColor(status) }}
                  ></div>
                ) : null;
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-6 gap-2">
        {metrics.map((metric, idx) => (
          <div key={idx} className="bg-white border border-gray-200 rounded-lg p-3">
            <div className="text-xs text-gray-500 mb-1">{metric.name}</div>
            <div className="flex items-end gap-2">
              <span className={`text-2xl font-bold ${
                metric.status === 'good' ? 'text-green-600' :
                metric.status === 'warning' ? 'text-amber-600' : 'text-red-600'
              }`}>
                {metric.value}{metric.unit}
              </span>
              <span className="text-xs text-gray-400 mb-1">/ {metric.target}{metric.unit}</span>
            </div>
            <div className="flex items-center gap-1 mt-1">
              {metric.trend === 'up' && <span className="text-green-500">↑</span>}
              {metric.trend === 'down' && <span className="text-red-500">↓</span>}
              {metric.trend === 'stable' && <span className="text-gray-400">→</span>}
              <span className="text-xs text-gray-500">{metric.trend}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Critical Processes Quick View */}
      <div className="bg-white border border-gray-200 rounded-lg p-3">
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-sm font-semibold text-gray-700">Critical Process Status</h3>
          <button
            onClick={() => setActiveView('processes')}
            className="text-xs text-blue-600 hover:text-blue-800"
          >
            View All →
          </button>
        </div>
        <div className="space-y-3">
          {processes.filter(p => p.recoveryPriority === 'critical').map(process => (
            <div
              key={process.id}
              className="flex items-center justify-between p-3 rounded-lg border"
              style={{ borderColor: getHealthColor(process.status) }}
            >
              <div className="flex items-center gap-3">
                <span className="text-xl">{getCategoryIcon(process.category)}</span>
                <div>
                  <div className="font-medium text-sm">{process.name}</div>
                  <div className="text-xs text-gray-500">{process.responsibleTeam}</div>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <div className="text-center">
                  <div className="text-lg font-bold" style={{ color: getHealthColor(process.status) }}>
                    {process.healthScore}%
                  </div>
                  <div className="text-xs text-gray-500">Health</div>
                </div>
                <div className="text-center">
                  <div className="text-sm font-medium text-gray-800">{process.rto}h</div>
                  <div className="text-xs text-gray-500">RTO</div>
                </div>
                <div className="text-center">
                  <div className="text-sm font-medium text-gray-800">{process.metrics.uptime != null ? `${process.metrics.uptime}%` : '—'}</div>
                  <div className="text-xs text-gray-500">Uptime</div>
                </div>
                <span
                  className="px-2 py-1 rounded text-xs font-medium text-white"
                  style={{ backgroundColor: getHealthColor(process.status) }}
                >
                  {process.status.replace('_', ' ').toUpperCase()}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Incidents */}
      <div className="bg-white border border-gray-200 rounded-lg p-3">
        <div className="flex justify-between items-center mb-2">
          <h3 className="text-sm font-semibold text-gray-700">Recent Incidents & Drills</h3>
          <button
            onClick={() => setActiveView('incidents')}
            className="text-xs text-blue-600 hover:text-blue-800"
          >
            View History →
          </button>
        </div>
        <div className="space-y-2">
          {incidents.slice(0, 3).map(incident => (
            <div
              key={incident.id}
              className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
            >
              <div className="flex items-center gap-3">
                <span
                  className="px-2 py-0.5 rounded text-xs font-medium text-white"
                  style={{ backgroundColor: getIncidentTypeColor(incident.type) }}
                >
                  {(incident.type ?? '').replace('_', ' ').toUpperCase()}
                </span>
                <div>
                  <div className="font-medium text-sm">{incident.processName}</div>
                  <div className="text-xs text-gray-500">{incident.rootCause}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-medium">{incident.duration}h duration</div>
                <div className="text-xs text-gray-500">{incident.startTime.toLocaleDateString()}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );

  const renderProcesses = () => (
    <div className="space-y-2">
      {/* Category Filter */}
      <div className="flex gap-2 flex-wrap">
        {(['all', 'production', 'supply_chain', 'it_systems', 'workforce', 'facilities', 'logistics', 'finance', 'customer_service'] as const).map(cat => (
          <button
            key={cat}
            onClick={() => setSelectedCategory(cat)}
            className={`px-3 py-1 rounded text-sm font-medium transition-colors flex items-center gap-1 ${
              selectedCategory === cat
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            {cat !== 'all' && <span>{getCategoryIcon(cat)}</span>}
            {cat === 'all' ? 'All' : cat.replace('_', ' ').charAt(0).toUpperCase() + cat.replace('_', ' ').slice(1)}
          </button>
        ))}
      </div>

      {/* Process Cards */}
      <div className="grid grid-cols-2 gap-2">
        {filteredProcesses.map(process => (
          <div
            key={process.id}
            className="bg-white border border-gray-200 rounded-lg p-3"
          >
            <div className="flex justify-between items-start mb-3">
              <div className="flex items-center gap-2">
                <span className="text-xl">{getCategoryIcon(process.category)}</span>
                <div>
                  <h4 className="font-semibold text-gray-800">{process.name}</h4>
                  <p className="text-xs text-gray-500">{process.responsibleTeam}</p>
                </div>
              </div>
              <div className="flex gap-2">
                <span
                  className="px-2 py-1 rounded text-xs font-medium text-white"
                  style={{ backgroundColor: getPriorityColor(process.recoveryPriority) }}
                >
                  {process.recoveryPriority.toUpperCase()}
                </span>
                <span
                  className="px-2 py-1 rounded text-xs font-medium text-white"
                  style={{ backgroundColor: getHealthColor(process.status) }}
                >
                  {process.healthScore}%
                </span>
              </div>
            </div>

            <p className="text-xs text-gray-600 mb-3">{process.description}</p>

            {/* Health Bar */}
            <div className="mb-3">
              <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${process.healthScore}%`, backgroundColor: getHealthColor(process.status) }}
                ></div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center mb-3">
              <div className="bg-gray-50 rounded p-2">
                <div className="text-sm font-bold text-gray-800">{process.rto}h</div>
                <div className="text-xs text-gray-500">RTO</div>
              </div>
              <div className="bg-gray-50 rounded p-2">
                <div className="text-sm font-bold text-gray-800">{process.rpo}h</div>
                <div className="text-xs text-gray-500">RPO</div>
              </div>
              <div className="bg-gray-50 rounded p-2">
                <div className="text-sm font-bold text-gray-800">{process.metrics.uptime != null ? `${process.metrics.uptime}%` : '—'}</div>
                <div className="text-xs text-gray-500">Uptime</div>
              </div>
              <div className="bg-gray-50 rounded p-2">
                <div className="text-sm font-bold text-gray-800">{process.metrics.incidentCount}</div>
                <div className="text-xs text-gray-500">Incidents</div>
              </div>
            </div>

            <div className="text-xs text-gray-500 mb-2">
              <span className="font-medium">Last Tested:</span> {process.lastTested ? process.lastTested.toLocaleDateString() : 'never'}
            </div>

            {process.dependencies.length > 0 && (
              <div className="pt-2 border-t">
                <div className="text-xs text-gray-500 mb-1">Dependencies:</div>
                <div className="flex flex-wrap gap-1">
                  {process.dependencies.map((dep, idx) => (
                    <span key={idx} className="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs rounded">
                      {dep}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  const renderIncidents = () => (
    <div className="space-y-2">
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="text-left p-3 text-xs font-semibold text-gray-600">Type</th>
              <th className="text-left p-3 text-xs font-semibold text-gray-600">Process</th>
              <th className="text-left p-3 text-xs font-semibold text-gray-600">Root Cause</th>
              <th className="text-center p-3 text-xs font-semibold text-gray-600">Duration</th>
              <th className="text-center p-3 text-xs font-semibold text-gray-600">Date</th>
              <th className="text-center p-3 text-xs font-semibold text-gray-600">Status</th>
            </tr>
          </thead>
          <tbody>
            {incidents.map(incident => (
              <tr key={incident.id} className="border-t hover:bg-gray-50">
                <td className="p-3">
                  <span
                    className="px-2 py-1 rounded text-xs font-medium text-white"
                    style={{ backgroundColor: getIncidentTypeColor(incident.type) }}
                  >
                    {(incident.type ?? '').replace('_', ' ').toUpperCase()}
                  </span>
                </td>
                <td className="p-3">
                  <div className="font-medium text-sm">{incident.processName}</div>
                </td>
                <td className="p-3">
                  <div className="text-sm text-gray-600">{incident.rootCause}</div>
                  <div className="text-xs text-gray-400 mt-1">
                    <span className="font-medium">Lessons:</span> {incident.lessonsLearned}
                  </div>
                </td>
                <td className="p-3 text-center">
                  <span className="font-medium">{incident.duration}h</span>
                </td>
                <td className="p-3 text-center text-sm">
                  {incident.startTime.toLocaleDateString()}
                </td>
                <td className="p-3 text-center">
                  {incident.resolved ? (
                    <span className="px-2 py-1 bg-green-100 text-green-700 text-xs rounded">Resolved</span>
                  ) : (
                    <span className="px-2 py-1 bg-red-100 text-red-700 text-xs rounded">Active</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );

  const renderDrills = () => (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <div className="text-sm text-gray-600 mb-1">Drills Completed (YTD)</div>
          <div className="text-3xl font-bold text-blue-600">{drills.drillsYTD}</div>
          <div className="text-xs text-gray-500 mt-1">{processes.length} plans on record</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <div className="text-sm text-gray-600 mb-1">Avg Recovery Time</div>
          <div className="text-3xl font-bold text-green-600">{drills.avgRecoveryHours != null ? `${Number(drills.avgRecoveryHours ?? 0).toFixed(1)}h` : '—'}</div>
          <div className="text-xs text-gray-500 mt-1">{drills.avgRto != null ? `Avg RTO: ${Number(drills.avgRto ?? 0).toFixed(1)}h` : 'No RTO set'}</div>
        </div>
        <div className="bg-white border border-gray-200 rounded-lg p-3">
          <div className="text-sm text-gray-600 mb-1">Success Rate</div>
          <div className="text-3xl font-bold text-green-600">{drills.successRate != null ? `${Number(drills.successRate ?? 0).toFixed(0)}%` : '—'}</div>
          <div className="text-xs text-gray-500 mt-1">Successful drills of all drills run</div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}

      <div className="bg-white border border-gray-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-gray-700 mb-2">Drill Schedule</h3>
        {processes.length === 0 && <p className="text-sm text-gray-400">No continuity plans on record.</p>}
        <div className="space-y-3">
          {processes.map(process => {
            const nextDrill = process.nextDrill ?? null;
            const daysUntil = nextDrill ? Math.ceil((nextDrill.getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : null;
            const overdue = daysUntil != null && daysUntil < 0;
            const isScheduling = scheduling?.process.id === process.id;

            return (
              <div key={process.id} className="flex items-center justify-between p-3 rounded-lg border border-gray-200">
                <div className="flex items-center gap-3">
                  <span className="text-xl">{getCategoryIcon(process.category)}</span>
                  <div>
                    <div className="font-medium text-sm">{process.name}</div>
                    <div className="text-xs text-gray-500">
                      Last tested: {process.lastTested ? process.lastTested.toLocaleDateString() : 'never'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {isScheduling && scheduling ? (
                    <>
                      <input
                        type="date"
                        value={scheduling.date}
                        onChange={(e) => setScheduling({ process, date: e.target.value })}
                        className="px-2 py-1 border border-gray-300 rounded text-xs"
                      />
                      <button
                        onClick={() => onScheduleDrill && scheduling.date && run(async () => {
                          await onScheduleDrill(process, new Date(`${scheduling.date}T09:00:00`));
                          setScheduling(null);
                        })}
                        disabled={busy || !scheduling.date}
                        className="px-3 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 disabled:opacity-50"
                      >
                        Save
                      </button>
                      <button onClick={() => setScheduling(null)} className="px-2 py-1 text-xs text-gray-500">Cancel</button>
                    </>
                  ) : (
                    <>
                      <div className="text-right">
                        <div className={`text-sm font-medium ${overdue ? 'text-red-600' : daysUntil != null && daysUntil < 14 ? 'text-amber-600' : 'text-gray-800'}`}>
                          {daysUntil == null ? 'Not scheduled' : overdue ? `${Math.abs(daysUntil)} days overdue` : `${daysUntil} days until next`}
                        </div>
                        {nextDrill && <div className="text-xs text-gray-500">Next: {nextDrill.toLocaleDateString()}</div>}
                      </div>
                      {onScheduleDrill && (
                        <button
                          onClick={() => setScheduling({ process, date: nextDrill ? nextDrill.toISOString().slice(0, 10) : '' })}
                          className="px-3 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 transition-colors"
                        >
                          Schedule
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg p-3">
        <h3 className="text-sm font-semibold text-gray-700 mb-2">Recovery Plans</h3>
        {processes.filter(p => p.hasRecoveryPlan).length === 0 && (
          <p className="text-sm text-gray-400">No recovery procedures recorded yet.</p>
        )}
        <div className="grid grid-cols-2 gap-2">
          {processes.filter(p => p.hasRecoveryPlan).map(process => (
            <button
              key={process.id}
              onClick={() => onLoadRecoveryPlan && run(async () => setPlan(await onLoadRecoveryPlan(process)))}
              disabled={busy || !onLoadRecoveryPlan}
              className="border border-gray-200 rounded-lg p-3 hover:border-blue-500 transition-colors text-left flex justify-between items-center"
            >
              <div>
                <div className="font-medium text-sm">{process.name}</div>
                <div className="text-xs text-gray-500">{process.responsibleTeam || 'No owner'}</div>
              </div>
              <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </button>
          ))}
        </div>
      </div>

      {plan && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50" onClick={() => setPlan(null)}>
          <div className="bg-white rounded-lg p-4 max-w-lg w-full mx-4" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-3">
              <h3 className="font-semibold text-gray-800">Recovery plan — {plan.processName}</h3>
              <button onClick={() => setPlan(null)} className="text-gray-400 hover:text-gray-600">✕</button>
            </div>
            {(plan.steps ?? []).length === 0 && <p className="text-sm text-gray-500">No steps recorded.</p>}
            <ol className="space-y-2">
              {(plan.steps ?? []).map(step => (
                <li key={step.order} className="p-2 bg-gray-50 rounded text-sm">
                  <span className="font-medium">{step.order}. {step.action}</span>
                  <div className="text-xs text-gray-500">{step.responsible} • {step.estimatedTime} min</div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className={`bg-gray-50 rounded-lg p-3 ${className}`}>
      <div className="flex justify-between items-center mb-3">
        <div>
          <h2 className="text-xl font-bold text-gray-800">Business Continuity Status</h2>
          <p className="text-sm text-gray-600">Visual health check of critical business processes</p>
        </div>
        <div className="flex gap-2">
          {(['dashboard', 'processes', 'incidents', 'drills'] as const).map(view => (
            <button
              key={view}
              onClick={() => setActiveView(view)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeView === view
                  ? 'bg-blue-600 text-white'
                  : 'bg-white text-gray-700 hover:bg-gray-100'
              }`}
            >
              {view.charAt(0).toUpperCase() + view.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {activeView === 'dashboard' && renderDashboard()}
      {activeView === 'processes' && renderProcesses()}
      {activeView === 'incidents' && renderIncidents()}
      {activeView === 'drills' && renderDrills()}
    </div>
  );
};

export default BusinessContinuityStatus;
