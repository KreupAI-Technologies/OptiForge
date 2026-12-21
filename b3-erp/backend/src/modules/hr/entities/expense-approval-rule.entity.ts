import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export interface ExpenseApprovalLevel {
  level: number;
  /** RBAC role (it_roles code or name) whose holders approve this level. */
  role: string;
}

/**
 * Approval matrix row: claims of `category` (null = any category) whose
 * amount falls in [minAmount, maxAmount] need one approval per level, in
 * order, each by a holder of that level's role.
 */
@Entity('hr_expense_approval_rules')
@Index('IDX_hr_expense_approval_rules_companyId', ['companyId'])
export class ExpenseApprovalRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  companyId: string;

  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  category: string | null;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  minAmount: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  maxAmount: number | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  levels: ExpenseApprovalLevel[];

  /** The claim's description must explain the expense. */
  @Column({ type: 'boolean', default: false })
  requireJustification: boolean;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
