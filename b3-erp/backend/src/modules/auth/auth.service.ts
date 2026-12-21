import { ForbiddenException, Injectable, Logger, Optional, UnauthorizedException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SecuritySignal, emitSecuritySignal } from '../../common/security/security-signal';
import { IpWhitelistService } from '../it-admin/services/ip-whitelist.service';
import { AuditLogService } from '../it-admin/services/audit-log.service';
import { AuditAction, AuditSeverity } from '../it-admin/entities/audit-log.entity';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UserService } from '../it-admin/services/user.service';
import * as bcrypt from 'bcryptjs';
import { UserStatus } from '../it-admin/entities/user.entity';
import { UpdateOwnProfileDto } from './dto/update-own-profile.dto';
import { SessionClient, UserSessionService, newTokenId, sessionCheckCacheMs } from '../it-admin/services/user-session.service';

/** What an API call is allowed to do, read from the database rather than the token. */
export interface CurrentIdentity {
    permissions: string[];
    isSystemAdmin: boolean;
    companyId: string | null;
    employeeId: string | null;
    mustChangePassword: boolean;
    status: string;
}

/** Fallback session length when a refresh token's expiry can't be read. */
const DEFAULT_SESSION_MS = 7 * 24 * 60 * 60 * 1000;

/** Accounts an administrator has switched off. They can neither sign in nor
 * keep a session going with a refresh token. Pending Activation stays
 * allowed: it is the state of a newly created account's first sign-in. */
export const BLOCKED_USER_STATUSES: ReadonlySet<string> = new Set([
    UserStatus.INACTIVE,
    UserStatus.SUSPENDED,
    UserStatus.LOCKED,
]);

/** Browsers drop a cookie over 4096 bytes, and proxies cap header size, so
 * the access token carries no more than it needs: a wildcard grant stands
 * for every permission (see hasPermission), so the list is cut to it. */
export function tokenPermissions(permissions: unknown): string[] {
    const list = Array.isArray(permissions) ? permissions.filter((p) => typeof p === 'string') : [];
    const wildcards = list.filter((p) => p === '*' || p === 'SUPER_ADMIN');
    return wildcards.length ? wildcards : list;
}

interface GrantRow {
    status?: string | null;
    effectiveFrom?: Date | string | null;
    effectiveUntil?: Date | string | null;
    role?: {
        code?: string | null;
        status?: string | null;
        rolePermissions?: Array<{
            isGranted?: boolean | null;
            expiresAt?: Date | string | null;
            permission?: { code?: string | null; status?: string | null } | null;
        }> | null;
    } | null;
}

/**
 * The roles and permissions a user holds right now. A revoked, suspended or
 * expired assignment, one not yet in effect or past its end date, an inactive
 * role, and a role permission that is not granted, has expired or names an
 * inactive permission grant nothing.
 */
export function effectiveGrants(userRoles: GrantRow[], now: Date = new Date()): { roles: string[]; permissions: Set<string> } {
    const t = now.getTime();
    const before = (d: Date | string | null | undefined) => d != null && new Date(d).getTime() <= t;
    const after = (d: Date | string | null | undefined) => d == null || new Date(d).getTime() > t;
    const roles: string[] = [];
    const permissions = new Set<string>();
    for (const ur of userRoles) {
        if ((ur.status ?? 'Active') !== 'Active') continue;
        if (ur.effectiveFrom != null && !before(ur.effectiveFrom)) continue;
        if (!after(ur.effectiveUntil)) continue;
        const role = ur.role;
        if (!role?.code || (role.status ?? 'Active') !== 'Active') continue;
        roles.push(role.code);
        for (const rp of role.rolePermissions ?? []) {
            if (rp.isGranted === false || !after(rp.expiresAt)) continue;
            if (!rp.permission?.code || (rp.permission.status ?? 'Active') !== 'Active') continue;
            permissions.add(rp.permission.code);
        }
    }
    return { roles, permissions };
}

@Injectable()
export class AuthService {
    private readonly logger = new Logger(AuthService.name);
    private readonly identityCache = new Map<string, { value: CurrentIdentity | null; until: number }>();

    constructor(
        private readonly userService: UserService,
        private readonly jwtService: JwtService,
        private readonly configService: ConfigService,
        private readonly sessions: UserSessionService,
        @Optional() private readonly ipAllowList?: IpWhitelistService,
        @Optional() private readonly audit?: AuditLogService,
        @Optional() private readonly events?: EventEmitter2,
    ) { }

    private signal(kind: SecuritySignal['kind'], user: { id?: string; username?: string; companyId?: string | null }, ip?: string | null, detail?: Record<string, unknown>) {
        emitSecuritySignal(this.events, { kind, companyId: user.companyId, userId: user.id, username: user.username, ip: ip ?? null, detail });
    }

    /**
     * Refuses a user whose company keeps an IP allow-list when `ip` is not on
     * it (system administrators are exempt). Refusals are written to the
     * audit log.
     */
    async assertNetworkAllowed(
        user: { id: string; username?: string; companyId?: string | null; isSystemAdmin?: boolean },
        ip: string | null | undefined,
    ): Promise<void> {
        if (!this.ipAllowList || user.isSystemAdmin || !user.companyId) return;
        const { allowed } = await this.ipAllowList.check(user.companyId, ip);
        if (allowed) return;
        this.logger.warn(`Refused ${user.id} from ${ip}: not on the company's IP allow-list`);
        await this.audit
            ?.log({
                companyId: user.companyId,
                userId: user.id,
                username: user.username,
                module: 'auth',
                action: AuditAction.LOGIN_FAILED,
                description: `Blocked by IP allow-list: ${ip ?? 'unknown address'}`,
                severity: AuditSeverity.HIGH,
                ipAddress: ip ?? undefined,
            } as any)
            .catch(() => undefined);
        this.signal('network_blocked', user, ip);
        throw new ForbiddenException('Access from this network is not allowed for your company');
    }

    /** Secret used to sign/verify long-lived refresh tokens. Falls back to the
     * access-token secret if a dedicated one is not configured. */
    private get refreshSecret(): string {
        return (
            this.configService.get<string>('JWT_REFRESH_SECRET') ||
            this.configService.get<string>('JWT_SECRET') ||
            ''
        );
    }

    private get refreshExpiresIn(): string {
        return this.configService.get<string>('JWT_REFRESH_EXPIRES_IN', '7d');
    }

    private get maxLoginAttempts(): number {
        return Number(this.configService.get('LOGIN_MAX_ATTEMPTS', 5)) || 5;
    }

    private get lockoutMinutes(): number {
        return Number(this.configService.get('LOGIN_LOCKOUT_MINUTES', 15)) || 15;
    }

    /**
     * Check a username/password pair. Returns the user (without its hash) on
     * success and null otherwise. Failures are counted per account; after
     * the company password policy's lockout threshold (else
     * LOGIN_MAX_ATTEMPTS, default 5) consecutive failures the account is
     * locked for the policy's lockout duration (else LOGIN_LOCKOUT_MINUTES,
     * default 15). While locked, even the
     * correct password is refused. The caller gets the same null in every
     * failure case so responses don't reveal which usernames exist.
     */
    async validateUser(username: string, pass: string, ip?: string | null): Promise<any> {
        let user: any;
        try {
            user = await this.userService.findByUsername(username);
        } catch {
            return null;
        }
        if (!user || !user.passwordHash) {
            return null;
        }

        if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
            this.logger.warn(`Login refused for locked account ${user.id}`);
            this.signal('login_failed', user, ip, { locked: true });
            return null;
        }

        const ok = await bcrypt.compare(pass, user.passwordHash);
        if (!ok) {
            const limits = await this.userService.loginLimits(user, {
                maxAttempts: this.maxLoginAttempts,
                lockoutMinutes: this.lockoutMinutes,
            });
            const lockedUntil = await this.userService.recordFailedLogin(
                user,
                limits.maxAttempts,
                limits.lockoutMinutes,
            );
            this.signal('login_failed', user, ip);
            if (lockedUntil) {
                this.logger.warn(`Account ${user.id} locked until ${lockedUntil.toISOString()} after repeated failed logins`);
                this.signal('account_locked', user, ip, { lockedUntil: lockedUntil.toISOString() });
            }
            return null;
        }

        if (BLOCKED_USER_STATUSES.has(user.status)) {
            this.logger.warn(`Login refused for ${user.status} account ${user.id}`);
            return null;
        }

        await this.userService.recordSuccessfulLogin(user.id);
        // A password older than the company's policy allows must be changed
        // first (the mustChangePassword guard limits the session to that).
        if (await this.userService.flagExpiredPassword(user)) {
            user.mustChangePassword = true;
        }
        const { passwordHash, ...result } = user;
        return result;
    }

    /** Signs a user in: opens a session and issues tokens that name it. */
    async login(user: any, client: SessionClient = {}) {
        const fullUser = await this.getProfile(user.id);
        // Also covers the MFA steps, which sign in by id after a challenge.
        if (BLOCKED_USER_STATUSES.has(fullUser.status)) {
            throw new UnauthorizedException('Account is not active');
        }
        await this.assertNetworkAllowed(fullUser, client.ip);
        // A new sign-in starts from the identity just read, not a cached copy
        // (e.g. one still saying the password must be changed).
        this.identityCache.delete(fullUser.id);
        const payload = {
            username: fullUser.username,
            sub: fullUser.id,
            isSystemAdmin: fullUser.isSystemAdmin,
            companyId: fullUser.companyId,
            employeeId: fullUser.employeeId,
            permissions: fullUser.permissions,
            mustChangePassword: fullUser.mustChangePassword,
            sid: newTokenId(),
        };
        const jti = newTokenId();
        const tokens = this.issueTokens(payload, jti);
        await this.sessions.start(fullUser.id, { sid: payload.sid, jti }, this.expiryOf(tokens.refresh_token), {
            ...client,
            companyId: fullUser.companyId ?? null,
        });
        this.signal('login_succeeded', fullUser, client.ip, { sid: payload.sid });

        return {
            ...tokens,
            user: fullUser,
        };
    }

    /** When a signed token expires (falls back to the default session length). */
    private expiryOf(token: string): Date {
        const decoded = this.jwtService.decode(token) as { exp?: number } | null;
        return typeof decoded?.exp === 'number'
            ? new Date(decoded.exp * 1000)
            : new Date(Date.now() + DEFAULT_SESSION_MS);
    }

    /**
     * Signs out: ends the session the refresh token names. Unknown, expired or
     * malformed tokens are ignored (the cookies are cleared either way).
     */
    async logout(refreshToken?: string): Promise<void> {
        if (!refreshToken) return;
        let decoded: any;
        try {
            decoded = this.jwtService.verify(refreshToken, { secret: this.refreshSecret, ignoreExpiration: true });
        } catch {
            return;
        }
        if (decoded?.type === 'refresh' && typeof decoded.sid === 'string') {
            await this.sessions.endBySid(decoded.sid);
        }
    }

    /** Sign a short-lived access token and a long-lived refresh token from the
     * same identity payload. The refresh token carries `type: 'refresh'` so it
     * cannot be replayed as an access token. */
    private issueTokens(payload: Record<string, any>, jti: string) {
        const { type, iat, exp, ...identity } = payload;
        return {
            access_token: this.jwtService.sign({
                ...identity,
                permissions: tokenPermissions(identity.permissions),
            }),
            // The refresh token only names the user: refreshTokens() reloads
            // everything else from the database.
            refresh_token: this.jwtService.sign(
                { sub: identity.sub, username: identity.username, sid: identity.sid, jti, type: 'refresh' },
                { secret: this.refreshSecret, expiresIn: this.refreshExpiresIn },
            ),
        };
    }

    /** Verify a refresh token and mint a rotated access/refresh pair. Throws
     * UnauthorizedException on a missing, invalid, expired, or wrong-type token. */
    async refreshTokens(refreshToken?: string, ip?: string | null) {
        if (!refreshToken) {
            throw new UnauthorizedException('Missing refresh token');
        }

        let decoded: any;
        try {
            decoded = this.jwtService.verify(refreshToken, { secret: this.refreshSecret });
        } catch {
            throw new UnauthorizedException('Invalid or expired refresh token');
        }

        if (decoded.type !== 'refresh') {
            throw new UnauthorizedException('Provided token is not a refresh token');
        }
        // Tokens from before sessions were tracked carry no session: sign in again.
        if (typeof decoded.sid !== 'string' || typeof decoded.jti !== 'string') {
            throw new UnauthorizedException('Your session has ended. Please sign in again.');
        }

        // Re-hydrate current identity so permission changes take effect on
        // refresh, and a deactivated account loses its session within one
        // access-token lifetime.
        let fullUser: Awaited<ReturnType<AuthService['getProfile']>>;
        try {
            fullUser = await this.getProfile(decoded.sub);
        } catch {
            throw new UnauthorizedException('Invalid or expired refresh token');
        }
        if (BLOCKED_USER_STATUSES.has(fullUser.status)) {
            throw new UnauthorizedException('Account is not active');
        }
        const payload = {
            username: decoded.username,
            sub: decoded.sub,
            isSystemAdmin: fullUser.isSystemAdmin,
            companyId: fullUser.companyId,
            employeeId: fullUser.employeeId,
            permissions: fullUser.permissions,
            mustChangePassword: fullUser.mustChangePassword,
            sid: decoded.sid,
        };
        // Rotate first: a reused, ended or expired session gets no new tokens.
        const jti = await this.sessions.rotate(decoded.sid, decoded.sub, decoded.jti, new Date(Date.now() + this.refreshLifetimeMs()), ip);
        const tokens = this.issueTokens(payload, jti);

        return {
            ...tokens,
            user: fullUser,
        };
    }

    /** JWT_REFRESH_EXPIRES_IN in milliseconds ('7d', '12h', '30m', '45s' or seconds). */
    private refreshLifetimeMs(): number {
        const v = String(this.refreshExpiresIn).trim();
        const m = /^(\d+)\s*([smhd]?)$/.exec(v);
        if (!m) return DEFAULT_SESSION_MS;
        const unit = { '': 1000, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 }[m[2] as '' | 's' | 'm' | 'h' | 'd'];
        return Number(m[1]) * unit;
    }

    async getProfile(userId: string) {
        // Fetch user with full permissions
        const user = await this.userService.findOne(userId);
        const { roles, permissions } = effectiveGrants(user.userRoles ?? []);

        const isSystemAdmin = user?.isSystemAdmin || roles.includes('SUPER_ADMIN');

        if (isSystemAdmin) {
            permissions.add('*');
            if (roles.includes('SUPER_ADMIN')) {
                permissions.add('SUPER_ADMIN');
            }
        }

        return {
            id: user.id,
            username: user.username,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            fullName: user.fullName,
            phoneNumber: user.phoneNumber ?? null,
            department: user.department ?? null,
            designation: user.designation ?? null,
            location: user.location ?? null,
            userType: user.userType,
            isSystemAdmin: isSystemAdmin,
            companyId: user.companyId ?? null,
            employeeId: user.employeeId ?? null,
            roles,
            permissions: Array.from(permissions),
            mustChangePassword: !!user.mustChangePassword,
            status: user.status,
        };
    }

    /**
     * The user's current roles, permissions, company and status, cached for
     * SESSION_CHECK_CACHE_MS. JwtStrategy uses these instead of the copy in
     * the access token, so taking a role away (or moving a user to another
     * company) applies within that window, not when the token expires.
     * null when the user no longer exists.
     */
    async currentIdentity(userId: string): Promise<CurrentIdentity | null> {
        const now = Date.now();
        const hit = this.identityCache.get(userId);
        if (hit && hit.until > now) return hit.value;
        let value: CurrentIdentity | null = null;
        try {
            const p = await this.getProfile(userId);
            value = {
                permissions: p.permissions,
                isSystemAdmin: p.isSystemAdmin,
                companyId: p.companyId,
                employeeId: p.employeeId,
                mustChangePassword: p.mustChangePassword,
                status: p.status,
            };
        } catch {
            value = null;
        }
        const ttl = sessionCheckCacheMs();
        if (ttl > 0) {
            if (this.identityCache.size > 10_000) this.identityCache.clear();
            this.identityCache.set(userId, { value, until: now + ttl });
        }
        return value;
    }

    /** The signed-in user's own name, phone and location. */
    async updateOwnProfile(userId: string, dto: UpdateOwnProfileDto) {
        const user = await this.userService.findOne(userId);
        const firstName = dto.firstName?.trim() || user.firstName;
        const lastName = dto.lastName?.trim() ?? user.lastName;
        await this.userService.update(
            userId,
            {
                firstName,
                lastName,
                fullName: [firstName, lastName].filter(Boolean).join(' '),
                ...(dto.phoneNumber !== undefined ? { phoneNumber: dto.phoneNumber.trim() || null } : {}),
                ...(dto.location !== undefined ? { location: dto.location.trim() || null } : {}),
            } as any,
            user.username,
        );
        return this.getProfile(userId);
    }
}
