import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { BackupRecord } from '../entities/backup-record.entity';
import { CleanupTask } from '../entities/cleanup-task.entity';
import {
  CLEANUP_CHECKS,
  CleanupCheck,
  countSql,
  deleteSql,
  duplicatesSql,
  formatBytes,
  ReviewCheck,
} from './cleanup-checks';

export interface DuplicateGroup {
  match: string;
  value: string;
  records: Array<{ id: string; code: string; name: string }>;
}

/**
 * Runs the cleanup catalogue (cleanup-checks.ts) for the signed-in company.
 * The cleanup_tasks rows only keep per-company state (enabled, last run); the
 * counts and sizes are measured on every read.
 */
@Injectable()
export class CleanupTaskService {
  private readonly logger = new Logger(CleanupTaskService.name);

  constructor(
    @InjectRepository(CleanupTask) private readonly repository: Repository<CleanupTask>,
    @InjectRepository(BackupRecord) private readonly history: Repository<BackupRecord>,
    @InjectDataSource() private readonly db: DataSource,
  ) {}

  private company(): string {
    const id = TenantContext.companyId();
    if (!id) throw new BadRequestException('Choose a company first');
    return id;
  }

  private check(task: CleanupTask): CleanupCheck {
    const c = CLEANUP_CHECKS.find((x) => x.name === task.name);
    if (!c) throw new NotFoundException(`Cleanup task ${task.id} is no longer offered`);
    return c;
  }

  /** Brings the company's rows in line with the catalogue (drops retired tasks). */
  private async sync(companyId: string): Promise<CleanupTask[]> {
    const rows = await this.repository.find({ where: { companyId } });
    const names = new Set(CLEANUP_CHECKS.map((c) => c.name));
    const retired = rows.filter((r) => !names.has(r.name));
    if (retired.length) await this.repository.remove(retired);
    const kept = rows.filter((r) => names.has(r.name));
    const missing = CLEANUP_CHECKS.filter((c) => !kept.some((r) => r.name === c.name));
    if (missing.length) {
      kept.push(
        ...(await this.repository.save(
          missing.map((c) =>
            this.repository.create({
              companyId,
              name: c.name,
              description: c.description,
              category: c.category,
              impact: c.impact,
              automated: false,
              enabled: c.kind === 'purge',
            }),
          ),
        )),
      );
    }
    return kept;
  }

  private async duplicates(c: ReviewCheck, companyId: string): Promise<DuplicateGroup[]> {
    return this.db.query(duplicatesSql(c), [companyId]);
  }

  /** Measures a task now: rows it would delete (or records in duplicate groups) and their size. */
  private async measure(task: CleanupTask, companyId: string): Promise<CleanupTask> {
    const c = this.check(task);
    task.description = c.description;
    task.category = c.category;
    task.impact = c.impact;
    if (c.kind === 'purge') {
      const [r] = await this.db.query(countSql(c), [companyId]);
      task.recordCount = Number(r?.n ?? 0);
      task.estimatedSpace = formatBytes(Number(r?.bytes ?? 0));
    } else {
      const ids = new Set(
        (await this.duplicates(c, companyId)).flatMap((g) => g.records.map((x) => x.id)),
      );
      task.recordCount = ids.size;
      task.estimatedSpace = null as unknown as string;
    }
    return task;
  }

  async findAll(filters?: {
    category?: string;
  }): Promise<Array<CleanupTask & { action: 'purge' | 'review' }>> {
    const companyId = this.company();
    const rows = await this.sync(companyId);
    const out: Array<CleanupTask & { action: 'purge' | 'review' }> = [];
    for (const row of rows) {
      if (filters?.category && filters.category !== 'all' && row.category !== filters.category)
        continue;
      const measured = await this.measure(row, companyId);
      out.push(Object.assign(measured, { action: this.check(row).kind }));
    }
    const order = CLEANUP_CHECKS.map((c) => c.name);
    return out.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  }

  async findOne(id: string): Promise<CleanupTask> {
    const companyId = this.company();
    const item = await this.repository.findOne({ where: { id, companyId } });
    if (!item) throw new NotFoundException(`Cleanup task ${id} not found`);
    return item;
  }

  /** Only the enabled flag can change; the rest comes from the catalogue. */
  async setEnabled(id: string, enabled: boolean): Promise<CleanupTask> {
    const item = await this.findOne(id);
    item.enabled = enabled;
    await this.repository.save(item);
    return this.measure(item, this.company());
  }

  /** Duplicate groups for a review task. */
  async report(id: string): Promise<{ task: CleanupTask; groups: DuplicateGroup[] }> {
    const item = await this.findOne(id);
    const c = this.check(item);
    if (c.kind !== 'review')
      throw new BadRequestException(`${item.name} deletes rows; it has no review list`);
    return { task: item, groups: await this.duplicates(c, this.company()) };
  }

  /** Deletes the rows a purge task matches, now, and records the run in history. */
  async run(id: string): Promise<{
    task: CleanupTask;
    ranAt: string;
    recordsAffected: number;
    estimatedSpace: string;
  }> {
    const companyId = this.company();
    const item = await this.findOne(id);
    const c = this.check(item);
    if (c.kind !== 'purge')
      throw new BadRequestException(
        `${item.name} only lists records to review; nothing is deleted`,
      );
    if (!item.enabled) throw new BadRequestException(`${item.name} is disabled`);
    const startedAt = new Date();
    const [before] = await this.db.query(countSql(c), [companyId]);
    const result = await this.db.query(deleteSql(c), [companyId]);
    // pg driver through TypeORM returns [rows, affectedCount] for DELETE.
    const affected =
      Array.isArray(result) && typeof result[1] === 'number' ? result[1] : Number(before?.n ?? 0);
    const freed = formatBytes(Number(before?.bytes ?? 0));
    item.lastRunAt = new Date();
    item.recordsAffected = affected;
    await this.repository.save(item);
    await this.history.save(
      this.history.create({
        name: `Cleanup: ${item.name}`,
        type: 'cleanup',
        status: 'completed',
        automated: false,
        size: `${affected} rows, ~${freed}`,
        startedAt: startedAt.toISOString(),
        completedAt: item.lastRunAt.toISOString(),
        duration: `${Math.round((item.lastRunAt.getTime() - startedAt.getTime()) / 1000)}s`,
      }),
    );
    this.logger.log(`Company ${companyId}: cleanup "${item.name}" deleted ${affected} rows`);
    const task = await this.measure(item, companyId);
    return {
      task,
      ranAt: item.lastRunAt.toISOString(),
      recordsAffected: affected,
      estimatedSpace: freed,
    };
  }
}
