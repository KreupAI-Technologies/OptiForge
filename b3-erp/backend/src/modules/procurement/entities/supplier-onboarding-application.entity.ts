import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export interface OnboardingDocument {
  name: string;
  required: boolean;
  /** pending | requested | received | verified | rejected */
  status: string;
  reference?: string | null;
  expiryDate?: string | null;
  updatedAt?: string | null;
  updatedBy?: string | null;
}

export interface OnboardingHistoryEntry {
  from: string | null;
  to: string;
  at: string;
  by: string | null;
  notes?: string | null;
}

/**
 * A prospective supplier's onboarding application. It moves through
 * submitted -> screening -> documentation -> verification -> approval and ends
 * approved (a vendor is created through the vendor service and linked by
 * vendorId) or rejected.
 */
@Entity('procurement_supplier_onboarding')
@Index('IDX_supplier_onboarding_company_status', ['companyId', 'status'])
@Index('IDX_supplier_onboarding_company_number', ['companyId', 'applicationNumber'], {
  unique: true,
})
export class SupplierOnboardingApplication {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  companyId: string;

  @Column({ type: 'varchar', length: 50 })
  applicationNumber: string;

  @Column({ type: 'varchar', length: 255 })
  companyName: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  contactName: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  category: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  gstNumber: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  panNumber: string | null;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  // high | medium | low
  @Column({ type: 'varchar', length: 10, default: 'medium' })
  priority: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  assignedTo: string | null;

  /** 0 (low risk) .. 100 (high risk), set during verification. */
  @Column({ type: 'int', nullable: true })
  riskScore: number | null;

  // submitted | screening | documentation | verification | approval | approved | rejected
  @Column({ type: 'varchar', length: 20, default: 'submitted' })
  status: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  documents: OnboardingDocument[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  history: OnboardingHistoryEntry[];

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string | null;

  /** The vendor master record created on approval. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  vendorId: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  createdBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  decidedAt: Date | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  decidedBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
