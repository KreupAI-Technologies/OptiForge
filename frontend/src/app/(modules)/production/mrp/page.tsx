'use client';

import { DataGrid } from '@/components/data-grid';
import { Button } from '@/components/ui/button';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Package,
  AlertTriangle,
  ShoppingCart,
  TrendingUp,
  Play,
  Download,
  Filter,
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  AlertCircle,
  FileText,
  Settings,
  RefreshCw,
  Truck,
  Box,
  BarChart3,
  ArrowRight,
  List,
} from 'lucide-react';
import {
  RunMRPModal,
  ConfigureMRPModal,
  ViewItemDetailsModal,
  type MRPSettings,
} from '@/components/production/MRPRunModals';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { exportToCsv } from '@/lib/export';
import { ProductionPlanningWiring } from '@/services/production/production-planning-wiring.service';
import {
  buildExcessStock,
  buildPurchaseSuggestions,
  buildTimePhases,
  mapRequirement,
  mapShortage,
} from './_lib/mrp-mappers';
import { describeRun, runMrp } from './_lib/run-mrp';
import { readable } from '@/lib/readable';
import { currencySign } from '@/lib/currency';

// TypeScript Interfaces
interface MRPRequirement {
  id: string;
  itemCode: string;
  itemName: string;
  description: string;
  category: string;
  uom: string;
  grossRequirement: number;
  scheduledReceipts: number;
  onHandInventory: number;
  allocatedQty: number;
  availableQty: number;
  safetyStock: number;
  netRequirement: number;
  plannedOrderRelease: number;
  suggestedAction: 'Purchase' | 'Transfer' | 'None';
  leadTimeDays: number;
  requiredDate: string;
  preferredVendor: string;
  unitCost: number;
  totalCost: number;
  status: 'Critical' | 'Warning' | 'Normal';
  affectedWOs: string[];
}

interface MRPRun {
  runId: string;
  runDate: string;
  planningHorizon: number;
  cutoffDate: string;
  totalItems: number;
  shortageItems: number;
  purchaseSuggestions: number;
  excessItems: number;
  status: 'Completed' | 'Running' | 'Failed';
}

interface ShortageItem {
  id: string;
  itemCode: string;
  itemName: string;
  shortageQty: number;
  requiredDate: string;
  daysUntilRequired: number;
  severity: 'Critical' | 'High' | 'Medium';
  affectedWOs: string[];
  impactDescription: string;
  recommendedAction: string;
}

interface PurchaseSuggestion {
  id: string;
  itemCode: string;
  itemName: string;
  suggestedQty: number;
  uom: string;
  preferredVendor: string;
  unitCost: number;
  totalCost: number;
  requiredDate: string;
  leadTimeDays: number;
  orderByDate: string;
  priority: 'High' | 'Medium' | 'Low';
  selected: boolean; currency?: string;
}

interface ExcessStock {
  id: string;
  itemCode: string;
  itemName: string;
  excessQty: number;
  valueAmount: number;
  lastMovementDate: string;
  daysSinceMovement: number;
  classification: 'Slow Moving' | 'Obsolete' | 'Excess';
  suggestedDisposition: string;
}

interface TimePhase {
  week: string;
  weekStart: string;
  weekEnd: string;
  grossRequirement: number;
  scheduledReceipts: number;
  projectedOnHand: number;
  plannedOrderRelease: number;
  status: 'OK' | 'Warning' | 'Critical';
}

const MRPPage: React.FC = () => {
  // State Management
  const [isRunning, setIsRunning] = useState(false);
  const [lastRunDate, setLastRunDate] = useState('Never');
  const [activeTab, setActiveTab] = useState<'requirements' | 'shortages' | 'purchases' | 'excess' | 'timephased'>('requirements');
  const [selectedItem, setSelectedItem] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'All' | 'Critical' | 'Warning' | 'Normal'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Modal State
  const [isRunMRPOpen, setIsRunMRPOpen] = useState(false);
  const [isConfigureOpen, setIsConfigureOpen] = useState(false);
  const [isViewItemOpen, setIsViewItemOpen] = useState(false);
  const [selectedItemForModal, setSelectedItemForModal] = useState<MRPRequirement | null>(null);

  // Live data loaded from the NestJS backend (production/mrp-runs,
  // production/planned-orders, production/shortage-records). Used to drive the
  // dashboard summary stats, last-run info and the tabbed detail views.
  const [mrpRuns, setMrpRuns] = useState<any[]>([]);
  const [livePlannedOrders, setLivePlannedOrders] = useState<any[]>([]);
  const [liveShortages, setLiveShortages] = useState<any[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [prBusy, setPrBusy] = useState(false);
  const [prMessage, setPrMessage] = useState<string | null>(null);

  // MRP Configuration State
  const [mrpConfig, setMrpConfig] = useState({
    planningHorizon: 12,
    leadTimeConsideration: true,
    safetyStockConsideration: true,
    reorderPointMethod: 'Dynamic',
  });

  // Requirement rows come from production/material-requirements (written by
  // the MRP run); the other tabs are derived from them, the planned orders
  // and the shortage records.
  const [liveRequirements, setLiveRequirements] = useState<any[]>([]);
  const mrpRequirements = useMemo(() => liveRequirements.map(mapRequirement), [liveRequirements]);
  const shortages = useMemo(() => liveShortages.map(mapShortage), [liveShortages]);
  const [purchaseSuggestions, setPurchaseSuggestions] = useState<PurchaseSuggestion[]>([]);
  useEffect(() => {
    setPurchaseSuggestions(buildPurchaseSuggestions(livePlannedOrders, mrpRequirements));
  }, [livePlannedOrders, mrpRequirements]);
  const excessStock = useMemo(() => buildExcessStock(liveRequirements), [liveRequirements]);
  const timePhases = useMemo(() => buildTimePhases(liveRequirements), [liveRequirements]);

  // Calculate Statistics — prefer live backend counts, fall back to reference rows.
  const totalRequirements = mrpRequirements.reduce((sum, item) => sum + (Number(item.netRequirement) || 0), 0);
  const shortageCount =
    (liveShortages?.length ?? 0) > 0
      ? liveShortages.length
      : mrpRequirements.filter((item) => item.netRequirement > 0).length;
  const purchaseSuggestionsCount =
    (livePlannedOrders?.length ?? 0) > 0 ? livePlannedOrders.length : purchaseSuggestions.length;
  const excessStockCount = excessStock.length;
  const totalPurchaseValue = purchaseSuggestions.reduce((sum, item) => sum + (Number(item.totalCost) || 0), 0);

  // Filter Requirements
  const filteredRequirements = mrpRequirements.filter((item) => {
    const matchesFilter = filterStatus === 'All' || item.status === filterStatus;
    const matchesSearch =
      searchQuery === '' ||
      (item.itemCode ?? '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.itemName ?? '').toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  // Load live MRP dashboard data from the backend.
  const loadMrpData = useCallback(async () => {
    setLoadError(null);
    try {
      const [runs, orders, shortageRecords, requirements] = await Promise.all([
        ProductionOrphanService.getMrpRuns(),
        ProductionOrphanService.getPlannedOrders(),
        ProductionOrphanService.getShortageRecords(),
        ProductionOrphanService.getMaterialRequirements(),
      ]);
      setLiveRequirements(Array.isArray(requirements) ? requirements : []);
      const runsArr = Array.isArray(runs) ? runs : [];
      setMrpRuns(runsArr);
      setLivePlannedOrders(Array.isArray(orders) ? orders : []);
      setLiveShortages(Array.isArray(shortageRecords) ? shortageRecords : []);
      const latestRun = runsArr[0];
      const runAt = latestRun?.runDate ?? latestRun?.completedAt ?? latestRun?.createdAt;
      if (runAt) setLastRunDate(String(runAt));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to load MRP data');
      setMrpRuns([]);
      setLivePlannedOrders([]);
      setLiveShortages([]);
    }
  }, []);

  useEffect(() => {
    loadMrpData();
  }, [loadMrpData]);

  // Run MRP — create a run then execute it against the backend, then refresh.
  const handleRunMRP = async (config?: any) => {
    setIsRunning(true);
    setLoadError(null);
    try {
      // planningHorizon is in weeks on this screen.
      const weeks = Number(config?.planningHorizon ?? mrpConfig.planningHorizon) || 12;
      const run = await runMrp(weeks * 7);
      setPrMessage(describeRun(run));
      await loadMrpData();
      setLastRunDate(new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }));
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to run MRP');
    } finally {
      setIsRunning(false);
    }
  };

  // Toggle Purchase Suggestion Selection
  const togglePurchaseSelection = (id: string) => {
    setPurchaseSuggestions((prev) =>
      prev.map((item) => (item.id === id ? { ...item, selected: !item.selected } : item))
    );
  };

  // Toggle All Purchase Selections
  const toggleAllPurchases = () => {
    const allSelected = purchaseSuggestions.every((item) => item.selected);
    setPurchaseSuggestions((prev) => prev.map((item) => ({ ...item, selected: !allSelected })));
  };

  // Create Bulk Purchase Requisitions — persists real purchase requisitions via
  // the production planning-actions endpoint (POST /production/mrp/bulk-requisitions).
  const handleCreateBulkPR = async () => {
    const selectedItems = purchaseSuggestions.filter((item) => item.selected);
    if (selectedItems.length === 0) {
      alert('Please select at least one item to create purchase requisitions.');
      return;
    }
    setPrBusy(true);
    setPrMessage(null);
    setLoadError(null);
    try {
      const created = await ProductionOrphanService.createBulkRequisitions({
        consolidateByVendor: true,
        items: selectedItems.map((item) => ({
          itemCode: item.itemCode,
          itemName: item.itemName,
          uom: item.uom,
          quantity: item.suggestedQty,
          estimatedUnitPrice: item.unitCost,
          requiredDate: item.requiredDate,
          preferredVendor: item.preferredVendor,
          priority: item.priority,
        })),
        priority:
          selectedItems.some((i) => i.priority === 'High') ? 'High' : 'Medium',
      });
      const count = Array.isArray(created) ? created.length : 0;
      setPrMessage(
        `Created ${count} purchase requisition${count === 1 ? '' : 's'} from ${selectedItems.length} selected item${selectedItems.length === 1 ? '' : 's'}.`,
      );
      // Clear selection after successful creation.
      setPurchaseSuggestions((prev) => prev.map((item) => ({ ...item, selected: false })));
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'Failed to create purchase requisitions.',
      );
    } finally {
      setPrBusy(false);
    }
  };

  // Raise an urgent purchase requisition for one shortage.
  const handleUrgentRequisition = async (shortage: ReturnType<typeof mapShortage>) => {
    setPrBusy(true);
    setPrMessage(null);
    setLoadError(null);
    try {
      const created = await ProductionPlanningWiring.createBulkRequisitions({
        priority: shortage.severity === 'Critical' ? 'Urgent' : 'High',
        sourceReference: `Shortage ${shortage.itemCode}`,
        requiredByDate: shortage.requiredDate || undefined,
        items: [
          {
            itemCode: shortage.itemCode,
            itemName: shortage.itemName,
            uom: shortage.uom,
            quantity: shortage.shortageQty,
            requiredDate: shortage.requiredDate || undefined,
          },
        ],
      });
      const numbers = (Array.isArray(created) ? created : []).map((pr: any) => pr?.prNumber ?? pr?.requisitionNumber).filter(Boolean);
      setPrMessage(`Urgent purchase requisition ${numbers.join(', ') || ''} raised for ${shortage.itemCode}.`);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Failed to raise the requisition.');
    } finally {
      setPrBusy(false);
    }
  };

  // Export the currently-active tab's rows to CSV.
  const handleExportToExcel = () => {
    const map: Record<typeof activeTab, { name: string; rows: readonly object[] }> = {
      requirements: { name: 'mrp-requirements', rows: filteredRequirements },
      shortages: { name: 'mrp-shortages', rows: shortages },
      purchases: { name: 'mrp-purchase-suggestions', rows: purchaseSuggestions },
      excess: { name: 'mrp-excess-stock', rows: excessStock },
      timephased: { name: 'mrp-time-phased', rows: timePhases },
    };
    const target = map[activeTab];
    exportToCsv(target.name, target.rows);
  };

  // Get Status Badge
  const getStatusBadge = (status: string) => {
    const badges = {
      Critical: 'bg-red-100 text-red-800 border-red-200',
      Warning: 'bg-yellow-100 text-yellow-800 border-yellow-200',
      Normal: 'bg-green-100 text-green-800 border-green-200',
      High: 'bg-orange-100 text-orange-800 border-orange-200',
      Medium: 'bg-blue-100 text-blue-800 border-blue-200',
      Low: 'bg-gray-100 text-gray-800 border-gray-200',
      OK: 'bg-green-100 text-green-800 border-green-200',
    };
    return badges[status as keyof typeof badges] || badges.Normal;
  };

  // Modal Handler Functions
  const handleOpenRunMRP = () => {
    setIsRunMRPOpen(true);
  };

  const handleConfigure = () => {
    setIsConfigureOpen(true);
  };

  const handleViewItem = (item: MRPRequirement) => {
    setSelectedItemForModal(item);
    setIsViewItemOpen(true);
  };

  const handleRunMRPSubmit = async (config: any) => {
    setIsRunMRPOpen(false);
    // Create + execute the MRP run against the backend, then refresh dashboard data.
    await handleRunMRP(config);
  };

  const handleSaveConfig = (settings: MRPSettings) => {
    // Configuration is applied to local run parameters; there is no dedicated
    // MRP-config persistence endpoint on the shared production service yet.
    setMrpConfig({
      planningHorizon: settings.planningHorizon,
      leadTimeConsideration: settings.leadTimeConsideration,
      safetyStockConsideration: settings.safetyStockConsideration,
      reorderPointMethod: settings.reorderPointMethod,
    });
    setIsConfigureOpen(false);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-3">
      {/* Header */}
      <div className="mb-2">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-semibold text-gray-900">Material Requirements Planning (MRP)</h1>
            <p className="text-gray-600 mt-1">
              Plan material requirements based on production schedules and inventory levels
            </p>
          </div>
          <div className="flex items-center space-x-3">
            <Button
              variant="outline"
              onClick={handleExportToExcel}
            >
              <Download />
              Export
            </Button>
            <Button
              variant="outline"
              onClick={handleConfigure}
            >
              <Settings />
              Settings
            </Button>
            <Button
              onClick={handleOpenRunMRP}
              disabled={isRunning}
            >
              {isRunning ? (
                <>
                  <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                  Running...
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 mr-2" />
                  Run MRP
                </>
              )}
            </Button>
          </div>
        </div>
        <div className="mt-2 text-sm text-gray-500">
          Last run: {readable(lastRunDate)}
        </div>
        {loadError && (
          <div className="mt-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            <AlertTriangle className="h-4 w-4" />
            {loadError}
          </div>
        )}
        {prMessage && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
            <span>{prMessage}</span>
            <button onClick={() => setPrMessage(null)} className="text-green-600 hover:text-green-900">Dismiss</button>
          </div>
        )}
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Total Requirements</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">
                {totalRequirements.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500 mt-1">Units across all items</p>
            </div>
            <Package className="w-5 h-5 text-blue-500 opacity-80" />
          </div>
        </div>

        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Shortages</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{shortageCount}</p>
              <p className="text-xs text-gray-500 mt-1">Items with net requirements</p>
            </div>
            <AlertTriangle className="w-5 h-5 text-red-500 opacity-80" />
          </div>
        </div>

        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Purchase Suggestions</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{purchaseSuggestionsCount}</p>
              <p className="text-xs text-gray-500 mt-1">{currencySign()}{totalPurchaseValue.toLocaleString()}</p>
            </div>
            <ShoppingCart className="w-5 h-5 text-green-500 opacity-80" />
          </div>
        </div>

        <div className="bg-white rounded-lg p-3 border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600">Excess Stock</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{excessStockCount}</p>
              <p className="text-xs text-gray-500 mt-1">Slow moving items</p>
            </div>
            <TrendingUp className="w-5 h-5 text-yellow-500 opacity-80" />
          </div>
        </div>
      </div>

      {/* MRP Configuration */}
      <div className="bg-white rounded-lg mb-3 p-3">
        <div className="flex items-center mb-2">
          <Settings className="w-4 h-4 text-gray-600 mr-2" />
          <h2 className="text-base font-semibold text-gray-900">MRP Run Configuration</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Planning Horizon (weeks)
            </label>
            <input
              type="number"
              value={mrpConfig.planningHorizon}
              onChange={(e) => setMrpConfig({ ...mrpConfig, planningHorizon: parseInt(e.target.value) })}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            />
          </div>
          <div className="flex items-center">
            <input
              type="checkbox"
              checked={mrpConfig.leadTimeConsideration}
              onChange={(e) => setMrpConfig({ ...mrpConfig, leadTimeConsideration: e.target.checked })}
              className="w-4 h-4 text-blue-600 rounded"
            />
            <label className="ml-2 text-sm text-gray-700">Lead Time Consideration</label>
          </div>
          <div className="flex items-center">
            <input
              type="checkbox"
              checked={mrpConfig.safetyStockConsideration}
              onChange={(e) => setMrpConfig({ ...mrpConfig, safetyStockConsideration: e.target.checked })}
              className="w-4 h-4 text-blue-600 rounded"
            />
            <label className="ml-2 text-sm text-gray-700">Safety Stock Consideration</label>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Reorder Point Method
            </label>
            <select
              value={mrpConfig.reorderPointMethod}
              onChange={(e) => setMrpConfig({ ...mrpConfig, reorderPointMethod: e.target.value })}
              className="h-8 w-full rounded border border-gray-300 px-2 text-sm"
            >
              <option>Dynamic</option>
              <option>Fixed</option>
              <option>Time-Based</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-lg mb-2">
        <div className="border-b border-gray-200">
          <div className="flex space-x-3 px-3">
            {[
              { key: 'requirements', label: 'Material Requirements', icon: List },
              { key: 'shortages', label: 'Shortage Analysis', icon: AlertTriangle },
              { key: 'purchases', label: 'Purchase Suggestions', icon: ShoppingCart },
              { key: 'excess', label: 'Excess Stock', icon: Box },
              { key: 'timephased', label: 'Time-Phased View', icon: Calendar },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key as any)}
                className={`flex items-center py-4 border-b-2 font-medium text-sm ${
                  activeTab === tab.key
                    ? 'border-blue-500 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`}
              >
                <tab.icon className="w-4 h-4 mr-2" />
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Material Requirements Tab */}
        {activeTab === 'requirements' && (
          <div className="p-3">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center space-x-3">
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Search items..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="h-8 pl-8 w-64 rounded border border-gray-300 px-2 text-sm"
                  />
                  <Filter className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                </div>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as any)}
                  className="h-8 rounded border border-gray-300 px-2 text-sm"
                >
                  <option>All</option>
                  <option>Critical</option>
                  <option>Warning</option>
                  <option>Normal</option>
                </select>
              </div>
              <div className="text-sm text-gray-600">
                Showing {filteredRequirements.length} of {mrpRequirements.length} items
              </div>
            </div>

            <div className="overflow-x-auto">
              <DataGrid search={false}>
                <thead>
                  <tr>
                    <th>Item Code</th>
                    <th>Description</th>
                    <th className="text-right">Gross Req</th>
                    <th className="text-right">Sch Receipts</th>
                    <th className="text-right">On Hand</th>
                    <th className="text-right">Available</th>
                    <th className="text-right">Safety Stock</th>
                    <th className="text-right">Net Req</th>
                    <th className="text-right">Planned Order</th>
                    <th>Action</th>
                    <th>Lead Time</th>
                    <th>Required Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRequirements.map((item) => (
                    <tr
                      key={item.id}
                      className="cursor-pointer"
                      onClick={() => handleViewItem(item)}
                    >
                      <td>
                        <div className="font-medium text-gray-900">{item.itemCode}</div>
                        <div className="text-xs text-gray-500">{item.category}</div>
                      </td>
                      <td>
                        <div className="text-gray-900">{item.itemName}</div>
                        <div className="text-xs text-gray-500">{item.description}</div>
                      </td>
                      <td className="text-right">
                        <div className="text-gray-900">{(item.grossRequirement ?? 0).toLocaleString()}</div>
                        <div className="text-xs text-gray-500">{item.uom}</div>
                      </td>
                      <td className="text-right text-gray-900">
                        {(item.scheduledReceipts ?? 0).toLocaleString()}
                      </td>
                      <td className="text-right text-gray-900">
                        {(item.onHandInventory ?? 0).toLocaleString()}
                      </td>
                      <td className="text-right">
                        <div className="font-medium text-gray-900">
                          {(item.availableQty ?? 0).toLocaleString()}
                        </div>
                      </td>
                      <td className="text-right text-gray-600">
                        {(item.safetyStock ?? 0).toLocaleString()}
                      </td>
                      <td className="text-right">
                        <div
                          className={`font-medium ${
                            item.netRequirement > 0 ? 'text-red-600' : 'text-green-600'
                          }`}
                        >
                          {(item.netRequirement ?? 0).toLocaleString()}
                        </div>
                      </td>
                      <td className="text-right">
                        <div className="font-medium text-blue-600">
                          {(item.plannedOrderRelease ?? 0).toLocaleString()}
                        </div>
                      </td>
                      <td>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${
                            item.suggestedAction === 'Purchase'
                              ? 'bg-blue-100 text-blue-800'
                              : item.suggestedAction === 'Transfer'
                              ? 'bg-purple-100 text-purple-800'
                              : 'bg-gray-100 text-gray-800'
                          }`}
                        >
                          {item.suggestedAction}
                        </span>
                      </td>
                      <td>
                        <div className="flex items-center text-gray-900">
                          <Clock className="w-3 h-3 mr-1" />
                          {item.leadTimeDays}d
                        </div>
                      </td>
                      <td className="text-gray-900">{item.requiredDate}</td>
                      <td>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusBadge(
                            item.status
                          )}`}
                        >
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>

            {selectedItem && (
              <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-900 mb-2">Additional Details</h3>
                    {(() => {
                      const item = mrpRequirements.find((r) => r.id === selectedItem);
                      return item ? (
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div>
                            <span className="text-gray-600">Preferred Vendor:</span>
                            <span className="ml-2 font-medium">{item.preferredVendor}</span>
                          </div>
                          <div>
                            <span className="text-gray-600">Unit Cost:</span>
                            <span className="ml-2 font-medium">{currencySign()}{(item.unitCost ?? 0).toLocaleString()}</span>
                          </div>
                          <div>
                            <span className="text-gray-600">Total Cost:</span>
                            <span className="ml-2 font-medium">{currencySign()}{(item.totalCost ?? 0).toLocaleString()}</span>
                          </div>
                          <div>
                            <span className="text-gray-600">Affected Work Orders:</span>
                            <span className="ml-2 font-medium">{(item.affectedWOs ?? []).join(', ')}</span>
                          </div>
                        </div>
                      ) : null;
                    })()}
                  </div>
                  <button
                    onClick={() => setSelectedItem(null)}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    <XCircle className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Shortage Analysis Tab */}
        {activeTab === 'shortages' && (
          <div className="p-3">
            <div className="mb-2">
              <h3 className="text-sm font-semibold text-gray-900 mb-2">Critical Shortages</h3>
              <p className="text-sm text-gray-600">
                Items that will stop production if not procured immediately
              </p>
            </div>

            <div className="space-y-2">
              {shortages.map((shortage) => (
                <div
                  key={shortage.id}
                  className={`border-l-4 rounded-lg p-3 ${
                    shortage.severity === 'Critical'
                      ? 'bg-red-50 border-red-500'
                      : shortage.severity === 'High'
                      ? 'bg-orange-50 border-orange-500'
                      : 'bg-yellow-50 border-yellow-500'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center mb-2">
                        <AlertTriangle
                          className={`w-5 h-5 mr-2 ${
                            shortage.severity === 'Critical'
                              ? 'text-red-600'
                              : shortage.severity === 'High'
                              ? 'text-orange-600'
                              : 'text-yellow-600'
                          }`}
                        />
                        <h4 className="text-sm font-semibold text-gray-900">
                          {shortage.itemCode} - {shortage.itemName}
                        </h4>
                        <span
                          className={`ml-3 inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusBadge(
                            shortage.severity
                          )}`}
                        >
                          {shortage.severity}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2">
                        <div>
                          <p className="text-xs text-gray-600">Shortage Quantity</p>
                          <p className="text-sm font-semibold text-red-600">
                            {(shortage.shortageQty ?? 0).toLocaleString()} units
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600">Required Date</p>
                          <p className="text-sm font-medium text-gray-900">{shortage.requiredDate}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600">Days Until Required</p>
                          <p className="text-sm font-medium text-gray-900">
                            {shortage.daysUntilRequired} days
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600">Affected Work Orders</p>
                          <p className="text-sm font-medium text-gray-900">
                            {(shortage.affectedWOs ?? []).length} WOs
                          </p>
                        </div>
                      </div>

                      <div className="mb-2">
                        <p className="text-xs text-gray-600 mb-1">Impact Analysis</p>
                        <p className="text-sm text-gray-900">{shortage.impactDescription}</p>
                      </div>

                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs text-gray-600 mb-1">Recommended Action</p>
                          <p className="text-sm font-medium text-blue-600">{shortage.recommendedAction}</p>
                        </div>
                        <Button
                          onClick={() => handleUrgentRequisition(shortage)}
                          disabled={prBusy}
                        >
                          Raise Urgent Requisition
                          <ArrowRight />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Purchase Suggestions Tab */}
        {activeTab === 'purchases' && (
          <div className="p-3">
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-sm font-semibold text-gray-900 mb-1">Purchase Suggestions</h3>
                <p className="text-sm text-gray-600">
                  System-generated purchase recommendations based on MRP run
                </p>
              </div>
              <div className="flex items-center space-x-3">
                <Button
                  variant="outline"
                  onClick={toggleAllPurchases}
                >
                  {purchaseSuggestions.every((item) => item.selected) ? 'Deselect All' : 'Select All'}
                </Button>
                <Button
                  onClick={handleCreateBulkPR}
                  disabled={prBusy}
                >
                  <FileText />
                  {prBusy
                    ? 'Creating…'
                    : `Create Bulk PR (${purchaseSuggestions.filter((item) => item.selected).length})`}
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <DataGrid search={false}>
                <thead>
                  <tr>
                    <th>
                      <input
                        type="checkbox"
                        checked={purchaseSuggestions.every((item) => item.selected)}
                        onChange={toggleAllPurchases}
                        className="w-4 h-4 text-blue-600 rounded"
                      />
                    </th>
                    <th>Item</th>
                    <th className="text-right">Qty</th>
                    <th>Vendor</th>
                    <th className="text-right">Unit Cost</th>
                    <th className="text-right">Total Cost</th>
                    <th>Required Date</th>
                    <th>Lead Time</th>
                    <th>Order By</th>
                    <th>Priority</th>
                  </tr>
                </thead>
                <tbody>
                  {purchaseSuggestions.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <input
                          type="checkbox"
                          checked={item.selected}
                          onChange={() => togglePurchaseSelection(item.id)}
                          className="w-4 h-4 text-blue-600 rounded"
                        />
                      </td>
                      <td>
                        <div className="font-medium text-gray-900">{item.itemCode}</div>
                        <div className="text-xs text-gray-500">{item.itemName}</div>
                      </td>
                      <td className="text-right">
                        <div className="text-gray-900">{(item.suggestedQty ?? 0).toLocaleString()}</div>
                        <div className="text-xs text-gray-500">{item.uom}</div>
                      </td>
                      <td>
                        <div className="flex items-center text-gray-900">
                          <Truck className="w-3 h-3 mr-1" />
                          {item.preferredVendor}
                        </div>
                      </td>
                      <td className="text-right text-gray-900">
                        {currencySign(item.currency)}{(item.unitCost ?? 0).toLocaleString()}
                      </td>
                      <td className="text-right">
                        <div className="font-medium text-gray-900">
                          {currencySign(item.currency)}{(item.totalCost ?? 0).toLocaleString()}
                        </div>
                      </td>
                      <td className="text-gray-900">{item.requiredDate}</td>
                      <td>
                        <div className="flex items-center text-gray-900">
                          <Clock className="w-3 h-3 mr-1" />
                          {item.leadTimeDays}d
                        </div>
                      </td>
                      <td>
                        <span className="font-medium text-red-600">{item.orderByDate}</span>
                      </td>
                      <td>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${getStatusBadge(
                            item.priority
                          )}`}
                        >
                          {item.priority}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-gray-50 border-t-2 border-gray-300">
                  <tr>
                    <td colSpan={5} className="text-right font-semibold text-gray-900">
                      Total Purchase Value:
                    </td>
                    <td className="text-right">
                      <div className="font-semibold text-gray-900">
                        {currencySign()}{totalPurchaseValue.toLocaleString()}
                      </div>
                    </td>
                    <td colSpan={4}></td>
                  </tr>
                </tfoot>
              </DataGrid>
            </div>
          </div>
        )}

        {/* Excess Stock Tab */}
        {activeTab === 'excess' && (
          <div className="p-3">
            <div className="mb-2">
              <h3 className="text-sm font-semibold text-gray-900 mb-1">Excess Stock Alerts</h3>
              <p className="text-sm text-gray-600">
                Slow moving, obsolete, and excess inventory requiring action
              </p>
            </div>

            <div className="overflow-x-auto">
              <DataGrid search={false}>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th className="text-right">Excess Qty</th>
                    <th className="text-right">Value</th>
                    <th>Last Movement</th>
                    <th className="text-right">Days</th>
                    <th>Classification</th>
                    <th>Suggested Disposition</th>
                  </tr>
                </thead>
                <tbody>
                  {excessStock.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className="font-medium text-gray-900">{item.itemCode}</div>
                        <div className="text-xs text-gray-500">{item.itemName}</div>
                      </td>
                      <td className="text-right font-medium text-gray-900">
                        {(item.excessQty ?? 0).toLocaleString()}
                      </td>
                      <td className="text-right font-medium text-gray-900">
                        {currencySign()}{(item.valueAmount ?? 0).toLocaleString()}
                      </td>
                      <td className="text-gray-900">{item.lastMovementDate}</td>
                      <td className="text-right">
                        <span className="font-medium text-red-600">{item.daysSinceMovement}</span>
                      </td>
                      <td>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium ${
                            item.classification === 'Obsolete'
                              ? 'bg-red-100 text-red-800'
                              : item.classification === 'Slow Moving'
                              ? 'bg-yellow-100 text-yellow-800'
                              : 'bg-orange-100 text-orange-800'
                          }`}
                        >
                          {item.classification}
                        </span>
                      </td>
                      <td className="text-gray-900">{item.suggestedDisposition}</td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>

            <div className="mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
              <div className="flex items-start">
                <AlertCircle className="w-4 h-4 text-yellow-600 mr-2 mt-0.5" />
                <div>
                  <h4 className="text-sm font-semibold text-gray-900 mb-1">Excess Stock Summary</h4>
                  <p className="text-sm text-gray-700">
                    Total excess stock value: {currencySign()}
                    {excessStock.reduce((sum, item) => sum + (Number(item.valueAmount) || 0), 0).toLocaleString()}
                  </p>
                  <p className="text-sm text-gray-700 mt-1">
                    Recommended actions: Review slow-moving items, plan consumption campaigns, adjust safety stock
                    levels, or dispose of obsolete inventory.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Time-Phased View Tab */}
        {activeTab === 'timephased' && (
          <div className="p-3">
            <div className="mb-2">
              <h3 className="text-sm font-semibold text-gray-900 mb-1">Time-Phased Material View</h3>
              <p className="text-sm text-gray-600">
                Weekly projection of material requirements and availability
              </p>
            </div>

            <div className="overflow-x-auto">
              <DataGrid search={false}>
                <thead>
                  <tr>
                    <th>Week</th>
                    <th>Date Range</th>
                    <th className="text-right">
                      Gross Requirement
                    </th>
                    <th className="text-right">
                      Scheduled Receipts
                    </th>
                    <th className="text-right">
                      Projected On Hand
                    </th>
                    <th className="text-right">
                      Planned Order Release
                    </th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {timePhases.map((phase, index) => (
                    <tr key={index}>
                      <td>
                        <div className="font-medium text-gray-900">{phase.week}</div>
                      </td>
                      <td className="text-gray-600">
                        {phase.weekStart} to {phase.weekEnd}
                      </td>
                      <td className="text-right text-gray-900">
                        {(phase.grossRequirement ?? 0).toLocaleString()}
                      </td>
                      <td className="text-right text-green-600 font-medium">
                        {(phase.scheduledReceipts ?? 0).toLocaleString()}
                      </td>
                      <td className="text-right">
                        <span
                          className={`font-medium ${
                            phase.projectedOnHand < 0 ? 'text-red-600' : 'text-green-600'
                          }`}
                        >
                          {(phase.projectedOnHand ?? 0).toLocaleString()}
                        </span>
                      </td>
                      <td className="text-right">
                        <span className="font-medium text-blue-600">
                          {phase.plannedOrderRelease > 0 ? (phase.plannedOrderRelease ?? 0).toLocaleString() : '-'}
                        </span>
                      </td>
                      <td>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium border ${getStatusBadge(
                            phase.status
                          )}`}
                        >
                          {phase.status === 'OK' && <CheckCircle className="w-3 h-3 mr-1" />}
                          {phase.status === 'Warning' && <AlertCircle className="w-3 h-3 mr-1" />}
                          {phase.status === 'Critical' && <XCircle className="w-3 h-3 mr-1" />}
                          {phase.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </DataGrid>
            </div>

            <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-2">
              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center mb-2">
                  <BarChart3 className="h-4 w-4 text-gray-400" />
                  <h4 className="text-sm font-semibold text-gray-900">Planning Horizon</h4>
                </div>
                <p className="text-xl font-semibold text-gray-900">{mrpConfig.planningHorizon} weeks</p>
                <p className="text-xs text-gray-600 mt-1">Forward looking projection</p>
              </div>

              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center mb-2">
                  <CheckCircle className="h-4 w-4 text-gray-400" />
                  <h4 className="text-sm font-semibold text-gray-900">Healthy Weeks</h4>
                </div>
                <p className="text-xl font-semibold text-gray-900">
                  {timePhases.filter((p) => p.status === 'OK').length}
                </p>
                <p className="text-xs text-gray-600 mt-1">Sufficient inventory</p>
              </div>

              <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
                <div className="flex items-center mb-2">
                  <AlertTriangle className="h-4 w-4 text-gray-400" />
                  <h4 className="text-sm font-semibold text-gray-900">Critical Weeks</h4>
                </div>
                <p className="text-xl font-semibold text-gray-900">
                  {timePhases.filter((p) => p.status === 'Critical').length}
                </p>
                <p className="text-xs text-gray-600 mt-1">Negative inventory projected</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      <RunMRPModal
        isOpen={isRunMRPOpen}
        onClose={() => setIsRunMRPOpen(false)}
        onRun={handleRunMRPSubmit}
      />

      <ConfigureMRPModal
        isOpen={isConfigureOpen}
        onClose={() => setIsConfigureOpen(false)}
        onSave={handleSaveConfig}
        currentSettings={{
          planningHorizon: mrpConfig.planningHorizon,
          leadTimeConsideration: mrpConfig.leadTimeConsideration,
          safetyStockConsideration: mrpConfig.safetyStockConsideration,
          reorderPointMethod: mrpConfig.reorderPointMethod,
          autoApproveThreshold: 10000,
          criticalShortageThreshold: 7,
          excessStockThreshold: 150,
        }}
      />

      <ViewItemDetailsModal
        isOpen={isViewItemOpen}
        onClose={() => setIsViewItemOpen(false)}
        item={selectedItemForModal}
      />
    </div>
  );
};

export default MRPPage;
