import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export interface EngagementActionItem {
  id: string;
  text: string;
  owner?: string | null;
  dueDate?: string | null;
  done: boolean;
  doneAt?: string | null;
}

/**
 * A supplier relationship engagement: a quarterly business review, meeting,
 * performance review, audit, training, development plan, satisfaction survey
 * or supplier event. Scheduled, then completed with its outcome (and a score
 * for reviews and surveys) or cancelled; action items are tracked on it.
 */
@Entity('procurement_supplier_engagements')
@Index('IDX_supplier_engagements_company_status', ['companyId', 'status'])
@Index('IDX_supplier_engagements_company_supplier', ['companyId', 'supplierId'])
export class SupplierEngagement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 100 })
  companyId: string;

  // qbr | meeting | review | audit | training | development | survey | event
  @Column({ type: 'varchar', length: 20 })
  type: string;

  /** Empty for events open to several suppliers. */
  @Column({ type: 'varchar', length: 100, nullable: true })
  supplierId: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  supplierName: string | null;

  @Column({ type: 'varchar', length: 255 })
  subject: string;

  @Column({ type: 'date' })
  scheduledDate: string;

  // scheduled | completed | cancelled
  @Column({ type: 'varchar', length: 20, default: 'scheduled' })
  status: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  attendees: string[];

  @Column({ type: 'text', nullable: true })
  agenda: string | null;

  @Column({ type: 'text', nullable: true })
  outcome: string | null;

  /** 0..100, recorded for reviews and surveys. */
  @Column({ type: 'int', nullable: true })
  score: number | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  actionItems: EngagementActionItem[];

  @Column({ type: 'text', nullable: true })
  cancelReason: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  createdBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  completedBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
