import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import {
  FixedAsset,
  AssetDepreciation,
  AssetStatus,
  DepreciationMethod,
} from '../entities/fixed-asset.entity';
import { ChartOfAccounts } from '../entities/chart-of-accounts.entity';
import { FinancialPeriod, PeriodStatus, PeriodType } from '../entities/financial-period.entity';
import { TransactionType } from '../entities/general-ledger.entity';
import { LedgerPostingService } from '../posting/ledger-posting.service';
import { PostingAccountsService } from '../posting/posting-accounts.service';
import { PostingKey } from '../posting/posting-keys';
import { accumulatedDepreciationCode, monthlyCharge } from './depreciation-calc';

const r2 = (n: number) => Math.round(n * 100) / 100;
const day = (d: Date | string) => String(d instanceof Date ? d.toISOString() : d).slice(0, 10);

export interface CreateFixedAssetDto {
  assetCode: string;
  assetName: string;
  description?: string;
  assetCategory: string;
  assetSubCategory?: string;
  acquisitionDate?: string;
  acquisitionCost: number;
  supplier?: string;
  depreciationMethod?: DepreciationMethod;
  usefulLifeYears: number;
  salvageValue?: number;
  depreciationStartDate?: string;
  accumulatedDepreciation?: number;
  netBookValue?: number;
  lastDepreciationDate?: string;
  nextDepreciationDate?: string;
  location?: string;
  department?: string;
  costCenter?: string;
  status?: AssetStatus;
  warrantyEndDate?: string;
  insuranceExpiryDate?: string;
  createdBy?: string;
}

export type UpdateFixedAssetDto = Partial<CreateFixedAssetDto>;

@Injectable()
export class FixedAssetService {
  constructor(
    @InjectRepository(FixedAsset)
    private readonly repo: Repository<FixedAsset>,
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerPostingService,
    private readonly postingAccounts: PostingAccountsService,
  ) {}

  private actor(): string {
    return TenantContext.current()?.username ?? 'system';
  }

  /** The open monthly period with this id, or the one containing `date`. */
  private async monthPeriod(
    manager: EntityManager,
    periodId: string | undefined,
    date: string,
  ): Promise<FinancialPeriod> {
    const p = periodId
      ? await manager.findOne(FinancialPeriod, { where: { id: periodId } })
      : await manager.findOne(FinancialPeriod, {
          where: {
            periodType: PeriodType.MONTH,
            startDate: LessThanOrEqual(date as any),
            endDate: MoreThanOrEqual(date as any),
          },
        });
    if (!p)
      throw new BadRequestException(
        periodId ? 'Unknown financial period' : `No monthly financial period covers ${date}`,
      );
    if (p.periodType !== PeriodType.MONTH)
      throw new BadRequestException('Depreciation runs per month: choose a monthly period');
    if (p.status !== PeriodStatus.OPEN)
      throw new BadRequestException(`${p.periodName} is ${String(p.status).toLowerCase()}`);
    return p;
  }

  /** Credit side: the category's accumulated-depreciation account if the chart has it, else the posting key. */
  private async accumulatedAccount(
    manager: EntityManager,
    a: FixedAsset,
  ): Promise<{ accountId?: string; key?: PostingKey }> {
    const code = accumulatedDepreciationCode(a.assetCategory);
    if (code) {
      const acc = await manager.findOne(ChartOfAccounts, { where: { accountCode: code } });
      if (acc && acc.isActive && acc.allowPosting) return { accountId: acc.id };
    }
    return { key: PostingKey.ACCUMULATED_DEPRECIATION };
  }

  /** Records one depreciation row, updates the asset and posts Dr expense / Cr accumulated depreciation. */
  private async book(
    manager: EntityManager,
    a: FixedAsset,
    period: FinancialPeriod,
    amount: number,
    kind: 'run' | 'adjustment',
    note?: string,
  ): Promise<AssetDepreciation> {
    const cost = Number(a.acquisitionCost) || 0;
    const opening = r2(cost - (Number(a.accumulatedDepreciation) || 0));
    const accumulated = r2((Number(a.accumulatedDepreciation) || 0) + amount);
    const date = day(period.endDate);
    const row = await manager.save(
      manager.create(AssetDepreciation, {
        assetId: a.id,
        periodId: period.id,
        kind,
        depreciationNumber:
          kind === 'run'
            ? `DEP-${period.periodCode}-${a.assetCode}`.slice(0, 50)
            : `DEPADJ-${a.assetCode}-${Date.now()}`.slice(0, 50),
        depreciationDate: date as any,
        depreciationAmount: amount,
        openingBookValue: opening,
        closingBookValue: r2(cost - accumulated),
        accumulatedDepreciation: accumulated,
        notes: note ?? null,
        createdBy: this.actor(),
      } as Partial<AssetDepreciation>),
    );
    const credit = await this.accumulatedAccount(manager, a);
    const je = await this.ledger.post(manager, {
      sourceType: 'AssetDepreciation',
      sourceId: row.id,
      reference: row.depreciationNumber,
      date: new Date(date),
      description: `${kind === 'run' ? 'Depreciation' : 'Depreciation adjustment'} ${a.assetCode} ${a.assetName} (${period.periodName})`,
      transactionType: TransactionType.DEPRECIATION,
      lines: [
        {
          key: PostingKey.DEPRECIATION_EXPENSE,
          debit: amount,
          description: `${a.assetCode} depreciation`,
        },
        { ...credit, credit: amount, description: `${a.assetCode} accumulated depreciation` },
      ],
      postedBy: this.actor(),
    });
    await manager.update(
      AssetDepreciation,
      { id: row.id },
      { journalEntryId: je.id, isPosted: true, postedBy: this.actor(), postedAt: new Date() },
    );
    await manager.update(
      FixedAsset,
      { id: a.id },
      {
        accumulatedDepreciation: accumulated,
        netBookValue: r2(cost - accumulated),
        ...(kind === 'run' ? { lastDepreciationDate: date as any } : {}),
      },
    );
    return row;
  }

  private decorate(a: FixedAsset) {
    const cost = Number(a.acquisitionCost) || 0;
    const accum = Number(a.accumulatedDepreciation) || 0;
    const nbv =
      a.netBookValue !== null && a.netBookValue !== undefined
        ? Number(a.netBookValue)
        : cost - accum;
    return {
      id: a.id,
      assetCode: a.assetCode,
      assetName: a.assetName,
      category: a.assetCategory,
      location: a.location || '',
      purchaseDate: a.acquisitionDate,
      purchaseValue: cost,
      salvageValue: Number(a.salvageValue) || 0,
      usefulLife: a.usefulLifeYears,
      depreciationMethod: a.depreciationMethod,
      accumulatedDepreciation: accum,
      netBookValue: nbv,
      status: a.status,
      lastDepreciationDate: a.lastDepreciationDate || undefined,
      nextDepreciationDate: a.nextDepreciationDate || undefined,
      warrantyExpiry: a.warrantyEndDate || undefined,
      insuranceExpiry: a.insuranceExpiryDate || undefined,
      department: a.department || '',
      description: a.description || '',
    };
  }

  async findAll(filters?: { status?: string; category?: string; search?: string }): Promise<any[]> {
    const qb = this.repo.createQueryBuilder('a');
    if (filters?.status && filters.status !== 'all') {
      qb.andWhere('a.status = :status', { status: filters.status });
    }
    if (filters?.category && filters.category !== 'all') {
      qb.andWhere('a.assetCategory = :cat', { cat: filters.category });
    }
    if (filters?.search) {
      qb.andWhere('(a.assetName ILIKE :s OR a.assetCode ILIKE :s)', {
        s: `%${filters.search}%`,
      });
    }
    qb.orderBy('a.acquisitionDate', 'DESC');
    const rows = await qb.getMany();
    return rows.map((r) => this.decorate(r));
  }

  async findOne(id: string): Promise<any> {
    const a = await this.repo.findOne({ where: { id } });
    if (!a) throw new NotFoundException(`Fixed asset ${id} not found`);
    return this.decorate(a);
  }

  async create(dto: CreateFixedAssetDto): Promise<any> {
    const cost = Number(dto.acquisitionCost) || 0;
    const accum = Number(dto.accumulatedDepreciation) || 0;
    const entity = this.repo.create({
      ...dto,
      acquisitionDate: dto.acquisitionDate ? new Date(dto.acquisitionDate) : new Date(),
      depreciationStartDate: dto.depreciationStartDate
        ? new Date(dto.depreciationStartDate)
        : new Date(),
      lastDepreciationDate: dto.lastDepreciationDate
        ? new Date(dto.lastDepreciationDate)
        : undefined,
      nextDepreciationDate: dto.nextDepreciationDate
        ? new Date(dto.nextDepreciationDate)
        : undefined,
      warrantyEndDate: dto.warrantyEndDate ? new Date(dto.warrantyEndDate) : undefined,
      insuranceExpiryDate: dto.insuranceExpiryDate ? new Date(dto.insuranceExpiryDate) : undefined,
      depreciationMethod: dto.depreciationMethod ?? DepreciationMethod.STRAIGHT_LINE,
      status: dto.status ?? AssetStatus.ACTIVE,
      usefulLifeMonths: (dto.usefulLifeYears || 1) * 12,
      accumulatedDepreciation: accum,
      netBookValue: dto.netBookValue ?? cost - accum,
    });
    const saved = await this.repo.save(entity);
    return this.decorate(saved);
  }

  async update(id: string, dto: UpdateFixedAssetDto): Promise<any> {
    const a = await this.repo.findOne({ where: { id } });
    if (!a) throw new NotFoundException(`Fixed asset ${id} not found`);
    Object.assign(a, {
      ...dto,
      acquisitionDate: dto.acquisitionDate ? new Date(dto.acquisitionDate) : a.acquisitionDate,
      lastDepreciationDate: dto.lastDepreciationDate
        ? new Date(dto.lastDepreciationDate)
        : a.lastDepreciationDate,
      nextDepreciationDate: dto.nextDepreciationDate
        ? new Date(dto.nextDepreciationDate)
        : a.nextDepreciationDate,
      warrantyEndDate: dto.warrantyEndDate ? new Date(dto.warrantyEndDate) : a.warrantyEndDate,
      insuranceExpiryDate: dto.insuranceExpiryDate
        ? new Date(dto.insuranceExpiryDate)
        : a.insuranceExpiryDate,
    });
    a.netBookValue = Number(a.acquisitionCost) - Number(a.accumulatedDepreciation);
    const saved = await this.repo.save(a);
    return this.decorate(saved);
  }

  async remove(id: string): Promise<void> {
    const result = await this.repo.delete(id);
    if (!result.affected) throw new NotFoundException(`Fixed asset ${id} not found`);
  }

  // Aggregated dashboard/summary for the assets landing page.
  async getSummary(): Promise<any> {
    const rows = await this.repo.find();
    const byCategoryMap = new Map<
      string,
      { category: string; count: number; cost: number; nbv: number; depreciation: number }
    >();
    let totalCost = 0;
    let totalNbv = 0;
    let totalDep = 0;
    for (const a of rows) {
      const cost = Number(a.acquisitionCost) || 0;
      const dep = Number(a.accumulatedDepreciation) || 0;
      const nbv =
        a.netBookValue !== null && a.netBookValue !== undefined
          ? Number(a.netBookValue)
          : cost - dep;
      totalCost += cost;
      totalNbv += nbv;
      totalDep += dep;
      const key = a.assetCategory || 'Uncategorised';
      const entry = byCategoryMap.get(key) ?? {
        category: key,
        count: 0,
        cost: 0,
        nbv: 0,
        depreciation: 0,
      };
      entry.count += 1;
      entry.cost += cost;
      entry.nbv += nbv;
      entry.depreciation += dep;
      byCategoryMap.set(key, entry);
    }
    return {
      summary: {
        totalAssets: rows.length,
        totalCost,
        totalNetBookValue: totalNbv,
        totalDepreciation: totalDep,
        activeAssets: rows.filter((a) => a.status === AssetStatus.ACTIVE).length,
        underMaintenance: rows.filter((a) => a.status === AssetStatus.UNDER_MAINTENANCE).length,
        disposedThisYear: rows.filter(
          (a) =>
            a.status === AssetStatus.DISPOSED &&
            a.disposalDate &&
            new Date(a.disposalDate).getFullYear() === new Date().getFullYear(),
        ).length,
        // What one month's depreciation run would charge today.
        monthlyDepreciation: rows
          .filter((a) => a.status === AssetStatus.ACTIVE)
          .reduce((s, a) => s + monthlyCharge(a), 0),
      },
      byCategory: Array.from(byCategoryMap.values()),
    };
  }

  /**
   * Depreciation for one monthly period (default: the period containing
   * today) for every active asset whose depreciation has started by the
   * period end: one row per asset and period, posted to the ledger (Dr
   * depreciation expense, Cr accumulated depreciation). Running a period
   * again only picks up assets it has not done yet.
   */
  async runDepreciation(periodId?: string): Promise<{
    periodId: string;
    periodName: string;
    processed: number;
    alreadyDone: number;
    skipped: number;
    totalDepreciation: number;
    runDate: string;
  }> {
    const period = await this.monthPeriod(this.dataSource.manager, periodId, day(new Date()));
    const end = day(period.endDate);
    const assets = await this.repo.find({ where: { status: AssetStatus.ACTIVE } });
    let processed = 0;
    let alreadyDone = 0;
    let skipped = 0;
    let total = 0;
    for (const listed of assets) {
      const start = listed.depreciationStartDate
        ? day(listed.depreciationStartDate)
        : listed.acquisitionDate
          ? day(listed.acquisitionDate)
          : null;
      if (!start || start > end) {
        skipped += 1;
        continue;
      }
      const outcome = await this.dataSource.transaction(async (m) => {
        const a = await m.findOne(FixedAsset, {
          where: { id: listed.id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!a || a.status !== AssetStatus.ACTIVE) return 'skipped' as const;
        const done = await m.findOne(AssetDepreciation, {
          where: { assetId: a.id, periodId: period.id, kind: 'run' },
        });
        if (done) return 'done' as const;
        const amount = monthlyCharge(a);
        if (!(amount > 0)) return 'skipped' as const;
        await this.book(m, a, period, amount, 'run');
        return amount;
      });
      if (outcome === 'done') alreadyDone += 1;
      else if (outcome === 'skipped') skipped += 1;
      else {
        processed += 1;
        total += outcome;
      }
    }
    return {
      periodId: period.id,
      periodName: period.periodName,
      processed,
      alreadyDone,
      skipped,
      totalDepreciation: r2(total),
      runDate: new Date().toISOString(),
    };
  }

  /**
   * Manual depreciation adjustment on one asset (by id or code), recorded and
   * posted to the ledger in the open monthly period containing today. Can't
   * take the book value below salvage.
   */
  async manualDepreciationEntry(
    assetIdOrCode: string,
    amount: number,
    note?: string,
  ): Promise<any> {
    if (!assetIdOrCode || !(amount > 0)) {
      throw new BadRequestException('A valid asset and positive amount are required');
    }
    const found =
      (/^[0-9a-f-]{36}$/i.test(assetIdOrCode)
        ? await this.repo.findOne({ where: { id: assetIdOrCode } })
        : null) || (await this.repo.findOne({ where: { assetCode: assetIdOrCode } }));
    if (!found) {
      throw new NotFoundException(`Fixed asset ${assetIdOrCode} not found`);
    }
    await this.dataSource.transaction(async (m) => {
      const a = await m.findOneOrFail(FixedAsset, {
        where: { id: found.id },
        lock: { mode: 'pessimistic_write' },
      });
      const left = r2(
        (Number(a.acquisitionCost) || 0) -
          (Number(a.salvageValue) || 0) -
          (Number(a.accumulatedDepreciation) || 0),
      );
      if (amount > left)
        throw new BadRequestException(`Only ${left} is left to depreciate on ${a.assetCode}`);
      const period = await this.monthPeriod(m, undefined, day(new Date()));
      await this.book(m, a, period, r2(amount), 'adjustment', note);
    });
    return this.decorate((await this.repo.findOne({ where: { id: found.id } }))!);
  }
}
