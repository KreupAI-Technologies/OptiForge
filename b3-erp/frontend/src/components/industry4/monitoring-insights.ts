/**
 * Real-time monitoring views built from recorded production data: OEE
 * records, equipment health assessments, production lines, work orders,
 * downtime records and anomaly records. Pure functions, so the screens and
 * the tests read the same numbers. Nothing here invents a reading: a
 * screen with no records shows that it has none.
 */
import type { OEEData } from './LiveOEEDashboard';
import type { SensorData } from './IoTSensorCharts';
import type { Station, StationStatus, WorkItem } from './ProductionLineFlow';
import type { AlertSeverity, AlertType, ProductionAlert } from './RealTimeAlertsBanner';

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const time = (v: unknown): number => {
  const t = new Date(String(v ?? '')).getTime();
  return Number.isFinite(t) ? t : 0;
};

const dayKey = (v: unknown): string => {
  const t = time(v);
  return t ? new Date(t).toISOString().slice(0, 10) : '';
};

const onLine = (lineId: string | undefined) => (row: any) =>
  !lineId || lineId === 'all' || row.productionLineId === lineId;

// ---------------------------------------------------------------------------
// OEE
// ---------------------------------------------------------------------------

export const OEE_TARGET = 85;

export interface OeeView extends OEEData {
  /** The production day the figures describe (latest day with records). */
  day: string;
  records: number;
  plannedMinutes: number;
  operatingMinutes: number;
  goodCount: number;
  totalCount: number;
  /** Average recorded actual cycle time, seconds; null when none recorded. */
  avgCycleTime: number | null;
  /** OEE of the previous recorded day, for the trend. */
  previousOee: number | null;
}

function weighted(rows: any[], key: string): number {
  let sum = 0;
  let weight = 0;
  for (const r of rows) {
    const w = num(r.plannedProductionTime) > 0 ? num(r.plannedProductionTime) : 1;
    sum += num(r[key]) * w;
    weight += w;
  }
  return weight ? sum / weight : 0;
}

/**
 * OEE of the latest recorded day on a line (or all lines), weighted by
 * planned production time; trend against the previous recorded day.
 */
export function oeeView(records: any[], lineId?: string, target = OEE_TARGET): OeeView | null {
  const rows = records.filter(onLine(lineId)).filter((r) => dayKey(r.recordDate));
  if (!rows.length) return null;
  const days = Array.from(new Set(rows.map((r) => dayKey(r.recordDate)))).sort();
  const day = days[days.length - 1];
  const today = rows.filter((r) => dayKey(r.recordDate) === day);
  const prevDay = days.length > 1 ? days[days.length - 2] : null;
  const prev = prevDay ? rows.filter((r) => dayKey(r.recordDate) === prevDay) : [];

  const availability = weighted(today, 'availability');
  const performance = weighted(today, 'performance');
  const quality = weighted(today, 'quality');
  const oee = (availability * performance * quality) / 10000;
  const previousOee = prev.length
    ? (weighted(prev, 'availability') * weighted(prev, 'performance') * weighted(prev, 'quality')) / 10000
    : null;
  const delta = previousOee == null ? 0 : oee - previousOee;
  const cycles = today.map((r) => r.actualCycleTime).filter((v) => v != null && num(v) > 0).map(num);

  return {
    availability,
    performance,
    quality,
    oee,
    target,
    trend: delta > 0.5 ? 'up' : delta < -0.5 ? 'down' : 'stable',
    lastUpdated: new Date(Math.max(...today.map((r) => time(r.updatedAt) || time(r.recordDate)))),
    day,
    records: today.length,
    plannedMinutes: today.reduce((s, r) => s + num(r.plannedProductionTime), 0),
    operatingMinutes: today.reduce((s, r) => s + num(r.operatingTime), 0),
    goodCount: today.reduce((s, r) => s + num(r.goodCount), 0),
    totalCount: today.reduce((s, r) => s + num(r.totalCount), 0),
    avgCycleTime: cycles.length ? cycles.reduce((s, v) => s + v, 0) / cycles.length : null,
    previousOee,
  };
}

// ---------------------------------------------------------------------------
// Sensors (equipment health assessments)
// ---------------------------------------------------------------------------

function sensorType(name: string, unit: string): SensorData['type'] {
  const s = `${name} ${unit}`.toLowerCase();
  if (s.includes('temp') || s.includes('°c') || s.includes('°f')) return 'temperature';
  if (s.includes('vib') || s.includes('mm/s')) return 'vibration';
  if (s.includes('power') || s.includes('kw') || s.includes('current') || s.includes('amp')) return 'power';
  if (s.includes('press') || s.includes('bar') || s.includes('psi')) return 'pressure';
  if (s.includes('humid')) return 'humidity';
  if (s.includes('flow') || s.includes('m³/h') || s.includes('m3/h')) return 'airflow';
  return 'other';
}

function sensorStatus(value: number, min: number | null, max: number | null): SensorData['status'] {
  if (max != null && value > max) return 'critical';
  if (min != null && value < min) return 'critical';
  if (max != null && min != null && max > min) {
    const margin = (max - min) * 0.1;
    if (value > max - margin || value < min + margin) return 'warning';
  }
  return 'normal';
}

/** Assessments that belong to a machine (work centre or equipment id/code). */
export function assessmentsFor(health: any[], machine: { id: string; code?: string } | null): any[] {
  if (!machine) return [];
  return health
    .filter(
      (h) =>
        h.workCenterId === machine.id ||
        h.equipmentId === machine.id ||
        (machine.code != null && h.equipmentCode === machine.code),
    )
    .sort((a, b) => time(a.assessmentDate) - time(b.assessmentDate));
}

/**
 * Sensor series from the sensor readings stored on each health assessment:
 * one point per assessment, oldest first, newest `maxPoints` kept.
 */
export function sensorSeries(assessments: any[], maxPoints = 30): SensorData[] {
  const byId = new Map<string, SensorData>();
  for (const a of assessments) {
    const at = new Date(time(a.assessmentDate) || Date.now());
    for (const r of Array.isArray(a.sensorReadings) ? a.sensorReadings : []) {
      const id = String(r.sensorId ?? r.sensorName ?? '');
      if (!id) continue;
      const value = num(r.value);
      const min = r.threshold?.min != null ? num(r.threshold.min) : null;
      const max = r.threshold?.max != null ? num(r.threshold.max) : null;
      const existing = byId.get(id);
      const readings = [...(existing?.readings ?? []), { timestamp: at, value }].slice(-maxPoints);
      const prior = readings.length > 1 ? readings[readings.length - 2].value : value;
      byId.set(id, {
        id,
        name: String(r.sensorName ?? id),
        type: sensorType(String(r.sensorName ?? ''), String(r.unit ?? '')),
        unit: String(r.unit ?? ''),
        currentValue: value,
        readings,
        minThreshold: min ?? 0,
        maxThreshold: max ?? 0,
        hasThreshold: min != null || max != null,
        trend: value > prior ? 'up' : value < prior ? 'down' : 'stable',
        status: sensorStatus(value, min, max),
      });
    }
  }
  return Array.from(byId.values());
}

// ---------------------------------------------------------------------------
// Production line flow
// ---------------------------------------------------------------------------

const ACTIVE_WO = 'In Progress';
const OPEN_WO = new Set(['Released', 'In Progress', 'On Hold']);

function stationStatus(wc: any, running: boolean, ongoingDowntime: boolean): StationStatus {
  const s = String(wc?.status ?? '').toLowerCase();
  if (s.includes('maint')) return 'maintenance';
  if (ongoingDowntime || s.includes('break') || s.includes('down')) return 'error';
  return running ? 'active' : 'idle';
}

export interface LineFlowView {
  line: { id: string; name: string } | null;
  stations: Station[];
  items: WorkItem[];
  produced: number;
  rejected: number;
  planned: number;
}

/**
 * Stations are the line's work centres in their sequence; work items are
 * the open work orders at those work centres, placed at their station with
 * their recorded progress (produced / planned).
 */
export function lineFlow(
  line: any | null,
  workCenters: any[],
  workOrders: any[],
  downtime: any[] = [],
): LineFlowView {
  if (!line) return { line: null, stations: [], items: [], produced: 0, rejected: 0, planned: 0 };
  const steps = (Array.isArray(line.workCenters) ? line.workCenters : [])
    .slice()
    .sort((a: any, b: any) => num(a.sequence) - num(b.sequence));
  const stations: Station[] = [];
  const items: WorkItem[] = [];
  let produced = 0;
  let rejected = 0;
  let planned = 0;

  steps.forEach((step: any, index: number) => {
    const wc = workCenters.find((w) => w.id === step.workCenterId);
    const jobs = workOrders.filter((w) => w.workCenterId === step.workCenterId && OPEN_WO.has(w.status));
    const running = jobs.filter((w) => w.status === ACTIVE_WO);
    const down = downtime.some(
      (d) => d.status === 'ongoing' && (d.workCenterId === step.workCenterId || d.machineId === step.workCenterId),
    );
    const done = jobs.reduce((s, w) => s + num(w.producedQuantity), 0);
    stations.push({
      id: String(step.workCenterId),
      name: step.workCenterName ?? wc?.workCenterName ?? step.workCenterCode ?? `Step ${index + 1}`,
      type: index === 0 ? 'input' : index === steps.length - 1 ? 'output' : /qc|quality|inspect/i.test(String(wc?.workCenterType ?? step.workCenterName ?? '')) ? 'quality' : 'process',
      status: stationStatus(wc, running.length > 0, down),
      processTime: num(line.standardCycleTime),
      currentItem: running[0]?.workOrderNumber,
      itemsProcessed: done,
      efficiency: Math.round(num(wc?.efficiency)),
    });
    for (const w of jobs) {
      const plan = num(w.plannedQuantity);
      const made = num(w.producedQuantity);
      produced += made;
      rejected += num(w.rejectedQuantity);
      planned += plan;
      items.push({
        id: String(w.id),
        name: w.workOrderNumber ?? String(w.id),
        status: w.status === ACTIVE_WO ? 'processing' : 'pending',
        currentStation: index,
        progress: plan > 0 ? Math.min(100, (made / plan) * 100) : 0,
        color: w.status === ACTIVE_WO ? 'bg-blue-500' : 'bg-gray-400',
      });
    }
  });

  return { line: { id: line.id, name: line.name ?? line.code ?? line.id }, stations, items, produced, rejected, planned };
}

// ---------------------------------------------------------------------------
// Alerts
// ---------------------------------------------------------------------------

const DOWNTIME_TYPE: Record<string, AlertType> = {
  breakdown: 'machine',
  maintenance: 'maintenance',
  quality_issue: 'quality',
  setup: 'production',
  changeover: 'production',
  material_shortage: 'production',
  operator_unavailable: 'production',
  other: 'production',
};

const HEALTH_SEVERITY: Record<string, AlertSeverity | undefined> = { critical: 'critical', poor: 'high' };

/**
 * Open production alerts: ongoing downtime, equipment whose latest health
 * assessment is poor or critical, unresolved anomalies and in-progress work
 * orders past their planned end. Newest first.
 */
export function productionAlerts(
  input: { downtime?: any[]; health?: any[]; anomalies?: any[]; workOrders?: any[] },
  now = new Date(),
): ProductionAlert[] {
  const alerts: ProductionAlert[] = [];

  for (const d of input.downtime ?? []) {
    if (d.status !== 'ongoing') continue;
    const started = new Date(time(d.startTime) || now.getTime());
    const minutes = Math.max(0, Math.round((now.getTime() - started.getTime()) / 60000));
    alerts.push({
      id: `downtime-${d.id}`,
      title: `${d.downtimeType === 'planned' ? 'Planned' : 'Unplanned'} downtime: ${String(d.category ?? 'other').replace(/_/g, ' ')}`,
      message: `${d.reason ?? 'No reason recorded'} (${d.downtimeNumber ?? ''}, ${minutes} min so far)`,
      severity: d.downtimeType === 'planned' ? 'low' : d.category === 'breakdown' ? 'critical' : 'high',
      type: DOWNTIME_TYPE[d.category] ?? 'production',
      source: d.machineName ?? d.workCenterName ?? 'Production',
      timestamp: started,
      acknowledged: false,
      actionUrl: '/production/downtime',
      actionLabel: 'Open downtime',
    });
  }

  const latest = new Map<string, any>();
  for (const h of input.health ?? []) {
    const key = String(h.equipmentId ?? h.equipmentCode ?? h.id);
    const seen = latest.get(key);
    if (!seen || time(h.assessmentDate) > time(seen.assessmentDate)) latest.set(key, h);
  }
  for (const h of Array.from(latest.values())) {
    const severity = HEALTH_SEVERITY[String(h.healthStatus)];
    if (!severity) continue;
    const failure = Array.isArray(h.predictedFailures) ? h.predictedFailures[0] : null;
    alerts.push({
      id: `health-${h.id}`,
      title: `Equipment health ${h.healthStatus}`,
      message: `${h.equipmentName ?? h.equipmentCode}: score ${num(h.healthScore)}${failure ? `; predicted ${failure.component} ${failure.failureType}` : ''}`,
      severity,
      type: 'maintenance',
      source: h.equipmentName ?? h.equipmentCode ?? 'Equipment',
      timestamp: new Date(time(h.assessmentDate) || now.getTime()),
      acknowledged: false,
      actionUrl: '/production/maintenance',
      actionLabel: 'Maintenance',
    });
  }

  for (const a of input.anomalies ?? []) {
    if (a.status !== 'detected' && a.status !== 'investigating') continue;
    alerts.push({
      id: `anomaly-${a.id}`,
      title: a.title ?? 'Anomaly',
      message: `${a.metricName}: ${num(a.metricValue)}${a.expectedValue != null ? ` (expected ${num(a.expectedValue)})` : ''}${a.status === 'investigating' ? ', under investigation' : ''}`,
      severity: (['critical', 'high', 'medium', 'low'].includes(a.severity) ? a.severity : 'medium') as AlertSeverity,
      type: a.anomalyType === 'threshold' ? 'machine' : 'quality',
      source: a.anomalyNumber ?? 'Anomaly detection',
      timestamp: new Date(time(a.detectedAt) || now.getTime()),
      acknowledged: false,
      actionUrl: '/production/smart-analytics',
      actionLabel: 'Analytics',
    });
  }

  for (const w of input.workOrders ?? []) {
    if (w.status !== ACTIVE_WO) continue;
    const end = time(w.plannedEndDate);
    if (!end || end >= now.getTime()) continue;
    const days = Math.max(1, Math.floor((now.getTime() - end) / 86_400_000));
    alerts.push({
      id: `late-${w.id}`,
      title: 'Work order past planned end',
      message: `${w.workOrderNumber}: ${num(w.producedQuantity)} of ${num(w.plannedQuantity)} made, ${days} day${days === 1 ? '' : 's'} late`,
      severity: days > 7 ? 'high' : 'medium',
      type: 'production',
      source: w.workCenterName ?? w.workOrderNumber ?? 'Work order',
      timestamp: new Date(end),
      acknowledged: false,
      actionUrl: `/production/work-orders/view/${w.id}`,
      actionLabel: 'Open work order',
    });
  }

  return alerts.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
}
