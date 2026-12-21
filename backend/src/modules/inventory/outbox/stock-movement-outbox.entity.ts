import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

/** Emitted after a transaction that queued stock movements commits. */
export const STOCK_MOVEMENT_OUTBOX_EVENT = 'stock.outbox.enqueued';

/** Emitted after a queued movement has been posted to stock (committed). */
export const STOCK_MOVEMENT_POSTED_EVENT = 'stock.outbox.posted';

export interface StockMovementPostedEvent {
  companyId: string | null;
  sourceType: string;
  sourceId: string;
  stockEntryId: string;
}

export enum StockMovementOutboxStatus {
  PENDING = 'PENDING',
  POSTED = 'POSTED',
  /** Gave up after the retry limit; fix the cause and retry it. */
  FAILED = 'FAILED',
}

/** A stock entry to create and post: the fields of CreateStockEntryDto it needs. */
export interface QueuedStockMovement {
  entryType: string;
  postingDate: string;
  referenceType: string;
  referenceId: string;
  referenceNumber: string;
  supplierId?: string;
  supplierName?: string;
  remarks?: string;
  createdBy?: string;
  lines: Array<{
    itemId: string;
    itemCode: string;
    itemName: string;
    quantity: number;
    uom: string;
    rate: number;
    toLocationId?: string;
    fromLocationId?: string;
  }>;
}

/**
 * A stock movement handed to the inventory module by a module that can't
 * share its transaction (procurement goods receipts, TypeORM; GAP-14). The
 * row commits with the business change, and StockMovementOutboxService posts
 * the stock entry once (transactional outbox). The Prisma model
 * StockMovementOutbox maps the same table.
 */
@Unique('UQ_stock_movement_outbox_source', ['sourceType', 'sourceId'])
@Index('IDX_stock_movement_outbox_due', ['status', 'nextAttemptAt'])
@Entity('stock_movement_outbox')
export class StockMovementOutboxEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Owning company; filtered on every read (GAP-32). */
  @Index('IDX_stock_movement_outbox_company')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 50 })
  sourceType: string;

  @Column({ type: 'varchar', length: 36 })
  sourceId: string;

  @Column({ type: 'varchar', length: 100 })
  reference: string;

  @Column({ type: 'jsonb' })
  document: QueuedStockMovement;

  @Column({ type: 'varchar', length: 20, default: StockMovementOutboxStatus.PENDING })
  status: StockMovementOutboxStatus;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'text', nullable: true })
  lastError: string | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  nextAttemptAt: Date;

  @Column({ type: 'varchar', length: 36, nullable: true })
  stockEntryId: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  postedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
