import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, In, LessThanOrEqual, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { StockBalanceService } from '../../inventory/services/stock-balance.service';
import { PeriodCloseStep } from '../entities/period-close-step.entity';
import { FinancialPeriod, PeriodStatus } from '../entities/financial-period.entity';
import { BankAccount, AccountStatus } from '../entities/bank-account.entity';
import { BankReconciliation, ReconciliationStatus } from '../entities/bank-reconciliation.entity';
import { AssetStatus, FixedAsset } from '../entities/fixed-asset.entity';
import { GeneralLedger } from '../entities/general-ledger.entity';
import { JournalEntry, JournalStatus, JournalType } from '../entities/journal-entry.entity';
import { PostingAccountsService } from '../posting/posting-accounts.service';
import { PostingKey } from '../posting/posting-keys';
import { FinancialStatementsService } from './financial-statements.service';
import { CloseFacts, CloseStepKey, closeEvidence } from './period-close-evidence';

const day = (d: Date | string | null | undefined) =>
  d ? String(d instanceof Date ? d.toISOString() : d).slice(0, 10) : null;
const OPEN_JOURNAL = [JournalStatus.DRAFT, JournalStatus.PENDING_APPROVAL, JournalStatus.APPROVED];

interface StandardStep {
  stepKey: string;
  stepName: string;
  description: string;
  sortOrder: number;
  defaultStatus: string;
}

/**
 * The standard period-end close checklist. Seeded (idempotently) per financial
 * period the first time its checklist is requested.
 */
const STANDARD_STEPS: StandardStep[] = [
  {
    stepKey: 'inventory_valuation',
    stepName: 'Inventory Valuation',
    description: 'Value closing stock and post inventory adjustments.',
    sortOrder: 1,
    defaultStatus: 'pending',
  },
  {
    stepKey: 'accruals_provisions',
    stepName: 'Accruals & Provisions',
    description: 'Book accrued expenses, prepaid amortisation and provisions.',
    sortOrder: 2,
    defaultStatus: 'not-started',
  },
  {
    stepKey: 'bank_reconciliation',
    stepName: 'Bank Reconciliation',
    description: 'Reconcile all bank accounts for the period.',
    sortOrder: 3,
    defaultStatus: 'not-started',
  },
  {
    stepKey: 'depreciation',
    stepName: 'Depreciation Run',
    description: 'Run fixed-asset depreciation for the period.',
    sortOrder: 4,
    defaultStatus: 'not-started',
  },
  {
    stepKey: 'management_review',
    stepName: 'Management Review',
    description: 'Management review and sign-off of the period figures.',
    sortOrder: 5,
    defaultStatus: 'pending',
  },
];

@Injectable()
export class PeriodCloseService {
  private readonly logger = new Logger(PeriodCloseService.name);

  constructor(
    @InjectRepository(PeriodCloseStep)
    private readonly stepRepo: Repository<PeriodCloseStep>,
    @InjectRepository(FinancialPeriod)
    private readonly periodRepo: Repository<FinancialPeriod>,
    private readonly dataSource: DataSource,
    private readonly moduleRef: ModuleRef,
    private readonly postingAccounts: PostingAccountsService,
    private readonly reports: FinancialStatementsService,
  ) {}

  /** Facts each step is checked against, per step: figures, warnings, blocking reasons. */
  async getEvidence(financialPeriodId: string) {
    const period = await this.periodRepo.findOne({ where: { id: financialPeriodId } });
    if (!period) throw new NotFoundException(`Financial period ${financialPeriodId} not found`);
    await this.ensureSeeded(financialPeriodId);
    const steps = await this.stepRepo.find({
      where: { financialPeriodId },
      order: { sortOrder: 'ASC' },
    });
    const facts = await this.facts(period, steps);
    return { financialPeriodId, period: facts.period, steps: closeEvidence(facts) };
  }

  private async facts(period: FinancialPeriod, steps: PeriodCloseStep[]): Promise<CloseFacts> {
    const start = day(period.startDate)!;
    const end = day(period.endDate)!;
    const today = new Date().toISOString().slice(0, 10);
    const m = this.dataSource.manager;

    let stock: CloseFacts['stock'] = null;
    try {
      const balances = this.moduleRef.get(StockBalanceService, { strict: false });
      const v = await balances.getValuationReport();
      stock = { value: Number(v?.totalValue ?? 0), items: Number(v?.itemCount ?? 0) };
    } catch (err) {
      this.logger.warn(`Stock valuation unavailable: ${(err as Error).message}`);
    }

    const inventoryAccount =
      (await this.postingAccounts.list()).find((a) => a.postingKey === PostingKey.INVENTORY)
        ?.accountId ?? null;
    let ledgerInventory: number | null = null;
    if (inventoryAccount) {
      const row = await m
        .getRepository(GeneralLedger)
        .createQueryBuilder('gl')
        .select('COALESCE(SUM(gl.debitAmount - gl.creditAmount), 0)', 'balance')
        .where('gl.accountId = :acc', { acc: inventoryAccount })
        .andWhere('gl.status = :posted', { posted: 'Posted' })
        .andWhere('gl.postingDate <= :end', { end })
        .getRawOne<{ balance: string }>();
      ledgerInventory = Number(row?.balance ?? 0);
    }

    const inPeriod = Between(start as any, end as any);
    const journals = await m.find(JournalEntry, { where: { postingDate: inPeriod } });
    const accruals = journals.filter((j) => j.journalType === JournalType.ACCRUAL);
    const posted = accruals.filter((j) => j.status === JournalStatus.POSTED);

    const banks = await m.find(BankAccount, { where: { status: AccountStatus.ACTIVE } });
    const recs = banks.length
      ? await m.find(BankReconciliation, {
          where: {
            bankAccountId: In(banks.map((b) => b.id)),
            status: In([
              ReconciliationStatus.COMPLETED,
              ReconciliationStatus.REVIEWED,
              ReconciliationStatus.APPROVED,
            ]),
            isBalanced: true,
          },
        })
      : [];
    const through = new Map<string, string>();
    for (const r of recs) {
      const d = day(r.statementEndDate);
      if (d && (!through.has(r.bankAccountId) || d > through.get(r.bankAccountId)!))
        through.set(r.bankAccountId, d);
    }

    const assets = await m.find(FixedAsset, {
      where: { status: AssetStatus.ACTIVE, depreciationStartDate: LessThanOrEqual(end as any) },
    });
    const depreciating = assets.filter(
      (a) =>
        Number(a.acquisitionCost ?? 0) -
          Number(a.salvageValue ?? 0) -
          Number(a.accumulatedDepreciation ?? 0) >
        0.01,
    );
    const missing = depreciating.filter((a) => {
      const last = day(a.lastDepreciationDate);
      return !last || last < start;
    });

    const pnl = await this.reports.profitLoss({ startDate: start, endDate: end });

    return {
      period: { start, end, isCurrent: start <= today && today <= end },
      stock,
      ledgerInventory,
      accruals: {
        posted: posted.length,
        postedAmount: posted.reduce((t, j) => t + Number(j.totalDebit ?? 0), 0),
        open: accruals
          .filter((j) => OPEN_JOURNAL.includes(j.status))
          .map((j) => ({ journalNumber: j.journalNumber, status: j.status })),
      },
      openJournals: journals
        .filter((j) => OPEN_JOURNAL.includes(j.status))
        .map((j) => ({ journalNumber: j.journalNumber, status: j.status })),
      banks: banks.map((b) => ({
        name: `${b.bankName ?? ''} ${b.accountName ?? b.accountNumber ?? ''}`.trim(),
        reconciledThrough: through.get(b.id) ?? null,
      })),
      depreciation: {
        active: depreciating.length,
        missing: missing.map((a) => ({ assetCode: a.assetCode, assetName: a.assetName })),
      },
      pnl: {
        revenue: Number(pnl.totalRevenue ?? 0),
        cogs: Number(pnl.totalCOGS ?? 0),
        grossProfit: pnl.grossProfit.current,
        expenses: Number(pnl.totalExpenses ?? 0),
        net: Number(pnl.netProfitLoss ?? 0),
      },
      otherStepsOpen: [...steps]
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .filter((s) => s.stepKey !== 'management_review' && s.status !== 'completed')
        .map((s) => s.stepName),
    };
  }

  /**
   * Read model: the checklist for a financial period. Seeds standard steps the
   * first time the period is requested (idempotent).
   */
  async getChecklist(financialPeriodId: string): Promise<{
    financialPeriodId: string;
    periodCode: string | null;
    periodName: string | null;
    status: string | null;
    steps: PeriodCloseStep[];
    completed: number;
    total: number;
    percentComplete: number;
  }> {
    const period = await this.periodRepo.findOne({
      where: { id: financialPeriodId },
    });
    if (!period) {
      throw new NotFoundException(`Financial period ${financialPeriodId} not found`);
    }

    await this.ensureSeeded(financialPeriodId);

    const steps = await this.stepRepo.find({
      where: { financialPeriodId },
      order: { sortOrder: 'ASC' },
    });

    const completed = steps.filter((s) => s.status === 'completed').length;
    const total = steps.length;

    return {
      financialPeriodId,
      periodCode: period.periodCode ?? null,
      periodName: period.periodName ?? null,
      status: period.status ?? null,
      steps,
      completed,
      total,
      percentComplete: total > 0 ? Math.round((completed / total) * 100) : 0,
    };
  }

  /** Update a single checklist step (status / notes / completedBy). */
  async updateStep(
    financialPeriodId: string,
    stepKey: string,
    body: { status?: string; completedBy?: string; notes?: string },
  ): Promise<PeriodCloseStep> {
    const period = await this.periodRepo.findOne({ where: { id: financialPeriodId } });
    if (!period) throw new NotFoundException(`Financial period ${financialPeriodId} not found`);
    if (period.status !== PeriodStatus.OPEN) {
      throw new BadRequestException(
        `${period.periodName} is ${String(period.status).toLowerCase()}; its checklist can't change`,
      );
    }
    await this.ensureSeeded(financialPeriodId);

    const step = await this.stepRepo.findOne({
      where: { financialPeriodId, stepKey },
    });
    if (!step) {
      throw new NotFoundException(
        `Checklist step ${stepKey} not found for period ${financialPeriodId}`,
      );
    }

    if (body.status === 'completed' && step.status !== 'completed') {
      const steps = await this.stepRepo.find({ where: { financialPeriodId } });
      const evidence = closeEvidence(await this.facts(period, steps))[stepKey as CloseStepKey];
      const blocking = evidence?.blocking ?? [];
      const note = (body.notes ?? '').trim();
      const hardStop =
        stepKey === 'management_review'
          ? blocking.filter((b) => b.startsWith('Complete the other steps'))
          : [];
      if (hardStop.length) throw new BadRequestException(hardStop.join('; '));
      if (blocking.length && !note) {
        throw new BadRequestException(
          `${blocking.join('; ')}. Add a note explaining why to complete it anyway.`,
        );
      }
    }
    // Who completed a step comes from the session, never the request.
    body = {
      ...body,
      completedBy:
        body.status === 'completed' ? (TenantContext.current()?.username ?? 'system') : undefined,
    };

    if (body.status !== undefined) {
      const allowed = ['not-started', 'pending', 'in-progress', 'completed'];
      if (!allowed.includes(body.status)) {
        throw new BadRequestException(`status must be one of: ${allowed.join(', ')}`);
      }
      step.status = body.status;
      if (body.status === 'completed') {
        step.completedAt = new Date();
        if (body.completedBy) step.completedBy = body.completedBy;
      } else {
        step.completedAt = undefined;
      }
    }
    if (body.completedBy !== undefined) step.completedBy = body.completedBy;
    if (body.notes !== undefined) step.notes = body.notes;

    return this.stepRepo.save(step);
  }

  private async ensureSeeded(financialPeriodId: string): Promise<void> {
    const existing = await this.stepRepo.count({
      where: { financialPeriodId },
    });
    if (existing > 0) return;

    for (const s of STANDARD_STEPS) {
      // Guard against races / re-entry with an existence check per step.
      const already = await this.stepRepo.findOne({
        where: { financialPeriodId, stepKey: s.stepKey },
      });
      if (already) continue;
      const row = this.stepRepo.create({
        financialPeriodId,
        stepKey: s.stepKey,
        stepName: s.stepName,
        description: s.description,
        sortOrder: s.sortOrder,
        status: s.defaultStatus,
      });
      await this.stepRepo.save(row);
    }
  }
}
