import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, LessThan, MoreThan, Repository } from 'typeorm';
import { CapturedError, setErrorSink } from '../../../common/errors/error-capture';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { ErrorGroup } from '../entities/error-group.entity';
import { ErrorOccurrence } from '../entities/error-occurrence.entity';
import { fingerprintOf, partsOf, topFrame, trimStack } from './error-grouping';
import { ServerTelemetryService } from './server-telemetry.service';

const OCCURRENCE_RETENTION_DAYS = 14;
/** At most this many occurrences are stored per minute per instance; the rest only count. */
const STORE_PER_MINUTE = 60;
export const ERROR_STATUSES = ['open', 'resolved', 'ignored'] as const;

export interface ErrorListFilters {
  status?: string;
  source?: string;
  q?: string;
  days?: number;
}

/**
 * Server errors grouped into issues: every HTTP 5xx and every background job
 * that gave up is fingerprinted, counted and kept with recent occurrences.
 * A resolved issue that happens again reopens as a regression.
 * Platform-wide, for system administrators.
 */
@Injectable()
export class ErrorTrackingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ErrorTrackingService.name);
  private windowStart = Date.now();
  private storedInWindow = 0;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    @InjectRepository(ErrorGroup) private readonly groups: Repository<ErrorGroup>,
    @InjectRepository(ErrorOccurrence) private readonly occurrences: Repository<ErrorOccurrence>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly telemetry: ServerTelemetryService,
  ) {}

  onModuleInit(): void {
    // Serialised so a burst doesn't open dozens of connections.
    setErrorSink((e) => {
      this.queue = this.queue.then(async () => {
        await this.record(e);
      });
    });
  }

  onModuleDestroy(): void {
    setErrorSink(null);
  }

  /** Records one captured error. Never throws. */
  async record(e: CapturedError): Promise<ErrorGroup | null> {
    try {
      return await TenantContext.outside(() => this.write(e));
    } catch (err) {
      this.logger.warn(`Could not record an error: ${(err as Error).message}`);
      return null;
    }
  }

  private async write(e: CapturedError): Promise<ErrorGroup> {
    const parts = partsOf(e.error);
    const fingerprint = fingerprintOf(e.source, e.route, parts);
    const at = e.at ?? new Date();
    const [row] = await this.dataSource.query(
      `INSERT INTO "it_error_groups"
         ("fingerprint","source","errorName","message","route","topFrame","sampleStack","occurrences","firstSeenAt","lastSeenAt","lastCorrelationId","status")
       VALUES ($1,$2,$3,$4,$5,$6,$7,1,$8,$8,$9,'open')
       ON CONFLICT ("fingerprint") DO UPDATE SET
         "occurrences" = "it_error_groups"."occurrences" + 1,
         "lastSeenAt" = GREATEST("it_error_groups"."lastSeenAt", EXCLUDED."lastSeenAt"),
         "lastCorrelationId" = COALESCE(EXCLUDED."lastCorrelationId", "it_error_groups"."lastCorrelationId"),
         "message" = EXCLUDED."message",
         "sampleStack" = COALESCE(EXCLUDED."sampleStack", "it_error_groups"."sampleStack"),
         "regressedAt" = CASE WHEN "it_error_groups"."status" = 'resolved' THEN EXCLUDED."lastSeenAt" ELSE "it_error_groups"."regressedAt" END,
         "status" = CASE WHEN "it_error_groups"."status" = 'resolved' THEN 'open' ELSE "it_error_groups"."status" END
       RETURNING *`,
      [
        fingerprint,
        e.source,
        parts.name.slice(0, 200),
        parts.message.slice(0, 4000) || '(no message)',
        e.route?.slice(0, 300) ?? null,
        topFrame(parts.stack),
        trimStack(parts.stack),
        at,
        e.correlationId?.slice(0, 100) ?? null,
      ],
    );
    if (this.mayStore()) {
      await this.occurrences.insert({
        groupId: row.id,
        at,
        method: e.method?.slice(0, 10) ?? null,
        path: e.path?.slice(0, 500) ?? null,
        status: e.status ?? null,
        correlationId: e.correlationId?.slice(0, 100) ?? null,
        companyId: e.companyId ?? null,
        userId: e.userId ?? null,
        instanceId: this.telemetry.instanceId,
      });
    }
    if (Math.random() < 0.02) {
      await this.occurrences.delete({
        at: LessThan(new Date(Date.now() - OCCURRENCE_RETENTION_DAYS * 86_400_000)),
      });
    }
    return row as ErrorGroup;
  }

  private mayStore(): boolean {
    const now = Date.now();
    if (now - this.windowStart >= 60_000) {
      this.windowStart = now;
      this.storedInWindow = 0;
    }
    return this.storedInWindow++ < STORE_PER_MINUTE;
  }

  private assertSystemAdmin(): void {
    if (!TenantContext.current()?.isSystemAdmin) {
      throw new ForbiddenException('Error tracking is for system administrators');
    }
  }

  async list(filters: ErrorListFilters = {}) {
    this.assertSystemAdmin();
    const days = Math.min(Math.max(Number(filters.days) || 7, 1), 90);
    return TenantContext.outside(async () => {
      const qb = this.groups
        .createQueryBuilder('g')
        .where('g.lastSeenAt > :since', { since: new Date(Date.now() - days * 86_400_000) })
        .orderBy('g.lastSeenAt', 'DESC')
        .take(300);
      if (filters.status && filters.status !== 'all')
        qb.andWhere('g.status = :status', { status: filters.status });
      if (filters.source && filters.source !== 'all')
        qb.andWhere('g.source = :source', { source: filters.source });
      if (filters.q?.trim()) {
        qb.andWhere('(g.message ILIKE :q OR g.route ILIKE :q OR g.errorName ILIKE :q)', {
          q: `%${filters.q.trim().replace(/[%_\\]/g, '\\$&')}%`,
        });
      }
      const groups = await qb.getMany();
      const ids = groups.map((g) => g.id);
      const recent: Array<{ groupId: string; last24h: string; companies: string; users: string }> =
        ids.length
          ? await this.occurrences
              .createQueryBuilder('o')
              .select('o.groupId', 'groupId')
              .addSelect(`COUNT(*) FILTER (WHERE o.at > now() - interval '24 hours')`, 'last24h')
              .addSelect('COUNT(DISTINCT o.companyId)', 'companies')
              .addSelect('COUNT(DISTINCT o.userId)', 'users')
              .where('o.groupId IN (:...ids)', { ids })
              .groupBy('o.groupId')
              .getRawMany()
          : [];
      return groups.map((g) => {
        const r = recent.find((x) => x.groupId === g.id);
        const { sampleStack, ...rest } = g;
        return {
          ...rest,
          last24h: Number(r?.last24h ?? 0),
          companiesAffected: Number(r?.companies ?? 0),
          usersAffected: Number(r?.users ?? 0),
        };
      });
    });
  }

  async stats() {
    this.assertSystemAdmin();
    return TenantContext.outside(async () => {
      const [row] = await this.groups
        .createQueryBuilder('g')
        .select(`COUNT(*) FILTER (WHERE g.status = 'open')`, 'open')
        .addSelect(
          `COUNT(*) FILTER (WHERE g.status = 'open' AND g.regressedAt IS NOT NULL)`,
          'regressed',
        )
        .addSelect(`COUNT(*) FILTER (WHERE g.firstSeenAt > now() - interval '24 hours')`, 'new24h')
        .getRawMany();
      const occurrences24h = await this.occurrences.count({
        where: { at: MoreThan(new Date(Date.now() - 86_400_000)) },
      });
      return {
        open: Number(row?.open ?? 0),
        regressed: Number(row?.regressed ?? 0),
        new24h: Number(row?.new24h ?? 0),
        occurrences24h,
      };
    });
  }

  async get(id: string) {
    this.assertSystemAdmin();
    return TenantContext.outside(async () => {
      const group = await this.groups.findOne({ where: { id } });
      if (!group) throw new NotFoundException('No such error');
      const recent = await this.occurrences.find({
        where: { groupId: id },
        order: { at: 'DESC' },
        take: 50,
      });
      return { ...group, recent };
    });
  }

  async setStatus(
    id: string,
    input: { status?: string; note?: string },
    user: { username?: string; id?: string } = {},
  ) {
    this.assertSystemAdmin();
    const status = String(input?.status ?? '');
    if (!ERROR_STATUSES.includes(status as (typeof ERROR_STATUSES)[number])) {
      throw new BadRequestException(`Status must be one of ${ERROR_STATUSES.join(', ')}`);
    }
    return TenantContext.outside(async () => {
      const group = await this.groups.findOne({ where: { id } });
      if (!group) throw new NotFoundException('No such error');
      group.status = status;
      if (status === 'open') {
        group.resolvedAt = null;
        group.resolvedBy = null;
      } else {
        group.resolvedAt = new Date();
        group.resolvedBy = user.username || user.id || null;
        group.regressedAt = null;
      }
      if (input.note?.trim()) group.note = input.note.trim().slice(0, 2000);
      return this.groups.save(group);
    });
  }
}
