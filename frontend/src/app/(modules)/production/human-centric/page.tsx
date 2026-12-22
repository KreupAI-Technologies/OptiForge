'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  PersonalizedDashboard,
  RoleBasedViews,
  OperatorWorkstation,
  SkillMatrixVisualization,
  WorkloadBalanceCharts,
  ErgonomicAlerts,
} from '@/components/industry4';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { ProductionAdvancedService as api } from '@/services/production/production-advanced.service';
import { NoticeBar, useActionRunner, useApiList } from '@/components/production/advanced/shared';
import { toSkillMatrix } from '@/components/industry4/skill-matrix';
import { dashboardFigures } from '@/components/industry4/dashboard-figures';
import { operatorFromMemberId, toWorkload } from '@/components/industry4/workload-insights';
import type { TimeframeType } from '@/components/industry4/WorkloadBalanceCharts';
import apiClient from '@/lib/api-client';
import type { CurrentJob, JobStatus, QualityCheck, WorkstationQuickAction } from '@/components/industry4/OperatorWorkstation';
import type { QuickAction, RoleDashboard, UserRole } from '@/components/industry4/RoleBasedViews';
import { useAuth } from '@/context/AuthContext';

const OPEN_WO = ['Released', 'In Progress', 'On Hold'];
const n = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const pct = (v: number | null) => (v == null ? '—' : `${v.toFixed(1)}%`);
const mean = (xs: unknown[]) => {
  const v = xs.map(Number).filter(Number.isFinite);
  return v.length ? v.reduce((a, b) => a + b, 0) / (v.length || 1) : null;
};
const JOB_STATUS: Record<string, JobStatus> = {
  'In Progress': 'in_progress',
  'On Hold': 'paused',
  Completed: 'completed',
  Closed: 'completed',
};

function toJob(wo: any, station: any): CurrentJob {
  return {
    id: wo.id,
    workOrderId: wo.workOrderNumber ?? wo.id,
    productName: wo.itemName ?? '',
    operationName: wo.operationName ?? '',
    targetQuantity: n(wo.plannedQuantity),
    // producedQuantity counts every unit made, scrap included (as work-order screens read it).
    completedQuantity: Math.max(0, n(wo.producedQuantity) - n(wo.rejectedQuantity)),
    scrapQuantity: n(wo.rejectedQuantity),
    startTime: wo.actualStartDate ? new Date(wo.actualStartDate) : undefined,
    status: JOB_STATUS[wo.status] ?? 'not_started',
    machineId: station?.workstationCode ?? '',
    machineName: station?.workstationName ?? wo.workCenterName ?? '',
  };
}

/** Role dashboards from work orders, OEE, maintenance and NCR records. */
function buildDashboards(workOrders: any[], oee: any[], maintenance: any[], ncrs: any[], stations: any[]): Partial<Record<UserRole, RoleDashboard>> {
  const open = workOrders.filter((w) => OPEN_WO.includes(w.status));
  const inProgress = workOrders.filter((w) => w.status === 'In Progress');
  const onHold = workOrders.filter((w) => w.status === 'On Hold');
  const done = workOrders.filter((w) => ['Completed', 'Closed'].includes(w.status));
  const onTime = done.filter((w) => w.actualEndDate && w.plannedEndDate && new Date(w.actualEndDate) <= new Date(w.plannedEndDate));
  const late = open.filter((w) => w.plannedEndDate && new Date(w.plannedEndDate).getTime() < Date.now());
  const openMaint = maintenance.filter((m) => !['completed', 'rejected', 'cancelled'].includes(String(m.status)));
  const openNcrs = ncrs.filter((x) => !['closed', 'cancelled'].includes(String(x.status)));
  const produced = open.reduce((s, w) => s + n(w.producedQuantity), 0);
  const planned = open.reduce((s, w) => s + n(w.plannedQuantity), 0);
  const rejected = workOrders.reduce((s, w) => s + n(w.rejectedQuantity), 0);
  const producedAll = workOrders.reduce((s, w) => s + n(w.producedQuantity), 0);
  const qualityRate = producedAll ? ((producedAll - rejected) / producedAll) * 100 : null;
  const avgOee = mean(oee.map((r) => r.oee));
  const byMachine = new Map<string, number[]>();
  for (const r of oee) {
    const k = r.machineName ?? r.workCenterName ?? 'Unassigned';
    byMachine.set(k, [...(byMachine.get(k) ?? []), n(r.oee)]);
  }
  const lowest = Array.from(byMachine.entries())
    .map(([k, v]) => ({ label: k, value: v.reduce((a, b) => a + b, 0) / (v.length || 1) }))
    .sort((a, b) => a.value - b.value)
    .slice(0, 5);
  const staffed = stations.filter((s) => s.currentOperatorId);
  const woLine = (w: any) => ({ label: `${w.workOrderNumber} · ${w.itemName ?? ''}`, value: `${n(w.producedQuantity)}/${n(w.plannedQuantity)}` });
  const statusCounts = new Map<string, number>();
  for (const w of workOrders) statusCounts.set(w.status, (statusCounts.get(w.status) ?? 0) + 1);

  return {
    operator: {
      tiles: [
        { label: 'Jobs in progress', value: inProgress.length },
        { label: 'Units produced (open jobs)', value: produced.toLocaleString(), hint: `of ${planned.toLocaleString()} planned` },
        { label: 'Quality rate', value: pct(qualityRate), tone: qualityRate != null && qualityRate < 95 ? 'warn' : 'good' },
        { label: 'Jobs on hold', value: onHold.length, tone: onHold.length ? 'warn' : 'neutral' },
      ],
      lists: [{ title: 'Jobs in progress', items: inProgress.slice(0, 8).map(woLine), emptyText: 'No jobs running.' }],
    },
    supervisor: {
      tiles: [
        { label: 'Staffed workstations', value: `${staffed.length}/${stations.length}` },
        { label: 'Open work orders', value: open.length },
        { label: 'Late work orders', value: late.length, tone: late.length ? 'bad' : 'good' },
        { label: 'Open maintenance', value: openMaint.length, tone: openMaint.length ? 'warn' : 'good' },
      ],
      lists: [
        { title: 'On hold', items: onHold.slice(0, 8).map(woLine), emptyText: 'Nothing on hold.' },
        {
          title: 'Operators at workstations',
          items: staffed.slice(0, 8).map((s) => ({ label: s.workstationName, value: s.currentOperatorName ?? '' })),
          emptyText: 'No operator is assigned to a workstation.',
        },
      ],
    },
    manager: {
      tiles: [
        { label: 'Average OEE', value: pct(avgOee), hint: `${oee.length} OEE records` },
        { label: 'Quality rate', value: pct(qualityRate) },
        { label: 'On-time completion', value: pct(done.length ? (onTime.length / done.length) * 100 : null), hint: `${done.length} completed orders` },
        { label: 'Open NCRs', value: openNcrs.length, tone: openNcrs.length ? 'warn' : 'good' },
      ],
      lists: [
        { title: 'Lowest OEE', items: lowest.map((x) => ({ label: x.label, value: `${Number(x.value ?? 0).toFixed(1)}%` })), emptyText: 'No OEE records.' },
        { title: 'Late work orders', items: late.slice(0, 8).map(woLine), emptyText: 'Nothing is late.' },
      ],
    },
    executive: {
      tiles: [
        { label: 'Orders completed', value: done.length },
        { label: 'Open orders', value: open.length },
        { label: 'Average OEE', value: pct(avgOee) },
        { label: 'Maintenance backlog', value: openMaint.length },
      ],
      lists: [
        {
          title: 'Work orders by status',
          items: Array.from(statusCounts.entries()).map(([label, count]) => ({ label, value: String(count) })),
          emptyText: 'No work orders.',
        },
      ],
    },
  };
}

type ViewType = 'personalized' | 'role-based' | 'workstation' | 'skills' | 'workload' | 'ergonomics';

export default function HumanCentricPage() {
  const [currentView, setCurrentView] = useState<ViewType>('personalized');
  const router = useRouter();
  const { user } = useAuth();
  const meName = user?.fullName || user?.username || 'Operator';
  const meId = user?.id ?? 'unknown-user';

  const workOrders = useApiList(() => api.getWorkOrders());
  const oee = useApiList(() => api.getOeeRecords());
  const maintenance = useApiList(() => api.getMaintenanceRequests());
  const ncrs = useApiList(() => api.getNcrs());
  const stations = useApiList(() => api.getOperatorWorkstations());
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const figures = useMemo(
    () =>
      workOrders.loading
        ? null
        : dashboardFigures(workOrders.items, oee.items, maintenance.items, ncrs.items, stations.items),
    [workOrders.loading, workOrders.items, oee.items, maintenance.items, ncrs.items, stations.items],
  );
  const roleLoading = workOrders.loading || oee.loading || maintenance.loading || ncrs.loading || stations.loading;
  useEffect(() => {
    if (!roleLoading) setLastUpdated(new Date());
  }, [roleLoading]);
  const dashboards = useMemo(
    () => buildDashboards(workOrders.items, oee.items, maintenance.items, ncrs.items, stations.items),
    [workOrders.items, oee.items, maintenance.items, ncrs.items, stations.items],
  );
  const hrList = (path: string) => async () => {
    const res = await apiClient.get(path);
    return Array.isArray(res.data) ? res.data : [];
  };
  const hrSkills = useApiList(hrList('/hr/skills'));
  const userSkills = useApiList(hrList('/hr/user-skills'));
  const employees = useApiList(hrList('/hr/employees'));
  const skillGaps = useApiList(hrList('/hr/skill-gaps'));
  const matrix = useMemo(
    () => toSkillMatrix(hrSkills.items, userSkills.items, employees.items, skillGaps.items),
    [hrSkills.items, userSkills.items, employees.items, skillGaps.items],
  );
  const ergonomic = useApiList(() => ProductionOrphanService.getErgonomicAlerts());
  const { notice, setNotice, busy, run } = useActionRunner(ergonomic.reload);
  const shopFloor = useApiList(() => ProductionOrphanService.getShopFloorControl());
  const workCenters = useApiList(() => api.getWorkCenters());
  const [timeframe, setTimeframe] = useState<TimeframeType>('week');
  const workload = useMemo(
    () => toWorkload(shopFloor.items, workCenters.items, timeframe, new Date(), workOrders.items),
    [shopFloor.items, workCenters.items, timeframe, workOrders.items],
  );
  const workloadRunner = useActionRunner(shopFloor.reload);

  const refreshAll = () => {
    workOrders.reload();
    oee.reload();
    maintenance.reload();
    ncrs.reload();
    stations.reload();
  };

  const [stationId, setStationId] = useState<string>('');
  const station = (stations.items ?? []).find((x: any) => x.id === stationId) ?? stations.items[0];
  const stationWo = station?.currentWorkOrderId ? (workOrders.items ?? []).find((w: any) => w.id === station.currentWorkOrderId) : null;
  const currentJob = useMemo(() => (stationWo ? toJob(stationWo, station) : null), [stationWo, station]);

  const handleJobAction = async (action: string, jobId: string) => {
    if (action === 'start') {
      const wo = (workOrders.items ?? []).find((w: any) => w.id === jobId);
      if (wo && ['Draft', 'Submitted'].includes(wo.status)) throw new Error(`${wo.workOrderNumber} must be released before it can start`);
      await api.startWorkOrder(jobId);
    } else if (action === 'pause') await api.holdWorkOrder(jobId, `Paused at ${station?.workstationName ?? 'workstation'} by ${meName}`);
    else if (action === 'resume') await api.resumeWorkOrder(jobId);
    else if (action === 'complete') await api.completeWorkOrder(jobId);
    await workOrders.reload();
  };
  const handleQuantity = async (good: number, scrap: number) => {
    if (!stationWo) throw new Error('No work order is running at this workstation');
    // Produced is the total made (good + scrap); rejected is the scrap within it.
    await api.updateWorkOrderProgress(stationWo.id, n(stationWo.producedQuantity) + good + scrap, n(stationWo.rejectedQuantity) + scrap);
    await workOrders.reload();
  };
  const handleQuality = async (checks: QualityCheck[]) => {
    const failed = checks.filter((c) => c.result === 'fail');
    const woNo = stationWo?.workOrderNumber ?? '';
    if (failed.length) {
      await api.createNcr({
        title: `In-process check failed${woNo ? ` on ${woNo}` : ''}: ${failed.map((c) => c.name).join(', ')}`,
        productCode: stationWo?.itemCode ?? null,
        productName: stationWo?.itemName ?? null,
        workOrder: woNo || null,
        quantityAffected: 0,
        detectedBy: meName,
        detectedDate: new Date().toISOString().slice(0, 10),
        detectedStage: 'in-process',
        severity: 'minor',
        status: 'open',
        description: `Failed at ${station?.workstationName ?? 'workstation'}: ${failed.map((c) => `${c.name} (${c.specification})`).join('; ')}`,
      });
      await ncrs.reload();
    } else {
      await api.logTeamActivity({
        userId: meId,
        userName: meName,
        activityType: 'task_completed',
        activityDescription: `In-process quality checks passed (${checks.map((c) => c.name).join(', ')})`,
        resourceType: 'quality_check',
        resourceId: stationWo?.id ?? null,
        resourceName: woNo || station?.workstationName || 'workstation',
        workstationId: station?.id ?? null,
      });
    }
  };
  const raiseMaintenance = async (type: string, description: string, priority = type === 'urgent' ? 'high' : 'medium') => {
    await api.createMaintenanceRequest({
      equipmentCode: station?.workstationCode ?? 'WORKSTATION',
      equipmentName: station?.workstationName ?? 'Workstation',
      requestType: type === 'scheduled' ? 'preventive' : 'corrective',
      priority,
      status: 'pending',
      requestDate: new Date().toISOString().slice(0, 10),
      description: `[${type}] ${description || 'Raised from the operator workstation'}${stationWo ? ` (work order ${stationWo.workOrderNumber})` : ''}`,
    });
    await maintenance.reload();
  };
  const alertChannel = (channelId: string, channelName: string, content: string) =>
    api.sendTeamMessage({
      channelId,
      channelName,
      channelType: 'department',
      senderId: meId,
      senderName: meName,
      messageType: 'alert',
      content,
      metadata: { priority: 'urgent' },
    });
  const where = `${station?.workstationName ?? 'a workstation'}${stationWo ? ` (${stationWo.workOrderNumber})` : ''}`;
  const handleQuickAction = async (action: WorkstationQuickAction) => {
    if (action === 'emergency') {
      await raiseMaintenance('emergency', `EMERGENCY stop at ${where}`, 'critical');
      await alertChannel('supervisors', 'Supervisors', `EMERGENCY at ${where}, raised by ${meName}`);
    } else if (action === 'supervisor') {
      await alertChannel('supervisors', 'Supervisors', `${meName} needs a supervisor at ${where}`);
    } else if (action === 'material') {
      await alertChannel('material-handling', 'Material Handling', `${meName} requests material at ${where}`);
    } else if (action === 'docs' && stationWo) {
      router.push(`/production/work-orders/view/${stationWo.id}`);
    }
  };

  const ROUTES: Record<string, string> = {
    logDefect: '/production/quality/ncr',
    callMaintenance: '/production/maintenance',
    assignWork: '/production/work-orders',
    approveTime: '/hr/attendance',
    shiftReport: '/production/collaboration',
    createSchedule: '/production/scheduling',
    viewAnalytics: '/production/analytics',
    manageResources: '/production/capacity-planning',
    strategicView: '/production/analytics',
    financialDashboard: '/finance',
    crossPlantView: '/production/real-time-monitoring',
  };
  const handleRoleAction = (action: QuickAction) => {
    if (['startJob', 'pauseJob', 'completeJob', 'requestMaterial'].includes(action.action)) {
      setCurrentView('workstation');
      return;
    }
    const to = ROUTES[action.action];
    if (to) router.push(to);
  };

  const [skillMatrices, setSkillMatrices] = useState<any[]>([]);
  const [smLoading, setSmLoading] = useState(true);
  const [smError, setSmError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setSmLoading(true);
      setSmError(null);
      try {
        const raw = await ProductionOrphanService.getSkillMatrices();
        if (!cancelled) setSkillMatrices(Array.isArray(raw) ? raw : []);
      } catch (err) {
        if (!cancelled) {
          setSmError(err instanceof Error ? err.message : 'Failed to load skill matrix records');
          setSkillMatrices([]);
        }
      } finally {
        if (!cancelled) setSmLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const views: { id: ViewType; name: string; icon: string; description: string }[] = [
    { id: 'personalized', name: 'Personalized Dashboard', icon: '🎨', description: 'Customizable widget layout' },
    { id: 'role-based', name: 'Role-Based Views', icon: '👔', description: 'Pre-configured interfaces' },
    { id: 'workstation', name: 'Operator Workstation', icon: '🏭', description: 'Shop floor interface' },
    { id: 'skills', name: 'Skill Matrix', icon: '📊', description: 'Skills gap analysis' },
    { id: 'workload', name: 'Workload Balance', icon: '⚖️', description: 'Team distribution' },
    { id: 'ergonomics', name: 'Ergonomic Alerts', icon: '🧘', description: 'Wellness & breaks' },
  ];

  const renderContent = () => {
    switch (currentView) {
      case 'personalized':
        return <PersonalizedDashboard figures={figures} />;
      case 'role-based':
        return (
          <RoleBasedViews
            currentRole="supervisor"
            userName={meName}
            dashboards={dashboards}
            loading={roleLoading}
            lastUpdated={lastUpdated}
            onRefresh={refreshAll}
            onActionClick={handleRoleAction}
          />
        );
      case 'workstation':
        return (
          <OperatorWorkstation
            operatorName={meName}
            currentJob={currentJob}
            workstations={(stations.items ?? []).map((w: any) => ({
              id: w.id,
              label: `${w.workstationCode} · ${w.workstationName}${w.currentOperatorName ? ` (${w.currentOperatorName})` : ''}`,
            }))}
            selectedWorkstationId={station?.id}
            onSelectWorkstation={setStationId}
            onJobAction={handleJobAction}
            onQuantityUpdate={handleQuantity}
            onQualityCheck={handleQuality}
            onMaintenanceRequest={(type, description) => raiseMaintenance(type, description)}
            onQuickAction={handleQuickAction}
          />
        );
      case 'skills':
        return (
          <SkillMatrixVisualization
            skills={matrix.skills}
            employees={matrix.employees}
            onTrainingRequest={(employee, skill) =>
              router.push(`/hr/training-development?employee=${encodeURIComponent(employee.id)}&skill=${encodeURIComponent(skill.id)}`)
            }
          />
        );
      case 'workload':
        return (
          <>
            <NoticeBar notice={workloadRunner.notice} onClose={() => workloadRunner.setNotice(null)} />
            {(shopFloor.error || workCenters.error) && (
              <div className="mb-3 rounded-lg border border-red-700 bg-red-900/20 p-3 text-sm text-red-300">
                {shopFloor.error || workCenters.error}
              </div>
            )}
            <WorkloadBalanceCharts
              teams={workload.teams}
              tasks={workload.tasks}
              unassignedTasks={workload.unassignedTasks}
              timeframe={timeframe}
              onTimeframeChange={setTimeframe}
              loading={shopFloor.loading || workCenters.loading}
              busy={Boolean(workloadRunner.busy)}
              onReassign={(task, to) =>
                workloadRunner.run(
                  task.id,
                  () => ProductionOrphanService.assignShopFloorOperator(task.id, operatorFromMemberId(to)),
                  `${task.name} moved to ${to.name}.`,
                )
              }
            />
          </>
        );
      case 'ergonomics':
        return (
          <>
            <NoticeBar notice={notice} onClose={() => setNotice(null)} />
            <ErgonomicAlerts
              alerts={ergonomic.items}
              loading={ergonomic.loading}
              busyId={busy}
              onAcknowledge={(a) => run(a.id, () => api.acknowledgeErgonomicAlert(a.id), `${a.alertNumber} acknowledged.`)}
              onResolve={(a, action) => run(a.id, () => api.resolveErgonomicAlert(a.id, action), `${a.alertNumber} resolved.`)}
              onScheduleFollowUp={(a, date) => run(a.id, () => api.scheduleErgonomicFollowUp(a.id, date), `Follow-up for ${a.alertNumber} set for ${date}.`)}
            />
          </>
        );
      default:
        return <PersonalizedDashboard figures={figures} />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-950">
      {/* Header */}
      <div className="bg-gray-900 border-b border-gray-800 px-3 py-2">
        <div className="flex items-center justify-between">
          <div>
            <div className="flex items-center gap-3">
              <span className="text-3xl">👥</span>
              <div>
                <h1 className="text-2xl font-bold text-white">Human-Centric Design</h1>
                <p className="text-gray-400">Industry 5.0 - People-focused manufacturing interfaces</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="text-right">
              <p className="text-sm text-gray-400">Feature Category</p>
              <p className="text-white font-medium">Industry 5.0 - Human-Centric</p>
            </div>
            <div className="w-12 h-12 bg-gradient-to-br from-green-500 to-emerald-600 rounded-xl flex items-center justify-center">
              <span className="text-2xl">🌱</span>
            </div>
          </div>
        </div>
      </div>

      {/* View Selector */}
      <div className="bg-gray-900/50 border-b border-gray-800 px-3 py-2">
        <div className="flex gap-2 overflow-x-auto pb-2">
          {views.map(view => (
            <button
              key={view.id}
              onClick={() => setCurrentView(view.id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium whitespace-nowrap transition-all ${
                currentView === view.id
                  ? 'bg-green-600 text-white shadow-lg shadow-green-600/30'
                  : 'bg-gray-800 text-gray-400 hover:bg-gray-700 hover:text-white'
              }`}
            >
              <span className="text-xl">{view.icon}</span>
              <div className="text-left">
                <p className="font-medium">{view.name}</p>
                <p className={`text-xs ${currentView === view.id ? 'text-green-200' : 'text-gray-500'}`}>
                  {view.description}
                </p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Content */}
      <div className="p-6">
        {/* Live Skill Matrix Records */}
        <div className="mb-3 bg-gray-900/50 border border-gray-800 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-lg font-semibold text-white">Live Skill Matrix Records</h3>
            <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
          </div>
          {smLoading && (
            <p className="text-sm text-gray-400">Loading skill matrix records…</p>
          )}
          {smError && !smLoading && (
            <p className="text-sm text-red-400">{smError}</p>
          )}
          {!smLoading && !smError && skillMatrices.length === 0 && (
            <p className="text-sm text-gray-400">No skill matrix records</p>
          )}
          {!smLoading && !smError && skillMatrices.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500 border-b border-gray-800">
                    <th className="py-2 pr-4 font-medium">Employee</th>
                    <th className="py-2 pr-4 font-medium">Skill</th>
                    <th className="py-2 pr-4 font-medium">Level</th>
                    <th className="py-2 pr-4 font-medium">Department</th>
                  </tr>
                </thead>
                <tbody>
                  {skillMatrices.map((m: any, i: number) => (
                    <tr key={m.id ?? i} className="border-b border-gray-800/50">
                      <td className="py-2 pr-4 text-white">{m.employeeName ?? m.name ?? m.id ?? '—'}</td>
                      <td className="py-2 pr-4 text-gray-400">{m.skillName ?? m.skill ?? '—'}</td>
                      <td className="py-2 pr-4 text-gray-400">{m.level ?? m.proficiency ?? '—'}</td>
                      <td className="py-2 pr-4 text-gray-400">{m.department ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Feature Info Card */}
        <div className="mb-3 bg-gradient-to-r from-green-900/30 to-emerald-900/30 border border-green-700/50 rounded-xl p-3">
          <div className="flex items-start gap-2">
            <div className="w-12 h-12 bg-green-600/20 rounded-lg flex items-center justify-center flex-shrink-0">
              <span className="text-2xl">{views.find(v => v.id === currentView)?.icon}</span>
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-white mb-1">
                {views.find(v => v.id === currentView)?.name}
              </h3>
              <p className="text-gray-400 text-sm">
                {currentView === 'personalized' &&
                  'Drag-and-drop widget customization allows each user to arrange their dashboard according to their preferences and role. Save custom layouts and quickly access the metrics that matter most to you.'}
                {currentView === 'role-based' &&
                  'Pre-configured interfaces optimized for different roles: Operators see job-focused views, Supervisors get team management tools, Managers access analytics, and Executives view strategic dashboards.'}
                {currentView === 'workstation' &&
                  'Simplified touch-friendly interface designed for shop floor use. Large buttons, clear status indicators, and quick actions make it easy to log production data, report issues, and manage jobs.'}
                {currentView === 'skills' &&
                  'Visualize the gap between current employee skills and required competencies. Identify training needs, track certifications, and plan workforce development initiatives.'}
                {currentView === 'workload' &&
                  'Monitor team workload distribution to identify overloaded or underutilized team members. Balance assignments for optimal productivity and employee wellbeing.'}
                {currentView === 'ergonomics' &&
                  'Proactive wellness alerts for break reminders, posture corrections, and fatigue warnings. Integrates with IoT sensors for real-time ergonomic monitoring on the shop floor.'}
              </p>
            </div>
            <div className="flex-shrink-0">
              <span className="px-3 py-1 bg-green-600/20 text-green-400 text-sm font-medium rounded-full">
                Industry 5.0
              </span>
            </div>
          </div>
        </div>

        {/* Content Area */}
        <div className={currentView === 'workstation' ? '' : 'bg-gray-900/30 rounded-xl'}>
          {renderContent()}
        </div>
      </div>

      {/* Footer Info */}
      <div className="fixed bottom-0 left-0 right-0 bg-gray-900 border-t border-gray-800 px-3 py-2">
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center gap-3">
            <span className="text-gray-400">
              <span className="text-green-400 font-medium">6</span> Human-Centric Components
            </span>
            <span className="text-gray-400">
              <span className="text-blue-400 font-medium">Industry 5.0</span> - Sustainable & People-First
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-2 text-gray-400">
              <span className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              All Systems Operational
            </span>
          </div>
        </div>
      </div>

      {/* Bottom padding for fixed footer */}
      <div className="h-16" />
    </div>
  );
}
