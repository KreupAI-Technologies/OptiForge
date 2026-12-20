import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, In } from 'typeorm';
import { ModuleRef } from '@nestjs/core';
import { Project, ProjectStatus } from '../../project/entities/project.entity';
import { ProjectFinancialsService } from '../../project-management/services/project-financials.service';
import {
  HistoricalBenchmark,
  RiskAnalysis,
  WinLossRecord,
  WinLossStatus,
} from '../entities/estimate-analytics.entity';
import {
  CostEstimate,
  CostEstimateStatus,
} from '../entities/cost-estimate.entity';
import { Pricing } from '../entities/pricing.entity';
import { EstimateSendRecord } from '../entities/estimate-send-record.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import {
  OUTCOME_FROM,
  OutcomeInput,
  estimateStatusAfter,
  outcomeProblem,
  priceVariancePct,
} from './estimate-outcome';
import {
  AccuracyRow,
  EstimateFacts,
  accuracyRow,
  estimatorPerformance,
  summariseAccuracy,
} from './estimate-measures';

function estimateFacts(e: CostEstimate): EstimateFacts {
  return {
    id: e.id,
    estimateNumber: e.estimateNumber,
    estimateType: e.estimateType,
    createdBy: e.createdBy,
    createdAt: e.createdAt,
    approvedAt: e.approvedAt,
    materialCost: Number(e.materialCost) || 0,
    laborCost: Number(e.laborCost) || 0,
    overheadCost: Number(e.overheadCost) || 0,
    otherCost: (Number(e.equipmentCost) || 0) + (Number(e.subcontractorCost) || 0),
    totalCost: Number(e.totalCost) || 0,
  };
}

@Injectable()
export class EstimateAnalyticsService {
  constructor(
    @InjectRepository(WinLossRecord)
    private winLossRepository: Repository<WinLossRecord>,
    @InjectRepository(RiskAnalysis)
    private riskAnalysisRepository: Repository<RiskAnalysis>,
    @InjectRepository(HistoricalBenchmark)
    private benchmarkRepository: Repository<HistoricalBenchmark>,
    @InjectRepository(CostEstimate)
    private costEstimateRepository: Repository<CostEstimate>,
    @InjectRepository(Pricing)
    private pricingRepository: Repository<Pricing>,
    @InjectRepository(EstimateSendRecord)
    private sendRepository: Repository<EstimateSendRecord>,
    private readonly moduleRef: ModuleRef,
  ) {}

  // Win/Loss: the customer's decision on an approved estimate, one record per estimate.
  async findOutcome(estimateId: string): Promise<WinLossRecord | null> {
    return this.winLossRepository.findOne({ where: { estimateId } });
  }

  /**
   * Records (or corrects) what the customer decided. Amount, customer,
   * estimator and submission date come from the estimate, its latest price
   * and its send history; the person recording is the signed-in user. A won
   * estimate becomes "Converted to Order"; any other outcome leaves it Approved.
   */
  async recordOutcome(estimateId: string, input: OutcomeInput): Promise<WinLossRecord> {
    const problem = outcomeProblem(input);
    if (problem) throw new BadRequestException(problem);
    const estimate = await this.costEstimateRepository.findOne({ where: { id: estimateId } });
    if (!estimate) throw new NotFoundException(`Estimate ${estimateId} not found`);
    if (!OUTCOME_FROM.includes(estimate.status)) {
      throw new BadRequestException(
        `Estimate ${estimate.estimateNumber} is ${estimate.status}; record the customer's decision once it is approved`,
      );
    }
    const price = await this.pricingRepository.findOne({
      where: { costEstimateId: estimateId },
      order: { updatedAt: 'DESC' },
    });
    const sent = await this.sendRepository.findOne({
      where: { estimateId },
      order: { sentAt: 'DESC' },
    });
    const ours = Number(price?.totalPrice) || Number(estimate.totalCost) || 0;
    const record =
      (await this.findOutcome(estimateId)) ??
      this.winLossRepository.create({ companyId: estimate.companyId, estimateId });
    Object.assign(record, {
      estimateNumber: estimate.estimateNumber,
      projectName: estimate.title,
      customerId: estimate.customerId ?? null,
      customerName: estimate.customerName ?? null,
      status: input.status,
      currency: price?.currency || estimate.currency || 'INR',
      estimatedAmount: ours,
      actualAmount: input.actualAmount ?? null,
      competitorName: input.competitorName?.trim() || null,
      competitorPrice: input.competitorPrice ?? null,
      priceVariancePercentage: priceVariancePct(ours, input.competitorPrice),
      submissionDate: sent?.sentAt ?? estimate.approvedAt ?? estimate.estimateDate ?? estimate.createdAt,
      decisionDate: input.decisionDate ? new Date(input.decisionDate) : new Date(),
      winLossReason: input.reason?.trim() || null,
      lessonsLearned: input.lessonsLearned?.filter((l) => l?.trim()) ?? null,
      estimatorId: estimate.createdBy ?? null,
      estimatorName: estimate.createdBy ?? null,
      createdBy: TenantContext.current()?.username ?? record.createdBy ?? null,
    });
    const saved = await this.winLossRepository.save(record);
    const next = estimateStatusAfter(input.status);
    if (estimate.status !== next) {
      await this.costEstimateRepository.update({ id: estimateId }, { status: next });
    }
    return saved;
  }

  async getWinLossAnalysis(
    companyId: string,
    fromDate: string,
    toDate: string,
  ): Promise<{
    totalEstimates: number;
    won: number;
    lost: number;
    pending: number;
    winRate: number;
    totalEstimatedValue: number;
    totalWonValue: number;
    averageWinAmount: number;
    averageLossAmount: number;
    byReason: { reason: string; count: number }[];
    byCustomer: { customerName: string; won: number; lost: number; winRate: number }[];
    byEstimator: { estimatorName: string; won: number; lost: number; winRate: number }[];
    trend: { month: string; won: number; lost: number; winRate: number }[];
  }> {
    const records = await this.winLossRepository.find({
      where: {
        companyId,
        submissionDate: Between(new Date(fromDate), new Date(toDate)),
      },
    });

    const won = records.filter((r) => r.status === WinLossStatus.WON);
    const lost = records.filter((r) => r.status === WinLossStatus.LOST);
    const pending = records.filter((r) => r.status === WinLossStatus.PENDING);

    const winRate =
      won.length + lost.length > 0
        ? (won.length / (won.length + lost.length)) * 100
        : 0;

    const totalEstimatedValue = records.reduce(
      (sum, r) => sum + Number(r.estimatedAmount),
      0,
    );
    const totalWonValue = won.reduce(
      (sum, r) => sum + Number(r.actualAmount || r.estimatedAmount),
      0,
    );
    const averageWinAmount =
      won.length > 0
        ? won.reduce((sum, r) => sum + Number(r.estimatedAmount), 0) / won.length
        : 0;
    const averageLossAmount =
      lost.length > 0
        ? lost.reduce((sum, r) => sum + Number(r.estimatedAmount), 0) / lost.length
        : 0;

    // Aggregate by reason
    const reasonCounts = new Map<string, number>();
    lost.forEach((r) => {
      if (r.winLossReason) {
        reasonCounts.set(
          r.winLossReason,
          (reasonCounts.get(r.winLossReason) || 0) + 1,
        );
      }
    });
    const byReason = Array.from(reasonCounts.entries()).map(
      ([reason, count]) => ({ reason, count }),
    );

    // Aggregate by customer
    const customerStats = new Map<
      string,
      { won: number; lost: number }
    >();
    records.forEach((r) => {
      if (r.customerName) {
        const stats = customerStats.get(r.customerName) || { won: 0, lost: 0 };
        if (r.status === WinLossStatus.WON) stats.won++;
        if (r.status === WinLossStatus.LOST) stats.lost++;
        customerStats.set(r.customerName, stats);
      }
    });
    const byCustomer = Array.from(customerStats.entries()).map(
      ([customerName, stats]) => ({
        customerName,
        ...stats,
        winRate:
          stats.won + stats.lost > 0
            ? (stats.won / (stats.won + stats.lost)) * 100
            : 0,
      }),
    );

    // Aggregate by estimator
    const estimatorStats = new Map<
      string,
      { won: number; lost: number }
    >();
    records.forEach((r) => {
      if (r.estimatorName) {
        const stats = estimatorStats.get(r.estimatorName) || { won: 0, lost: 0 };
        if (r.status === WinLossStatus.WON) stats.won++;
        if (r.status === WinLossStatus.LOST) stats.lost++;
        estimatorStats.set(r.estimatorName, stats);
      }
    });
    const byEstimator = Array.from(estimatorStats.entries()).map(
      ([estimatorName, stats]) => ({
        estimatorName,
        ...stats,
        winRate:
          stats.won + stats.lost > 0
            ? (stats.won / (stats.won + stats.lost)) * 100
            : 0,
      }),
    );

    // Monthly trend
    const monthlyStats = new Map<
      string,
      { won: number; lost: number }
    >();
    records.forEach((r) => {
      const month = new Date(r.submissionDate).toISOString().slice(0, 7);
      const stats = monthlyStats.get(month) || { won: 0, lost: 0 };
      if (r.status === WinLossStatus.WON) stats.won++;
      if (r.status === WinLossStatus.LOST) stats.lost++;
      monthlyStats.set(month, stats);
    });
    const trend = Array.from(monthlyStats.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, stats]) => ({
        month,
        ...stats,
        winRate:
          stats.won + stats.lost > 0
            ? (stats.won / (stats.won + stats.lost)) * 100
            : 0,
      }));

    return {
      totalEstimates: records.length,
      won: won.length,
      lost: lost.length,
      pending: pending.length,
      winRate,
      totalEstimatedValue,
      totalWonValue,
      averageWinAmount,
      averageLossAmount,
      byReason,
      byCustomer,
      byEstimator,
      trend,
    };
  }

  // Accuracy: each converted estimate whose project is completed, against the
  // project's actual cost (project financials). Nothing is stored.
  private async measuredAccuracy(estimates: CostEstimate[]): Promise<AccuracyRow[]> {
    const candidates = estimates.filter((e) => e.status === CostEstimateStatus.CONVERTED && e.projectId);
    if (!candidates.length) return [];
    const projects = await this.costEstimateRepository.manager
      .getRepository(Project)
      .find({ where: { id: In([...new Set(candidates.map((e) => e.projectId))]), status: ProjectStatus.COMPLETED } });
    const done = new Set(projects.map((p) => p.id));
    const financials = this.moduleRef.get(ProjectFinancialsService, { strict: false });
    const rows: AccuracyRow[] = [];
    for (const e of candidates.filter((c) => done.has(c.projectId))) {
      const f = await financials.getFinancialBreakdown(e.projectId);
      rows.push(
        accuracyRow(estimateFacts(e), {
          material: f.materialExpenditure,
          labour: f.laborExpenditure,
          overhead: f.miscExpenditure + f.travelExpenditure,
        }),
      );
    }
    return rows;
  }

  async getAccuracyAnalysis(companyId: string, fromDate?: string, toDate?: string) {
    const estimates = await this.costEstimateRepository.find({
      where: { companyId, ...(fromDate && toDate ? { createdAt: Between(new Date(fromDate), new Date(toDate)) } : {}) },
    });
    return summariseAccuracy(await this.measuredAccuracy(estimates));
  }

  // Risk Analysis
  async createRiskAnalysis(
    companyId: string,
    data: Partial<RiskAnalysis>,
  ): Promise<RiskAnalysis> {
    const analysis = this.riskAnalysisRepository.create({
      ...data,
      companyId,
    });
    this.calculateRiskMetrics(analysis);
    return this.riskAnalysisRepository.save(analysis);
  }

  async findRiskAnalysisByEstimate(
    companyId: string,
    estimateId: string,
  ): Promise<RiskAnalysis | null> {
    return this.riskAnalysisRepository.findOne({
      where: { companyId, estimateId },
    });
  }

  async updateRiskAnalysis(
    companyId: string,
    id: string,
    data: Partial<RiskAnalysis>,
  ): Promise<RiskAnalysis> {
    const analysis = await this.riskAnalysisRepository.findOne({
      where: { id, companyId },
    });
    if (!analysis) {
      throw new NotFoundException(`Risk Analysis with ID ${id} not found`);
    }
    Object.assign(analysis, data);
    this.calculateRiskMetrics(analysis);
    return this.riskAnalysisRepository.save(analysis);
  }

  private calculateRiskMetrics(analysis: RiskAnalysis): void {
    if (!analysis.risks || analysis.risks.length === 0) {
      analysis.overallRiskScore = 0;
      analysis.totalMitigationCost = 0;
      return;
    }

    const probabilityWeights = { Low: 1, Medium: 2, High: 3 };
    const impactWeights = { Low: 1, Medium: 2, High: 3 };

    let totalScore = 0;
    let totalMitigation = 0;

    for (const risk of analysis.risks) {
      const probWeight = probabilityWeights[risk.probability] || 1;
      const impactWeight = impactWeights[risk.impact] || 1;
      risk.riskScore = probWeight * impactWeight;
      totalScore += risk.riskScore;
      totalMitigation += risk.mitigationCost || 0;
    }

    analysis.overallRiskScore = totalScore / analysis.risks.length;
    analysis.totalMitigationCost = totalMitigation;

    if (analysis.overallRiskScore <= 2) {
      analysis.overallRiskLevel = 'Low' as any;
    } else if (analysis.overallRiskScore <= 4) {
      analysis.overallRiskLevel = 'Medium' as any;
    } else if (analysis.overallRiskScore <= 6) {
      analysis.overallRiskLevel = 'High' as any;
    } else {
      analysis.overallRiskLevel = 'Critical' as any;
    }
  }

  // Estimator performance over a year (or one month of it), from the estimates themselves.
  async getAllEstimatorsPerformance(companyId: string, year: number, month?: number | null) {
    const y = Number.isInteger(year) && year > 2000 ? year : new Date().getFullYear();
    const m = month && month >= 1 && month <= 12 ? month : null;
    const from = new Date(Date.UTC(y, m ? m - 1 : 0, 1));
    const to = new Date(Date.UTC(m ? y : y + 1, m ? m : 0, 1));
    const estimates = await this.costEstimateRepository.find({
      where: { companyId, createdAt: Between(from, new Date(to.getTime() - 1)) },
    });
    if (!estimates.length) return [];
    const ids = estimates.map((e) => e.id);
    const outcomes = new Map(
      (await this.winLossRepository.find({ where: { estimateId: In(ids) } })).map((o) => [
        o.estimateId,
        { estimateId: o.estimateId, status: o.status, estimatedAmount: Number(o.estimatedAmount), actualAmount: o.actualAmount },
      ]),
    );
    const accuracy = new Map((await this.measuredAccuracy(estimates)).map((r) => [r.estimateId, r.accuracyScore]));
    const margins = new Map<string, number>();
    for (const p of await this.pricingRepository.find({ where: { costEstimateId: In(ids) }, order: { updatedAt: 'ASC' } })) {
      const pct = Number(p.actualMarginPercentage ?? p.targetMarginPercentage);
      if (Number.isFinite(pct)) margins.set(p.costEstimateId, pct);
    }
    return estimatorPerformance(estimates.map(estimateFacts), outcomes, accuracy, margins, { year: y, month: m });
  }

  // Historical Benchmarks
  async createBenchmark(
    companyId: string,
    data: Partial<HistoricalBenchmark>,
  ): Promise<HistoricalBenchmark> {
    const benchmark = this.benchmarkRepository.create({
      ...data,
      companyId,
    });
    return this.benchmarkRepository.save(benchmark);
  }

  async findBenchmarks(
    companyId: string,
    filters?: { category?: string; subCategory?: string },
  ): Promise<HistoricalBenchmark[]> {
    const query = this.benchmarkRepository
      .createQueryBuilder('benchmark')
      .where('benchmark.companyId = :companyId', { companyId })
      .orderBy('benchmark.category', 'ASC')
      .addOrderBy('benchmark.metricName', 'ASC');

    if (filters?.category) {
      query.andWhere('benchmark.category = :category', {
        category: filters.category,
      });
    }
    if (filters?.subCategory) {
      query.andWhere('benchmark.subCategory = :subCategory', {
        subCategory: filters.subCategory,
      });
    }

    return query.getMany();
  }

  async updateBenchmark(
    companyId: string,
    id: string,
    data: Partial<HistoricalBenchmark>,
  ): Promise<HistoricalBenchmark> {
    const benchmark = await this.benchmarkRepository.findOne({
      where: { id, companyId },
    });
    if (!benchmark) {
      throw new NotFoundException(`Benchmark with ID ${id} not found`);
    }
    Object.assign(benchmark, data);
    return this.benchmarkRepository.save(benchmark);
  }

  async calculateBenchmarksFromHistory(
    companyId: string,
    category: string,
    metricName: string,
  ): Promise<HistoricalBenchmark> {
    const estimates = await this.costEstimateRepository.find({
      where: { companyId },
    });

    const values: number[] = [];
    estimates.forEach((e) => {
      const breakdown = e.materialCostBreakdown || [];
      breakdown.forEach((b) => {
        if (b.categoryName === category) {
          values.push(b.amount);
        }
      });
    });

    if (values.length === 0) {
      throw new NotFoundException(`No data found for category ${category}`);
    }

    values.sort((a, b) => a - b);

    const sum = values.reduce((s, v) => s + v, 0);
    const avg = sum / values.length;
    const median =
      values.length % 2 === 0
        ? (values[values.length / 2 - 1] + values[values.length / 2]) / 2
        : values[Math.floor(values.length / 2)];

    const variance =
      values.reduce((s, v) => s + Math.pow(v - avg, 2), 0) / values.length;
    const stdDev = Math.sqrt(variance);

    return this.createBenchmark(companyId, {
      category,
      metricName,
      unit: 'USD',
      averageValue: avg,
      minValue: values[0],
      maxValue: values[values.length - 1],
      medianValue: median,
      standardDeviation: stdDev,
      sampleSize: values.length,
      periodStart: new Date(new Date().getFullYear(), 0, 1),
      periodEnd: new Date(),
    });
  }

  // Category-performance breakdown — aggregates real cost-estimate rows by their
  // material-cost-breakdown category. For each category returns count of estimates
  // touching it, win rate (recorded Won over Won + Lost outcomes),
  // average estimated value contributed by that category, and the measured
  // accuracy of its estimates whose projects are completed. No new table.
  async getCategoryPerformance(companyId: string): Promise<
    {
      category: string;
      totalEstimates: number;
      winRate: number;
      avgValue: number;
      accuracy: number | null;
    }[]
  > {
    const estimates = await this.costEstimateRepository.find({
      where: { companyId },
    });
    const measured = new Map((await this.measuredAccuracy(estimates)).map((r) => [r.estimateId, r.accuracyScore]));
    // Won / lost is what the customer decided (recorded outcomes), not our own approval.
    const outcomes = new Map(
      (await this.winLossRepository.find({ where: { companyId } })).map((o) => [o.estimateId, o.status]),
    );

    const stats = new Map<
      string,
      {
        count: number;
        won: number;
        decided: number;
        totalValue: number;
        accuracySum: number;
        accuracyCount: number;
      }
    >();

    for (const e of estimates) {
      const breakdown = e.materialCostBreakdown || [];
      const outcome = outcomes.get(e.id);
      const isWon = outcome === WinLossStatus.WON;
      const isDecided = isWon || outcome === WinLossStatus.LOST;
      const score = measured.get(e.id);

      // Deduplicate categories within a single estimate so count reflects the
      // number of estimates touching the category, not line items.
      const seen = new Set<string>();
      for (const b of breakdown) {
        const category = b.categoryName;
        if (!category || seen.has(category)) continue;
        seen.add(category);

        const s =
          stats.get(category) || {
            count: 0,
            won: 0,
            decided: 0,
            totalValue: 0,
            accuracySum: 0,
            accuracyCount: 0,
          };
        s.count += 1;
        if (isWon) s.won += 1;
        if (isDecided) s.decided += 1;
        s.totalValue += Number(b.amount) || 0;
        if (typeof score === 'number') {
          s.accuracySum += score;
          s.accuracyCount += 1;
        }
        stats.set(category, s);
      }
    }

    return Array.from(stats.entries())
      .map(([category, s]) => ({
        category,
        totalEstimates: s.count,
        winRate: s.decided > 0 ? (s.won / s.decided) * 100 : 0,
        avgValue: s.count > 0 ? s.totalValue / s.count : 0,
        // Measured against completed projects only; null until one is.
        accuracy: s.accuracyCount > 0 ? s.accuracySum / s.accuracyCount : null,
      }))
      .sort((a, b) => b.totalEstimates - a.totalEstimates);
  }
}
