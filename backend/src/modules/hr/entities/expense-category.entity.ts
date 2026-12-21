import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Expense category of a company with its claim policy. Claims name their
 * category in `hr_expense_claims.category`; submitting a claim checks it
 * against the category's policy (active, cap, receipt, submission window).
 */
@Entity('hr_expense_categories')
@Index('IDX_hr_expense_categories_companyId', ['companyId'])
@Index('UQ_hr_expense_categories_company_name', ['companyId', 'name'], { unique: true })
export class ExpenseCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  companyId: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  /** Highest amount one claim in this category may ask for; null = no cap. */
  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  maxAmount: number | null;

  @Column({ type: 'boolean', default: true })
  requiresReceipt: boolean;

  /** Receipt needed only above this amount; null = always (when requiresReceipt). */
  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  receiptThreshold: number | null;

  /** Days after the bill date within which the claim must be submitted; null = no limit. */
  @Column({ type: 'int', nullable: true })
  submissionWindowDays: number | null;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
