import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntitySubscriberInterface, EventSubscriber } from 'typeorm';
import { TenantContext } from './tenant-context';

const COMPANIES_TABLE = 'core_companies';
const REFRESH_MS = 60_000;

/** Used only where no company is known: scripts, or a system admin who picked none. */
const NO_COMPANY = 'INR';

const known = new Map<string, string>();

/**
 * The base currency set on the Company master, for the given company or the one
 * the request acts for. Every amount without a currency of its own is in it, so
 * code must call this instead of naming a currency.
 */
export function companyCurrency(companyId?: string | null): string {
  const id = companyId ?? TenantContext.companyId();
  const currency = id ? known.get(id) : onlyCompany();
  return currency ?? NO_COMPANY;
}

/** On an install with a single company, work done outside a company is still in its currency. */
function onlyCompany(): string | undefined {
  return known.size === 1 ? [...known.values()][0] : undefined;
}

/** Remembers a company's base currency, so the next request already uses it. */
export function rememberCompanyCurrency(id?: string | null, currency?: string | null): void {
  if (id && currency) known.set(id, currency.trim().toUpperCase());
}

/** Picks up a company created or edited by this server at once. */
@EventSubscriber()
export class CompanyCurrencySubscriber implements EntitySubscriberInterface<any> {
  afterInsert(event: { entity?: any; metadata: { tableName: string } }): void {
    this.remember(event);
  }

  afterUpdate(event: { entity?: any; metadata: { tableName: string } }): void {
    this.remember(event);
  }

  private remember(event: { entity?: any; metadata: { tableName: string } }): void {
    if (event.metadata.tableName !== COMPANIES_TABLE) return;
    rememberCompanyCurrency(event.entity?.id, event.entity?.baseCurrency);
  }
}

/** Reads the companies' currencies at start, and once a minute for edits made by other servers. */
@Injectable()
export class CompanyCurrencyLoader implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(CompanyCurrencyLoader.name);
  private timer?: NodeJS.Timeout;

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async onModuleInit(): Promise<void> {
    await this.load();
    this.timer = setInterval(() => void this.load(), REFRESH_MS);
    this.timer.unref();
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  async load(): Promise<void> {
    try {
      const rows: Array<{ id: string; currency: string }> = await this.dataSource.query(
        `SELECT "id"::text AS "id", "baseCurrency" AS "currency" FROM "${COMPANIES_TABLE}"`,
      );
      rows.forEach((r) => rememberCompanyCurrency(r.id, r.currency));
    } catch (err) {
      this.logger.warn(`Company currencies not read: ${(err as Error).message}`);
    }
  }
}
