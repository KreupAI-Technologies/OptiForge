import { ExtractJwt, Strategy } from 'passport-jwt';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
    constructor(private readonly configService: ConfigService) {
        super({
            jwtFromRequest: ExtractJwt.fromExtractors([
                ExtractJwt.fromAuthHeaderAsBearerToken(),
                (req) => {
                    return req?.cookies?.access_token || null;
                },
            ]),
            ignoreExpiration: false,
            secretOrKey: configService.get<string>('JWT_SECRET') || (() => { throw new Error('JWT_SECRET is missing'); })(),
        });
    }

    async validate(payload: any) {
        // Access tokens carry no `type`. Refresh and MFA-step tokens do, and
        // must never authenticate an API call.
        if (payload?.type) {
            throw new UnauthorizedException();
        }
        return {
            id: payload.sub,
            username: payload.username,
            companyId: payload.companyId ?? null,
            employeeId: payload.employeeId ?? null,
            isSystemAdmin: payload.isSystemAdmin === true,
            permissions: Array.isArray(payload.permissions) ? payload.permissions : [],
            mustChangePassword: payload.mustChangePassword === true,
        };
    }
}
