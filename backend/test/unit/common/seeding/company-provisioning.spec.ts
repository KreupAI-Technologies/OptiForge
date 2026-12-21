import 'reflect-metadata';
import { Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  CompanyProvisioningService,
  CompanySeeder,
  demoDataEnabled,
} from '../../../../src/common/seeding';
import { TenantContext } from '../../../../src/common/tenancy/tenant-context';

const calls: string[] = [];

@CompanySeeder('reference', 20)
@Injectable()
class Accounts {
  async seedCompany() {
    calls.push(`accounts:${TenantContext.companyId()}`);
  }
}

@CompanySeeder('reference', 10)
@Injectable()
class Statuses {
  async seedCompany() {
    calls.push(`statuses:${TenantContext.companyId()}`);
  }
}

@CompanySeeder('demo', 50)
@Injectable()
class Employees {
  async seedCompany() {
    calls.push(`employees:${TenantContext.companyId()}`);
  }
}

@CompanySeeder('reference', 15)
@Injectable()
class Broken {
  async seedCompany() {
    throw new Error('boom');
  }
}

@Injectable()
class NotASeeder {}

function service(companies: Array<{ id: string }> = []) {
  const instances = [
    new Accounts(),
    new Statuses(),
    new Employees(),
    new Broken(),
    new NotASeeder(),
  ];
  const discovery = {
    getProviders: () => instances.map((instance) => ({ metatype: instance.constructor, instance })),
  };
  const ds = { query: jest.fn().mockResolvedValue(companies) };
  return { svc: new CompanyProvisioningService(discovery as any, new Reflector(), ds as any), ds };
}

describe('CompanyProvisioningService', () => {
  const env = { ...process.env };
  beforeEach(() => {
    calls.length = 0;
  });
  afterEach(() => {
    process.env = { ...env };
  });

  it('runs reference seeders in order inside the company context and keeps going past a failure', async () => {
    const { svc } = service();
    const result = await svc.provision('c1', false);
    expect(calls).toEqual(['statuses:c1', 'accounts:c1']);
    expect(result.ran).toEqual(['Statuses', 'Accounts']);
    expect(result.failed).toEqual([{ seeder: 'Broken', error: 'boom' }]);
  });

  it('adds demo data only when asked', async () => {
    const { svc } = service();
    await svc.provision('c1', true);
    expect(calls).toEqual(['statuses:c1', 'accounts:c1', 'employees:c1']);
  });

  it('provisions every active company at boot unless SEED_ON_BOOT=false', async () => {
    delete process.env.SEED_DEMO_DATA;
    delete process.env.DEMO_MODE;
    const { svc, ds } = service([{ id: 'a' }, { id: 'b' }]);
    await svc.onApplicationBootstrap();
    expect(calls).toEqual(['statuses:a', 'accounts:a', 'statuses:b', 'accounts:b']);

    calls.length = 0;
    process.env.SEED_ON_BOOT = 'false';
    ds.query.mockClear();
    await svc.onApplicationBootstrap();
    expect(ds.query).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it('turns demo data on for demo deployments, and SEED_DEMO_DATA wins', () => {
    expect(demoDataEnabled({})).toBe(false);
    expect(demoDataEnabled({ DEMO_MODE: 'true' })).toBe(true);
    expect(demoDataEnabled({ DEMO_MODE: 'true', SEED_DEMO_DATA: 'false' })).toBe(false);
    expect(demoDataEnabled({ SEED_DEMO_DATA: 'true' })).toBe(true);
  });
});

describe('boot-time seeding of business tables', () => {
  // Platform tables (roles, permissions, the first admin, system config) are
  // global and still seed once at boot. Everything else must be a
  // @CompanySeeder so its rows belong to a company.
  const PLATFORM = new Set([
    'permission-seeder.service.ts',
    'role-seeder.service.ts',
    'role-permission-seeder.service.ts',
    'admin-user-seeder.service.ts',
    'system-config-seeder.service.ts',
  ]);

  it('only platform seeders still seed from onModuleInit', () => {
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const root = path.join(__dirname, '../../../../src');
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (p.endsWith('.ts') && !PLATFORM.has(e.name)) {
          const src = fs.readFileSync(p, 'utf8');
          if (
            /onModuleInit|onApplicationBootstrap/.test(src) &&
            /\bseed/i.test(src) &&
            !/CompanySeeder\(|CompanyProvisioningService/.test(src)
          ) {
            offenders.push(path.relative(root, p));
          }
        }
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
  });
});
