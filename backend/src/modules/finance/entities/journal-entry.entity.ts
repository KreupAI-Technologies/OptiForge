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
import { FinancialPeriod } from './financial-period.entity';
import { GeneralLedger } from './general-ledger.entity';

export enum JournalType {
  STANDARD = 'Standard',
  ADJUSTING = 'Adjusting',
  CLOSING = 'Closing',
  REVERSING = 'Reversing',
  ACCRUAL = 'Accrual',
  RECURRING = 'Recurring',
}

export enum JournalStatus {
  DRAFT = 'Draft',
  PENDING_APPROVAL = 'Pending Approval',
  APPROVED = 'Approved',
  POSTED = 'Posted',
  REVERSED = 'Reversed',
  REJECTED = 'Rejected',
}

@Unique('UQ_journal_entries_company_journalNumber', ['companyId', 'journalNumber'])
@Unique('UQ_journal_entries_company_source', ['companyId', 'sourceType', 'sourceId'])
@Entity('journal_entries')
export class JournalEntry {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  journalNumber: string; // e.g., JE-2024-001

  @Column({
    type: 'enum',
    enum: JournalType,
    default: JournalType.STANDARD,
  })
  journalType: JournalType;

  @Column()
  periodId: string;

  @ManyToOne(() => FinancialPeriod)
  @JoinColumn({ name: 'periodId' })
  period: FinancialPeriod;

  @Column({ type: 'date' })
  journalDate: Date;

  @Column({ type: 'date' })
  postingDate: Date;

  @Column({ type: 'text' })
  description: string;

  @Column({ nullable: true, length: 100 })
  referenceNumber: string;

  /** Document an automatic posting came from (e.g. 'Invoice'); one entry per document (GAP-14). */
  @Column({ type: 'varchar', length: 50, nullable: true })
  sourceType: string | null;

  @Column({ type: 'varchar', length: 36, nullable: true })
  sourceId: string | null;

  @Column({
    type: 'enum',
    enum: JournalStatus,
    default: JournalStatus.DRAFT,
  })
  status: JournalStatus;

  /** Contra, Payment, Receipt, Journal, Sales...; read through voucherTypeOf() (older rows have none). */
  @Column({ type: 'varchar', length: 30, nullable: true })
  voucherType: string | null;

  /** Only a Regular voucher counts in the books; see VoucherNature. */
  @Column({ type: 'varchar', length: 20, default: 'Regular' })
  voucherNature: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  chequeNumber: string | null;

  @Column({ type: 'date', nullable: true })
  chequeDate: Date | null;

  // Totals (for validation)
  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalDebit: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalCredit: number;

  @Column({ default: false })
  isBalanced: boolean;

  // Recurring journal settings
  @Column({ default: false })
  isRecurring: boolean;

  @Column({ nullable: true, length: 50 })
  recurrencePattern: string; // Monthly, Quarterly, Annually

  @Column({ type: 'date', nullable: true })
  recurrenceStartDate: Date;

  @Column({ type: 'date', nullable: true })
  recurrenceEndDate: Date;

  @Column({ type: 'int', nullable: true })
  recurrenceCount: number;

  @Column({ type: 'varchar', nullable: true })
  nextRecurrenceDate: Date;

  // Template
  @Column({ default: false })
  isTemplate: boolean;

  @Column({ nullable: true, length: 100 })
  templateName: string;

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

  // Posting
  @Column({ type: 'varchar', nullable: true })
  postedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  postedAt: Date;

  // Reversal
  @Column({ default: false })
  isReversed: boolean;

  @Column({ type: 'varchar', nullable: true })
  reversedBy: string;

  @Column({ type: 'timestamp', nullable: true })
  reversedAt: Date;

  @Column({ type: 'varchar', nullable: true })
  reversalJournalId: string;

  // Attachments
  @Column({ type: 'json', nullable: true })
  attachments: {
    fileName: string;
    fileUrl: string;
    uploadedBy: string;
    uploadedAt: Date;
  }[];

  // Notes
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

  // Relations
  @OneToMany(() => JournalEntryLine, (line) => line.journalEntry, {
    cascade: true,
  })
  lines: JournalEntryLine[];
}

@Entity('journal_entry_lines')
export class JournalEntryLine {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  journalEntryId: string;

  @ManyToOne(() => JournalEntry, (journal) => journal.lines, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'journalEntryId' })
  journalEntry: JournalEntry;

  @Column({ type: 'int' })
  lineNumber: number;

  @Column()
  accountId: string;

  @Column({ type: 'text' })
  description: string;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  debitAmount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  creditAmount: number;

  // Multi-dimensional accounting
  @Column({ nullable: true, length: 100 })
  costCenter: string;

  @Column({ nullable: true, length: 100 })
  department: string;

  @Column({ nullable: true, length: 100 })
  project: string;

  @Column({ nullable: true, length: 100 })
  location: string;

  // Party information
  @Column({ type: 'varchar', nullable: true })
  partyId: string;

  @Column({ nullable: true, length: 255 })
  partyName: string;

  @Column({ nullable: true, length: 50 })
  partyType: string;

  // Tax information
  @Column({ type: 'varchar', nullable: true })
  taxId: string;

  @Column({ type: 'decimal', precision: 5, scale: 2, nullable: true })
  taxRate: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, nullable: true })
  taxAmount: number;

  // Reference to General Ledger entry
  @Column({ type: 'varchar', nullable: true })
  generalLedgerId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
