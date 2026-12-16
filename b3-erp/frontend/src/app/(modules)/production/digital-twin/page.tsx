'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Box,
  Heart,
  Sliders,
  MapPin,
  Activity,
  Settings,
  Download,
  Wrench,
  RefreshCw,
  Layers,
  Cpu,
} from 'lucide-react';
import { FactoryFloor3D, FloorMachine, FloorZone } from '@/components/industry4/FactoryFloor3D';
import { EquipmentHealthCards, Equipment, MaintenancePrediction } from '@/components/industry4/EquipmentHealthCards';
import { ProductionSimulation, SimulationScenario, SimulationResults } from '@/components/industry4/ProductionSimulation';
import { AssetTrackingMap, TrackedAsset, Zone } from '@/components/industry4/AssetTrackingMap';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ProductionAdvancedService as api } from '@/services/production/production-advanced.service';
import { exportToCsv } from '@/lib/export';
import { LoadState, NoticeBar, StatusBadge, avg, fmtDate, useActionRunner, useApiList } from '@/components/production/advanced/shared';
import { toEquipment, toFloor, toTrackedAssets } from '@/components/production/advanced/industry4-mappers';

// ============================================================================
// Types
// ============================================================================

type ViewMode = 'overview' | 'factory-floor' | 'equipment-health' | 'simulation' | 'asset-tracking';

// ============================================================================
// Quick Stats Component (live counts from the backend)
// ============================================================================

function QuickStats({ twins, equipment, assets, scenarios }: { twins: any[]; equipment: Equipment[]; assets: TrackedAsset[]; scenarios: any[] }) {
  const avgHealth = avg(equipment.map((e) => e.healthScore));
  const connected = twins.filter((t) => String(t.status) === 'connected').length;
  const stats = [
    { label: 'Equipment Health', value: avgHealth == null ? '—' : `${Math.round(avgHealth)}%`, trend: `${equipment.length} assessed`, color: 'text-green-600', icon: Heart },
    { label: 'Connected Twins', value: `${connected}/${twins.length}`, trend: 'digital twins', color: 'text-blue-600', icon: Cpu },
    { label: 'Tracked Assets', value: String(assets.length), trend: `${assets.filter((a) => a.status === 'in-transit').length} in transit`, color: 'text-purple-600', icon: MapPin },
    { label: 'Simulation Scenarios', value: String(scenarios.length), trend: `${scenarios.filter((x) => x.status === 'completed').length} completed`, color: 'text-orange-600', icon: Activity },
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
    { id: 'overview', label: 'Overview', icon: Layers },
    { id: 'factory-floor', label: '3D Factory', icon: Box },
    { id: 'equipment-health', label: 'Equipment Health', icon: Heart },
    { id: 'simulation', label: 'Simulation', icon: Sliders },
    { id: 'asset-tracking', label: 'Asset Tracking', icon: MapPin },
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
                ? 'bg-indigo-600 text-white'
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
// Main Digital Twin Page
// ============================================================================

export default function DigitalTwinPage() {
  const router = useRouter();
  const [currentView, setCurrentView] = useState<ViewMode>('overview');
  const [selected, setSelected] = useState<{ title: string; fields: [string, React.ReactNode][]; maintenance?: { code: string; name: string } } | null>(null);

  // Live data from the NestJS production module.
  const twins = useApiList(() => api.getDigitalTwins());
  const workCenters = useApiList(() => api.getWorkCenters());
  const workOrders = useApiList(() => api.getWorkOrders());
  const health = useApiList(() => api.getEquipmentHealth());
  const trackers = useApiList(() => api.getAssetTrackers());
  const scenarios = useApiList(() => api.getSimulationScenarios());
  const { notice, setNotice, busy, run } = useActionRunner(async () => {
    await Promise.all([twins.reload(), scenarios.reload()]);
  });

  const floor = useMemo(() => toFloor(workCenters.items, workOrders.items, health.items), [workCenters.items, workOrders.items, health.items]);
  const equipment = useMemo(() => toEquipment(health.items), [health.items]);
  const assets = useMemo(() => toTrackedAssets(trackers.items), [trackers.items]);

  const raiseMaintenance = (code: string, name: string, description: string, requestType = 'corrective') =>
    run(
      `mr-${code}`,
      () =>
        api.createMaintenanceRequest({
          equipmentCode: code,
          equipmentName: name,
          requestType,
          priority: 'medium',
          status: 'pending',
          requestDate: new Date().toISOString().slice(0, 10),
          description,
        }),
      `Maintenance request raised for ${name}.`,
    );

  // Event handlers
  const handleMachineClick = (machine: FloorMachine) => {
    const wc = workCenters.items.find((w: any) => w.id === machine.id);
    setSelected({
      title: machine.name,
      fields: [
        ['Type', machine.type],
        ['Status', <StatusBadge key="s" status={machine.status} />],
        ['Efficiency', `${Math.round(machine.efficiency)}%`],
        ['Current job', machine.currentJob ?? '—'],
        ['Location', [wc?.building, wc?.floor, wc?.area].filter(Boolean).join(' / ') || '—'],
      ],
      maintenance: { code: wc?.workCenterCode ?? machine.id, name: machine.name },
    });
  };

  const handleZoneClick = (zone: FloorZone) => {
    const inZone = floor.machines.filter((m) => m.x >= zone.x && m.x <= zone.x + zone.width && m.y >= zone.y && m.y <= zone.y + zone.height);
    setSelected({
      title: zone.name,
      fields: [
        ['Work centres', inZone.length],
        ['Running', inZone.filter((m) => m.status === 'running').length],
        ['Needing attention', inZone.filter((m) => ['warning', 'error', 'maintenance'].includes(m.status)).map((m) => m.name).join(', ') || 'none'],
      ],
    });
  };

  const handleEquipmentClick = (equipment: Equipment) => {
    setSelected({
      title: equipment.name,
      fields: [
        ['Health score', `${equipment.healthScore}`],
        ['Status', <StatusBadge key="s" status={equipment.status} />],
        ['Runtime', `${equipment.totalRuntime} h`],
        ['MTBF', `${equipment.meanTimeBetweenFailures} h`],
        ['Next maintenance', equipment.nextScheduledMaintenance.toLocaleDateString()],
      ],
      maintenance: { code: equipment.id, name: equipment.name },
    });
  };

  const handleMaintenanceSchedule = (equipmentId: string, prediction: MaintenancePrediction) => {
    const eq = equipment.find((e) => e.id === equipmentId);
    raiseMaintenance(
      equipmentId,
      eq?.name ?? equipmentId,
      `Predicted ${prediction.component} failure by ${prediction.predictedFailure.toLocaleDateString()} (${prediction.confidence}% confidence). ${prediction.recommendation}`,
      'preventive',
    );
  };

  const handleScenarioSave = (scenario: SimulationScenario) =>
    run(
      'save-scenario',
      () =>
        api.createSimulationScenario({
          scenarioNumber: `SIM-${Date.now()}`,
          name: scenario.name,
          description: scenario.description,
          simulationType: 'what_if',
          status: scenario.results ? 'completed' : 'draft',
          timeHorizonDays: scenario.parameters.leadTime || 30,
          inputParameters: { ...scenario.parameters },
          simulationResults: scenario.results
            ? {
                kpis: {
                  throughput: scenario.results.totalOutput,
                  utilization: scenario.results.utilizationRate,
                  totalCost: scenario.results.totalCost,
                },
                bottlenecks: scenario.results.bottlenecks,
                recommendations: scenario.results.recommendations,
              }
            : null,
        }),
      `Scenario "${scenario.name}" saved.`,
    );

  const handleSimulationExport = (results: SimulationResults) =>
    exportToCsv(`simulation-${new Date().toISOString().slice(0, 10)}`, results.timeline);

  const handleAssetClick = (asset: TrackedAsset) => {
    setSelected({
      title: asset.name,
      fields: [
        ['Tracking', `${asset.trackingMethod.toUpperCase()} ${asset.trackingId}`],
        ['Status', <StatusBadge key="s" status={asset.status} />],
        ['Zone', asset.location.zone],
        ['Work order', asset.workOrder ?? '—'],
        ['Last update', asset.lastUpdate.toLocaleString()],
      ],
    });
  };

  const handleTrackingZoneClick = (zone: Zone) => {
    const inZone = assets.filter((a) => a.location.zone === zone.name);
    setSelected({ title: zone.name, fields: [['Assets', inZone.length], ['Names', inZone.map((a) => a.name).join(', ') || 'none']] });
  };

  const handleExport = () =>
    exportToCsv('digital-twins', twins.items, [
      { key: 'name', label: 'Name' },
      { key: 'twinType', label: 'Type' },
      { key: 'status', label: 'Status' },
      { key: 'lastSyncAt', label: 'Last sync' },
    ]);

  const renderContent = () => {
    switch (currentView) {
      case 'factory-floor':
        return (
          <FactoryFloor3D
            machines={floor.machines}
            zones={floor.zones}
            onMachineClick={handleMachineClick}
            onZoneClick={handleZoneClick}
          />
        );

      case 'equipment-health':
        return (
          <EquipmentHealthCards
            data={equipment}
            onEquipmentClick={handleEquipmentClick}
            onMaintenanceSchedule={handleMaintenanceSchedule}
          />
        );

      case 'simulation':
        return (
          <ProductionSimulation
            onScenarioSave={handleScenarioSave}
            onExport={handleSimulationExport}
          />
        );

      case 'asset-tracking':
        return (
          <AssetTrackingMap
            data={assets}
            onAssetClick={handleAssetClick}
            onZoneClick={handleTrackingZoneClick}
            refreshInterval={3000}
          />
        );

      default:
        // Overview - show all components in a compact layout
        return (
          <div className="space-y-3">
            {/* Live Digital Twins — primary data list from GET /production/digital-twins */}
            <Card>
              <CardContent className="pt-4">
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-3 flex items-center gap-2">
                  <Cpu className="w-5 h-5 text-indigo-600" />
                  Live Digital Twins
                </h3>

                <LoadState loading={twins.loading} error={twins.error} empty={!twins.items.length} emptyText="No digital twins" />
                {!twins.loading && twins.items.length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-gray-200 dark:border-gray-700 text-left text-xs uppercase tracking-wide text-gray-500 dark:text-gray-400">
                          <th className="px-3 py-2 font-medium">Name</th>
                          <th className="px-3 py-2 font-medium">Type</th>
                          <th className="px-3 py-2 font-medium">Status</th>
                          <th className="px-3 py-2 font-medium">Last sync</th>
                          <th className="px-3 py-2" />
                        </tr>
                      </thead>
                      <tbody>
                        {twins.items.map((t: any, index: number) => (
                          <tr key={t.id ?? index} className="border-b border-gray-100 dark:border-gray-800">
                            <td className="px-3 py-2 font-medium text-gray-900 dark:text-white">{t.name ?? t.twinName ?? t.id}</td>
                            <td className="px-3 py-2 text-gray-700 dark:text-gray-300">{t.twinType ?? t.type ?? '—'}</td>
                            <td className="px-3 py-2"><StatusBadge status={t.status} /></td>
                            <td className="px-3 py-2 text-gray-700 dark:text-gray-300">{fmtDate(t.lastSyncAt)}</td>
                            <td className="px-3 py-2 text-right">
                              <Button variant="outline" size="sm" disabled={busy === t.id} onClick={() => run(t.id, () => api.syncDigitalTwin(t.id), `${t.name} synced with its physical asset.`)}>
                                <RefreshCw className="w-3 h-3 mr-1" /> Sync
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Factory Floor and Equipment Health */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
                  <Box className="w-5 h-5 text-indigo-600" />
                  3D Factory Floor
                </h3>
                <FactoryFloor3D
                  machines={floor.machines}
                  zones={floor.zones}
                  onMachineClick={handleMachineClick}
                  onZoneClick={handleZoneClick}
                />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
                  <Heart className="w-5 h-5 text-emerald-600" />
                  Equipment Health
                </h3>
                <EquipmentHealthCards
            data={equipment}
                  onEquipmentClick={handleEquipmentClick}
                  onMaintenanceSchedule={handleMaintenanceSchedule}
                />
              </div>
            </div>

            {/* Simulation */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
                <Sliders className="w-5 h-5 text-violet-600" />
                Production Simulation
              </h3>
              <ProductionSimulation
                onScenarioSave={handleScenarioSave}
                onExport={handleSimulationExport}
              />
            </div>

            {/* Asset Tracking */}
            <div>
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2 flex items-center gap-2">
                <MapPin className="w-5 h-5 text-cyan-600" />
                Asset Tracking
              </h3>
              <AssetTrackingMap
            data={assets}
                onAssetClick={handleAssetClick}
                onZoneClick={handleTrackingZoneClick}
                refreshInterval={5000}
              />
            </div>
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
            <div className="w-10 h-10 bg-gradient-to-br from-indigo-600 to-purple-600 rounded-lg flex items-center justify-center">
              <Layers className="w-6 h-6 text-white" />
            </div>
            Digital Twin Visualization
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 ml-13">
            Industry 4.0 - Virtual factory representation with predictive analytics
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="w-4 h-4 mr-2" />
            Export
          </Button>

          <Button variant="outline" size="sm" onClick={() => router.push('/production/settings')} aria-label="Production settings">
            <Settings className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Quick Stats */}
      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      <QuickStats twins={twins.items} equipment={equipment} assets={assets} scenarios={scenarios.items} />

      {selected && (
        <Card>
          <CardContent className="pt-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{selected.title}</h3>
                <dl className="mt-2 grid grid-cols-2 md:grid-cols-5 gap-2 text-sm">
                  {selected.fields.map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-xs text-gray-500">{k}</dt>
                      <dd className="text-gray-900 dark:text-gray-100">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="flex gap-2">
                {selected.maintenance && (
                  <Button
                    size="sm"
                    disabled={busy === `mr-${selected.maintenance.code}`}
                    onClick={() => raiseMaintenance(selected.maintenance!.code, selected.maintenance!.name, `Raised from the digital twin view for ${selected.maintenance!.name}.`)}
                  >
                    <Wrench className="w-4 h-4 mr-2" /> Raise maintenance request
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={() => setSelected(null)}>Close</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* View Selector */}
      <div className="flex items-center justify-between">
        <ViewSelector currentView={currentView} onViewChange={setCurrentView} />

        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            twins.reload();
            workCenters.reload();
            workOrders.reload();
            health.reload();
            trackers.reload();
            scenarios.reload();
          }}
        >
          <RefreshCw className="w-4 h-4 mr-2" /> Refresh
        </Button>
      </div>

      {/* Main Content */}
      <div className="min-h-[600px]">
        {renderContent()}
      </div>
    </div>
  );
}
