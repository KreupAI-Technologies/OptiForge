import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type SpareRequestStatus = 'Pending Approval' | 'Approved' | 'Rejected';

/**
 * An urgent spare part asked for from site. Approval raises an emergency
 * purchase requisition in procurement for it.
 */
@Entity('project_spare_requests')
@Index('IDX_project_spare_requests_company_project', ['companyId', 'projectId'])
export class ProjectSpareRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 30 })
  requestNumber: string;

  @Column({ type: 'varchar', length: 36 })
  projectId: string;

  /** The inventory item, when picked from the item master. */
  @Column({ type: 'varchar', length: 36, nullable: true })
  itemId: string | null;

  @Column({ type: 'varchar', length: 100 })
  partCode: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  partName: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 3 })
  quantity: number;

  @Column({ type: 'varchar', length: 20, nullable: true })
  uom: string | null;

  @Column({ type: 'varchar', length: 20, default: 'High' })
  urgency: string;

  @Column({ type: 'text', nullable: true })
  reason: string | null;

  @Column({ type: 'varchar', length: 20, default: 'Pending Approval' })
  status: SpareRequestStatus;

  /** Username of who asked (the separation-of-duties check compares it with the approver). */
  @Column({ type: 'varchar', length: 100, nullable: true })
  requestedBy: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  approvedBy: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  decidedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  purchaseRequisitionId: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  purchaseRequisitionNumber: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
