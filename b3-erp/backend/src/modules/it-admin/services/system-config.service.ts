import { AuditAction } from '../entities/audit-log.entity';
import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  SystemConfig,
  ConfigDataType,
  ConfigCategory,
  ConfigStatus,
} from '../entities/system-config.entity';
import { CreateSystemConfigDto } from '../dto/create-system-config.dto';
import { UpdateSystemConfigDto } from '../dto/update-system-config.dto';
import { AuditLogService } from './audit-log.service';

/**
 * Keys the IT-admin pages write that the boot seeder may not have created
 * (seeding can be off, or the database predates them): setValue creates them
 * on first save instead of failing.
 */
export const PAGE_MANAGED_CONFIGS: Array<
  Pick<SystemConfig, 'key' | 'name' | 'description' | 'category' | 'dataType' | 'module'> & {
    defaultValue: string;
  }
> = [
  {
    key: 'company.logo',
    name: 'Company Logo',
    description: 'Logo shown on documents and the app header (URL or data URL)',
    defaultValue: '',
    category: ConfigCategory.SYSTEM,
    dataType: ConfigDataType.STRING,
    module: 'system',
  },
  {
    key: 'it.backup.settings',
    name: 'Backup Settings',
    description: 'Database backup schedule and retention, as set on IT Admin > Database > Backup',
    defaultValue: '{}',
    category: ConfigCategory.SYSTEM,
    dataType: ConfigDataType.JSON,
    module: 'it-admin',
  },
  ...(
    [
      [
        'it.session.settings',
        'Session Settings',
        'Session timeout and concurrency, as set on IT Admin > Security > Sessions',
      ],
      [
        'it.branding',
        'Branding',
        'Colours and logos, as set on IT Admin > Customization > Branding',
      ],
      [
        'it.sso.config',
        'Single Sign-On',
        'SSO provider settings, as set on IT Admin > Security > SSO',
      ],
      [
        'preferences.appearance',
        'Appearance',
        'Theme and layout preferences (Settings > Appearance)',
      ],
      [
        'preferences.localization',
        'Localization',
        'Language, number and date preferences (Settings > Localization)',
      ],
      [
        'preferences.notifications',
        'Notification Preferences',
        'Notification preferences (Settings > Notifications)',
      ],
    ] as const
  ).map(([key, name, description]) => ({
    key,
    name,
    description,
    defaultValue: '{}',
    category: ConfigCategory.SYSTEM,
    dataType: ConfigDataType.JSON,
    module: key.startsWith('it.') ? 'it-admin' : 'settings',
  })),
];

@Injectable()
export class SystemConfigService {
  constructor(
    @InjectRepository(SystemConfig)
    private readonly repository: Repository<SystemConfig>,
    private readonly auditLogService: AuditLogService,
  ) {}

  async create(createDto: CreateSystemConfigDto, createdBy?: string): Promise<SystemConfig> {
    // Check if key already exists
    const existing = await this.repository.findOne({
      where: { key: createDto.key },
    });

    if (existing) {
      throw new ConflictException(`Config with key ${createDto.key} already exists`);
    }

    const config = this.repository.create({
      ...createDto,
      createdBy,
      lastModifiedBy: createdBy,
      lastModifiedAt: new Date(),
    });

    const saved = await this.repository.save(config);

    // Log audit
    await this.auditLogService.log({
      module: 'it-admin',
      action: AuditAction.CREATE,
      description: `System config ${saved.key} created`,
      entityType: 'SystemConfig',
      entityId: saved.id,
      entityName: saved.name,
    });

    return saved;
  }

  async findAll(filters?: any): Promise<SystemConfig[]> {
    const query = this.repository.createQueryBuilder('config');

    if (filters?.category) {
      query.andWhere('config.category = :category', {
        category: filters.category,
      });
    }

    if (filters?.module) {
      query.andWhere('config.module = :module', { module: filters.module });
    }

    if (filters?.status) {
      query.andWhere('config.status = :status', { status: filters.status });
    }

    if (filters?.search) {
      query.andWhere('(config.key ILIKE :search OR config.name ILIKE :search)', {
        search: `%${filters.search}%`,
      });
    }

    query.orderBy('config.category', 'ASC').addOrderBy('config.key', 'ASC');

    return await query.getMany();
  }

  async findOne(id: string): Promise<SystemConfig> {
    const config = await this.repository.findOne({ where: { id } });

    if (!config) {
      throw new NotFoundException(`Config with ID ${id} not found`);
    }

    return config;
  }

  async findByKey(key: string): Promise<SystemConfig> {
    const config = await this.repository.findOne({ where: { key } });

    if (!config) {
      throw new NotFoundException(`Config with key ${key} not found`);
    }

    return config;
  }

  async getValue(key: string, defaultValue?: any): Promise<any> {
    try {
      const config = await this.findByKey(key);

      if (config.dataType === ConfigDataType.JSON) {
        return JSON.parse(config.value);
      } else if (config.dataType === ConfigDataType.NUMBER) {
        return parseFloat(config.value);
      } else if (config.dataType === ConfigDataType.BOOLEAN) {
        return config.value.toLowerCase() === 'true';
      } else if (config.dataType === ConfigDataType.ARRAY) {
        return JSON.parse(config.value);
      }

      return config.value;
    } catch (error) {
      if (error instanceof NotFoundException && defaultValue !== undefined) {
        return defaultValue;
      }
      throw error;
    }
  }

  async setValue(key: string, value: any, updatedBy?: string): Promise<SystemConfig> {
    const known = PAGE_MANAGED_CONFIGS.find((c) => c.key === key);
    const config =
      (known && (await this.repository.findOne({ where: { key } }))) ||
      (known
        ? this.repository.create({
            ...known,
            value: known.defaultValue,
            status: ConfigStatus.ACTIVE,
            isEditable: true,
            isSystemConfig: true,
            createdBy: updatedBy ?? 'SYSTEM',
          })
        : await this.findByKey(key));

    if (!config.isEditable) {
      throw new BadRequestException('This configuration is not editable');
    }

    const oldValue = config.value;
    let stringValue: string;

    if (
      config.dataType === ConfigDataType.JSON ||
      config.dataType === ConfigDataType.ARRAY ||
      typeof value === 'object'
    ) {
      stringValue = JSON.stringify(value);
    } else {
      stringValue = String(value);
    }

    config.value = stringValue;
    config.updatedBy = updatedBy ?? 'SYSTEM';
    config.lastModifiedBy = updatedBy ?? 'SYSTEM';
    config.lastModifiedAt = new Date();

    const updated = await this.repository.save(config);

    // Log audit
    await this.auditLogService.log({
      module: 'it-admin',
      action: AuditAction.UPDATE,
      description: `System config ${updated.key} value changed`,
      entityType: 'SystemConfig',
      entityId: updated.id,
      entityName: updated.name,
      oldValues: { value: oldValue },
      newValues: { value: updated.value },
    });

    return updated;
  }

  async update(
    id: string,
    updateDto: UpdateSystemConfigDto,
    updatedBy?: string,
  ): Promise<SystemConfig> {
    const config = await this.findOne(id);

    if (!config.isEditable) {
      throw new BadRequestException('This configuration is not editable');
    }

    const oldValues = { ...config };
    Object.assign(config, updateDto, {
      updatedBy,
      lastModifiedBy: updatedBy,
      lastModifiedAt: new Date(),
    });

    const updated = await this.repository.save(config);

    // Log audit
    await this.auditLogService.log({
      module: 'it-admin',
      action: AuditAction.UPDATE,
      description: `System config ${updated.key} updated`,
      entityType: 'SystemConfig',
      entityId: updated.id,
      entityName: updated.name,
      oldValues,
      newValues: updated,
    });

    return updated;
  }

  /** Puts the value back to the configuration's default (editable configs only). */
  async resetToDefault(id: string, updatedBy?: string): Promise<SystemConfig> {
    const config = await this.findOne(id);
    if (config.defaultValue === null || config.defaultValue === undefined) {
      throw new BadRequestException('This configuration has no default value');
    }
    return this.update(id, { value: config.defaultValue } as UpdateSystemConfigDto, updatedBy);
  }

  async getByCategory(category: ConfigCategory): Promise<SystemConfig[]> {
    return await this.repository.find({
      where: { category },
      order: { key: 'ASC' },
    });
  }

  async getByModule(module: string): Promise<SystemConfig[]> {
    return await this.repository.find({
      where: { module },
      order: { key: 'ASC' },
    });
  }

  async remove(id: string): Promise<void> {
    const config = await this.findOne(id);

    if (config.isSystemConfig) {
      throw new BadRequestException('Cannot delete system configuration');
    }

    await this.repository.remove(config);

    // Log audit
    await this.auditLogService.log({
      module: 'it-admin',
      action: AuditAction.DELETE,
      description: `System config ${config.key} deleted`,
      entityType: 'SystemConfig',
      entityId: id,
      entityName: config.name,
    });
  }
}
