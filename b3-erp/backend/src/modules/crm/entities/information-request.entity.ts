import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * A customer's or lead's request for information (product details, pricing,
 * technical data, documents, compliance certificates ...).
 *
 *   new -> in_progress (assigned / started) <-> awaiting_customer
 *   in_progress -> responded (the answer is recorded and logged on the
 *   customer's interaction timeline) -> closed, or reopened -> in_progress
 *   any open state -> cancelled (with a reason)
 */
export const INFORMATION_REQUEST_STATUSES = [
  'new',
  'in_progress',
  'awaiting_customer',
  'responded',
  'closed',
  'cancelled',
] as const;
export type InformationRequestStatus = (typeof INFORMATION_REQUEST_STATUSES)[number];

export const INFORMATION_REQUEST_TYPES = [
  'product_info',
  'pricing',
  'technical',
  'documentation',
  'compliance',
  'delivery',
  'other',
] as const;

export const INFORMATION_REQUEST_PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export type InformationRequestPriority = (typeof INFORMATION_REQUEST_PRIORITIES)[number];

export interface InformationRequestEvent {
  at: string;
  by: string;
  action: string;
  from?: string;
  to?: string;
  note?: string;
}

@Index('UQ_crm_information_requests_company_number', ['companyId', 'requestNumber'], {
  unique: true,
})
@Entity('crm_information_requests')
export class InformationRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: true })
  companyId: string;

  @Column({ type: 'varchar' })
  requestNumber: string;

  @Column({ type: 'varchar' })
  subject: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', default: 'product_info' })
  requestType: string;

  @Column({ type: 'varchar', default: 'email' })
  channel: string;

  @Column({ type: 'varchar', default: 'medium' })
  priority: InformationRequestPriority;

  @Column({ type: 'varchar', default: 'new' })
  status: InformationRequestStatus;

  @Index('IDX_crm_information_requests_customer')
  @Column({ type: 'varchar', nullable: true })
  customerId: string | null;

  @Column({ type: 'varchar', nullable: true })
  customerName: string | null;

  @Column({ type: 'varchar', nullable: true })
  leadId: string | null;

  @Column({ type: 'varchar', nullable: true })
  leadName: string | null;

  @Column({ type: 'varchar', nullable: true })
  contactName: string | null;

  @Column({ type: 'varchar', nullable: true })
  contactEmail: string | null;

  @Column({ type: 'varchar', nullable: true })
  contactPhone: string | null;

  @Column({ type: 'varchar', nullable: true })
  assignedTo: string | null;

  @Column({ type: 'date', nullable: true })
  dueDate: string | null;

  @Column({ type: 'text', nullable: true })
  response: string | null;

  @Column({ type: 'timestamp', nullable: true })
  respondedAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  respondedBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  closedAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  closedBy: string | null;

  @Column({ type: 'text', nullable: true })
  cancelReason: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  history: InformationRequestEvent[];

  @Column({ type: 'varchar', nullable: true })
  createdBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
