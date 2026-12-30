'use client';

import { Button } from '@/components/ui/button';
import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Download, Filter, AlertTriangle, CheckCircle, Clock, FileText, Plus } from 'lucide-react';
import { exportToCsv } from '@/lib/export';
import { ProductionOrphanService } from '@/services/production/production-orphan.service';
import {
  CreateRCAModal, ViewRCADetailsModal, AddRootCauseModal,
  AddCorrectiveActionModal, AddPreventiveActionModal,
  UpdateActionStatusModal, VerifyRCAModal,
  CreateRCAData, RCAInvestigation as RCAInvestigationType, AddRootCauseData,
  UpdateActionStatusData, VerifyRCAData
} from '@/components/production/downtime/DowntimeRCAModals';
import { ExportRCAReportModal, ExportRCAConfig } from '@/components/production/downtime/DowntimeExportModals';
import {
  toInvestigation, toRcaBody, withActionStatus, withPreventiveAction, withRootCause,
} from '@/components/production/downtime/rca-record';
import { compactMoney, currencySign, sharedCurrency } from '@/lib/currency';

export default function DowntimeRCAPage() {
  const router = useRouter();
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [selectedRCAId, setSelectedRCAId] = useState<string | null>(null);

  // Modal states
  const [isCreateRCAOpen, setIsCreateRCAOpen] = useState(false);
  const [isViewRCAOpen, setIsViewRCAOpen] = useState(false);
  const [isAddRootCauseOpen, setIsAddRootCauseOpen] = useState(false);
  const [isAddCorrectiveActionOpen, setIsAddCorrectiveActionOpen] = useState(false);
  const [isAddPreventiveActionOpen, setIsAddPreventiveActionOpen] = useState(false);
  const [isUpdateActionOpen, setIsUpdateActionOpen] = useState(false);
  const [isVerifyRCAOpen, setIsVerifyRCAOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [selectedRCA, setSelectedRCA] = useState<RCAInvestigationType | null>(null);
  const [selectedAction, setSelectedAction] = useState<any>(null);
  const [selectedActionType, setSelectedActionType] = useState<'corrective' | 'preventive'>('corrective');
  // When set, the CreateRCAModal operates in "edit" mode and PUTs to updateRootCauseAnalysis.
  const [editingRcaId, setEditingRcaId] = useState<string | null>(null);

  // RCA investigations
  const [rcaInvestigations, setRcaInvestigations] = useState<ReturnType<typeof toInvestigation>[]>([]);
  // The records as the API keeps them: an edit adds to these.
  const [downtimes, setDowntimes] = useState<Record<string, any>[]>([]);
  const [records, setRecords] = useState<Record<string, any>[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshRcas = () => setRefreshKey((k) => k + 1);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setIsLoading(true); setLoadError(null);
      try {
        const [raw, events] = (await Promise.all([
          ProductionOrphanService.getRootCauseAnalyses(),
          ProductionOrphanService.getDowntimeRecords(),
        ])) as any[][];
        const rows = Array.isArray(raw) ? raw : [];
        if (!cancelled) {
          setRecords(rows);
          setDowntimes(Array.isArray(events) ? events : []);
          setRcaInvestigations(rows.map(toInvestigation));
        }
      } catch (err) {
        if (!cancelled) { setLoadError(err instanceof Error ? err.message : 'Failed to load'); setRcaInvestigations([]); }
      } finally { if (!cancelled) setIsLoading(false); }
    })();
    return () => { cancelled = true; };
  }, [refreshKey]);

  const filteredInvestigations = rcaInvestigations.filter(rca => {
    return filterStatus === 'all' || rca.status === filterStatus;
  });

  const totalRCAs = rcaInvestigations.length;
  const openRCAs = rcaInvestigations.filter(r => r.status === 'open' || r.status === 'investigating').length;
  const completedRCAs = rcaInvestigations.filter(r => r.status === 'completed' || r.status === 'implemented').length;
  const totalEstimatedCost = rcaInvestigations.reduce((sum, r) => sum + (Number(r.estimatedCost) || 0), 0);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open': return 'text-red-700 bg-red-100';
      case 'investigating': return 'text-blue-700 bg-blue-100';
      case 'completed': return 'text-green-700 bg-green-100';
      case 'implemented': return 'text-purple-700 bg-purple-100';
      default: return 'text-gray-700 bg-gray-100';
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical': return 'text-red-700 bg-red-100 border-red-200';
      case 'high': return 'text-orange-700 bg-orange-100 border-orange-200';
      case 'medium': return 'text-yellow-700 bg-yellow-100 border-yellow-200';
      default: return 'text-gray-700 bg-gray-100 border-gray-200';
    }
  };

  const getCategoryColor = (category: string) => {
    switch (category) {
      case 'equipment': return 'text-red-700 bg-red-50';
      case 'process': return 'text-blue-700 bg-blue-50';
      case 'people': return 'text-green-700 bg-green-50';
      case 'material': return 'text-yellow-700 bg-yellow-50';
      case 'method': return 'text-purple-700 bg-purple-50';
      case 'environment': return 'text-orange-700 bg-orange-50';
      default: return 'text-gray-700 bg-gray-50';
    }
  };

  const getActionStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'text-gray-700 bg-gray-100';
      case 'in-progress': return 'text-blue-700 bg-blue-100';
      case 'completed': return 'text-green-700 bg-green-100';
      default: return 'text-gray-700 bg-gray-100';
    }
  };

  // Modal handlers
  const handleCreateRCA = () => {
    setEditingRcaId(null);
    setIsCreateRCAOpen(true);
  };

  const handleEditRCA = () => {
    // Open the RCA modal in edit mode, seeded from the currently-viewed RCA.
    if (!selectedRCA) return;
    setEditingRcaId(selectedRCA.id);
    setIsViewRCAOpen(false);
    setIsCreateRCAOpen(true);
  };

  /** Runs a save, then shows what was stored. A refused save says why. */
  const save = async (work: () => Promise<unknown>, failed: string) => {
    setSaveError(null);
    try {
      await work();
      refreshRcas();
      return true;
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : failed);
      return false;
    }
  };
  const recordOf = (id?: string) => records.find((r) => String(r.id) === id) ?? {};

  const handleCreateRCASubmit = async (data: CreateRCAData) => {
    const id = editingRcaId;
    setIsCreateRCAOpen(false);
    setEditingRcaId(null);
    await save(async () => {
      const body = toRcaBody(data, downtimes.find((e) => String(e.id) === data.downtimeEventId));
      if (id) await ProductionOrphanService.updateRootCauseAnalysis(id, body);
      else await ProductionOrphanService.createRootCauseAnalysis(body);
    }, 'Failed to save RCA');
  };

  const handleViewRCA = (rca: RCAInvestigationType) => {
    setSelectedRCA(rca);
    setIsViewRCAOpen(true);
  };

  // Keep the open dialog in step with the saved record.
  useEffect(() => {
    setSelectedRCA((open) => (open ? rcaInvestigations.find((r) => r.id === open.id) ?? open : open));
  }, [rcaInvestigations]);

  const handleAddRootCause = () => {
    setIsViewRCAOpen(false);
    setIsAddRootCauseOpen(true);
  };

  const handleAddRootCauseSubmit = async (data: AddRootCauseData) => {
    const id = selectedRCA?.id;
    if (id) {
      await save(
        () => ProductionOrphanService.updateRootCauseAnalysis(id, withRootCause(recordOf(id), data)),
        'Failed to add root cause'
      );
    }
    setIsAddRootCauseOpen(false);
    setIsViewRCAOpen(true);
  };

  const handleAddCorrectiveAction = () => {
    setIsViewRCAOpen(false);
    setIsAddCorrectiveActionOpen(true);
  };

  const handleAddCorrectiveActionSubmit = async (data: object) => {
    const id = selectedRCA?.id;
    if (!id) return;
    await save(
      () => ProductionOrphanService.addRcaCorrectiveAction(id, { id: Date.now().toString(36), status: 'pending', ...data }),
      'Failed to add corrective action'
    );
  };

  const handleAddPreventiveAction = () => {
    setIsViewRCAOpen(false);
    setIsAddPreventiveActionOpen(true);
  };

  const handleAddPreventiveActionSubmit = async (data: object) => {
    const id = selectedRCA?.id;
    if (!id) return;
    await save(
      () => ProductionOrphanService.updateRootCauseAnalysis(id, withPreventiveAction(recordOf(id), data)),
      'Failed to add preventive action'
    );
  };

  const handleUpdateActionStatus = (action: any, actionType: 'corrective' | 'preventive') => {
    setSelectedAction(action);
    setSelectedActionType(actionType);
    setIsViewRCAOpen(false);
    setIsUpdateActionOpen(true);
  };

  const handleUpdateActionStatusSubmit = async (data: UpdateActionStatusData) => {
    const id = selectedRCA?.id;
    if (id && selectedAction) {
      await save(
        () =>
          ProductionOrphanService.updateRootCauseAnalysis(
            id,
            withActionStatus(recordOf(id), selectedActionType, String(selectedAction.id), data)
          ),
        'Failed to update action status'
      );
    }
    setIsUpdateActionOpen(false);
    setIsViewRCAOpen(true);
  };

  const handleVerifyRCA = () => {
    setIsViewRCAOpen(false);
    setIsVerifyRCAOpen(true);
  };

  const handleVerifyRCASubmit = async (data: VerifyRCAData) => {
    const id = selectedRCA?.id;
    if (id) {
      await save(
        async () => {
          const record = recordOf(id);
          // Verifying closes the analysis, so one that is still open is completed first.
          if (record.status === 'open' || record.status === 'in_progress') {
            await ProductionOrphanService.completeRootCauseAnalysis(id, record.rootCause ?? '');
          }
          await ProductionOrphanService.verifyRootCauseAnalysis(id, data);
        },
        'Failed to verify RCA'
      );
    }
    setIsVerifyRCAOpen(false);
  };

  const handleRequestRevisions = async () => {
    const id = selectedRCA?.id;
    if (id) {
      await save(() => ProductionOrphanService.reopenRootCauseAnalysis(id), 'Failed to request revisions');
    }
    setIsVerifyRCAOpen(false);
    setIsViewRCAOpen(true);
  };

  const handleExport = () => {
    setIsExportOpen(true);
  };

  const handleExportSubmit = async (_config: ExportRCAConfig): Promise<void> => {
    exportToCsv('downtime-rca', filteredInvestigations as unknown as Record<string, unknown>[]);
    setIsExportOpen(false);
  };

  return (
    <div className="p-3">
      {isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-700"><div className="h-4 w-4 animate-spin rounded-full border-2 border-blue-300 border-t-blue-600" />Loading…</div>)}
      {loadError && !isLoading && (<div className="mb-2 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>)}
      {saveError && (<div role="alert" className="mb-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{saveError}</div>)}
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
            <h1 className="text-xl font-semibold text-gray-900">Root Cause Analysis (RCA)</h1>
            <p className="text-sm text-gray-500 mt-1">Investigate and prevent recurring downtime events</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            onClick={handleExport}
          >
            <Download />
            <span>Export</span>
          </Button>
          <Button
            onClick={handleCreateRCA}
          >
            <Plus />
            <span>New RCA</span>
          </Button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-2 mb-2">
        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total RCAs</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{totalRCAs}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <FileText className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Open / Investigating</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{openRCAs}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <Clock className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Completed</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{completedRCAs}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <CheckCircle className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="rounded-lg px-3 py-2 bg-white border border-gray-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Total Est. Cost</p>
              <p className="text-xl font-semibold text-gray-900 mt-1">{compactMoney(totalEstimatedCost, sharedCurrency(rcaInvestigations))}</p>
            </div>
            <div className="flex-shrink-0 text-gray-400">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg border border-gray-200 p-3 mb-3">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-400" />
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="h-8 rounded border border-gray-300 px-2 text-sm"
          >
            <option value="all">All Status</option>
            <option value="open">Open</option>
            <option value="investigating">Investigating</option>
            <option value="completed">Completed</option>
            <option value="implemented">Implemented</option>
          </select>
        </div>
      </div>

      {/* RCA Investigations */}
      <div className="space-y-2">
        {filteredInvestigations.map((rca) => (
          <div
            key={rca.id}
            className={`bg-white rounded-lg border-2 p-3 cursor-pointer ${getSeverityColor(rca.severity)}`}
            onClick={() => handleViewRCA(rca)}
          >
            {/* Header */}
            <div className="flex items-start justify-between mb-2">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <h3 className="text-sm font-semibold text-gray-900">{rca.rcaNumber}</h3>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getSeverityColor(rca.severity)}`}>
                    {rca.severity}
                  </span>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${getStatusColor(rca.status)}`}>
                    {rca.status}
                  </span>
                </div>
                <p className="text-gray-700 font-medium mb-2">{rca.equipment}</p>
                <p className="text-sm text-gray-600">Event: {rca.downtimeEvent} | Date: {rca.incidentDate}</p>
              </div>
              <Button
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedRCAId(selectedRCAId === rca.id ? null : rca.id);
                }}
              >
                {selectedRCAId === rca.id ? 'Hide Details' : 'Toggle Inline Details'}
              </Button>
            </div>

            {/* Problem Statement */}
            <div className="mb-2 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
              <p className="text-sm font-semibold text-yellow-800 mb-1">Problem Statement</p>
              <p className="text-sm text-gray-700">{rca.problemStatement}</p>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mb-2">
              <div className="p-3 bg-gray-50 rounded-lg">
                <p className="text-xs text-gray-500">Investigation Lead</p>
                <p className="text-sm font-semibold text-gray-900">{rca.investigationLead}</p>
              </div>
              <div className="p-3 bg-blue-50 rounded-lg">
                <p className="text-xs text-blue-600">Team Size</p>
                <p className="text-sm font-semibold text-blue-900">{(rca.teamMembers ?? []).length} members</p>
              </div>
              <div className="p-3 bg-orange-50 rounded-lg">
                <p className="text-xs text-orange-600">Est. Cost</p>
                <p className="text-sm font-semibold text-orange-900">{compactMoney(Number(rca.estimatedCost) || 0, rca.currency)}</p>
              </div>
              <div className="p-3 bg-green-50 rounded-lg">
                <p className="text-xs text-green-600">Target Close</p>
                <p className="text-sm font-semibold text-green-900">{rca.targetCloseDate}</p>
              </div>
            </div>

            {/* Expanded Details */}
            {selectedRCAId === rca.id && (
              <div className="space-y-2 pt-3 border-t border-gray-200">
                {/* Root Causes */}
                <div>
                  <h4 className="text-md font-semibold text-gray-900 mb-2">Root Causes (5 Whys Analysis)</h4>
                  <div className="space-y-2">
                    {(rca.rootCauses ?? []).map((cause) => (
                      <div key={cause.id} className="p-3 bg-gray-50 rounded-lg">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              {cause.category && (
                                <span className={`px-2 py-1 rounded text-xs font-medium ${getCategoryColor(cause.category)}`}>
                                  {cause.category}
                                </span>
                              )}
                              {cause.whyLevels.length > 0 && (
                                <span className="text-xs text-gray-500">{cause.whyLevels.length} whys asked</span>
                              )}
                            </div>
                            <p className="text-sm text-gray-900">{cause.cause}</p>
                          </div>
                          <div className="text-right ml-4">
                            <p className="text-base font-semibold text-red-600">{cause.contribution}%</p>
                            <p className="text-xs text-gray-500">contribution</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Corrective Actions */}
                <div>
                  <h4 className="text-md font-semibold text-gray-900 mb-2">Corrective Actions</h4>
                  <div className="space-y-2">
                    {(rca.correctiveActions ?? []).map((action) => (
                      <div key={action.id} className="p-3 bg-blue-50 rounded-lg">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <p className="text-sm font-medium text-gray-900 mb-1">{action.action}</p>
                            <div className="flex items-center gap-3 text-xs text-gray-600">
                              <span>Assigned: {action.assignedTo}</span>
                              <span>Due: {action.targetDate}</span>
                              {action.completionDate && <span className="text-green-600">Completed: {action.completionDate}</span>}
                            </div>
                          </div>
                          <span className={`px-2 py-1 rounded text-xs font-medium ${getActionStatusColor(action.status)}`}>
                            {action.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Preventive Actions */}
                <div>
                  <h4 className="text-md font-semibold text-gray-900 mb-2">Preventive Actions</h4>
                  <div className="space-y-2">
                    {(rca.preventiveActions ?? []).map((action) => (
                      <div key={action.id} className="p-3 bg-green-50 rounded-lg">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <p className="text-sm font-medium text-gray-900 mb-1">{action.action}</p>
                            <div className="flex items-center gap-3 text-xs text-gray-600">
                              <span>Assigned: {action.assignedTo}</span>
                              <span>Due: {action.targetDate}</span>
                              {action.completionDate && <span className="text-green-600">Completed: {action.completionDate}</span>}
                            </div>
                          </div>
                          <span className={`px-2 py-1 rounded text-xs font-medium ${getActionStatusColor(action.status)}`}>
                            {action.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Verification */}
                {rca.verifiedBy && (
                  <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                    <div className="flex items-center gap-2">
                      <CheckCircle className="w-4 h-4 text-green-600" />
                      <p className="text-sm font-semibold text-green-800">
                        Verified by {rca.verifiedBy} on {rca.verificationDate}
                      </p>
                    </div>
                    {rca.actualCost && (
                      <p className="text-sm text-green-700 mt-1">
                        Actual Cost: {currencySign(rca.currency)}{(rca.actualCost ?? 0).toLocaleString()} (vs Estimated: {currencySign(rca.currency)}{(rca.estimatedCost ?? 0).toLocaleString()})
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Modals */}
      <CreateRCAModal
        isOpen={isCreateRCAOpen}
        onClose={() => {
          setIsCreateRCAOpen(false);
          setEditingRcaId(null);
        }}
        onSubmit={handleCreateRCASubmit}
        downtimeEvents={downtimes.map((d) => ({
          id: String(d.id),
          label: [d.downtimeNumber, d.machineName ?? d.workCenterName, d.reason].filter(Boolean).join(' - '),
        }))}
        editing={editingRcaId ? records.find((r) => String(r.id) === editingRcaId) : undefined}
      />

      <ViewRCADetailsModal
        isOpen={isViewRCAOpen}
        onClose={() => setIsViewRCAOpen(false)}
        investigation={selectedRCA}
        onEdit={handleEditRCA}
        onAddRootCause={handleAddRootCause}
        onAddCorrectiveAction={handleAddCorrectiveAction}
        onAddPreventiveAction={handleAddPreventiveAction}
        onVerifyClose={handleVerifyRCA}
        onExportReport={() => {
          setIsViewRCAOpen(false);
          handleExport();
        }}
      />

      <AddRootCauseModal
        isOpen={isAddRootCauseOpen}
        onClose={() => {
          setIsAddRootCauseOpen(false);
          setIsViewRCAOpen(true);
        }}
        onSubmit={handleAddRootCauseSubmit}
      />

      <AddCorrectiveActionModal
        isOpen={isAddCorrectiveActionOpen}
        onClose={() => {
          setIsAddCorrectiveActionOpen(false);
          setIsViewRCAOpen(true);
        }}
        onSubmit={(data, addAnother) => {
          handleAddCorrectiveActionSubmit(data);
          if (!addAnother) {
            setIsAddCorrectiveActionOpen(false);
            setIsViewRCAOpen(true);
          }
        }}
      />

      <AddPreventiveActionModal
        isOpen={isAddPreventiveActionOpen}
        onClose={() => {
          setIsAddPreventiveActionOpen(false);
          setIsViewRCAOpen(true);
        }}
        onSubmit={(data, addAnother) => {
          handleAddPreventiveActionSubmit(data);
          if (!addAnother) {
            setIsAddPreventiveActionOpen(false);
            setIsViewRCAOpen(true);
          }
        }}
      />

      <UpdateActionStatusModal
        isOpen={isUpdateActionOpen}
        onClose={() => {
          setIsUpdateActionOpen(false);
          setIsViewRCAOpen(true);
        }}
        onSubmit={handleUpdateActionStatusSubmit}
        action={selectedAction}
        actionType={selectedActionType}
      />

      <VerifyRCAModal
        isOpen={isVerifyRCAOpen}
        onClose={() => {
          setIsVerifyRCAOpen(false);
          setIsViewRCAOpen(true);
        }}
        onSubmit={handleVerifyRCASubmit}
        onRequestRevisions={handleRequestRevisions}
        investigation={selectedRCA}
      />

      <ExportRCAReportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        onExport={handleExportSubmit}
      />
    </div>
  );
}
