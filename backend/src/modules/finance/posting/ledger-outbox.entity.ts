import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import type { PostingDocument } from './ledger-posting.service';

/** Emitted after a transaction that queued postings commits. */
export const LEDGER_OUTBOX_EVENT = 'ledger.outbox.enqueued';

export enum LedgerOutboxStatus {
  PENDING = 'PENDING',
  POSTED = 'POSTED',
  /** Gave up after the retry limit; fix the cause and retry it. */
  FAILED = 'FAILED',
}

/**
 * A ledger posting handed over by a module that can't share a transaction
 * with finance (the Prisma inventory module, GAP-14). The row is written in
 * the same transaction as the business change, so it is never lost, and
 * LedgerOutboxService posts it to the general ledger once (transactional
 * outbox). The Prisma model LedgerPostingOutbox maps the same table.
 */
@Unique('UQ_ledger_posting_outbox_source', ['sourceType', 'sourceId'])
@Index('IDX_ledger_posting_outbox_due', ['status', 'nextAttemptAt'])
@Entity('ledger_posting_outbox')
export class LedgerOutboxEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Owning company; filtered on every read (GAP-32). */
  @Index('IDX_ledger_posting_outbox_company')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 50 })
  sourceType: string;

  @Column({ type: 'varchar', length: 36 })
  sourceId: string;

  @Column({ type: 'varchar', length: 100 })
  reference: string;

  /** The PostingDocument, with its date as an ISO string. */
  @Column({ type: 'jsonb' })
  document: Omit<PostingDocument, 'date'> & { date: string };

  @Column({ type: 'varchar', length: 20, default: LedgerOutboxStatus.PENDING })
  status: LedgerOutboxStatus;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'text', nullable: true })
  lastError: string | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  nextAttemptAt: Date;

  @Column({ type: 'varchar', length: 36, nullable: true })
  journalEntryId: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  postedAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
