import {
  accessOf,
  joinRoute,
  sortRoutes,
  withUsage,
} from '../../../src/modules/it-admin/services/api-catalogue';

describe('API catalogue rules', () => {
  it('joins controller and handler paths like the router', () => {
    expect(joinRoute('api/v1', '/finance/invoices/', ':id')).toBe('api/v1/finance/invoices/:id');
    expect(joinRoute(['a', 'b'], '')).toBe('a');
    expect(joinRoute(undefined, 'x')).toBe('x');
  });

  it('decides access in the guard order', () => {
    expect(accessOf('POST', 'auth/login', true, undefined)).toEqual({ kind: 'public' });
    expect(accessOf('GET', 'finance/invoices', false, ['FINANCE_APPROVE'])).toEqual({
      kind: 'permission',
      codes: ['FINANCE_APPROVE'],
    });
    expect(accessOf('DELETE', 'finance/invoices/:id', false, undefined)).toEqual({
      kind: 'permission',
      codes: ['FINANCE_DELETE'],
    });
    expect(accessOf('GET', 'no-such-area/x', false, undefined)).toEqual({ kind: 'system_admin' });
  });

  it('adds this instance usage by method and route, zero when unused', () => {
    const routes = [
      {
        method: 'GET',
        path: '/api/v1/x/:id',
        tag: 'X',
        summary: null,
        access: { kind: 'signed_in' as const },
      },
      {
        method: 'POST',
        path: '/api/v1/x',
        tag: 'X',
        summary: null,
        access: { kind: 'signed_in' as const },
      },
    ];
    const out = withUsage(routes, [
      { method: 'GET', route: '/api/v1/x/:id', requests: 4, errors5xx: 1, avgMs: 12.5 },
    ]);
    expect(out[0]).toMatchObject({ requests: 4, errors5xx: 1, avgMs: 12.5 });
    expect(out[1]).toMatchObject({ requests: 0, errors5xx: 0, avgMs: null });
  });

  it('sorts by tag and path and drops duplicate method + path', () => {
    const r = (tag: string, path: string, method = 'GET') => ({
      method,
      path,
      tag,
      summary: null,
      access: { kind: 'public' as const },
    });
    const out = sortRoutes([r('B', '/b'), r('A', '/z'), r('A', '/a'), r('A', '/a')]);
    expect(out.map((x) => `${x.tag}${x.path}`)).toEqual(['A/a', 'A/z', 'B/b']);
  });
});
