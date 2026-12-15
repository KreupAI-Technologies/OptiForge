import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type AuditAction = 'insert' | 'update' | 'remove' | 'soft-remove' | 'recover';

/**
 * One row per data change made through the API: who, which company, when,
 * which record, and what changed. Append-only: a database trigger refuses
 * UPDATE and DELETE on this table (migration AuditEvents).
 */
@Entity('audit_events')
@Index(['companyId', 'occurredAt'])
@Index(['tableName', 'entityId'])
@Index(['userId', 'occurredAt'])
export class AuditEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @CreateDateColumn({ type: 'timestamptz' })
  occurredAt: Date;

  @Column({ type: 'varchar', length: 64, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  userId: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  correlationId: string | null;

  @Column({ type: 'varchar', length: 16 })
  action: AuditAction;

  @Column({ type: 'varchar', length: 120 })
  entityName: string;

  @Column({ type: 'varchar', length: 120 })
  tableName: string;

  /** Primary key of the changed row (a bulk change writes one event per row). */
  @Column({ type: 'varchar', length: 200, nullable: true })
  entityId: string | null;

  /**
   * insert: the stored values; update: { field: { from, to } } for the
   * changed fields (from is absent when the old value was not loaded);
   * remove: the last stored values. Secrets are masked.
   */
  @Column({ type: 'jsonb', nullable: true })
  changes: Record<string, unknown> | null;
}
