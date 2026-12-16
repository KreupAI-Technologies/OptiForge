import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Type } from 'class-transformer';
import { IsInt, IsNumber, IsOptional, Max, Min } from 'class-validator';
import { DataSource, Repository } from 'typeorm';
import { nextDocumentNumber } from '../../../common/numbering';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import {
  Budget,
  BudgetLine,
  BudgetStatus,
  BudgetType,
} from '../entities/budget.entity';
import { FinancialYear } from '../entities/financial-period.entity';

/** Roll one year's budgets forward into another year as new drafts. */
export class CopyBudgetYearDto {
  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2999)
  fromYear: number;

  @Type(() => Number)
  @IsInt()
  @Min(1900)
  @Max(2999)
  toYear: number;

  /** Percentage applied to every budgeted amount (e.g. 5 = +5%, -10 = -10%). */
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(-100)
  @Max(1000)
  upliftPercent?: number;
}

export interface CreateBudgetDto {
  budgetCode: string;
  budgetName: string;
  financialYearId?: string;
  budgetType?: BudgetType;
  startDate?: string;
  endDate?: string;
  status?: BudgetStatus;
  department?: string;
  costCenter?: string;
  project?: string;
  location?: string;
  totalBudgetedAmount?: number;
  totalActualAmount?: number;
  description?: string;
  approvedBy?: string;
  approvedAt?: string;
  version?: number;
  notes?: string;
  createdBy?: string;
}

export type UpdateBudgetDto = Partial<CreateBudgetDto>;

@Injectable()
export class BudgetCrudService {
  constructor(
    @InjectRepository(Budget)
    private readonly repo: Repository<Budget>,
    private readonly dataSource: DataSource,
  ) {}

  private decorate(b: Budget) {
    const total = Number(b.totalBudgetedAmount) || 0;
    const spent = Number(b.totalActualAmount) || 0;
    const remaining = total - spent;
    const variance = Number(b.totalVariance) || total - spent;
    const variancePercent = total !== 0 ? (variance / total) * 100 : 0;
    return {
      id: b.id,
      budgetCode: b.budgetCode,
      budgetName: b.budgetName,
      fiscalYear: b.startDate
        ? new Date(b.startDate).getFullYear().toString()
        : '',
      department: b.department || '',
      costCenter: b.costCenter || '',
      budgetType: b.budgetType,
      totalBudget: total,
      allocated: total,
      spent,
      remaining,
      variance,
      variancePercent: Number(variancePercent.toFixed(2)),
      status: b.status,
      startDate: b.startDate,
      endDate: b.endDate,
      approvedBy: b.approvedBy || undefined,
      approvedDate: b.approvedAt || undefined,
      revisions: (Number(b.version) || 1) - 1,
      description: b.description,
      utilizationPercentage: Number(b.utilizationPercentage) || 0,
    };
  }

  async findAll(filters?: {
    status?: string;
    budgetType?: string;
    department?: string;
    search?: string;
  }): Promise<any[]> {
    const qb = this.repo.createQueryBuilder('b');
    if (filters?.status && filters.status !== 'all') {
      qb.andWhere('b.status = :status', { status: filters.status });
    }
    if (filters?.budgetType && filters.budgetType !== 'all') {
      qb.andWhere('b.budgetType = :bt', { bt: filters.budgetType });
    }
    if (filters?.department && filters.department !== 'all') {
      qb.andWhere('b.department = :dept', { dept: filters.department });
    }
    if (filters?.search) {
      qb.andWhere(
        '(b.budgetName ILIKE :s OR b.budgetCode ILIKE :s OR b.department ILIKE :s)',
        { s: `%${filters.search}%` },
      );
    }
    qb.orderBy('b.createdAt', 'DESC');
    const rows = await qb.getMany();
    return rows.map((r) => this.decorate(r));
  }

  async findOne(id: string): Promise<any> {
    const b = await this.repo.findOne({ where: { id } });
    if (!b) throw new NotFoundException(`Budget ${id} not found`);
    return this.decorate(b);
  }

  /** Approval and actuals are not typed in on the form. */
  private editable(dto: UpdateBudgetDto & { totalBudget?: number }) {
    // Status changes keep going through update (budget lock/unlock); create
    // always starts a Draft.
    const {
      approvedBy: _ab,
      approvedAt: _aa,
      createdBy: _cb,
      totalActualAmount: _ta,
      version: _v,
      totalBudget,
      ...rest
    } = dto;
    const out: UpdateBudgetDto = { ...rest };
    if (out.totalBudgetedAmount === undefined && totalBudget !== undefined) {
      out.totalBudgetedAmount = Number(totalBudget);
    }
    if (out.budgetType !== undefined) {
      const t = String(out.budgetType);
      const match = Object.values(BudgetType).find(
        (v) => v === t || v === `${t} Budget`,
      );
      if (!match) {
        throw new BadRequestException(
          `Budget type must be one of ${Object.values(BudgetType).join(', ')}`,
        );
      }
      out.budgetType = match;
    }
    if (
      out.totalBudgetedAmount !== undefined &&
      !(Number(out.totalBudgetedAmount) >= 0)
    ) {
      throw new BadRequestException('Budgeted amount must be zero or more');
    }
    return out;
  }

  async create(input: CreateBudgetDto & { totalBudget?: number }): Promise<any> {
    const dto = this.editable(input) as CreateBudgetDto;
    const startDate = dto.startDate ? new Date(dto.startDate) : new Date();
    const endDate = dto.endDate ? new Date(dto.endDate) : new Date(startDate);
    if (!dto.endDate) endDate.setFullYear(endDate.getFullYear() + 1, endDate.getMonth(), endDate.getDate() - 1);
    if (endDate < startDate) {
      throw new BadRequestException('End date is before start date');
    }
    return this.dataSource.transaction(async (manager) => {
      let financialYearId = dto.financialYearId;
      if (!financialYearId) {
        const fy = await manager
          .getRepository(FinancialYear)
          .createQueryBuilder('fy')
          .where('fy.startDate <= :d AND fy.endDate >= :d', {
            d: startDate.toISOString().slice(0, 10),
          })
          .getOne();
        if (!fy) {
          throw new BadRequestException(
            `No financial year covers ${startDate.toISOString().slice(0, 10)}; create it under Accounting > Periods first`,
          );
        }
        financialYearId = fy.id;
      }
      const budgetCode =
        dto.budgetCode?.trim() ||
        (await nextDocumentNumber(manager, Budget, 'budgetCode', {
          prefix: `BUD-${startDate.getFullYear()}-`,
          width: 4,
        }));
      const total = Number(dto.totalBudgetedAmount) || 0;
      const entity = manager.getRepository(Budget).create({
        ...dto,
        budgetCode,
        financialYearId,
        startDate,
        endDate,
        budgetType: dto.budgetType ?? BudgetType.OPERATING,
        status: BudgetStatus.DRAFT,
        totalBudgetedAmount: total,
        totalActualAmount: 0,
        totalVariance: total,
        createdBy: TenantContext.current()?.username ?? 'system',
      } as Partial<Budget>);
      const saved = await manager.getRepository(Budget).save(entity);
      return this.decorate(saved);
    });
  }

  async update(
    id: string,
    input: UpdateBudgetDto & { totalBudget?: number },
  ): Promise<any> {
    const dto = this.editable(input);
    const b = await this.repo.findOne({ where: { id } });
    if (!b) throw new NotFoundException(`Budget ${id} not found`);
    Object.assign(b, {
      ...dto,
      startDate: dto.startDate ? new Date(dto.startDate) : b.startDate,
      endDate: dto.endDate ? new Date(dto.endDate) : b.endDate,
      approvedAt: dto.approvedAt ? new Date(dto.approvedAt) : b.approvedAt,
    });
    if (
      dto.totalBudgetedAmount !== undefined ||
      dto.totalActualAmount !== undefined
    ) {
      b.totalVariance =
        Number(b.totalBudgetedAmount) - Number(b.totalActualAmount);
    }
    const saved = await this.repo.save(b);
    return this.decorate(saved);
  }

  /**
   * Copy every budget that starts in `fromYear` into `toYear`: dates shift by
   * whole years, amounts take the uplift, actuals start at zero and each copy
   * is a Draft that goes through approval again. The target financial year
   * must exist; a code that is already taken stops the whole copy.
   */
  async copyYear(dto: CopyBudgetYearDto): Promise<{ created: any[] }> {
    if (dto.fromYear === dto.toYear) {
      throw new BadRequestException('Choose a different target year');
    }
    const shift = dto.toYear - dto.fromYear;
    const factor = 1 + (Number(dto.upliftPercent) || 0) / 100;
    const round = (n: number) => Math.round(n * factor * 100) / 100;
    const shiftDate = (d: Date | string) => {
      const x = new Date(d);
      x.setFullYear(x.getFullYear() + shift);
      return x;
    };
    const actor = TenantContext.current()?.username ?? 'system';

    return this.dataSource.transaction(async (manager) => {
      const sources = await manager
        .getRepository(Budget)
        .createQueryBuilder('b')
        .leftJoinAndSelect('b.lines', 'l')
        .where('EXTRACT(YEAR FROM b.startDate) = :y', { y: dto.fromYear })
        .orderBy('b.budgetCode', 'ASC')
        .getMany();
      if (!sources.length) {
        throw new NotFoundException(`No budgets start in ${dto.fromYear}`);
      }

      const years = await manager.getRepository(FinancialYear).find();
      const created: Budget[] = [];
      for (const src of sources) {
        const startDate = shiftDate(src.startDate);
        const endDate = shiftDate(src.endDate);
        const fy = years.find(
          (y) =>
            new Date(y.startDate) <= startDate &&
            startDate <= new Date(y.endDate),
        );
        if (!fy) {
          throw new BadRequestException(
            `No financial year covers ${startDate.toISOString().slice(0, 10)}; create it before copying budgets into ${dto.toYear}`,
          );
        }
        const base = src.budgetCode.replace(
          new RegExp(`${dto.fromYear}`),
          String(dto.toYear),
        );
        const budgetCode =
          base !== src.budgetCode
            ? base
            : `${src.budgetCode}-${dto.toYear}`.slice(0, 50);
        const taken = await manager
          .getRepository(Budget)
          .findOne({ where: { budgetCode } });
        if (taken) {
          throw new ConflictException(
            `Budget ${budgetCode} already exists; ${dto.toYear} has already been planned from ${dto.fromYear}`,
          );
        }
        const total = round(Number(src.totalBudgetedAmount) || 0);
        const copy = manager.getRepository(Budget).create({
          budgetCode,
          budgetName: src.budgetName.replace(
            String(dto.fromYear),
            String(dto.toYear),
          ),
          financialYearId: fy.id,
          budgetType: src.budgetType,
          startDate,
          endDate,
          status: BudgetStatus.DRAFT,
          department: src.department,
          costCenter: src.costCenter,
          project: src.project,
          location: src.location,
          totalBudgetedAmount: total,
          totalActualAmount: 0,
          totalVariance: total,
          utilizationPercentage: 0,
          description: src.description,
          version: 1,
          notes: `Copied from ${src.budgetCode}${factor !== 1 ? ` with ${dto.upliftPercent}% uplift` : ''}`,
          createdBy: actor,
        } as Partial<Budget>);
        const saved = await manager.getRepository(Budget).save(copy);
        const lines = (src.lines ?? []).map((l) => {
          const amount = round(Number(l.annualBudgetedAmount) || 0);
          return manager.getRepository(BudgetLine).create({
            budgetId: saved.id,
            accountId: l.accountId,
            accountName: l.accountName,
            accountCode: l.accountCode,
            periodWiseBudget: null as any,
            annualBudgetedAmount: amount,
            annualActualAmount: 0,
            annualVariance: amount,
            utilizationPercentage: 0,
            costCenter: l.costCenter,
            department: l.department,
            project: l.project,
            notes: l.notes,
          });
        });
        if (lines.length) await manager.getRepository(BudgetLine).save(lines);
        created.push(saved);
      }
      return { created: created.map((b) => this.decorate(b)) };
    });
  }

  async remove(id: string): Promise<void> {
    const result = await this.repo.delete(id);
    if (!result.affected) throw new NotFoundException(`Budget ${id} not found`);
  }
}
