import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
  Unique,
} from 'typeorm';
import { SalarySlip } from './salary-slip.entity';

export enum PayrollStatus {
  DRAFT = 'Draft',
  PROCESSING = 'Processing',
  PROCESSED = 'Processed',
  VERIFIED = 'Verified',
  APPROVED = 'Approved',
  POSTED = 'Posted',
  PAID = 'Paid',
  CANCELLED = 'Cancelled',
}

export enum PayrollPeriod {
  MONTHLY = 'Monthly',
  WEEKLY = 'Weekly',
  BIWEEKLY = 'Biweekly',
  SEMIMONTHLY = 'Semi-monthly',
}

@Unique('UQ_hr_payrolls_company_payrollNumber', ['companyId', 'payrollNumber'])
@Entity('hr_payrolls')
export class Payroll {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  payrollNumber: string;

  @Column({ length: 100 })
  title: string;

  @Column({
    type: 'enum',
    enum: PayrollPeriod,
    default: PayrollPeriod.MONTHLY,
  })
  period: PayrollPeriod;

  @Column({ type: 'int' })
  month: number;

  @Column({ type: 'int' })
  year: number;

  @Column({ type: 'date' })
  startDate: Date;

  @Column({ type: 'date' })
  endDate: Date;

  @Column({ type: 'date' })
  paymentDate: Date;

  @Column({ type: 'int', default: 0 })
  totalEmployees: number;

  @Column({ type: 'int', default: 0 })
  processedEmployees: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalGrossSalary: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalDeductions: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalNetSalary: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalEmployerContributions: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalCTC: number;

  @Column({
    type: 'enum',
    enum: PayrollStatus,
    default: PayrollStatus.DRAFT,
  })
  status: PayrollStatus;

  @Column({ type: 'simple-array', nullable: true })
  includedDepartments: string[];

  @Column({ type: 'simple-array', nullable: true })
  excludedEmployees: string[];

  @Column({ default: false })
  isPosted: boolean;

  @Column({ type: 'varchar', nullable: true })
  journalEntryId: string;

  @Column({ type: 'timestamp', nullable: true })
  postedAt: Date;

  @Column({ type: 'varchar', nullable: true })
  postedBy: string;

  @Column({ default: false })
  isPaid: boolean;

  @Column({ type: 'timestamp', nullable: true })
  paidAt: Date;

  @Column({ type: 'varchar', nullable: true })
  paidBy: string;

  @Column({ type: 'varchar', nullable: true })
  paymentReferenceNumber: string;

  @Column({ type: 'varchar', nullable: true })
  bankTransactionId: string;

  @Column({ type: 'varchar', nullable: true })
  processedBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  processedAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  verifiedBy: string | null;

  @Column({ type: 'timestamp', nullable: true })
  verifiedAt: Date | null;

  @Column({ type: 'varchar', nullable: true })
  approvedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  approvedAt: Date;

  @Column({ type: 'text', nullable: true })
  remarks: string;

  @Column({ type: 'json', nullable: true })
  summary: Record<string, any> | null;

  @Column({ type: 'json', nullable: true })
  metadata: Record<string, any>;

  @Column({ nullable: true, length: 100 })
  createdBy: string;

  @Column({ nullable: true, length: 100 })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => SalarySlip, (slip) => slip.payroll)
  salarySlips: SalarySlip[];
}
