import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AutomationRule } from '../entities/automation-rule.entity';
import { ruleProblems } from './automation-engine';

/** Fields the runner maintains; a form can't set them. */
const RUN_FIELDS = [
  'executionCount',
  'successRate',
  'avgExecutionTime',
  'lastRun',
  'nextRun',
  'companyId',
  'id',
] as const;

function editable(data: Partial<AutomationRule>): Partial<AutomationRule> {
  const out = { ...data } as Record<string, unknown>;
  for (const k of RUN_FIELDS) delete out[k];
  return out as Partial<AutomationRule>;
}

function check(rule: Partial<AutomationRule>): void {
  const problems = ruleProblems(rule);
  if (problems.length) throw new BadRequestException(problems.join('. '));
}

@Injectable()
export class AutomationRuleService {
  constructor(
    @InjectRepository(AutomationRule)
    private readonly automationRuleRepository: Repository<AutomationRule>,
  ) {}

  async create(companyId: string, data: Partial<AutomationRule>): Promise<AutomationRule> {
    const rule = this.automationRuleRepository.create({
      status: 'active',
      ...editable(data),
      companyId,
    });
    check(rule);
    return this.automationRuleRepository.save(rule);
  }

  async findAll(
    companyId: string,
    filters?: { status?: string; category?: string },
  ): Promise<AutomationRule[]> {
    const query = this.automationRuleRepository
      .createQueryBuilder('rule')
      .where('rule.companyId = :companyId', { companyId })
      .orderBy('rule.createdAt', 'DESC');

    if (filters?.status) {
      query.andWhere('rule.status = :status', { status: filters.status });
    }
    if (filters?.category) {
      query.andWhere('rule.category = :category', {
        category: filters.category,
      });
    }

    return query.getMany();
  }

  async findOne(companyId: string, id: string): Promise<AutomationRule> {
    const rule = await this.automationRuleRepository.findOne({
      where: { id, companyId },
    });
    if (!rule) {
      throw new NotFoundException(`Automation rule with ID ${id} not found`);
    }
    return rule;
  }

  async update(
    companyId: string,
    id: string,
    data: Partial<AutomationRule>,
  ): Promise<AutomationRule> {
    const rule = await this.findOne(companyId, id);
    Object.assign(rule, editable(data));
    check(rule);
    return this.automationRuleRepository.save(rule);
  }

  async delete(companyId: string, id: string): Promise<void> {
    const rule = await this.findOne(companyId, id);
    await this.automationRuleRepository.remove(rule);
  }
}
