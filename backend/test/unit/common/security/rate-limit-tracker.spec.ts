import { JwtService } from '@nestjs/jwt';
import { CustomThrottlerGuard } from '../../../../src/common/security/rate-limit.config';

describe('rate limit tracker', () => {
  const secret = 'rate-limit-test-secret';
  const before = process.env.JWT_SECRET;
  const jwt = new JwtService({ secret });
  const tracker = (req: any) =>
    (CustomThrottlerGuard.prototype as any).getTracker.call({}, { ip: '10.0.0.1', ...req });

  beforeAll(() => (process.env.JWT_SECRET = secret));
  afterAll(() => {
    if (before === undefined) {
      delete process.env.JWT_SECRET;
    } else {
      process.env.JWT_SECRET = before;
    }
  });

  it('counts two signed-in users behind one IP separately', async () => {
    const as = (sub: string) => tracker({ cookies: { access_token: jwt.sign({ sub }) } });
    expect(await as('u1')).toBe('user:u1');
    expect(await as('u2')).toBe('user:u2');
  });

  it('reads a bearer token too', async () => {
    const authorization = `Bearer ${jwt.sign({ sub: 'u1' })}`;
    expect(await tracker({ headers: { authorization } })).toBe('user:u1');
  });

  it.each([
    ['no token', {}],
    [
      'a forged token',
      { cookies: { access_token: new JwtService({ secret: 'x' }).sign({ sub: 'u1' }) } },
    ],
    ['a refresh token', { cookies: { access_token: jwt.sign({ sub: 'u1', type: 'refresh' }) } }],
  ])('falls back to the IP for %s', async (_, req) => {
    expect(await tracker(req)).toBe('10.0.0.1');
  });
});
