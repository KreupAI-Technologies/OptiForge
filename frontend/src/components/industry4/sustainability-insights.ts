/**
 * Sustainability figures from recorded data (production/sustainability/*):
 * energy, water, carbon, waste records and green supplier profiles. Nothing is
 * simulated: with no records a figure is null and the screen says so.
 * Windows: "recent" = last 30 days, "trend" = last 12 calendar months.
 */

export interface EnergyRecord {
  id: string;
  recordDate: string;
  energyType: string;
  zoneName?: string | null;
  consumptionAmount: number | string;
  consumptionUnit?: string | null;
  cost?: number | string | null;
  peakDemand?: number | string | null;
  hourlyBreakdown?: Array<{ hour: number; consumption: number; cost?: number }> | null;
  efficiencyMetrics?: { carbonEquivalent?: number } | null;
}
export interface WaterRecord {
  id: string;
  recordDate: string;
  waterSource: string;
  useType: string;
  zoneName?: string | null;
  consumptionAmount: number | string;
  consumptionUnit?: string | null;
  recycledAmount?: number | string | null;
  dischargeAmount?: number | string | null;
  cost?: number | string | null;
  leakDetection?: { detected?: boolean; location?: string; estimatedLoss?: number; status?: string } | null;
  isCompliant?: boolean;
}
export interface CarbonRecord {
  id: string;
  recordDate: string;
  scope: 'scope1' | 'scope2' | 'scope3' | string;
  source: string;
  facilityName?: string | null;
  emissionAmount: number | string;
  emissionUnit?: string | null;
  targetAmount?: number | string | null;
  productEmissions?: Array<{ productId?: string; productName: string; emission: number }> | null;
  offsetData?: { offsetAmount?: number } | null;
  dataType?: string;
  isVerified?: boolean;
}
export interface WasteRecord {
  id: string;
  recordDate: string;
  wasteType: string;
  disposalMethod: string;
  sourceAreaName?: string | null;
  wasteAmount: number | string;
  wasteUnit?: string | null;
  recycledAmount?: number | string | null;
  disposalCost?: number | string | null;
  recyclingRevenue?: number | string | null;
  scrapData?: { productionOrderId?: string; scrapRate?: number; reason?: string; materialCost?: number } | null;
  isCompliant?: boolean;
}
export interface SupplierRecord {
  id: string;
  vendorId: string;
  vendorName: string;
  tier: string;
  sustainabilityScore: number | string;
  environmentalScore?: number | string | null;
  socialScore?: number | string | null;
  governanceScore?: number | string | null;
  certifications?: Array<{ type: string; name: string; issuedBy?: string; expiryDate?: string }> | null;
  environmentalMetrics?: { carbonFootprint?: number; renewableEnergyUsage?: number; wasteRecyclingRate?: number } | null;
  assessmentStatus?: string;
  lastAssessmentDate?: string | null;
  nextAssessmentDate?: string | null;
  isPreferred?: boolean;
  isActive?: boolean;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 86_400_000;
export const n = (v: unknown) => {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
};
const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;
const pct = (a: number, b: number) => (b > 0 ? r1((a / b) * 100) : null);
const ymd = (s: string | null | undefined) => (s ? String(s).slice(0, 10) : '');
const daysAgo = (today: string, d: number) => new Date(Date.parse(today) - d * DAY).toISOString().slice(0, 10);
const change = (now: number, before: number) => (before > 0 ? r1(((now - before) / before) * 100) : null);

function months(today: string, count = 12) {
  const t = new Date(`${today}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) => {
    const m = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth() - (count - 1) + i, 1));
    return { key: m.toISOString().slice(0, 7), label: `${MONTHS[m.getUTCMonth()]} ${String(m.getUTCFullYear()).slice(2)}` };
  });
}
function mainUnit<T>(rows: T[], unit: (r: T) => string | null | undefined, fallback: string) {
  const c = new Map<string, number>();
  for (const r of rows) {
    const u = unit(r) || fallback;
    c.set(u, (c.get(u) ?? 0) + 1);
  }
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? fallback;
}
function groupSum<T>(rows: T[], key: (r: T) => string, val: (r: T) => number) {
  const m = new Map<string, number>();
  for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + val(r));
  return [...m.entries()].map(([name, value]) => ({ name, value: r2(value) })).sort((a, b) => b.value - a.value);
}
const recent = <T extends { recordDate: string }>(rows: T[], today: string, from: number, to = 0) =>
  rows.filter((r) => ymd(r.recordDate) > daysAgo(today, from) && ymd(r.recordDate) <= daysAgo(today, to));

const RENEWABLE = new Set(['solar', 'wind', 'other_renewable']);

export function energyView(rows: EnergyRecord[], today: string) {
  const kwh = rows.filter((r) => (r.consumptionUnit || 'kWh').toLowerCase() === 'kwh');
  const last30 = recent(kwh, today, 30);
  const prev30 = recent(kwh, today, 60, 30);
  const sumC = (xs: EnergyRecord[]) => xs.reduce((s, r) => s + n(r.consumptionAmount), 0);
  const sumCost = (xs: EnergyRecord[]) => xs.reduce((s, r) => s + n(r.cost), 0);
  const total = sumC(last30);
  const renewable = sumC(last30.filter((r) => RENEWABLE.has(r.energyType)));
  const hourly = new Map<number, number[]>();
  for (const r of last30) for (const h of r.hourlyBreakdown ?? []) hourly.set(h.hour, [...(hourly.get(h.hour) ?? []), n(h.consumption)]);
  const allCost = sumCost(recent(rows, today, 30));
  const zones = groupSum(last30, (r) => r.zoneName || 'Unzoned', (r) => n(r.consumptionAmount)).map((z) => ({
    ...z,
    share: pct(z.value, total) ?? 0,
    cost: r2(sumCost(last30.filter((r) => (r.zoneName || 'Unzoned') === z.name))),
    peak: Math.max(0, ...last30.filter((r) => (r.zoneName || 'Unzoned') === z.name).map((r) => n(r.peakDemand))) || null,
  }));
  return {
    records: rows.length,
    kwh30: r1(total),
    kwhChange: change(total, sumC(prev30)),
    cost30: r2(allCost),
    costPerKwh: total > 0 ? Math.round((sumCost(last30) / total) * 1000) / 1000 : null,
    renewableShare: pct(renewable, total),
    peakDemand: last30.length ? Math.max(0, ...last30.map((r) => n(r.peakDemand))) || null : null,
    co2e30: r1(recent(rows, today, 30).reduce((s, r) => s + n(r.efficiencyMetrics?.carbonEquivalent), 0)),
    byType: groupSum(recent(rows, today, 30), (r) => `${r.energyType} (${r.consumptionUnit || 'kWh'})`, (r) => n(r.consumptionAmount)),
    zones,
    hourly: [...hourly.entries()].sort((a, b) => a[0] - b[0]).map(([hour, xs]) => ({ hour, kwh: r1(xs.reduce((a, b) => a + b, 0) / (xs.length || 1)) })),
    trend: months(today).map((m) => {
      const xs = rows.filter((r) => ymd(r.recordDate).startsWith(m.key));
      const k = kwh.filter((r) => ymd(r.recordDate).startsWith(m.key));
      return { month: m.label, kwh: r1(sumC(k)), renewable: r1(sumC(k.filter((r) => RENEWABLE.has(r.energyType)))), cost: r2(sumCost(xs)) };
    }),
  };
}

export function waterView(rows: WaterRecord[], today: string) {
  const last30 = recent(rows, today, 30);
  const prev30 = recent(rows, today, 60, 30);
  const used = (xs: WaterRecord[]) => xs.reduce((s, r) => s + n(r.consumptionAmount), 0);
  const total = used(last30);
  const recycled = last30.reduce((s, r) => s + n(r.recycledAmount), 0);
  const cost = last30.reduce((s, r) => s + n(r.cost), 0);
  const leaks = rows
    .filter((r) => r.leakDetection?.detected && String(r.leakDetection.status ?? 'identified') !== 'resolved')
    .map((r) => ({ id: r.id, zone: r.zoneName || 'Unzoned', location: r.leakDetection?.location ?? '', loss: n(r.leakDetection?.estimatedLoss), status: r.leakDetection?.status ?? 'identified', date: ymd(r.recordDate) }));
  return {
    records: rows.length,
    unit: mainUnit(rows, (r) => r.consumptionUnit, 'm3'),
    use30: r1(total),
    useChange: change(total, used(prev30)),
    recycledShare: pct(recycled, total),
    discharge30: r1(last30.reduce((s, r) => s + n(r.dischargeAmount), 0)),
    cost30: r2(cost),
    costPerUnit: total > 0 ? Math.round((cost / total) * 1000) / 1000 : null,
    nonCompliant: rows.filter((r) => r.isCompliant === false).length,
    leaks,
    byUse: groupSum(last30, (r) => r.useType, (r) => n(r.consumptionAmount)),
    bySource: groupSum(last30, (r) => r.waterSource, (r) => n(r.consumptionAmount)),
    zones: groupSum(last30, (r) => r.zoneName || 'Unzoned', (r) => n(r.consumptionAmount)).map((z) => ({ ...z, share: pct(z.value, total) ?? 0, leak: leaks.some((l) => l.zone === z.name) })),
    trend: months(today).map((m) => {
      const xs = rows.filter((r) => ymd(r.recordDate).startsWith(m.key));
      return { month: m.label, use: r1(used(xs)), recycled: r1(xs.reduce((s, r) => s + n(r.recycledAmount), 0)) };
    }),
  };
}

export function carbonView(rows: CarbonRecord[], today: string) {
  const ms = months(today);
  const inYear = rows.filter((r) => ymd(r.recordDate) >= `${ms[0].key}-01`);
  const scopeTotal = (s: string, xs = inYear) => r1(xs.filter((r) => r.scope === s).reduce((a, r) => a + n(r.emissionAmount), 0));
  const total = inYear.reduce((a, r) => a + n(r.emissionAmount), 0);
  const offsets = inYear.reduce((a, r) => a + n(r.offsetData?.offsetAmount), 0);
  const targets = ['scope1', 'scope2', 'scope3'].map((s) => {
    const withT = inYear.filter((r) => r.scope === s && n(r.targetAmount) > 0);
    const target = withT.reduce((a, r) => a + n(r.targetAmount), 0);
    const current = withT.reduce((a, r) => a + n(r.emissionAmount), 0);
    return { scope: s, target: r1(target), current: r1(current), vsTarget: target > 0 ? r1(((current - target) / target) * 100) : null };
  });
  const products = new Map<string, number>();
  for (const r of inYear) for (const p of r.productEmissions ?? []) products.set(p.productName, (products.get(p.productName) ?? 0) + n(p.emission));
  return {
    records: rows.length,
    unit: mainUnit(rows, (r) => r.emissionUnit, 'kgCO2e'),
    total12: r1(total),
    scope1: scopeTotal('scope1'),
    scope2: scopeTotal('scope2'),
    scope3: scopeTotal('scope3'),
    offsets12: r1(offsets),
    net12: r1(total - offsets),
    verifiedShare: pct(inYear.filter((r) => r.isVerified).length, inYear.length),
    estimatedShare: pct(inYear.filter((r) => r.dataType && r.dataType !== 'actual').length, inYear.length),
    bySource: groupSum(inYear, (r) => r.source, (r) => n(r.emissionAmount)),
    byFacility: groupSum(inYear, (r) => r.facilityName || 'Unspecified', (r) => n(r.emissionAmount)),
    targets: targets.filter((t) => t.target > 0),
    products: [...products.entries()].map(([name, value]) => ({ name, value: r1(value) })).sort((a, b) => b.value - a.value).slice(0, 10),
    trend: ms.map((m) => {
      const xs = rows.filter((r) => ymd(r.recordDate).startsWith(m.key));
      return { month: m.label, scope1: scopeTotal('scope1', xs), scope2: scopeTotal('scope2', xs), scope3: scopeTotal('scope3', xs) };
    }),
  };
}

export function wasteView(rows: WasteRecord[], today: string) {
  const ms = months(today);
  const inYear = rows.filter((r) => ymd(r.recordDate) >= `${ms[0].key}-01`);
  const total = inYear.reduce((a, r) => a + n(r.wasteAmount), 0);
  const recycled = inYear.reduce((a, r) => a + n(r.recycledAmount), 0);
  const diverted = inYear.filter((r) => ['recycled', 'reused', 'composted'].includes(r.disposalMethod)).reduce((a, r) => a + n(r.wasteAmount), 0);
  const cost = inYear.reduce((a, r) => a + n(r.disposalCost), 0);
  const revenue = inYear.reduce((a, r) => a + n(r.recyclingRevenue), 0);
  const scrap = inYear.filter((r) => r.scrapData && (r.scrapData.reason || r.scrapData.scrapRate));
  return {
    records: rows.length,
    unit: mainUnit(rows, (r) => r.wasteUnit, 'kg'),
    total12: r1(total),
    recycledShare: pct(recycled, total),
    divertedShare: pct(diverted, total),
    landfillShare: pct(inYear.filter((r) => r.disposalMethod === 'landfill').reduce((a, r) => a + n(r.wasteAmount), 0), total),
    cost12: r2(cost),
    revenue12: r2(revenue),
    netCost12: r2(cost - revenue),
    nonCompliant: rows.filter((r) => r.isCompliant === false).length,
    byType: groupSum(inYear, (r) => r.wasteType, (r) => n(r.wasteAmount)),
    byMethod: groupSum(inYear, (r) => r.disposalMethod, (r) => n(r.wasteAmount)),
    byArea: groupSum(inYear, (r) => r.sourceAreaName || 'Unspecified', (r) => n(r.wasteAmount)),
    scrapReasons: groupSum(scrap, (r) => r.scrapData?.reason || 'Unspecified', (r) => n(r.wasteAmount)),
    scrapCost12: r2(scrap.reduce((a, r) => a + n(r.scrapData?.materialCost), 0)),
    trend: ms.map((m) => {
      const xs = rows.filter((r) => ymd(r.recordDate).startsWith(m.key));
      return { month: m.label, total: r1(xs.reduce((a, r) => a + n(r.wasteAmount), 0)), recycled: r1(xs.reduce((a, r) => a + n(r.recycledAmount), 0)) };
    }),
  };
}

export function supplierView(rows: SupplierRecord[], today: string) {
  const active = rows.filter((r) => r.isActive !== false);
  const in90 = new Date(Date.parse(today) + 90 * DAY).toISOString().slice(0, 10);
  const certs = active.flatMap((s) =>
    (s.certifications ?? []).map((c) => ({ supplier: s.vendorName, name: c.name || c.type, type: c.type, expiry: ymd(c.expiryDate) || null })),
  );
  const tiers = ['platinum', 'gold', 'silver', 'bronze', 'standard'];
  return {
    suppliers: active.length,
    preferred: active.filter((s) => s.isPreferred).length,
    avgScore: active.length ? r1(active.reduce((a, s) => a + n(s.sustainabilityScore), 0) / active.length) : null,
    byTier: tiers.map((t) => ({ tier: t, count: active.filter((s) => s.tier === t).length })),
    certified: active.filter((s) => (s.certifications ?? []).length > 0).length,
    expiring: certs.filter((c) => c.expiry && c.expiry >= today && c.expiry <= in90).sort((a, b) => String(a.expiry).localeCompare(String(b.expiry))),
    expired: certs.filter((c) => c.expiry && c.expiry < today),
    assessmentsDue: active.filter((s) => s.nextAssessmentDate && ymd(s.nextAssessmentDate) <= today).map((s) => ({ supplier: s.vendorName, due: ymd(s.nextAssessmentDate) })),
    list: [...active]
      .sort((a, b) => n(b.sustainabilityScore) - n(a.sustainabilityScore))
      .map((s) => ({
        id: s.id,
        name: s.vendorName,
        tier: s.tier,
        score: n(s.sustainabilityScore),
        e: s.environmentalScore == null ? null : n(s.environmentalScore),
        s: s.socialScore == null ? null : n(s.socialScore),
        g: s.governanceScore == null ? null : n(s.governanceScore),
        certifications: (s.certifications ?? []).map((c) => ({ name: c.name || c.type, expiry: ymd(c.expiryDate) || null, expired: !!c.expiryDate && ymd(c.expiryDate) < today })),
        renewable: s.environmentalMetrics?.renewableEnergyUsage ?? null,
        recycling: s.environmentalMetrics?.wasteRecyclingRate ?? null,
        preferred: !!s.isPreferred,
        nextAssessment: ymd(s.nextAssessmentDate) || null,
      })),
  };
}
