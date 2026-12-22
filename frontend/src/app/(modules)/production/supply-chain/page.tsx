'use client';

import React, { useMemo, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  Globe,
  Shield,
  Clock,
  Brain,
  Settings,
  Download,
  RefreshCw,
  MapPin,
  Truck,
  Package,
  AlertTriangle,
  TrendingUp,
  Link,
} from 'lucide-react';
import { SupplyChainMap } from '@/components/industry4/SupplyChainMap';
import { leadTimeOrders, supplyFlow, type InboundSupplier, type OutboundShipment } from '@/components/industry4/supply-chain-insights';
import { procurementPagesService } from '@/services/procurement-pages.service';
import { shipmentService } from '@/services/shipment.service';
import apiClient from '@/lib/api-client';
import { VendorRiskHeatmap, Vendor } from '@/components/industry4/VendorRiskHeatmap';
import { LeadTimeTimeline, Order, Milestone } from '@/components/industry4/LeadTimeTimeline';
import { InventoryOptimization, ReorderSuggestion } from '@/components/industry4/InventoryOptimization';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { ProductionAdvancedService as api } from '@/services/production/production-advanced.service';
import { exportToCsv } from '@/lib/export';
import { NoticeBar, useActionRunner, useApiList } from '@/components/production/advanced/shared';
import { toReorderSuggestions, toVendors } from '@/components/production/advanced/industry4-mappers';

// ============================================================================
// Types
// ============================================================================

type ViewMode = 'overview' | 'supply-chain' | 'vendor-risk' | 'lead-time' | 'inventory';

// ============================================================================
// Quick Stats Component
// ============================================================================

function QuickStats({ risks, vendors, reorders }: { risks: any[]; vendors: Vendor[]; reorders: ReorderSuggestion[] }) {
  const open = risks.filter((r) => r.status === 'open' || r.status === 'monitoring');
  const atRisk = vendors.filter((v) => v.overallRisk === 'high' || v.overallRisk === 'critical');
  const stats = [
    { label: 'Open Risks', value: String(open.length), trend: `${risks.length} in register`, color: 'text-blue-600', icon: Truck },
    { label: 'At-Risk Vendors', value: String(atRisk.length), trend: `${vendors.filter((v) => v.overallRisk === 'critical').length} critical`, color: 'text-red-600', icon: AlertTriangle },
    { label: 'Single-Sourced', value: String(risks.filter((r) => r.sourceType === 'single').length), trend: 'risks with one supplier', color: 'text-green-600', icon: Clock },
    { label: 'Reorders Suggested', value: String(reorders.length), trend: 'low / critical stock items', color: 'text-purple-600', icon: Package },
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
    { id: 'overview', label: 'Overview', icon: Globe },
    { id: 'supply-chain', label: 'Supply Chain Map', icon: MapPin },
    { id: 'vendor-risk', label: 'Vendor Risk', icon: Shield },
    { id: 'lead-time', label: 'Lead Time', icon: Clock },
    { id: 'inventory', label: 'Inventory AI', icon: Brain },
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
                ? 'bg-emerald-600 text-white'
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
// Main Connected Supply Chain Page
// ============================================================================

export default function SupplyChainPage() {
  const [currentView, setCurrentView] = useState<ViewMode>('overview');

  // Live supply-chain risks (GET /production/resilience/supply-chain-risks)
  const [risks, setRisks] = useState<any[]>([]);
  const [risksLoading, setRisksLoading] = useState(true);
  const [risksError, setRisksError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setRisksLoading(true);
      setRisksError(null);
      try {
        const raw = await ProductionOrphanService.getSupplyChainRisks();
        if (!cancelled) setRisks(Array.isArray(raw) ? raw : []);
      } catch (err) {
        if (!cancelled) {
          setRisksError(err instanceof Error ? err.message : 'Failed to load supply-chain risks');
          setRisks([]);
        }
      } finally {
        if (!cancelled) setRisksLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const router = useRouter();
  const vendors = useMemo(() => toVendors(risks), [risks]);
  const purchaseOrders = useApiList(() => procurementPagesService.getPurchaseOrders());
  const receipts = useApiList(async () => {
    const res = await apiClient.get('/procurement/goods-receipts');
    return Array.isArray(res.data) ? res.data : [];
  });
  const shipments = useApiList(async () => (await shipmentService.getAllShipments()).data);
  const orders = useMemo(() => leadTimeOrders(purchaseOrders.items, receipts.items), [purchaseOrders.items, receipts.items]);
  const flow = useMemo(() => supplyFlow(purchaseOrders.items, shipments.items), [purchaseOrders.items, shipments.items]);
  const reorder = useMemo(() => toReorderSuggestions(risks), [risks]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const suggestions = useMemo(() => (reorder.suggestions ?? []).filter((s) => !hidden.has(s.id)), [reorder.suggestions, hidden]);
  const [detail, setDetail] = useState<{ title: string; text: string } | null>(null);
  const { notice, setNotice, run } = useActionRunner(async () => {
    setRisks(await api.getSupplyChainRisks());
  });

  // Event handlers
  const handleShipmentClick = (shipment: OutboundShipment) => {
    setDetail({
      title: `Shipment ${shipment.number}`,
      text: `${shipment.customer}, ${shipment.destination}; ${shipment.status}, due ${shipment.expected || 'not set'}${shipment.late ? ' (late)' : ''}; carrier ${shipment.carrier}.`,
    });
  };

  const handleSupplierClick = (supplier: InboundSupplier) => {
    const pos = (purchaseOrders.items ?? []).filter((p: any) => supplier.poIds.includes(String(p.id)));
    setDetail({
      title: supplier.vendor,
      text: `${supplier.openOrders} open purchase order(s): ${pos.map((p: any) => `${p.poNumber} due ${String(p.deliveryDate ?? '').slice(0, 10) || 'not set'}`).join('; ')}.`,
    });
  };

  const handleVendorClick = (vendor: Vendor) => {
    setDetail({
      title: vendor.name,
      text: `Overall risk ${vendor.overallRisk} (${vendor.riskScore}). Open risks: ${(vendor.alerts ?? []).join('; ') || 'none'}.`,
    });
  };

  const handleVendorAlertClick = (vendor: Vendor, alert: string) => {
    const risk = risks.find((r) => r.supplierName === vendor.name && r.riskName === alert);
    if (!risk) return;
    const action = window.prompt(`Mitigation action for "${alert}"`, `Review ${vendor.name} supply and qualify an alternate`);
    if (!action) return;
    run(
      risk.id,
      () => api.addRiskMitigation(risk.id, { action, owner: 'Supply chain', dueDate: new Date(Date.now() + 7 * 86_400_000).toISOString(), status: 'pending', effectiveness: '' }),
      `Mitigation added to "${alert}".`,
    );
  };

  const handleOrderClick = (order: Order) => {
    setDetail({ title: order.poNumber, text: `${order.quantity} × ${order.item} from ${order.vendor}; ordered ${order.orderDate}, expected ${order.expectedDelivery}; ${order.status}.` });
  };

  const handleMilestoneClick = (order: Order, milestone: Milestone) => {
    setDetail({ title: `${order.poNumber}: ${milestone.name}`, text: `Expected ${milestone.expectedDate}${milestone.actualDate ? `, actual ${milestone.actualDate}` : ''}; ${milestone.status}.` });
  };

  const handleReorderClick = (suggestion: ReorderSuggestion) => {
    setDetail({ title: suggestion.itemName, text: suggestion.aiRationale });
  };

  const handleApproveReorder = (suggestionId: string) => {
    const s = (reorder.suggestions ?? []).find((x) => x.id === suggestionId);
    if (!s) return;
    const riskId = suggestionId.split(':')[0];
    let message = `Purchase requisition raised for ${s.suggestedQuantity} × ${s.itemName}.`;
    run(
      suggestionId,
      async () => {
        // Recorded on the risk, so the suggestion stays settled after a reload
        // and a second approval raises nothing new.
        const res = await api.approveRiskReorder(riskId, s.itemId, {
          quantity: s.suggestedQuantity,
          itemCode: s.itemId,
          itemName: s.itemName,
          preferredVendor: s.preferredVendor || undefined,
          description: s.aiRationale,
        });
        if (res && res.created === false) {
          message = `Already requisitioned${res.requisitionNumber ? ` (${res.requisitionNumber})` : ''}.`;
        } else if (res?.requisitionNumber) {
          message = `Purchase requisition ${res.requisitionNumber} raised for ${s.suggestedQuantity} × ${s.itemName}.`;
        }
        setHidden((prev) => new Set(prev).add(suggestionId));
      },
      () => message,
    );
  };

  const handleDismissSuggestion = (suggestionId: string) => {
    const riskId = suggestionId.split(':')[0];
    const s = (reorder.suggestions ?? []).find((x) => x.id === suggestionId);
    run(
      suggestionId,
      async () => {
        await api.addRiskMitigation(riskId, {
          action: `Reorder of ${s?.itemName ?? 'item'} reviewed and not raised`,
          owner: 'Supply chain',
          dueDate: new Date().toISOString(),
          status: 'completed',
          effectiveness: 'dismissed',
          reorderItemId: s?.itemId,
        });
        setHidden((prev) => new Set(prev).add(suggestionId));
      },
      'Suggestion dismissed and noted on the risk.',
    );
  };

  const handleExport = () =>
    exportToCsv('supply-chain-risks', risks.map((r) => ({
      risk: r.riskName,
      category: r.category,
      level: r.riskLevel,
      score: r.overallRiskScore,
      supplier: r.supplierName,
      sourcing: r.sourceType,
      status: r.status,
      reviewDate: r.reviewDate,
    })));

  const renderContent = () => {
    switch (currentView) {
      case 'supply-chain':
        return (
          <SupplyChainMap
            flow={flow}
            loading={purchaseOrders.loading || shipments.loading}
            onShipmentClick={handleShipmentClick}
            onSupplierClick={handleSupplierClick}
          />
        );

      case 'vendor-risk':
        return (
          <VendorRiskHeatmap
            data={vendors}
            onVendorClick={handleVendorClick}
            onAlertClick={handleVendorAlertClick}
          />
        );

      case 'lead-time':
        return (
          <LeadTimeTimeline
            orders={orders}
            loading={purchaseOrders.loading}
            onOrderClick={handleOrderClick}
            onMilestoneClick={handleMilestoneClick}
          />
        );

      case 'inventory':
        return (
          <InventoryOptimization
            data={suggestions}
            metrics={reorder.metrics}
            onReorderClick={handleReorderClick}
            onApproveReorder={handleApproveReorder}
            onDismissSuggestion={handleDismissSuggestion}
          />
        );

      default:
        // Overview - show all components in a compact layout
        return (
          <div className="space-y-3">
            {/* Live Supply-Chain Risks (primary data list) */}
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 mb-3">
                  <Shield className="w-5 h-5 text-red-600" />
                  <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                    Live Supply-Chain Risks
                  </h2>
                </div>

                {risksLoading ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400 py-4">Loading supply-chain risks…</p>
                ) : risksError ? (
                  <div className="flex items-center gap-2 text-sm text-red-600 py-4">
                    <AlertTriangle className="w-4 h-4" />
                    <span>{risksError}</span>
                  </div>
                ) : risks.length === 0 ? (
                  <p className="text-sm text-gray-500 dark:text-gray-400 py-4">No supply-chain risk records</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-gray-500 dark:text-gray-400 border-b border-gray-200 dark:border-gray-700">
                          <th className="py-2 pr-4 font-medium">Name</th>
                          <th className="py-2 pr-4 font-medium">Severity</th>
                          <th className="py-2 pr-4 font-medium">Status</th>
                          <th className="py-2 pr-4 font-medium">Category</th>
                        </tr>
                      </thead>
                      <tbody>
                        {risks.map((r: any, index: number) => (
                          <tr
                            key={r.id ?? index}
                            className="border-b border-gray-100 dark:border-gray-800 last:border-0"
                          >
                            <td className="py-2 pr-4 text-gray-900 dark:text-white">
                              {r.name ?? r.riskName ?? r.vendorName ?? r.id ?? '—'}
                            </td>
                            <td className="py-2 pr-4 text-gray-700 dark:text-gray-300">
                              {r.severity ?? r.riskLevel ?? '—'}
                            </td>
                            <td className="py-2 pr-4 text-gray-700 dark:text-gray-300">
                              {r.status ?? '—'}
                            </td>
                            <td className="py-2 pr-4 text-gray-700 dark:text-gray-300">
                              {r.category ?? '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Supply Chain Map - Featured */}
            <SupplyChainMap
            flow={flow}
            loading={purchaseOrders.loading || shipments.loading}
            onShipmentClick={handleShipmentClick}
            onSupplierClick={handleSupplierClick}
          />

            {/* Vendor Risk and Lead Time side by side */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
              <VendorRiskHeatmap
            data={vendors}
                onVendorClick={handleVendorClick}
                onAlertClick={handleVendorAlertClick}
              />
              <LeadTimeTimeline
            orders={orders}
            loading={purchaseOrders.loading}
            onOrderClick={handleOrderClick}
            onMilestoneClick={handleMilestoneClick}
          />
            </div>

            {/* Inventory Optimization */}
            <InventoryOptimization
            data={suggestions}
            metrics={reorder.metrics}
              onReorderClick={handleReorderClick}
              onApproveReorder={handleApproveReorder}
              onDismissSuggestion={handleDismissSuggestion}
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
            <div className="w-10 h-10 bg-gradient-to-br from-emerald-600 to-teal-600 rounded-lg flex items-center justify-center">
              <Link className="w-6 h-6 text-white" />
            </div>
            Connected Supply Chain
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 ml-13">
            Real-time visibility, vendor risk analysis, and AI-driven inventory optimization
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="w-4 h-4 mr-2" />
            Export
          </Button>

          <Button variant="outline" size="sm" onClick={() => router.push('/production/resilience')} aria-label="Resilience planning">
            <Settings className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* Quick Stats */}
      <NoticeBar notice={notice} onClose={() => setNotice(null)} />

      <QuickStats risks={risks} vendors={vendors} reorders={suggestions} />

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

        <Button variant="outline" size="sm" onClick={async () => { try { setRisks(await api.getSupplyChainRisks()); } catch (e) { setNotice({ kind: 'error', text: e instanceof Error ? e.message : 'Refresh failed' }); } }}>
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
