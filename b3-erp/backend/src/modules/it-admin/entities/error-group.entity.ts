import { Column, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * One kind of server error (5xx or a background job that gave up), grouped
 * by fingerprint (services/error-grouping.ts). Platform-wide; may span
 * companies. System administrators only.
 */
@Entity('it_error_groups')
@Index('IDX_it_error_groups_last_seen', ['lastSeenAt'])
export class ErrorGroup {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('UQ_it_error_groups_fingerprint', { unique: true })
  @Column({ type: 'varchar', length: 64 })
  fingerprint: string;

  @Column({ type: 'varchar', length: 10 })
  source: string;

  @Column({ type: 'varchar', length: 200 })
  errorName: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'varchar', length: 300, nullable: true })
  route: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  topFrame: string | null;

  @Column({ type: 'text', nullable: true })
  sampleStack: string | null;

  @Column({ type: 'int', default: 0 })
  occurrences: number;

  @Column({ type: 'timestamptz' })
  firstSeenAt: Date;

  @Column({ type: 'timestamptz' })
  lastSeenAt: Date;

  @Column({ type: 'varchar', length: 100, nullable: true })
  lastCorrelationId: string | null;

  /** open | resolved | ignored */
  @Column({ type: 'varchar', length: 20, default: 'open' })
  status: string;

  @Column({ type: 'timestamptz', nullable: true })
  resolvedAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  resolvedBy: string | null;

  /** Set when a resolved error happens again. */
  @Column({ type: 'timestamptz', nullable: true })
  regressedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;
}
