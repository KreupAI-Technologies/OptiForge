import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { TenantContext } from '../../../common/tenancy/tenant-context';
import { JournalEntry } from '../entities/journal-entry.entity';
import { LEDGER_OUTBOX_EVENT, LedgerOutboxEntry, LedgerOutboxStatus } from './ledger-outbox.entity';
import { LedgerPostingService } from './ledger-posting.service';

/** Attempts before a posting is parked as FAILED for someone to look at. */
export const LEDGER_OUTBOX_MAX_ATTEMPTS = 8;

/** Wait before the next attempt: 1, 2, 4 ... minutes, at most 6 hours. */
export const retryDelayMs = (attempts: number) =>
  Math.min(60_000 * 2 ** Math.max(0, attempts - 1), 6 * 3_600_000);

/**
 * Posts the ledger postings other modules queued in ledger_posting_outbox
 * (GAP-14). Each row is claimed with FOR UPDATE SKIP LOCKED, so several API
 * instances can run this side by side, and is posted in the same transaction
 * that marks it POSTED; the journal's unique source makes a repeat a no-op.
 * Runs right after a queueing transaction commits and every
 * LEDGER_OUTBOX_POLL_MS (default 30 s; 0 turns the timer off).
 */
@Injectable()
export class LedgerOutboxService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(LedgerOutboxService.name);
  private timer?: NodeJS.Timeout;
  private running: Promise<number> | null = null;
  private again = false;

  constructor(
    private readonly dataSource: DataSource,
    private readonly ledger: LedgerPostingService,
    @InjectRepository(LedgerOutboxEntry)
    private readonly repo: Repository<LedgerOutboxEntry>,
  ) {}

  onApplicationBootstrap() {
    const every = Number(process.env.LEDGER_OUTBOX_POLL_MS ?? 30_000);
    if (every > 0) {
      this.timer = setInterval(() => this.kick(), every);
      this.timer.unref();
      this.kick();
    }
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** Process what is due, without overlapping runs in this process. */
  @OnEvent(LEDGER_OUTBOX_EVENT)
  kick(): void {
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = this.processDue()
      .catch((err) => {
        this.logger.error(`Ledger outbox run failed: ${err?.message ?? err}`);
        return 0;
      })
      .finally(() => {
        this.running = null;
        if (this.again) {
          this.again = false;
          this.kick();
        }
      });
  }

  /** Posts due rows one by one; returns how many were handled. */
  async processDue(limit = 100): Promise<number> {
    let handled = 0;
    while (handled < limit && (await this.processOne())) handled++;
    return handled;
  }

  /** Claims and posts one due row. False when nothing is due. */
  async processOne(): Promise<boolean> {
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      const rows: LedgerOutboxEntry[] = await qr.query(
        `SELECT * FROM "ledger_posting_outbox"
          WHERE "status" = $1 AND "nextAttemptAt" <= now()
          ORDER BY "createdAt", "id"
          LIMIT 1
          FOR UPDATE SKIP LOCKED`,
        [LedgerOutboxStatus.PENDING],
      );
      const row = rows[0];
      if (!row) {
        await qr.commitTransaction();
        return false;
      }

      await qr.query('SAVEPOINT ledger_outbox_post');
      try {
        const journalId = await TenantContext.run(
          { companyId: row.companyId, userId: 'system', username: 'system', isSystemAdmin: false },
          () => this.postRow(qr.manager, row),
        );
        await qr.query(
          `UPDATE "ledger_posting_outbox"
              SET "status" = $2, "journalEntryId" = $3, "postedAt" = now(),
                  "attempts" = "attempts" + 1, "lastError" = NULL, "updatedAt" = now()
            WHERE "id" = $1`,
          [row.id, LedgerOutboxStatus.POSTED, journalId],
        );
      } catch (err: any) {
        await qr.query('ROLLBACK TO SAVEPOINT ledger_outbox_post');
        const attempts = Number(row.attempts) + 1;
        const failed = attempts >= LEDGER_OUTBOX_MAX_ATTEMPTS;
        await qr.query(
          `UPDATE "ledger_posting_outbox"
              SET "status" = $2, "attempts" = $3, "lastError" = $4,
                  "nextAttemptAt" = now() + ($5 || ' milliseconds')::interval, "updatedAt" = now()
            WHERE "id" = $1`,
          [
            row.id,
            failed ? LedgerOutboxStatus.FAILED : LedgerOutboxStatus.PENDING,
            attempts,
            String(err?.message ?? err).slice(0, 2000),
            String(retryDelayMs(attempts)),
          ],
        );
        this.logger.warn(
          `Ledger posting for ${row.sourceType} ${row.reference} ${failed ? 'failed' : 'will be retried'}: ${err?.message ?? err}`,
        );
      }
      await qr.commitTransaction();
      return true;
    } catch (err) {
      await qr.rollbackTransaction().catch(() => undefined);
      throw err;
    } finally {
      await qr.release();
    }
  }

  private async postRow(manager: any, row: LedgerOutboxEntry): Promise<string> {
    const doc = row.document;
    try {
      const entry = await this.ledger.post(manager, { ...doc, date: new Date(doc.date) });
      return entry.id;
    } catch (err) {
      if (!(err instanceof ConflictException)) throw err;
      // Posted already (a previous run committed the journal): link it.
      const existing = await manager.findOne(JournalEntry, {
        where: { sourceType: row.sourceType, sourceId: row.sourceId },
      });
      if (!existing) throw err;
      return existing.id;
    }
  }

  /** Queued postings of the caller's company, newest first. */
  list(status?: string) {
    if (status && !Object.values(LedgerOutboxStatus).includes(status as LedgerOutboxStatus)) {
      throw new BadRequestException(`Unknown status ${status}`);
    }
    return this.repo.find({
      where: status ? { status: status as LedgerOutboxStatus } : {},
      order: { createdAt: 'DESC' },
      take: 200,
    });
  }

  /** Puts a failed or waiting posting back in the queue, due now. */
  async retry(id: string) {
    const row = await this.repo.findOne({ where: { id } });
    if (!row) throw new NotFoundException(`Ledger posting ${id} not found`);
    if (row.status === LedgerOutboxStatus.POSTED) {
      throw new BadRequestException(`${row.sourceType} ${row.reference} is already posted`);
    }
    await this.repo.update(
      { id },
      { status: LedgerOutboxStatus.PENDING, attempts: 0, nextAttemptAt: new Date() },
    );
    this.kick();
    return this.repo.findOne({ where: { id } });
  }
}
