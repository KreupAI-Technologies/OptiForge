import { Strategy } from 'passport-local';
import { PassportStrategy } from '@nestjs/passport';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { AuthService } from '../auth.service';
import { SsoService } from '../sso/sso.service';

@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
    constructor(
        private authService: AuthService,
        private sso: SsoService,
    ) {
        super({ passReqToCallback: true });
    }

    async validate(req: { ip?: string }, username: string, password: string): Promise<any> {
        const user = await this.authService.validateUser(username, password, req?.ip ?? null);
        if (!user) {
            throw new UnauthorizedException();
        }
        // Checked only after the password matched, so it reveals nothing about
        // which accounts exist.
        await this.sso.assertPasswordLoginAllowed(user);
        return user;
    }
}
