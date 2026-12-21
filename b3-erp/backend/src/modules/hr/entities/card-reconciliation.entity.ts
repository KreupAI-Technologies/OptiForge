import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * One corporate card's monthly statement checked against the transactions
 * recorded for it: in_progress while transactions await approval, issues
 * when the totals differ or spends were rejected (to recover from the
 * cardholder), completed when everything matches.
 */
@Entity('hr_card_reconciliations')
@Index('UQ_hr_card_reconciliations_card_period', ['companyId', 'cardNumber', 'period'], {
  unique: true,
})
export class CardReconciliation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  companyId: string;

  @Column({ type: 'varchar' })
  reconciliationNumber: string;

  @Column({ type: 'varchar' })
  cardNumber: string;

  @Column({ type: 'varchar', nullable: true })
  cardholderName: string | null;

  @Column({ type: 'varchar', nullable: true })
  employeeCode: string | null;

  @Column({ type: 'varchar', nullable: true })
  department: string | null;

  /** Statement month, YYYY-MM. */
  @Column({ type: 'varchar', length: 7 })
  period: string;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  statementAmount: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  recordedAmount: number;

  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  difference: number;

  @Column({ type: 'int', default: 0 })
  transactions: number;

  @Column({ type: 'int', default: 0 })
  reconciled: number;

  @Column({ type: 'int', default: 0 })
  pending: number;

  @Column({ type: 'int', default: 0 })
  discrepancies: number;

  /** Rejected (personal / unauthorised) spend to recover from the cardholder. */
  @Column({ type: 'numeric', precision: 14, scale: 2, default: 0 })
  recoverableAmount: number;

  @Column({ type: 'varchar', default: 'in_progress' })
  status: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', nullable: true })
  reconciledBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  reconciledAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
