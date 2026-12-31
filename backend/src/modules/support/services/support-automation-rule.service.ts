import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SupportAutomationRule } from '../entities/support-automation-rule.entity';
import { nextDocumentNumber } from '../../../common/numbering';

@Injectable()
export class SupportAutomationRuleService {
  constructor(
    @InjectRepository(SupportAutomationRule)
    private readonly repo: Repository<SupportAutomationRule>,
  ) {}

  async findAll(
    companyId: string,
    options?: { category?: string; active?: boolean },
  ): Promise<SupportAutomationRule[]> {
    const where: Record<string, unknown> = { companyId };
    if (options?.category) where.category = options.category;
    if (options?.active !== undefined) where.active = options.active;
    return this.repo.find({
      where,
      order: { priority: 'ASC', createdAt: 'DESC' },
    });
  }

  async findOne(id: string): Promise<SupportAutomationRule> {
    const rule = await this.repo.findOne({ where: { id } });
    if (!rule) throw new NotFoundException(`Automation rule ${id} not found`);
    return rule;
  }

  async create(
    data: Partial<SupportAutomationRule> & { companyId: string },
  ): Promise<SupportAutomationRule> {
    if (!data.ruleId) {
      data.ruleId = await nextDocumentNumber(this.repo, 'ruleId', {
        companyId: data.companyId,
        format: (next) => `AUT-${String(next).padStart(3, '0')}`,
      });
    }
    const entity = this.repo.create({ ...data, activeSince: new Date() });
    return this.repo.save(entity);
  }

  async update(id: string, data: Partial<SupportAutomationRule>): Promise<SupportAutomationRule> {
    const rule = await this.findOne(id);
    const { activeSince } = rule;
    const switchedOn = data.active === true && !rule.active;
    const newTrigger =
      data.trigger !== undefined && JSON.stringify(data.trigger) !== JSON.stringify(rule.trigger);
    Object.assign(rule, data);
    // Tickets already past the rule's time are left alone, so an edit cannot sweep up old ones.
    rule.activeSince = switchedOn || newTrigger ? new Date() : activeSince;
    return this.repo.save(rule);
  }

  async remove(id: string): Promise<void> {
    const rule = await this.findOne(id);
    await this.repo.remove(rule);
  }
}
