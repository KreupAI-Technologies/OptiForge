import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** A company's progress KPI targets (one row per company, optionally per project). */
@Entity('pm_progress_kpis')
@Index('UQ_pm_progress_kpis_company_project', ['companyId', 'projectKey'], { unique: true })
export class PmProgressKpiEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'varchar' })
  companyId: string;

  /** Project id, or 'all' for the company-wide targets. */
  @Column({ name: 'project_key', type: 'varchar', default: 'all' })
  projectKey: string;

  @Column({ name: 'target_progress', type: 'int', default: 80 })
  targetProgress: number;

  @Column({ name: 'task_completion', type: 'int', default: 90 })
  taskCompletion: number;

  @Column({ name: 'budget_variance', type: 'int', default: 5 })
  budgetVariance: number;

  @Column({ name: 'updated_by', type: 'varchar', nullable: true })
  updatedBy: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
