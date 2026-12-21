import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { TenantContext, TenantContextValue } from '../../../common/tenancy/tenant-context';
import { LEDGER_OUTBOX_EVENT } from '../../finance/posting/ledger-outbox.entity';
import { retryDelayMs } from '../../finance/posting/ledger-outbox.service';
import { PrismaService } from '../../prisma/prisma.service';
import { StockEntryService } from '../services/stock-entry.service';
import {
  QueuedStockMovement,
  STOCK_MOVEMENT_OUTBOX_EVENT,
  STOCK_MOVEMENT_POSTED_EVENT,
  StockMovementOutboxStatus,
  StockMovementPostedEvent,
} from './stock-movement-outbox.entity';

/** Attempts before a movement is parked as FAILED for someone to look at. */
export const STOCK_OUTBOX_MAX_ATTEMPTS = 8;

interface ClaimedRow {
  id: string;
  companyId: string | null;
  sourceType: string;
  sourceId: string;
  reference: string;
  document: QueuedStockMovement;
  attempts: number;
}

/**
 * Turns stock movements queued by other modules (stock_movement_outbox, e.g.
 * goods receipts) into posted stock entries (GAP-14). A row is claimed with
 * FOR UPDATE SKIP LOCKED and the entry is created and posted in the same
 * Prisma transaction that marks the row POSTED; an entry that already exists
 * for the source is reused, so a movement lands once. Runs after a queueing
 * transaction commits and every STOCK_OUTBOX_POLL_MS (default 30 s; 0 = off).
 */
@Injectable()
export class StockMovementOutboxService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(StockMovementOutboxService.name);
  private timer?: NodeJS.Timeout;
  private running: Promise<number> | null = null;
  private again = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly stock: StockEntryService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  onApplicationBootstrap() {
    const every = Number(process.env.STOCK_OUTBOX_POLL_MS ?? 30_000);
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
  @OnEvent(STOCK_MOVEMENT_OUTBOX_EVENT)
  kick(): void {
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = this.processDue()
      .catch((err) => {
        this.logger.error(`Stock movement outbox run failed: ${err?.message ?? err}`);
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

  async processDue(limit = 100): Promise<number> {
    let handled = 0;
    while (handled < limit && (await this.processOne())) handled++;
    return handled;
  }

  /** Claims and posts one due movement. False when nothing is due. */
  async processOne(): Promise<boolean> {
    let claimed: ClaimedRow | null = null;
    let ledgerQueued = false;
    let posted: StockMovementPostedEvent | null = null;
    try {
      const done = await this.prisma.$transaction(
        async (tx) => {
          const rows = await tx.$queryRaw<ClaimedRow[]>`
            SELECT "id", "companyId", "sourceType", "sourceId", "reference", "document", "attempts"
              FROM "stock_movement_outbox"
             WHERE "status" = 'PENDING' AND "nextAttemptAt" <= now()
             ORDER BY "createdAt", "id"
             LIMIT 1
             FOR UPDATE SKIP LOCKED
          `;
          const row = rows[0];
          if (!row) return false;
          claimed = row;
          await TenantContext.run(this.context(row), async () => {
            const doc = row.document;
            let entry = await tx.stockEntry.findFirst({
              where: { referenceType: doc.referenceType, referenceId: doc.referenceId },
              select: { id: true, isPosted: true },
            });
            if (!entry) {
              const created = await this.stock.createIn(tx, doc as any);
              entry = { id: created.id, isPosted: false };
            }
            if (!entry.isPosted) {
              await tx.stockEntry.update({
                where: { id: entry.id },
                data: { status: 'SUBMITTED' as any },
              });
              ledgerQueued = (await this.stock.postIn(tx, entry.id)).ledgerQueued;
            }
            await tx.stockMovementOutbox.update({
              where: { id: row.id },
              data: {
                status: StockMovementOutboxStatus.POSTED,
                stockEntryId: entry.id,
                postedAt: new Date(),
                attempts: { increment: 1 },
                lastError: null,
              },
            });
            posted = {
              companyId: row.companyId,
              sourceType: row.sourceType,
              sourceId: row.sourceId,
              stockEntryId: entry.id,
            };
          });
          return true;
        },
        { timeout: 60_000 },
      );
      if (ledgerQueued) this.events?.emit(LEDGER_OUTBOX_EVENT);
      // After commit: e.g. putaway tasks for the goods a receipt brought in.
      if (posted) this.events?.emit(STOCK_MOVEMENT_POSTED_EVENT, posted);
      return done;
    } catch (err: any) {
      const row = claimed as ClaimedRow | null;
      if (!row) throw err;
      const attempts = Number(row.attempts) + 1;
      const failed = attempts >= STOCK_OUTBOX_MAX_ATTEMPTS;
      // Only while still pending: another worker may have posted it meanwhile.
      await TenantContext.run(this.context(row), () =>
        this.prisma.stockMovementOutbox.updateMany({
          where: { id: row.id, status: StockMovementOutboxStatus.PENDING },
          data: {
            status: failed ? StockMovementOutboxStatus.FAILED : StockMovementOutboxStatus.PENDING,
            attempts,
            lastError: String(err?.message ?? err).slice(0, 2000),
            nextAttemptAt: new Date(Date.now() + retryDelayMs(attempts)),
          },
        }),
      );
      this.logger.warn(
        `Stock movement for ${row.sourceType} ${row.reference} ${failed ? 'failed' : 'will be retried'}: ${err?.message ?? err}`,
      );
      return true;
    }
  }

  private context(row: ClaimedRow): TenantContextValue {
    return { companyId: row.companyId, userId: 'system', username: 'system', isSystemAdmin: false };
  }

  /** Queued movements of the caller's company, newest first. */
  async list(status?: string) {
    if (
      status &&
      !Object.values(StockMovementOutboxStatus).includes(status as StockMovementOutboxStatus)
    ) {
      throw new BadRequestException(`Unknown status ${status}`);
    }
    // Awaited here: a Prisma query runs when awaited, and must run in the caller's company.
    return await this.prisma.stockMovementOutbox.findMany({
      where: status ? { status } : {},
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  /** Puts a failed or waiting movement back in the queue, due now. */
  async retry(id: string) {
    const row = await this.prisma.stockMovementOutbox.findFirst({ where: { id } });
    if (!row) throw new NotFoundException(`Stock movement ${id} not found`);
    if (row.status === StockMovementOutboxStatus.POSTED) {
      throw new BadRequestException(`${row.sourceType} ${row.reference} is already in stock`);
    }
    const updated = await this.prisma.stockMovementOutbox.update({
      where: { id },
      data: { status: StockMovementOutboxStatus.PENDING, attempts: 0, nextAttemptAt: new Date() },
    });
    this.kick();
    return updated;
  }
}
