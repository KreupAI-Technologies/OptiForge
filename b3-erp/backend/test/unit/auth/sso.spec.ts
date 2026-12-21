import { generateKeyPairSync } from 'crypto';
import * as jwt from 'jsonwebtoken';
import { SsoLoginError, SsoService, safeNext } from '../../../src/modules/auth/sso/sso.service';
import { emailFromClaims } from '../../../src/modules/auth/sso/oidc';
import { TenantContext } from '../../../src/common/tenancy/tenant-context';

// idp.example.com does not resolve in the test sandbox; the guard itself has its own tests.
jest.mock('../../../src/common/net/outbound-host', () => ({
  resolveOutboundHost: jest.fn(async () => '93.184.216.34'),
}));

const ISSUER = 'https://idp.example.com';
const CLIENT = 'client-123';
const COMPANY = 'company-a';
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1', use: 'sig', alg: 'RS256' };

let idTokenClaims: Record<string, unknown> = {};
let lastTokenRequest: { headers: any; body: string } | null = null;

function fakeFetch(url: any, init?: any) {
  const u = String(url);
  const json = (body: unknown, status = 200) =>
    Promise.resolve({
      ok: status < 400,
      status,
      text: () => Promise.resolve(JSON.stringify(body)),
    } as any);
  if (u === `${ISSUER}/.well-known/openid-configuration`) {
    return json({
      issuer: ISSUER,
      authorization_endpoint: `${ISSUER}/authorize`,
      token_endpoint: `${ISSUER}/token`,
      jwks_uri: `${ISSUER}/jwks`,
    });
  }
  if (u === `${ISSUER}/jwks`) return json({ keys: [jwk] });
  if (u === `${ISSUER}/token`) {
    lastTokenRequest = { headers: init.headers, body: init.body };
    const token = jwt.sign({ iss: ISSUER, aud: CLIENT, sub: 'u-1', ...idTokenClaims }, privateKey, {
      algorithm: 'RS256',
      keyid: 'k1',
      expiresIn: 300,
    });
    return json({ id_token: token, access_token: 'x' });
  }
  return json({ error: 'not_found' }, 404);
}

function repos(conn: any, user: any) {
  const rows = conn ? [conn] : [];
  const repo = {
    rows,
    findOne: jest.fn(
      async ({ where }) => rows.find((r) => r.companyId === where.companyId) ?? null,
    ),
    find: jest.fn(async () => rows.filter((r) => r.enabled)),
    create: (v: any) => ({ ...v }),
    save: jest.fn(async (v: any) => {
      if (!rows.includes(v)) rows.push(v);
      return v;
    }),
    update: jest.fn(async () => undefined),
    createQueryBuilder: () => {
      let domain = '';
      const qb: any = {
        where: () => qb,
        andWhere: (_: string, p: any) => {
          domain = p.domain;
          return qb;
        },
        getOne: async () =>
          rows.find((r) => r.enabled && r.allowedDomains.includes(domain)) ?? null,
      };
      return qb;
    },
  };
  const users = {
    createQueryBuilder: () => {
      const params: any = {};
      const qb: any = {
        where: (_: string, p: any) => {
          Object.assign(params, p);
          return qb;
        },
        andWhere: (_: string, p: any) => {
          Object.assign(params, p);
          return qb;
        },
        getOne: async () =>
          user && user.email === params.email && user.companyId === params.companyId ? user : null,
      };
      return qb;
    },
  };
  return { repo, users };
}

const config = {
  get: (k: string) =>
    (({ JWT_SECRET: 'j'.repeat(40), FRONTEND_URL: 'https://app.test' }) as any)[k],
};

async function makeService(overrides: Partial<any> = {}) {
  const { repo, users } = repos(null, { id: 'user-1', email: 'ana@acme.com', companyId: COMPANY });
  const svc = new SsoService(repo as any, users as any, config as any);
  await TenantContext.run(
    { companyId: COMPANY, userId: 'admin', username: 'admin', isSystemAdmin: false },
    () =>
      svc.saveSettings({
        enabled: true,
        provider: 'okta',
        issuer: ISSUER,
        clientId: CLIENT,
        clientSecret: 's3cret',
        allowedDomains: ['acme.com'],
        ...overrides,
      }),
  );
  return { svc, repo };
}

function paramsOf(url: string) {
  return new URL(url).searchParams;
}

describe('OIDC single sign-on', () => {
  const realFetch = global.fetch;
  beforeAll(() => {
    (global as any).fetch = jest.fn(fakeFetch);
  });
  afterAll(() => {
    (global as any).fetch = realFetch;
  });

  it('signs in the matching user after a verified round trip', async () => {
    const { svc, repo } = await makeService();
    expect(repo.rows[0].clientSecretSealed).toMatch(/^v1:/);
    const { redirect, state } = await svc.start('Ana@Acme.com', '/sales/orders');
    const p = paramsOf(redirect);
    expect(redirect.startsWith(`${ISSUER}/authorize?`)).toBe(true);
    expect(p.get('redirect_uri')).toBe('https://app.test/api/v1/auth/sso/callback');
    expect(p.get('code_challenge_method')).toBe('S256');
    idTokenClaims = { nonce: p.get('nonce'), email: 'ana@acme.com', email_verified: true };
    const done = await svc.finish({ code: 'abc', state: p.get('state')!, cookie: state });
    expect(done).toEqual({ userId: 'user-1', next: '/sales/orders' });
    expect(lastTokenRequest!.headers.authorization).toMatch(/^Basic /);
    expect(lastTokenRequest!.body).toContain('code_verifier=');
  });

  it('refuses a wrong nonce, a forged state, another domain and unknown users', async () => {
    const { svc } = await makeService();
    const start = async () => {
      const r = await svc.start('ana@acme.com');
      return { ...r, p: paramsOf(r.redirect) };
    };
    let s = await start();
    idTokenClaims = { nonce: 'other', email: 'ana@acme.com' };
    await expect(
      svc.finish({ code: 'c', state: s.p.get('state')!, cookie: s.state }),
    ).rejects.toThrow(/does not belong/);

    s = await start();
    await expect(svc.finish({ code: 'c', state: 'forged', cookie: s.state })).rejects.toThrow(
      /does not match/,
    );

    s = await start();
    idTokenClaims = { nonce: s.p.get('nonce'), email: 'eve@evil.com' };
    await expect(
      svc.finish({ code: 'c', state: s.p.get('state')!, cookie: s.state }),
    ).rejects.toThrow(/not in a domain/);

    s = await start();
    idTokenClaims = { nonce: s.p.get('nonce'), email: 'bob@acme.com' };
    await expect(
      svc.finish({ code: 'c', state: s.p.get('state')!, cookie: s.state }),
    ).rejects.toThrow(/no account for bob@acme.com/);

    s = await start();
    idTokenClaims = { nonce: s.p.get('nonce'), email: 'ana@acme.com', aud: 'someone-else' };
    await expect(
      svc.finish({ code: 'c', state: s.p.get('state')!, cookie: s.state }),
    ).rejects.toBeInstanceOf(SsoLoginError);

    await expect(svc.start('ana@nowhere.org')).rejects.toThrow(/not set up/);
  });

  it('requireSso blocks password sign-in for the company, not for system admins', async () => {
    const { svc } = await makeService({ requireSso: true });
    await expect(
      svc.assertPasswordLoginAllowed({ email: 'ana@acme.com', companyId: COMPANY }),
    ).rejects.toThrow(/single sign-on/);
    await expect(
      svc.assertPasswordLoginAllowed({
        email: 'ana@acme.com',
        companyId: COMPANY,
        isSystemAdmin: true,
      }),
    ).resolves.toBeUndefined();
    await expect(
      svc.assertPasswordLoginAllowed({ email: 'x@other.com', companyId: COMPANY }),
    ).resolves.toBeUndefined();
  });

  it('cannot be turned on without credentials and domains', async () => {
    await expect(makeService({ allowedDomains: [] })).rejects.toThrow(/at least one email domain/);
  });

  it('keeps redirects inside the app and reads emails from claims', () => {
    expect(safeNext('//evil.com')).toBe('/dashboard');
    expect(safeNext('https://evil.com')).toBe('/dashboard');
    expect(safeNext('/finance')).toBe('/finance');
    expect(emailFromClaims({ email: 'A@B.co', email_verified: false } as any)).toBeNull();
    expect(emailFromClaims({ preferred_username: 'Ana@Acme.com' } as any)).toBe('ana@acme.com');
  });
});
