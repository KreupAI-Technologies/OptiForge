import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

export enum AdjustmentReasonType {
  POSITIVE = 'Positive',
  NEGATIVE = 'Negative',
  BOTH = 'Both',
}

export enum AdjustmentReasonStatus {
  ACTIVE = 'Active',
  INACTIVE = 'Inactive',
}

@Unique('UQ_adjustment_reasons_company_code', ['companyId', 'code'])
@Entity('adjustment_reasons')
export class AdjustmentReason {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  code: string;

  @Column({ length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({
    type: 'varchar',
    length: 50,
    enum: AdjustmentReasonType,
    default: AdjustmentReasonType.BOTH,
  })
  reasonType: AdjustmentReasonType;

  @Column({
    type: 'varchar',
    length: 50,
    enum: AdjustmentReasonStatus,
    default: AdjustmentReasonStatus.ACTIVE,
  })
  status: AdjustmentReasonStatus;

  // GL Account for financial posting
  @Column({ type: 'varchar', nullable: true })
  expenseAccountId: string;

  @Column({ length: 255, nullable: true })
  expenseAccountName: string;

  @Column({ type: 'varchar', nullable: true })
  incomeAccountId: string;

  @Column({ length: 255, nullable: true })
  incomeAccountName: string;

  // Approval requirements
  @Column({ default: false })
  requiresApproval: boolean;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  approvalThreshold: number; // Amount above which approval is required

  // Sorting and display
  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ length: 50, nullable: true })
  icon: string;

  @Column({ length: 20, nullable: true })
  color: string;

  @Column({ nullable: true, length: 100 })
  createdBy: string;

  @Column({ nullable: true, length: 100 })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
