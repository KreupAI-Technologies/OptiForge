import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserSessionService } from '../../it-admin/services/user-session.service';
import { AuthService, BLOCKED_USER_STATUSES } from '../auth.service';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
    constructor(
        private readonly configService: ConfigService,
        private readonly sessions: UserSessionService,
        private readonly auth: AuthService,
    ) {
        super({
            jwtFromRequest: ExtractJwt.fromExtractors([
                ExtractJwt.fromAuthHeaderAsBearerToken(),
                (req) => {
                    return req?.cookies?.access_token || null;
                },
            ]),
            ignoreExpiration: false,
            passReqToCallback: true,
            secretOrKey: configService.get<string>('JWT_SECRET') || (() => { throw new Error('JWT_SECRET is missing'); })(),
        });
    }

    async validate(req: { ip?: string }, payload: any) {
        // Access tokens carry no `type`. Refresh and MFA-step tokens do, and
        // must never authenticate an API call.
        if (payload?.type) {
            throw new UnauthorizedException();
        }
        // The token must name a session that is still open: signing out, an
        // administrator ending it, a password change or deactivation ends it.
        if (typeof payload?.sid !== 'string' || !(await this.sessions.isActive(payload.sid, payload.sub))) {
            throw new UnauthorizedException('Your session has ended. Please sign in again.');
        }
        // Roles, company and status as they are now, not as they were when
        // the token was signed.
        const current = await this.auth.currentIdentity(payload.sub);
        if (!current || BLOCKED_USER_STATUSES.has(current.status)) {
            throw new UnauthorizedException('Your session has ended. Please sign in again.');
        }
        // A company's IP allow-list applies to every call, not only sign-in.
        await this.auth.assertNetworkAllowed(
            { id: payload.sub, username: payload.username, companyId: current.companyId, isSystemAdmin: current.isSystemAdmin },
            req?.ip,
        );
        return {
            sid: payload.sid,
            id: payload.sub,
            username: payload.username,
            companyId: current.companyId,
            employeeId: current.employeeId,
            isSystemAdmin: current.isSystemAdmin,
            permissions: current.permissions,
            mustChangePassword: current.mustChangePassword,
        };
    }
}
