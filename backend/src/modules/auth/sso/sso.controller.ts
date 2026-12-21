import { Body, Controller, Get, Post, Put, Query, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { Public } from '../../../common/decorators/public.decorator';
import { escapeHtml } from '../../../common/utils/html-escape';
import { AuthService } from '../auth.service';
import {
  ACCESS_COOKIE,
  accessCookieOptions,
  authCookieSettings,
  clearCookieOptions,
  REFRESH_COOKIE,
  refreshCookieOptions,
} from '../auth-cookies';
import { SsoLoginError, SsoService, SsoSettingsInput } from './sso.service';

const STATE_COOKIE = 'sso_state';

/** Browser side of OpenID Connect sign-in: /start sends the user to the provider, /callback signs them in. */
@ApiTags('Auth - Single sign-on')
@Controller('auth/sso')
export class SsoController {
  private readonly cookies = authCookieSettings();

  constructor(
    private readonly sso: SsoService,
    private readonly auth: AuthService,
  ) {}

  private stateCookieOptions() {
    // The provider sends the browser back with a cross-site top-level GET:
    // the state cookie must be Lax (or None) to come along.
    const base = clearCookieOptions(this.cookies);
    return {
      ...base,
      sameSite: base.sameSite === 'none' ? ('none' as const) : ('lax' as const),
      maxAge: 10 * 60 * 1000,
    };
  }

  private toLogin(res: Response, message: string) {
    const url = `${this.sso.appUrl()}/login?sso_error=${encodeURIComponent(message)}`;
    return res.redirect(302, url);
  }

  @Public()
  @Get('start')
  @ApiOperation({ summary: "Redirects to the company's identity provider for this email's domain" })
  async start(
    @Query('email') email: string,
    @Query('next') next: string | undefined,
    @Res() res: Response,
  ) {
    try {
      const { redirect, state } = await this.sso.start(email, next);
      res.cookie(STATE_COOKIE, state, this.stateCookieOptions());
      return res.redirect(302, redirect);
    } catch (err) {
      return this.toLogin(
        res,
        err instanceof SsoLoginError ? err.message : 'Single sign-on is not available right now',
      );
    }
  }

  @Public()
  @Get('callback')
  @ApiOperation({ summary: 'Provider redirect target: verifies the sign-in and opens a session' })
  async callback(@Req() req: Request, @Res() res: Response) {
    const q = req.query as Record<string, string | undefined>;
    res.clearCookie(STATE_COOKIE, this.stateCookieOptions());
    try {
      const { userId, next } = await this.sso.finish({
        code: q.code,
        state: q.state,
        error: q.error,
        errorDescription: q.error_description,
        cookie: req.cookies?.[STATE_COOKIE],
      });
      const ua = req.headers['user-agent'];
      const result = await this.auth.login(
        { id: userId },
        { ip: req.ip ?? null, userAgent: typeof ua === 'string' ? ua : null },
      );
      res.cookie(ACCESS_COOKIE, result.access_token, accessCookieOptions(this.cookies));
      res.cookie(REFRESH_COOKIE, result.refresh_token, refreshCookieOptions(this.cookies));
      // Continue with a navigation that starts on our own site, so cookies set
      // with SameSite=Strict are sent with it.
      const target = escapeHtml(`${this.sso.appUrl()}${next}`);
      res.setHeader('Cache-Control', 'no-store');
      return res
        .status(200)
        .type('html')
        .send(
          `<!DOCTYPE html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${target}"><title>Signing in…</title></head>` +
            `<body><p>Signed in. <a href="${target}">Continue</a></p></body></html>`,
        );
    } catch (err) {
      const message =
        err instanceof SsoLoginError
          ? err.message
          : (err as { message?: string })?.message === 'Account is not active'
            ? 'Your account is not active'
            : 'Single sign-on failed';
      return this.toLogin(res, message);
    }
  }
}

/** Company administrators configure their company's identity provider. */
@ApiTags('IT Admin - Single sign-on')
@Controller('it-admin/sso')
export class SsoAdminController {
  constructor(private readonly sso: SsoService) {}

  @Get()
  @ApiOperation({ summary: "This company's SSO settings (client secret never returned)" })
  get() {
    return this.sso.getSettings();
  }

  @Put()
  @ApiOperation({ summary: 'Save SSO settings; turning SSO on checks the provider first' })
  save(@Body() body: SsoSettingsInput) {
    return this.sso.saveSettings(body ?? {});
  }

  @Post('test')
  @ApiOperation({ summary: "Reads the provider's discovery document for the issuer entered" })
  test(@Body() body: SsoSettingsInput) {
    return this.sso.test(body ?? {});
  }
}
