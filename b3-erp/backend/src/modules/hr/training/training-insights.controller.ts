import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { DataSource } from 'typeorm';
import { PrismaService } from '../../prisma/prisma.service';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { nextDocumentNumberPrisma } from '../../../common/numbering/document-sequence';
import { TrainingEnrollment } from '../entities/training-enrollment.entity';
import { TrainingBudget } from '../entities/training-budget.entity';
import { TrainingFeedback } from '../entities/training-feedback.entity';
import { TrainingProgram } from '../entities/training-program.entity';
import { Employee } from '../entities/employee.entity';
import { PerformanceReview } from '../entities/performance-review.entity';
import {
  costRange,
  ICost,
  IEnrollment,
  trainingCostAnalytics,
  trainingImpact,
} from './training-insights';

export const TRAINING_COST_TYPES = [
  'program',
  'venue',
  'trainer',
  'material',
  'travel',
  'certification',
  'other',
] as const;

export class CreateTrainingCostDto {
  @IsIn(TRAINING_COST_TYPES as unknown as string[])
  costType!: string;

  @IsString()
  @MaxLength(500)
  description!: string;

  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  amount!: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  taxAmount?: number;

  @IsDateString()
  costDate!: string;

  @IsOptional() @IsString() budgetId?: string;
  @IsOptional() @IsString() programId?: string;
  @IsOptional() @IsString() @MaxLength(200) vendorName?: string;
  @IsOptional() @IsString() @MaxLength(100) invoiceNumber?: string;
  @IsOptional() @IsDateString() invoiceDate?: string;
  @IsOptional() @IsString() @MaxLength(200) departmentName?: string;
}

const day = (d: unknown): string | null => {
  if (!d) return null;
  const t = new Date(d as any);
  return Number.isNaN(t.getTime()) ? null : t.toISOString().slice(0, 10);
};
const reviewScore = (r: PerformanceReview) => {
  for (const v of [r.calibratedRating, r.finalRating, r.managerRating]) {
    const n = Number(v);
    if (v !== null && v !== undefined && Number.isFinite(n) && n > 0) return n;
  }
  return null;
};

/** Training costs ledger and the training cost / impact analytics (tenant-scoped). */
@ApiTags('HR - Training Costs')
@Controller('hr/training-costs')
export class TrainingInsightsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dataSource: DataSource,
  ) {}

  private async costs(): Promise<ICost[]> {
    const rows = await this.prisma.trainingCost.findMany({ orderBy: { costDate: 'desc' } });
    return rows.map((c) => ({
      amount: Number(c.totalAmount),
      costDate: day(c.costDate) ?? '',
      vendorName: c.vendorName,
      costType: c.costType,
      programId: c.programId,
      programName: c.programName,
      departmentName: c.departmentName,
      budgetId: c.budgetId,
    }));
  }

  private async enrollments(): Promise<IEnrollment[]> {
    const rows = await this.dataSource.getRepository(TrainingEnrollment).find();
    return rows.map((e) => ({
      employeeId: e.employeeId ?? null,
      department: e.department ?? null,
      programId: e.programId ?? null,
      programTitle: e.programTitle ?? null,
      startDate: day(e.startDate),
      completedAt: day(e.completedAt),
      duration: e.duration == null ? null : Number(e.duration),
      status: e.status ?? null,
      passed: e.passed ?? null,
    }));
  }

  @Get()
  @ApiOperation({
    summary: 'Recorded training costs, newest first (optionally from/to YYYY-MM-DD)',
  })
  async list(@Query('from') from?: string, @Query('to') to?: string) {
    const where: Record<string, unknown> = {};
    if (from || to) {
      const range: Record<string, Date> = {};
      if (from) range.gte = new Date(from);
      if (to) range.lte = new Date(`${to}T23:59:59.999Z`);
      if (Object.values(range).some((d) => Number.isNaN(d.getTime())))
        throw new BadRequestException('from/to must be YYYY-MM-DD');
      where.costDate = range;
    }
    return this.prisma.trainingCost.findMany({ where, orderBy: { costDate: 'desc' }, take: 500 });
  }

  @Get('analytics')
  @ApiOperation({
    summary:
      'Spend, cost per employee/hour, vendor and type breakdown, budgets near limit (range=ytd|last-quarter|last-year)',
  })
  async analytics(@Query('range') range = 'ytd') {
    if (!['ytd', 'last-quarter', 'last-year'].includes(range))
      throw new BadRequestException('range must be ytd, last-quarter or last-year');
    const r = costRange(range, new Date());
    const budgets = await this.dataSource
      .getRepository(TrainingBudget)
      .find({ where: { isActive: true } });
    const out = trainingCostAnalytics(
      await this.costs(),
      await this.enrollments(),
      budgets.map((b) => ({
        id: b.id,
        name: [b.departmentName || b.employeeName || b.budgetCode, b.fiscalYear]
          .filter(Boolean)
          .join(' · '),
        allocated: Number(b.allocatedAmount ?? 0),
        utilized: Number(b.utilizedAmount ?? 0),
      })),
      r.range,
      r.prev,
    );
    return { ...out, label: r.label };
  }

  @Get('impact')
  @ApiOperation({
    summary:
      'Training impact over the last 12 months: completion, feedback, retention and reviews of trained vs untrained employees',
  })
  async impact(@Query('department') department?: string) {
    const today = new Date();
    const from = new Date(
      Date.UTC(today.getUTCFullYear() - 1, today.getUTCMonth(), today.getUTCDate() + 1),
    );
    const window = { from: day(from)!, to: day(today)! };
    const employees = await this.dataSource
      .getRepository(Employee)
      .find({ relations: { department: true } });
    const deptOf = new Map(employees.map((e) => [e.id, e.department?.name ?? null]));
    const reviews = await this.dataSource.getRepository(PerformanceReview).find();
    const feedback = await this.dataSource.getRepository(TrainingFeedback).find();
    return trainingImpact(
      {
        costs: await this.costs(),
        enrollments: (await this.enrollments()).map((e) => ({
          ...e,
          department: e.department || (e.employeeId ? (deptOf.get(e.employeeId) ?? null) : null),
        })),
        employees: employees.map((e) => ({
          id: e.id,
          department: e.department?.name ?? null,
          joiningDate: day(e.joiningDate),
          relievingDate: day(e.relievingDate),
          isExited: !!e.isExited,
        })),
        reviews: reviews.map((r) => ({
          employeeId: r.employeeId,
          score: reviewScore(r),
          at: day(r.completedDate ?? r.reviewDate ?? r.reviewPeriodTo),
          isPromotionRecommended: r.isPromotionRecommended ?? null,
        })),
        feedback: feedback.map((f) => ({
          rating: f.rating ?? null,
          wouldRecommend: f.wouldRecommend ?? null,
          department: f.employeeId ? (deptOf.get(f.employeeId) ?? null) : null,
        })),
      },
      window,
      department || null,
    );
  }

  @Post()
  @ApiOperation({
    summary: 'Record a training cost; a budget, if given, has its used amount raised',
  })
  async create(@Body() dto: CreateTrainingCostDto) {
    const companyId = TenantContext.companyId();
    if (!companyId) throw new BadRequestException('Pick a company first');
    const costDate = new Date(dto.costDate);
    let budget: TrainingBudget | null = null;
    if (dto.budgetId) {
      budget = await this.dataSource
        .getRepository(TrainingBudget)
        .findOne({ where: { id: dto.budgetId } });
      if (!budget) throw new BadRequestException('Unknown training budget');
    }
    let programName: string | null = null;
    if (dto.programId) {
      const program = await this.dataSource
        .getRepository(TrainingProgram)
        .findOne({ where: { id: dto.programId } });
      if (!program) throw new BadRequestException('Unknown training program');
      programName = program.title ?? program.code ?? null;
    }
    const totalAmount = Math.round((dto.amount + (dto.taxAmount ?? 0)) * 100) / 100;
    const costCode = await nextDocumentNumberPrisma(this.prisma, 'TrainingCost', 'costCode', {
      companyId,
      format: (n) => `TC-${String(n).padStart(5, '0')}`,
    });
    const cost = await this.prisma.trainingCost.create({
      data: {
        costCode,
        budgetId: budget?.id ?? null,
        costType: dto.costType,
        description: dto.description,
        programId: dto.programId ?? null,
        programName,
        departmentName: dto.departmentName || budget?.departmentName || null,
        departmentId: budget?.departmentId ?? null,
        amount: dto.amount,
        taxAmount: dto.taxAmount ?? null,
        totalAmount,
        vendorName: dto.vendorName || null,
        invoiceNumber: dto.invoiceNumber || null,
        invoiceDate: dto.invoiceDate ? new Date(dto.invoiceDate) : null,
        costDate,
        fiscalYear: budget?.fiscalYear || String(costDate.getUTCFullYear()),
        status: 'incurred',
        paymentStatus: 'pending',
        companyId,
      },
    });
    if (budget) await this.adjustBudget(budget.id, totalAmount);
    return cost;
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a recorded cost that is not paid; its budget is given the amount back',
  })
  async remove(@Param('id') id: string) {
    const cost = await this.prisma.trainingCost.findFirst({ where: { id } });
    if (!cost) throw new NotFoundException('Training cost not found');
    if (cost.paymentStatus === 'paid' || cost.status === 'paid')
      throw new BadRequestException('A paid cost cannot be deleted');
    await this.prisma.trainingCost.delete({ where: { id } });
    if (cost.budgetId) await this.adjustBudget(cost.budgetId, -Number(cost.totalAmount));
    return { success: true };
  }

  /** Atomic used/remaining change on the budget row. */
  private async adjustBudget(budgetId: string, delta: number) {
    await this.dataSource
      .getRepository(TrainingBudget)
      .createQueryBuilder()
      .update()
      .set({
        utilizedAmount: () => `"utilizedAmount" + ${Number(delta)}`,
        remainingAmount: () => `"remainingAmount" - ${Number(delta)}`,
      })
      .where('id = :id', { id: budgetId })
      .execute();
  }
}
