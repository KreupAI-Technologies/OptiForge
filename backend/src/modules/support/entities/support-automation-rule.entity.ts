import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Support Automation Rule
 * Backs the /support/automation/rules page. Stores trigger/action
 * definitions plus execution metrics for support workflow automation.
 */
@Entity('support_automation_rules')
export class SupportAutomationRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  companyId: string;

  @Column({ type: 'varchar', nullable: true })
  ruleId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  // Trigger definition: { type, conditions: readable lines, criteria: what the engine checks }
  @Column({ type: 'json', nullable: true })
  trigger: {
    type: string;
    conditions: string[];
    criteria?: Array<{ field: string; operator: string; value: string }>;
  };

  // Action list: [{ type, details, value }] — value is what the engine applies
  @Column({ type: 'json', nullable: true })
  actions: {
    type: string;
    details: string;
    value?: string;
  }[];

  @Column({ type: 'int', default: 100 })
  priority: number;

  @Column({ default: true })
  active: boolean;

  /** When the rule was switched on or its trigger last changed. */
  @Column({ type: 'timestamp', nullable: true, default: () => 'now()' })
  activeSince: Date | null;

  @Column({ type: 'int', default: 0 })
  executionCount: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  successRate: number;

  @Column({ type: 'timestamp', nullable: true })
  lastExecuted: Date;

  @Column({ type: 'varchar', nullable: true })
  createdBy: string;

  @Column({ type: 'varchar', nullable: true })
  category: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
