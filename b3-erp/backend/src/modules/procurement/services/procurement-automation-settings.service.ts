import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { ProcurementAutomationSettings } from '../entities/procurement-automation-settings.entity';
import { UpdateProcurementAutomationSettingsDto } from '../dto/procurement-automation-settings.dto';

/** One settings row per company, created with defaults on first read. */
@Injectable()
export class ProcurementAutomationSettingsService {
  constructor(
    @InjectRepository(ProcurementAutomationSettings)
    private readonly repo: Repository<ProcurementAutomationSettings>,
  ) {}

  async get(companyId: string): Promise<ProcurementAutomationSettings> {
    const existing = await this.repo.findOne({ where: { companyId } });
    if (existing) return existing;
    await this.repo
      .createQueryBuilder()
      .insert()
      .values({ companyId })
      .orIgnore()
      .execute();
    return this.repo.findOneOrFail({ where: { companyId } });
  }

  async update(
    companyId: string,
    dto: UpdateProcurementAutomationSettingsDto,
  ): Promise<ProcurementAutomationSettings> {
    const row = await this.get(companyId);
    Object.assign(row, dto, { updatedBy: TenantContext.current()?.username ?? null });
    return this.repo.save(row);
  }

  /** Back to the defaults (the column defaults). */
  async reset(companyId: string): Promise<ProcurementAutomationSettings> {
    await this.repo.delete({ companyId });
    return this.get(companyId);
  }
}
