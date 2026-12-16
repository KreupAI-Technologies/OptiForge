import { assertSecretsSafe, checkSecrets } from '../../src/common/config/secrets-check';

const strong = (seed: string) => `${seed}9f8e7d6c5b4a39281706f5e4d3c2b1a0aa11bb22`;
const goodProd = {
  NODE_ENV: 'production',
  JWT_SECRET: strong('a1'),
  JWT_REFRESH_SECRET: strong('b2'),
  MFA_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
  DATABASE_URL: 'postgres://app:Xk3%40vR9qL2mZp7@db.example.org:5432/erp',
  REDIS_URL: 'rediss://:Rk7pQ2xLm9@cache.example.org:6380/0',
  S3_BUCKET: 'erp-files',
  S3_ACCESS_KEY_ID: 'AKIA0000EXAMPLEKEY',
  S3_SECRET_ACCESS_KEY: 'k9Vq3XwT7rLmN2pB8sJdF4hG6zYcA1eU0oIiR5tW',
};

describe('startup secrets check', () => {
  it('accepts a well-configured production deployment', () => {
    expect(checkSecrets(goodProd)).toEqual({ errors: [], warnings: [] });
  });

  it('refuses production with a short, placeholder or missing secret', () => {
    const { errors } = checkSecrets({
      ...goodProd,
      JWT_SECRET: 'optiforge-dev-secret-change-in-production-32bytes!',
      JWT_REFRESH_SECRET: undefined,
      MFA_ENCRYPTION_KEY: 'abc',
    });
    expect(errors).toEqual([
      'JWT_SECRET looks like a placeholder value',
      'JWT_REFRESH_SECRET is not set',
      'MFA_ENCRYPTION_KEY must be 32 bytes (64 hex or 44 base64 characters)',
    ]);
  });

  it('refuses production without Redis, and warns on a Redis URL without a password', () => {
    expect(checkSecrets({ ...goodProd, REDIS_URL: undefined }).errors).toEqual([
      'REDIS_URL (or BULL_REDIS_HOST) is not set; background jobs need Redis',
    ]);
    expect(
      checkSecrets({ ...goodProd, REDIS_URL: undefined, BULL_REDIS_HOST: 'redis' }).errors,
    ).toEqual([]);
    expect(checkSecrets({ ...goodProd, REDIS_URL: 'redis://redis:6379/1' }).warnings).toEqual([
      'REDIS_URL has no password; use rediss:// with a password outside a private network',
    ]);
    // The demo may run without Redis.
    expect(
      checkSecrets({ ...goodProd, REDIS_URL: undefined, DEPLOYMENT_ENV: 'demo' }).errors,
    ).toEqual([]);
  });

  it('refuses the same secret for access and refresh tokens', () => {
    const { errors } = checkSecrets({ ...goodProd, JWT_REFRESH_SECRET: goodProd.JWT_SECRET });
    expect(errors).toContain('JWT_REFRESH_SECRET must differ from JWT_SECRET');
  });

  it('refuses default database passwords', () => {
    expect(
      checkSecrets({ ...goodProd, DATABASE_URL: 'postgres://postgres:postgres@db/erp' }).errors,
    ).toContain('the DATABASE_URL password is missing, short or a placeholder');
    const hostCfg = { ...goodProd, DATABASE_URL: undefined, DB_PASSWORD: 'your-database-password' };
    expect(checkSecrets(hostCfg).errors).toContain(
      'DB_PASSWORD is missing, short or a placeholder',
    );
  });

  it('accepts a base64 MFA key such as Render generates', () => {
    const key = Buffer.alloc(32, 7).toString('base64');
    expect(checkSecrets({ ...goodProd, MFA_ENCRYPTION_KEY: key }).errors).toEqual([]);
  });

  it('only warns on the demo, except for a weak JWT_SECRET', () => {
    const demo = {
      NODE_ENV: 'production',
      DEPLOYMENT_ENV: 'demo',
      JWT_SECRET: strong('c3'),
      DATABASE_URL: goodProd.DATABASE_URL,
    };
    const report = checkSecrets(demo);
    expect(report.errors).toEqual([]);
    expect(report.warnings.length).toBeGreaterThan(0);
    expect(checkSecrets({ ...demo, JWT_SECRET: 'short' }).errors).toEqual([
      'JWT_SECRET is shorter than 32 characters',
    ]);
  });

  it('only warns in development and test', () => {
    const report = checkSecrets({ NODE_ENV: 'test', JWT_SECRET: 'test-secret-key' });
    expect(report.errors).toEqual([]);
    expect(report.warnings[0]).toBe('JWT_SECRET is shorter than 32 characters');
  });

  it('throws with every problem listed, and logs warnings', () => {
    const warn = jest.fn();
    expect(() => assertSecretsSafe({ NODE_ENV: 'production' }, warn)).toThrow(
      /JWT_SECRET is not set[\s\S]*openssl rand/,
    );
    assertSecretsSafe({ NODE_ENV: 'development' }, warn);
    expect(warn).toHaveBeenCalledWith('[secrets] JWT_SECRET is not set');
  });
});
