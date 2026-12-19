import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * One firing of a scheduled (@Cron) job. Every replica fires the same cron at
 * the same minute; the replica that inserts the (jobName, slot) row runs the
 * job and the others skip it. System table: the jobs themselves split their
 * work per company (runAsCompany), so a run belongs to no company.
 */
@Entity('scheduled_job_runs')
export class ScheduledJobRun {
  @PrimaryColumn({ type: 'varchar', length: 100 })
  jobName: string;

  /** The scheduled minute this run claims (fire time rounded to the minute). */
  @PrimaryColumn({ type: 'timestamptz' })
  slot: Date;

  @Column({ type: 'timestamptz' })
  startedAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  finishedAt: Date | null;

  /** running | done | failed */
  @Column({ type: 'varchar', length: 20 })
  status: string;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  host: string | null;
}
