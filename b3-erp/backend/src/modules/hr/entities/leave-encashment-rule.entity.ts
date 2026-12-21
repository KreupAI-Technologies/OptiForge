import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { ExpenseApprovalLevel } from './expense-approval-rule.entity';

/**
 * Approval workflow for leave encashment: requests whose amount falls in
 * [minAmount, maxAmount] are approved level by level, each by a holder of
 * that level's RBAC role. Requests no rule matches need one approval by
 * someone other than who raised them.
 */
@Entity('hr_leave_encashment_rules')
@Index('IDX_hr_leave_encashment_rules_companyId', ['companyId'])
export class LeaveEncashmentRule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  companyId: string;

  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  minAmount: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, nullable: true })
  maxAmount: number | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  levels: ExpenseApprovalLevel[];

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
