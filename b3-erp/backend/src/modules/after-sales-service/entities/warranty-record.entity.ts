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

/**
 * Product warranty (warranty_registrations).
 *
 *   active -> void (with a reason); active is shown as expired once the
 *   (extended) end date has passed. Extensions move the end date; a transfer
 *   moves the warranty to the new owner.
 */
export const WARRANTY_COVERAGE = ['comprehensive', 'parts_only', 'labor_only', 'limited'] as const;
export type WarrantyCoverage = (typeof WARRANTY_COVERAGE)[number];

export interface AfterSalesEvent {
  at: string;
  by: string;
  action: string;
  note?: string | null;
}

@Index('warranty_registrations_warrantyCode_companyId_key', ['warrantyCode', 'companyId'], {
  unique: true,
})
@Index('warranty_registrations_warrantyNumber_companyId_key', ['warrantyNumber', 'companyId'], {
  unique: true,
})
@Index('IDX_warranty_registrations_serial', ['companyId', 'serialNumber'])
@Entity('warranty_registrations')
export class WarrantyRecord {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: 'text' })
  companyId: string;

  @Column({ type: 'text' })
  warrantyCode: string;

  @Column({ type: 'text' })
  warrantyNumber: string;

  @Column({ type: 'text', nullable: true })
  equipmentId: string | null;

  @Column({ type: 'text' })
  serialNumber: string;

  @Column({ type: 'text', nullable: true })
  productId: string | null;

  @Column({ type: 'text', nullable: true })
  productCode: string | null;

  @Column({ type: 'text' })
  productName: string;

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

  @Column({ type: 'timestamp', precision: 3 })
  purchaseDate: Date;

  @Column({ type: 'text', nullable: true })
  purchaseInvoice: string | null;

  @Column({ type: 'text', nullable: true })
  dealerName: string | null;

  @Column({ type: 'text', nullable: true })
  dealerCode: string | null;

  @Column({ type: 'text', nullable: true })
  warrantyTypeId: string | null;

  /** standard, extended, manufacturer, ... */
  @Column({ type: 'text', nullable: true })
  warrantyTypeName: string | null;

  @Column({ type: 'timestamp', precision: 3 })
  warrantyStartDate: Date;

  @Column({ type: 'timestamp', precision: 3 })
  warrantyEndDate: Date;

  @Column({ type: 'int' })
  durationMonths: number;

  @Column({ type: 'text' })
  coverageType: WarrantyCoverage;

  @Column({ type: 'int', nullable: true })
  maxClaimsAllowed: number | null;

  /** Approved claims. */
  @Column({ type: 'int', default: 0 })
  claimsUsed: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  maxClaimAmount: string | null;

  /** Approved claim value so far. */
  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  amountClaimed: string | null;

  @Column({ type: 'text', nullable: true })
  extendedWarrantyId: string | null;

  /** End date after extensions; the warranty covers until this when set. */
  @Column({ type: 'timestamp', precision: 3, nullable: true })
  extendedWarrantyEnd: Date | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  extensionCost: string | null;

  @Column({ type: 'boolean', default: true })
  termsAccepted: boolean;

  @Column({ type: 'text', array: true, nullable: true })
  exclusions: string[] | null;

  /** active | void (expired is derived from the end date). */
  @Column({ type: 'text', default: 'active' })
  status: string;

  @Column({ type: 'text', nullable: true })
  voidReason: string | null;

  @Column({ type: 'boolean', default: false })
  isTransferred: boolean;

  @Column({ type: 'text', nullable: true })
  transferredFrom: string | null;

  @Column({ type: 'text', nullable: true })
  transferredTo: string | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  transferDate: Date | null;

  @Column({ type: 'timestamp', precision: 3, default: () => 'now()' })
  registrationDate: Date;

  @Column({ type: 'text', nullable: true })
  registeredBy: string | null;

  @Column({ type: 'text', nullable: true })
  remarks: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  timeline: AfterSalesEvent[];

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ type: 'timestamp', precision: 3 })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamp', precision: 3 })
  updatedAt: Date;
}
