/**
 * Maps raw NestJS production entities onto the view models of the
 * industry4 visual components, so those components show real records
 * instead of their built-in simulations. GAP-23.
 */
import type { FloorMachine, FloorZone, MachineStatus as FloorStatus } from '@/components/industry4/FactoryFloor3D';
import type { Equipment, HealthStatus, MaintenancePrediction } from '@/components/industry4/EquipmentHealthCards';
import type { TrackedAsset, AssetType as TrackType, AssetStatus as TrackStatus } from '@/components/industry4/AssetTrackingMap';
import type { Machine, MachineStatus } from '@/components/industry4/MachineStatusGrid';
import type { MLPrediction, InsightCategory } from '@/components/industry4/AIInsightsPanel';
import type { Anomaly, AnomalySeverity, MetricType } from '@/components/industry4/AnomalyDetection';
import type { Recommendation, RecommendationType } from '@/components/industry4/SmartRecommendations';
import type { Vendor, RiskLevel } from '@/components/industry4/VendorRiskHeatmap';
import type { ReorderSuggestion, InventoryMetrics, ReorderUrgency } from '@/components/industry4/InventoryOptimization';
import type {
  ActiveUser,
  ActivityType as CollabActivity,
  CollaborationData,
  ResourceType as CollabResource,
  UserStatus,
} from '@/components/industry4/RealTimeCollaborationPanel';
import type { ChatChannel, ChatMessage, ChannelType as ChatChannelType, TeamChatData } from '@/components/industry4/TeamChatIntegration';
import type {
  ShiftHandoff as HandoffView,
  ItemCategory as HandoffCategory,
  ItemPriority as HandoffPriority,
  ShiftType as HandoffShift,
} from '@/components/industry4/HandoffChecklists';
import type { Project, Milestone, MilestoneStatus, MilestoneType } from '@/components/industry4/CrossFunctionalTimeline';
import type { CustomerOrder, ProjectPhase, CustomerUpdate, CustomerDocument, ApprovalStatus } from '@/components/industry4/CustomerPortal';
import type { SupplyChainRiskData, SourceType, StockStatus, RiskAlert } from '@/components/industry4/SupplyChainRiskDashboard';
import type { Scenario, DisruptionType, ImpactSeverity, ScenarioStatus } from '@/components/industry4/ScenarioPlanningTool';
import type {
  BusinessContinuityData,
  CriticalProcess,
  HealthStatus as BcHealth,
  ContinuityMetric,
  IncidentHistory,
  ProcessCategory,
  RecoveryPlan,
} from '@/components/industry4/BusinessContinuityStatus';
import type {
  SustainabilityKPI,
  KPICategory,
  KPIStatus,
  ESGScore,
  PeriodData,
  SustainabilityInitiative,
  SustainabilityCertification,
} from '@/components/industry4/SustainabilityScorecard';


const num = (v: unknown, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
const date = (v: unknown, fallback = new Date()) => {
  if (!v) return fallback;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? fallback : d;
};
const ZONE_COLOURS = ['blue', 'purple', 'green', 'yellow', 'orange'];

function machineStatus(status: unknown, health?: number): FloorStatus & MachineStatus {
  const s = String(status ?? '').toLowerCase();
  if (s.includes('maint')) return 'maintenance';
  if (s.includes('break') || s.includes('down') || s.includes('error')) return 'error';
  if (s.includes('inactive') || s.includes('offline')) return 'offline';
  if (health != null && health < 50) return 'warning';
  if (s.includes('idle') || s.includes('available')) return 'idle';
  return 'running';
}

/** Work centres laid out on the floor plan, one zone per department. */
export function toFloor(
  workCenters: any[],
  workOrders: any[],
  health: any[],
): { machines: FloorMachine[]; zones: FloorZone[] } {
  const groups = new Map<string, any[]>();
  for (const wc of workCenters) {
    const key = wc.department || wc.area || wc.workCenterType || 'Production';
    groups.set(key, [...(groups.get(key) ?? []), wc]);
  }
  const keys = Array.from(groups.keys());
  const cols = Math.max(1, Math.ceil(Math.sqrt(keys.length)));
  const rows = Math.max(1, Math.ceil(keys.length / cols));
  const zoneW = 90 / cols;
  const zoneH = 90 / rows;
  const zones: FloorZone[] = [];
  const machines: FloorMachine[] = [];
  keys.forEach((key, zi) => {
    const zx = 5 + (zi % cols) * zoneW;
    const zy = 5 + Math.floor(zi / cols) * zoneH;
    zones.push({ id: `zone-${zi}`, name: key, type: 'production', x: zx, y: zy, width: zoneW - 2, height: zoneH - 2, color: ZONE_COLOURS[zi % ZONE_COLOURS.length] });
    const list = groups.get(key)!;
    const per = Math.max(1, Math.ceil(Math.sqrt(list.length)));
    const cellW = (zoneW - 4) / per;
    const cellH = (zoneH - 6) / Math.max(1, Math.ceil(list.length / per));
    list.forEach((wc, i) => {
      const h = health.find((x) => x.workCenterId === wc.id || x.equipmentCode === wc.workCenterCode);
      const job = workOrders.find((w) => w.workCenterId === wc.id && w.status === 'In Progress');
      machines.push({
        id: wc.id,
        name: wc.workCenterName ?? wc.workCenterCode,
        type: wc.workCenterType ?? 'Work centre',
        x: zx + 1 + (i % per) * cellW,
        y: zy + 4 + Math.floor(i / per) * cellH,
        width: Math.max(4, cellW * 0.8),
        height: Math.max(4, cellH * 0.8),
        rotation: 0,
        status: machineStatus(wc.status, h ? num(h.healthScore) : undefined),
        efficiency: num(wc.efficiency ?? wc.capacityUtilizationPercentage),
        currentJob: job?.workOrderNumber,
        operator: undefined,
      });
    });
  });
  return { machines, zones };
}

const HEALTH: Record<string, HealthStatus> = { excellent: 'excellent', good: 'good', fair: 'fair', poor: 'poor', critical: 'critical' };
function healthStatus(raw: unknown, score: number): HealthStatus {
  const s = HEALTH[String(raw ?? '').toLowerCase()];
  if (s) return s;
  return score >= 90 ? 'excellent' : score >= 75 ? 'good' : score >= 60 ? 'fair' : score >= 40 ? 'poor' : 'critical';
}

/** Latest equipment-health assessment per equipment. */
export function toEquipment(records: any[]): Equipment[] {
  const latest = new Map<string, any>();
  for (const r of records) {
    const key = r.equipmentId ?? r.equipmentCode ?? r.id;
    const prev = latest.get(key);
    if (!prev || date(r.assessmentDate) > date(prev.assessmentDate)) latest.set(key, r);
  }
  return Array.from(latest.values()).map((r) => {
    const score = num(r.healthScore);
    const predictions: MaintenancePrediction[] = asList(r.predictedFailures).map((p: any) => ({
      component: p.component,
      predictedFailure: new Date(Date.now() + num(p.estimatedTimeToFailure) * 3_600_000),
      confidence: Math.round(num(p.probability) * (num(p.probability) <= 1 ? 100 : 1)),
      recommendation: p.recommendedAction ?? '',
      severity: (['low', 'medium', 'high', 'critical'].includes(p.impact) ? p.impact : 'medium') as MaintenancePrediction['severity'],
    }));
    return {
      id: r.equipmentId ?? r.id,
      name: r.equipmentName ?? r.equipmentCode,
      type: r.equipmentType ?? '',
      location: r.workCenterId ?? r.productionLineId ?? '—',
      healthScore: score,
      status: healthStatus(r.healthStatus, score),
      metrics: asList(r.sensorReadings).slice(0, 4).map((s: any) => ({
        name: s.sensorName,
        value: num(s.value),
        unit: s.unit ?? '',
        min: num(s.threshold?.min),
        max: num(s.threshold?.max, 100),
        optimal: { min: num(s.threshold?.min), max: num(s.threshold?.max, 100) },
        trend: s.trend === 'increasing' ? 'up' : s.trend === 'decreasing' ? 'down' : 'stable',
        icon: () => null,
      })),
      predictions,
      lastMaintenance: new Date(Date.now() - num(r.hoursSinceMaintenance) * 3_600_000),
      nextScheduledMaintenance: date(r.nextMaintenanceDue),
      totalRuntime: num(r.totalOperatingHours),
      meanTimeBetweenFailures: num(r.mtbfHours),
      reliabilityScore: score,
    } as Equipment;
  });
}

const TRACK_STATUS: Record<string, TrackStatus> = {
  transit: 'in-transit',
  in_use: 'processing',
  idle: 'stationary',
  storage: 'stationary',
  maintenance: 'staging',
  retired: 'shipped',
};

export function toTrackedAssets(trackers: any[]): TrackedAsset[] {
  return trackers.map((t) => {
    const loc = t.currentLocation ?? {};
    const coords = loc.coordinates && loc.coordinates.x != null && loc.coordinates.y != null
      ? { x: num(loc.coordinates.x), y: num(loc.coordinates.y) }
      : undefined;
    const method = t.rfidTag ? 'rfid' : t.barcode ? 'barcode' : 'manual';
    return {
      id: t.id,
      name: t.assetName ?? t.assetCode,
      type: (t.assetType === 'container' ? 'container' : 'equipment') as TrackType,
      trackingId: t.rfidTag ?? t.barcode ?? t.assetCode,
      trackingMethod: method,
      status: TRACK_STATUS[t.status] ?? 'stationary',
      // x/y are placed by AssetTrackingMap from the zone.
      location: { zone: loc.zone || 'Unassigned', x: 0, y: 0, coordinates: coords },
      lastUpdate: date(loc.lastUpdated ?? t.updatedAt),
      workOrder: t.currentWorkOrder ?? undefined,
      history: asList(t.locationHistory).slice(-10).map((h: any) => ({ zone: h.location, x: 0, y: 0, timestamp: date(h.timestamp) })),
    };
  });
}

/** Work centres as live machines for the monitoring grid. */
export function toMachines(workCenters: any[], workOrders: any[], health: any[]): Machine[] {
  return workCenters.map((wc) => {
    const h = health
      .filter((x) => x.workCenterId === wc.id || x.equipmentCode === wc.workCenterCode)
      .sort((x, y) => date(y.assessmentDate, new Date(0)).getTime() - date(x.assessmentDate, new Date(0)).getTime())[0];
    const jobs = workOrders.filter((w) => w.workCenterId === wc.id);
    const running = jobs.filter((w) => w.status === 'In Progress');
    const alerts: string[] = [];
    if (h && num(h.healthScore) < 60) alerts.push(`Health score ${num(h.healthScore)}`);
    const power = (Array.isArray(h?.sensorReadings) ? h.sensorReadings : []).find((r: any) =>
      /kw|power/i.test(`${r?.unit ?? ''} ${r?.sensorName ?? ''}`),
    );
    if (wc.nextMaintenanceDate && date(wc.nextMaintenanceDate).getTime() < Date.now()) alerts.push('Maintenance overdue');
    for (const p of h?.predictedFailures ?? []) alerts.push(`${p.component}: ${p.failureType}`);
    return {
      id: wc.id,
      name: wc.workCenterName ?? wc.workCenterCode,
      type: wc.workCenterType ?? '',
      status: running.length ? 'running' : machineStatus(wc.status, h ? num(h.healthScore) : undefined),
      efficiency: num(wc.efficiency ?? wc.capacityUtilizationPercentage),
      temperature: h?.thermalAnalysis?.currentTemperature != null ? num(h.thermalAnalysis.currentTemperature) : null,
      powerConsumption: power != null ? num(power.value) : null,
      cycleTime: null,
      partsProduced: running.reduce((s, w) => s + num(w.producedQuantity), 0),
      targetParts: running.reduce((s, w) => s + num(w.plannedQuantity), 0),
      lastMaintenance: wc.lastMaintenanceDate ? date(wc.lastMaintenanceDate) : null,
      nextMaintenance: wc.nextMaintenanceDate ? date(wc.nextMaintenanceDate) : h?.nextMaintenanceDue ? date(h.nextMaintenanceDue) : null,
      alerts,
      operator: (Array.isArray(wc.assignedOperators) ? wc.assignedOperators : [])
        .map((o: any) => o?.operatorName)
        .filter(Boolean)
        .join(', ') || undefined,
    };
  });
}

const CATEGORY: Record<string, InsightCategory> = {
  quality: 'quality',
  maintenance: 'maintenance',
  efficiency: 'efficiency',
  capacity: 'demand',
  cost: 'inventory',
  safety: 'quality',
};

/** A JSON column as a list: arrays as they are, a single object as one entry, anything else as none. */
function asList(v: unknown): any[] {
  if (Array.isArray(v)) return v;
  return v && typeof v === 'object' ? [v] : [];
}

export function toInsights(rows: any[]): MLPrediction[] {
  return rows
    .filter((r) => r.insightType !== 'recommendation' && r.status !== 'dismissed')
    .map((r) => {
      // AIInsight.predictedImpact is one object (or null); older rows may hold a list.
      const impacts = asList(r.predictedImpact);
      return {
        id: r.id,
        category: CATEGORY[r.category] ?? 'efficiency',
        title: r.title,
        description: r.description,
        prediction: impacts.map((p: any) => `${p.metric}: ${p.currentValue} → ${p.predictedValue} (${p.timeframe})`).join('. ') || r.description,
        confidence: Math.round(num(r.confidenceScore)),
        impact: asList(r.recommendedActions)[0]?.expectedBenefit ?? '',
        priority: (r.priority === 'critical' ? 'high' : r.priority) as MLPrediction['priority'],
        trend: r.analysis?.trendDirection === 'increasing' ? 'up' : r.analysis?.trendDirection === 'decreasing' ? 'down' : 'stable',
        timeframe: impacts[0]?.timeframe ?? '',
        metrics: impacts.slice(0, 2).map((p: any) => ({ label: p.metric, current: num(p.currentValue), predicted: num(p.predictedValue), unit: '' })),
        actions: asList(r.recommendedActions).map((a: any) => a.action),
        modelAccuracy: Math.round(num(r.confidenceScore)),
        lastUpdated: date(r.generatedAt ?? r.updatedAt),
      };
    });
}

export function toRecommendations(rows: any[]): Recommendation[] {
  const TYPE: Record<string, RecommendationType> = { maintenance: 'maintenance', quality: 'quality', efficiency: 'efficiency', cost: 'cost', capacity: 'scheduling', safety: 'quality' };
  const STATUS: Record<string, Recommendation['status']> = { new: 'pending', acknowledged: 'accepted', acted_upon: 'implemented', dismissed: 'rejected', expired: 'rejected' };
  return rows
    .filter((r) => r.insightType === 'recommendation')
    .map((r) => {
      const first = asList(r.recommendedActions)[0];
      return {
        id: r.id,
        type: TYPE[r.category] ?? 'efficiency',
        title: r.title,
        description: r.description,
        rationale: asList(r.analysis?.factors).map((f: any) => f.factor).join(', ') || r.description,
        impact: (r.priority === 'critical' ? 'high' : r.priority === 'high' ? 'high' : r.priority === 'medium' ? 'medium' : 'low') as Recommendation['impact'],
        status: STATUS[r.status] ?? 'pending',
        estimatedSavings: first?.estimatedCost != null ? undefined : undefined,
        timeToImplement: first?.implementationTime ?? '',
        confidence: Math.round(num(r.confidenceScore)),
        affectedItems: asList(r.relatedEntities).map((e: any) => e.entityName),
        actions: asList(r.recommendedActions).length
          ? asList(r.recommendedActions).map((a, i) => ({ label: a.action, primary: i === 0 }))
          : [{ label: 'Accept', primary: true }],
        generatedAt: date(r.generatedAt),
        expiresAt: r.expiresAt ? date(r.expiresAt) : undefined, currency: r.currency,
      };
    });
}

export function toAnomalies(rows: any[]): Anomaly[] {
  const SEV: Record<string, AnomalySeverity> = { critical: 'critical', high: 'critical', medium: 'warning', low: 'info' };
  const metric = (name: string): MetricType => {
    const n = name.toLowerCase();
    if (n.includes('temp')) return 'temperature';
    if (n.includes('vib')) return 'vibration';
    if (n.includes('power') || n.includes('energy')) return 'power';
    if (n.includes('press')) return 'pressure';
    if (n.includes('throughput') || n.includes('output')) return 'throughput';
    return 'quality';
  };
  return rows
    .filter((r) => r.status !== 'false_positive')
    .map((r) => {
      const value = num(r.metricValue);
      const expected = num(r.expectedValue, value);
      return {
        id: r.id,
        metricType: metric(String(r.metricName ?? '')),
        anomalyType: r.anomalyType === 'threshold' ? 'threshold' : r.anomalyType === 'pattern' ? 'pattern' : value >= expected ? 'spike' : 'drop',
        severity: SEV[r.severity] ?? 'warning',
        source: r.context?.equipmentName ?? r.context?.workCenterName ?? r.title,
        value,
        expectedValue: expected,
        deviation: value - expected,
        deviationPercent: num(r.deviationPercentage),
        unit: '',
        timestamp: date(r.detectedAt),
        description: r.description,
        acknowledged: r.status !== 'detected',
        autoResolved: r.status === 'resolved',
        historicalData: asList(r.historicalData).map((h: any) => ({ time: String(h.timestamp ?? ''), value: num(h.value), expected: num(h.expected ?? expected) })),
      };
    });
}

const RISK_ORDER: RiskLevel[] = ['low', 'medium', 'high', 'critical'];

/** One vendor row per supplier named in the supply-chain risk register. */
export function toVendors(risks: any[]): Vendor[] {
  const groups = new Map<string, any[]>();
  for (const r of risks) {
    if (!r.supplierName) continue;
    groups.set(r.supplierName, [...(groups.get(r.supplierName) ?? []), r]);
  }
  return Array.from(groups.entries()).map(([name, list]) => {
    const worst = list.reduce((w, r) => (RISK_ORDER.indexOf(r.riskLevel) > RISK_ORDER.indexOf(w) ? r.riskLevel : w), 'low' as RiskLevel);
    const score = Math.round(Math.max(...list.map((r) => num(r.overallRiskScore))));
    const cat = (c: string) => list.filter((r) => r.category === c);
    const catScore = (c: string) => (cat(c).length ? Math.max(...cat(c).map((r) => num(r.overallRiskScore))) : 0);
    return {
      id: list[0].supplierId ?? name,
      name,
      country: '—',
      tier: list.some((r) => r.sourceType === 'single') ? 'strategic' : 'approved',
      overallRisk: worst,
      riskScore: score,
      riskScores: [
        { category: 'delivery', score: catScore('supply'), trend: 'stable', factors: cat('supply').map((r) => r.riskName) },
        { category: 'financial', score: catScore('financial'), trend: 'stable', factors: cat('financial').map((r) => r.riskName) },
        { category: 'capacity', score: catScore('operational'), trend: 'stable', factors: cat('operational').map((r) => r.riskName) },
        { category: 'compliance', score: catScore('geopolitical'), trend: 'stable', factors: cat('geopolitical').map((r) => r.riskName) },
        { category: 'quality', score: catScore('environmental'), trend: 'stable', factors: cat('environmental').map((r) => r.riskName) },
      ],
      deliveryPerformance: Math.max(0, 100 - catScore('supply')),
      qualityScore: Math.max(0, 100 - catScore('environmental')),
      financialHealth: Math.max(0, 100 - catScore('financial')),
      complianceScore: Math.max(0, 100 - catScore('geopolitical')),
      capacityUtilization: Math.max(0, 100 - catScore('operational')),
      activeOrders: list.filter((r) => r.status === 'open').length,
      totalSpend: 0,
      lastAudit: list.map((r) => String(r.reviewDate ?? '')).sort().pop()?.slice(0, 10) ?? '—',
      certifications: [],
      alerts: list.filter((r) => r.status === 'open' || r.status === 'monitoring').map((r) => r.riskName),
    };
  });
}

/** Low / critical stock items named in the risk register become reorder suggestions. */
export function toReorderSuggestions(risks: any[]): { suggestions: ReorderSuggestion[]; metrics: InventoryMetrics } {
  const suggestions: ReorderSuggestion[] = [];
  for (const r of risks) {
    // Items whose reorder was already approved (requisitioned) or dismissed on the risk.
    const settled = new Set(
      (Array.isArray(r.mitigationActions) ? r.mitigationActions : [])
        .map((a: any) => a?.reorderItemId)
        .filter(Boolean),
    );
    for (const item of r.affectedItems ?? []) {
      if (!['low', 'critical', 'stockout'].includes(item.stockStatus)) continue;
      if (settled.has(item.itemId)) continue;
      const urgency: ReorderUrgency = item.stockStatus === 'stockout' ? 'critical' : item.stockStatus === 'critical' ? 'high' : 'medium';
      const qty = Math.max(1, num(item.reorderPoint) + num(item.bufferStock));
      suggestions.push({
        id: `${r.id}:${item.itemId}`,
        itemId: item.itemId,
        itemName: item.itemName,
        category: r.category,
        currentStock: 0,
        reorderPoint: num(item.reorderPoint),
        safetyStock: num(item.bufferStock),
        eoq: qty,
        suggestedQuantity: qty,
        suggestedDate: new Date().toISOString().slice(0, 10),
        urgency,
        status: item.stockStatus,
        leadTimeDays: num(asList(r.alternateSuppliers)[0]?.leadTime),
        unitCost: 0,
        demandForecast: [],
        costImpact: { holdingCost: 0, stockoutCost: 0, orderingCost: 0, totalCost: 0, potentialSavings: 0 },
        aiRationale: `${r.riskName}: ${num(item.daysOfSupply)} days of supply left.`,
        confidence: 'medium',
        daysToStockout: num(item.daysOfSupply),
        preferredVendor: r.supplierName ?? '',
        alternativeVendors: asList(r.alternateSuppliers).map((a: any) => a.supplierName), currency: item.currency,
      } as ReorderSuggestion);
    }
  }
  const metrics: InventoryMetrics = {
    totalValue: 0,
    turnoverRate: 0,
    fillRate: 0,
    stockoutRate: suggestions.length ? (suggestions.filter((s) => s.status === 'stockout').length / suggestions.length) * 100 : 0,
    excessValue: 0,
    potentialSavings: 0,
  };
  return { suggestions, metrics };
}

// ===========================================================================
// Collaboration, resilience, sustainability and human-centric pages
// ===========================================================================

const optDate = (v: unknown): Date | null => {
  if (!v) return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d;
};
const optNum = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const x = Number(v);
  return Number.isFinite(x) ? x : null;
};
export const initials = (name?: string | null) =>
  (name ?? '?')
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || '?';

// --- Team activity ---------------------------------------------------------

const ACTIVITY_KIND: Record<string, CollabActivity> = {
  status_changed: 'editing',
  document_uploaded: 'editing',
  task_completed: 'editing',
  comment_added: 'commenting',
  issue_reported: 'commenting',
  approval_given: 'approving',
};
const RESOURCE_KIND: Record<string, CollabResource> = {
  work_order: 'work_order',
  project: 'project',
  document: 'document',
};

/** Presence (active in the last 15 min = online, last hour = away), resources and the feed. */
export function toCollaboration(activities: any[], now = Date.now()): CollaborationData {
  const rows = [...activities].sort((a, b) => date(b.activityAt ?? b.createdAt).getTime() - date(a.activityAt ?? a.createdAt).getTime());
  const users = new Map<string, ActiveUser>();
  for (const a of rows) {
    if (!a.userId || users.has(a.userId)) continue;
    const at = date(a.activityAt ?? a.createdAt);
    const ageMin = (now - at.getTime()) / 60000;
    const status: UserStatus =
      a.activityType === 'logout' ? 'offline' : ageMin <= 15 ? ((a.userStatus as UserStatus) || 'online') : ageMin <= 60 ? 'away' : 'offline';
    users.set(a.userId, {
      id: a.userId,
      name: a.userName ?? a.userId,
      avatar: a.userAvatar && a.userAvatar.length <= 3 ? a.userAvatar : initials(a.userName),
      role: a.teamName ?? '',
      department: a.departmentName ?? 'General',
      status,
      lastActive: at,
      currentActivity:
        ageMin <= 15 && a.resourceName
          ? {
              type: ACTIVITY_KIND[a.activityType] ?? 'viewing',
              resourceType: RESOURCE_KIND[a.resourceType] ?? 'document',
              resourceId: a.resourceId ?? '',
              resourceName: a.resourceName,
              startedAt: at,
            }
          : null,
    });
  }

  const resources = new Map<string, any[]>();
  for (const a of rows) {
    if (!a.resourceId) continue;
    resources.set(a.resourceId, [...(resources.get(a.resourceId) ?? []), a]);
  }
  const resourceList = Array.from(resources.entries()).slice(0, 20).map(([resourceId, acts]) => {
    const latest = acts[0];
    const editorIds = new Set(acts.filter((x) => ACTIVITY_KIND[x.activityType] === 'editing').map((x) => x.userId));
    const viewerIds = new Set(acts.map((x) => x.userId).filter((id) => !editorIds.has(id)));
    return {
      resourceId,
      resourceName: latest.resourceName ?? resourceId,
      resourceType: RESOURCE_KIND[latest.resourceType] ?? 'document',
      editors: Array.from(editorIds).map((id) => users.get(id)).filter(Boolean) as ActiveUser[],
      viewers: Array.from(viewerIds).map((id) => users.get(id)).filter(Boolean) as ActiveUser[],
      lastModified: date(latest.activityAt ?? latest.createdAt),
      modifiedBy: latest.userName ?? '',
    };
  });

  return {
    users: Array.from(users.values()),
    resources: resourceList,
    recent: rows.slice(0, 30).map((a) => ({
      id: a.id,
      userId: a.userId,
      userName: a.userName ?? '',
      userAvatar: initials(a.userName),
      action: String(a.activityType ?? 'updated').replace(/_/g, ' '),
      resourceType: RESOURCE_KIND[a.resourceType] ?? 'document',
      resourceId: a.resourceId ?? undefined,
      resourceName: a.resourceName ?? '',
      timestamp: date(a.activityAt ?? a.createdAt),
      details: a.activityDescription ?? undefined,
    })),
  };
}

// --- Team chat -------------------------------------------------------------

export const DEFAULT_CHANNEL = { id: 'production-floor', name: 'Production Floor', type: 'department' as const };

const CHAT_TYPE: Record<string, ChatChannelType> = {
  direct: 'direct',
  project: 'project',
  broadcast: 'announcement',
};

export function toChatMessage(m: any, all: any[], meId: string): ChatMessage {
  const reactions = new Map<string, string[]>();
  for (const r of m.reactions ?? []) reactions.set(r.emoji, [...(reactions.get(r.emoji) ?? []), r.userId]);
  const parent = m.replyToId ? all.find((x) => x.id === m.replyToId) : null;
  const readByMe = m.senderId === meId || asList(m.readBy).some((r: any) => r.userId === meId);
  return {
    id: m.id,
    channelId: m.channelId,
    senderId: m.senderId,
    senderName: m.senderName ?? m.senderId,
    senderAvatar: m.senderAvatar && m.senderAvatar.length <= 3 ? m.senderAvatar : initials(m.senderName),
    content: m.isDeleted ? '(deleted)' : m.content ?? '',
    type: m.messageType === 'alert' || m.messageType === 'system' ? 'system' : asList(m.mentions).length ? 'mention' : m.messageType === 'file' || m.messageType === 'image' ? m.messageType : 'text',
    status: readByMe ? 'read' : 'delivered',
    timestamp: date(m.createdAt),
    attachments: asList(m.attachments).map((a: any) => ({
      id: a.id,
      name: a.name,
      type: /image/.test(a.type) ? 'image' : 'document',
      size: num(a.size),
      url: a.url,
    })),
    mentions: asList(m.mentions).map((x: any) => x.userId),
    reactions: Array.from(reactions.entries()).map(([emoji, users]) => ({ emoji, count: users.length, users })),
    isEdited: !!m.isEdited,
    isPinned: !!m.isPinned,
    replyTo: parent
      ? { messageId: parent.id, senderName: parent.senderName ?? '', preview: String(parent.content ?? '').slice(0, 80) }
      : undefined,
  };
}

/** Channels are derived from the messages; the production floor channel always exists. */
export function toTeamChat(rows: any[], meId: string): TeamChatData {
  const sorted = [...rows].filter((m) => !m.isDeleted).sort((a, b) => date(a.createdAt).getTime() - date(b.createdAt).getTime());
  const messages = sorted.map((m) => toChatMessage(m, sorted, meId));
  const byChannel = new Map<string, any[]>();
  for (const m of sorted) byChannel.set(m.channelId, [...(byChannel.get(m.channelId) ?? []), m]);
  if (!byChannel.has(DEFAULT_CHANNEL.id)) byChannel.set(DEFAULT_CHANNEL.id, []);
  const channels: ChatChannel[] = Array.from(byChannel.entries()).map(([id, list]) => {
    const first = list[0];
    const last = list.length ? messages.find((x) => x.id === list[list.length - 1].id) : undefined;
    const senders = new Map<string, any>();
    for (const m of list) senders.set(m.senderId, m);
    return {
      id,
      name: first?.channelName ?? (id === DEFAULT_CHANNEL.id ? DEFAULT_CHANNEL.name : id),
      type: first ? CHAT_TYPE[first.channelType] ?? 'team' : 'team',
      participants: Array.from(senders.values()).map((m) => ({
        id: m.senderId,
        name: m.senderName ?? m.senderId,
        avatar: initials(m.senderName),
        role: '',
        isOnline: false,
      })),
      unreadCount: messages.filter((x) => x.channelId === id && x.status !== 'read').length,
      lastMessage: last,
      isPinned: list.some((m) => m.isPinned),
      isMuted: false,
    };
  });
  channels.sort((a, b) => (b.lastMessage?.timestamp.getTime() ?? 0) - (a.lastMessage?.timestamp.getTime() ?? 0));
  return { channels, messages };
}

// --- Shift handoffs --------------------------------------------------------

const HANDOFF_CATEGORY: Record<string, HandoffCategory> = {
  safety: 'safety',
  quality: 'quality',
  production: 'production',
  maintenance: 'maintenance',
  inventory: 'inventory',
  general: 'general',
};
const HANDOFF_PRIORITY: Record<string, HandoffPriority> = { critical: 'critical', high: 'high', medium: 'normal', low: 'low' };
const HANDOFF_ORDER: Record<string, number> = { in_progress: 0, pending: 1, completed: 2, acknowledged: 3 };

export function toHandoffs(rows: any[]): HandoffView[] {
  return rows
    .map((h): HandoffView => {
      const ps = h.productionStatus;
      return {
        id: h.id,
        date: date(h.handoffDate ?? h.createdAt),
        outgoingShift: (['morning', 'afternoon', 'night'].includes(h.outgoingShiftType) ? h.outgoingShiftType : 'custom') as HandoffShift,
        incomingShift: (['morning', 'afternoon', 'night'].includes(h.incomingShiftType) ? h.incomingShiftType : 'custom') as HandoffShift,
        outgoingOperator: { id: h.outgoingUserId ?? '', name: h.outgoingUserName ?? 'Unknown', avatar: initials(h.outgoingUserName) },
        incomingOperator: h.incomingUserName
          ? { id: h.incomingUserId ?? '', name: h.incomingUserName, avatar: initials(h.incomingUserName) }
          : undefined,
        status: h.status,
        checklist: asList(h.checklistItems).map((i: any) => ({
          id: i.id,
          category: HANDOFF_CATEGORY[i.category] ?? 'general',
          description: i.item,
          priority: HANDOFF_PRIORITY[i.priority] ?? 'normal',
          isCompleted: !!i.isCompleted,
          completedBy: i.completedBy || undefined,
          completedAt: optDate(i.completedAt) ?? undefined,
          notes: i.notes || undefined,
        })),
        activeIssues: asList(h.activeIssues).map((i: any) => ({
          id: i.id,
          title: i.issue,
          description: i.resolution ? `Resolution: ${i.resolution}` : '',
          severity: i.severity === 'critical' ? 'critical' : i.severity === 'high' ? 'major' : 'minor',
          area: h.workstationName ?? h.productionLineName ?? '',
          reportedBy: h.outgoingUserName ?? '',
          reportedAt: date(i.reportedAt),
          status: i.status,
          assignedTo: i.assignedTo || undefined,
        })),
        productionStatus: ps
          ? {
              ordersCompleted: num(ps.ordersCompleted),
              ordersInProgress: num(ps.ordersInProgress),
              ordersPending: num(ps.ordersPending),
              unitsProduced: num(ps.unitsProduced),
              defectsFound: num(ps.defectsFound),
              machines: asList(ps.machineStatus).map((m: any) => ({ id: m.machineId, name: m.machineName, status: String(m.status ?? '') })),
            }
          : null,
        generalNotes: h.generalNotes ?? '',
        area: h.productionLineName ?? h.workstationName ?? undefined,
        startedAt: optDate(h.handoffStartedAt) ?? undefined,
        completedAt: optDate(h.handoffCompletedAt) ?? undefined,
        acknowledgedAt: optDate(h.acknowledgedAt) ?? undefined,
      };
    })
    .sort((a, b) => (HANDOFF_ORDER[a.status] ?? 9) - (HANDOFF_ORDER[b.status] ?? 9) || b.date.getTime() - a.date.getTime());
}

// --- Customer portal and cross-functional timeline -------------------------

const PHASE_TYPE: Record<string, MilestoneType> = {
  design: 'engineering',
  procurement: 'procurement',
  production: 'production',
  quality: 'quality',
  shipping: 'shipping',
  installation: 'delivery',
  completed: 'delivery',
};
const MILESTONE_STATUS: Record<string, MilestoneStatus> = {
  pending: 'upcoming',
  in_progress: 'in_progress',
  completed: 'completed',
  delayed: 'delayed',
};
export const MILESTONE_STATUS_BACK: Record<MilestoneStatus, string> = {
  upcoming: 'pending',
  in_progress: 'in_progress',
  completed: 'completed',
  delayed: 'delayed',
  at_risk: 'delayed',
};

export function toProjects(portals: any[]): Project[] {
  return portals
    .filter((p) => asList(p.milestones).length)
    .map((p) => {
      const ms: Milestone[] = asList(p.milestones).map((m: any) => {
        const planned = date(m.plannedDate);
        let status = MILESTONE_STATUS[m.status] ?? 'upcoming';
        if (status === 'upcoming' && planned.getTime() < Date.now()) status = 'at_risk';
        return {
          id: m.id,
          name: m.name,
          description: `${p.projectName ?? p.orderNumber ?? ''} — ${m.phase ?? ''} phase`,
          type: PHASE_TYPE[m.phase] ?? 'production',
          status,
          plannedDate: planned,
          actualDate: optDate(m.actualDate) ?? undefined,
          owner: p.contactName ?? '',
          ownerAvatar: initials(p.contactName),
          department: String(m.phase ?? '').replace(/_/g, ' '),
          dependencies: [],
          progress: m.status === 'completed' ? 100 : m.status === 'in_progress' ? 50 : 0,
        };
      });
      ms.sort((a, b) => a.plannedDate.getTime() - b.plannedDate.getTime());
      const delayed = ms.some((m) => m.status === 'delayed');
      const atRisk = ms.some((m) => m.status === 'at_risk');
      return {
        id: p.id,
        name: p.projectName ?? p.orderNumber ?? 'Order',
        customer: p.customerName ?? '',
        startDate: ms[0]?.plannedDate ?? date(p.createdAt),
        endDate: ms[ms.length - 1]?.plannedDate ?? date(p.createdAt),
        status: delayed ? 'delayed' : atRisk ? 'at_risk' : 'on_track',
        milestones: ms,
        overallProgress: Math.round(num(p.overallProgress)),
      };
    });
}

const PORTAL_PHASE: Record<string, ProjectPhase> = {
  design: 'design',
  procurement: 'procurement',
  production: 'production',
  quality: 'quality',
  shipping: 'shipping',
  installation: 'delivered',
  completed: 'delivered',
};
const UPDATE_TYPE: Record<string, CustomerUpdate['type']> = {
  info: 'progress',
  milestone: 'milestone',
  delay: 'delay',
  approval_request: 'approval_request',
  completion: 'milestone',
};
const DOC_TYPE = (t: unknown): CustomerDocument['type'] => {
  const v = String(t ?? '').toLowerCase();
  if (/draw|dwg|cad/.test(v)) return 'drawing';
  if (/spec/.test(v)) return 'spec';
  if (/cert/.test(v)) return 'certificate';
  if (/photo|image|jpg|png/.test(v)) return 'photo';
  if (/invoice/.test(v)) return 'invoice';
  return 'report';
};

export function toCustomerOrders(portals: any[]): CustomerOrder[] {
  return portals.map((p) => {
    const milestones = asList(p.milestones)
      .filter((m: any) => m.isCustomerVisible !== false)
      .map((m: any) => ({
        id: m.id,
        name: m.name,
        description: `${String(m.phase ?? '').replace(/_/g, ' ')} phase`,
        phase: PORTAL_PHASE[m.phase] ?? 'production',
        plannedDate: date(m.plannedDate),
        actualDate: optDate(m.actualDate) ?? undefined,
        status: m.status === 'completed' ? 'completed' : m.status === 'in_progress' ? 'in_progress' : 'upcoming',
        requiresApproval: false,
      }));
    const approvals = asList(p.pendingApprovals).map((a: any) => ({
      id: `approval-${a.id}`,
      approvalId: a.id,
      name: a.title,
      description: a.description ?? `${a.type ?? ''} approval`,
      phase: PORTAL_PHASE[p.currentPhase] ?? 'production',
      plannedDate: date(a.dueDate ?? a.requestedAt),
      status: a.status === 'approved' ? 'completed' : 'in_progress',
      requiresApproval: true,
      approvalStatus: a.status as ApprovalStatus,
      documents: asList(a.attachments).map((x: any, i: number) => ({
        id: `${a.id}-att-${i}`,
        name: x.name,
        type: DOC_TYPE(x.name),
        uploadedAt: date(a.requestedAt),
        url: x.url,
      })),
    }));
    const planned = milestones.map((m: any) => m.plannedDate.getTime());
    return {
      id: p.id,
      orderNumber: p.orderNumber ?? '—',
      projectName: p.projectName ?? p.orderNumber ?? 'Order',
      customerName: p.customerName ?? undefined,
      status: p.isActive === false ? 'on_hold' : p.currentPhase === 'completed' ? 'completed' : 'active',
      progress: Math.round(num(p.overallProgress)),
      currentPhase: PORTAL_PHASE[p.currentPhase] ?? 'production',
      orderDate: date(p.createdAt),
      estimatedDelivery: planned.length ? new Date(Math.max(...planned)) : null,
      totalValue: null,
      currency: '',
      milestones: [...approvals, ...milestones],
      documents: asList(p.sharedDocuments).map((d: any) => ({
        id: d.id,
        name: d.name,
        type: DOC_TYPE(d.type ?? d.name),
        uploadedAt: date(d.uploadedAt),
        url: d.url,
        approvalStatus: d.requiresApproval ? d.approvalStatus : undefined,
      })),
      recentUpdates: [...asList(p.updates)]
        .sort((a: any, b: any) => date(b.date).getTime() - date(a.date).getTime())
        .map((u: any) => ({
          id: u.id,
          date: date(u.date),
          title: u.title,
          description: u.message ?? '',
          type: UPDATE_TYPE[u.type] ?? 'progress',
          isRead: !!u.isRead,
        })),
      contacts: p.contactName
        ? [{ id: p.contactId ?? p.id, name: p.contactName, role: 'Customer contact', email: p.contactEmail ?? '', phone: '', avatar: initials(p.contactName) }]
        : [],
    } as CustomerOrder;
  });
}

// --- Supply chain risk -----------------------------------------------------

const STOCK: Record<string, StockStatus> = { adequate: 'adequate', low: 'low', critical: 'critical', stockout: 'critical' };

export function toSupplyChainRisk(risks: any[]): SupplyChainRiskData {
  const active = risks.filter((r) => r.isActive !== false && r.status !== 'closed');
  const sourceOf = (r: any): SourceType => (r.sourceType === 'single' && !asList(r.alternateSuppliers).length ? 'sole' : (r.sourceType as SourceType) || 'multi');
  const suppliers = active.map((r) => {
    const alts = asList(r.alternateSuppliers);
    return {
      id: r.id,
      supplierName: r.supplierName ?? r.riskName,
      category: String(r.category ?? '').replace(/_/g, ' '),
      sourceType: sourceOf(r),
      riskLevel: r.riskLevel,
      riskScore: Math.round(num(r.overallRiskScore)),
      leadTime: alts.length ? Math.min(...alts.map((a: any) => num(a.leadTime))) : null,
      onTimeDelivery: null,
      qualityScore: null,
      financialHealth: (r.category === 'financial' ? (r.riskLevel === 'critical' ? 'critical' : 'concern') : 'stable') as 'critical' | 'concern' | 'stable',
      geopoliticalRisk: r.category === 'geopolitical' ? r.riskLevel : 'low',
      alternativeSuppliers: alts.length,
      lastAssessment: date(r.reviewDate ?? r.identifiedDate ?? r.updatedAt),
      issues: [r.riskName, r.description].filter(Boolean),
    };
  });
  const bufferStock = active.flatMap((r) =>
    asList(r.affectedItems).map((i: any) => ({
      id: `${r.id}-${i.itemId}`,
      materialCode: i.itemId,
      materialName: i.itemName,
      category: String(r.category ?? ''),
      currentStock: null,
      bufferLevel: num(i.bufferStock),
      safetyStock: num(i.reorderPoint),
      maxStock: 0,
      unit: '',
      status: STOCK[i.stockStatus] ?? 'adequate',
      daysOfSupply: num(i.daysOfSupply),
      averageDailyUsage: 0,
      lastReplenishment: null,
      nextDelivery: null,
      supplierName: r.supplierName ?? '',
      sourceType: sourceOf(r),
    })),
  );
  const alerts: RiskAlert[] = active
    .filter((r) => r.riskLevel === 'critical' || r.riskLevel === 'high' || asList(r.affectedItems).some((i: any) => i.stockStatus !== 'adequate'))
    .map((r) => {
      const short = asList(r.affectedItems).filter((i: any) => i.stockStatus !== 'adequate');
      const type: RiskAlert['type'] = short.some((i: any) => i.stockStatus === 'critical' || i.stockStatus === 'stockout')
        ? 'critical_stock'
        : short.length
          ? 'low_stock'
          : r.category === 'financial'
            ? 'supplier_financial'
            : sourceOf(r) === 'sole'
              ? 'sole_source'
              : 'single_source';
      const pending = asList(r.mitigationActions).find((m: any) => m.status !== 'completed');
      return {
        id: r.id,
        type,
        severity: r.riskLevel,
        title: r.riskName,
        description: r.description ?? '',
        affectedItems: asList(r.affectedItems).map((i: any) => i.itemName),
        recommendedAction: pending?.action ?? 'No mitigation action recorded yet',
        createdAt: date(r.identifiedDate ?? r.createdAt),
        acknowledged: r.status !== 'open',
      };
    });
  return { suppliers, bufferStock, alerts };
}

// --- Scenario planning -----------------------------------------------------

const FE_DISRUPTION: Record<string, DisruptionType> = {
  supplier_failure: 'supplier_failure',
  demand_surge: 'demand_surge',
  demand_spike: 'demand_surge',
  logistics_delay: 'logistics_delay',
  logistics_disruption: 'logistics_delay',
  natural_disaster: 'natural_disaster',
  equipment_breakdown: 'equipment_breakdown',
  capacity_loss: 'equipment_breakdown',
  labor_shortage: 'labor_shortage',
  pandemic: 'labor_shortage',
  raw_material_shortage: 'raw_material_shortage',
  market_shift: 'demand_surge',
  regulatory_change: 'supplier_failure',
  cyber_attack: 'cyber_attack',
};
const FE_SEVERITY: Record<string, ImpactSeverity> = {
  minimal: 'minor',
  moderate: 'moderate',
  significant: 'major',
  severe: 'major',
  catastrophic: 'catastrophic',
};
const FE_SCENARIO_STATUS: Record<string, ScenarioStatus> = {
  draft: 'draft',
  analyzed: 'completed',
  approved: 'approved',
  archived: 'archived',
};

export function toScenarios(rows: any[]): Scenario[] {
  return rows.map((r) => {
    const params = asList(r.parameters).filter((p: any) => p.impact !== 'exposure');
    const exposure = asList(r.parameters).find((p: any) => p.impact === 'exposure');
    const severity = FE_SEVERITY[r.severity] ?? 'minor';
    return {
      id: r.id,
      name: r.scenarioName,
      description: r.description ?? '',
      disruptionType: FE_DISRUPTION[r.disruptionType] ?? 'supplier_failure',
      status: FE_SCENARIO_STATUS[r.status] ?? 'draft',
      probability: Math.round(num(r.probability)),
      parameters: params.map((p: any, i: number) => ({
        id: `p${i}`,
        name: p.name,
        type: p.unit === '%' ? 'percentage' : /day/.test(p.unit ?? '') ? 'days' : 'count',
        value: num(p.scenarioValue),
        min: 0,
        max: Math.max(100, num(p.scenarioValue)),
        unit: p.unit ?? '',
      })),
      impacts: asList(r.impactAnalysis).map((x: any) => ({
        category: x.area,
        metric: x.metric,
        baselineValue: num(x.baselineValue),
        impactedValue: num(x.projectedValue),
        change: num(x.projectedValue) - num(x.baselineValue),
        changePercent: num(x.variance),
        severity,
      })),
      mitigations: asList(r.mitigationStrategies).map((m: any, i: number) => ({
        id: `m${i}`,
        action: m.strategy,
        effectiveness: num(m.effectivenessScore),
        cost: num(m.cost),
        timeToImplement: num(m.implementationTime),
        priority: m.priority ?? 'medium',
      })),
      createdAt: date(r.createdAt),
      lastAnalyzed: optDate(r.lastReviewDate),
      overallImpact: severity,
      estimatedLoss: optNum(r.estimatedFinancialImpact),
      recoveryTime: optNum(r.estimatedRecoveryDays),
      exposurePerDay: exposure ? num(exposure.scenarioValue) : null,
    };
  });
}

const BE_DISRUPTION: Record<DisruptionType, string> = {
  supplier_failure: 'supplier_failure',
  demand_surge: 'demand_surge',
  logistics_delay: 'logistics_delay',
  natural_disaster: 'natural_disaster',
  equipment_breakdown: 'equipment_breakdown',
  labor_shortage: 'labor_shortage',
  raw_material_shortage: 'raw_material_shortage',
  cyber_attack: 'cyber_attack',
};

/** Body for POST /production/resilience/scenario-planning. */
export function fromScenario(s: Scenario, createdBy: string) {
  const parameters = s.parameters.map((p) => ({ name: p.name, baseValue: 0, scenarioValue: p.value, unit: p.unit }));
  if (s.exposurePerDay != null && s.exposurePerDay > 0) {
    parameters.push({ name: 'Revenue exposed per day', baseValue: 0, scenarioValue: s.exposurePerDay, unit: 'currency', impact: 'exposure' } as any);
  }
  return {
    scenarioName: s.name.trim(),
    description: s.description ?? '',
    disruptionType: BE_DISRUPTION[s.disruptionType],
    severity: 'moderate',
    probability: s.probability,
    parameters,
    createdBy,
  };
}

// --- Business continuity ---------------------------------------------------

const BC_HEALTH: Record<string, BcHealth> = { healthy: 'healthy', warning: 'degraded', critical: 'at_risk', down: 'critical' };

export function toBusinessContinuity(rows: any[]): BusinessContinuityData {
  const active = rows.filter((r) => r.isActive !== false);
  const yearStart = new Date(new Date().getFullYear(), 0, 1).getTime();
  const cutoff30 = Date.now() - 30 * 24 * 3600 * 1000;
  const processes: CriticalProcess[] = active.map((r) => {
    const incidents = asList(r.incidentHistory);
    const drills = asList(r.drillHistory);
    const recent = incidents.filter((i: any) => date(i.incidentDate).getTime() >= cutoff30);
    const durations = incidents.map((i: any) => num(i.duration)).filter((d: number) => d > 0);
    const lastDrill = optDate(r.lastDrillDate) ?? (drills.length ? date(drills[drills.length - 1].drillDate) : null);
    return {
      id: r.id,
      name: r.processName,
      category: r.category as ProcessCategory,
      description: r.notes ?? '',
      status: BC_HEALTH[r.currentStatus] ?? 'healthy',
      healthScore: Math.round(num(r.healthScore)),
      rto: num(r.rto),
      rpo: num(r.rpo),
      mtpd: num(r.mtpd),
      lastTested: lastDrill,
      nextDrill: optDate(r.nextDrillDate),
      hasRecoveryPlan: asList(r.recoveryProcedures).length > 0,
      recoveryPriority: r.priority,
      dependencies: asList(r.dependencies).map((d: any) => d.processName),
      backupProcedure: asList(r.backupSystems).map((b: any) => b.systemName).join(', '),
      responsibleTeam: r.planOwner ?? '',
      metrics: {
        uptime: null,
        incidentCount: recent.length,
        avgRecoveryTime: durations.length ? durations.reduce((a: number, b: number) => a + b, 0) / durations.length : 0,
      },
    };
  });
  const incidents: IncidentHistory[] = active
    .flatMap((r): IncidentHistory[] => [
      ...asList(r.incidentHistory).map((i: any, idx: number): IncidentHistory => ({
        id: `${r.id}-i${idx}`,
        processId: r.id,
        processName: r.processName,
        type: /degrad/i.test(i.incidentType) ? 'degradation' : /near/i.test(i.incidentType) ? 'near_miss' : 'outage',
        severity: BC_HEALTH[r.currentStatus] ?? 'healthy',
        startTime: date(i.incidentDate),
        endTime: i.duration ? new Date(date(i.incidentDate).getTime() + num(i.duration) * 3600000) : null,
        duration: num(i.duration),
        rootCause: i.rootCause ?? '',
        lessonsLearned: i.resolution ?? '',
        resolved: !!i.resolution,
      })),
      ...asList(r.drillHistory).map((d: any, idx: number): IncidentHistory => ({
        id: `${r.id}-d${idx}`,
        processId: r.id,
        processName: r.processName,
        type: 'drill' as const,
        severity: (d.outcome === 'failed' ? 'at_risk' : 'healthy') as BcHealth,
        startTime: date(d.drillDate),
        endTime: date(d.drillDate),
        duration: num(d.actualRecoveryTime),
        rootCause: `${String(d.drillType ?? '').replace(/_/g, ' ')} drill: ${d.outcome ?? ''}`,
        lessonsLearned: asList(d.lessonsLearned).join('; '),
        resolved: true,
      })),
    ])
    .sort((a, b) => b.startTime.getTime() - a.startTime.getTime());

  const allDrills = active.flatMap((r) => asList(r.drillHistory).map((d: any) => ({ ...d, rto: num(r.rto) })));
  const ytd = allDrills.filter((d) => date(d.drillDate).getTime() >= yearStart);
  const recov = allDrills.map((d) => num(d.actualRecoveryTime)).filter((x) => x > 0);
  const rtos = active.map((r) => num(r.rto)).filter((x) => x > 0);
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
  const overall = avg(processes.map((p) => p.healthScore));
  const open = incidents.filter((i) => i.type !== 'drill' && !i.resolved).length;
  const tested90 = processes.filter((p) => p.lastTested && p.lastTested.getTime() >= Date.now() - 90 * 24 * 3600 * 1000).length;
  const metric = (name: string, value: number, target: number, unit: string, good: boolean): ContinuityMetric => ({
    name,
    value: Math.round(value * 10) / 10,
    target,
    unit,
    trend: 'stable',
    status: good ? 'good' : 'warning',
  });
  const metrics: ContinuityMetric[] = processes.length
    ? [
        metric('Overall BCP Score', overall ?? 0, 90, '%', (overall ?? 0) >= 90),
        metric('Plans Tested (90d)', tested90, processes.length, '', tested90 >= processes.length),
        metric('Open Incidents', open, 0, '', open === 0),
        ...(recov.length ? [metric('Avg Drill Recovery', avg(recov) ?? 0, Math.round((avg(rtos) ?? 0) * 10) / 10, 'hrs', (avg(recov) ?? 0) <= (avg(rtos) ?? Infinity))] : []),
      ]
    : [];
  return {
    processes,
    incidents,
    metrics,
    drills: {
      drillsYTD: ytd.length,
      avgRecoveryHours: avg(recov),
      avgRto: avg(rtos),
      successRate: allDrills.length ? (allDrills.filter((d) => d.outcome === 'successful').length / allDrills.length) * 100 : null,
    },
  };
}

export function toRecoveryPlan(raw: any, processId: string): RecoveryPlan {
  return {
    id: processId,
    processId,
    processName: raw?.processName ?? '',
    steps: asList(raw?.recoveryProcedures).map((s: any, i: number) => ({
      order: num(s.step, i + 1),
      action: s.action,
      responsible: s.responsible ?? '',
      estimatedTime: num(s.estimatedTime),
      completed: false,
    })),
    lastUpdated: new Date(),
    approvedBy: '',
  };
}

// --- ESG scorecard ---------------------------------------------------------

const KPI_STATUS: Record<string, KPIStatus> = { on_track: 'on_track', at_risk: 'at_risk', off_track: 'behind', exceeded: 'exceeded' };
const kpiCategory = (k: any): KPICategory => {
  if (k.category === 'social') return 'social';
  if (k.category === 'governance') return 'governance';
  const n = String(k.name ?? '').toLowerCase();
  if (/water/.test(n)) return 'water';
  if (/waste|recycl|landfill/.test(n)) return 'waste';
  if (/energy|kwh|renewable|power/.test(n)) return 'energy';
  return 'carbon';
};

export interface EsgView {
  kpis: SustainabilityKPI[];
  esgScore: ESGScore | undefined;
  historicalData: PeriodData[];
  initiatives: SustainabilityInitiative[];
  certifications: SustainabilityCertification[];
  reportTitle?: string;
  executiveSummary?: string;
}

/** Latest score of the chosen period type; trends compare each KPI with the previous score. */
export function toEsgView(scores: any[], period: 'monthly' | 'quarterly' | 'yearly'): EsgView {
  const want = period === 'yearly' ? 'annual' : period;
  const list = scores
    .filter((s) => !s.reportingPeriod || s.reportingPeriod === want)
    .sort((a, b) => date(a.periodEndDate).getTime() - date(b.periodEndDate).getTime());
  const latest = list[list.length - 1];
  const prev = list[list.length - 2];
  if (!latest) return { kpis: [], esgScore: undefined, historicalData: [], initiatives: [], certifications: [] };
  const fmtPeriod = (s: any) => {
    const d = date(s.periodEndDate);
    if (want === 'annual') return String(d.getFullYear());
    if (want === 'quarterly') return `Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`;
    return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  };
  const target = num(latest.benchmarks?.averageScore, 0);
  return {
    kpis: asList(latest.kpis).map((k: any) => {
      const before = asList(prev?.kpis).find((x: any) => x.id === k.id || x.name === k.name);
      const change = before && num(before.currentValue) ? ((num(k.currentValue) - num(before.currentValue)) / Math.abs(num(before.currentValue))) * 100 : 0;
      return {
        id: k.id ?? k.name,
        name: k.name,
        category: kpiCategory(k),
        current: num(k.currentValue),
        target: num(k.targetValue),
        unit: k.unit ?? '',
        status: KPI_STATUS[k.status] ?? 'on_track',
        trend: Math.round(change * 10) / 10,
        description: `${k.category ?? ''} KPI, weight ${num(k.weight)}`,
      };
    }),
    esgScore: {
      environmental: Math.round(num(latest.environmentalScore)),
      social: Math.round(num(latest.socialScore)),
      governance: Math.round(num(latest.governanceScore)),
      overall: Math.round(num(latest.overallScore)),
    },
    historicalData: list.slice(-6).map((s) => ({
      period: fmtPeriod(s),
      score: Math.round(num(s.overallScore)),
      target: Math.round(num(s.benchmarks?.averageScore, target)),
    })),
    initiatives: asList(latest.initiatives).map((i: any) => ({ id: i.id ?? i.name, name: i.name, category: i.category, status: i.status, impact: i.impact })),
    certifications: asList(latest.certifications).map((c: any) => ({ name: c.name, issuer: c.issuer, status: c.status, validUntil: optDate(c.validUntil) })),
    reportTitle: `${fmtPeriod(latest)} summary${latest.isPublished ? ' (published)' : ' (draft)'}`,
    executiveSummary: latest.executiveSummary ?? undefined,
  };
}
