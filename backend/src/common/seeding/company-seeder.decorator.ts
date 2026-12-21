import { SetMetadata } from '@nestjs/common';

/**
 * What a company seeder creates:
 * - `reference`: defaults every company starts with (chart of accounts, taxes,
 *   statuses, leave types...). Created when a company is set up.
 * - `demo`: sample business data (employees, customers, projects...). Created
 *   only where SEED_DEMO_DATA=true, never for a real client by default.
 */
export type CompanySeedKind = 'reference' | 'demo';

export interface CompanySeederOptions {
  kind: CompanySeedKind;
  /** Lower runs first; a seeder that reads another's rows needs a higher number. */
  order: number;
}

export const COMPANY_SEEDER = Symbol.for('optiforge.companySeeder');

/**
 * Marks a provider whose `seedCompany()` fills one company's defaults. It runs
 * inside that company's TenantContext, so rows are stamped with the company and
 * existence checks (count, findOne) only see that company's rows. Write it
 * idempotently: it runs again for every company on each boot.
 */
export const CompanySeeder = (kind: CompanySeedKind, order = 100): ClassDecorator =>
  SetMetadata(COMPANY_SEEDER, { kind, order } satisfies CompanySeederOptions);

export interface SeedsCompany {
  seedCompany(): Promise<void>;
}
