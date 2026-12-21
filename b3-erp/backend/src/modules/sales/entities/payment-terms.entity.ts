import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

export enum PaymentTermsStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

@Unique('UQ_sales_payment_terms_company_code', ['companyId', 'code'])
/** At most one default per company (migration SalesPaymentTermsDefault). */
@Index('UQ_sales_payment_terms_default', ['companyId'], { unique: true, where: '"isDefault"' })
@Entity('sales_payment_terms')
export class PaymentTerms {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({})
  code: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'int', default: 0 })
  dueDays: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  discountPercent: number;

  @Column({ type: 'int', default: 0 })
  discountDays: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  advancePercent: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 100 })
  balancePercent: number;

  @Column({ type: 'varchar', nullable: true })
  balanceCondition: string;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({
    type: 'enum',
    enum: PaymentTermsStatus,
    default: PaymentTermsStatus.ACTIVE,
  })
  status: PaymentTermsStatus;

  @Column({ default: true })
  isSystem: boolean;

  /** The company's default terms for new quotations and orders (one per company). */
  @Column({ default: false })
  isDefault: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
