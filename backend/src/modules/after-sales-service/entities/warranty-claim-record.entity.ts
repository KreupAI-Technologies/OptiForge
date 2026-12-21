import { randomUUID } from 'crypto';
import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { AfterSalesEvent, WarrantyRecord } from './warranty-record.entity';

/**
 * Warranty claim (warranty_claims).
 *
 *   submitted -> under_review -> approved -> closed
 *   submitted / under_review -> rejected
 *
 * A claim is only accepted when the failure date falls inside the warranty
 * period, the warranty is not void and its claim limit is not used up; the
 * approved amount is limited to what the coverage pays and the cap left.
 */
export const CLAIM_STATUSES = [
  'submitted',
  'under_review',
  'approved',
  'rejected',
  'closed',
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];
export const CLAIM_RESOLUTIONS = ['repair', 'replace', 'refund', 'credit_note'] as const;

@Index('warranty_claims_claimCode_companyId_key', ['claimCode', 'companyId'], { unique: true })
@Index('warranty_claims_claimNumber_companyId_key', ['claimNumber', 'companyId'], { unique: true })
@Index('IDX_warranty_claims_warranty', ['warrantyId'])
@Entity('warranty_claims')
export class WarrantyClaimRecord {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: 'text' })
  companyId: string;

  @Column({ type: 'text' })
  claimCode: string;

  @Column({ type: 'text' })
  claimNumber: string;

  @Column({ type: 'timestamp', precision: 3, default: () => 'now()' })
  claimDate: Date;

  @Column({ type: 'text' })
  warrantyId: string;

  @ManyToOne(() => WarrantyRecord, { onDelete: 'RESTRICT', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'warrantyId', foreignKeyConstraintName: 'warranty_claims_warrantyId_fkey' })
  warranty?: WarrantyRecord;

  @Column({ type: 'text', nullable: true })
  warrantyNumber: string | null;

  @Column({ type: 'text', nullable: true })
  serialNumber: string | null;

  @Column({ type: 'text', nullable: true })
  productName: string | null;

  @Column({ type: 'text', nullable: true })
  customerId: string | null;

  @Column({ type: 'text' })
  customerName: string;

  @Column({ type: 'text', nullable: true })
  customerContact: string | null;

  @Column({ type: 'text', nullable: true })
  serviceRequestId: string | null;

  /** When the product failed; must be inside the warranty period. */
  @Column({ type: 'timestamp', precision: 3, nullable: true })
  failureDate: Date | null;

  @Column({ type: 'text' })
  issueDescription: string;

  @Column({ type: 'text', nullable: true })
  problemReported: string | null;

  @Column({ type: 'text', nullable: true })
  defectType: string | null;

  @Column({ type: 'text', nullable: true })
  failureMode: string | null;

  @Column({ type: 'jsonb', nullable: true })
  attachments: unknown | null;

  @Column({ type: 'text', nullable: true })
  investigationNotes: string | null;

  @Column({ type: 'text', nullable: true })
  rootCause: string | null;

  @Column({ type: 'boolean', nullable: true })
  isManufacturerDefect: boolean | null;

  @Column({ type: 'text', nullable: true })
  resolutionType: string | null;

  @Column({ type: 'text', nullable: true })
  resolution: string | null;

  @Column({ type: 'jsonb', nullable: true })
  partsReplaced: Array<{
    partNumber?: string;
    description: string;
    quantity: number;
    unitPrice: number;
  }> | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  partsCost: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  laborCost: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  otherCosts: string | null;

  /** Claimed: parts + labour + other. */
  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  totalClaimValue: string | null;

  /** What the warranty's coverage pays of the claimed value. */
  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  coveredAmount: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  approvedAmount: string | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  submittedAt: Date | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  investigatedAt: Date | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  resolvedAt: Date | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  closedAt: Date | null;

  @Column({ type: 'text', default: 'submitted' })
  status: ClaimStatus;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string | null;

  @Column({ type: 'text', nullable: true })
  approvedBy: string | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  approvedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  approvalNotes: string | null;

  @Column({ type: 'text', nullable: true })
  vendorClaimNumber: string | null;

  @Column({ type: 'text', nullable: true })
  vendorClaimStatus: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  vendorClaimAmount: string | null;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  timeline: AfterSalesEvent[];

  @Column({ type: 'text', nullable: true })
  createdBy: string | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamp', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp', precision: 3 })
  updatedAt: Date;
}
