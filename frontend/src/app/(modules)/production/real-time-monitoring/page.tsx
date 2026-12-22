'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  Gauge,
  Cpu,
  Waves,
  Factory,
  AlertTriangle,
  Settings,
  Maximize2,
  RefreshCw,
  Download,
} from 'lucide-react';
import { LiveOEEDashboard } from '@/components/industry4/LiveOEEDashboard';
import { MachineStatusGrid, Machine } from '@/components/industry4/MachineStatusGrid';
import { IoTSensorCharts } from '@/components/industry4/IoTSensorCharts';
import { ProductionLineFlow, Station } from '@/components/industry4/ProductionLineFlow';
import { RealTimeAlertsBanner, ProductionAlert } from '@/components/industry4/RealTimeAlertsBanner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { ProductionAdvancedService as api } from '@/services/production/production-advanced.service';
import { productionSettingsService } from '@/services/production/production-settings.service';
import { exportToCsv } from '@/lib/export';
import { NoticeBar, avg, useActionRunner, useApiList } from '@/components/production/advanced/shared';
import { toMachines } from '@/components/production/advanced/industry4-mappers';
import { assessmentsFor, lineFlow, oeeView, productionAlerts, sensorSeries } from '@/components/industry4/monitoring-insights';

// ============================================================================
// Types
// ============================================================================

type ViewMode = 'dashboard' | 'oee' | 'machines' | 'sensors' | 'flow' | 'alerts';

// ============================================================================
// Quick Stats Component
// ============================================================================

function QuickStats({ oee, machines, alerts }: { oee: number | null; machines: Machine[]; alerts: number }) {
  const running = machines.filter((m) => m.status === 'running').length;
  const produced = machines.reduce((sum, m) => sum + (Number(m.partsProduced) || 0), 0);
  const stats = [
    { label: 'OEE (latest day)', value: oee == null ? '—' : `${oee.toFixed(1)}%`, trend: 'from recorded OEE', color: 'text-green-600', icon: Gauge },
    { label: 'Active Machines', value: `${running}/${machines.length}`, trend: 'work centres running a job', color: 'text-blue-600', icon: Cpu },
    { label: 'Produced (open jobs)', value: produced.toLocaleString(), trend: 'units on in-progress work orders', color: 'text-purple-600', icon: Activity },
    { label: 'Machine Alerts', value: String(alerts), trend: 'health, predicted failures, overdue maintenance', color: 'text-red-600', icon: AlertTriangle },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
      {stats.map((stat, index) => {
        const Icon = stat.icon;
        return (
          <Card key={index}>
            <CardContent className="pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500 dark:text-gray-400">{stat.label}</p>
                  <p className={`text-2xl font-bold ${stat.color}`}>{stat.value}</p>
                  <p className="text-xs text-gray-400 mt-1">{stat.trend}</p>
                </div>
                <div className={`p-3 rounded-lg bg-gray-100 dark:bg-gray-700`}>
                  <Icon className={`w-6 h-6 ${stat.color}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

// ============================================================================
// View Selector Component
// ============================================================================

function ViewSelector({
  currentView,
  onViewChange,
}: {
  currentView: ViewMode;
  onViewChange: (view: ViewMode) => void;
}) {
  const views: { id: ViewMode; label: string; icon: React.ElementType }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: Activity },
    { id: 'oee', label: 'OEE Monitor', icon: Gauge },
    { id: 'machines', label: 'Machines', icon: Cpu },
    { id: 'sensors', label: 'IoT Sensors', icon: Waves },
    { id: 'flow', label: 'Production Flow', icon: Factory },
    { id: 'alerts', label: 'Alerts', icon: AlertTriangle },
  ];

  return (
    <div className="flex flex-wrap gap-2">
      {views.map(view => {
        const Icon = view.icon;
        const isActive = currentView === view.id;
        return (
          <button
            key={view.id}
            onClick={() => onViewChange(view.id)}
            className={`
              flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-colors
              ${isActive
                ? 'bg-blue-600 text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600'
              }
            `}
          >
            <Icon className="w-4 h-4" />
            {view.label}
          </button>
        );
      })}
    </div>
  );
}

// ============================================================================
// Main Dashboard Page
// ============================================================================

export default function RealTimeMonitoringPage() {
  const [currentView, setCurrentView] = useState<ViewMode>('dashboard');
  const [selectedMachine, setSelectedMachine] = useState<Machine | null>(null);
  const [selectedProductionLine, setSelectedProductionLine] = useState('all');

  // Live primary data list — equipment health from the NestJS domain backend.
  const [equipmentHealth, setEquipmentHealth] = useState<any[]>([]);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setHealthLoading(true);
      setHealthError(null);
      try {
        const raw = await ProductionOrphanService.getEquipmentHealth();
        if (!cancelled) setEquipmentHealth(Array.isArray(raw) ? raw : []);
      } catch (err) {
        if (!cancelled) {
          setHealthError(err instanceof Error ? err.message : 'Failed to load equipment health');
          setEquipmentHealth([]);
        }
      } finally {
        if (!cancelled) setHealthLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const router = useRouter();
  const workCenters = useApiList(() => api.getWorkCenters());
  const workOrders = useApiList(() => api.getWorkOrders());
  const oeeRecords = useApiList(() => api.getOeeRecords());
  const lines = useApiList(() => productionSettingsService.findAllProductionLines() as Promise<any[]>);
  const downtime = useApiList(() => api.getDowntimeRecords());
  const anomalies = useApiList(() => api.getAnomalies());

  const selectedLine = useMemo(
    () => (lines.items ?? []).find((l: any) => l.id === selectedProductionLine) ?? null,
    [lines.items, selectedProductionLine],
  );
  const lineName = selectedLine ? (selectedLine.name ?? selectedLine.code ?? 'Line') : 'All lines';
  // Work centres on the selected line (all work centres for "All lines").
  const lineCenters = useMemo(() => {
    if (!selectedLine) return workCenters.items;
    const ids = new Set((Array.isArray(selectedLine.workCenters) ? selectedLine.workCenters : []).map((w: any) => w.workCenterId));
    return (workCenters.items ?? []).filter((w: any) => ids.has(w.id));
  }, [selectedLine, workCenters.items]);
  const machines = useMemo(
    () => toMachines(lineCenters, workOrders.items, equipmentHealth),
    [lineCenters, workOrders.items, equipmentHealth],
  );
  const machineAlerts = machines.reduce((n, m) => n + (m.alerts ?? []).length, 0);
  const oee = useMemo(() => oeeView(oeeRecords.items, selectedLine?.id), [oeeRecords.items, selectedLine]);
  // Line flow needs one line: the selected one, else the first line.
  const flowLine = selectedLine ?? lines.items[0] ?? null;
  const flow = useMemo(
    () => lineFlow(flowLine, workCenters.items, workOrders.items, downtime.items),
    [flowLine, workCenters.items, workOrders.items, downtime.items],
  );
  const alerts = useMemo(
    () =>
      productionAlerts({
        downtime: downtime.items,
        health: equipmentHealth,
        anomalies: anomalies.items,
        workOrders: workOrders.items,
      }),
    [downtime.items, equipmentHealth, anomalies.items, workOrders.items],
  );
  // Sensor readings: the machine picked in the grid, else the first machine with readings.
  const sensorMachine = useMemo(() => {
    const pick = (m: { id: string; name: string }) => {
      const wc = (workCenters.items ?? []).find((w: any) => w.id === m.id);
      return { id: m.id, name: m.name, code: wc?.workCenterCode };
    };
    if (selectedMachine) return pick(selectedMachine);
    const withReadings = machines.find((m) => {
      const wc = (workCenters.items ?? []).find((w: any) => w.id === m.id);
      return assessmentsFor(equipmentHealth, { id: m.id, code: wc?.workCenterCode }).some(
        (a) => Array.isArray(a.sensorReadings) && (a.sensorReadings ?? []).length > 0,
      );
    });
    return withReadings ? pick(withReadings) : null;
  }, [selectedMachine, machines, workCenters.items, equipmentHealth]);
  const sensors = useMemo(
    () => sensorSeries(assessmentsFor(equipmentHealth, sensorMachine), 30),
    [equipmentHealth, sensorMachine],
  );
  const [detail, setDetail] = useState<{ title: string; text: string } | null>(null);
  const { notice, setNotice, busy, run } = useActionRunner();
  const reloadAll = () => {
    workCenters.reload();
    workOrders.reload();
    oeeRecords.reload();
    downtime.reload();
    anomalies.reload();
    lines.reload();
  };

  const raiseMaintenance = (machineId: string, description: string) => {
    const wc = (workCenters.items ?? []).find((w: any) => w.id === machineId);
    const name = wc?.workCenterName ?? machineId;
    run(
      `mr-${machineId}`,
      () =>
        api.createMaintenanceRequest({
          equipmentCode: wc?.workCenterCode ?? machineId,
          equipmentName: name,
          location: [wc?.building, wc?.area].filter(Boolean).join(' / ') || null,
          requestType: 'corrective',
          priority: 'high',
          status: 'pending',
          requestDate: new Date().toISOString().slice(0, 10),
          description,
        }),
      `Maintenance request raised for ${name}.`,
    );
  };

  const handleMachineClick = (machine: Machine) => {
    setSelectedMachine(machine);
  };

  const handleStationClick = (station: Station) => {
    setDetail({
      title: station.name,
      text: `${station.type} station, ${station.status}. ${station.itemsProcessed} items processed at ${Math.round(station.efficiency)}% efficiency${station.currentItem ? `; now on ${station.currentItem}` : ''}.`,
    });
  };

  const handleAlertClick = (alert: ProductionAlert) => {
    setDetail({ title: alert.title, text: `${alert.message} (${alert.source}, ${alert.timestamp.toLocaleTimeString()})` });
  };

  const handleExport = () =>
    exportToCsv('equipment-health', equipmentHealth, [
      { key: 'equipmentCode', label: 'Code' },
      { key: 'equipmentName', label: 'Equipment' },
      { key: 'healthScore', label: 'Health score' },
      { key: 'healthStatus', label: 'Status' },
      { key: 'assessmentDate', label: 'Assessed' },
    ]);

  const oeeAvg = oee ? oee.oee : avg((oeeRecords.items ?? []).map((r: any) => r.oee));

  const renderContent = () => {
    switch (currentView) {
      case 'oee':
        return (
          <div className="space-y-3">
            <LiveOEEDashboard data={oee} lineName={lineName} loading={oeeRecords.loading} showDetails />
          </div>
        );

      case 'machines':
        return (
          <MachineStatusGrid
            lineName={lineName}
            onMachineClick={handleMachineClick}
            data={machines}
            onRefresh={() => { workCenters.reload(); workOrders.reload(); }}
            onAlertClick={(machineId, alert) => raiseMaintenance(machineId, alert)}
          />
        );

      case 'sensors':
        return (
          <IoTSensorCharts sensors={sensors} machineName={sensorMachine?.name ?? null} loading={healthLoading} />
        );

      case 'flow':
        return (
          <ProductionLineFlow flow={flow} loading={lines.loading} onStationClick={handleStationClick} />
        );

      case 'alerts':
        return (
          <RealTimeAlertsBanner
            alerts={alerts}
            loading={downtime.loading || anomalies.loading}
            soundEnabled
            maxVisibleAlerts={10}
            onAlertClick={handleAlertClick}
          />
        );

      default:
        // Full Dashboard View
        return (
          <div className="space-y-3">
            {/* Live Equipment Health (backend-fetched primary data list) */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Live Equipment Health</CardTitle>
              </CardHeader>
              <CardContent>
                {healthLoading ? (
                  <div className="flex items-center gap-2 text-sm text-gray-500 dark:text-gray-400">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Loading equipment health…
                  </div>
                ) : healthError ? (
                  <div className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
                    <AlertTriangle className="w-4 h-4" />
                    {healthError}
                  </div>
                ) : equipmentHealth.length === 0 ? (
                  <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-400">
                    No equipment health records
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-200 dark:border-gray-700 text-left text-xs uppercase text-gray-500 dark:text-gray-400">
                          <th className="py-2 pr-4 font-medium">Equipment</th>
                          <th className="py-2 pr-4 font-medium">Health Score</th>
                          <th className="py-2 pr-4 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {equipmentHealth.map((item, index) => (
                          <tr
                            key={item?.id ?? index}
                            className="border-b border-gray-100 dark:border-gray-800"
                          >
                            <td className="py-2 pr-4 text-gray-900 dark:text-gray-100">
                              {item?.equipmentName ?? item?.name ?? item?.id ?? '—'}
                            </td>
                            <td className="py-2 pr-4 text-gray-700 dark:text-gray-300">
                              {item?.healthScore ?? item?.score ?? '—'}
                            </td>
                            <td className="py-2 pr-4 text-gray-700 dark:text-gray-300">
                              {item?.healthStatus ?? item?.status ?? '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Alerts Banner */}
            <RealTimeAlertsBanner
              alerts={alerts}
              loading={downtime.loading || anomalies.loading}
              soundEnabled
              maxVisibleAlerts={3}
              onAlertClick={handleAlertClick}
            />

            {/* OEE and Machine Grid */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              <LiveOEEDashboard data={oee} lineName={lineName} loading={oeeRecords.loading} showDetails />
              <MachineStatusGrid
                lineName={lineName}
                data={machines}
                onRefresh={() => { workCenters.reload(); workOrders.reload(); }}
                onMachineClick={handleMachineClick}
                onAlertClick={(machineId, alert) => raiseMaintenance(machineId, alert)}
              />
            </div>

            {/* Production Flow */}
            <ProductionLineFlow flow={flow} loading={lines.loading} onStationClick={handleStationClick} />

            {/* IoT Sensors */}
            <IoTSensorCharts sensors={sensors} machineName={sensorMachine?.name ?? null} loading={healthLoading} />
          </div>
        );
    }
  };

  return (
    <div className="w-full py-2 space-y-3 max-w-full px-4">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-lg flex items-center justify-center">
              <Activity className="w-6 h-6 text-white" />
            </div>
            Real-Time Monitoring Dashboard
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 ml-13">
            Machines, OEE, line flow, sensor readings and alerts from recorded production data
          </p>
        </div>

        <div className="flex items-center gap-3">
          {/* Production Line Selector */}
          <select
            value={selectedProductionLine}
            onChange={(e) => setSelectedProductionLine(e.target.value)}
            className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-sm"
          >
            <option value="all">All Lines</option>
            {(lines.items ?? []).map((l: any) => (
              <option key={l.id} value={l.id}>{l.name ?? l.lineName ?? l.code ?? l.id}</option>
            ))}
          </select>

          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="w-4 h-4 mr-2" />
            Export
          </Button>

          <Button variant="outline" size="sm" onClick={() => router.push('/production/settings/lines')} aria-label="Production line settings">
            <Settings className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Quick Stats */}
      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      <QuickStats oee={oeeAvg} machines={machines} alerts={machineAlerts} />

      {detail && (
        <Card>
          <CardContent className="pt-4 flex items-start justify-between gap-2">
            <div>
              <p className="font-semibold text-gray-900 dark:text-white">{detail.title}</p>
              <p className="text-sm text-gray-600 dark:text-gray-300">{detail.text}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => setDetail(null)}>Close</Button>
          </CardContent>
        </Card>
      )}

      {/* View Selector */}
      <div className="flex items-center justify-between">
        <ViewSelector currentView={currentView} onViewChange={setCurrentView} />

        <Button
          variant="outline"
          size="sm"
          onClick={reloadAll}
        >
          <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </Button>
      </div>

      {/* Main Content */}
      <div className="min-h-[600px]">
        {renderContent()}
      </div>

      {/* Machine detail */}
      {selectedMachine && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={() => setSelectedMachine(null)}>
          <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl max-w-2xl w-full mx-4 max-h-[80vh] overflow-auto" onClick={(e) => e.stopPropagation()}>
            <div className="p-6 border-b border-gray-200 dark:border-gray-700">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                  {selectedMachine.name}
                </h2>
                <button
                  onClick={() => setSelectedMachine(null)}
                  className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                >
                  <Maximize2 className="w-5 h-5 text-gray-500" />
                </button>
              </div>
            </div>
            <div className="px-6 pt-4 flex flex-wrap gap-2 items-center">
              {(selectedMachine.alerts ?? []).map((a) => (
                <span key={a} className="text-xs rounded bg-red-50 text-red-700 px-2 py-0.5">{a}</span>
              ))}
              <Button
                size="sm"
                disabled={busy === `mr-${selectedMachine.id}`}
                onClick={() => raiseMaintenance(selectedMachine.id, `Raised from real-time monitoring for ${selectedMachine.name}.`)}
              >
                Raise maintenance request
              </Button>
            </div>
            <div className="p-6">
              <IoTSensorCharts sensors={sensors} machineName={selectedMachine.name} loading={healthLoading} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
