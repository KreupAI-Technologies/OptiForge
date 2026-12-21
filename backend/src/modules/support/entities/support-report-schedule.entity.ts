import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Support Report Schedule
 * Backs the "Scheduled Reports" tab on the /support/reports page: which
 * report (a dataset key or a report template id in reportType), cadence,
 * format and recipients. SupportReportSenderService renders it from ticket
 * data and emails it when nextRunAt passes, and records the outcome here.
 */
@Entity('support_report_schedules')
@Index('IDX_support_report_schedules_due', ['isActive', 'nextRunAt'])
export class SupportReportSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  companyId: string;

  @Column()
  reportName: string;

  @Column({ type: 'varchar' })
  reportType: string;

  // daily | weekly | monthly | quarterly
  @Column({ type: 'varchar', default: 'weekly' })
  frequency: string;

  @Column({ type: 'varchar', nullable: true })
  dayOfWeek: string;

  @Column({ type: 'varchar', default: '09:00' })
  time: string;

  // pdf | excel | csv (older rows may say powerpoint: sent as PDF)
  @Column({ type: 'varchar', default: 'pdf' })
  format: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  recipients: string[];

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'timestamp', nullable: true })
  lastRunAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  nextRunAt: Date;

  // running | success | partial | failed
  @Column({ type: 'varchar', length: 20, nullable: true })
  lastRunStatus: string | null;

  @Column({ type: 'text', nullable: true })
  lastError: string | null;

  @Column({ type: 'int', nullable: true })
  lastRowCount: number | null;

  @Column({ type: 'int', nullable: true })
  lastDeliveredCount: number | null;

  @Column({ type: 'int', default: 0 })
  runCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
