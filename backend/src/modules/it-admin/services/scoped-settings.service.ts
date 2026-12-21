import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { ScopedSetting } from '../entities/scoped-setting.entity';
import { SETTING_KEY, SettingScope, settingScope } from './setting-scope';
import { PAGE_MANAGED_CONFIGS, SystemConfigService } from './system-config.service';
import { parseSessionPolicy, SESSION_SETTINGS_KEY, sessionPolicyProblems } from './session-policy';
import { BRANDING_KEY, brandingProblems, parseBranding } from './branding';

const MAX_VALUE_BYTES = 256 * 1024;

export interface SettingValue {
  key: string;
  scope: SettingScope;
  value: unknown;
  /** True when nothing is saved at this scope and the platform default is shown. */
  isDefault: boolean;
}

/**
 * Reads and writes settings at the scope their key belongs to (see
 * setting-scope.ts), so one company's branding or one user's theme no longer
 * overwrites everyone else's.
 */
@Injectable()
export class ScopedSettingsService {
  constructor(
    @InjectRepository(ScopedSetting) private readonly repo: Repository<ScopedSetting>,
    private readonly platform: SystemConfigService,
  ) {}

  private owner(scope: SettingScope): { companyId: string; userId: string } {
    const ctx = TenantContext.current();
    if (!ctx?.companyId) {
      throw new BadRequestException('Pick a company first: this setting belongs to a company');
    }
    if (scope === 'user' && !ctx.userId)
      throw new ForbiddenException('Sign in to keep personal settings');
    return { companyId: ctx.companyId, userId: scope === 'user' ? String(ctx.userId) : '' };
  }

  private async platformDefault(key: string): Promise<unknown> {
    try {
      return await this.platform.getValue(key, null);
    } catch {
      const known = PAGE_MANAGED_CONFIGS.find((c) => c.key === key);
      if (!known) return null;
      try {
        return JSON.parse(known.defaultValue);
      } catch {
        return known.defaultValue;
      }
    }
  }

  async read(key: string, onlyScope?: SettingScope): Promise<SettingValue> {
    const scope = settingScope(key);
    if (onlyScope && scope !== onlyScope)
      throw new BadRequestException(`${key} is not a ${onlyScope} setting`);
    if (scope === 'platform') {
      return { key, scope, value: await this.platform.getValue(key), isDefault: false };
    }
    const row = await this.repo.findOne({ where: { ...this.owner(scope), key } });
    if (row) return { key, scope, value: row.value, isDefault: false };
    return { key, scope, value: await this.platformDefault(key), isDefault: true };
  }

  async write(key: string, value: unknown, onlyScope?: SettingScope): Promise<SettingValue> {
    const scope = settingScope(key);
    if (onlyScope && scope !== onlyScope)
      throw new BadRequestException(`${key} is not a ${onlyScope} setting`);
    if (scope === 'platform') {
      if (!TenantContext.current()?.isSystemAdmin) {
        throw new ForbiddenException(
          `${key} applies to every company: only a system administrator can change it`,
        );
      }
      await this.platform.setValue(key, value, TenantContext.current()?.username ?? undefined);
      return this.read(key);
    }
    if (!SETTING_KEY.test(key)) throw new BadRequestException('Invalid setting key');
    if (value === undefined) throw new BadRequestException('value is required');
    if (key === SESSION_SETTINGS_KEY) {
      // Enforced on every sign-in and request: store only the normalised rules.
      const policy = parseSessionPolicy(value);
      const problems = sessionPolicyProblems(policy);
      if (problems.length) throw new BadRequestException(problems.join('; '));
      value = policy;
    }
    if (key === BRANDING_KEY) {
      const problems = brandingProblems(value);
      if (problems.length) throw new BadRequestException(problems.join('; '));
      value = parseBranding(value);
    }
    if (Buffer.byteLength(JSON.stringify(value) ?? '', 'utf8') > MAX_VALUE_BYTES) {
      throw new BadRequestException('This setting is too large to store');
    }
    const owner = this.owner(scope);
    await this.repo.upsert(
      { ...owner, key, value: value as any, updatedBy: TenantContext.current()?.username ?? null },
      { conflictPaths: ['companyId', 'userId', 'key'] },
    );
    return { key, scope, value, isDefault: false };
  }

  /** A company setting read outside a request (sign-in checks, jobs). */
  async readForCompany(companyId: string, key: string): Promise<unknown> {
    const row = await this.repo.findOne({ where: { companyId, userId: '', key } });
    return row?.value ?? null;
  }

  /** Deletes the saved value so the default applies again. */
  async reset(key: string, onlyScope?: SettingScope): Promise<SettingValue> {
    const scope = settingScope(key);
    if (scope === 'platform' || (onlyScope && scope !== onlyScope)) {
      throw new BadRequestException(`${key} cannot be reset here`);
    }
    await this.repo.delete({ ...this.owner(scope), key });
    return this.read(key);
  }
}
