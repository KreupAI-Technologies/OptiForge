import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type AutomationRunOutcome = 'matched' | 'no_match' | 'skipped' | 'failed';

/** One evaluation of a procurement automation rule (scheduled or a manual test). */
@Entity('procurement_automation_runs')
@Index('IDX_procurement_automation_runs_rule', ['companyId', 'ruleId', 'startedAt'])
export class ProcurementAutomationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 100 })
  companyId: string;

  @Column({ type: 'uuid' })
  ruleId: string;

  /** schedule = the 30-minute evaluator; test = "Test" button (never sends). */
  @Column({ type: 'varchar', length: 20, default: 'schedule' })
  mode: 'schedule' | 'test';

  @Column({ type: 'varchar', length: 20 })
  outcome: AutomationRunOutcome;

  @Column({ type: 'text', nullable: true })
  summary: string | null;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  /** Alerts sent (0 for tests and non-matches). */
  @Column({ type: 'int', default: 0 })
  notified: number;

  @Column({ type: 'timestamp' })
  startedAt: Date;

  @Column({ type: 'int', default: 0 })
  durationMs: number;

  @CreateDateColumn()
  createdAt: Date;
}
