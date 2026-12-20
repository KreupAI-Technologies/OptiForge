import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** One execution of a workflow automation rule (an event match or a manual run). */
@Entity('workflow_automation_runs')
@Index(['companyId', 'ruleId', 'createdAt'])
export class AutomationRun {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  companyId: string;

  @Column({ type: 'uuid' })
  ruleId: string;

  /** event | manual */
  @Column({ type: 'varchar', length: 20 })
  trigger: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  eventType: string | null;

  /** completed | failed | no_recipients */
  @Column({ type: 'varchar', length: 20 })
  status: string;

  /** Notifications and emails queued. */
  @Column({ type: 'int', default: 0 })
  delivered: number;

  @Column({ type: 'text', nullable: true })
  detail: string | null;

  @Column({ type: 'int', default: 0 })
  durationMs: number;

  @CreateDateColumn()
  createdAt: Date;
}
