import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { emitSecuritySignal } from '../../../common/security/security-signal';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { Repository } from 'typeorm';
import { PasswordPolicy } from '../../it-admin/entities/password-policy.entity';
import { User } from '../../it-admin/entities/user.entity';
import { SecretBox } from './secret-box';
import { generateTotpSecret, otpauthUrl, verifyTotp } from './totp';

/** What the caller knows about the user's roles, from AuthService.getProfile. */
export interface MfaProfile {
  isSystemAdmin?: boolean;
  roles?: string[];
  permissions?: string[];
}

export type MfaChallenge =
  | { mfaRequired: true; mfaToken: string }
  | { mfaSetupRequired: true; mfaToken: string };

type MfaTokenType = 'mfa-login' | 'mfa-enroll' | 'mfa-setup';

const DEFAULT_ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'SYSTEM_ADMIN', 'IT_ADMIN'];
const MAX_FAILURES = 5;
const LOCK_MINUTES = 15;
const RECOVERY_CODE_COUNT = 10;

/**
 * TOTP multi-factor sign-in.
 *
 * - Users with admin rights must use it (MFA_REQUIRED_FOR_ADMINS, default
 *   on; MFA_REQUIRED_ROLES overrides the role list). Anyone else may opt in.
 * - Password login for such a user returns a 5-minute MFA token instead of
 *   session cookies. The token is signed with a key derived from JWT_SECRET,
 *   so it is never accepted as an access token.
 * - Secrets are stored AES-GCM encrypted (see SecretBox); recovery codes are
 *   stored as SHA-256 hashes and each works once.
 * - A code's time step can be used once. Five wrong codes lock the account
 *   for 15 minutes.
 */
@Injectable()
export class MfaService {
  private readonly box: SecretBox;
  private readonly tokenSecret: string;

  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    @Optional() private readonly events?: EventEmitter2,
  ) {
    const jwtSecret = this.config.get<string>('JWT_SECRET') || '';
    this.box = new SecretBox({
      encryptionKey: this.config.get<string>('MFA_ENCRYPTION_KEY') || undefined,
      fallbackSecret: jwtSecret,
    });
    this.tokenSecret = createHmac('sha256', jwtSecret).update('optiforge-mfa-token').digest('hex');
  }

  // ---- policy -------------------------------------------------------------

  isRequiredFor(profile: MfaProfile): boolean {
    if (this.config.get<string>('MFA_REQUIRED_FOR_ADMINS', 'true') === 'false') return false;
    const roles = (this.config.get<string>('MFA_REQUIRED_ROLES') || DEFAULT_ADMIN_ROLES.join(','))
      .split(',')
      .map((r) => r.trim().toUpperCase())
      .filter(Boolean);
    return (
      !!profile.isSystemAdmin ||
      (profile.permissions ?? []).includes('*') ||
      (profile.roles ?? []).some((r) => roles.includes(String(r).toUpperCase()))
    );
  }

  /**
   * Required by role (above) or by the company's password policy
   * ("MFA required"), which covers every user of that company.
   */
  async isRequiredForUser(user: Pick<User, 'companyId'>, profile: MfaProfile): Promise<boolean> {
    if (this.isRequiredFor(profile)) return true;
    if (!user.companyId) return false;
    const policy = await this.users.manager
      .getRepository(PasswordPolicy)
      .findOne({ where: { companyId: user.companyId }, order: { createdAt: 'ASC', id: 'ASC' } });
    return !!policy?.mfaRequired;
  }

  isEnrolled(user: Pick<User, 'twoFactorEnabled' | 'twoFactorSecret'>): boolean {
    // twoFactorEnabled defaults to true on old rows; only a stored secret
    // means the user actually enrolled.
    return !!user.twoFactorSecret && user.twoFactorEnabled !== false;
  }

  /** Null when the password alone is enough; otherwise what to send back. */
  async challengeFor(userId: string, profile: MfaProfile): Promise<MfaChallenge | null> {
    const user = await this.users.findOneByOrFail({ id: userId });
    if (this.isEnrolled(user)) {
      return { mfaRequired: true, mfaToken: this.signToken('mfa-login', userId) };
    }
    if (await this.isRequiredForUser(user, profile)) {
      return { mfaSetupRequired: true, mfaToken: this.signToken('mfa-enroll', userId) };
    }
    return null;
  }

  // ---- enrolment ----------------------------------------------------------

  /**
   * Start enrolment. Call with the user id of a signed-in user, or with an
   * enrolment token from login. The new secret travels in the returned
   * setupToken (encrypted) until a code proves the app has it.
   */
  async beginSetup(source: { userId?: string; mfaToken?: string }) {
    const userId = source.userId ?? this.readToken(source.mfaToken, ['mfa-enroll']).sub;
    const user = await this.users.findOneByOrFail({ id: userId });
    if (this.isEnrolled(user)) {
      throw new BadRequestException('Two-factor sign-in is already set up for this account');
    }
    const secret = generateTotpSecret();
    const issuer = this.config.get<string>('MFA_ISSUER', 'ManufacturingOS');
    return {
      secret,
      otpauthUrl: otpauthUrl(secret, user.email || user.username, issuer),
      setupToken: this.signToken('mfa-setup', userId, { sec: this.box.seal(secret) }, '10m'),
    };
  }

  /** Finish enrolment with a code from the app. Returns one-time recovery codes. */
  async enable(setupToken: string, code: string) {
    const payload = this.readToken(setupToken, ['mfa-setup']);
    const secret = this.box.open(payload.sec);
    const step = verifyTotp(secret, code);
    if (step === null) {
      throw new UnauthorizedException('That code is not valid. Check the time on your phone.');
    }
    const recoveryCodes = Array.from({ length: RECOVERY_CODE_COUNT }, () =>
      randomBytes(5)
        .toString('hex')
        .toUpperCase()
        .replace(/(.{5})/, '$1-'),
    );
    const res = await this.users
      .createQueryBuilder()
      .update(User)
      .set({
        twoFactorEnabled: true,
        twoFactorSecret: this.box.seal(secret),
        twoFactorBackupCodes: recoveryCodes.map(hashRecoveryCode),
        metadata: () =>
          `jsonb_set(COALESCE("metadata", '{}'::jsonb), '{mfaLastStep}', to_jsonb(${Number(step)}))`,
      })
      .where('id = :id', { id: payload.sub })
      // Don't overwrite an enrolment that finished in the meantime.
      .andWhere('"twoFactorSecret" IS NULL')
      .execute();
    if (!res.affected) {
      throw new BadRequestException('Two-factor sign-in is already set up for this account');
    }
    return { userId: payload.sub as string, recoveryCodes };
  }

  // ---- sign-in ------------------------------------------------------------

  /** Second step of login. Returns the user id once the code checks out. */
  async verifyLogin(mfaToken: string, code: string): Promise<string> {
    const { sub } = this.readToken(mfaToken, ['mfa-login']);
    await this.verifyCode(sub, code);
    return sub;
  }

  /** Turn MFA off (signed-in user, with a current code). Not for required roles. */
  async disable(userId: string, code: string, profile: MfaProfile) {
    const user = await this.users.findOneByOrFail({ id: userId });
    if (await this.isRequiredForUser(user, profile)) {
      throw new ForbiddenException('Two-factor sign-in is required for your role or by your company');
    }
    await this.verifyCode(userId, code);
    await this.users.update(userId, {
      twoFactorSecret: null as any,
      twoFactorBackupCodes: null as any,
    });
    emitSecuritySignal(this.events, {
      kind: 'mfa_disabled',
      companyId: user.companyId,
      userId: user.id,
      username: user.username,
    });
  }

  async status(userId: string, profile: MfaProfile) {
    const user = await this.users.findOneByOrFail({ id: userId });
    return {
      enabled: this.isEnrolled(user),
      required: await this.isRequiredForUser(user, profile),
      recoveryCodesLeft: this.isEnrolled(user) ? (user.twoFactorBackupCodes ?? []).length : 0,
    };
  }

  /** TOTP or recovery code, with replay protection and lockout. */
  private async verifyCode(userId: string, code: string): Promise<void> {
    const user = await this.users.findOneByOrFail({ id: userId });
    if (!this.isEnrolled(user)) throw new UnauthorizedException('Two-factor sign-in is not set up');
    if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
      throw new UnauthorizedException('Too many attempts. Try again later.');
    }

    const input = String(code ?? '').trim();
    let ok = false;
    if (/^\d{6}$/.test(input.replace(/\s/g, ''))) {
      const lastUsedStep = Number(user.metadata?.mfaLastStep ?? -1);
      const step = verifyTotp(this.box.open(user.twoFactorSecret), input, { lastUsedStep });
      // Claim the step atomically so two requests can't both use one code.
      ok = step !== null && (await this.claimStep(userId, step));
    } else if (input) {
      ok = await this.consumeRecoveryCode(user, input);
    }

    if (!ok) {
      await this.recordFailure(userId);
      throw new UnauthorizedException('That code is not valid');
    }
    await this.users.update(userId, { failedLoginAttempts: 0, lockedUntil: null as any });
  }

  private async claimStep(userId: string, step: number): Promise<boolean> {
    const res = await this.users
      .createQueryBuilder()
      .update(User)
      .set({
        metadata: () =>
          `jsonb_set(COALESCE("metadata", '{}'::jsonb), '{mfaLastStep}', to_jsonb(${Number(step)}))`,
      })
      .where('id = :id', { id: userId })
      .andWhere(`COALESCE(("metadata"->>'mfaLastStep')::bigint, -1) < :step`, { step })
      .execute();
    return !!res.affected;
  }

  private async consumeRecoveryCode(user: User, input: string): Promise<boolean> {
    const codes = user.twoFactorBackupCodes ?? [];
    const hash = hashRecoveryCode(input);
    const idx = codes.findIndex((c) => safeEqual(c, hash));
    if (idx < 0) return false;
    const remaining = codes.filter((_, i) => i !== idx);
    const res = await this.users
      .createQueryBuilder()
      .update(User)
      .set({ twoFactorBackupCodes: remaining })
      .where('id = :id', { id: user.id })
      // Only if nobody used a code in between.
      .andWhere('"twoFactorBackupCodes" = :before', { before: codes.join(',') })
      .execute();
    return !!res.affected;
  }

  private async recordFailure(userId: string) {
    await this.users
      .createQueryBuilder()
      .update(User)
      .set({
        failedLoginAttempts: () => '"failedLoginAttempts" + 1',
        lockedUntil: () =>
          `CASE WHEN "failedLoginAttempts" + 1 >= ${MAX_FAILURES} ` +
          `THEN now() + interval '${LOCK_MINUTES} minutes' ELSE "lockedUntil" END`,
      })
      .where('id = :id', { id: userId })
      .execute();
  }

  // ---- tokens -------------------------------------------------------------

  private signToken(
    type: MfaTokenType,
    sub: string,
    extra: Record<string, unknown> = {},
    expiresIn = '5m',
  ) {
    return this.jwt.sign({ sub, type, ...extra }, { secret: this.tokenSecret, expiresIn });
  }

  private readToken(token: string | undefined, types: MfaTokenType[]): { sub: string; sec?: any } {
    if (!token) throw new UnauthorizedException('Missing MFA token');
    let payload: any;
    try {
      payload = this.jwt.verify(token, { secret: this.tokenSecret });
    } catch {
      throw new UnauthorizedException('This sign-in step has expired. Please sign in again.');
    }
    if (!types.includes(payload.type)) throw new UnauthorizedException('Wrong MFA token');
    return payload;
  }
}

function hashRecoveryCode(code: string): string {
  return createHash('sha256').update(code.replace(/[\s-]/g, '').toUpperCase()).digest('hex');
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
