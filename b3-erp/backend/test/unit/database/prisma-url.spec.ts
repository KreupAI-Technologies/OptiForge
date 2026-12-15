import { prismaDatabaseUrl } from '../../../src/database/prisma-url';

const params = (u: string) => Object.fromEntries(new URL(u).searchParams);

describe('prismaDatabaseUrl', () => {
  it('builds the URL from the DB_* variables, TLS off by default', () => {
    const u = prismaDatabaseUrl({
      DB_HOST: 'db.internal',
      DB_PORT: '6543',
      DB_USERNAME: 'erp',
      DB_PASSWORD: 'p@ss/word',
      DB_DATABASE: 'erp_prod',
    });
    const url = new URL(u);
    expect(url.hostname).toBe('db.internal');
    expect(url.port).toBe('6543');
    expect(decodeURIComponent(url.password)).toBe('p@ss/word');
    expect(url.pathname).toBe('/erp_prod');
    expect(params(u)).toEqual({ sslmode: 'disable' });
  });

  it('verifies certificates when TLS is on, with an optional CA file', () => {
    const u = prismaDatabaseUrl({
      DB_HOST: 'x.rds.amazonaws.com',
      DB_SSL: 'true',
      DB_SSL_CA_FILE: '/etc/ssl/rds.pem',
    });
    expect(params(u)).toEqual({
      sslmode: 'require',
      sslcert: '/etc/ssl/rds.pem',
      sslaccept: 'strict',
    });
  });

  it('uses DATABASE_URL as given, TLS on unless DB_SSL=false', () => {
    expect(
      params(prismaDatabaseUrl({ DATABASE_URL: 'postgres://u:p@h/d?sslmode=verify-full' })),
    ).toEqual({
      sslmode: 'verify-full',
      sslaccept: 'strict',
    });
    expect(
      params(prismaDatabaseUrl({ DATABASE_URL: 'postgres://u:p@h/d', DB_SSL: 'false' })),
    ).toEqual({
      sslmode: 'disable',
    });
  });

  it('skips verification only when asked', () => {
    const u = prismaDatabaseUrl({
      DATABASE_URL: 'postgres://u:p@h/d',
      DB_SSL_REJECT_UNAUTHORIZED: 'false',
    });
    expect(params(u).sslaccept).toBe('accept_invalid_certs');
  });
});
