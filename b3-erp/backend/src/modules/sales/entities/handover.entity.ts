import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Sales-to-project handover. Sales prepares the package (Pending), submits it
 * (Submitted), and the project team accepts it, which creates the project
 * (Accepted), or sends it back with a reason (Rejected, then resubmitted).
 */
export const HANDOVER_STATUSES = ['Pending', 'Submitted', 'Accepted', 'Rejected'] as const;
export type HandoverStatusName = (typeof HANDOVER_STATUSES)[number];

@Index('UQ_sales_handovers_company_order', ['companyId', 'orderId'], {
  unique: true,
  where: '"orderId" IS NOT NULL',
})
@Entity('sales_handovers')
export class Handover {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: true })
  companyId: string;

  @Column({ type: 'varchar' })
  handoverNumber: string;

  @Column({ type: 'varchar', nullable: true })
  projectNumber: string;

  @Column({ type: 'varchar' })
  projectName: string;

  @Column({ type: 'varchar', nullable: true })
  customer: string;

  @Column({ type: 'varchar', nullable: true })
  salesPerson: string;

  @Column({ type: 'varchar', nullable: true })
  projectManager: string;

  @Column({ type: 'date', nullable: true })
  handoverDate: Date;

  @Column({ type: 'varchar', default: 'Pending' })
  status: string;

  @Column({ type: 'int', default: 0 })
  completionPercentage: number;

  @Column({ type: 'int', default: 0 })
  documentsAttached: number;

  @Column({ type: 'int', default: 0 })
  requiredDocuments: number;

  @Column({ type: 'date', nullable: true })
  clientRequestDate: Date;

  /** The sales order being handed over. */
  @Column({ type: 'varchar', nullable: true })
  orderId: string;

  @Column({ type: 'varchar', nullable: true })
  orderNumber: string;

  /** The project created when the handover is accepted. */
  @Column({ type: 'varchar', nullable: true })
  projectId: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  contractValue: number;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ type: 'varchar', nullable: true })
  createdBy: string;

  @Column({ type: 'timestamp', nullable: true })
  submittedAt: Date;

  @Column({ type: 'varchar', nullable: true })
  submittedBy: string;

  /** Accepted by the project team (another user than the submitter). */
  @Column({ type: 'timestamp', nullable: true })
  approvedAt: Date;

  @Column({ type: 'varchar', nullable: true })
  approvedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  rejectedAt: Date;

  @Column({ type: 'varchar', nullable: true })
  rejectedBy: string;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
