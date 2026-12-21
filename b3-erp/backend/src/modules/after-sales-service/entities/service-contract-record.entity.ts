import { randomUUID } from 'crypto';
import {
  BeforeInsert,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { AfterSalesEvent } from './warranty-record.entity';

/**
 * Service contract, AMC / CMC (service_contracts).
 *
 *   draft -> active <-> suspended -> terminated
 *   active (past its end date) is shown as expired; renew creates the next
 *   period as a draft, and activating it marks this one renewed.
 */
export const CONTRACT_TYPES = [
  'amc',
  'cmc',
  'pay_per_visit',
  'parts_and_labor',
  'extended_warranty',
] as const;
export const CONTRACT_COVERAGE = [
  'comprehensive',
  'labor_only',
  'parts_only',
  'preventive_only',
] as const;
export const BILLING_FREQUENCIES = [
  'upfront',
  'monthly',
  'quarterly',
  'half_yearly',
  'annual',
] as const;
export type ContractStatus = 'draft' | 'active' | 'suspended' | 'terminated' | 'renewed';

@Index('service_contracts_contractCode_companyId_key', ['contractCode', 'companyId'], {
  unique: true,
})
@Index('service_contracts_contractNumber_companyId_key', ['contractNumber', 'companyId'], {
  unique: true,
})
@Index('IDX_service_contracts_customer', ['companyId', 'customerId'])
@Entity('service_contracts')
export class ServiceContractRecord {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: 'text' })
  companyId: string;

  @Column({ type: 'text' })
  contractCode: string;

  @Column({ type: 'text' })
  contractNumber: string;

  @Column({ type: 'text' })
  contractType: string;

  @Column({ type: 'text', nullable: true })
  customerId: string | null;

  @Column({ type: 'text' })
  customerName: string;

  @Column({ type: 'text', nullable: true })
  customerContact: string | null;

  @Column({ type: 'text', nullable: true })
  customerEmail: string | null;

  @Column({ type: 'text', nullable: true })
  customerPhone: string | null;

  @Column({ type: 'text', nullable: true })
  billingAddress: string | null;

  @Column({ type: 'timestamp', precision: 3 })
  startDate: Date;

  @Column({ type: 'timestamp', precision: 3 })
  endDate: Date;

  @Column({ type: 'int' })
  durationMonths: number;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  renewalDate: Date | null;

  @Column({ type: 'text' })
  coverageType: string;

  /** Covered visits in the period; null = unlimited. */
  @Column({ type: 'int', nullable: true })
  visitsIncluded: number | null;

  @Column({ type: 'int', default: 0 })
  visitsUsed: number;

  @Column({ type: 'int', nullable: true })
  responseTimeHours: number | null;

  @Column({ type: 'int', nullable: true })
  resolutionTimeHours: number | null;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  contractValue: string;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  taxAmount: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  totalAmount: string;

  @Column({ type: 'text', nullable: true })
  paymentTerms: string | null;

  @Column({ type: 'text', nullable: true })
  billingFrequency: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  amountPaid: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  balanceDue: string | null;

  /** Billed so far (draft invoices raised for the contract). */
  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  amountBilled: string;

  @Column({ type: 'text', nullable: true })
  termsAndConditions: string | null;

  @Column({ type: 'text', array: true, nullable: true })
  exclusions: string[] | null;

  @Column({ type: 'text', array: true, nullable: true })
  inclusions: string[] | null;

  @Column({ type: 'text', nullable: true })
  specialConditions: string | null;

  @Column({ type: 'text', default: 'draft' })
  status: ContractStatus;

  @Column({ type: 'text', nullable: true })
  approvedBy: string | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  approvedAt: Date | null;

  @Column({ type: 'boolean', default: false })
  autoRenewal: boolean;

  /** Days before the end date to remind. */
  @Column({ type: 'int', nullable: true })
  renewalReminder: number | null;

  @Column({ type: 'text', nullable: true })
  renewedFromId: string | null;

  @Column({ type: 'text', nullable: true })
  renewedToId: string | null;

  @Column({ type: 'text', nullable: true })
  statusReason: string | null;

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
