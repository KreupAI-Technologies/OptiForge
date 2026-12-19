/**
 * Capacity flexibility view over stored capacity records
 * (production/resilience/capacity-flexibility). Each resource shows its
 * latest active record; forecasts, flexibility options and bottlenecks are
 * the ones recorded on that record. Nothing here is generated.
 */

export type CapacityStatus = 'underutilized' | 'optimal' | 'strained' | 'overloaded';
export type SurgeLevel = 'moderate' | 'high' | 'critical';
export type ResourceType = 'machine' | 'labor' | 'facility' | 'storage' | 'logistics';
export type FlexibilityType =
  | 'overtime'
  | 'subcontract'
  | 'temporary_staff'
  | 'equipment_rental'
  | 'shift_addition'
  | 'process_optimization';
export type OptionAvailability = 'available' | 'limited' | 'unavailable';

export interface CapacityRecordLike {
  id: string;
  recordDate?: string | Date | null;
  resourceId?: string | null;
  resourceName: string;
  resourceType: string;
  baseCapacity?: number | string | null;
  currentCapacity?: number | string | null;
  currentDemand?: number | string | null;
  utilizationRate?: number | string | null;
  status?: string | null;
  surgeCapacity?: number | string | null;
  flexibilityIndex?: number | string | null;
  demandForecast?: { period: string; forecastedDemand: number; capacityGap: number; confidence: number }[] | null;
  flexibilityOptions?: {
    type: string;
    additionalCapacity: number;
    leadTime: number;
    cost: number;
    availability: string;
    constraints?: string[];
  }[] | null;
  bottlenecks?: { process: string; severity: string; impact: string; resolution: string }[] | null;
  notes?: string | null;
  isActive?: boolean | null;
}

export interface CapacityResource {
  id: string;
  name: string;
  type: ResourceType | string;
  recordDate: Date | null;
  baseCapacity: number;
  currentCapacity: number;
  maxCapacity: number;
  currentDemand: number;
  utilizationRate: number;
  status: CapacityStatus;
  /** 0-100, null when not recorded. */
  flexibilityScore: number | null;
  surgeAvailable: number;
  nextForecast: { period: string; demand: number; gap: number; confidence: number } | null;
  constraints: string[];
  notes: string | null;
}

export interface DemandForecast {
  period: string;
  demand: number;
  capacity: number;
  surgeCapacity: number;
  gap: number;
  resources: number;
}

export interface SurgeIndicator {
  id: string;
  resourceId: string;
  resourceName: string;
  period: string;
  surgeLevel: SurgeLevel;
  gap: number;
  gapPercent: number;
  confidence: number;
  action: string;
  estimatedCost: number | null;
}

export interface FlexibilityOption {
  id: string;
  resourceId: string;
  resourceName: string;
  type: FlexibilityType | string;
  additionalCapacity: number;
  leadTime: number;
  cost: number;
  costPerUnit: number | null;
  availability: OptionAvailability;
  constraints: string[];
}

export interface CapacityBottleneck {
  id: string;
  resourceName: string;
  process: string;
  severity: 'minor' | 'moderate' | 'severe';
  impact: string;
  resolution: string;
}

export interface CapacitySummary {
  resources: number;
  utilization: number;
  statusCounts: Record<CapacityStatus, number>;
  atRisk: number;
  surgeAvailable: number;
  avgFlexibility: number | null;
  lastRecorded: Date | null;
}

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const when = (v: unknown): Date | null => {
  if (!v) return null;
  const d = new Date(v as string);
  return Number.isFinite(d.getTime()) ? d : null;
};
const STATUSES: CapacityStatus[] = ['underutilized', 'optimal', 'strained', 'overloaded'];

/** Same thresholds as the backend service. */
export function capacityStatus(utilization: number): CapacityStatus {
  if (utilization > 100) return 'overloaded';
  if (utilization > 90) return 'strained';
  if (utilization > 70) return 'optimal';
  return 'underutilized';
}

/** Latest active record per resource (by resourceId, else name). */
export function latestRecords(records: CapacityRecordLike[]): CapacityRecordLike[] {
  const latest = new Map<string, CapacityRecordLike>();
  for (const r of records) {
    if (r.isActive === false) continue;
    const key = (r.resourceId || '').trim() || r.resourceName.trim().toLowerCase();
    const prev = latest.get(key);
    const t = when(r.recordDate)?.getTime() ?? 0;
    if (!prev || t > (when(prev.recordDate)?.getTime() ?? 0)) latest.set(key, r);
  }
  return [...latest.values()];
}

export function toCapacityResources(records: CapacityRecordLike[]): CapacityResource[] {
  return latestRecords(records)
    .map((r) => {
      const current = num(r.currentCapacity);
      const demand = num(r.currentDemand);
      const utilization = r.utilizationRate != null ? num(r.utilizationRate) : current > 0 ? (demand / current) * 100 : 0;
      const status = STATUSES.includes(r.status as CapacityStatus)
        ? (r.status as CapacityStatus)
        : capacityStatus(utilization);
      const surge = num(r.surgeCapacity);
      const index = r.flexibilityIndex == null ? null : num(r.flexibilityIndex);
      const f = (r.demandForecast ?? [])[0];
      const constraints = new Set<string>();
      for (const o of r.flexibilityOptions ?? []) for (const c of o.constraints ?? []) if (c) constraints.add(c);
      return {
        id: r.id,
        name: r.resourceName,
        type: r.resourceType,
        recordDate: when(r.recordDate),
        baseCapacity: num(r.baseCapacity),
        currentCapacity: current,
        maxCapacity: current + surge,
        currentDemand: demand,
        utilizationRate: Math.round(utilization * 10) / 10,
        status,
        flexibilityScore: index == null ? null : Math.round(index <= 1 ? index * 100 : index),
        surgeAvailable: surge,
        nextForecast: f
          ? { period: f.period, demand: num(f.forecastedDemand), gap: num(f.capacityGap), confidence: num(f.confidence) }
          : null,
        constraints: [...constraints],
        notes: r.notes ?? null,
      };
    })
    .sort((a, b) => b.utilizationRate - a.utilizationRate);
}

export function capacitySummary(resources: CapacityResource[]): CapacitySummary {
  const statusCounts: Record<CapacityStatus, number> = { underutilized: 0, optimal: 0, strained: 0, overloaded: 0 };
  for (const r of resources) statusCounts[r.status] += 1;
  const capacity = resources.reduce((s, r) => s + r.currentCapacity, 0);
  const demand = resources.reduce((s, r) => s + r.currentDemand, 0);
  const scored = resources.filter((r) => r.flexibilityScore != null);
  const dates = resources.map((r) => r.recordDate?.getTime() ?? 0).filter(Boolean);
  return {
    resources: resources.length,
    utilization: capacity > 0 ? Math.round((demand / capacity) * 1000) / 10 : 0,
    statusCounts,
    atRisk: statusCounts.strained + statusCounts.overloaded,
    surgeAvailable: resources.reduce((s, r) => s + r.surgeAvailable, 0),
    avgFlexibility: scored.length
      ? Math.round(scored.reduce((s, r) => s + (r.flexibilityScore ?? 0), 0) / scored.length)
      : null,
    lastRecorded: dates.length ? new Date(Math.max(...dates)) : null,
  };
}

/** Recorded forecasts summed per period, in the order periods first appear. */
export function forecastSeries(records: CapacityRecordLike[]): DemandForecast[] {
  const byPeriod = new Map<string, DemandForecast>();
  for (const r of latestRecords(records)) {
    const current = num(r.currentCapacity);
    const surge = num(r.surgeCapacity);
    for (const f of r.demandForecast ?? []) {
      if (!f?.period) continue;
      const row = byPeriod.get(f.period) ?? { period: f.period, demand: 0, capacity: 0, surgeCapacity: 0, gap: 0, resources: 0 };
      row.demand += num(f.forecastedDemand);
      row.capacity += current;
      row.surgeCapacity += current + surge;
      row.gap += Math.max(0, num(f.capacityGap));
      row.resources += 1;
      byPeriod.set(f.period, row);
    }
  }
  return [...byPeriod.values()];
}

export function flexibilityOptions(records: CapacityRecordLike[]): FlexibilityOption[] {
  const out: FlexibilityOption[] = [];
  for (const r of latestRecords(records)) {
    (r.flexibilityOptions ?? []).forEach((o, i) => {
      const extra = num(o.additionalCapacity);
      const availability = (['available', 'limited', 'unavailable'].includes(o.availability)
        ? o.availability
        : 'unavailable') as OptionAvailability;
      out.push({
        id: `${r.id}:${i}`,
        resourceId: r.id,
        resourceName: r.resourceName,
        type: o.type,
        additionalCapacity: extra,
        leadTime: num(o.leadTime),
        cost: num(o.cost),
        costPerUnit: extra > 0 ? num(o.cost) / extra : null,
        availability,
        constraints: o.constraints ?? [],
      });
    });
  }
  return out.sort((a, b) => (a.costPerUnit ?? Infinity) - (b.costPerUnit ?? Infinity));
}

export function surgeLevel(gapPercent: number): SurgeLevel {
  if (gapPercent >= 25) return 'critical';
  if (gapPercent >= 10) return 'high';
  return 'moderate';
}

/** Forecast periods where recorded demand exceeds the resource's capacity. */
export function surgeIndicators(records: CapacityRecordLike[]): SurgeIndicator[] {
  const options = flexibilityOptions(records);
  const out: SurgeIndicator[] = [];
  for (const r of latestRecords(records)) {
    const current = num(r.currentCapacity);
    for (const f of r.demandForecast ?? []) {
      const gap = num(f.capacityGap);
      if (gap <= 0) continue;
      const gapPercent = current > 0 ? Math.round((gap / current) * 1000) / 10 : 100;
      const usable = options.filter(
        (o) => o.resourceId === r.id && o.availability !== 'unavailable' && o.additionalCapacity > 0,
      );
      const covering = usable.find((o) => o.additionalCapacity >= gap);
      const pick = covering ?? usable[0];
      out.push({
        id: `${r.id}:${f.period}`,
        resourceId: r.id,
        resourceName: r.resourceName,
        period: f.period,
        surgeLevel: surgeLevel(gapPercent),
        gap,
        gapPercent,
        confidence: num(f.confidence),
        action: pick
          ? `${pick.type.replace(/_/g, ' ')} (+${pick.additionalCapacity}${covering ? '' : ', partial'}, ${pick.leadTime}d lead time)`
          : 'No flexibility option recorded',
        estimatedCost: pick ? pick.cost : null,
      });
    }
  }
  const order: Record<SurgeLevel, number> = { critical: 0, high: 1, moderate: 2 };
  return out.sort((a, b) => order[a.surgeLevel] - order[b.surgeLevel] || b.gap - a.gap);
}

export function capacityBottlenecks(records: CapacityRecordLike[]): CapacityBottleneck[] {
  const order = { severe: 0, moderate: 1, minor: 2 } as const;
  const out: CapacityBottleneck[] = [];
  for (const r of latestRecords(records)) {
    (r.bottlenecks ?? []).forEach((b, i) => {
      const severity = (['minor', 'moderate', 'severe'].includes(b.severity) ? b.severity : 'minor') as CapacityBottleneck['severity'];
      out.push({ id: `${r.id}:${i}`, resourceName: r.resourceName, process: b.process, severity, impact: b.impact, resolution: b.resolution });
    });
  }
  return out.sort((a, b) => order[a.severity] - order[b.severity]);
}
