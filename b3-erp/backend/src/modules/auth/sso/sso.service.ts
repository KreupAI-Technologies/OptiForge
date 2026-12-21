import { BadRequestException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as jwt from 'jsonwebtoken';
import { Not, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { User } from '../../it-admin/entities/user.entity';
import { SecretBox } from '../mfa/secret-box';
import { SsoConnection, SsoProvider } from './sso-connection.entity';
import {
  authorizationUrl,
  checkProviderUrl,
  discover,
  emailFromClaims,
  exchangeCode,
  newPkce,
  OidcDiscovery,
  OidcError,
  randomToken,
  trimSlash,
  verifyIdToken,
} from './oidc';

const PROVIDERS: SsoProvider[] = ['google', 'azure', 'okta', 'oidc'];
const DOMAIN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const STATE_TTL_SECONDS = 600;
const DISCOVERY_TTL_MS = 10 * 60 * 1000;

export interface SsoSettingsInput {
  enabled?: boolean;
  provider?: SsoProvider;
  issuer?: string | null;
  clientId?: string | null;
  /** Empty keeps the saved secret. */
  clientSecret?: string | null;
  allowedDomains?: string[];
  requireSso?: boolean;
}

export interface SsoSettingsView {
  enabled: boolean;
  provider: SsoProvider;
  issuer: string | null;
  clientId: string | null;
  hasClientSecret: boolean;
  allowedDomains: string[];
  requireSso: boolean;
  lastLoginAt: string | null;
  updatedAt: string | null;
  /** Register this as the redirect URI at the identity provider. */
  redirectUri: string;
}

/** What the state cookie carries between /start and /callback. */
interface SsoState {
  s: string;
  n: string;
  v: string;
  c: string;
  e: string;
  next: string;
}

export class SsoLoginError extends Error {}

/** An app path to land on after sign-in (never another site). */
export function safeNext(next: unknown): string {
  const path = typeof next === 'string' ? next.trim() : '';
  return /^\/(?!\/)[^\s\\]*$/.test(path) ? path : '/dashboard';
}

export function domainOf(email: string): string {
  return email.slice(email.lastIndexOf('@') + 1).toLowerCase();
}

@Injectable()
export class SsoService {
  private readonly logger = new Logger(SsoService.name);
  private readonly box: SecretBox;
  private readonly stateSecret: string;
  private readonly discoveryCache = new Map<string, { doc: OidcDiscovery; at: number }>();

  constructor(
    @InjectRepository(SsoConnection) private readonly repo: Repository<SsoConnection>,
    @InjectRepository(User) private readonly users: Repository<User>,
    private readonly config: ConfigService,
  ) {
    const jwtSecret = this.config.get<string>('JWT_SECRET') || 'optiforge-dev-secret';
    this.box = new SecretBox({
      encryptionKey: this.config.get<string>('MFA_ENCRYPTION_KEY') || undefined,
      fallbackSecret: jwtSecret,
      purpose: 'sso-client-secret',
    });
    this.stateSecret = `${jwtSecret}:sso-state`;
  }

  /** The app's public origin (the frontend; /api/v1 is proxied to the API). */
  appUrl(): string {
    return trimSlash(this.config.get<string>('FRONTEND_URL') || 'http://localhost:3000');
  }

  redirectUri(): string {
    const explicit = this.config.get<string>('SSO_REDIRECT_URI');
    return explicit ? explicit : `${this.appUrl()}/api/v1/auth/sso/callback`;
  }

  // ---------------------------------------------------------------- settings

  private companyId(): string {
    const id = TenantContext.companyId();
    if (!id) throw new BadRequestException('Pick a company first: SSO is set per company');
    return id;
  }

  private view(row: SsoConnection | null): SsoSettingsView {
    return {
      enabled: row?.enabled ?? false,
      provider: row?.provider ?? 'google',
      issuer: row?.issuer ?? null,
      clientId: row?.clientId ?? null,
      hasClientSecret: Boolean(row?.clientSecretSealed),
      allowedDomains: row?.allowedDomains ?? [],
      requireSso: row?.requireSso ?? false,
      lastLoginAt: row?.lastLoginAt ? new Date(row.lastLoginAt).toISOString() : null,
      updatedAt: row?.updatedAt ? new Date(row.updatedAt).toISOString() : null,
      redirectUri: this.redirectUri(),
    };
  }

  async getSettings(): Promise<SsoSettingsView> {
    return this.view(await this.repo.findOne({ where: { companyId: this.companyId() } }));
  }

  private async merged(companyId: string, input: SsoSettingsInput): Promise<SsoConnection> {
    const row =
      (await this.repo.findOne({ where: { companyId } })) ??
      this.repo.create({
        companyId,
        enabled: false,
        provider: 'google',
        allowedDomains: [],
        requireSso: false,
      });
    if (input.provider !== undefined) {
      if (!PROVIDERS.includes(input.provider)) throw new BadRequestException('Unknown provider');
      row.provider = input.provider;
    }
    if (input.issuer !== undefined)
      row.issuer = input.issuer ? trimSlash(String(input.issuer).trim()).slice(0, 500) : null;
    if (input.clientId !== undefined)
      row.clientId = input.clientId ? String(input.clientId).trim().slice(0, 255) : null;
    if (typeof input.clientSecret === 'string' && input.clientSecret.length > 0) {
      if (input.clientSecret.length > 1000)
        throw new BadRequestException('Client secret is too long');
      row.clientSecretSealed = this.box.seal(input.clientSecret);
    }
    if (input.allowedDomains !== undefined) {
      const domains = [
        ...new Set(
          (input.allowedDomains ?? [])
            .map((d) => String(d).trim().toLowerCase().replace(/^@/, ''))
            .filter(Boolean),
        ),
      ];
      const bad = domains.filter((d) => !DOMAIN.test(d));
      if (bad.length) throw new BadRequestException(`Not a valid domain: ${bad.join(', ')}`);
      row.allowedDomains = domains;
    }
    if (input.requireSso !== undefined) row.requireSso = Boolean(input.requireSso);
    if (input.enabled !== undefined) row.enabled = Boolean(input.enabled);
    return row;
  }

  /** Everything a connection needs before it can be switched on. */
  private async assertUsable(row: SsoConnection): Promise<OidcDiscovery> {
    const problems: string[] = [];
    if (!row.issuer) problems.push('issuer URL');
    if (!row.clientId) problems.push('client ID');
    if (!row.clientSecretSealed) problems.push('client secret');
    if (!row.allowedDomains.length) problems.push('at least one email domain');
    if (problems.length)
      throw new BadRequestException(`To turn SSO on, enter the ${problems.join(', ')}`);
    const claimed = await this.repo.find({
      where: { enabled: true, companyId: Not(row.companyId) },
    });
    const taken = row.allowedDomains.filter((d) =>
      claimed.some((c) => c.allowedDomains.includes(d)),
    );
    if (taken.length)
      throw new BadRequestException(`Another company already signs in with ${taken.join(', ')}`);
    try {
      return await this.discovery(row.issuer!, true);
    } catch (err) {
      throw new BadRequestException(
        `Could not read the provider's configuration: ${(err as Error).message}`,
      );
    }
  }

  async saveSettings(input: SsoSettingsInput): Promise<SsoSettingsView> {
    const companyId = this.companyId();
    const row = await this.merged(companyId, input ?? {});
    if (row.issuer) {
      try {
        await checkProviderUrl(row.issuer);
      } catch (err) {
        throw new BadRequestException((err as Error).message);
      }
    }
    if (row.enabled) await this.assertUsable(row);
    if (row.requireSso && !row.enabled) row.requireSso = false;
    row.updatedBy = TenantContext.current()?.username ?? null;
    return this.view(await this.repo.save(row));
  }

  /** Checks the issuer and credentials as entered (unsaved changes included). */
  async test(
    input: SsoSettingsInput,
  ): Promise<{ ok: boolean; message: string; endpoints?: Record<string, string> }> {
    const row = await this.merged(this.companyId(), input ?? {});
    if (!row.issuer) throw new BadRequestException('Enter the issuer URL');
    try {
      const doc = await this.discovery(row.issuer, true);
      return {
        ok: true,
        message: `Found ${new URL(doc.issuer).host}. Save, then sign in with SSO from the login page to finish the check.`,
        endpoints: {
          authorization: doc.authorization_endpoint,
          token: doc.token_endpoint,
          keys: doc.jwks_uri,
        },
      };
    } catch (err) {
      return { ok: false, message: (err as Error).message };
    }
  }

  // ------------------------------------------------------------------ sign-in

  private async discovery(issuer: string, fresh = false): Promise<OidcDiscovery> {
    const key = trimSlash(issuer);
    const hit = this.discoveryCache.get(key);
    if (!fresh && hit && Date.now() - hit.at < DISCOVERY_TTL_MS) return hit.doc;
    const doc = await discover(key);
    this.discoveryCache.set(key, { doc, at: Date.now() });
    return doc;
  }

  /** The enabled connection that signs in this email's domain, if any. */
  async connectionForEmail(email: string): Promise<SsoConnection | null> {
    const domain = domainOf(email);
    if (!DOMAIN.test(domain)) return null;
    return this.repo
      .createQueryBuilder('c')
      .where('c.enabled = true')
      .andWhere(':domain = ANY(c.allowedDomains)', { domain })
      .getOne();
  }

  /**
   * Password sign-in is refused for users whose company requires SSO for their
   * email domain (system administrators keep password sign-in as break-glass).
   */
  async assertPasswordLoginAllowed(user: {
    email?: string | null;
    companyId?: string | null;
    isSystemAdmin?: boolean;
  }): Promise<void> {
    if (user.isSystemAdmin || !user.email) return;
    const conn = await this.connectionForEmail(user.email);
    if (conn?.requireSso && conn.companyId === user.companyId) {
      throw new ForbiddenException(
        'Your company signs in with single sign-on: use "Sign in with SSO"',
      );
    }
  }

  /** Builds the provider redirect and the state cookie value for /start. */
  async start(emailRaw: string, nextRaw?: string): Promise<{ redirect: string; state: string }> {
    const email = String(emailRaw ?? '')
      .trim()
      .toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new SsoLoginError('Enter your work email address');
    const conn = await this.connectionForEmail(email);
    if (!conn?.issuer || !conn.clientId)
      throw new SsoLoginError('Single sign-on is not set up for this email domain');
    const doc = await this.discovery(conn.issuer);
    const pkce = newPkce();
    const st: SsoState = {
      s: randomToken(),
      n: randomToken(),
      v: pkce.verifier,
      c: conn.companyId,
      e: email,
      next: safeNext(nextRaw),
    };
    const redirect = authorizationUrl(doc, {
      clientId: conn.clientId,
      redirectUri: this.redirectUri(),
      state: st.s,
      nonce: st.n,
      challenge: pkce.challenge,
      loginHint: email,
    });
    const state = jwt.sign(st, this.stateSecret, {
      expiresIn: STATE_TTL_SECONDS,
      algorithm: 'HS256',
    });
    return { redirect, state };
  }

  /**
   * Finishes the provider round trip: checks state, exchanges the code,
   * verifies the ID token and returns the matching active user of the company.
   */
  async finish(p: {
    code?: string;
    state?: string;
    error?: string;
    errorDescription?: string;
    cookie?: string;
  }): Promise<{ userId: string; next: string }> {
    if (p.error)
      throw new SsoLoginError(
        `The identity provider refused the sign-in: ${p.errorDescription || p.error}`,
      );
    let st: SsoState;
    try {
      st = jwt.verify(String(p.cookie ?? ''), this.stateSecret, {
        algorithms: ['HS256'],
      }) as unknown as SsoState;
    } catch {
      throw new SsoLoginError(
        'The sign-in took too long or was started in another browser. Please try again.',
      );
    }
    if (!p.state || p.state !== st.s)
      throw new SsoLoginError(
        'The sign-in response does not match this browser. Please try again.',
      );
    if (!p.code) throw new SsoLoginError('The identity provider sent no authorization code');
    const conn = await this.repo.findOne({ where: { companyId: st.c } });
    if (!conn?.enabled || !conn.issuer || !conn.clientId || !conn.clientSecretSealed) {
      throw new SsoLoginError('Single sign-on is no longer enabled for your company');
    }
    let email: string | null;
    try {
      const doc = await this.discovery(conn.issuer);
      const idToken = await exchangeCode(doc, {
        code: p.code,
        redirectUri: this.redirectUri(),
        clientId: conn.clientId,
        clientSecret: this.box.open(conn.clientSecretSealed),
        verifier: st.v,
      });
      const claims = await verifyIdToken(idToken, { doc, clientId: conn.clientId, nonce: st.n });
      email = emailFromClaims(claims);
    } catch (err) {
      if (err instanceof OidcError) throw new SsoLoginError(err.message);
      this.logger.error(`SSO sign-in failed: ${(err as Error).message}`);
      throw new SsoLoginError(
        'Single sign-on failed. Ask your administrator to check the SSO settings.',
      );
    }
    if (!email) throw new SsoLoginError('The identity provider did not confirm an email address');
    if (!conn.allowedDomains.includes(domainOf(email))) {
      throw new SsoLoginError(`${email} is not in a domain your company signs in with`);
    }
    const user = await this.users
      .createQueryBuilder('u')
      .where('LOWER(u.email) = :email', { email })
      .andWhere('u.companyId = :companyId', { companyId: conn.companyId })
      .getOne();
    if (!user)
      throw new SsoLoginError(
        `There is no account for ${email}. Ask your administrator to add you.`,
      );
    await this.repo.update({ id: conn.id }, { lastLoginAt: new Date() });
    return { userId: user.id, next: st.next };
  }
}
