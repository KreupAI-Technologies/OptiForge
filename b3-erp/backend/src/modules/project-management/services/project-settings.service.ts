import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProjectSettingsEntity } from '../entities/project-settings.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { DEFAULT_PROJECT_PREFIX, normalisePrefix } from './project-number';

@Injectable()
export class ProjectSettingsService {
  constructor(
    @InjectRepository(ProjectSettingsEntity)
    private readonly settingsRepository: Repository<ProjectSettingsEntity>,
  ) {}

  private company(): string {
    const companyId = TenantContext.companyId();
    if (!companyId) throw new BadRequestException('Choose a company first');
    return companyId;
  }

  /** The signed-in company's settings (defaults when it has saved none). */
  async findOne(): Promise<{ defaultProjectPrefix: string }> {
    const row = await this.settingsRepository.findOne({ where: { companyId: this.company() } });
    return { defaultProjectPrefix: row?.defaultProjectPrefix || DEFAULT_PROJECT_PREFIX };
  }

  /** Prefix for new project numbers; PRJ when the company has none or no company is known. */
  async projectPrefix(): Promise<string> {
    const companyId = TenantContext.companyId();
    if (!companyId) return DEFAULT_PROJECT_PREFIX;
    const row = await this.settingsRepository.findOne({ where: { companyId } });
    return row?.defaultProjectPrefix || DEFAULT_PROJECT_PREFIX;
  }

  async update(data: {
    defaultProjectPrefix?: unknown;
  }): Promise<{ defaultProjectPrefix: string }> {
    const companyId = this.company();
    const { prefix, problem } = normalisePrefix(data?.defaultProjectPrefix);
    if (problem) throw new BadRequestException(problem);
    const row =
      (await this.settingsRepository.findOne({ where: { companyId } })) ??
      this.settingsRepository.create({ companyId });
    row.defaultProjectPrefix = prefix!;
    await this.settingsRepository.save(row);
    return { defaultProjectPrefix: row.defaultProjectPrefix };
  }
}
