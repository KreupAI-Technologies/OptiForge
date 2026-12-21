import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Saved project-analytics settings (GAP-23): a dashboard view, KPI targets,
 * alert thresholds or an emailed schedule. Owned by the user who saved it.
 */
@Entity('pm_analytics_configs')
@Index('IDX_pm_analytics_configs_company_kind', ['companyId', 'kind'])
export class PmAnalyticsConfigEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  /** dashboard | kpi | alerts | schedule */
  @Column({ type: 'varchar', length: 20 })
  kind: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'jsonb', nullable: true })
  config: Record<string, unknown> | null;

  @Column({ type: 'jsonb', nullable: true })
  recipients: string[] | null;

  /** daily | weekly | monthly (schedules only). */
  @Column({ type: 'varchar', length: 20, nullable: true })
  frequency: string | null;

  @Column({ name: 'next_run_at', type: 'timestamp', nullable: true })
  nextRunAt: Date | null;

  @Column({ name: 'last_run_at', type: 'timestamp', nullable: true })
  lastRunAt: Date | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'created_by', type: 'varchar', nullable: true })
  createdBy: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
