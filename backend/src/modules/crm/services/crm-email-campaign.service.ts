import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CrmEmailCampaign } from '../entities/crm-email-campaign.entity';
import { CrmCampaign } from '../entities/crm-campaign.entity';
import { campaignFigures } from '../engines/campaign-figures';
import { inPeriod, periodStart } from '../engines/crm-analytics-period';

const num = (v: any): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Share in percent, one decimal. */
const rate = (part: number, whole: number): number =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;

@Injectable()
export class CrmEmailCampaignService {
  constructor(
    @InjectRepository(CrmEmailCampaign)
    private readonly repo: Repository<CrmEmailCampaign>,
    @InjectRepository(CrmCampaign)
    private readonly campaignRepo: Repository<CrmCampaign>,
  ) {}

  async findAll(companyId?: string): Promise<CrmEmailCampaign[]> {
    const where = companyId ? { companyId } : {};
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<CrmEmailCampaign> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Email campaign ${id} not found`);
    return row;
  }

  async create(data: Partial<CrmEmailCampaign>): Promise<CrmEmailCampaign> {
    return this.repo.save(this.repo.create(data));
  }

  async update(id: string, data: Partial<CrmEmailCampaign>): Promise<CrmEmailCampaign> {
    const row = await this.findOne(id);
    Object.assign(row, data);
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const row = await this.findOne(id);
    await this.repo.remove(row);
  }

  /**
   * Campaign performance over crm_campaigns and crm_email_campaigns. With a
   * number of days, only campaigns that ran in that window are counted.
   */
  async getPerformance(companyId?: string, days = 0) {
    const where = companyId ? { companyId } : {};
    const [allCampaigns, allEmails] = await Promise.all([
      this.campaignRepo.find({ where, order: { startDate: 'DESC' } }),
      this.repo.find({ where, order: { createdAt: 'DESC' } }),
    ]);
    const since = periodStart(days);
    const now = new Date();
    const campaigns = allCampaigns.filter(
      (c) =>
        !since ||
        ((!c.startDate || new Date(c.startDate) <= now) &&
          (!c.endDate || new Date(c.endDate) >= since)),
    );
    const emails = allEmails.filter((e) => inPeriod(e.createdAt, since));

    const campaignRows = campaigns.map((c) => {
      const f = campaignFigures(c.metrics);
      const spent = num(c.spent);
      return {
        id: c.id,
        name: c.name,
        type: c.type,
        status: c.status,
        startDate: c.startDate,
        endDate: c.endDate,
        budget: num(c.budget),
        spent,
        ...f,
        conversions: f.converted,
        roi: spent > 0 && f.revenue > 0 ? Math.round(((f.revenue - spent) / spent) * 100) : null,
        openRate: rate(f.opened, f.delivered),
        clickRate: rate(f.clicked, f.delivered),
        conversionRate: rate(f.converted, f.leads || f.delivered),
        costPerLead: f.leads && spent ? Math.round(spent / f.leads) : null,
        costPerAcquisition: f.converted && spent ? Math.round(spent / f.converted) : null,
      };
    });

    const emailRows = emails.map((e) => {
      const delivered = num(e.delivered);
      return {
        id: e.id,
        name: e.name,
        type: 'email',
        status: e.status,
        sent: num(e.sent),
        delivered,
        opened: num(e.opened),
        clicked: num(e.clicked),
        openRate: rate(num(e.opened), delivered),
        clickRate: rate(num(e.clicked), delivered),
      };
    });

    const sum = (key: 'budget' | 'spent' | 'revenue' | 'conversions' | 'leads') =>
      campaignRows.reduce((s, r) => s + r[key], 0);
    const totalSpent = sum('spent');
    const totalRevenue = sum('revenue');
    return {
      periodDays: days,
      summary: {
        totalCampaigns: campaigns.length,
        totalEmailCampaigns: emails.length,
        totalBudget: sum('budget'),
        totalSpent,
        totalRevenue,
        totalLeads: sum('leads'),
        totalConversions: sum('conversions'),
        overallRoi:
          totalSpent > 0 && totalRevenue > 0
            ? Math.round(((totalRevenue - totalSpent) / totalSpent) * 100)
            : null,
      },
      campaigns: campaignRows,
      emailCampaigns: emailRows,
    };
  }
}
