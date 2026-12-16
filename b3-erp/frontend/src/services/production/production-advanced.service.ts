// Production "advanced" screens (digital twin, real-time monitoring, smart
// analytics, supply chain, automation, resilience, collaboration,
// sustainability, human-centric, advanced features). GAP-23.
//
// The NestJS production controllers return raw entities (no {success,data}
// envelope), so this client uses a small fetch helper with the auth cookie,
// like production-orphan.service.ts.

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';

async function call<T = any>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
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

  // --- Human-centric ------------------------------------------------------
  snoozeErgonomicAlert: (id: string, minutes: number) =>
    post(`/production/ergonomic-alerts/${id}/follow-up`, { followUpMinutes: minutes }),

  // --- Generic ------------------------------------------------------------
  remove: del,
};

export type AdvancedService = typeof ProductionAdvancedService;
