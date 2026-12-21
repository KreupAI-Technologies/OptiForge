import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, LessThan, Not, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { isProductionDeployment } from '../../../common/config/secrets-check';
import { databaseSsl } from '../../../database/db-ssl';
import { authCookieSettings } from '../../auth/auth-cookies';
import { User, UserStatus } from '../entities/user.entity';
import { UserRole } from '../entities/user-role.entity';
import { SecurityAlert } from '../entities/security-alert.entity';
import { ComplianceViolation } from '../entities/compliance-violation.entity';
import { PasswordPolicyService } from './password-policy.service';
import { ScopedSettingsService } from './scoped-settings.service';
import { parseSessionPolicy, SESSION_SETTINGS_KEY } from './session-policy';
import { isAdminRole } from './user-role.service';
import { isMfaEnrolled } from '../../auth/mfa/mfa-policy';
import { ControlFacts, ControlResult, controlScore, evaluateControls } from './compliance-controls';

const DAY = 24 * 60 * 60 * 1000;

/** Checks the company's security controls live and reports the evidence. */
@Injectable()
export class ComplianceControlsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(UserRole) private readonly userRoles: Repository<UserRole>,
    @InjectRepository(SecurityAlert) private readonly alerts: Repository<SecurityAlert>,
    @InjectRepository(ComplianceViolation)
    private readonly violations: Repository<ComplianceViolation>,
    private readonly passwords: PasswordPolicyService,
    private readonly settings: ScopedSettingsService,
  ) {}

  async evaluate(): Promise<{
    checkedAt: string;
    score: number | null;
    controls: ControlResult[];
  }> {
    const companyId = TenantContext.companyId();
    if (!companyId)
      throw new ForbiddenException('Pick a company first: controls are checked per company');
    const facts = await this.facts(companyId);
    const controls = evaluateControls(facts);
    return { checkedAt: new Date().toISOString(), score: controlScore(controls), controls };
  }

  private async facts(companyId: string): Promise<ControlFacts> {
    const env = process.env;
    const dormantBefore = new Date(Date.now() - 90 * DAY);
    const [
      admins,
      policy,
      session,
      auditTrailProtected,
      dormantUsed,
      dormantNever,
      openSeriousAlerts,
      overdueViolations,
    ] = await Promise.all([
      this.adminMfa(companyId),
      this.passwords.rulesFor(companyId),
      this.settings.readForCompany(companyId, SESSION_SETTINGS_KEY),
      this.auditTriggers(),
      this.users.count({
        where: { companyId, status: UserStatus.ACTIVE, lastLoginAt: LessThan(dormantBefore) },
      }),
      this.users.count({
        where: {
          companyId,
          status: UserStatus.ACTIVE,
          lastLoginAt: IsNull(),
          createdAt: LessThan(dormantBefore),
        },
      }),
      this.alerts.count({
        where: {
          companyId,
          status: In(['new', 'investigating']),
          severity: In(['high', 'critical']),
        },
      }),
      this.violations.count({
        where: { companyId, status: Not('Resolved'), dueDate: LessThan(new Date()) },
      }),
    ]);

    let dbTls = false;
    try {
      dbTls = databaseSsl(env, Boolean(env.DATABASE_URL)) !== false;
    } catch {
      dbTls = false;
    }
    const sessionPolicy = parseSessionPolicy(session);

    return {
      production: isProductionDeployment(env),
      mfaRequiredForAdmins: (env.MFA_REQUIRED_FOR_ADMINS ?? 'true') !== 'false',
      admins,
      companyMfaRequired: Boolean(policy?.mfaRequired),
      passwordPolicy: policy
        ? {
            minLength: policy.minLength ?? 0,
            classes: [
              policy.requireUppercase,
              policy.requireLowercase,
              policy.requireNumbers,
              policy.requireSpecialChars,
            ].filter(Boolean).length,
            lockoutThreshold: policy.lockoutThreshold ?? 0,
            historyCount: policy.historyCount ?? 0,
          }
        : null,
      session: {
        idleTimeoutMinutes: sessionPolicy.idleTimeoutMinutes,
        sessionTimeoutMinutes: sessionPolicy.sessionTimeoutMinutes,
      },
      auditTrailProtected,
      dormantActiveUsers: dormantUsed + dormantNever,
      openSeriousAlerts,
      dbTls,
      secureCookies: authCookieSettings(env).secure,
      overdueViolations,
    };
  }

  /** Active users of the company holding an administrator role, and how many have two-factor on. */
  private async adminMfa(companyId: string): Promise<{ total: number; withMfa: number }> {
    const rows = await this.userRoles.find({
      where: { user: { companyId, status: UserStatus.ACTIVE } },
      relations: ['user', 'role', 'role.rolePermissions', 'role.rolePermissions.permission'],
    });
    const admins = new Map<string, boolean>();
    for (const r of rows) {
      if (r.user && r.role && isAdminRole(r.role)) admins.set(r.user.id, isMfaEnrolled(r.user));
    }
    return { total: admins.size, withMfa: [...admins.values()].filter(Boolean).length };
  }

  /** Both append-only triggers of audit_events exist (catalog read; no company data). */
  private async auditTriggers(): Promise<boolean> {
    const rows: Array<{ n: string }> = await this.db.query(
      `SELECT count(*)::text AS n FROM pg_trigger
        WHERE tgrelid = to_regclass('audit_events')
          AND tgname IN ('audit_events_no_change', 'audit_events_no_truncate')`,
    );
    return Number(rows[0]?.n ?? 0) === 2;
  }
}
