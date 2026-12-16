import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Index('IDX_pm_change_orders_company_project', ['companyId', 'projectId'])
@Entity('pm_change_orders')
export class ChangeOrderEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'varchar', default: 'default' })
  companyId: string;

  @Column({ name: 'change_order_number', type: 'varchar', nullable: true })
  changeOrderNumber: string;

  @Column({ name: 'project_id', type: 'varchar', nullable: true })
  projectId: string;

  @Column({ name: 'project_name', type: 'varchar', nullable: true })
  projectName: string;

  @Column({ name: 'request_date', type: 'varchar', nullable: true })
  requestDate: string;

  @Column({ name: 'requested_by', type: 'varchar', nullable: true })
  requestedBy: string;

  @Column({ name: 'requested_by_role', type: 'varchar', nullable: true })
  requestedByRole: string;

  @Column({ name: 'change_type', type: 'varchar', nullable: true })
  changeType: string;

  @Column({ type: 'varchar', default: 'Medium' })
  priority: string;

  @Column({ type: 'varchar', nullable: true })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ name: 'impact_on_cost', type: 'decimal', precision: 15, scale: 2, default: 0 })
  impactOnCost: number;

  @Column({ name: 'impact_on_schedule', type: 'int', default: 0 })
  impactOnSchedule: number;

  @Column({ name: 'original_budget', type: 'decimal', precision: 15, scale: 2, default: 0 })
  originalBudget: number;

  @Column({ name: 'revised_budget', type: 'decimal', precision: 15, scale: 2, default: 0 })
  revisedBudget: number;

  @Column({ name: 'original_end_date', type: 'varchar', nullable: true })
  originalEndDate: string;

  @Column({ name: 'revised_end_date', type: 'varchar', nullable: true })
  revisedEndDate: string;

  /** Draft -> Submitted -> Approved | Rejected; Approved -> In Progress -> Completed. */
  @Column({ type: 'varchar', default: 'Draft' })
  status: string;

  @Column({ name: 'approved_by', type: 'varchar', nullable: true })
  approvedBy: string;

  @Column({ name: 'approval_date', type: 'varchar', nullable: true })
  approvalDate: string;

  @Column({ name: 'implementation_date', type: 'varchar', nullable: true })
  implementationDate: string;

  @Column({ name: 'completion_date', type: 'varchar', nullable: true })
  completionDate: string;

  @Column({ type: 'int', default: 0 })
  attachments: number;

  @Column({ type: 'text', nullable: true })
  remarks: string;

  /** Login of the user who raised it (separation of duties: they cannot approve it). */
  @Column({ name: 'created_by', type: 'varchar', nullable: true })
  createdBy: string;

  @Column({ name: 'submitted_by', type: 'varchar', nullable: true })
  submittedBy: string;

  @Column({ name: 'submitted_at', type: 'timestamp', nullable: true })
  submittedAt: Date;

  @Column({ name: 'rejected_by', type: 'varchar', nullable: true })
  rejectedBy: string;

  @Column({ name: 'rejected_at', type: 'timestamp', nullable: true })
  rejectedAt: Date;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason: string;

  @Column({ name: 'implementation_progress', type: 'int', default: 0 })
  implementationProgress: number;

  @Column({ name: 'implementation_notes', type: 'text', nullable: true })
  implementationNotes: string;

  /** True once approval has added impactOnCost / impactOnSchedule to the project. */
  @Column({ name: 'applied_to_project', type: 'boolean', default: false })
  appliedToProject: boolean;

  /** Audit trail shown in the History dialog: one entry per transition. */
  @Column({ type: 'jsonb', nullable: true })
  history: Array<{ at: string; by: string; action: string; details?: string; status?: string }>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
