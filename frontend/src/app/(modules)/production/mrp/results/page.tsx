'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, RefreshCw, TrendingUp, AlertTriangle, CheckCircle, Package, Calendar, Filter, Eye } from 'lucide-react';
import { ApproveActionModal, RejectActionModal, ViewActionDetailsModal } from '@/components/production/ActionMessageModals';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import { exportToCsv } from '@/lib/export';
import { describeRun, runMrp } from '../_lib/run-mrp';

interface MRPRunResult {
  id: string;
  runNumber: string;
  runDate: string;
  runTime: string;
  runDuration: string;
  planningHorizon: string;
  status: 'completed' | 'in-progress' | 'failed';
  totalMaterialsAnalyzed: number;
  materialsWithShortages: number;
  plannedOrdersGenerated: number;
  actionMessagesCreated: number;
  criticalIssues: number;
  runBy: string;
}

interface ActionMessage {
  id: string;
  messageType: 'expedite' | 'reschedule' | 'cancel' | 'create-order' | 'increase-quantity';
  priority: 'critical' | 'high' | 'medium' | 'low';
  materialCode: string;
  materialName: string;
  currentDate: string;
  suggestedDate: string;
  quantity: number;
  uom: string;
  reason: string;
  affectedWOs: string[];
  status: 'pending' | 'approved' | 'rejected' | 'implemented';
  runId?: string | null;
}

export default function MRPResultsPage() {
  const router = useRouter();
  const [selectedRun, setSelectedRun] = useState<string>('');
  const [filterMessageType, setFilterMessageType] = useState<string>('all');
  const [filterPriority, setFilterPriority] = useState<string>('all');

  // Modal state hooks
  const [isApproveActionOpen, setIsApproveActionOpen] = useState(false);
  const [isRejectActionOpen, setIsRejectActionOpen] = useState(false);
  const [isViewActionOpen, setIsViewActionOpen] = useState(false);
  const [selectedActionMessage, setSelectedActionMessage] = useState<ActionMessage | null>(null);

  const [mrpRuns, setMrpRuns] = useState<MRPRunResult[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [reloadKey, setReloadKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Action messages are the MRP run's planned orders: approve firms one,
  // reject cancels it.
  const [actionMessages, setActionMessages] = useState<ActionMessage[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [raw, orders] = await Promise.all([
          ProductionOrphanService.getMrpRuns() as Promise<any[]>,
          ProductionOrphanService.getPlannedOrders() as Promise<any[]>,
        ]);
        const mapped: MRPRunResult[] = (raw || []).map((r: any, idx: number) => {
          const started = r?.runStartedAt ? new Date(r.runStartedAt) : null;
          const done = r?.runCompletedAt ? new Date(r.runCompletedAt) : null;
          const at = started ?? (r?.createdAt ? new Date(r.createdAt) : null);
          return {
            id: String(r?.id ?? idx + 1),
            runNumber: String(r?.runNumber ?? ''),
            runDate: at ? at.toISOString().slice(0, 10) : '',
            runTime: at ? at.toTimeString().slice(0, 5) : '',
            runDuration: started && done ? `${Math.max(0, Math.round((done.getTime() - started.getTime()) / 1000))}s` : '',
            planningHorizon: r?.planningHorizonDays ? `${r.planningHorizonDays} days` : '',
            status: (r?.status === 'running' || r?.status === 'pending'
              ? 'in-progress'
              : r?.status === 'failed'
                ? 'failed'
                : 'completed') as MRPRunResult['status'],
            totalMaterialsAnalyzed: Number(r?.itemsProcessed ?? 0),
            materialsWithShortages: Number(r?.actionMessagesGenerated ?? 0),
            plannedOrdersGenerated: Number(r?.plannedOrdersCreated ?? 0),
            actionMessagesCreated: Number(r?.plannedOrdersCreated ?? 0),
            criticalIssues: Number(r?.summary?.exceptions ?? 0),
            runBy: String(r?.createdBy ?? ''),
          };
        });
        const statusMap: Record<string, ActionMessage['status']> = {
          planned: 'pending',
          firmed: 'approved',
          released: 'implemented',
          cancelled: 'rejected',
        };
        const messages: ActionMessage[] = (orders || []).map((o: any) => {
          const prio = Number(o?.priority ?? 5);
          const due = o?.dueDate ? String(o.dueDate).slice(0, 10) : '';
          return {
            id: String(o?.id),
            messageType: 'create-order',
            priority: prio >= 9 ? 'critical' : prio >= 7 ? 'high' : prio >= 4 ? 'medium' : 'low',
            materialCode: o?.itemCode ?? '',
            materialName: o?.itemName ?? '',
            currentDate: due,
            suggestedDate: o?.plannedStartDate ? String(o.plannedStartDate).slice(0, 10) : due,
            quantity: Number(o?.quantity ?? 0),
            uom: o?.uom ?? '',
            reason: `${o?.orderType ?? 'purchase'} order ${o?.orderNumber ?? ''} suggested by MRP`,
            affectedWOs: Array.isArray(o?.demandSources) ? (o.demandSources ?? []).map((d: any) => d?.sourceId).filter(Boolean) : [],
            status: statusMap[o?.status] ?? 'pending',
            runId: o?.mrpRunId ?? null,
          } as ActionMessage;
        });
        if (!cancelled) {
          setMrpRuns(mapped);
          setActionMessages(messages);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Failed to load');
          setMrpRuns([]);
          setActionMessages([]);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const handleRunMrp = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const run = await runMrp();
      setNotice(describeRun(run));
      if (run?.runNumber) setSelectedRun(String(run.runNumber));
      setReloadKey((k) => k + 1);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'MRP run failed');
    } finally {
      setBusy(false);
    }
  };

  const EMPTY_RUN: MRPRunResult = {
    id: '',
    runNumber: '',
    runDate: '',
    runTime: '',
    runDuration: '',
    planningHorizon: '',
    status: 'completed',
    totalMaterialsAnalyzed: 0,
    materialsWithShortages: 0,
    plannedOrdersGenerated: 0,
    actionMessagesCreated: 0,
    criticalIssues: 0,
    runBy: '',
  };

  const currentRun = mrpRuns.find(run => run.runNumber === selectedRun) ?? mrpRuns[0] ?? EMPTY_RUN;

  const filteredMessages = actionMessages.filter(msg => {
    if (currentRun.id && msg.runId && msg.runId !== currentRun.id) return false;
    const typeMatch = filterMessageType === 'all' || msg.messageType === filterMessageType;
    const priorityMatch = filterPriority === 'all' || msg.priority === filterPriority;
    return typeMatch && priorityMatch;
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'text-green-700 bg-green-100';
      case 'in-progress': return 'text-blue-700 bg-blue-100';
      case 'failed': return 'text-red-700 bg-red-100';
      default: return 'text-gray-700 bg-gray-100';
    }
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'critical': return 'text-red-700 bg-red-100 border-red-200';
      case 'high': return 'text-orange-700 bg-orange-100 border-orange-200';
      case 'medium': return 'text-yellow-700 bg-yellow-100 border-yellow-200';
      case 'low': return 'text-green-700 bg-green-100 border-green-200';
      default: return 'text-gray-700 bg-gray-100 border-gray-200';
    }
  };

  const getMessageTypeColor = (type: string) => {
    switch (type) {
      case 'expedite': return 'text-red-700 bg-red-50';
      case 'reschedule': return 'text-blue-700 bg-blue-50';
      case 'cancel': return 'text-gray-700 bg-gray-50';
      case 'create-order': return 'text-green-700 bg-green-50';
      case 'increase-quantity': return 'text-purple-700 bg-purple-50';
      default: return 'text-gray-700 bg-gray-50';
    }
  };

  const getMessageStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'text-yellow-700 bg-yellow-100';
      case 'approved': return 'text-blue-700 bg-blue-100';
      case 'rejected': return 'text-red-700 bg-red-100';
      case 'implemented': return 'text-green-700 bg-green-100';
      default: return 'text-gray-700 bg-gray-100';
    }
  };

  // Handler functions for modals
  const handleApproveAction = (message: ActionMessage) => {
    setSelectedActionMessage(message);
    setIsApproveActionOpen(true);
  };

  const handleRejectAction = (message: ActionMessage) => {
    setSelectedActionMessage(message);
    setIsRejectActionOpen(true);
  };

  const handleViewAction = (message: ActionMessage) => {
    setSelectedActionMessage(message);
    setIsViewActionOpen(true);
  };

  // Approve firms the planned order; reject cancels it.
  const handleApproveActionSubmit = async (data: any) => {
    if (selectedActionMessage) {
      try {
        await ProductionOrphanService.firmPlannedOrder(selectedActionMessage.id);
        setReloadKey((k) => k + 1);
      } catch (err) {
        setNotice(err instanceof Error ? err.message : 'Could not firm the planned order');
      }
    }
    setIsApproveActionOpen(false);
    setSelectedActionMessage(null);
  };

  const handleRejectActionSubmit = async (data: any) => {
    if (selectedActionMessage) {
      try {
        await ProductionOrphanService.updatePlannedOrder(selectedActionMessage.id, {
          status: 'cancelled',
          notes: data?.reason ?? data?.comments ?? null,
        });
        setReloadKey((k) => k + 1);
      } catch (err) {
        setNotice(err instanceof Error ? err.message : 'Could not cancel the planned order');
      }
    }
    setIsRejectActionOpen(false);
    setSelectedActionMessage(null);
  };

  return (
    <div className="p-3">
      {isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading…</div>)}
      {notice && (
        <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-blue-500 hover:text-blue-800">Dismiss</button>
        </div>
      )}
      {loadError && !isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
      {/* Inline Header */}
      <div className="mb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => router.back()}
          >
            <ArrowLeft />
          </Button>
          <div>
            <h1 className="text-xl font-semibold text-gray-900">MRP Results</h1>
            <p className="text-sm text-gray-500 mt-1">MRP run results and action messages</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={handleRunMrp} disabled={busy}>
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
            <span>{busy ? 'Running...' : 'Run MRP'}</span>
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              exportToCsv(
                `mrp-results-${currentRun.runNumber || 'all'}`,
                filteredMessages.map((m) => ({ ...m, affectedWOs: (m.affectedWOs ?? []).join(' ') })),
              )
            }
          >
            <Download />
            <span>Export</span>
          </Button>
        </div>
      </div>

      {/* Run Selector */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-gray-400" />
          <select
            value={selectedRun}
            onChange={(e) => setSelectedRun(e.target.value)}
            className="h-8 flex-1 rounded border border-gray-300 px-2 text-sm"
          >
            {mrpRuns.map(run => (
              <option key={run.id} value={run.runNumber}>
                {run.runNumber} - {run.runDate} {run.runTime} ({run.status})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Run Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Materials Analyzed</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{currentRun.totalMaterialsAnalyzed}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Package className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">With Shortages</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{currentRun.materialsWithShortages}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Planned Orders</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{currentRun.plannedOrdersGenerated}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <CheckCircle className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Critical Issues</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{currentRun.criticalIssues}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>

      {/* Run Details Card */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-2">
        <h3 className="text-sm font-semibold text-gray-900 mb-2">Run Details</h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <div>
            <p className="text-sm text-gray-500">Run Number</p>
            <p className="text-sm font-semibold text-gray-900 mt-1">{currentRun.runNumber}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Run Date & Time</p>
            <p className="text-sm font-semibold text-gray-900 mt-1">{currentRun.runDate} {currentRun.runTime}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Duration</p>
            <p className="text-sm font-semibold text-gray-900 mt-1">{currentRun.runDuration}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Planning Horizon</p>
            <p className="text-sm font-semibold text-gray-900 mt-1">{currentRun.planningHorizon}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Status</p>
            <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium mt-1 ${getStatusColor(currentRun.status)}`}>
              {currentRun.status}
            </span>
          </div>
          <div>
            <p className="text-sm text-gray-500">Action Messages</p>
            <p className="text-sm font-semibold text-gray-900 mt-1">{currentRun.actionMessagesCreated}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">Run By</p>
            <p className="text-sm font-semibold text-gray-900 mt-1">{currentRun.runBy}</p>
          </div>
        </div>
      </div>

      {/* Action Messages Section */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-semibold text-gray-900">Action Messages</h3>
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-gray-400" />
            <select
              value={filterMessageType}
              onChange={(e) => setFilterMessageType(e.target.value)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Types</option>
              <option value="expedite">Expedite</option>
              <option value="reschedule">Reschedule</option>
              <option value="cancel">Cancel</option>
              <option value="create-order">Create Order</option>
              <option value="increase-quantity">Increase Quantity</option>
            </select>
            <select
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value)}
              className="h-8 rounded border border-gray-300 px-2 text-sm"
            >
              <option value="all">All Priorities</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
        </div>

        {/* Action Messages List */}
        <div className="space-y-2">
          {filteredMessages.map((message) => (
            <div
              key={message.id}
              className={`border-2 rounded-lg p-3 cursor-pointer ${getPriorityColor(message.priority)}`}
              onClick={() => handleViewAction(message)}
            >
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${getMessageTypeColor(message.messageType)}`}>
                      {message.messageType}
                    </span>
                    <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${getPriorityColor(message.priority)}`}>
                      {message.priority}
                    </span>
                    <span className={`inline-flex px-1.5 py-0.5 rounded text-xs font-medium ${getMessageStatusColor(message.status)}`}>
                      {message.status}
                    </span>
                  </div>
                  <div className="mb-2">
                    <p className="text-sm font-semibold text-gray-900">{message.materialCode}</p>
                    <p className="text-sm text-gray-700">{message.materialName}</p>
                  </div>
                  <p className="text-sm text-gray-600 mb-2">{message.reason}</p>
                  <div className="flex items-center gap-2 text-xs text-gray-500">
                    <span>Qty: {(message.quantity ?? 0).toLocaleString()} {message.uom}</span>
                    {message.suggestedDate !== '-' && (
                      <>
                        <span>Current: {message.currentDate}</span>
                        <span>Suggested: {message.suggestedDate}</span>
                      </>
                    )}
                    <span>Affected WOs: {(message.affectedWOs ?? []).length}</span>
                  </div>
                </div>
                <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                  <Button
                    size="sm"
                    onClick={() => handleViewAction(message)}
                  >
                    <Eye />
                    View Details
                  </Button>
                  {message.status === 'pending' && (
                    <>
                      <Button
                        size="sm"
                        onClick={() => handleApproveAction(message)}
                      >
                        Approve
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => handleRejectAction(message)}
                      >
                        Reject
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Modal Components */}
      <ApproveActionModal
        isOpen={isApproveActionOpen}
        onClose={() => {
          setIsApproveActionOpen(false);
          setSelectedActionMessage(null);
        }}
        onApprove={handleApproveActionSubmit}
        actionMessage={selectedActionMessage ? {
          id: selectedActionMessage.id,
          type: selectedActionMessage.messageType === 'expedite' ? 'Expedite' :
                selectedActionMessage.messageType === 'reschedule' ? 'Reschedule' :
                selectedActionMessage.messageType === 'cancel' ? 'Cancel Order' :
                selectedActionMessage.messageType === 'create-order' ? 'Purchase Order' :
                'Transfer',
          priority: ((selectedActionMessage.priority ?? '').charAt(0).toUpperCase() + (selectedActionMessage.priority ?? '').slice(1)) as 'Critical' | 'High' | 'Medium' | 'Low',
          materialCode: selectedActionMessage.materialCode,
          materialName: selectedActionMessage.materialName,
          quantity: selectedActionMessage.quantity,
          uom: selectedActionMessage.uom,
          currentDate: selectedActionMessage.currentDate,
          suggestedDate: selectedActionMessage.suggestedDate,
          reason: selectedActionMessage.reason,
          impact: `This action affects ${(selectedActionMessage.affectedWOs ?? []).length} work order(s): ${(selectedActionMessage.affectedWOs ?? []).join(', ')}`,
          affectedWorkOrders: selectedActionMessage.affectedWOs,
          currentStatus: selectedActionMessage.status
        } : null}
      />

      <RejectActionModal
        isOpen={isRejectActionOpen}
        onClose={() => {
          setIsRejectActionOpen(false);
          setSelectedActionMessage(null);
        }}
        onReject={handleRejectActionSubmit}
        actionMessage={selectedActionMessage ? {
          id: selectedActionMessage.id,
          type: selectedActionMessage.messageType === 'expedite' ? 'Expedite' :
                selectedActionMessage.messageType === 'reschedule' ? 'Reschedule' :
                selectedActionMessage.messageType === 'cancel' ? 'Cancel Order' :
                selectedActionMessage.messageType === 'create-order' ? 'Purchase Order' :
                'Transfer',
          priority: ((selectedActionMessage.priority ?? '').charAt(0).toUpperCase() + (selectedActionMessage.priority ?? '').slice(1)) as 'Critical' | 'High' | 'Medium' | 'Low',
          materialCode: selectedActionMessage.materialCode,
          materialName: selectedActionMessage.materialName,
          quantity: selectedActionMessage.quantity,
          uom: selectedActionMessage.uom,
          currentDate: selectedActionMessage.currentDate,
          suggestedDate: selectedActionMessage.suggestedDate,
          reason: selectedActionMessage.reason,
          impact: `This action affects ${(selectedActionMessage.affectedWOs ?? []).length} work order(s): ${(selectedActionMessage.affectedWOs ?? []).join(', ')}`,
          affectedWorkOrders: selectedActionMessage.affectedWOs,
          currentStatus: selectedActionMessage.status
        } : null}
      />

      <ViewActionDetailsModal
        isOpen={isViewActionOpen}
        onClose={() => {
          setIsViewActionOpen(false);
          setSelectedActionMessage(null);
        }}
        actionMessage={selectedActionMessage ? {
          id: selectedActionMessage.id,
          type: selectedActionMessage.messageType === 'expedite' ? 'Expedite' :
                selectedActionMessage.messageType === 'reschedule' ? 'Reschedule' :
                selectedActionMessage.messageType === 'cancel' ? 'Cancel Order' :
                selectedActionMessage.messageType === 'create-order' ? 'Purchase Order' :
                'Transfer',
          priority: ((selectedActionMessage.priority ?? '').charAt(0).toUpperCase() + (selectedActionMessage.priority ?? '').slice(1)) as 'Critical' | 'High' | 'Medium' | 'Low',
          materialCode: selectedActionMessage.materialCode,
          materialName: selectedActionMessage.materialName,
          quantity: selectedActionMessage.quantity,
          uom: selectedActionMessage.uom,
          currentDate: selectedActionMessage.currentDate,
          suggestedDate: selectedActionMessage.suggestedDate,
          reason: selectedActionMessage.reason,
          impact: `This action affects ${(selectedActionMessage.affectedWOs ?? []).length} work order(s): ${(selectedActionMessage.affectedWOs ?? []).join(', ')}`,
          affectedWorkOrders: selectedActionMessage.affectedWOs,
          currentStatus: selectedActionMessage.status
        } : null}
      />
    </div>
  );
}
