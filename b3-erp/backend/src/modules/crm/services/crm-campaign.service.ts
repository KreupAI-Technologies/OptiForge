import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CrmCampaign } from '../entities/crm-campaign.entity';
import { Lead, LeadStatus } from '../entities/lead.entity';

@Injectable()
export class CrmCampaignService {
  constructor(
    @InjectRepository(CrmCampaign)
    private readonly repo: Repository<CrmCampaign>,
    @InjectRepository(Lead)
    private readonly leads: Repository<Lead>,
  ) {}

  /**
   * Lead performance of a campaign, computed from the leads attributed to it
   * (lead.campaign holds the campaign's id or name).
   */
  async performance(id: string) {
    const campaign = await this.findOne(id);
    const keys = [campaign.id, campaign.name].filter(Boolean);
    const leads = await this.leads.find({ where: { campaign: In(keys) } });
    const count = (statuses: LeadStatus[]) =>
      leads.filter((l) => statuses.includes(l.status)).length;
    const totalLeads = leads.length;
    const qualified = count([
      LeadStatus.QUALIFIED,
      LeadStatus.PROPOSAL,
      LeadStatus.NEGOTIATION,
      LeadStatus.WON,
    ]);
    const won = count([LeadStatus.WON]);
    const lost = count([LeadStatus.LOST]);
    const pipelineValue = leads
      .filter((l) => l.status !== LeadStatus.LOST && l.status !== LeadStatus.WON)
      .reduce((sum, l) => sum + Number(l.estimatedValue ?? 0), 0);
    const wonValue = leads
      .filter((l) => l.status === LeadStatus.WON)
      .reduce((sum, l) => sum + Number(l.estimatedValue ?? 0), 0);
    const spent = Number(campaign.spent ?? 0);
    return {
      campaignId: campaign.id,
      totalLeads,
      qualified,
      won,
      lost,
      conversionRate: totalLeads ? Math.round((won / totalLeads) * 1000) / 10 : 0,
      pipelineValue,
      wonValue,
      costPerLead: totalLeads && spent ? Math.round((spent / totalLeads) * 100) / 100 : null,
      roi: spent ? Math.round(((wonValue - spent) / spent) * 1000) / 10 : null,
    };
  }

  async findAll(companyId?: string): Promise<CrmCampaign[]> {
    const where = companyId ? { companyId } : {};
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<CrmCampaign> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Campaign ${id} not found`);
    return row;
  }

  async create(data: Partial<CrmCampaign>): Promise<CrmCampaign> {
    return this.repo.save(this.repo.create(data));
  }

  async update(id: string, data: Partial<CrmCampaign>): Promise<CrmCampaign> {
    const row = await this.findOne(id);
    Object.assign(row, data);
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const row = await this.findOne(id);
    await this.repo.remove(row);
  }
}
