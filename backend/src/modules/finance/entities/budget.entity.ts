import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
  Index,
  Unique,
} from 'typeorm';
import { FinancialYear } from './financial-period.entity';

export enum BudgetType {
  OPERATING = 'Operating Budget',
  CAPITAL = 'Capital Budget',
  CASH = 'Cash Budget',
  MASTER = 'Master Budget',
}

export enum BudgetStatus {
  DRAFT = 'Draft',
  SUBMITTED = 'Submitted',
  APPROVED = 'Approved',
  ACTIVE = 'Active',
  CLOSED = 'Closed',
  REVISED = 'Revised',
}

@Unique('UQ_budgets_company_budgetCode', ['companyId', 'budgetCode'])
@Entity('budgets')
export class Budget {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  budgetCode: string;

  @Column({ length: 255 })
  budgetName: string;

  @Column()
  financialYearId: string;

  @ManyToOne(() => FinancialYear)
  @JoinColumn({ name: 'financialYearId' })
  financialYear: FinancialYear;

  @Column({
    type: 'varchar',
    length: 50,
    enum: BudgetType,
  })
  budgetType: BudgetType;

  @Column({ type: 'date' })
  startDate: Date;

  @Column({ type: 'date' })
  endDate: Date;

  @Column({
    type: 'varchar',
    length: 50,
    enum: BudgetStatus,
    default: BudgetStatus.DRAFT,
  })
  status: BudgetStatus;

  // Organizational dimension
  @Column({ nullable: true, length: 100 })
  department: string;

  @Column({ nullable: true, length: 100 })
  costCenter: string;

  @Column({ nullable: true, length: 100 })
  project: string;

  @Column({ nullable: true, length: 100 })
  location: string;

  // Totals
  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalBudgetedAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalActualAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalVariance: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  utilizationPercentage: number;

  @Column({ type: 'text', nullable: true })
  description: string;

  // Approval workflow
  @Column({ type: 'varchar', nullable: true })
  submittedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  submittedAt: Date;

  @Column({ type: 'varchar', nullable: true })
  approvedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  approvedAt: Date;

  @Column({ type: 'varchar', nullable: true })
  rejectedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  rejectedAt: Date;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string;

  // Revision tracking
  @Column({ type: 'int', default: 1 })
  version: number;

  @Column({ type: 'varchar', nullable: true })
  previousVersionId: string;

  @Column({ type: 'text', nullable: true })
  revisionNotes: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ nullable: true, length: 100 })
  createdBy: string;

  @Column({ nullable: true, length: 100 })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => BudgetLine, (line) => line.budget, { cascade: true })
  lines: BudgetLine[];
}

@Entity('budget_lines')
export class BudgetLine {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  budgetId: string;

  @ManyToOne(() => Budget, (budget) => budget.lines, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'budgetId' })
  budget: Budget;

  @Column()
  accountId: string; // Link to Chart of Accounts

  @Column({ length: 255 })
  accountName: string;

  @Column({ length: 50 })
  accountCode: string;

  // Period-wise budgets (Monthly/Quarterly)
  @Column({ type: 'json', nullable: true })
  periodWiseBudget: {
    periodId: string;
    periodName: string;
    budgetedAmount: number;
    actualAmount: number;
    variance: number;
  }[];

  // Annual total
  @Column({ type: 'decimal', precision: 15, scale: 2 })
  annualBudgetedAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  annualActualAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  annualVariance: number;

  @Column({ type: 'decimal', precision: 5, scale: 2, default: 0 })
  utilizationPercentage: number;

  // Classification
  @Column({ nullable: true, length: 100 })
  costCenter: string;

  @Column({ nullable: true, length: 100 })
  department: string;

  @Column({ nullable: true, length: 100 })
  project: string;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
