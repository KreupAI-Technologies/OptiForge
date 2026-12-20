import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { UserService } from '../it-admin/services/user.service';
import * as bcrypt from 'bcryptjs';
import { UserStatus } from '../it-admin/entities/user.entity';
import { UpdateOwnProfileDto } from './dto/update-own-profile.dto';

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

@Injectable()
export class AuthService {
    private readonly logger = new Logger(AuthService.name);

    constructor(
        private readonly userService: UserService,
        private readonly jwtService: JwtService,
        private readonly configService: ConfigService,
    ) { }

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
     * LOGIN_MAX_ATTEMPTS (default 5) consecutive failures the account is
     * locked for LOGIN_LOCKOUT_MINUTES (default 15). While locked, even the
     * correct password is refused. The caller gets the same null in every
     * failure case so responses don't reveal which usernames exist.
     */
    async validateUser(username: string, pass: string): Promise<any> {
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
            return null;
        }

        const ok = await bcrypt.compare(pass, user.passwordHash);
        if (!ok) {
            const lockedUntil = await this.userService.recordFailedLogin(
                user,
                this.maxLoginAttempts,
                this.lockoutMinutes,
            );
            if (lockedUntil) {
                this.logger.warn(`Account ${user.id} locked until ${lockedUntil.toISOString()} after repeated failed logins`);
            }
            return null;
        }

        if (BLOCKED_USER_STATUSES.has(user.status)) {
            this.logger.warn(`Login refused for ${user.status} account ${user.id}`);
            return null;
        }

        await this.userService.recordSuccessfulLogin(user.id);
        const { passwordHash, ...result } = user;
        return result;
    }

    async login(user: any) {
        const fullUser = await this.getProfile(user.id);
        // Also covers the MFA steps, which sign in by id after a challenge.
        if (BLOCKED_USER_STATUSES.has(fullUser.status)) {
            throw new UnauthorizedException('Account is not active');
        }
        const payload = {
            username: fullUser.username,
            sub: fullUser.id,
            isSystemAdmin: fullUser.isSystemAdmin,
            companyId: fullUser.companyId,
            employeeId: fullUser.employeeId,
            permissions: fullUser.permissions,
            mustChangePassword: fullUser.mustChangePassword,
        };

        return {
            ...this.issueTokens(payload),
            user: fullUser,
        };
    }

    /** Sign a short-lived access token and a long-lived refresh token from the
     * same identity payload. The refresh token carries `type: 'refresh'` so it
     * cannot be replayed as an access token. */
    private issueTokens(payload: Record<string, any>) {
        const { type, iat, exp, ...identity } = payload;
        return {
            access_token: this.jwtService.sign({
                ...identity,
                permissions: tokenPermissions(identity.permissions),
            }),
            // The refresh token only names the user: refreshTokens() reloads
            // everything else from the database.
            refresh_token: this.jwtService.sign(
                { sub: identity.sub, username: identity.username, type: 'refresh' },
                { secret: this.refreshSecret, expiresIn: this.refreshExpiresIn },
            ),
        };
    }

    /** Verify a refresh token and mint a rotated access/refresh pair. Throws
     * UnauthorizedException on a missing, invalid, expired, or wrong-type token. */
    async refreshTokens(refreshToken?: string) {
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
        };

        return {
            ...this.issueTokens(payload),
            user: fullUser,
        };
    }

    async getProfile(userId: string) {
        // Fetch user with full permissions
        const user = await this.userService.findOne(userId);
        const permissions = new Set<string>();
        const roles = user.userRoles?.map(ur => ur.role?.code).filter(Boolean) || [];

        if (user && user.userRoles) {
            user.userRoles.forEach(ur => {
                if (ur.role && ur.role.rolePermissions) {
                    ur.role.rolePermissions.forEach(rp => {
                        if (rp.permission) {
                            permissions.add(rp.permission.code);
                        }
                    });
                }
            });
        }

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
