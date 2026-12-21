import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** A lead automation rule: trigger → conditions → actions. */
@Entity('crm_workflow_rules')
export class CrmWorkflowRule {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_crm_workflow_rules' })
  id: string;

  @Index('IDX_crm_workflow_rules_companyId')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  /** lead-routing | follow-up | email-sequence | deal-stage | approval | quote */
  @Column({ type: 'varchar', length: 40, default: 'follow-up' })
  category: string;

  /** draft | active | inactive */
  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: string;

  /** { type: record_created | record_updated | field_changed | manual, config } */
  @Column({ type: 'jsonb' })
  trigger: { type: string; config?: Record<string, any> };

  @Column({ type: 'jsonb', default: () => "'[]'" })
  conditions: Array<{
    id?: string;
    field: string;
    operator: string;
    value?: string;
    logicOperator?: 'AND' | 'OR';
  }>;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  actions: Array<{ id?: string; type: string; config?: Record<string, any>; delay?: number }>;

  @Column({ type: 'int', default: 0 })
  runCount: number;

  @Column({ type: 'int', default: 0 })
  failureCount: number;

  @Column({ type: 'timestamp', nullable: true })
  lastRun: Date | null;

  @Column({ type: 'text', nullable: true })
  lastError: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
