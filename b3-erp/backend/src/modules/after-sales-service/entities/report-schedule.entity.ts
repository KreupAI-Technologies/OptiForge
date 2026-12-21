import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export const REPORT_FREQUENCIES = ['on_demand', 'daily', 'weekly', 'monthly', 'quarterly'] as const;
export type ReportFrequency = (typeof REPORT_FREQUENCIES)[number];
export const REPORT_FORMATS = ['pdf', 'excel', 'csv'] as const;

/**
 * A saved after-sales report: which template, the period it covers (the last
 * `periodDays` days at run time), the file format, and who it is emailed to.
 * Scheduled ones (frequency other than on_demand) are run hourly once
 * nextRunAt has passed.
 */
@Entity('as_report_schedules')
export class ReportSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Owning company; set from the signed-in user. */
  @Index('IDX_as_report_schedules_company')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  /** Template key, see SERVICE_REPORT_TEMPLATES. */
  @Column({ type: 'varchar', length: 40 })
  template: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 20, default: 'on_demand' })
  frequency: ReportFrequency;

  @Column({ type: 'varchar', length: 10, default: 'pdf' })
  format: string;

  @Column({ type: 'int', default: 30 })
  periodDays: number;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  recipients: string[];

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'timestamp', nullable: true })
  lastGeneratedAt: Date | null;

  @Column({ type: 'int', nullable: true })
  lastRowCount: number | null;

  @Column({ type: 'text', nullable: true })
  lastError: string | null;

  @Index('IDX_as_report_schedules_next_run')
  @Column({ type: 'timestamp', nullable: true })
  nextRunAt: Date | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  createdBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
