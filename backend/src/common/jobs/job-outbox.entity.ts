import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * A job that could not reach Redis when it was queued (Redis down or not
 * configured). JobsService hands it to Bull once Redis answers, with the row
 * id as the Bull job id, and deletes the row. Nothing is lost while Redis is
 * away and no request waits on it (GAP-13). With no Redis configured the app
 * runs the row itself; `options` then also holds notBefore (next try) and
 * failedAt (all attempts used; kept for /admin/jobs).
 */
@Index('IDX_job_outbox_created', ['createdAt'])
@Entity('job_outbox')
export class JobOutboxEntry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Company the job was queued for; filtered on every read (GAP-32). */
  @Index('IDX_job_outbox_company')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 100 })
  queueName: string;

  @Column({ type: 'varchar', length: 100 })
  jobName: string;

  @Column({ type: 'jsonb' })
  data: Record<string, unknown>;

  @Column({ type: 'jsonb', nullable: true })
  options: Record<string, unknown> | null;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ type: 'text', nullable: true })
  lastError: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
