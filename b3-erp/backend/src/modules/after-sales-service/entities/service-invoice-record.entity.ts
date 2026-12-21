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
import { ServiceContractRecord } from './service-contract-record.entity';
import { AfterSalesEvent } from './warranty-record.entity';

/**
 * Service invoice (service_invoices): what to bill for a field visit, a
 * contract instalment or other service work.
 *
 *   draft -> posted (a draft sales invoice is raised in Finance) -> paid
 *   draft / posted (while Finance's invoice is still a draft) -> cancelled
 *
 * Finance owns the posted invoice; payment status is read back from it.
 */
export const SERVICE_INVOICE_TYPES = [
  'field_service',
  'contract',
  'installation',
  'service',
  'parts',
] as const;
export type ServiceInvoiceStatus = 'draft' | 'posted' | 'partially_paid' | 'paid' | 'cancelled';

export interface ServiceInvoiceLine {
  description: string;
  kind: 'labor' | 'parts' | 'travel' | 'contract' | 'other';
  partNumber?: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

@Index('service_invoices_invoiceCode_companyId_key', ['invoiceCode', 'companyId'], { unique: true })
@Index('service_invoices_invoiceNumber_companyId_key', ['invoiceNumber', 'companyId'], {
  unique: true,
})
@Index('IDX_service_invoices_company_status', ['companyId', 'status'])
@Entity('service_invoices')
export class ServiceInvoiceRecord {
  @PrimaryColumn({ type: 'text' })
  id: string;

  @BeforeInsert()
  assignId() {
    if (!this.id) this.id = randomUUID();
  }

  @Column({ type: 'text' })
  companyId: string;

  @Column({ type: 'text' })
  invoiceCode: string;

  @Column({ type: 'text' })
  invoiceNumber: string;

  @Column({ type: 'timestamp', precision: 3 })
  invoiceDate: Date;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  dueDate: Date | null;

  @Column({ type: 'text' })
  invoiceType: string;

  @Column({ type: 'text', nullable: true })
  customerId: string | null;

  @Column({ type: 'text' })
  customerName: string;

  @Column({ type: 'text', nullable: true })
  customerGst: string | null;

  @Column({ type: 'text', nullable: true })
  billingAddress: string | null;

  @Column({ type: 'text', nullable: true })
  serviceRequestId: string | null;

  @Column({ type: 'text', nullable: true })
  fieldJobId: string | null;

  @Column({ type: 'text', nullable: true })
  contractId: string | null;

  @ManyToOne(() => ServiceContractRecord, { onDelete: 'SET NULL', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'contractId', foreignKeyConstraintName: 'service_invoices_contractId_fkey' })
  contract?: ServiceContractRecord;

  @Column({ type: 'jsonb' })
  items: ServiceInvoiceLine[];

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  laborCharges: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  partsCharges: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  travelCharges: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  otherCharges: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  subtotal: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  discountPercent: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  discountAmount: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  taxableAmount: string;

  /** GST rate in percent; split CGST/SGST, or IGST for another state. */
  @Column({ type: 'decimal', precision: 5, scale: 2, default: 18 })
  taxRate: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  cgst: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  sgst: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, nullable: true })
  igst: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true })
  totalTax: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  totalAmount: string;

  @Column({ type: 'decimal', precision: 6, scale: 2, nullable: true })
  roundOff: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2 })
  grandTotal: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  amountPaid: string | null;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  balanceDue: string | null;

  @Column({ type: 'text', default: 'pending' })
  paymentStatus: string;

  @Column({ type: 'text', nullable: true })
  paymentTerms: string | null;

  @Column({ type: 'text', default: 'draft' })
  status: ServiceInvoiceStatus;

  /** The draft sales invoice raised in Finance. */
  @Column({ type: 'text', nullable: true })
  financeInvoiceId: string | null;

  @Column({ type: 'text', nullable: true })
  financeInvoiceNumber: string | null;

  @Column({ type: 'text', nullable: true })
  financeStatus: string | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  sentAt: Date | null;

  @Column({ type: 'timestamp', precision: 3, nullable: true })
  paidAt: Date | null;

  @Column({ type: 'text', nullable: true })
  cancellationReason: string | null;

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
