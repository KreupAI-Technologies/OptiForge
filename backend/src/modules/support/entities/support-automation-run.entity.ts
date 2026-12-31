import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { SupportAutomationRule } from './support-automation-rule.entity';

/** A ticket a deadline or time-based rule has handled, so that it runs once per ticket and clock. */
@Entity('support_automation_runs')
@Index('UQ_support_automation_runs', ['companyId', 'ruleId', 'ticketId', 'clock'], { unique: true })
export class SupportAutomationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  companyId: string;

  @Column({ type: 'uuid' })
  ruleId: string;

  @ManyToOne(() => SupportAutomationRule, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ruleId', foreignKeyConstraintName: 'FK_support_automation_runs_rule' })
  rule?: SupportAutomationRule;

  @Column()
  ticketId: string;

  /** What the rule waited on: a ticket that is reopened or changes status starts a new one. */
  @Column({ type: 'varchar', length: 120 })
  clock: string;

  /** Whether every action worked; empty while the rule runs. */
  @Column({ type: 'boolean', nullable: true })
  ok: boolean | null;

  @CreateDateColumn()
  createdAt: Date;
}
