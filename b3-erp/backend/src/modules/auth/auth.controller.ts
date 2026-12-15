import { Controller, Post, UseGuards, Request, Get, Res, Req, Body, HttpCode } from '@nestjs/common';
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

const ACCESS_COOKIE = 'access_token';
const REFRESH_COOKIE = 'refresh_token';
const ACCESS_MAX_AGE = 60 * 60 * 1000; // 1 hour
const REFRESH_MAX_AGE = 7 * 24 * 60 * 60 * 1000; // 7 days

@ApiTags('Authentication')
@AllowPasswordChangePending()
@Controller('auth')
export class AuthController {
    constructor(
        private readonly authService: AuthService,
        private readonly mfa: MfaService,
    ) { }

    /** HttpOnly cookie options — the browser never exposes these to JS, which is
     * what makes cookie storage XSS-safe (unlike localStorage). */
    private cookieOptions(maxAge: number) {
        return {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax' as const,
            maxAge,
            path: '/',
        };
    }

    private setAuthCookies(res: Response, tokens: { access_token: string; refresh_token: string }) {
        res.cookie(ACCESS_COOKIE, tokens.access_token, this.cookieOptions(ACCESS_MAX_AGE));
        res.cookie(REFRESH_COOKIE, tokens.refresh_token, this.cookieOptions(REFRESH_MAX_AGE));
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
        const result = await this.authService.login(req.user);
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
    async mfaVerify(@Body() dto: MfaVerifyDto, @Res({ passthrough: true }) res: Response) {
        const userId = await this.mfa.verifyLogin(dto.mfaToken, dto.code);
        const result = await this.authService.login({ id: userId });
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
    async mfaEnable(@Body() dto: MfaEnableDto, @Res({ passthrough: true }) res: Response) {
        const { userId, recoveryCodes } = await this.mfa.enable(dto.setupToken, dto.code);
        const result = await this.authService.login({ id: userId });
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
        const result = await this.authService.refreshTokens(refreshToken);
        this.setAuthCookies(res, result);
        return { user: result.user };
    }

    @Public()
    @Post('logout')
    @ApiOperation({ summary: 'Logout and clear session' })
    @ApiResponse({ status: 200, description: 'Logout successful' })
    async logout(@Res({ passthrough: true }) res: Response) {
        res.clearCookie(ACCESS_COOKIE, { path: '/' });
        res.clearCookie(REFRESH_COOKIE, { path: '/' });
        return { message: 'Logged out successfully' };
    }

    @UseGuards(JwtAuthGuard)
    @Get('profile')
    @ApiOperation({ summary: 'Get current user profile' })
    @ApiResponse({ status: 200, description: 'Profile retrieved' })
    async getProfile(@Request() req: any) {
        return this.authService.getProfile(req.user.id);
    }
}
