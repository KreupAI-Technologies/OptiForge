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
    const predictions: MaintenancePrediction[] = (r.predictedFailures ?? []).map((p: any) => ({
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
      metrics: (r.sensorReadings ?? []).slice(0, 4).map((s: any) => ({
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
  return trackers.map((t, i) => {
    const loc = t.currentLocation ?? {};
    const x = num(loc.coordinates?.x, 10 + ((i * 37) % 80));
    const y = num(loc.coordinates?.y, 10 + ((i * 53) % 80));
    const method = t.rfidTag ? 'rfid' : t.barcode ? 'barcode' : 'manual';
    return {
      id: t.id,
      name: t.assetName ?? t.assetCode,
      type: (t.assetType === 'container' ? 'container' : 'equipment') as TrackType,
      trackingId: t.rfidTag ?? t.barcode ?? t.assetCode,
      trackingMethod: method,
      status: TRACK_STATUS[t.status] ?? 'stationary',
      location: { zone: loc.zone ?? '—', x: Math.min(95, Math.max(5, x)), y: Math.min(95, Math.max(5, y)) },
      lastUpdate: date(loc.lastUpdated ?? t.updatedAt),
      workOrder: t.currentWorkOrder ?? undefined,
      history: (t.locationHistory ?? []).slice(-10).map((h: any) => ({ zone: h.location, x: Math.min(95, Math.max(5, x)), y: Math.min(95, Math.max(5, y)), timestamp: date(h.timestamp) })),
    };
  });
}

/** Work centres as live machines for the monitoring grid. */
export function toMachines(workCenters: any[], workOrders: any[], health: any[]): Machine[] {
  return workCenters.map((wc) => {
    const h = health.find((x) => x.workCenterId === wc.id || x.equipmentCode === wc.workCenterCode);
    const jobs = workOrders.filter((w) => w.workCenterId === wc.id);
    const running = jobs.filter((w) => w.status === 'In Progress');
    const alerts: string[] = [];
    if (h && num(h.healthScore) < 60) alerts.push(`Health score ${num(h.healthScore)}`);
    for (const p of h?.predictedFailures ?? []) alerts.push(`${p.component}: ${p.failureType}`);
    return {
      id: wc.id,
      name: wc.workCenterName ?? wc.workCenterCode,
      type: wc.workCenterType ?? '',
      status: running.length ? 'running' : machineStatus(wc.status, h ? num(h.healthScore) : undefined),
      efficiency: num(wc.efficiency ?? wc.capacityUtilizationPercentage),
      temperature: num(h?.thermalAnalysis?.currentTemperature),
      powerConsumption: 0,
      cycleTime: 0,
      partsProduced: running.reduce((s, w) => s + num(w.producedQuantity), 0),
      targetParts: running.reduce((s, w) => s + num(w.plannedQuantity), 0),
      lastMaintenance: h ? new Date(Date.now() - num(h.hoursSinceMaintenance) * 3_600_000) : date(wc.updatedAt),
      nextMaintenance: date(h?.nextMaintenanceDue),
      alerts,
      operator: undefined,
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

export function toInsights(rows: any[]): MLPrediction[] {
  return rows
    .filter((r) => r.insightType !== 'recommendation' && r.status !== 'dismissed')
    .map((r) => ({
      id: r.id,
      category: CATEGORY[r.category] ?? 'efficiency',
      title: r.title,
      description: r.description,
      prediction: (r.predictedImpact ?? []).map((p: any) => `${p.metric}: ${p.currentValue} → ${p.predictedValue} (${p.timeframe})`).join('. ') || r.description,
      confidence: Math.round(num(r.confidenceScore)),
      impact: (r.recommendedActions ?? [])[0]?.expectedBenefit ?? '',
      priority: (r.priority === 'critical' ? 'high' : r.priority) as MLPrediction['priority'],
      trend: r.analysis?.trendDirection === 'increasing' ? 'up' : r.analysis?.trendDirection === 'decreasing' ? 'down' : 'stable',
      timeframe: (r.predictedImpact ?? [])[0]?.timeframe ?? '',
      metrics: (r.predictedImpact ?? []).slice(0, 2).map((p: any) => ({ label: p.metric, current: num(p.currentValue), predicted: num(p.predictedValue), unit: '' })),
      actions: (r.recommendedActions ?? []).map((a: any) => a.action),
      modelAccuracy: Math.round(num(r.confidenceScore)),
      lastUpdated: date(r.generatedAt ?? r.updatedAt),
    }));
}

export function toRecommendations(rows: any[]): Recommendation[] {
  const TYPE: Record<string, RecommendationType> = { maintenance: 'maintenance', quality: 'quality', efficiency: 'efficiency', cost: 'cost', capacity: 'scheduling', safety: 'quality' };
  const STATUS: Record<string, Recommendation['status']> = { new: 'pending', acknowledged: 'accepted', acted_upon: 'implemented', dismissed: 'rejected', expired: 'rejected' };
  return rows
    .filter((r) => r.insightType === 'recommendation')
    .map((r) => {
      const first = (r.recommendedActions ?? [])[0];
      return {
        id: r.id,
        type: TYPE[r.category] ?? 'efficiency',
        title: r.title,
        description: r.description,
        rationale: (r.analysis?.factors ?? []).map((f: any) => f.factor).join(', ') || r.description,
        impact: (r.priority === 'critical' ? 'high' : r.priority === 'high' ? 'high' : r.priority === 'medium' ? 'medium' : 'low') as Recommendation['impact'],
        status: STATUS[r.status] ?? 'pending',
        estimatedSavings: first?.estimatedCost != null ? undefined : undefined,
        timeToImplement: first?.implementationTime ?? '',
        confidence: Math.round(num(r.confidenceScore)),
        affectedItems: (r.relatedEntities ?? []).map((e: any) => e.entityName),
        actions: (r.recommendedActions ?? []).length
          ? (r.recommendedActions as any[]).map((a, i) => ({ label: a.action, primary: i === 0 }))
          : [{ label: 'Accept', primary: true }],
        generatedAt: date(r.generatedAt),
        expiresAt: r.expiresAt ? date(r.expiresAt) : undefined,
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
        historicalData: (r.historicalData ?? []).map((h: any) => ({ time: String(h.timestamp ?? ''), value: num(h.value), expected: num(h.expected ?? expected) })),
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
    for (const item of r.affectedItems ?? []) {
      if (!['low', 'critical', 'stockout'].includes(item.stockStatus)) continue;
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
        leadTimeDays: num((r.alternateSuppliers ?? [])[0]?.leadTime),
        unitCost: 0,
        demandForecast: [],
        costImpact: { holdingCost: 0, stockoutCost: 0, orderingCost: 0, totalCost: 0, potentialSavings: 0 },
        aiRationale: `${r.riskName}: ${num(item.daysOfSupply)} days of supply left.`,
        confidence: 'medium',
        daysToStockout: num(item.daysOfSupply),
        preferredVendor: r.supplierName ?? '',
        alternativeVendors: (r.alternateSuppliers ?? []).map((a: any) => a.supplierName),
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
