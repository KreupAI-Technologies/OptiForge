import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { DiscoveryService, Reflector } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { TenantContext } from '../tenancy/tenant-context';
import { COMPANY_SEEDER, CompanySeederOptions, SeedsCompany } from './company-seeder.decorator';

interface RegisteredSeeder extends CompanySeederOptions {
  name: string;
  instance: SeedsCompany;
}

export interface ProvisionResult {
  ran: string[];
  failed: Array<{ seeder: string; error: string }>;
}

/** SEED_DEMO_DATA=true (or a DEMO_MODE deployment) adds sample data to each company. */
export function demoDataEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env.SEED_DEMO_DATA !== undefined) {
    return env.SEED_DEMO_DATA === 'true';
  }
  return env.DEMO_MODE === 'true';
}

/**
 * Gives each company its own copy of the default data (GAP-32). Defaults used
 * to be seeded once with no company and shared by every tenant, so a chart of
 * accounts, whose rows carry running balances, was shared between companies.
 *
 * Runs every @CompanySeeder for a company inside that company's context, in
 * `order`: when a company is created, and for every active company at boot
 * (seeders are idempotent, so this only fills what is missing). SEED_ON_BOOT=false
 * skips the boot pass.
 */
@Injectable()
export class CompanyProvisioningService implements OnApplicationBootstrap {
  private readonly logger = new Logger(CompanyProvisioningService.name);
  private seeders?: RegisteredSeeder[];

  constructor(
    private readonly discovery: DiscoveryService,
    private readonly reflector: Reflector,
    private readonly dataSource: DataSource,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (process.env.SEED_ON_BOOT === 'false') {
      return;
    }
    const companies: Array<{ id: string }> = await this.dataSource.query(
      `SELECT id FROM core_companies WHERE "isActive" = true ORDER BY "createdAt"`,
    );
    for (const { id } of companies) {
      await this.provision(id);
    }
  }

  /** Creates whatever defaults the company is missing. Safe to call repeatedly. */
  async provision(companyId: string, demo = demoDataEnabled()): Promise<ProvisionResult> {
    const result: ProvisionResult = { ran: [], failed: [] };
    const seeders = this.registered().filter((s) => s.kind === 'reference' || demo);
    for (const seeder of seeders) {
      try {
        await TenantContext.run({ companyId, isSystemAdmin: false, username: 'system' }, () =>
          seeder.instance.seedCompany(),
        );
        result.ran.push(seeder.name);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        result.failed.push({ seeder: seeder.name, error: message });
        this.logger.error(`Seeding ${seeder.name} for company ${companyId} failed: ${message}`);
      }
    }
    this.logger.log(
      `Provisioned company ${companyId}: ${result.ran.length} seeders ran, ${result.failed.length} failed`,
    );
    return result;
  }

  /** Seeders found on providers, in run order. */
  registered(): RegisteredSeeder[] {
    if (!this.seeders) {
      const seen = new Set<unknown>();
      this.seeders = this.discovery
        .getProviders()
        .filter((w) => w.metatype && w.instance && !seen.has(w.instance))
        .map((w) => {
          seen.add(w.instance);
          const meta = this.reflector.get<CompanySeederOptions>(COMPANY_SEEDER, w.metatype as any);
          return meta ? { ...meta, name: (w.metatype as any).name, instance: w.instance } : null;
        })
        .filter((s): s is RegisteredSeeder => s !== null)
        .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    }
    return this.seeders;
  }
}
