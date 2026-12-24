/**
 * Shop-floor execution (MES) client: the operations running on the floor,
 * machine health, MES connections, maintenance, in-process inspections and
 * the OEE records behind the production analytics screens. Every call goes
 * to the NestJS backend through apiClient; nothing here is simulated.
 */
import apiClient from '@/lib/api-client';

function apiError(err: any, fallback: string): Error {
  const data = err?.response?.data;
  const msg = Array.isArray(data?.message) ? data.message.join('; ') : data?.message;
  return new Error(msg || err?.message || fallback);
}

async function call<T>(fn: () => Promise<{ data: T }>, fallback: string): Promise<T> {
  try {
    return (await fn()).data;
  } catch (err) {
    throw apiError(err, fallback);
  }
}

const list = <T>(data: unknown): T[] =>
  Array.isArray(data) ? (data as T[]) : Array.isArray((data as any)?.data) ? (data as any).data : [];

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/* ------------------------------------------------------------------ */
/* Shop-floor operations (production/shop-floor-control)               */
/* ------------------------------------------------------------------ */

export type ShopFloorStatus = 'Pending' | 'In Progress' | 'Paused' | 'Completed' | 'Cancelled';

export interface ShopFloorEntry {
  id: string;
  entryNumber: string;
  activityType: string;
  status: ShopFloorStatus;
  workOrderId: string;
  workOrderNumber: string;
  itemCode: string;
  itemName: string;
  operationCode?: string;
  operationName?: string;
  workCenterId?: string;
  workCenterCode?: string;
  workCenterName?: string;
  operatorName?: string;
  startTime?: string;
  endTime?: string;
  durationMinutes: number;
  targetQuantity: number;
  completedQuantity: number;
  acceptedQuantity: number;
  rejectedQuantity: number;
  efficiencyPercentage: number;
  hasDowntime?: boolean;
  downtimeMinutes?: number;
  remarks?: string;
}

function toEntry(r: any): ShopFloorEntry {
  return {
    ...r,
    durationMinutes: num(r.durationMinutes),
    targetQuantity: num(r.targetQuantity),
    completedQuantity: num(r.completedQuantity),
    acceptedQuantity: num(r.acceptedQuantity),
    rejectedQuantity: num(r.rejectedQuantity),
    efficiencyPercentage: num(r.efficiencyPercentage),
    downtimeMinutes: num(r.downtimeMinutes),
  };
}

/* ------------------------------------------------------------------ */
/* Machines, MES connections, maintenance                              */
/* ------------------------------------------------------------------ */

export interface EquipmentHealth {
  id: string;
  equipmentId: string;
  equipmentCode: string;
  equipmentName: string;
  equipmentType: string;
  workCenterId: string | null;
  assessmentDate: string;
  healthScore: number;
  healthStatus: string;
  sensorReadings?: { sensorName: string; value: number; unit: string; status: string }[];
  vibrationAnalysis?: { amplitude: number; status: string } | null;
  thermalAnalysis?: { currentTemperature: number; maxOperatingTemp: number } | null;
  mtbfHours?: number | null;
}

export interface MesConnection {
  id: string;
  integrationCode: string;
  integrationName: string;
  integrationType: string;
  status: string;
  systemName: string;
  systemVendor?: string | null;
  protocol: string;
  connectionConfig?: { host?: string; port?: number } | null;
  lastSyncAt?: string | null;
  lastSyncStatus?: string | null;
  recordsSynced: number;
  errorCount: number;
  healthMetrics?: { uptime?: number; averageLatency?: number; throughput?: number } | null;
}

export interface ConnectionTest {
  integrationId: string;
  host: string;
  port: number;
  connectionStatus: 'reachable' | 'unreachable';
  latencyMs: number | null;
  error: string | null;
  testedAt: string;
}

export interface MaintenanceRequest {
  id: string;
  requestNumber: string | null;
  equipmentCode: string | null;
  equipmentName: string | null;
  location: string | null;
  requestType: string;
  priority: string;
  status: string;
  requestedBy: string | null;
  requestDate: string | null;
  description: string | null;
  assignedTo: string | null;
  completionDate: string | null;
  downtime: number;
}

export interface PreventiveTask {
  id: string;
  equipmentCode: string | null;
  equipmentName: string | null;
  taskType: string;
  frequency: string;
  lastCompleted: string | null;
  nextDue: string | null;
  estimatedDuration: number;
  assignedTo: string | null;
  status: string;
  priority: string;
}

/* ------------------------------------------------------------------ */
/* Scheduling                                                          */
/* ------------------------------------------------------------------ */

export interface ScheduleLine {
  id: string;
  scheduleCode: string | null;
  workOrderId: string | null;
  productName: string | null;
  productCode: string | null;
  workCenter: string | null;
  plannedStart: string | null;
  plannedEnd: string | null;
  actualStart: string | null;
  actualEnd: string | null;
  quantity: number;
  unit: string | null;
  status: string;
  priority: string;
  assignedTo: string | null;
  sequenceNo: number | null;
}

export interface WorkCenterSummary {
  id: string;
  workCenterCode: string;
  workCenterName: string;
  workCenterType?: string;
  status?: string;
  availableCapacityHoursPerDay: number;
  utilisedCapacityHoursPerDay: number;
  capacityUtilizationPercentage: number;
  efficiency: number;
  location?: string;
  department?: string;
}

export interface ShortageRecord {
  id: string;
  [key: string]: any;
}

/* ------------------------------------------------------------------ */
/* Quality                                                             */
/* ------------------------------------------------------------------ */

export interface Inspection {
  id: string;
  inspectionNumber: string;
  inspectionName?: string;
  inspectionType: string;
  status: string;
  result?: string;
  itemName?: string;
  itemCode?: string;
  workOrderId?: string;
  workOrderNumber?: string;
  batchNumber?: string;
  lotNumber?: string;
  lotQuantity?: number;
  sampleSize?: number;
  acceptedQuantity?: number;
  rejectedQuantity?: number;
  totalDefects?: number;
  inspectedByName?: string;
  actualStartTime?: string;
  actualEndTime?: string;
  scheduledDate?: string;
  createdAt?: string;
  workCenterName?: string;
}

/* ------------------------------------------------------------------ */
/* OEE                                                                 */
/* ------------------------------------------------------------------ */

export interface OeeRecord {
  id: string;
  shiftId?: string | null;
  recordDate: string;
  workCenterId: string | null;
  workCenterName: string | null;
  machineId: string | null;
  machineName: string | null;
  plannedProductionTime: number;
  operatingTime: number;
  netOperatingTime: number;
  availability: number;
  performance: number;
  quality: number;
  oee: number;
  totalCount: number;
  goodCount: number;
  rejectCount: number;
  idealCycleTime: number | null;
  actualCycleTime: number | null;
  downtimeBreakdown?: { category: string; duration: number; percentage: number }[];
}

function toOee(r: any): OeeRecord {
  return {
    ...r,
    plannedProductionTime: num(r.plannedProductionTime),
    operatingTime: num(r.operatingTime),
    netOperatingTime: num(r.netOperatingTime),
    availability: num(r.availability),
    performance: num(r.performance),
    quality: num(r.quality),
    oee: num(r.oee),
    totalCount: num(r.totalCount),
    goodCount: num(r.goodCount),
    rejectCount: num(r.rejectCount),
    idealCycleTime: r.idealCycleTime == null ? null : num(r.idealCycleTime),
    actualCycleTime: r.actualCycleTime == null ? null : num(r.actualCycleTime),
  };
}

export interface OeeRollup {
  key: string;
  label: string;
  records: number;
  availability: number;
  performance: number;
  quality: number;
  oee: number;
  /** minutes */
  plannedTime: number;
  /** minutes */
  operatingTime: number;
  /** minutes */
  downtime: number;
  totalCount: number;
  goodCount: number;
  rejectCount: number;
  idealCycleTime: number;
  trend: 'improving' | 'stable' | 'declining';
}

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Groups OEE records (by month, machine, work center, ...) and averages the
 * rates. Trend compares the newer half of a group's records with the older.
 */
export function rollupOee(records: OeeRecord[], keyOf: (r: OeeRecord) => string): OeeRollup[] {
  const groups = new Map<string, OeeRecord[]>();
  for (const r of records) {
    const k = keyOf(r);
    if (!k) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  return Array.from(groups.entries()).map(([key, rows]) => {
    const sorted = [...rows].sort((a, b) => String(a.recordDate).localeCompare(String(b.recordDate)));
    const half = Math.floor(sorted.length / 2);
    const older = avg(sorted.slice(0, half).map((r) => r.oee));
    const newer = avg(sorted.slice(half).map((r) => r.oee));
    const delta = half ? newer - older : 0;
    const planned = rows.reduce((s, r) => s + r.plannedProductionTime, 0);
    const operating = rows.reduce((s, r) => s + r.operatingTime, 0);
    const cycles = rows.map((r) => r.idealCycleTime ?? 0).filter((n) => n > 0);
    return {
      key,
      label: key,
      records: rows.length,
      availability: r1(avg(rows.map((r) => r.availability))),
      performance: r1(avg(rows.map((r) => r.performance))),
      quality: r1(avg(rows.map((r) => r.quality))),
      oee: r1(avg(rows.map((r) => r.oee))),
      plannedTime: planned,
      operatingTime: operating,
      downtime: Math.max(0, planned - operating),
      totalCount: rows.reduce((s, r) => s + r.totalCount, 0),
      goodCount: rows.reduce((s, r) => s + r.goodCount, 0),
      rejectCount: rows.reduce((s, r) => s + r.rejectCount, 0),
      idealCycleTime: r1(avg(cycles)),
      trend: delta > 1 ? 'improving' : delta < -1 ? 'declining' : 'stable',
    };
  });
}

export const monthKey = (r: { recordDate?: string | null }) => {
  const d = r.recordDate ? new Date(r.recordDate) : null;
  return d && !Number.isNaN(d.getTime())
    ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    : '';
};

export const monthLabel = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  if (!y || !m) return key;
  return new Date(y, m - 1, 1).toLocaleString('en-GB', { month: 'long', year: 'numeric' });
};

export const equipmentKey = (r: OeeRecord) =>
  r.machineName || r.workCenterName || r.machineId || r.workCenterId || '';

export interface ProductivityMetric {
  id: string;
  metricDate: string;
  periodType: string;
  metricType: string;
  workCenterId: string | null;
  productionLineId: string | null;
  plannedOutput: number;
  actualOutput: number;
  plannedHours: number;
  actualHours: number;
  productiveHours: number;
  nonProductiveHours: number;
  efficiencyPercentage: number;
  utilizationPercentage: number;
  outputPerHour: number;
  laborCost: number;
  materialCost: number;
  firstPassYield: number | null;
}

function toProductivity(r: any): ProductivityMetric {
  return {
    ...r,
    plannedOutput: num(r.plannedOutput),
    actualOutput: num(r.actualOutput),
    plannedHours: num(r.plannedHours),
    actualHours: num(r.actualHours),
    productiveHours: num(r.productiveHours),
    nonProductiveHours: num(r.nonProductiveHours),
    efficiencyPercentage: num(r.efficiencyPercentage),
    utilizationPercentage: num(r.utilizationPercentage),
    outputPerHour: num(r.outputPerHour),
    laborCost: num(r.laborMetrics?.laborCost ?? r.costMetrics?.laborCost),
    materialCost: num(r.costMetrics?.materialCost),
    firstPassYield: r.qualityMetrics?.firstPassYield == null ? null : num(r.qualityMetrics.firstPassYield),
  };
}

/* ------------------------------------------------------------------ */
/* Client                                                              */
/* ------------------------------------------------------------------ */

class ProductionMesService {
  // Shop-floor operations
  async listShopFloor(params: { workOrderId?: string; workCenterId?: string } = {}) {
    const data = await call<any>(() => apiClient.get('/production/shop-floor-control', { params }), 'Failed to load shop-floor operations');
    return list<any>(data).map(toEntry);
  }
  async startOperation(id: string) {
    return toEntry(await call<any>(() => apiClient.post(`/production/shop-floor-control/${id}/start-operation`), 'Failed to start the operation'));
  }
  async pauseOperation(id: string, reason?: string) {
    return toEntry(await call<any>(() => apiClient.post(`/production/shop-floor-control/${id}/pause-operation`, { reason }), 'Failed to pause the operation'));
  }
  async completeOperation(id: string, completedQuantity: number) {
    return toEntry(await call<any>(() => apiClient.post(`/production/shop-floor-control/${id}/complete-operation`, { completedQuantity }), 'Failed to complete the operation'));
  }

  // Machines and MES connections
  async listEquipmentHealth() {
    const data = await call<any>(() => apiClient.get('/production/equipment-health'), 'Failed to load machine health');
    return list<EquipmentHealth>(data).map((r) => ({ ...r, healthScore: num(r.healthScore) }));
  }
  async listMesConnections() {
    const data = await call<any>(() => apiClient.get('/production/mes-integrations'), 'Failed to load MES connections');
    return list<MesConnection>(data).map((r) => ({ ...r, recordsSynced: num(r.recordsSynced), errorCount: num(r.errorCount) }));
  }
  testMesConnection(id: string) {
    return call<ConnectionTest>(() => apiClient.get(`/production/mes-integrations/${id}/test-connection`), 'Connection test failed');
  }

  // Maintenance
  async listMaintenanceRequests() {
    const data = await call<any>(() => apiClient.get('/production/maintenance-requests'), 'Failed to load maintenance requests');
    return list<MaintenanceRequest>(data).map((r) => ({ ...r, downtime: num(r.downtime) }));
  }
  createMaintenanceRequest(body: Partial<MaintenanceRequest>) {
    return call<MaintenanceRequest>(() => apiClient.post('/production/maintenance-requests', body), 'Failed to raise the maintenance request');
  }
  updateMaintenanceRequest(id: string, body: Partial<MaintenanceRequest>) {
    return call<MaintenanceRequest>(() => apiClient.put(`/production/maintenance-requests/${id}`, body), 'Failed to update the maintenance request');
  }
  async listPreventiveTasks() {
    const data = await call<any>(() => apiClient.get('/production/preventive-maintenance'), 'Failed to load preventive maintenance');
    return list<PreventiveTask>(data).map((r) => ({ ...r, estimatedDuration: num(r.estimatedDuration) }));
  }
  updatePreventiveTask(id: string, body: Partial<PreventiveTask>) {
    return call<PreventiveTask>(() => apiClient.put(`/production/preventive-maintenance/${id}`, body), 'Failed to update the maintenance task');
  }

  // Scheduling
  async listScheduleLines() {
    const data = await call<any>(() => apiClient.get('/production/schedule-lines'), 'Failed to load the schedule');
    return list<ScheduleLine>(data).map((r) => ({ ...r, quantity: num(r.quantity) }));
  }
  updateScheduleLine(id: string, body: Partial<ScheduleLine>) {
    return call<ScheduleLine>(() => apiClient.put(`/production/schedule-lines/${id}`, body), 'Failed to update the schedule line');
  }
  optimizeSchedule(workCenter?: string) {
    return call<{ optimized: number; lines: ScheduleLine[] }>(
      () => apiClient.post('/production/schedule-lines/optimize', workCenter ? { workCenter } : {}),
      'Failed to re-optimise the schedule',
    );
  }
  async listWorkCenters() {
    const data = await call<any>(() => apiClient.get('/production/work-center'), 'Failed to load work centers');
    return list<any>(data).map(
      (r): WorkCenterSummary => ({
        ...r,
        availableCapacityHoursPerDay: num(r.availableCapacityHoursPerDay),
        utilisedCapacityHoursPerDay: num(r.utilisedCapacityHoursPerDay),
        capacityUtilizationPercentage: num(r.capacityUtilizationPercentage),
        efficiency: num(r.efficiency),
      }),
    );
  }
  async listShortages() {
    const data = await call<any>(() => apiClient.get('/production/shortage-records'), 'Failed to load shortages');
    return list<ShortageRecord>(data);
  }
  async listWorkOrders() {
    const data = await call<any>(() => apiClient.get('/production/work-order'), 'Failed to load work orders');
    return list<any>(data);
  }

  // Quality
  async listInspections() {
    const data = await call<any>(() => apiClient.get('/quality/inspection'), 'Failed to load inspections');
    return list<Inspection>(data);
  }
  submitInspection(id: string) {
    return call<Inspection>(() => apiClient.post(`/quality/inspection/${id}/submit`), 'Failed to submit the inspection');
  }
  approveInspection(id: string, approvedBy: string) {
    return call<Inspection>(() => apiClient.post(`/quality/inspection/${id}/approve`, { approvedBy }), 'Failed to approve the inspection');
  }
  rejectInspection(id: string, rejectedBy: string, reason: string) {
    return call<Inspection>(() => apiClient.post(`/quality/inspection/${id}/reject`, { rejectedBy, reason }), 'Failed to reject the inspection');
  }
  createNcr(body: Record<string, unknown>) {
    return call<any>(() => apiClient.post('/production/ncrs', body), 'Failed to raise the NCR');
  }

  async listProductivityMetrics() {
    const data = await call<any>(() => apiClient.get('/production/productivity-metrics'), 'Failed to load productivity metrics');
    return list<any>(data).map(toProductivity);
  }

  // OEE
  async listOeeRecords() {
    const data = await call<any>(() => apiClient.get('/production/oee-records'), 'Failed to load OEE records');
    return list<any>(data).map(toOee);
  }
}

export const productionMesService = new ProductionMesService();
export default productionMesService;
