import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EntityBodyPipe } from '../../../common/validation/entity-body.pipe';
import { ExpenseApprovalRule } from '../entities/expense-approval-rule.entity';
import { ExpenseCategory } from '../entities/expense-category.entity';
import { ExpenseClaim } from '../entities/expense-claim.entity';
import { orderedLevels, ruleProblems } from '../expenses/expense-policy';

const SYSTEM_FIELDS = ['id', 'companyId', 'createdAt', 'updatedAt'] as const;
const strip = <T extends object>(body: Partial<T>): Partial<T> => {
  const out: Record<string, unknown> = { ...body };
  for (const f of SYSTEM_FIELDS) delete out[f];
  return out as Partial<T>;
};

/** Expense categories and their claim policy (tenant-filtered repositories). */
@ApiTags('HR - Expense Settings')
@Controller('hr/expense-categories')
export class ExpenseCategoryController {
  constructor(
    @InjectRepository(ExpenseCategory) private readonly categories: Repository<ExpenseCategory>,
    @InjectRepository(ExpenseClaim) private readonly claims: Repository<ExpenseClaim>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Expense categories with how many claims use each' })
  async findAll(): Promise<(ExpenseCategory & { usageCount: number })[]> {
    const [rows, usage] = await Promise.all([
      this.categories.find({ order: { name: 'ASC' } }),
      this.claims
        .createQueryBuilder('c')
        .select('LOWER(TRIM(c.category))', 'name')
        .addSelect('COUNT(*)', 'count')
        .where('c.category IS NOT NULL')
        .groupBy('LOWER(TRIM(c.category))')
        .getRawMany<{ name: string; count: string }>(),
    ]);
    const used = new Map(usage.map((u) => [u.name, Number(u.count)]));
    return rows.map((r) => ({ ...r, usageCount: used.get(r.name.trim().toLowerCase()) ?? 0 }));
  }

  @Post()
  @ApiOperation({ summary: 'Add an expense category' })
  async create(
    @Body(new EntityBodyPipe(ExpenseCategory)) body: Partial<ExpenseCategory>,
  ): Promise<ExpenseCategory> {
    const data = strip(body);
    this.check(data, true);
    await this.assertNameFree(data.name!);
    return this.categories.save(this.categories.create({ ...data, name: data.name!.trim() }));
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a category or its policy' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new EntityBodyPipe(ExpenseCategory)) body: Partial<ExpenseCategory>,
  ): Promise<ExpenseCategory> {
    const row = await this.get(id);
    const data = strip(body);
    this.check(data, false);
    if (
      data.name !== undefined &&
      data.name.trim().toLowerCase() !== row.name.trim().toLowerCase()
    ) {
      const used = await this.usage(row.name);
      if (used) {
        throw new ConflictException(
          `${used} claim(s) use ${row.name}; deactivate it and add a new category instead of renaming`,
        );
      }
      await this.assertNameFree(data.name, id);
      data.name = data.name.trim();
    }
    return this.categories.save(Object.assign(row, data));
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a category no claim uses' })
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<{ success: boolean }> {
    const row = await this.get(id);
    const used = await this.usage(row.name);
    if (used)
      throw new ConflictException(`${used} claim(s) use ${row.name}; deactivate it instead`);
    await this.categories.remove(row);
    return { success: true };
  }

  private async get(id: string) {
    const row = await this.categories.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Expense category ${id} not found`);
    return row;
  }

  private usage(name: string): Promise<number> {
    return this.claims
      .createQueryBuilder('c')
      .where('LOWER(TRIM(c.category)) = :name', { name: name.trim().toLowerCase() })
      .getCount();
  }

  private async assertNameFree(name: string, exceptId?: string) {
    const clash = await this.categories
      .createQueryBuilder('c')
      .where('LOWER(TRIM(c.name)) = :name', { name: name.trim().toLowerCase() })
      .getOne();
    if (clash && clash.id !== exceptId)
      throw new ConflictException(`A category named ${clash.name} already exists`);
  }

  private check(body: Partial<ExpenseCategory>, creating: boolean) {
    if ((creating || body.name !== undefined) && !body.name?.trim())
      throw new BadRequestException('name is required');
    for (const f of ['maxAmount', 'receiptThreshold', 'submissionWindowDays'] as const) {
      const v = body[f];
      if (v !== undefined && v !== null && !(Number(v) >= 0))
        throw new BadRequestException(`${f} must be zero or more`);
    }
  }
}

/** Expense approval matrix: amount bands per category and their approval levels. */
@ApiTags('HR - Expense Settings')
@Controller('hr/expense-approval-rules')
export class ExpenseApprovalRuleController {
  constructor(
    @InjectRepository(ExpenseApprovalRule) private readonly rules: Repository<ExpenseApprovalRule>,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Approval rules' })
  findAll(): Promise<ExpenseApprovalRule[]> {
    return this.rules.find({ order: { category: 'ASC', minAmount: 'ASC' } });
  }

  @Post()
  @ApiOperation({ summary: 'Add an approval rule' })
  create(
    @Body(new EntityBodyPipe(ExpenseApprovalRule)) body: Partial<ExpenseApprovalRule>,
  ): Promise<ExpenseApprovalRule> {
    const data = this.clean(strip(body));
    return this.rules.save(this.rules.create(data));
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update an approval rule' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new EntityBodyPipe(ExpenseApprovalRule)) body: Partial<ExpenseApprovalRule>,
  ): Promise<ExpenseApprovalRule> {
    const row = await this.rules.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Approval rule ${id} not found`);
    const merged = this.clean({ ...row, ...strip(body) });
    return this.rules.save(Object.assign(row, merged));
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an approval rule' })
  async remove(@Param('id', ParseUUIDPipe) id: string): Promise<{ success: boolean }> {
    const row = await this.rules.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Approval rule ${id} not found`);
    await this.rules.remove(row);
    return { success: true };
  }

  private clean(body: Partial<ExpenseApprovalRule>): Partial<ExpenseApprovalRule> {
    const problems = ruleProblems(body as any);
    if (problems.length) throw new BadRequestException(problems.join('; '));
    return {
      ...body,
      name: body.name!.trim(),
      category: body.category?.trim() ? body.category.trim() : null,
      levels: orderedLevels(body as any),
    };
  }
}
