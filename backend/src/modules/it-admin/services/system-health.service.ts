import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, MoreThan, Repository } from 'typeorm';
import { JobsService } from '../../../common/jobs/jobs.service';
import { configuredRedis, pingRedis } from '../../../common/jobs/redis-config';
import { routeStats } from '../../../common/metrics/metrics';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { LedgerOutboxEntry, LedgerOutboxStatus } from '../../finance/posting/ledger-outbox.entity';
import {
  StockMovementOutboxEntry,
  StockMovementOutboxStatus,
} from '../../inventory/outbox/stock-movement-outbox.entity';
import { EmailLog } from '../entities/email-log.entity';
import { ServerInstance } from '../entities/server-instance.entity';
import { ServerSample } from '../entities/server-sample.entity';
import { ServerTelemetryService } from './server-telemetry.service';
import {
  HealthStatus,
  SeriesPoint,
  THRESHOLDS,
  bucketMinutes,
  errorRatePct,
  formatUptime,
  isOnline,
  statusOf,
  toSeries,
  worstOf,
} from './system-health';

export interface HealthCheck {
  key: string;
  name: string;
  category: 'Application' | 'Database' | 'Cache & jobs' | 'Integrations';
  status: HealthStatus;
  value: string;
  detail: string;
}

export interface InstanceView {
  instanceId: string;
  hostname: string;
  pid: number;
  appVersion: string | null;
  nodeVersion: string;
  cpuCount: number;
  online: boolean;
  status: HealthStatus;
  uptime: string;
  startedAt: string;
  lastSeenAt: string;
  latest: Record<string, number | null> | null;
  current: boolean;
}

/**
 * The platform's own health (system administrators only): live checks of
 * the database, Redis, job queues, posting outboxes and outgoing mail, plus
 * the backend instances' telemetry.
 */
@Injectable()
export class SystemHealthService {
  constructor(
    @InjectRepository(ServerInstance) private readonly instances: Repository<ServerInstance>,
    @InjectRepository(ServerSample) private readonly samples: Repository<ServerSample>,
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly telemetry: ServerTelemetryService,
    private readonly jobs: JobsService,
  ) {}

  private assertSystemAdmin(): void {
    if (!TenantContext.current()?.isSystemAdmin) {
      throw new ForbiddenException('System health is for system administrators');
    }
  }

  async listInstances(): Promise<InstanceView[]> {
    this.assertSystemAdmin();
    const rows = await this.instances.find({
      where: { lastSeenAt: MoreThan(new Date(Date.now() - 86_400_000)) },
      order: { lastSeenAt: 'DESC' },
    });
    const interval = this.telemetry.intervalMs || 60_000;
    return rows.map((r) => {
      const online = isOnline(r.lastSeenAt, interval);
      const l = r.latest ?? {};
      const status = online
        ? worstOf(
            [
              statusOf(l.cpuPct, THRESHOLDS.cpuPct),
              statusOf(l.memPct, THRESHOLDS.memPct),
              statusOf(l.diskPct, THRESHOLDS.diskPct),
              statusOf(l.eventLoopLagMs, THRESHOLDS.eventLoopLagMs),
            ].filter((s) => s !== 'unknown'),
          )
        : 'critical';
      return {
        instanceId: r.instanceId,
        hostname: r.hostname,
        pid: r.pid,
        appVersion: r.appVersion,
        nodeVersion: r.nodeVersion,
        cpuCount: r.cpuCount,
        online,
        status,
        uptime: online
          ? formatUptime((Date.now() - new Date(r.startedAt).getTime()) / 1000)
          : 'offline',
        startedAt: new Date(r.startedAt).toISOString(),
        lastSeenAt: new Date(r.lastSeenAt).toISOString(),
        latest: r.latest,
        current: r.instanceId === this.telemetry.instanceId,
      };
    });
  }

  async health(): Promise<{
    status: HealthStatus;
    checkedAt: string;
    checks: HealthCheck[];
    instances: InstanceView[];
  }> {
    this.assertSystemAdmin();
    const instances = await this.listInstances();
    // The queue summary checks the caller itself; the rest reads all companies.
    const jobs = await this.jobsCheck();
    const checks = await TenantContext.outside(async () => [
      this.instancesCheck(instances),
      await this.databaseCheck(),
      await this.connectionsCheck(),
      await this.redisCheck(),
      jobs,
      await this.outboxCheck(
        'ledger',
        'Ledger posting outbox',
        this.dataSource.getRepository(LedgerOutboxEntry),
        LedgerOutboxStatus.PENDING,
        LedgerOutboxStatus.FAILED,
      ),
      await this.outboxCheck(
        'stock',
        'Stock movement outbox',
        this.dataSource.getRepository(StockMovementOutboxEntry),
        StockMovementOutboxStatus.PENDING,
        StockMovementOutboxStatus.FAILED,
      ),
      await this.emailCheck(),
      this.storageCheck(),
    ]);
    return {
      status: worstOf(checks.map((c) => c.status).filter((s) => s !== 'unknown')),
      checkedAt: new Date().toISOString(),
      checks,
      instances,
    };
  }

  async performance(hours = 24): Promise<{
    hours: number;
    bucketMinutes: number;
    series: SeriesPoint[];
    totals: {
      requests: number;
      errors5xx: number;
      errorRatePct: number | null;
      p95Ms: number | null;
    };
    routes: Awaited<ReturnType<typeof routeStats>>;
  }> {
    this.assertSystemAdmin();
    const h = Math.min(Math.max(Number(hours) || 24, 1), 24 * 7);
    const since = new Date(Date.now() - h * 3_600_000);
    const rows = await this.samples.find({
      where: { at: MoreThan(since) },
      order: { at: 'ASC' },
      take: 50_000,
    });
    const bucket = bucketMinutes(h);
    const series = toSeries(rows, bucket);
    const requests = rows.reduce((a, r) => a + r.requests, 0);
    const errors = rows.reduce((a, r) => a + r.errors5xx, 0);
    const p95s = rows.map((r) => r.p95Ms).filter((x): x is number => x != null);
    return {
      hours: h,
      bucketMinutes: bucket,
      series,
      totals: {
        requests,
        errors5xx: errors,
        errorRatePct: errorRatePct(requests, errors),
        p95Ms: p95s.length ? Math.max(...p95s) : null,
      },
      routes: await routeStats(15),
    };
  }

  private instancesCheck(instances: InstanceView[]): HealthCheck {
    const online = instances.filter((i) => i.online);
    const offline = instances.length - online.length;
    return {
      key: 'instances',
      name: 'Backend instances',
      category: 'Application',
      status: !this.telemetry.intervalMs
        ? 'unknown'
        : online.length === 0
          ? 'critical'
          : worstOf(online.map((i) => i.status)),
      value: `${online.length} online`,
      detail: !this.telemetry.intervalMs
        ? 'Telemetry is off on this instance (SERVER_TELEMETRY_INTERVAL_MS=0).'
        : offline
          ? `${offline} stopped reporting in the last 24 hours (restarted or scaled down).`
          : 'All instances report in.',
    };
  }

  private async databaseCheck(): Promise<HealthCheck> {
    const ms = await this.telemetry.dbLatencyMs();
    let size = '';
    try {
      const [row] = await this.dataSource.query(
        `SELECT pg_size_pretty(pg_database_size(current_database())) AS size`,
      );
      size = row?.size ? `, database size ${row.size}` : '';
    } catch {
      size = '';
    }
    return {
      key: 'database',
      name: 'Database',
      category: 'Database',
      status: ms == null ? 'critical' : statusOf(ms, THRESHOLDS.dbLatencyMs),
      value: ms == null ? 'unreachable' : `${ms} ms`,
      detail: ms == null ? 'SELECT 1 failed.' : `Round trip for SELECT 1${size}.`,
    };
  }

  private async connectionsCheck(): Promise<HealthCheck> {
    try {
      const [row] = await this.dataSource.query(
        `SELECT (SELECT count(*) FROM pg_stat_activity WHERE datname = current_database())::int AS used,
                current_setting('max_connections')::int AS max`,
      );
      const pct = row?.max ? Math.round((row.used / row.max) * 1000) / 10 : null;
      return {
        key: 'db_connections',
        name: 'Database connections',
        category: 'Database',
        status: statusOf(pct, THRESHOLDS.dbConnectionsPct),
        value: `${row.used} of ${row.max}`,
        detail: `${pct}% of max_connections in use (all clients of this database).`,
      };
    } catch (err) {
      return {
        key: 'db_connections',
        name: 'Database connections',
        category: 'Database',
        status: 'unknown',
        value: '-',
        detail: (err as Error).message,
      };
    }
  }

  private async redisCheck(): Promise<HealthCheck> {
    const target = configuredRedis();
    if (!target) {
      return {
        key: 'redis',
        name: 'Redis',
        category: 'Cache & jobs',
        status: 'healthy',
        value: 'not used',
        detail:
          'The server runs its background jobs itself. Set REDIS_URL when you run more than one server.',
      };
    }
    try {
      const ms = await pingRedis(target);
      return {
        key: 'redis',
        name: 'Redis',
        category: 'Cache & jobs',
        status: statusOf(ms, THRESHOLDS.redisLatencyMs),
        value: `${ms} ms`,
        detail: 'PING round trip.',
      };
    } catch (err) {
      return {
        key: 'redis',
        name: 'Redis',
        category: 'Cache & jobs',
        status: 'critical',
        value: 'unreachable',
        detail: (err as Error).message,
      };
    }
  }

  private async jobsCheck(): Promise<HealthCheck> {
    try {
      const queues = await this.jobs.summary();
      const failed = queues.reduce((a, q) => a + Number(q.counts?.failed ?? 0), 0);
      const waiting = queues.reduce(
        (a, q) => a + Number(q.counts?.waiting ?? 0) + Number(q.counts?.delayed ?? 0),
        0,
      );
      const parked = queues.reduce((a, q) => a + q.parked, 0);
      const status: HealthStatus = parked > 0 ? 'warning' : failed > 0 ? 'warning' : 'healthy';
      return {
        key: 'jobs',
        name: 'Background job queues',
        category: 'Cache & jobs',
        status,
        value: `${queues.length} queues`,
        detail: parked
          ? `${waiting} waiting, ${failed} failed, ${parked} held in the database until Redis is back.`
          : `${waiting} waiting, ${failed} failed.`,
      };
    } catch (err) {
      return {
        key: 'jobs',
        name: 'Background job queues',
        category: 'Cache & jobs',
        status: 'unknown',
        value: '-',
        detail: (err as Error).message,
      };
    }
  }

  private async outboxCheck(
    key: string,
    name: string,
    repo: Repository<any>,
    pending: string,
    failed: string,
  ): Promise<HealthCheck> {
    try {
      const [p, f, oldest] = await Promise.all([
        repo.count({ where: { status: pending } }),
        repo.count({ where: { status: failed } }),
        repo.findOne({
          where: { status: pending },
          order: { createdAt: 'ASC' },
          select: ['id', 'createdAt'],
        }),
      ]);
      const ageMin = oldest
        ? Math.round((Date.now() - new Date(oldest.createdAt).getTime()) / 60_000)
        : 0;
      const status: HealthStatus = f > 0 ? 'critical' : ageMin > 15 ? 'warning' : 'healthy';
      return {
        key: `${key}_outbox`,
        name,
        category: 'Integrations',
        status,
        value: `${p} pending, ${f} failed`,
        detail:
          f > 0
            ? 'Failed rows need fixing and a retry.'
            : p
              ? `Oldest pending is ${ageMin} min old.`
              : 'Nothing waiting.',
      };
    } catch (err) {
      return {
        key: `${key}_outbox`,
        name,
        category: 'Integrations',
        status: 'unknown',
        value: '-',
        detail: (err as Error).message,
      };
    }
  }

  private async emailCheck(): Promise<HealthCheck> {
    try {
      const since = new Date(Date.now() - 86_400_000);
      const repo = this.dataSource.getRepository(EmailLog);
      const [sent, failed] = await Promise.all([
        repo.count({ where: { status: 'sent' as any, createdAt: MoreThan(since) } }),
        repo.count({ where: { status: 'failed' as any, createdAt: MoreThan(since) } }),
      ]);
      const rate = errorRatePct(sent + failed, failed);
      return {
        key: 'email',
        name: 'Outgoing email',
        category: 'Integrations',
        status: sent + failed === 0 ? 'healthy' : statusOf(rate, { warning: 5, critical: 25 }),
        value: `${sent} sent, ${failed} failed`,
        detail: 'Last 24 hours, all companies.',
      };
    } catch (err) {
      return {
        key: 'email',
        name: 'Outgoing email',
        category: 'Integrations',
        status: 'unknown',
        value: '-',
        detail: (err as Error).message,
      };
    }
  }

  private storageCheck(): HealthCheck {
    const s3 = Boolean(
      process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY,
    );
    const prod = process.env.NODE_ENV === 'production';
    return {
      key: 'storage',
      name: 'File storage',
      category: 'Integrations',
      status: s3 || !prod ? 'healthy' : 'warning',
      value: s3 ? 'S3-compatible store' : 'local disk',
      detail: s3
        ? `Bucket ${process.env.S3_BUCKET}.`
        : 'Uploads are written to this server’s disk; with several instances, use an object store (S3_BUCKET).',
    };
  }
}
