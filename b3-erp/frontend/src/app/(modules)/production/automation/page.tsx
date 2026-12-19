'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { exportToCsv } from '@/lib/export';
import { ProductionAdvancedService } from '@/services/production/production-advanced.service';
import {
  Cog,
  Server,
  Workflow,
  Activity,
  QrCode,
  Settings,
  Download,
  RefreshCw,
  Plug,
  Zap,
  ArrowRightLeft,
} from 'lucide-react';
import MESIntegration from '@/components/production/MESIntegration';
import { AutomatedWorkflowStatus } from '@/components/industry4/AutomatedWorkflowStatus';
import { IntegrationHealthMonitor } from '@/components/industry4/IntegrationHealthMonitor';
import { NoticeBar, useActionRunner, useApiList } from '@/components/production/advanced/shared';
import { BarcodeScanner, ScannedItem, WIPStatus, ScanMode } from '@/components/industry4/BarcodeScanner';
import { lookupBarcode } from '@/components/production/scan-lookup';
import apiClient from '@/lib/api-client';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';

// ============================================================================
// Types
// ============================================================================

type ViewMode = 'overview' | 'mes-integration' | 'workflows' | 'health-monitor' | 'scanner';

// ============================================================================
// Quick Stats Component
// ============================================================================

function QuickStats({ workflows, integrations }: { workflows: any[]; integrations: any[] }) {
  const online = integrations.filter((i) => i.status === 'active').length;
  const synced = integrations.reduce((n, i) => n + Number(i.recordsSynced ?? 0), 0);
  const errors = integrations.reduce((n, i) => n + Number(i.errorCount ?? 0), 0);
  const stats = [
    { label: 'Systems Online', value: `${online}/${integrations.length}`, trend: `${integrations.filter((i) => i.status === 'error').length} in error`, color: 'text-amber-600', icon: Server },
    { label: 'Active Workflows', value: String(workflows.filter((w) => w.status === 'active').length), trend: `${workflows.length} defined`, color: 'text-blue-600', icon: Workflow },
    { label: 'Records Synced', value: synced.toLocaleString(), trend: `${errors} sync errors`, color: 'text-green-600', icon: ArrowRightLeft },
    { label: 'Workflow Runs', value: workflows.reduce((n, w) => n + Number(w.executionCount ?? 0), 0).toLocaleString(), trend: 'all time', color: 'text-purple-600', icon: QrCode },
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
    { id: 'overview', label: 'Overview', icon: Cog },
    { id: 'mes-integration', label: 'MES Integration', icon: ArrowRightLeft },
    { id: 'workflows', label: 'Workflows', icon: Workflow },
    { id: 'health-monitor', label: 'System Health', icon: Activity },
    { id: 'scanner', label: 'Scanner', icon: QrCode },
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
                ? 'bg-orange-600 text-white'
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
// Main Automation & Integration Page
// ============================================================================

export default function AutomationPage() {
  const router = useRouter();
  const [currentView, setCurrentView] = useState<ViewMode>('overview');
  const integrations = useApiList(() => ProductionAdvancedService.getMesIntegrations());
  const workflowList = useApiList(() => ProductionOrphanService.getAutomationWorkflows() as Promise<any[]>);
  const mesIntegrations = integrations.items;
  const workflows = workflowList.items;
  const { notice, setNotice, busy, run } = useActionRunner(async () => {
    await Promise.all([workflowList.reload(), integrations.reload()]);
  });

  // Scanner mode is a real piece of UI state driven by the BarcodeScanner.
  const [scanMode, setScanMode] = useState<ScanMode>('wip-tracking');

  const nameOf = (id: string) => workflows.find((w: any) => w.id === id)?.workflowName ?? 'Workflow';
  const handleStartWorkflow = (id: string) =>
    run(id, () => ProductionOrphanService.executeAutomationWorkflow(id), `${nameOf(id)} ran.`);
  const handleActivateWorkflow = (id: string) =>
    run(id, () => ProductionOrphanService.activateAutomationWorkflow(id), `${nameOf(id)} activated.`);
  const handlePauseWorkflow = (id: string) =>
    run(id, () => ProductionOrphanService.pauseAutomationWorkflow(id), `${nameOf(id)} paused.`);
  const handleStopWorkflow = (id: string) =>
    run(id, () => ProductionOrphanService.disableAutomationWorkflow(id), `${nameOf(id)} disabled.`);
  const handleTestConnection = (row: any) =>
    run(
      row.id,
      async () => {
        const r = await ProductionAdvancedService.testMesConnection(row.id);
        if (r?.connectionStatus !== 'reachable') throw new Error(`${row.integrationName}: unreachable (${r?.error ?? 'no answer'})`);
        setNotice({ kind: 'success', text: `${row.integrationName}: reachable in ${r.latencyMs} ms` });
      },
      `${row.integrationName}: reachable`,
    );

  const workflowPanel = (
    <AutomatedWorkflowStatus
      workflows={workflows}
      loading={workflowList.loading}
      busyId={busy}
      onStartWorkflow={handleStartWorkflow}
      onActivateWorkflow={handleActivateWorkflow}
      onPauseWorkflow={handlePauseWorkflow}
      onStopWorkflow={handleStopWorkflow}
    />
  );
  const healthPanel = (
    <IntegrationHealthMonitor
      integrations={mesIntegrations}
      loading={integrations.loading}
      busyId={busy}
      onTestConnection={handleTestConnection}
    />
  );


  const handleScanModeChange = (mode: ScanMode) => {
    setScanMode(mode);
  };

  // Work-order actions from a scan: start / hold / resume / complete post to
  // production/work-order/:id/<action>; details opens the work order.
  const handleStatusUpdate = (status: WIPStatus, action: string) => {
    if (action === 'details') {
      router.push(`/production/work-orders/view/${status.workOrderId}`);
      return;
    }
    if (!['start', 'hold', 'resume', 'complete'].includes(action)) return;
    run(status.workOrderId, () => apiClient.post(`/production/work-order/${status.workOrderId}/${action}`, {}), `${status.workOrderName}: ${action} done.`);
  };

  const handleItemAction = (item: ScannedItem, action: string) => {
    if (action === 'details' && item.type === 'part') router.push(`/inventory/items/${item.id}`);
  };

  const renderContent = () => {
    switch (currentView) {
      case 'mes-integration':
        return (
          <MESIntegration />
        );

      case 'workflows':
        return (
          workflowPanel
        );

      case 'health-monitor':
        return (
          healthPanel
        );

      case 'scanner':
        return (
          <BarcodeScanner
            mode={scanMode}
            lookup={lookupBarcode}
            onModeChange={handleScanModeChange}
            onStatusUpdate={handleStatusUpdate}
            onAction={handleItemAction}
          />
        );

      default:
        // Overview - show all components in a compact layout
        return (
          <div className="space-y-3">
            {/* Workflows and Health side by side */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              {workflowPanel}
              {healthPanel}
            </div>

            {/* Scanner */}
            <BarcodeScanner
              mode={scanMode}
              lookup={lookupBarcode}
              onModeChange={handleScanModeChange}
              onStatusUpdate={handleStatusUpdate}
              onAction={handleItemAction}
            />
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
            <div className="w-10 h-10 bg-gradient-to-br from-orange-600 to-amber-600 rounded-lg flex items-center justify-center">
              <Plug className="w-6 h-6 text-white" />
            </div>
            Automation & Integration
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 ml-13">
            MES sync, automated workflows, system health, and barcode scanning
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              exportToCsv('automation-workflows', workflows.map((w: any) => ({
                code: w.workflowCode,
                name: w.workflowName ?? w.name,
                type: w.workflowType,
                status: w.status,
                lastExecutionAt: w.lastExecutionAt,
              })))
            }
          >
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
      <QuickStats workflows={workflows} integrations={mesIntegrations} />

      {/* View Selector */}
      <div className="flex items-center justify-between">
        <ViewSelector currentView={currentView} onViewChange={setCurrentView} />

        <div className="flex items-center gap-2 text-sm text-gray-500">
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>Real-time monitoring active</span>
        </div>
      </div>

      {/* Main Content */}
      <div className="min-h-[600px]">
        {renderContent()}
      </div>
    </div>
  );
}
