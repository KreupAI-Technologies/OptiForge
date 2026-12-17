import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CampaignTemplate } from '../entities/campaign-template.entity';
import { CrmEmailCampaign } from '../entities/crm-email-campaign.entity';

@Injectable()
export class CampaignTemplateService {
  constructor(
    @InjectRepository(CampaignTemplate)
    private readonly repo: Repository<CampaignTemplate>,
    @InjectRepository(CrmEmailCampaign)
    private readonly campaigns: Repository<CrmEmailCampaign>,
  ) {}

  /**
   * Starts a draft email campaign from a template (name, subject, template
   * name copied) and records the use on the template.
   */
  async use(id: string): Promise<CrmEmailCampaign> {
    const template = await this.findOne(id);
    const today = new Date().toISOString().slice(0, 10);
    const campaign = await this.campaigns.save(
      this.campaigns.create({
        name: `${template.name} (${today})`,
        subject: template.subject ?? template.name,
        status: 'draft',
        template: template.name,
      }),
    );
    template.usageCount = (template.usageCount ?? 0) + 1;
    template.lastUsed = new Date().toISOString();
    await this.repo.save(template);
    return campaign;
  }

  async findAll(companyId?: string): Promise<CampaignTemplate[]> {
    const where = companyId ? { companyId } : {};
    return this.repo.find({ where, order: { createdAt: 'DESC' } });
  }

  async findOne(id: string): Promise<CampaignTemplate> {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) {
      throw new NotFoundException(`Campaign template with ID ${id} not found`);
    }
    return row;
  }

  async create(data: Partial<CampaignTemplate>): Promise<CampaignTemplate> {
    return this.repo.save(this.repo.create(data));
  }

  async update(
    id: string,
    data: Partial<CampaignTemplate>,
  ): Promise<CampaignTemplate> {
    const row = await this.findOne(id);
    Object.assign(row, data);
    return this.repo.save(row);
  }

  async remove(id: string): Promise<void> {
    const row = await this.findOne(id);
    await this.repo.remove(row);
  }
}
