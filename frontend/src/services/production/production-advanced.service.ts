// Production "advanced" screens (digital twin, real-time monitoring, smart
// analytics, supply chain, automation, resilience, collaboration,
// sustainability, human-centric, advanced features). GAP-23.
//
// The NestJS production controllers return raw entities (no {success,data}
// envelope), so this client uses a small fetch helper with the auth cookie,
// like production-orphan.service.ts.

import { sessionFetch } from '@/lib/session';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

async function call<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await sessionFetch(`${API_BASE_URL}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let message = `${res.status} ${res.statusText}`;
    try {
      const err = await res.json();
      if (err?.message) message = Array.isArray(err.message) ? err.message.join(', ') : String(err.message);
    } catch {
      /* not JSON */
    }
    throw new Error(message);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  const json = JSON.parse(text);
  // A few controllers wrap their payload; unwrap {data} when present.
  return (json && typeof json === 'object' && !Array.isArray(json) && 'data' in json && json.success !== undefined
    ? json.data
    : json) as T;
}

const get = <T = any>(path: string) => call<T>('GET', path);
const post = <T = any>(path: string, body: unknown = {}) => call<T>('POST', path, body);
const put = <T = any>(path: string, body: unknown) => call<T>('PUT', path, body);
const del = (path: string) => call<void>('DELETE', path);

const list = async (path: string): Promise<any[]> => {
  const raw = await get<any>(path);
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw?.items)) return raw.items;
  if (Array.isArray(raw?.data)) return raw.data;
  return [];
};

export const ProductionAdvancedService = {
  // --- Work orders / scheduling -------------------------------------------
  getWorkOrders: () => list('/production/work-order'),
  releaseWorkOrder: (id: string) => post(`/production/work-order/${id}/release`, { releasedBy: 'shop-floor' }),
  startWorkOrder: (id: string) => post(`/production/work-order/${id}/start`, { startedBy: 'shop-floor' }),
  holdWorkOrder: (id: string, reason: string) => post(`/production/work-order/${id}/hold`, { reason }),
  resumeWorkOrder: (id: string) => post(`/production/work-order/${id}/resume`, {}),
  completeWorkOrder: (id: string) => post(`/production/work-order/${id}/complete`, { completedBy: 'shop-floor' }),
  getWorkCenters: () => list('/production/work-center'),
  getProductionSchedules: () => list('/production/production-schedules'),
  optimizeProductionSchedule: (id: string) => post(`/production/production-schedules/${id}/optimize`, {}),

  // --- Shop floor ---------------------------------------------------------
  getShopFloorEntries: () => list('/production/shop-floor-control'),
  startOperation: (id: string, body: any = {}) => post(`/production/shop-floor-control/${id}/start-operation`, body),
  completeOperation: (id: string, body: any = {}) => post(`/production/shop-floor-control/${id}/complete-operation`, body),
  reportShopFloorDowntime: (id: string, body: any) => post(`/production/shop-floor-control/${id}/report-downtime`, body),
  createDowntimeRecord: (body: any) => post('/production/downtime-records', body),

  // --- MES integrations ---------------------------------------------------
  getMesIntegrations: () => list('/production/mes-integrations'),
  syncMesIntegration: (id: string) => post(`/production/mes-integrations/${id}/sync`, {}),
  activateMesIntegration: (id: string) => post(`/production/mes-integrations/${id}/activate`, {}),
  deactivateMesIntegration: (id: string) => post(`/production/mes-integrations/${id}/deactivate`, {}),
  testMesConnection: (id: string) => get(`/production/mes-integrations/${id}/test-connection`),

  // --- Quality ------------------------------------------------------------
  getInspections: () => list('/quality/inspection'),
  approveInspection: (id: string) => post(`/quality/inspection/${id}/approve`, { approvedBy: 'quality' }),
  rejectInspection: (id: string, reason: string) =>
    post(`/quality/inspection/${id}/reject`, { rejectedBy: 'quality', reason }),
  getNcrs: () => list('/production/ncrs'),
  createNcr: (body: any) => post('/production/ncrs', body),

  // --- OEE ----------------------------------------------------------------
  getOeeRecords: () => list('/production/oee-records'),

  // --- Maintenance --------------------------------------------------------
  getMaintenanceRequests: () => list('/production/maintenance-requests'),
  createMaintenanceRequest: (body: any) => post('/production/maintenance-requests', body),
  updateMaintenanceRequest: (id: string, body: any) => put(`/production/maintenance-requests/${id}`, body),
  getPreventiveMaintenance: () => list('/production/preventive-maintenance'),
  updatePreventiveMaintenance: (id: string, body: any) => put(`/production/preventive-maintenance/${id}`, body),

  // --- Traceability -------------------------------------------------------
  getBatches: () => list('/inventory/batch-numbers'),

  // --- Digital twin -------------------------------------------------------
  getDigitalTwins: () => list('/production/digital-twins'),
  syncDigitalTwin: (id: string) => post(`/production/digital-twins/${id}/sync`, {}),
  getEquipmentHealth: () => list('/production/equipment-health'),
  getAssetTrackers: () => list('/production/asset-trackers'),
  getSimulationScenarios: () => list('/production/simulation-scenarios'),
  createSimulationScenario: (body: any) => post('/production/simulation-scenarios', body),
  runSimulationScenario: (id: string) => post(`/production/simulation-scenarios/${id}/run`, {}),

  // --- Smart analytics ----------------------------------------------------
  getAiInsights: () => list('/production/ai-insights'),
  acknowledgeInsight: (id: string) => post(`/production/ai-insights/${id}/acknowledge`, { acknowledgedBy: 'production' }),
  actOnInsight: (id: string, actionTaken: string) =>
    post(`/production/ai-insights/${id}/act`, { actionTaken, actionBy: 'production' }),
  dismissInsight: (id: string) => post(`/production/ai-insights/${id}/dismiss`, {}),
  insightFeedback: (id: string, helpful: boolean) =>
    post(`/production/ai-insights/${id}/feedback`, { helpful, rating: helpful ? 5 : 1 }),
  getAnomalies: () => list('/production/anomaly-records'),
  investigateAnomaly: (id: string) =>
    post(`/production/anomaly-records/${id}/investigate`, { investigatedBy: 'production' }),
  getQualityForecasts: () => list('/production/quality-forecasts'),
  getDowntimeRecords: () => list('/production/downtime-records'),

  // --- Supply chain -------------------------------------------------------
  getSupplyChainRisks: () => list('/production/resilience/supply-chain-risks'),
  getBufferStockAlerts: () => list('/production/resilience/supply-chain-risks/buffer-stock-alerts'),
  addRiskMitigation: (id: string, body: any) => post(`/production/resilience/supply-chain-risks/${id}/mitigation`, body),
  /** Raises the requisition for a reorder suggestion once and records it on the risk. */
  approveRiskReorder: (id: string, itemId: string, body: any) =>
    post<any>(`/production/resilience/supply-chain-risks/${id}/reorders/${encodeURIComponent(itemId)}/approve`, body),
  updateSupplyChainRisk: (id: string, body: any) => put(`/production/resilience/supply-chain-risks/${id}`, body),
  createPurchaseRequisitions: (body: any) => post<any[]>('/production/mrp/bulk-requisitions', body),
  getGreenSuppliers: () => list('/production/sustainability/green-suppliers'),

  // --- Automation ---------------------------------------------------------
  getAutomationWorkflows: () => list('/production/automation-workflows'),
  executeAutomationWorkflow: (id: string) => post(`/production/automation-workflows/${id}/execute`, {}),

  // --- Resilience ---------------------------------------------------------
  getBusinessContinuityPlans: () => list('/production/resilience/business-continuity'),
  scheduleDrill: (id: string, body: any) => post(`/production/resilience/business-continuity/${id}/drill`, body),
  getScenarioPlans: () => list('/production/resilience/scenario-planning'),
  createScenarioPlan: (body: any) => post('/production/resilience/scenario-planning', body),
  analyzeScenarioPlan: (id: string) => post(`/production/resilience/scenario-planning/${id}/analyze`, {}),

  // --- Collaboration ------------------------------------------------------
  getTeamMessages: () => list('/production/collaboration/team-messages'),
  sendTeamMessage: (body: any) => post('/production/collaboration/team-messages', body),
  pinTeamMessage: (id: string) => post(`/production/collaboration/team-messages/${id}/pin`, {}),
  getShiftHandoffs: () => list('/production/collaboration/shift-handoffs'),
  updateShiftHandoff: (id: string, body: any) => put(`/production/collaboration/shift-handoffs/${id}`, body),
  getCustomerPortals: () => list('/production/collaboration/customer-portal'),
  updateCustomerMilestone: (id: string, milestoneId: string, body: any) =>
    put(`/production/collaboration/customer-portal/${id}/milestone/${milestoneId}`, body),

  addTeamMessageReaction: (id: string, body: { userId: string; userName: string; emoji: string }) =>
    post(`/production/collaboration/team-messages/${id}/reaction`, body),
  removeTeamMessageReaction: (id: string, body: { userId: string; emoji: string }) =>
    call('DELETE', `/production/collaboration/team-messages/${id}/reaction`, body),
  replyTeamMessage: (id: string, body: any) => post(`/production/collaboration/team-messages/${id}/reply`, body),
  markTeamMessageRead: (id: string, userId: string) =>
    post(`/production/collaboration/team-messages/${id}/read`, { userId }),
  resolveHandoffIssue: (id: string, issueId: string, resolution: string) =>
    put(`/production/collaboration/shift-handoffs/${id}/issue/${issueId}/resolve`, { resolution }),
  unpinTeamMessage: (id: string) => post(`/production/collaboration/team-messages/${id}/unpin`, {}),
  getTeamActivities: () => list('/production/collaboration/team-activities?limit=200'),
  logTeamActivity: (body: any) => post('/production/collaboration/team-activities', body),
  startShiftHandoff: (id: string) => post(`/production/collaboration/shift-handoffs/${id}/start`, {}),
  completeShiftHandoff: (id: string) => post(`/production/collaboration/shift-handoffs/${id}/complete`, {}),
  acknowledgeShiftHandoff: (id: string, body: { incomingUserId: string; incomingUserName: string; notes?: string }) =>
    post(`/production/collaboration/shift-handoffs/${id}/acknowledge`, body),
  updateHandoffChecklistItem: (id: string, itemId: string, body: { isCompleted: boolean; notes?: string; completedBy?: string }) =>
    put(`/production/collaboration/shift-handoffs/${id}/checklist/${itemId}`, body),
  respondToCustomerApproval: (id: string, approvalId: string, status: string) =>
    put(`/production/collaboration/customer-portal/${id}/approval/${approvalId}/respond`, { status }),
  updateCustomerDocumentApproval: (id: string, documentId: string, body: { status: string; approvedBy?: string; comments?: string }) =>
    put(`/production/collaboration/customer-portal/${id}/document/${documentId}/approval`, body),
  markCustomerUpdateRead: (id: string, updateId: string) =>
    put(`/production/collaboration/customer-portal/${id}/update/${updateId}/read`, {}),

  // --- Resilience (continued) ---------------------------------------------
  updateBusinessContinuity: (id: string, body: any) => put(`/production/resilience/business-continuity/${id}`, body),
  getRecoveryPlan: (id: string) => get(`/production/resilience/business-continuity/${id}/recovery-plan`),
  updateScenarioPlan: (id: string, body: any) => put(`/production/resilience/scenario-planning/${id}`, body),
  addScenarioMitigation: (id: string, body: any) => post(`/production/resilience/scenario-planning/${id}/mitigation`, body),
  approveScenarioPlan: (id: string, approvedBy: string) =>
    post(`/production/resilience/scenario-planning/${id}/approve`, { approvedBy }),
  archiveScenarioPlan: (id: string) => post(`/production/resilience/scenario-planning/${id}/archive`, {}),
  updateRiskMitigationStatus: (id: string, index: number, status: string) =>
    put(`/production/resilience/supply-chain-risks/${id}/mitigation/${index}/status`, { status }),

  // --- Sustainability -----------------------------------------------------
  getEsgScores: () => list('/production/sustainability/esg-scores'),

  // --- Operator workstation -----------------------------------------------
  getOperatorWorkstations: () => list('/production/operator-workstations'),
  updateWorkOrderProgress: (id: string, producedQuantity: number, rejectedQuantity?: number) =>
    put(`/production/work-order/${id}/progress`, { producedQuantity, rejectedQuantity }),

  // --- Human-centric ------------------------------------------------------
  scheduleErgonomicFollowUp: (id: string, followUpDate: string) =>
    post(`/production/ergonomic-alerts/${id}/follow-up`, { followUpDate }),
  acknowledgeErgonomicAlert: (id: string) => post(`/production/ergonomic-alerts/${id}/acknowledge`, {}),
  resolveErgonomicAlert: (id: string, resolutionAction: string) =>
    post(`/production/ergonomic-alerts/${id}/resolve`, { resolutionAction }),

  // --- Generic ------------------------------------------------------------
  remove: del,
};

export type AdvancedService = typeof ProductionAdvancedService;
