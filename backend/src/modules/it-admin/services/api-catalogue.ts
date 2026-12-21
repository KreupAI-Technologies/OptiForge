import { AUTHENTICATED, requiredPermission } from '../../../common/access/access-policy';

/**
 * The API as this server really serves it: one row per route handler,
 * read from the controllers at boot. Pure helpers exported for tests.
 */

export type RouteAccess =
  | { kind: 'public' }
  | { kind: 'signed_in' }
  | { kind: 'permission'; codes: string[] }
  | { kind: 'system_admin' };

export interface RouteDef {
  method: string;
  /** Full path as called, e.g. /api/v1/finance/invoices/:id */
  path: string;
  tag: string;
  summary: string | null;
  access: RouteAccess;
}

export interface RouteUsage {
  requests: number;
  errors5xx: number;
  avgMs: number | null;
}

export type CatalogueRoute = RouteDef & RouteUsage;

/** Joins path parts, dropping empty and duplicate slashes; arrays use their first entry like Nest's guard does. */
export function joinRoute(...parts: unknown[]): string {
  const segs = parts
    .map((p) => (Array.isArray(p) ? p[0] : p))
    .filter((p): p is string => typeof p === 'string')
    .flatMap((p) => p.split('/'))
    .filter(Boolean);
  return segs.join('/');
}

/** Same decision order as AccessGuard: @Public, explicit @RequirePermissions, then the route policy. */
export function accessOf(
  method: string,
  pathWithoutPrefix: string,
  isPublic: boolean,
  explicit: string[] | undefined,
): RouteAccess {
  if (isPublic) return { kind: 'public' };
  const required = explicit?.length ? explicit : [requiredPermission(method, pathWithoutPrefix)];
  if (required.some((c) => c === null)) return { kind: 'system_admin' };
  const codes = (required as string[]).filter((c) => c !== AUTHENTICATED);
  return codes.length ? { kind: 'permission', codes } : { kind: 'signed_in' };
}

export function routeKey(method: string, path: string): string {
  return `${method.toUpperCase()} /${joinRoute(path)}`;
}

/** Adds this instance's request figures to each route; untouched routes get zeros. */
export function withUsage(
  routes: RouteDef[],
  stats: Array<{
    method: string;
    route: string;
    requests: number;
    errors5xx: number;
    avgMs: number;
  }>,
): CatalogueRoute[] {
  const byKey = new Map(stats.map((s) => [routeKey(s.method, s.route), s]));
  return routes.map((r) => {
    const s = byKey.get(routeKey(r.method, r.path));
    return {
      ...r,
      requests: s?.requests ?? 0,
      errors5xx: s?.errors5xx ?? 0,
      avgMs: s ? s.avgMs : null,
    };
  });
}

/** Sorted by tag, then path, then method, with duplicates (same method + path) dropped. */
export function sortRoutes<T extends RouteDef>(routes: T[]): T[] {
  const seen = new Set<string>();
  return [...routes]
    .sort(
      (a, b) =>
        a.tag.localeCompare(b.tag) ||
        a.path.localeCompare(b.path) ||
        a.method.localeCompare(b.method),
    )
    .filter((r) => {
      const k = routeKey(r.method, r.path);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}
