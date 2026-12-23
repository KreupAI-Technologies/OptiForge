/** @jest-environment node */
import { unstable_doesMiddlewareMatch } from 'next/experimental/testing/server';
import { NextRequest } from 'next/server';
import { config, middleware } from './middleware';

const HOST = 'https://app.example.com';
const rewriteOf = (path: string) =>
  middleware(new NextRequest(HOST + path)).headers.get('x-middleware-rewrite');

describe('middleware: page code with a percent-encoded route group', () => {
  it('maps the route group back and leaves the dynamic segment alone', () => {
    expect(
      rewriteOf('/_next/static/chunks/app/%28modules%29/procurement/grn/view/%5Bid%5D/page-1a.js'),
    ).toBe(`${HOST}/_next/static/chunks/app/(modules)/procurement/grn/view/%5Bid%5D/page-1a.js`);
  });

  it('runs for encoded route groups only, not for other static files', () => {
    const runs = (url: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url });
    expect(runs('/_next/static/chunks/app/%28modules%29/crm/leads/%5Bid%5D/page-1a.js')).toBe(true);
    expect(runs('/_next/static/chunks/app/(modules)/crm/leads/%5Bid%5D/page-1a.js')).toBe(false);
    expect(runs('/_next/static/chunks/4bd1b696-1a.js')).toBe(false);
  });

  it('still sends a visitor without a session to the login page', () => {
    const res = middleware(new NextRequest(`${HOST}/procurement/grn`));
    expect(res.headers.get('location')).toBe(`${HOST}/login?callbackUrl=%2Fprocurement%2Fgrn`);
  });
});
