import { cleanSchemes } from './cpq-numbering';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CPQIntegration, CPQSettings } from '../entities/cpq-settings.entity';
import { CPQIntegrationSyncLog } from '../entities/cpq-orphans.entity';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { probeEndpoint } from './cpq-integration-probe';

/** Configuration keys that are write-only: never returned, kept when a patch leaves them blank. */
export const INTEGRATION_SECRETS = ['apiKey', 'clientSecret'] as const;

/** The integration as the API returns it: secrets replaced by a flag saying whether one is stored. */
export function redactIntegration(row: CPQIntegration): CPQIntegration & { secretsSet: string[] } {
  const configuration = { ...(row.configuration ?? {}) } as Record<string, unknown>;
  const secretsSet = INTEGRATION_SECRETS.filter((k) => !!configuration[k]);
  INTEGRATION_SECRETS.forEach((k) => delete configuration[k]);
  return { ...row, configuration: configuration as CPQIntegration['configuration'], secretsSet };
}

/** Why a settings patch can't be saved, or null. */
export function settingsProblem(data: Partial<CPQSettings>): string | null {
  const pct = (v: unknown) => v === null || v === undefined || (Number(v) >= 0 && Number(v) <= 100);
  if (!pct(data.maxDiscountPercentage)) return 'Maximum discount must be between 0 and 100%';
  if (!pct(data.discountApprovalThreshold))
    return 'Discount approval threshold must be between 0 and 100%';
  if (
    data.defaultQuoteValidityDays !== undefined &&
    !(Number(data.defaultQuoteValidityDays) >= 1)
  ) {
    return 'Quotes must be valid for at least 1 day';
  }
  if (
    data.defaultContractTermMonths !== undefined &&
    !(Number(data.defaultContractTermMonths) >= 1)
  ) {
    return 'Contract term must be at least 1 month';
  }
  if (
    data.autoApprovalThreshold !== undefined &&
    data.autoApprovalThreshold !== null &&
    Number(data.autoApprovalThreshold) < 0
  ) {
    return 'Auto-approval limit cannot be negative';
  }
  if (data.defaultCurrency !== undefined && !/^[A-Z]{3}$/.test(String(data.defaultCurrency))) {
    return 'Currency must be a 3-letter code such as INR';
  }
  return null;
}

@Injectable()
export class CPQSettingsService {
  constructor(
    @InjectRepository(CPQSettings)
    private settingsRepository: Repository<CPQSettings>,
    @InjectRepository(CPQIntegration)
    private integrationRepository: Repository<CPQIntegration>,
    @InjectRepository(CPQIntegrationSyncLog)
    private syncLogRepository: Repository<CPQIntegrationSyncLog>,
  ) {}

  // General Settings
  async getSettings(companyId: string): Promise<CPQSettings> {
    if (!companyId) {
      // Auto-provisioning settings requires a tenant; reject cleanly (400) instead
      // of hitting a NOT-NULL violation (500) on the companyId column.
      throw new BadRequestException('x-company-id header is required');
    }
    let settings = await this.settingsRepository.findOne({
      where: { companyId },
    });

    if (!settings) {
      settings = this.settingsRepository.create({ companyId });
      await this.settingsRepository.save(settings);
    }

    return settings;
  }

  async updateSettings(companyId: string, data: Partial<CPQSettings>): Promise<CPQSettings> {
    if ('numberingSchemes' in data) {
      data = { ...data, numberingSchemes: cleanSchemes(data.numberingSchemes) };
    }
    const problem = settingsProblem(data);
    if (problem) throw new BadRequestException(problem);
    let settings = await this.settingsRepository.findOne({
      where: { companyId },
    });

    if (!settings) {
      settings = this.settingsRepository.create({ companyId, ...data });
    } else {
      Object.assign(settings, data);
    }

    return this.settingsRepository.save(settings);
  }

  // Integrations
  async createIntegration(
    companyId: string,
    data: Partial<CPQIntegration>,
  ): Promise<CPQIntegration> {
    const { id: _i, lastSyncAt: _l, lastSyncStatus: _s, lastSyncError: _e, ...rest } = data;
    const integration = this.integrationRepository.create({
      ...rest,
      companyId,
      createdBy: TenantContext.current()?.username ?? undefined,
    });
    return this.integrationRepository.save(integration);
  }

  async findAllIntegrations(
    companyId: string,
    filters?: { integrationType?: string; isActive?: boolean },
  ): Promise<CPQIntegration[]> {
    const query = this.integrationRepository
      .createQueryBuilder('integration')
      .where('integration.companyId = :companyId', { companyId })
      .orderBy('integration.name', 'ASC');

    if (filters?.integrationType) {
      query.andWhere('integration.integrationType = :integrationType', {
        integrationType: filters.integrationType,
      });
    }
    if (filters?.isActive !== undefined) {
      query.andWhere('integration.isActive = :isActive', {
        isActive: filters.isActive,
      });
    }

    return query.getMany();
  }

  async findIntegrationById(companyId: string, id: string): Promise<CPQIntegration> {
    const integration = await this.integrationRepository.findOne({
      where: { id, companyId },
    });
    if (!integration) {
      throw new NotFoundException(`Integration with ID ${id} not found`);
    }
    return integration;
  }

  async updateIntegration(
    companyId: string,
    id: string,
    data: Partial<CPQIntegration>,
  ): Promise<CPQIntegration> {
    const integration = await this.findIntegrationById(companyId, id);
    const {
      id: _i,
      companyId: _c,
      createdBy: _b,
      lastSyncAt: _l,
      lastSyncStatus: _s,
      lastSyncError: _e,
      configuration,
      ...rest
    } = data;
    Object.assign(integration, rest);
    if (configuration) {
      const merged = { ...configuration } as Record<string, unknown>;
      const previous = (integration.configuration ?? {}) as Record<string, unknown>;
      INTEGRATION_SECRETS.forEach((k) => {
        if (merged[k] === undefined || merged[k] === null || merged[k] === '')
          merged[k] = previous[k];
      });
      integration.configuration = merged as CPQIntegration['configuration'];
    }
    return this.integrationRepository.save(integration);
  }

  async deleteIntegration(companyId: string, id: string): Promise<void> {
    const integration = await this.findIntegrationById(companyId, id);
    await this.integrationRepository.remove(integration);
  }

  async recordIntegrationSync(
    companyId: string,
    id: string,
    status: 'success' | 'failed',
    error?: string,
  ): Promise<void> {
    await this.integrationRepository.update(
      { id, companyId },
      {
        lastSyncAt: new Date(),
        lastSyncStatus: status,
        lastSyncError: error ?? null,
      },
    );
  }

  /**
   * Calls the configured API URL once and records the outcome in the
   * integration sync log (system = integration type).
   */
  async testIntegration(
    companyId: string,
    id: string,
  ): Promise<{ success: boolean; message: string; httpStatus?: number }> {
    const integration = await this.findIntegrationById(companyId, id);
    const result = await probeEndpoint(
      integration.configuration?.apiUrl,
      integration.configuration?.apiKey,
    );
    await this.syncLogRepository.save(
      this.syncLogRepository.create({
        companyId,
        system: integration.integrationType,
        operation: `Connection test: ${integration.name}`,
        records: 0,
        status: result.success ? 'success' : 'error',
        duration: `${result.durationMs} ms`,
        message: `${result.message}${TenantContext.current()?.username ? ` (by ${TenantContext.current()?.username})` : ''}`,
      }),
    );
    return { success: result.success, message: result.message, httpStatus: result.httpStatus };
  }
}
