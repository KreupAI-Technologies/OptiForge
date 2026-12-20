import { Controller, Post, Patch, UseGuards, Request, Get, Res, Req, Body, HttpCode } from '@nestjs/common';
import { UpdateOwnProfileDto } from './dto/update-own-profile.dto';
import { Throttle } from '@nestjs/throttler';
import { Request as ExpressRequest, Response } from 'express';

import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LocalAuthGuard } from './guards/local-auth.guard';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { AllowPasswordChangePending } from '../../common/decorators/allow-password-change-pending.decorator';
import { MfaService } from './mfa/mfa.service';
import { MfaCodeDto, MfaEnableDto, MfaSetupDto, MfaVerifyDto } from './mfa/mfa.dto';

/** Tighter limit for second-factor endpoints (per client IP). */
const MFA_THROTTLE = { long: { limit: 10, ttl: 60_000 } };

import {
    ACCESS_COOKIE,
    COMPANY_COOKIE,
    REFRESH_COOKIE,
    accessCookieOptions,
    authCookieSettings,
    clearCookieOptions,
    refreshCookieOptions,
} from './auth-cookies';

@ApiTags('Authentication')
@AllowPasswordChangePending()
@Controller('auth')
export class AuthController {
    constructor(
        private readonly authService: AuthService,
        private readonly mfa: MfaService,
    ) { }

    /** HttpOnly cookies: the browser never exposes them to JS, which is what
     * makes cookie storage XSS-safe (unlike localStorage). Attributes come
     * from AUTH_COOKIE_* (see auth-cookies.ts), read once at startup. */
    private readonly cookies = authCookieSettings();

    private setAuthCookies(res: Response, tokens: { access_token: string; refresh_token: string }) {
        res.cookie(ACCESS_COOKIE, tokens.access_token, accessCookieOptions(this.cookies));
        res.cookie(REFRESH_COOKIE, tokens.refresh_token, refreshCookieOptions(this.cookies));
    }

    /** Where a sign-in came from, recorded on its session. */
    private client(req: { ip?: string; headers?: Record<string, unknown> }) {
        const ua = req.headers?.['user-agent'];
        return { ip: req.ip ?? null, userAgent: typeof ua === 'string' ? ua : null };
    }

    private clearAuthCookies(res: Response) {
        res.clearCookie(ACCESS_COOKIE, clearCookieOptions(this.cookies));
        res.clearCookie(REFRESH_COOKIE, clearCookieOptions(this.cookies));
        res.clearCookie(COMPANY_COOKIE, clearCookieOptions(this.cookies));
    }

    @Public()
    @UseGuards(LocalAuthGuard)
    @Post('login')
    @ApiOperation({ summary: 'Login with username and password' })
    @ApiResponse({ status: 200, description: 'Login successful' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    @ApiResponse({ status: 201, description: 'Either { user } with session cookies, or { mfaRequired | mfaSetupRequired, mfaToken } with no cookies' })
    async login(@Request() req: any, @Res({ passthrough: true }) res: Response) {
        // Second factor first: no session cookies until it is satisfied.
        const profile = await this.authService.getProfile(req.user.id);
        const challenge = await this.mfa.challengeFor(req.user.id, profile);
        if (challenge) {
            return challenge;
        }
        const result = await this.authService.login(req.user, this.client(req));
        this.setAuthCookies(res, result);
        // Return the user profile only. The tokens live in HttpOnly cookies and
        // are intentionally NOT returned in the body — clients must not persist them.
        return { user: result.user };
    }

    @Public()
    @Throttle(MFA_THROTTLE)
    @Post('mfa/verify')
    @HttpCode(200)
    @ApiOperation({ summary: 'Second sign-in step: code from the authenticator app or a recovery code' })
    async mfaVerify(@Body() dto: MfaVerifyDto, @Req() req: ExpressRequest, @Res({ passthrough: true }) res: Response) {
        const userId = await this.mfa.verifyLogin(dto.mfaToken, dto.code);
        const result = await this.authService.login({ id: userId }, this.client(req));
        this.setAuthCookies(res, result);
        return { user: result.user };
    }

    @Public()
    @Throttle(MFA_THROTTLE)
    @Post('mfa/setup')
    @HttpCode(200)
    @ApiOperation({ summary: 'Start two-factor enrolment (with the enrolment token from login)' })
    async mfaSetup(@Body() dto: MfaSetupDto) {
        return this.mfa.beginSetup({ mfaToken: dto.mfaToken });
    }

    @UseGuards(JwtAuthGuard)
    @Post('mfa/setup/me')
    @HttpCode(200)
    @ApiOperation({ summary: 'Start two-factor enrolment for the signed-in user' })
    async mfaSetupMe(@Request() req: any) {
        return this.mfa.beginSetup({ userId: req.user.id });
    }

    @Public()
    @Throttle(MFA_THROTTLE)
    @Post('mfa/enable')
    @HttpCode(200)
    @ApiOperation({ summary: 'Finish enrolment with a code; returns one-time recovery codes and signs in' })
    async mfaEnable(@Body() dto: MfaEnableDto, @Req() req: ExpressRequest, @Res({ passthrough: true }) res: Response) {
        const { userId, recoveryCodes } = await this.mfa.enable(dto.setupToken, dto.code);
        const result = await this.authService.login({ id: userId }, this.client(req));
        this.setAuthCookies(res, result);
        return { user: result.user, recoveryCodes };
    }

    @UseGuards(JwtAuthGuard)
    @Get('mfa/status')
    @ApiOperation({ summary: 'Whether two-factor sign-in is on, and whether it is required' })
    async mfaStatus(@Request() req: any) {
        const profile = await this.authService.getProfile(req.user.id);
        return this.mfa.status(req.user.id, profile);
    }

    @UseGuards(JwtAuthGuard)
    @Throttle(MFA_THROTTLE)
    @Post('mfa/disable')
    @HttpCode(200)
    @ApiOperation({ summary: 'Turn two-factor sign-in off (not allowed for admin roles)' })
    async mfaDisable(@Request() req: any, @Body() dto: MfaCodeDto) {
        const profile = await this.authService.getProfile(req.user.id);
        await this.mfa.disable(req.user.id, dto.code, profile);
        return { enabled: false };
    }

    @Public()
    @Post('refresh')
    @ApiOperation({ summary: 'Rotate access + refresh tokens using the refresh cookie' })
    @ApiResponse({ status: 200, description: 'Tokens refreshed' })
    @ApiResponse({ status: 401, description: 'Invalid or missing refresh token' })
    async refresh(@Req() req: ExpressRequest, @Res({ passthrough: true }) res: Response) {
        const refreshToken = req.cookies?.[REFRESH_COOKIE];
        try {
            const result = await this.authService.refreshTokens(refreshToken, this.client(req).ip);
            this.setAuthCookies(res, result);
            return { user: result.user };
        } catch (err) {
            // A dead refresh token must not linger: the frontend middleware
            // treats its presence as "signed in" and would loop.
            this.clearAuthCookies(res);
            throw err;
        }
    }

    @Public()
    @Post('logout')
    @ApiOperation({ summary: 'Logout and clear session' })
    @ApiResponse({ status: 200, description: 'Logout successful' })
    async logout(@Req() req: ExpressRequest, @Res({ passthrough: true }) res: Response) {
        // End the session server-side too, so a copied token stops working.
        await this.authService.logout(req.cookies?.[REFRESH_COOKIE]);
        this.clearAuthCookies(res);
        return { message: 'Logged out successfully' };
    }

    @UseGuards(JwtAuthGuard)
    @Get('profile')
    @ApiOperation({ summary: 'Get current user profile' })
    @ApiResponse({ status: 200, description: 'Profile retrieved' })
    async getProfile(@Request() req: any) {
        return this.authService.getProfile(req.user.id);
    }

    @UseGuards(JwtAuthGuard)
    @Patch('profile')
    @ApiOperation({ summary: "Update the signed-in user's own name, phone and location" })
    async updateProfile(@Request() req: any, @Body() dto: UpdateOwnProfileDto) {
        return this.authService.updateOwnProfile(req.user.id, dto);
    }
}
