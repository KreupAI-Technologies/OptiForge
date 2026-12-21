import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';

export enum CreditRequestStatus {
  PENDING = 'Pending',
  APPROVED = 'Approved',
  REJECTED = 'Rejected',
  CANCELLED = 'Cancelled',
}

/**
 * A request to change a customer's credit limit (GAP-23). Someone other than
 * the requester approves it; approval writes the new limit.
 */
@Unique('UQ_finance_credit_limit_requests_company_number', ['companyId', 'requestNumber'])
@Entity('finance_credit_limit_requests')
export class CreditLimitRequest {
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  requestNumber: string;

  @Index()
  @Column({ type: 'uuid' })
  creditLimitId: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  customerId: string | null;

  @Column({ length: 255 })
  customerName: string;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  currentLimit: number;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  requestedLimit: number;

  @Column({ type: 'text' })
  justification: string;

  @Column({ length: 20, default: 'normal' })
  urgency: string;

  @Column({ type: 'varchar', length: 20, default: CreditRequestStatus.PENDING })
  status: CreditRequestStatus;

  @Column({ type: 'varchar', length: 100, nullable: true })
  requestedBy: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  decidedBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  decidedAt: Date | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  approvedLimit: number | null;

  @Column({ type: 'date', nullable: true })
  effectiveDate: string | null;

  @Column({ type: 'text', nullable: true })
  decisionNotes: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
