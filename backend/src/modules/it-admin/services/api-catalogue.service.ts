import { Injectable, OnApplicationBootstrap, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryService, MetadataScanner } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../../../common/decorators/public.decorator';
import { PERMISSIONS_KEY } from '../../../common/decorators/permissions.decorator';
import { DECORATORS } from '@nestjs/swagger/dist/constants';
import { routeStats } from '../../../common/metrics/metrics';
import {
  accessOf,
  CatalogueRoute,
  joinRoute,
  RouteDef,
  sortRoutes,
  withUsage,
} from './api-catalogue';

const API_OPERATION = DECORATORS.API_OPERATION;
const API_TAGS = DECORATORS.API_TAGS;

/** Every HTTP route this server serves, read from the controllers once at boot. */
@Injectable()
export class ApiCatalogueService implements OnApplicationBootstrap {
  private routes: RouteDef[] = [];

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
  ) {}

  onApplicationBootstrap(): void {
    const prefix = process.env.API_PREFIX || 'api/v1';
    const out: RouteDef[] = [];
    for (const wrapper of this.discovery.getControllers()) {
      const type = wrapper.metatype as (new (...args: unknown[]) => unknown) | undefined;
      const instance = wrapper.instance as Record<string, unknown> | undefined;
      if (!type || !instance) continue;
      const base = Reflect.getMetadata(PATH_METADATA, type);
      const tags: string[] | undefined = Reflect.getMetadata(API_TAGS, type);
      const classPublic = Reflect.getMetadata(IS_PUBLIC_KEY, type) === true;
      const classPerms: string[] | undefined = Reflect.getMetadata(PERMISSIONS_KEY, type);
      const proto = Object.getPrototypeOf(instance);
      for (const name of this.scanner.getAllMethodNames(proto)) {
        const handler = proto[name];
        const sub = Reflect.getMetadata(PATH_METADATA, handler);
        if (sub === undefined) continue;
        const verb =
          RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod] ?? 'GET';
        const methods = verb === 'ALL' ? ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] : [verb];
        const subs = Array.isArray(sub) ? sub : [sub];
        const isPublic = Reflect.getMetadata(IS_PUBLIC_KEY, handler) === true || classPublic;
        const perms: string[] | undefined =
          Reflect.getMetadata(PERMISSIONS_KEY, handler) ?? classPerms;
        const op: { summary?: string } | undefined = Reflect.getMetadata(API_OPERATION, handler);
        for (const s of subs) {
          const local = joinRoute(base, s);
          for (const m of methods) {
            out.push({
              method: m,
              path: `/${joinRoute(prefix, local)}`,
              tag: tags?.[0] ?? (joinRoute(base).split('/')[0] || 'root'),
              summary: op?.summary ?? null,
              access: accessOf(m, local, isPublic, perms),
            });
          }
        }
      }
    }
    this.routes = sortRoutes(out);
  }

  async catalogue(): Promise<{
    total: number;
    routes: CatalogueRoute[];
    usageSince: string;
    swaggerAvailable: boolean;
  }> {
    const stats = await routeStats(Number.MAX_SAFE_INTEGER);
    return {
      total: this.routes.length,
      routes: withUsage(this.routes, stats),
      usageSince: new Date(Date.now() - process.uptime() * 1000).toISOString(),
      // main.ts mounts Swagger UI only outside production.
      swaggerAvailable: process.env.NODE_ENV !== 'production',
    };
  }
}
