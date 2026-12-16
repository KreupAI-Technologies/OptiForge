import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * A request for a resource to be assigned to a project. Distinct from an actual
 * allocation (project_resources) — a request is a pending demand that is later
 * approved and turned into an allocation.
 */
@Index('IDX_pm_resource_requests_company_status', ['companyId', 'status'])
@Entity('pm_resource_requests')
export class PmResourceRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'varchar', default: 'default' })
  companyId: string;

  @Column({ name: 'project_id', type: 'varchar', nullable: true })
  projectId: string;

  @Column({ name: 'resource_type', type: 'varchar', nullable: true })
  resourceType: string;

  @Column({ name: 'skills_required', type: 'text', nullable: true })
  skillsRequired: string;

  @Column({ type: 'int', default: 1 })
  quantity: number;

  @Column({ name: 'start_date', type: 'varchar', nullable: true })
  startDate: string;

  @Column({ name: 'end_date', type: 'varchar', nullable: true })
  endDate: string;

  @Column({ name: 'allocation_percentage', type: 'int', default: 100 })
  allocationPercentage: number;

  @Column({ type: 'varchar', default: 'medium' })
  priority: string;

  @Column({ type: 'text', nullable: true })
  justification: string;

  @Column({ type: 'varchar', default: 'pending' })
  status: string;

  @Column({ name: 'requested_by', type: 'varchar', nullable: true })
  requestedBy: string;

  /** Role or position wanted (e.g. "Installation Lead"). */
  @Column({ type: 'varchar', nullable: true })
  role: string;

  @Column({ name: 'project_name', type: 'varchar', nullable: true })
  projectName: string;

  /** Who was assigned when the request was approved. */
  @Column({ name: 'resource_id', type: 'varchar', nullable: true })
  resourceId: string;

  @Column({ name: 'resource_name', type: 'varchar', nullable: true })
  resourceName: string;

  /** The allocation created on approval. */
  @Column({ name: 'allocation_id', type: 'varchar', nullable: true })
  allocationId: string;

  @Column({ name: 'approved_by', type: 'varchar', nullable: true })
  approvedBy: string;

  @Column({ name: 'approved_at', type: 'timestamp', nullable: true })
  approvedAt: Date;

  @Column({ name: 'rejected_by', type: 'varchar', nullable: true })
  rejectedBy: string;

  @Column({ name: 'rejected_at', type: 'timestamp', nullable: true })
  rejectedAt: Date;

  @Column({ name: 'rejection_reason', type: 'text', nullable: true })
  rejectionReason: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
