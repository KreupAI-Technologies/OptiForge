import express from 'express';
import { AddressInfo } from 'net';
import { CustomThrottlerGuard } from '../../../../src/common/security/rate-limit.config';
import { parseTrustProxy } from '../../../../src/common/security/trust-proxy';

describe('parseTrustProxy', () => {
  it.each([
    [undefined, false],
    ['', false],
    ['false', false],
    ['0', false],
    ['1', 1],
    ['2', 2],
    ['loopback, 10.0.0.0/8', ['loopback', '10.0.0.0/8']],
  ])('%p -> %p', (raw, expected) => {
    expect(parseTrustProxy(raw)).toEqual(expected);
  });

  it('refuses "true", which would trust a spoofed header', () => {
    expect(() => parseTrustProxy('true')).toThrow(/spoof/);
  });
});

describe('rate limiter client IP', () => {
  const tracker = (req: any) =>
    (CustomThrottlerGuard.prototype as any).getTracker.call({}, req) as Promise<string>;

  /** A tiny app that answers with the tracker key for the request. */
  const appWith = (trust: string | undefined) => {
    const app = express();
    app.set('trust proxy', parseTrustProxy(trust));
    app.get('/', async (req, res) => {
      res.send(await tracker(req));
    });
    return app;
  };

  /** GET / on the app over a real socket, with the given headers. */
  const keyFor = async (app: express.Express, headers: Record<string, string>) => {
    const server = app.listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    try {
      const { port } = server.address() as AddressInfo;
      const res = await fetch(`http://127.0.0.1:${port}/`, { headers });
      return await res.text();
    } finally {
      server.close();
    }
  };

  it('ignores X-Forwarded-For when no proxy is trusted', async () => {
    const key = await keyFor(appWith(undefined), { 'X-Forwarded-For': '203.0.113.7' });
    expect(key).toBe('127.0.0.1');
  });

  it('ignores X-Real-IP', async () => {
    const key = await keyFor(appWith(undefined), { 'X-Real-IP': '203.0.113.7' });
    expect(key).toBe('127.0.0.1');
  });

  it('behind one proxy, takes the address that proxy saw, not one the client prepended', async () => {
    // Client sends "spoofed"; the proxy appends the real client address.
    const key = await keyFor(appWith('1'), {
      'X-Forwarded-For': '198.51.100.1, 203.0.113.7',
    });
    expect(key).toBe('203.0.113.7');
  });

  it('a client rotating the header still gets one key', async () => {
    const app = appWith(undefined);
    const keys = new Set<string>();
    for (const ip of ['1.1.1.1', '2.2.2.2', '3.3.3.3']) {
      keys.add(await keyFor(app, { 'X-Forwarded-For': ip }));
    }
    expect(keys.size).toBe(1);
  });
});
