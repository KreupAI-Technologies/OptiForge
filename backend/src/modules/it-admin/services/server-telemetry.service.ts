import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { statfsSync } from 'fs';
import { cpus, freemem, hostname, loadavg, totalmem } from 'os';
import { monitorEventLoopDelay, IntervalHistogram } from 'perf_hooks';
import { DataSource, LessThan, Repository } from 'typeorm';
import { takeHttpWindow } from '../../../common/metrics/metrics';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { ServerInstance } from '../entities/server-instance.entity';
import { ServerSample } from '../entities/server-sample.entity';

const SAMPLE_RETENTION_DAYS = 7;

/** SERVER_TELEMETRY_INTERVAL_MS (default 60 s; 0 turns sampling off). */
export function telemetryIntervalMs(env: NodeJS.ProcessEnv = process.env): number {
  const raw = env.SERVER_TELEMETRY_INTERVAL_MS;
  if (raw === undefined || raw === '') return env.NODE_ENV === 'test' ? 0 : 60_000;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.max(n === 0 ? 0 : 5_000, n) : 60_000;
}

/**
 * Every backend process samples itself once an interval: process CPU,
 * host memory and disk, heap, event-loop delay, a database round trip and
 * the HTTP requests it served. It keeps its row in it_server_instances and
 * appends to it_server_samples, which the health and performance pages read
 * across all instances.
 */
@Injectable()
export class ServerTelemetryService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ServerTelemetryService.name);
  readonly instanceId = `${hostname()}:${process.pid}:${Date.now().toString(36)}`;
  readonly intervalMs = telemetryIntervalMs();
  private timer?: NodeJS.Timeout;
  private loop?: IntervalHistogram;
  private lastCpu = process.cpuUsage();
  private lastAt = Date.now();
  private readonly startedAt = new Date(Date.now() - process.uptime() * 1000);

  constructor(
    @InjectRepository(ServerInstance) private readonly instances: Repository<ServerInstance>,
    @InjectRepository(ServerSample) private readonly samples: Repository<ServerSample>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.intervalMs) return;
    this.loop = monitorEventLoopDelay({ resolution: 20 });
    this.loop.enable();
    // First report shortly after start so a new instance shows up quickly.
    setTimeout(() => void this.sampleNow(), 5_000).unref();
    this.timer = setInterval(() => void this.sampleNow(), this.intervalMs);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.loop?.disable();
  }

  /** Takes one sample and stores it. Never throws. */
  async sampleNow(): Promise<ServerSample | null> {
    try {
      return await TenantContext.outside(() => this.write());
    } catch (err) {
      this.logger.warn(`Telemetry sample failed: ${(err as Error).message}`);
      return null;
    }
  }

  /** Database round trip in ms (null when it fails). */
  async dbLatencyMs(): Promise<number | null> {
    const t0 = process.hrtime.bigint();
    try {
      await this.dataSource.query('SELECT 1');
      return Math.round(Number(process.hrtime.bigint() - t0) / 1e5) / 10;
    } catch {
      return null;
    }
  }

  private measure(): Omit<ServerSample, 'id' | 'instanceId' | 'at' | 'dbLatencyMs'> {
    const now = Date.now();
    const elapsedMs = Math.max(1, now - this.lastAt);
    const cpu = process.cpuUsage(this.lastCpu);
    this.lastCpu = process.cpuUsage();
    this.lastAt = now;
    const cores = Math.max(1, cpus().length);
    const cpuPct =
      Math.round((((cpu.user + cpu.system) / 1000 / elapsedMs) * 100 * 10) / cores) / 10;
    const mem = process.memoryUsage();
    let diskPct: number | null = null;
    try {
      const fs = statfsSync(process.cwd());
      diskPct = fs.blocks ? Math.round((1 - fs.bavail / fs.blocks) * 1000) / 10 : null;
    } catch {
      diskPct = null;
    }
    const lag = this.loop ? Math.round(this.loop.percentile(99) / 1e5) / 10 : null;
    this.loop?.reset();
    const http = takeHttpWindow();
    return {
      intervalSeconds: Math.round(elapsedMs / 1000),
      cpuPct: Math.min(cpuPct, 100),
      memPct: Math.round((1 - freemem() / totalmem()) * 1000) / 10,
      diskPct,
      load1: Math.round(loadavg()[0] * 100) / 100,
      rssMb: Math.round(mem.rss / 1048576),
      heapUsedMb: Math.round(mem.heapUsed / 1048576),
      eventLoopLagMs: lag,
      requests: http.requests,
      errors5xx: http.errors5xx,
      avgMs: http.avgMs,
      p95Ms: http.p95Ms,
    };
  }

  private async write(): Promise<ServerSample> {
    const at = new Date();
    const sample = this.samples.create({
      ...this.measure(),
      instanceId: this.instanceId,
      at,
      dbLatencyMs: await this.dbLatencyMs(),
    });
    await this.samples.insert(sample);
    await this.instances.upsert(
      {
        instanceId: this.instanceId,
        hostname: hostname(),
        pid: process.pid,
        appVersion: process.env.APP_VERSION || process.env.npm_package_version || null,
        nodeVersion: process.version,
        cpuCount: cpus().length,
        startedAt: this.startedAt,
        lastSeenAt: at,
        latest: {
          cpuPct: sample.cpuPct,
          memPct: sample.memPct,
          diskPct: sample.diskPct,
          load1: sample.load1,
          rssMb: sample.rssMb,
          heapUsedMb: sample.heapUsedMb,
          eventLoopLagMs: sample.eventLoopLagMs,
          dbLatencyMs: sample.dbLatencyMs,
          requests: sample.requests,
          errors5xx: sample.errors5xx,
          p95Ms: sample.p95Ms,
        },
      },
      ['instanceId'],
    );
    if (Math.random() < 0.05) {
      const cutoff = new Date(Date.now() - SAMPLE_RETENTION_DAYS * 86_400_000);
      await this.samples.delete({ at: LessThan(cutoff) });
      await this.instances.delete({ lastSeenAt: LessThan(cutoff) });
    }
    return sample;
  }
}
