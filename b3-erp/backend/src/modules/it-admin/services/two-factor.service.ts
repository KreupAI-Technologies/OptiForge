import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { emitSecuritySignal } from '../../../common/security/security-signal';
import { isMfaEnrolled, mfaRequiredRoles, roleRequiresMfa } from '../../auth/mfa/mfa-policy';
import { User, UserStatus } from '../entities/user.entity';
import { UserRole } from '../entities/user-role.entity';
import { PasswordPolicyService } from './password-policy.service';
import { MailTransportService } from './mail-transport.service';
import { twoFactorRows, twoFactorSummary, TwoFactorRow } from './two-factor';

const env = (k: string) => process.env[k];
const LISTED = [UserStatus.ACTIVE, UserStatus.PENDING_ACTIVATION, UserStatus.LOCKED];

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
}

/**
 * Admin view of two-factor sign-in, read from the accounts themselves
 * (it_users.twoFactorSecret), the server rule (MFA_REQUIRED_FOR_ADMINS /
 * MFA_REQUIRED_ROLES) and the company password policy ("MFA required").
 */
@Injectable()
export class TwoFactorService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(UserRole) private readonly userRoles: Repository<UserRole>,
    private readonly passwords: PasswordPolicyService,
    private readonly mail: MailTransportService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  private companyId(): string {
    const id = TenantContext.companyId();
    if (!id)
      throw new ForbiddenException('Pick a company first: two-factor settings belong to a company');
    return id;
  }

  async overview(): Promise<{
    policy: { requiredRoles: string[]; everyoneRequired: boolean };
    summary: ReturnType<typeof twoFactorSummary>;
    users: TwoFactorRow[];
  }> {
    const companyId = this.companyId();
    const [users, policy] = await Promise.all([
      this.users.find({ where: { companyId, status: In(LISTED) }, order: { fullName: 'ASC' } }),
      this.passwords.rulesFor(companyId),
    ]);
    const roles = users.length
      ? await this.userRoles.find({
          where: { userId: In(users.map((u) => u.id)) },
          relations: ['role', 'role.rolePermissions', 'role.rolePermissions.permission'],
        })
      : [];
    const byUser = new Map<string, { roles: string[]; permissions: string[] }>();
    for (const ur of roles) {
      if (!ur.role) continue;
      const p = byUser.get(ur.userId) ?? { roles: [], permissions: [] };
      p.roles.push(ur.role.code ?? '');
      for (const rp of ur.role.rolePermissions ?? []) {
        if (rp.isGranted !== false && rp.permission?.code) p.permissions.push(rp.permission.code);
      }
      byUser.set(ur.userId, p);
    }
    const everyoneRequired = Boolean(policy?.mfaRequired);
    const rows = twoFactorRows(
      users.map((u) => {
        const profile = byUser.get(u.id) ?? { roles: [], permissions: [] };
        return {
          id: u.id,
          name: u.fullName || u.username,
          username: u.username,
          email: u.email ?? null,
          status: u.status,
          enrolled: isMfaEnrolled(u),
          requiredByRole: roleRequiresMfa(env, { isSystemAdmin: u.isSystemAdmin, ...profile }),
          recoveryCodesLeft: isMfaEnrolled(u) ? (u.twoFactorBackupCodes ?? []).length : 0,
          lastLoginAt: u.lastLoginAt ?? null,
        };
      }),
      everyoneRequired,
    );
    return {
      policy: { requiredRoles: mfaRequiredRoles(env), everyoneRequired },
      summary: twoFactorSummary(rows),
      users: rows,
    };
  }

  /** Turns "two-factor for every user" on or off in the company password policy. */
  async setEveryoneRequired(required: boolean): Promise<{ everyoneRequired: boolean }> {
    const companyId = this.companyId();
    if (typeof required !== 'boolean')
      throw new BadRequestException('everyoneRequired must be true or false');
    await this.passwords.upsert({ mfaRequired: required }, companyId);
    return { everyoneRequired: required };
  }

  private async companyUser(userId: string): Promise<User> {
    const companyId = this.companyId();
    const user = await this.users.findOne({ where: { id: userId, companyId } });
    if (!user) throw new NotFoundException('User not found in this company');
    return user;
  }

  /**
   * Clears a user's authenticator and recovery codes (lost phone). They set
   * two-factor up again at their next sign-in if it is required.
   */
  async reset(userId: string): Promise<{ reset: true }> {
    const user = await this.companyUser(userId);
    const actor = TenantContext.current();
    if (actor?.userId === user.id)
      throw new BadRequestException('Turn off your own two-factor from your profile');
    if (user.isSystemAdmin && !actor?.isSystemAdmin) {
      throw new ForbiddenException('Only a system admin can reset a system admin');
    }
    if (!isMfaEnrolled(user)) throw new BadRequestException('This user has no two-factor set up');
    user.twoFactorSecret = null as unknown as string;
    user.twoFactorBackupCodes = null as unknown as string[];
    await this.users.save(user);
    emitSecuritySignal(this.events, {
      kind: 'mfa_disabled',
      companyId: user.companyId,
      userId: user.id,
      username: user.username,
      detail: { resetBy: actor?.username ?? null },
    });
    return { reset: true };
  }

  /** Emails the user asking them to set up two-factor sign-in. */
  async remind(userId: string): Promise<{ status: string; to: string }> {
    const user = await this.companyUser(userId);
    if (isMfaEnrolled(user))
      throw new BadRequestException('This user already has two-factor set up');
    if (!user.email) throw new BadRequestException('This user has no email address');
    const link = `${(process.env.FRONTEND_URL || '').replace(/\/$/, '')}/profile`;
    const text =
      `Hello ${user.fullName || user.username},\n\n` +
      `Please set up two-factor sign-in for your account: open your profile, choose Security and follow the steps with an authenticator app.\n` +
      (process.env.FRONTEND_URL ? `\n${link}\n` : '');
    const result = await this.mail.send(
      {
        to: user.email,
        subject: 'Please set up two-factor sign-in',
        text,
        html: `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`,
      },
      'two-factor-reminder',
    );
    if (result.status !== 'sent') {
      throw new BadRequestException(
        result.status === 'skipped'
          ? 'Email sending is off for this company'
          : 'The email could not be sent',
      );
    }
    return { status: result.status, to: user.email };
  }
}
