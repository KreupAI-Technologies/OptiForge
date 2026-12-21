import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** One lead scoring rule: when the lead field matches, add `points` to the score. */
@Entity('crm_lead_scoring_rules')
export class CrmLeadScoringRule {
  @PrimaryGeneratedColumn('uuid', { primaryKeyConstraintName: 'PK_crm_lead_scoring_rules' })
  id: string;

  @Index('IDX_crm_lead_scoring_rules_companyId')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  /** demographic | firmographic | engagement | behavior | source */
  @Column({ type: 'varchar', length: 40, default: 'demographic' })
  category: string;

  /** Lead field (e.g. industry, estimatedValue) or activity.calls / activity.total ... */
  @Column({ type: 'varchar', length: 100 })
  field: string;

  @Column({ type: 'varchar', length: 30 })
  operator: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  value: string | null;

  @Column({ type: 'int' })
  points: number;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
