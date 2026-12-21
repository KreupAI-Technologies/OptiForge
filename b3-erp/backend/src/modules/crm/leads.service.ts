import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CrmMastersService } from './crm-masters.service';
import {
  conversionBlocker,
  leadToOpportunity,
  statusAfterConversion,
} from './services/lead-conversion';
import { stampWonAt } from './engines/conversion-report';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like, In } from 'typeorm';
import { Lead } from './entities/lead.entity';
import { SalesTerritory } from './entities/sales-territory.entity';
import { AssignmentRule } from './entities/assignment-rule.entity';
import { chooseAssignment } from './services/assignment-rule-matcher';
import { LeadScoringService } from './services/lead-scoring.service';
import { CrmWorkflowRuleService } from './services/crm-workflow-rule.service';
import { CreateLeadDto } from './dto/create-lead.dto';
import { UpdateLeadDto } from './dto/update-lead.dto';

export interface LeadFilterDto {
  search?: string;
  status?: string;
  rating?: string;
  assignedTo?: string;
  leadSource?: string;
  tags?: string[];
  page?: number;
  limit?: number;
}

@Injectable()
export class LeadsService {
  constructor(
    @InjectRepository(Lead)
    private readonly leadRepository: Repository<Lead>,
    @InjectRepository(SalesTerritory)
    private readonly territoryRepository: Repository<SalesTerritory>,
    @InjectRepository(AssignmentRule)
    private readonly assignmentRuleRepository: Repository<AssignmentRule>,
    private readonly scoring: LeadScoringService,
    private readonly workflows: CrmWorkflowRuleService,
    private readonly masters: CrmMastersService,
  ) {}

  async create(createLeadDto: CreateLeadDto): Promise<Lead> {
    const lead = this.leadRepository.create(createLeadDto);
    stampWonAt(lead, null);

    // Score with the company's scoring rules if not provided
    if (!lead.leadScore) {
      lead.leadScore = await this.scoring.scoreFor(lead);
    }

    // Auto-assign lead based on region
    await this.autoAssignLead(lead);

    const saved = await this.leadRepository.save(lead);
    await this.workflows.onLeadEvent(saved, 'record_created');
    return saved;
  }

  async findAll(
    filters?: LeadFilterDto,
  ): Promise<{ data: Lead[]; total: number; page: number; limit: number }> {
    const page = filters?.page || 1;
    const limit = filters?.limit || 10;
    const skip = (page - 1) * limit;

    const queryBuilder = this.leadRepository.createQueryBuilder('lead');

    // Apply search filter
    if (filters?.search) {
      queryBuilder.andWhere(
        '(lead.firstName LIKE :search OR lead.lastName LIKE :search OR lead.company LIKE :search OR lead.email LIKE :search)',
        { search: `%${filters.search}%` },
      );
    }

    // Apply status filter
    if (filters?.status) {
      queryBuilder.andWhere('lead.status = :status', { status: filters.status });
    }

    // Apply rating filter
    if (filters?.rating) {
      queryBuilder.andWhere('lead.rating = :rating', { rating: filters.rating });
    }

    // Apply assignedTo filter
    if (filters?.assignedTo) {
      queryBuilder.andWhere('lead.assignedTo = :assignedTo', { assignedTo: filters.assignedTo });
    }

    // Apply leadSource filter
    if (filters?.leadSource) {
      queryBuilder.andWhere('lead.leadSource = :leadSource', { leadSource: filters.leadSource });
    }

    // Apply tags filter
    if (filters?.tags && filters.tags.length > 0) {
      queryBuilder.andWhere('lead.tags && :tags', { tags: filters.tags });
    }

    // Get total count
    const total = await queryBuilder.getCount();

    // Apply pagination
    queryBuilder.skip(skip).take(limit);

    // Order by creation date
    queryBuilder.orderBy('lead.createdAt', 'DESC');

    const data = await queryBuilder.getMany();

    return {
      data,
      total,
      page,
      limit,
    };
  }

  async findOne(id: string): Promise<Lead> {
    const lead = await this.leadRepository.findOne({ where: { id } });

    if (!lead) {
      throw new NotFoundException(`Lead with ID ${id} not found`);
    }

    return lead;
  }

  async update(id: string, updateLeadDto: UpdateLeadDto): Promise<Lead> {
    const lead = await this.findOne(id);
    const before = { ...lead } as Record<string, any>;

    const { estimatedCloseDate, ...rest } = updateLeadDto;
    Object.assign(lead, rest);

    if (estimatedCloseDate) {
      lead.estimatedCloseDate = new Date(estimatedCloseDate);
    }
    stampWonAt(lead, before.status);

    // Recalculate lead score if relevant fields changed
    if (this.shouldRecalculateScore(updateLeadDto)) {
      lead.leadScore = await this.scoring.scoreFor(lead);
    }

    const saved = await this.leadRepository.save(lead);
    const changed = Object.keys(rest).filter(
      (k) => JSON.stringify(before[k]) !== JSON.stringify((saved as any)[k]),
    );
    if (changed.length) await this.workflows.onLeadEvent(saved, 'record_updated', changed);
    return saved;
  }

  async remove(id: string): Promise<void> {
    const lead = await this.findOne(id);
    await this.leadRepository.remove(lead);
  }

  async getStats(): Promise<{
    total: number;
    byStatus: Record<string, number>;
    byRating: Record<string, number>;
    totalValue: number;
  }> {
    const leads = await this.leadRepository.find();

    const stats = {
      total: leads.length,
      byStatus: {} as Record<string, number>,
      byRating: {} as Record<string, number>,
      totalValue: 0,
    };

    leads.forEach((lead) => {
      // Count by status
      stats.byStatus[lead.status] = (stats.byStatus[lead.status] || 0) + 1;

      // Count by rating
      stats.byRating[lead.rating] = (stats.byRating[lead.rating] || 0) + 1;

      // Sum total value
      if (lead.estimatedValue) {
        stats.totalValue += Number(lead.estimatedValue);
      }
    });

    return stats;
  }

  async convertToCustomer(id: string): Promise<Lead> {
    const lead = await this.findOne(id);
    const previous = lead.status;
    lead.status = 'won' as any;
    stampWonAt(lead, previous);
    return await this.leadRepository.save(lead);
  }

  /** Creates an opportunity from the lead and links the two. */
  async convertToOpportunity(id: string) {
    const lead = await this.findOne(id);
    const blocked = conversionBlocker(lead);
    if (blocked) throw new BadRequestException(blocked);
    if (!lead.companyId) throw new BadRequestException('The lead has no company');
    const opportunity = await this.masters.createOpportunity(leadToOpportunity(lead));
    lead.customFields = {
      ...(lead.customFields ?? {}),
      convertedOpportunityId: opportunity.id,
      convertedAt: new Date().toISOString(),
    };
    lead.status = statusAfterConversion(lead.status);
    await this.leadRepository.save(lead);
    return { lead, opportunity };
  }

  async updateLastContactDate(id: string): Promise<Lead> {
    const lead = await this.findOne(id);
    lead.lastContactDate = new Date();
    return await this.leadRepository.save(lead);
  }

  async getLeadSourceAnalytics(): Promise<any[]> {
    const analytics = await this.leadRepository
      .createQueryBuilder('lead')
      .select('lead.leadSource', 'name')
      .addSelect('COUNT(lead.id)', 'totalLeads')
      .addSelect("COUNT(CASE WHEN lead.status = 'qualified' THEN 1 END)", 'qualifiedLeads')
      .addSelect("COUNT(CASE WHEN lead.status = 'won' THEN 1 END)", 'wonLeads')
      .addSelect('SUM(lead.estimatedValue)', 'totalValue')
      .groupBy('lead.leadSource')
      .getRawMany();

    return analytics.map((item) => ({
      ...item,
      totalLeads: parseInt(item.totalLeads, 10),
      qualifiedLeads: parseInt(item.qualifiedLeads, 10),
      wonLeads: parseInt(item.wonLeads, 10),
      conversionRate:
        item.totalLeads > 0
          ? (parseInt(item.wonLeads, 10) / parseInt(item.totalLeads, 10)) * 100
          : 0,
      totalValue: parseFloat(item.totalValue || '0'),
    }));
  }

  async getLeadConversionStats(): Promise<any> {
    const stats = await this.leadRepository
      .createQueryBuilder('lead')
      .select('lead.status', 'status')
      .addSelect('COUNT(lead.id)', 'count')
      .groupBy('lead.status')
      .getRawMany();

    const total = stats.reduce((sum, s) => sum + parseInt(s.count, 10), 0);
    const won = stats.find((s) => s.status === 'won')?.count || 0;

    return {
      byStatus: stats.map((s) => ({
        status: s.status,
        count: parseInt(s.count, 10),
        percentage: total > 0 ? (parseInt(s.count, 10) / total) * 100 : 0,
      })),
      overallConversionRate: total > 0 ? (parseInt(won, 10) / total) * 100 : 0,
      totalLeads: total,
    };
  }

  async autoAssignLead(lead: Lead): Promise<void> {
    if (lead.assignedTo) return; // Don't override if already assigned

    // Assignment rules (Settings → Assignment rules) come first.
    const rules = await this.assignmentRuleRepository.find({ where: { active: true } });
    const picked = chooseAssignment(rules as any, lead);
    if (picked) {
      const rule = rules.find((r) => r.id === picked.rule.id)!;
      lead.assignedTo = picked.assignee.email || picked.assignee.name || '';
      rule.totalAssignments = (rule.totalAssignments ?? 0) + 1;
      rule.lastRun = new Date().toISOString();
      rule.assignees = (rule.assignees ?? []).map((a) =>
        a === (picked.assignee as any) ? { ...a, currentLoad: Number(a.currentLoad ?? 0) + 1 } : a,
      );
      await this.assignmentRuleRepository.save(rule);
      return;
    }

    const territories = await this.territoryRepository.find({
      where: { isActive: true },
      order: { priority: 'DESC' },
    });

    for (const territory of territories) {
      let match = true;

      if (territory.country && lead.country !== territory.country) match = false;
      if (match && territory.state && lead.state !== territory.state) match = false;
      if (match && territory.city && lead.city !== territory.city) match = false;

      if (match) {
        lead.assignedTo = territory.assignedUserId;
        lead.teamAssignment = territory.assignedTeamId;
        break;
      }
    }
  }

  private shouldRecalculateScore(updateDto: UpdateLeadDto): boolean {
    return !!(
      updateDto.employeeCount ||
      updateDto.annualRevenue ||
      updateDto.email ||
      updateDto.phone ||
      updateDto.website ||
      updateDto.rating ||
      updateDto.productInterest ||
      updateDto.leadSource
    );
  }
}
