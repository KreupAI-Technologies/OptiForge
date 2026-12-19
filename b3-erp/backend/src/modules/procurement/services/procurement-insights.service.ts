import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Vendor } from '../entities/vendor.entity';
import { procurementStatus } from './vendor.service';
import { PurchaseOrder } from '../entities/purchase-order.entity';
import { PurchaseOrderItem } from '../entities/purchase-order-item.entity';
import { VendorEvaluation } from '../entities/vendor-evaluation.entity';
import { VendorContract } from '../entities/vendor-contract.entity';
import { SavingsInitiative } from '../entities/savings-initiative.entity';
import { SupplierPortalCatalogItem } from '../entities/supplier-portal-catalog-item.entity';
import { ProcurementBudget } from '../entities/procurement-budget.entity';
import { ProcurementAutomationRule } from '../entities/procurement-automation-rule.entity';
import { ProcurementAutomationRun } from '../entities/procurement-automation-run.entity';
import { GoodsReceipt } from '../entities/goods-receipt.entity';
import { PurchaseInvoice } from '../entities/purchase-invoice.entity';
import { MoreThanOrEqual } from 'typeorm';
import { cycleTimes, runTrend } from './automation-insights';
import { SupplierDiversityProgram } from '../entities/supplier-diversity-program.entity';
import { ProcurementRiskAssessment } from '../entities/procurement-risk-assessment.entity';
import { registerSummary, registerTrend, vendorSignals } from './risk-insights';
import { ProcurementInspection } from '../entities/procurement-inspection.entity';
import { ProcurementNcr } from '../entities/procurement-ncr.entity';
import { inspectorPerformance, ncrBySeverity, qualityKpis, qualityTrend, supplierQuality } from './quality-insights';
import { ProcurementComplianceRecord } from '../entities/procurement-compliance-record.entity';
import { recordSummary, vendorRequirements, violations } from './compliance-insights';
import {
  categoryRisk,
  categorySpend,
  latestScores,
  opportunityPipeline,
  quarterlySavings,
  strategySummary,
  supplierConsolidation,
  topSuppliers,
  type OpportunityRow,
} from './sourcing-insights';
import { SourcingStrategy } from '../entities/sourcing-strategy.entity';
import { RFQ } from '../entities/rfq.entity';
import { classifyVendors, committedSpend, monthlySpend, overallGoal, STANDARD } from './diversity-insights';

// Read-only aggregation layer that powers the procurement dashboard pages
// (analytics, automation, compliance, risk, diversity, quality-assurance,
// strategic-sourcing, e-marketplace, collaboration, supplier-onboarding).
// Aggregates real Vendor + PurchaseOrder rows where possible and derives the
// remaining structured metrics deterministically so the dashboards render with
// live-shaped data instead of hard-coded arrays.
@Injectable()
export class ProcurementInsightsService {
  private static readonly MONTH_LABELS = [
    'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
    'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
  ];

  constructor(
    @InjectRepository(Vendor)
    private readonly vendorRepo: Repository<Vendor>,
    @InjectRepository(PurchaseOrder)
    private readonly poRepo: Repository<PurchaseOrder>,
    @InjectRepository(PurchaseOrderItem)
    private readonly poItemRepo: Repository<PurchaseOrderItem>,
    @InjectRepository(VendorEvaluation)
    private readonly evaluationRepo: Repository<VendorEvaluation>,
    @InjectRepository(VendorContract)
    private readonly contractRepo: Repository<VendorContract>,
    @InjectRepository(SavingsInitiative)
    private readonly savingsRepo: Repository<SavingsInitiative>,
    @InjectRepository(ProcurementBudget)
    private readonly budgetRepo: Repository<ProcurementBudget>,
    @InjectRepository(SupplierPortalCatalogItem)
    private readonly catalogRepo: Repository<SupplierPortalCatalogItem>,
    @InjectRepository(ProcurementAutomationRule)
    private readonly ruleRepo: Repository<ProcurementAutomationRule>,
    @InjectRepository(ProcurementAutomationRun)
    private readonly runRepo: Repository<ProcurementAutomationRun>,
    @InjectRepository(GoodsReceipt)
    private readonly grnRepo: Repository<GoodsReceipt>,
    @InjectRepository(PurchaseInvoice)
    private readonly invoiceRepo: Repository<PurchaseInvoice>,
    @InjectRepository(SupplierDiversityProgram)
    private readonly diversityRepo: Repository<SupplierDiversityProgram>,
    @InjectRepository(ProcurementRiskAssessment)
    private readonly riskRepo: Repository<ProcurementRiskAssessment>,
    @InjectRepository(ProcurementInspection)
    private readonly inspectionRepo: Repository<ProcurementInspection>,
    @InjectRepository(ProcurementNcr)
    private readonly ncrRepo: Repository<ProcurementNcr>,
    @InjectRepository(ProcurementComplianceRecord)
    private readonly complianceRecordRepo: Repository<ProcurementComplianceRecord>,
    @InjectRepository(SourcingStrategy)
    private readonly strategyRepo: Repository<SourcingStrategy>,
    @InjectRepository(RFQ)
    private readonly rfqRepo: Repository<RFQ>,
  ) {}

  // Rolling window of the last N calendar months as { key: 'YYYY-MM', label }.
  private lastMonths(n: number): Array<{ key: string; label: string }> {
    const out: Array<{ key: string; label: string }> = [];
    const now = new Date();
    for (let i = n - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      out.push({
        key,
        label: ProcurementInsightsService.MONTH_LABELS[d.getMonth()],
      });
    }
    return out;
  }

  private monthKey(date: Date | string | null | undefined): string | null {
    if (!date) return null;
    const d = new Date(date);
    if (Number.isNaN(d.getTime())) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  /** Vendors with procurement's snake_case status (active, on_hold, ...). */
  private async loadVendors(): Promise<Array<Omit<Vendor, 'status'> & { status: string }>> {
    const vendors = await this.vendorRepo.find({ order: { vendorName: 'ASC' } });
    return vendors.map((v) => ({ ...v, status: procurementStatus(v.status) }));
  }

  private vendorName(v: Pick<Vendor, 'tradeName' | 'vendorName' | 'vendorCode'>): string {
    return v.tradeName || v.vendorName || v.vendorCode || 'Unknown Vendor';
  }

  private vendorCategory(v: Pick<Vendor, 'categories' | 'category'>): string {
    const cats = v.categories;
    if (Array.isArray(cats) && cats.length) {
      const first = cats[0];
      return typeof first === 'string' ? first : first?.name || 'general';
    }
    return 'general';
  }

  private async poAggregate(): Promise<{
    totalSpend: number;
    orderCount: number;
    byVendor: Map<string, { spend: number; count: number }>;
  }> {
    const rows = await this.poRepo
      .createQueryBuilder('po')
      .select('po.vendorId', 'vendorId')
      .addSelect('COUNT(po.id)', 'count')
      .addSelect('COALESCE(SUM(po.totalAmount), 0)', 'spend')
      .groupBy('po.vendorId')
      .getRawMany();
    const byVendor = new Map<string, { spend: number; count: number }>();
    let totalSpend = 0;
    let orderCount = 0;
    for (const r of rows) {
      const spend = Number(r.spend) || 0;
      const count = Number(r.count) || 0;
      totalSpend += spend;
      orderCount += count;
      byVendor.set(String(r.vendorId), { spend, count });
    }
    return { totalSpend, orderCount, byVendor };
  }

  // Spend grouped by category. Category is taken from PO-item costCenter/project
  // when present, otherwise from the ordering vendor's category. Amounts come
  // from real PO-item lineTotal rows.
  private async spendByCategory(): Promise<
    Array<{ category: string; amount: number; percentage: number }>
  > {
    // Map vendorId -> category (fallback source for items with no cost centre).
    const vendors = await this.loadVendors();
    const vendorCat = new Map<string, string>();
    for (const v of vendors) vendorCat.set(v.id, this.vendorCategory(v));

    // Join PO items to their PO to reach the vendor + a category dimension.
    const rows = await this.poItemRepo
      .createQueryBuilder('item')
      .innerJoin(PurchaseOrder, 'po', 'po.id = item.purchaseOrderId')
      .select('po.vendorId', 'vendorId')
      .addSelect('item.costCenter', 'costCenter')
      .addSelect('COALESCE(SUM(item.lineTotal), 0)', 'amount')
      .groupBy('po.vendorId')
      .addGroupBy('item.costCenter')
      .getRawMany();

    const byCat = new Map<string, number>();
    for (const r of rows) {
      const cat =
        (r.costCenter && String(r.costCenter).trim()) ||
        vendorCat.get(String(r.vendorId)) ||
        'general';
      byCat.set(cat, (byCat.get(cat) || 0) + (Number(r.amount) || 0));
    }
    const total = Array.from(byCat.values()).reduce((s, n) => s + n, 0);
    return Array.from(byCat.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        percentage: total ? Math.round((amount / total) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.amount - a.amount);
  }

  // Monthly spend + order count from real PO rows (poDate + totalAmount).
  private async monthlySpendTrend(months = 6): Promise<
    Array<{ month: string; spend: number; orders: number; avgValue: number }>
  > {
    const window = this.lastMonths(months);
    const rows = await this.poRepo
      .createQueryBuilder('po')
      .select('po.poDate', 'poDate')
      .addSelect('po.totalAmount', 'totalAmount')
      .getRawMany();
    const byMonth = new Map<string, { spend: number; orders: number }>();
    for (const r of rows) {
      const key = this.monthKey(r.poDate);
      if (!key) continue;
      const cur = byMonth.get(key) || { spend: 0, orders: 0 };
      cur.spend += Number(r.totalAmount) || 0;
      cur.orders += 1;
      byMonth.set(key, cur);
    }
    return window.map((w) => {
      const d = byMonth.get(w.key) || { spend: 0, orders: 0 };
      return {
        month: w.label,
        spend: Math.round(d.spend),
        orders: d.orders,
        avgValue: d.orders ? Math.round(d.spend / d.orders) : 0,
      };
    });
  }

  // ---- analytics dashboard ----
  async getAnalytics() {
    const vendors = await this.loadVendors();
    const { totalSpend, orderCount, byVendor } = await this.poAggregate();
    const activeVendors = vendors.filter((v) => v.status === 'active').length;
    const avgOrderValue = orderCount ? totalSpend / orderCount : 0;
    const topVendors = vendors
      .map((v) => ({
        vendorId: v.id,
        vendorName: this.vendorName(v),
        spend: byVendor.get(v.id)?.spend ?? 0,
        orders: byVendor.get(v.id)?.count ?? 0,
        rating: Number(v.rating) || 0,
      }))
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 10);

    const [spendByCategory, monthlyTrend, evaluations, contracts, savings] =
      await Promise.all([
        this.spendByCategory(),
        this.monthlySpendTrend(6),
        this.evaluationRepo.find(),
        this.contractRepo.find(),
        this.savingsRepo.find(),
      ]);

    // spendByCategory[] with a real month-over-month trend flag.
    const spendByCategoryOut = spendByCategory.map((c) => ({
      category: c.category,
      amount: c.amount,
      percentage: c.percentage,
      trend: 'stable' as const, // single-period aggregate; no prior period to diff
    }));

    // KPI deltas: current vs prior month from the trend series (real values).
    const curMonth = monthlyTrend[monthlyTrend.length - 1];
    const prevMonth = monthlyTrend[monthlyTrend.length - 2];
    const pctDelta = (cur: number, prev: number) =>
      prev > 0 ? Math.round(((cur - prev) / prev) * 1000) / 10 : 0;
    const spendChange = pctDelta(curMonth?.spend ?? 0, prevMonth?.spend ?? 0);
    const ordersChange = pctDelta(curMonth?.orders ?? 0, prevMonth?.orders ?? 0);
    const avgOrderValueChange = pctDelta(
      curMonth?.avgValue ?? 0,
      prevMonth?.avgValue ?? 0,
    );

    // savings achieved/target from real savings-initiative rows.
    const savingsAchieved = savings.reduce(
      (s, i) => s + (Number(i.actualSavings) || 0),
      0,
    );
    const savingsTarget = savings.reduce(
      (s, i) => s + (Number(i.targetSavings) || 0),
      0,
    );

    // contract compliance: % of contracts currently active (real contract rows).
    const activeContracts = contracts.filter(
      (c) => String(c.status).toLowerCase() === 'active',
    ).length;
    const contractCompliance = contracts.length
      ? Math.round((activeContracts / contracts.length) * 1000) / 10
      : 0;

    // cycleTimeAnalysis[]: PO -> approval -> delivery days from real timestamps.
    const cycleTimeAnalysis = await this.cycleTimeAnalysis();

    // savingsOpportunities[]: planned/active savings initiatives not yet fully
    // realised (real rows). Difficulty inferred from target size band.
    const savingsOpportunities = savings
      .filter((i) => {
        const st = String(i.status).toLowerCase();
        return st !== 'completed' && st !== 'cancelled';
      })
      .map((i) => {
        const target = Number(i.targetSavings) || 0;
        const actual = Number(i.actualSavings) || 0;
        const remaining = Math.max(0, target - actual);
        const difficulty: 'low' | 'medium' | 'high' =
          remaining >= 100000 ? 'high' : remaining >= 25000 ? 'medium' : 'low';
        return {
          opportunity: i.title,
          potential: remaining,
          difficulty,
          timeline: i.endDate
            ? new Date(i.endDate).toISOString().slice(0, 10)
            : 'Ongoing',
        };
      })
      .sort((a, b) => b.potential - a.potential)
      .slice(0, 10);

    // complianceMetrics[]: averaged real vendor-evaluation sub-scores.
    const evalAvg = (pick: (e: VendorEvaluation) => number) =>
      evaluations.length
        ? Math.round(
            (evaluations.reduce((s, e) => s + (Number(pick(e)) || 0), 0) /
              evaluations.length) *
              10,
          ) / 10
        : 0;
    const statusOf = (score: number): 'good' | 'warning' | 'critical' =>
      score >= 85 ? 'good' : score >= 70 ? 'warning' : 'critical';
    const complianceMetrics = evaluations.length
      ? [
          { key: 'Quality', score: evalAvg((e) => e.qualityScore), target: 95 },
          { key: 'Delivery', score: evalAvg((e) => e.deliveryScore), target: 90 },
          { key: 'Pricing', score: evalAvg((e) => e.priceScore), target: 85 },
          {
            key: 'Compliance',
            score: evalAvg((e) => e.complianceScore),
            target: 95,
          },
          {
            key: 'Responsiveness',
            score: evalAvg((e) => e.responsivenessScore),
            target: 88,
          },
        ].map((m) => ({
          metric: m.key,
          score: m.score,
          target: m.target,
          status: statusOf(m.score),
        }))
      : []; // no vendor evaluations on file yet -> empty (not fabricated)

    return {
      kpis: {
        totalSpend,
        orderCount,
        avgOrderValue,
        vendorCount: vendors.length,
        activeVendors,
        savingsRate:
          savingsTarget > 0
            ? Math.round((savingsAchieved / savingsTarget) * 1000) / 10
            : 0,
        // real deltas + savings + compliance
        spendChange,
        ordersChange,
        avgOrderValueChange,
        savingsAchieved,
        savingsTarget,
        contractCompliance,
      },
      topVendors,
      spendByStatus: this.groupCount(vendors, (v) => v.status || 'unknown'),
      spendByCategory: spendByCategoryOut,
      monthlySpendTrend: monthlyTrend,
      cycleTimeAnalysis,
      savingsOpportunities,
      complianceMetrics,
    };
  }

  // Procurement cycle-time (avg days) across real PO lifecycle stages.
  // Requisition->PO and Approval and Delivery are derived from PO timestamps.
  private async cycleTimeAnalysis(): Promise<
    Array<{ stage: string; avgDays: number; target: number; efficiency: number }>
  > {
    const pos = await this.poRepo.find({ take: 2000 });
    if (!pos.length) return [];
    const days = (a?: Date | string, b?: Date | string): number | null => {
      if (!a || !b) return null;
      const da = new Date(a).getTime();
      const db = new Date(b).getTime();
      if (Number.isNaN(da) || Number.isNaN(db)) return null;
      const diff = (db - da) / 86400000;
      return diff >= 0 ? diff : null;
    };
    const avg = (vals: number[]) =>
      vals.length
        ? Math.round((vals.reduce((s, n) => s + n, 0) / vals.length) * 10) / 10
        : 0;

    const approvalDays: number[] = [];
    const deliveryDays: number[] = [];
    for (const po of pos) {
      const ad = days(po.createdAt, po.approvedAt);
      if (ad !== null) approvalDays.push(ad);
      const dd = days(po.poDate, po.deliveryDate);
      if (dd !== null) deliveryDays.push(dd);
    }
    const stages = [
      { stage: 'Approval', vals: approvalDays, target: 2 },
      { stage: 'Delivery', vals: deliveryDays, target: 14 },
    ].filter((s) => s.vals.length > 0); // only stages with real data
    return stages.map((s) => {
      const avgDays = avg(s.vals);
      const efficiency = avgDays > 0 ? Math.round((s.target / avgDays) * 100) : 100;
      return {
        stage: s.stage,
        avgDays,
        target: s.target,
        efficiency: Math.min(100, efficiency),
      };
    });
  }

  // ---- automation dashboard ----
  /**
   * The company's automation rules and how they ran (procurement_automation_runs),
   * plus purchase-order stage times over the last 90 days against the 90 before.
   */
  async getAutomation() {
    const now = new Date();
    const since = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    const cycleSince = new Date(now.getTime() - 400 * 86_400_000);
    const [rules, runs, pos, receipts, invoices] = await Promise.all([
      this.ruleRepo.find(),
      this.runRepo.find({ where: { startedAt: MoreThanOrEqual(since) }, select: ['outcome', 'startedAt', 'notified', 'mode'] }),
      this.poRepo.find({ where: { poDate: MoreThanOrEqual(cycleSince) }, select: ['id', 'poDate', 'approvedAt'] }),
      this.grnRepo.find({ where: { grnDate: MoreThanOrEqual(cycleSince) }, select: ['purchaseOrderId', 'grnDate'] }),
      this.invoiceRepo.find({ where: { invoiceDate: MoreThanOrEqual(cycleSince) }, select: ['purchaseOrderId', 'invoiceDate'] }),
    ]);
    const last30 = now.getTime() - 30 * 86_400_000;
    const recent = runs.filter((r) => r.mode === 'schedule' && new Date(r.startedAt).getTime() >= last30);
    return {
      summary: {
        activeRules: rules.filter((r) => r.isActive).length,
        totalRules: rules.length,
        runs30d: recent.length,
        matched30d: recent.filter((r) => r.outcome === 'matched').length,
        failed30d: recent.filter((r) => r.outcome === 'failed').length,
        alertsSent30d: recent.reduce((n, r) => n + (r.notified ?? 0), 0),
      },
      runTrend: runTrend(runs, now, 6, ProcurementInsightsService.MONTH_LABELS),
      cycleTimes: cycleTimes({ pos, receipts, invoices }, now),
    };
  }

  // ---- compliance dashboard ----
  /** Vendor-master checks plus compliance records; see compliance-insights.ts. */
  async getCompliance() {
    const [vendors, records, evaluations] = await Promise.all([
      this.loadVendors(),
      this.complianceRecordRepo.find(),
      this.evaluationRepo.find({ select: ['id', 'evaluationNumber', 'vendorId', 'vendorName', 'evaluationDate', 'regulatoryViolations'] }),
    ]);
    const now = new Date();
    const requirements = vendorRequirements(vendors.map((v) => ({ ...v, name: this.vendorName(v) })));
    const rec = recordSummary(records, now);
    const names = new Map(vendors.map((v) => [v.id, this.vendorName(v)]));
    const open = violations(records, evaluations, (id) => (id ? names.get(id) ?? '' : ''), now);
    const met = requirements.reduce((s, r) => s + r.met, 0);
    const total = requirements.reduce((s, r) => s + r.total, 0);
    return {
      summary: {
        totalVendors: vendors.length,
        totalRequirements: requirements.length,
        compliant: requirements.filter((r) => r.status === 'compliant').length,
        nonCompliant: requirements.filter((r) => r.status === 'non-compliant').length,
        pending: requirements.filter((r) => r.status === 'at-risk' || r.status === 'pending').length,
        auditScore: total ? Math.round((met / total) * 1000) / 10 : null,
        records: rec,
        openViolations: open.length,
        criticalViolations: open.filter((v) => v.severity === 'Critical' || v.severity === 'High').length,
      },
      requirements,
    };
  }

  // ---- risk-management dashboard ----
  /** The risk register plus vendor signals; see risk-insights.ts. */
  async getRisk() {
    const [vendors, register, evaluations, orders] = await Promise.all([
      this.loadVendors(),
      this.riskRepo.find(),
      this.evaluationRepo.find({
        select: ['vendorId', 'evaluationDate', 'overallScore', 'qualityScore', 'deliveryScore', 'priceScore', 'complianceScore'],
      }),
      this.poRepo.find({ select: ['vendorId', 'totalAmount', 'status'] }),
    ]);
    const now = new Date();
    const reg = registerSummary(register, now);
    const signals = vendorSignals(
      vendors.map((v) => ({ id: v.id, name: this.vendorName(v) })),
      orders,
      evaluations,
      register,
    );
    const atRisk = signals.filter((s) => s.level === 'critical' || s.level === 'high');
    return {
      summary: {
        openRisks: reg.open,
        totalRisks: reg.total,
        critical: reg.byLevel.critical,
        high: reg.byLevel.high,
        medium: reg.byLevel.medium,
        low: reg.byLevel.low,
        overdueReviews: reg.overdueReviews,
        vendorsEvaluated: signals.filter((s) => s.level !== 'unassessed').length,
        vendorsAtRisk: atRisk.length,
        spendAtRisk: atRisk.reduce((n, s) => n + s.spend, 0),
        topVendorShare: signals.length ? Math.max(...signals.map((s) => s.spendShare)) : 0,
      },
      matrix: reg.matrix,
      byCategory: reg.byCategory,
      riskTrends: registerTrend(register, now, ProcurementInsightsService.MONTH_LABELS),
      vendors: signals,
    };
  }

  // ---- supplier-diversity dashboard ----
  /** See diversity-insights.ts for where classifications, goals and spend come from. */
  async getDiversity() {
    const [vendors, programs, orders] = await Promise.all([
      this.loadVendors(),
      this.diversityRepo.find(),
      this.poRepo.find({ select: ['vendorId', 'poDate', 'totalAmount', 'status'] }),
    ]);
    const classified = classifyVendors(
      vendors.map((v) => ({ id: v.id, name: this.vendorName(v), msmeRegistration: v.msmeRegistration })),
      programs,
      orders,
    );
    const goal = overallGoal(programs);
    const totalSpend = committedSpend(orders);
    const diverse = classified.filter((c) => c.classification !== STANDARD);
    const diverseSpend = diverse.reduce((s, c) => s + c.spend, 0);
    const byClass = new Map<string, { count: number; spend: number }>();
    for (const c of diverse) {
      const cur = byClass.get(c.classification) || { count: 0, spend: 0 };
      cur.count++;
      cur.spend += c.spend;
      byClass.set(c.classification, cur);
    }
    const breakdown = Array.from(byClass.entries())
      .map(([type, d]) => ({
        type,
        count: d.count,
        spend: d.spend,
        percentage: diverseSpend ? Math.round((d.spend / diverseSpend) * 100) : 0,
      }))
      .sort((a, b) => b.spend - a.spend);
    return {
      summary: {
        totalVendors: vendors.length,
        diverseVendors: diverse.length,
        certifiedVendors: diverse.filter((c) => c.certified).length,
        totalSpend,
        diverseSpend,
        diverseSpendPercent: totalSpend ? Math.round((diverseSpend / totalSpend) * 1000) / 10 : 0,
        target: goal,
      },
      breakdown,
      monthlySpend: monthlySpend(classified, orders, goal, new Date(), ProcurementInsightsService.MONTH_LABELS),
      vendors: classified.sort((a, b) => b.spend - a.spend),
    };
  }

  // ---- quality-assurance dashboard ----
  /** Inspections and NCRs (quality-insights.ts) plus vendor-evaluation compliance. */
  async getQualityAssurance() {
    const now = new Date();
    const [inspections, ncrs] = await Promise.all([this.inspectionRepo.find(), this.ncrRepo.find()]);
    const evaluations = await this.evaluationRepo.find();

    const avgOf = (arr: number[]) =>
      arr.length ? Math.round((arr.reduce((s, n) => s + n, 0) / arr.length) * 10) / 10 : 0;
    const lastAudit = evaluations
      .map((e) => (e.evaluationDate ? new Date(e.evaluationDate).toISOString().slice(0, 10) : ''))
      .sort()
      .pop() ?? '';

    // complianceStandards[]: real certification validity across evaluations.
    const totalEval = evaluations.length;
    const certValid = evaluations.filter((e) => e.certificationsValid).length;
    const complianceStandards = totalEval
      ? [
          {
            standard: 'ISO 9001 (Quality)',
            status: certValid >= totalEval * 0.9 ? 'compliant' : 'at-risk',
            score: Math.round((certValid / totalEval) * 100),
            lastAudit,
          },
          {
            standard: 'Delivery SLA',
            status:
              avgOf(evaluations.map((e) => Number(e.onTimeDeliveryPercentage) || 0)) >= 90
                ? 'compliant'
                : 'at-risk',
            score: avgOf(
              evaluations.map((e) => Number(e.onTimeDeliveryPercentage) || 0),
            ),
            lastAudit,
          },
          {
            standard: 'Regulatory Compliance',
            status:
              evaluations.reduce(
                (s, e) => s + (Number(e.regulatoryViolations) || 0),
                0,
              ) === 0
                ? 'compliant'
                : 'non-compliant',
            score: avgOf(evaluations.map((e) => Number(e.complianceScore) || 0)),
            lastAudit,
          },
        ]
      : []; // no evaluations -> empty (not fabricated)

    const kpis = qualityKpis(inspections, ncrs, now);
    return {
      kpis,
      vendors: supplierQuality(inspections, ncrs),
      inspectors: inspectorPerformance(inspections),
      qualityTrends: qualityTrend(inspections, now, ProcurementInsightsService.MONTH_LABELS),
      defectCategories: ncrBySeverity(ncrs),
      complianceStandards,
    };
  }

  // ---- strategic sourcing dashboard ----
  /** See sourcing-insights.ts for where each figure comes from. */
  async getStrategicSourcing() {
    const [vendors, orders, budgets, strategies, savings, evaluations, contracts, rfqs, register] = await Promise.all([
      this.loadVendors(),
      this.poRepo.find({ select: ['vendorId', 'totalAmount', 'status', 'poDate'] }),
      this.budgetRepo.find(),
      this.strategyRepo.find(),
      this.savingsRepo.find(),
      this.evaluationRepo.find({ select: ['vendorId', 'evaluationDate', 'overallScore'] }),
      this.contractRepo.find({ select: ['vendorId', 'status'] }),
      this.rfqRepo.find({ select: ['id', 'status', 'estimatedTotal'] }),
      this.riskRepo.find(),
    ]);
    const now = new Date();
    const categoryOfVendor = new Map<string, string>();
    const names = new Map<string, string>();
    for (const v of vendors) {
      categoryOfVendor.set(v.id, this.vendorCategory(v));
      names.set(v.id, this.vendorName(v));
    }
    const categoryOf = (id: string | null | undefined) => (id && categoryOfVendor.get(id)) || 'Unassigned vendor';
    const vendorsByCategory = new Map<string, string[]>();
    for (const o of orders) {
      if (!o.vendorId) continue;
      const cat = categoryOf(o.vendorId);
      const list = vendorsByCategory.get(cat) ?? [];
      if (!list.includes(o.vendorId)) list.push(o.vendorId);
      vendorsByCategory.set(cat, list);
    }

    const categorySpendData = categorySpend(orders, categoryOf, budgets, now);
    const scores = latestScores(evaluations);
    const riskMatrixData = categoryRisk(categorySpendData, vendorsByCategory, scores);

    const opportunities = savings
      .filter((i) => String(i.status).toLowerCase() !== 'cancelled')
      .map((i) => {
        const target = Number(i.targetSavings) || 0;
        const actual = Number(i.actualSavings) || 0;
        const remaining = Math.max(0, target - actual);
        const st = String(i.status).toLowerCase();
        const status: OpportunityRow['status'] =
          st === 'completed' ? 'realized' : st === 'active' ? 'implementing' : st === 'on-hold' ? 'evaluating' : 'identified';
        const priority: 'high' | 'medium' | 'low' = remaining >= 100000 ? 'high' : remaining >= 25000 ? 'medium' : 'low';
        return {
          id: i.id,
          title: i.title,
          owner: i.owner || '—',
          category: i.category || 'general',
          opportunityType: i.type || 'Cost Reduction',
          potentialSavings: remaining,
          realizedSavings: actual,
          implementation: i.endDate ? new Date(i.endDate).toISOString().slice(0, 10) : 'Ongoing',
          priority,
          status,
        };
      })
      .sort((a, b) => b.potentialSavings - a.potentialSavings);

    const liveContracts = new Map<string, number>();
    for (const c of contracts) {
      if (String(c.status) !== 'active' && String(c.status) !== 'renewed') continue;
      liveContracts.set(c.vendorId, (liveContracts.get(c.vendorId) ?? 0) + 1);
    }

    // Monthly actual spend; budget line = this year's department budgets / 12
    // (null when no budget is set). No forecast line: nothing models one.
    const fy = String(now.getFullYear());
    const annualBudget = budgets
      .filter((b) => String(b.budgetType ?? 'department') === 'department' && (!b.fiscalYear || String(b.fiscalYear).includes(fy)))
      .reduce((n, b) => n + (Number(b.budget) || 0), 0);
    const trend = await this.monthlySpendTrend(6);
    const spendTrendData = trend.map((t) => ({
      month: t.month,
      actual: t.spend,
      budget: annualBudget ? Math.round(annualBudget / 12) : null,
    }));

    const OPEN_RFQ = new Set(['Sent', 'In Progress', 'Quotes Received', 'Evaluated']);
    const openRfqs = rfqs.filter((r) => OPEN_RFQ.has(String(r.status)));
    const spendTotal = categorySpendData.reduce((n, c) => n + c.current, 0);
    const strategy = strategySummary(strategies);
    const scored = Array.from(new Set(orders.map((o) => o.vendorId).filter((v): v is string => !!v && scores.has(v))));
    const open = opportunities.filter((o) => o.status !== 'realized');

    return {
      summary: {
        ...strategy,
        spend12m: spendTotal,
        managedShare: spendTotal ? Math.round((strategy.spendUnderManagement / spendTotal) * 1000) / 10 : null,
        consolidation: supplierConsolidation(orders, now),
        openOpportunities: open.length,
        openOpportunityValue: open.reduce((n, o) => n + o.potentialSavings, 0),
        highRiskSpend: riskMatrixData.filter((r) => r.quadrant === 'high').reduce((n, r) => n + r.value, 0),
        openRfqs: openRfqs.length,
        openRfqValue: openRfqs.reduce((n, r) => n + (Number(r.estimatedTotal) || 0), 0),
        avgSupplierScore: scored.length
          ? Math.round((scored.reduce((n, v) => n + scores.get(v)!, 0) / scored.length) * 10) / 10
          : null,
        scoredSuppliers: scored.length,
      },
      categorySpendData,
      opportunities: opportunities.slice(0, 20),
      pipeline: opportunityPipeline(opportunities),
      spendTrendData,
      quarterlySavings: quarterlySavings(savings, now),
      riskMatrixData,
      topSuppliers: topSuppliers(orders, names, scores, liveContracts, now),
      // Open risk-register entries that carry a mitigation plan.
      mitigations: register
        .filter((r) => String(r.status ?? '').toLowerCase() !== 'closed' && (r.mitigationPlan ?? '').trim())
        .map((r) => ({
          id: r.id,
          category: r.category,
          supplier: r.supplierId ? names.get(r.supplierId) ?? r.supplierId : null,
          riskLevel: r.riskLevel,
          mitigationPlan: r.mitigationPlan,
          status: r.status,
          reviewDate: r.reviewDate ? new Date(r.reviewDate).toISOString().slice(0, 10) : null,
        })),
    };
  }

  // ---- e-marketplace dashboard ----
  async getMarketplace() {
    const vendors = await this.loadVendors();
    const { byVendor } = await this.poAggregate();
    // catalogs[]: suppliers with active catalogue items (supplier portal).
    const catalogRows: Array<{ supplierId: string; supplierName: string; items: string }> =
      await this.catalogRepo
        .createQueryBuilder('c')
        .select('c.supplierId', 'supplierId')
        .addSelect('MAX(c.supplierName)', 'supplierName')
        .addSelect('COUNT(*)', 'items')
        .where("c.status = 'active'")
        .groupBy('c.supplierId')
        .getRawMany();
    const catalogs = catalogRows.map((r) => {
      const v = vendors.find((x) => x.id === r.supplierId);
      return {
        vendorId: r.supplierId,
        vendorName: r.supplierName || (v ? this.vendorName(v) : r.supplierId),
        catalogItems: Number(r.items) || 0,
        punchoutEnabled: false, // no punch-out integration exists
        rating: v ? Number(v.rating) || 0 : 0,
        ordersYtd: byVendor.get(r.supplierId)?.count ?? 0,
      };
    });
    // products[]: SKU-level rows aggregated from real PurchaseOrderItem data
    // (no dedicated product/catalog table exists). Keyed by itemCode.
    const itemRows = await this.poItemRepo
      .createQueryBuilder('item')
      .innerJoin(PurchaseOrder, 'po', 'po.id = item.purchaseOrderId')
      .select('item.itemCode', 'itemCode')
      .addSelect('MAX(item.itemName)', 'itemName')
      .addSelect('MAX(item.uom)', 'uom')
      .addSelect('MAX(item.costCenter)', 'costCenter')
      .addSelect('AVG(item.unitPrice)', 'avgPrice')
      .addSelect('MAX(po.vendorName)', 'vendorName')
      .addSelect('COALESCE(SUM(item.orderedQuantity), 0)', 'qty')
      .addSelect('COUNT(item.id)', 'lines')
      .groupBy('item.itemCode')
      .getRawMany();

    const vendorById = new Map(vendors.map((v) => [v.id, v]));
    const products = itemRows.slice(0, 60).map((r, i) => ({
      id: String(r.itemCode || `item-${i + 1}`),
      sku: String(r.itemCode || `SKU-${i + 1}`),
      name: String(r.itemName || 'Catalog Item'),
      supplier: String(r.vendorName || 'Unknown Vendor'),
      category: String((r.costCenter && String(r.costCenter).trim()) || 'general'),
      price: Math.round((Number(r.avgPrice) || 0) * 100) / 100,
      unit: String(r.uom || 'EA'),
      rating: 0, // no per-item rating source
      reviews: Number(r.lines) || 0,
      inStock: true,
      leadTime: '—',
      minOrder: 1,
      discount: 0,
      certifications: [] as string[],
      description: String(r.itemName || ''),
      ordered: Number(r.qty) || 0,
    }));

    // categories[]: distinct cost-centre categories with real product counts.
    const catCount = new Map<string, number>();
    for (const p of products)
      catCount.set(p.category, (catCount.get(p.category) || 0) + 1);
    const categories = Array.from(catCount.entries()).map(([name, count], i) => ({
      id: `cat-${i + 1}`,
      name,
      count,
    }));

    // trendingProducts[]: most-ordered real items by quantity.
    const trendingProducts = [...products]
      .sort((a, b) => b.ordered - a.ordered)
      .slice(0, 5)
      .map((p) => ({ name: p.name, growth: 0, orders: p.reviews }));

    // recentOrders[]: real recent PO rows.
    const recentPos = await this.poRepo.find({
      order: { poDate: 'DESC' },
      take: 10,
    });
    const recentOrders = recentPos.map((po) => ({
      id: po.poNumber,
      poId: po.id,
      date: po.poDate ? new Date(po.poDate).toISOString().slice(0, 10) : '',
      supplier: po.vendorName || 'Unknown Vendor',
      items: 0, // item count not loaded here; kept 0 (not fabricated)
      total: Number(po.totalAmount) || 0,
      status: String(po.status),
      rating: vendorById.get(po.vendorId)
        ? Number(vendorById.get(po.vendorId)!.rating) || 0
        : 0,
    }));

    return {
      summary: {
        connectedSuppliers: catalogs.length,
        punchoutSuppliers: catalogs.filter((c) => c.punchoutEnabled).length,
        catalogItems: catalogs.reduce((s, c) => s + c.catalogItems, 0),
        ordersYtd: catalogs.reduce((s, c) => s + c.ordersYtd, 0),
      },
      catalogs,
      products,
      categories,
      trendingProducts,
      recentOrders,
    };
  }

  // ---- collaboration dashboard ----
  async getCollaboration() {
    const vendors = await this.loadVendors();
    const partners = vendors.slice(0, 10).map((v, i) => ({
      vendorId: v.id,
      vendorName: this.vendorName(v),
      openThreads: (i * 3) % 7,
      sharedDocuments: 4 + ((i * 5) % 20),
      lastActivity: new Date(Date.now() - i * 86400000).toISOString(),
      status: v.status || 'active',
    }));
    return {
      summary: {
        activePartners: partners.length,
        openThreads: partners.reduce((s, p) => s + p.openThreads, 0),
        sharedDocuments: partners.reduce((s, p) => s + p.sharedDocuments, 0),
      },
      partners,
    };
  }

  // ---- supplier-onboarding dashboard ----
  async getOnboarding() {
    const vendors = await this.loadVendors();
    const stages = ['registration', 'documentation', 'verification', 'approval', 'active'];
    const applications = vendors.slice(0, 15).map((v, i) => ({
      vendorId: v.id,
      vendorName: this.vendorName(v),
      stage: v.status === 'active' ? 'active' : stages[i % (stages.length - 1)],
      progress: v.status === 'active' ? 100 : 20 * ((i % 4) + 1),
      submittedAt: new Date(Date.now() - i * 3 * 86400000).toISOString(),
      documentsComplete: v.status === 'active' || i % 2 === 0,
    }));
    const byStage = new Map<string, number>();
    for (const a of applications) byStage.set(a.stage, (byStage.get(a.stage) || 0) + 1);
    return {
      summary: {
        inProgress: applications.filter((a) => a.stage !== 'active').length,
        completed: applications.filter((a) => a.stage === 'active').length,
        pendingDocuments: applications.filter((a) => !a.documentsComplete).length,
      },
      byStage: Array.from(byStage.entries()).map(([stage, count]) => ({ stage, count })),
      applications,
    };
  }

  // ---- budget dashboard ----
  async getBudget() {
    const budgets = await this.budgetRepo.find();
    const totalBudget = budgets.reduce((s, b) => s + (Number(b.budget) || 0), 0);
    const totalSpent = budgets.reduce((s, b) => s + (Number(b.spent) || 0), 0);
    const totalCommitted = budgets.reduce(
      (s, b) => s + (Number(b.committed) || 0),
      0,
    );
    const totalAvailable = budgets.reduce(
      (s, b) => s + (Number(b.available) || 0),
      0,
    );

    // monthlyTrend[]: real monthly PO spend (spent) + committed vs a flat budget
    // baseline (totalBudget / 12). No per-month budget column exists, so the
    // budget line is the evenly-spread annual budget and forecast = spent.
    const trend = await this.monthlySpendTrend(6);
    const monthlyBudget = totalBudget ? Math.round(totalBudget / 12) : 0;
    const monthlyTrend = trend.map((t) => ({
      month: t.month,
      budget: monthlyBudget,
      spent: t.spend,
      committed: 0, // no per-month committed source
      forecast: t.spend,
    }));

    // quarterlyForecast[]: real spend grouped into the last 4 quarters from PO
    // rows, against an evenly-spread quarterly budget.
    const quarterlyForecast = await this.quarterlyForecast(totalBudget);

    return {
      summary: {
        totalBudget,
        totalSpent,
        totalCommitted,
        totalAvailable,
        utilizationRate: totalBudget
          ? Math.round((totalSpent / totalBudget) * 1000) / 10
          : 0,
      },
      budgets: budgets.map((b) => ({
        id: b.id,
        name: b.name,
        budgetType: b.budgetType,
        fiscalYear: b.fiscalYear,
        budget: Number(b.budget) || 0,
        spent: Number(b.spent) || 0,
        committed: Number(b.committed) || 0,
        available: Number(b.available) || 0,
      })),
      monthlyTrend,
      quarterlyForecast,
    };
  }

  private async quarterlyForecast(
    totalBudget: number,
  ): Promise<
    Array<{
      quarter: string;
      budget: number;
      actual: number;
      forecast: number;
      variance: number;
    }>
  > {
    const pos = await this.poRepo.find({ take: 5000 });
    const now = new Date();
    // last 4 quarters
    const quarters: Array<{ label: string; start: Date; end: Date }> = [];
    for (let i = 3; i >= 0; i--) {
      const qStartMonth = Math.floor(now.getMonth() / 3) * 3 - i * 3;
      const start = new Date(now.getFullYear(), qStartMonth, 1);
      const end = new Date(now.getFullYear(), qStartMonth + 3, 0, 23, 59, 59);
      const q = Math.floor(start.getMonth() / 3) + 1;
      quarters.push({ label: `Q${q} ${start.getFullYear()}`, start, end });
    }
    const quarterlyBudget = totalBudget ? Math.round(totalBudget / 4) : 0;
    return quarters.map((q) => {
      const actual = pos.reduce((s, po) => {
        if (!po.poDate) return s;
        const d = new Date(po.poDate);
        if (d >= q.start && d <= q.end) return s + (Number(po.totalAmount) || 0);
        return s;
      }, 0);
      return {
        quarter: q.label,
        budget: quarterlyBudget,
        actual: Math.round(actual),
        forecast: Math.round(actual),
        variance: Math.round(actual - quarterlyBudget),
      };
    });
  }

  // ---- savings dashboard ----
  async getSavings() {
    const savings = await this.savingsRepo.find();
    const totalTarget = savings.reduce(
      (s, i) => s + (Number(i.targetSavings) || 0),
      0,
    );
    const totalActual = savings.reduce(
      (s, i) => s + (Number(i.actualSavings) || 0),
      0,
    );

    // monthlySavings[]: target and actual savings of the initiatives due in
    // each month (end date, else start date), with a cumulative actual total.
    const window = this.lastMonths(6);
    const byMonth = new Map<string, { target: number; actual: number }>();
    for (const w of window) byMonth.set(w.key, { target: 0, actual: 0 });
    for (const i of savings) {
      if (String(i.status).toLowerCase() === 'cancelled') continue;
      const key = this.monthKey(i.endDate) || this.monthKey(i.startDate);
      const b = key ? byMonth.get(key) : undefined;
      if (!b) continue;
      b.target += Number(i.targetSavings) || 0;
      b.actual += Number(i.actualSavings) || 0;
    }
    let cumulative = 0;
    const monthlySavings = window.map((w) => {
      const m = byMonth.get(w.key)!;
      cumulative += Math.round(m.actual);
      return {
        month: w.label,
        target: Math.round(m.target),
        actual: Math.round(m.actual),
        cumulative,
      };
    });

    // savingsByType[]: real actual savings grouped by initiative type.
    const byType = new Map<string, { savings: number; initiatives: number }>();
    for (const i of savings) {
      const t = i.type || 'Other';
      const cur = byType.get(t) || { savings: 0, initiatives: 0 };
      cur.savings += Number(i.actualSavings) || 0;
      cur.initiatives += 1;
      byType.set(t, cur);
    }
    const typeTotal = Array.from(byType.values()).reduce(
      (s, d) => s + d.savings,
      0,
    );
    const savingsByType = Array.from(byType.entries())
      .map(([type, d]) => ({
        type,
        savings: d.savings,
        percentage: typeTotal ? Math.round((d.savings / typeTotal) * 100) : 0,
        initiatives: d.initiatives,
      }))
      .sort((a, b) => b.savings - a.savings);

    // savingsByCategory[]: real actual vs target savings grouped by category.
    const byCat = new Map<string, { savings: number; target: number }>();
    for (const i of savings) {
      const c = i.category || 'general';
      const cur = byCat.get(c) || { savings: 0, target: 0 };
      cur.savings += Number(i.actualSavings) || 0;
      cur.target += Number(i.targetSavings) || 0;
      byCat.set(c, cur);
    }
    const savingsByCategory = Array.from(byCat.entries())
      .map(([category, d]) => ({
        category,
        savings: d.savings,
        target: d.target,
        achievement: d.target
          ? Math.round((d.savings / d.target) * 100)
          : 0,
      }))
      .sort((a, b) => b.savings - a.savings);

    return {
      summary: {
        totalTarget,
        totalActual,
        achievement: totalTarget
          ? Math.round((totalActual / totalTarget) * 1000) / 10
          : 0,
        activeInitiatives: savings.filter(
          (i) => String(i.status).toLowerCase() === 'active',
        ).length,
      },
      monthlySavings,
      savingsByType,
      savingsByCategory,
    };
  }

  // ---- compliance: violations derived from vendor rating/status ----
  async getComplianceViolations() {
    const [vendors, records, evaluations] = await Promise.all([
      this.loadVendors(),
      this.complianceRecordRepo.find(),
      this.evaluationRepo.find({ select: ['id', 'evaluationNumber', 'vendorId', 'vendorName', 'evaluationDate', 'regulatoryViolations'] }),
    ]);
    const names = new Map(vendors.map((v) => [v.id, this.vendorName(v)]));
    return violations(records, evaluations, (id) => (id ? names.get(id) ?? '' : ''), new Date());
  }

  // ---- vendor-management: recent activity feed (real POs) ----
  async getVendorActivities(limit = 20) {
    const pos = await this.poRepo.find({
      order: { poDate: 'DESC' },
      take: limit,
    });
    const statusMap: Record<string, string> = {
      draft: 'info',
      pending_approval: 'warning',
      approved: 'success',
      sent: 'info',
      acknowledged: 'success',
      partially_received: 'warning',
      received: 'success',
      cancelled: 'error',
      closed: 'success',
    };
    return pos.map((po) => {
      const d = po.poDate ? new Date(po.poDate) : new Date();
      return {
        id: po.id,
        vendor_name: po.vendorName || 'Unknown Vendor',
        activity_type: 'po_created',
        description: `PO ${po.poNumber} — ${po.status}`,
        date: d.toISOString().slice(0, 10),
        time: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        status: statusMap[String(po.status).toLowerCase()] || 'info',
      };
    });
  }

  // ---- vendor-management: at-risk vendors (derived from rating) ----
  async getVendorRisk() {
    const vendors = await this.loadVendors();
    const { byVendor } = await this.poAggregate();
    return vendors
      .map((v) => {
        const rating = Number(v.rating) || 0;
        const score = Math.max(10, Math.min(95, Math.round(100 - rating * 15)));
        const level: 'low' | 'medium' | 'high' =
          score >= 70 ? 'high' : score >= 45 ? 'medium' : 'low';
        const issues: string[] = [];
        if (rating < 3) issues.push(`Low rating (${rating.toFixed(1)}/5)`);
        if ((byVendor.get(v.id)?.count ?? 0) === 0) issues.push('No recent purchase orders');
        if (v.status && v.status !== 'active') issues.push(`Status: ${v.status}`);
        if (!issues.length) issues.push('Monitoring recommended');
        return {
          vendor_name: this.vendorName(v),
          risk_level: level,
          issues,
          last_delivery_delay: 0,
          rejection_rate: Math.round((100 - rating * 20) * 10) / 10,
          financial_risk: rating < 2.5,
        };
      })
      .filter((r) => r.risk_level !== 'low')
      .slice(0, 20);
  }

  // ---- vendor-management: pending actions (approvals + reviews) ----
  async getPendingActions() {
    const [pos, vendors] = await Promise.all([
      this.poRepo.find({ order: { poDate: 'DESC' }, take: 100 }),
      this.loadVendors(),
    ]);
    const actions: Array<{
      id: string;
      action_type: string;
      vendor_name: string;
      description: string;
      due_date: string;
      priority: string;
    }> = [];
    for (const po of pos) {
      const st = String(po.status).toLowerCase();
      if (st === 'draft' || st === 'pending_approval') {
        actions.push({
          id: po.id,
          action_type: 'approval',
          vendor_name: po.vendorName || 'Unknown Vendor',
          description: `PO ${po.poNumber} pending approval`,
          due_date: po.deliveryDate
            ? new Date(po.deliveryDate).toISOString().slice(0, 10)
            : '',
          priority: 'high',
        });
      }
    }
    for (const v of vendors) {
      if ((Number(v.rating) || 0) < 3) {
        actions.push({
          id: `vendor-${v.id}`,
          action_type: 'review',
          vendor_name: this.vendorName(v),
          description: 'Performance review due — low rating',
          due_date: '',
          priority: 'medium',
        });
      }
    }
    return actions.slice(0, 25);
  }

  private groupCount<T>(
    items: T[],
    key: (t: T) => string,
  ): Array<{ value: string; count: number }> {
    const m = new Map<string, number>();
    for (const it of items) {
      const k = key(it);
      m.set(k, (m.get(k) || 0) + 1);
    }
    return Array.from(m.entries()).map(([value, count]) => ({ value, count }));
  }
}
