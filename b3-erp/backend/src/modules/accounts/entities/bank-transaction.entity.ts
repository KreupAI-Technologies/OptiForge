import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BankAccount } from './bank-account.entity';

@Entity('bank_transactions')
export class BankTransaction {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    bankAccountId: string;

    @ManyToOne(() => BankAccount)
    @JoinColumn({ name: 'bankAccountId' })
    bankAccount: BankAccount;

    @Column({ type: 'date' })
    transactionDate: Date;

    @Column()
    description: string;

    @Column({ type: 'varchar', nullable: true })
    referenceNumber: string;

    @Column('decimal', { precision: 15, scale: 2, default: 0 })
    debit: number;

    @Column('decimal', { precision: 15, scale: 2, default: 0 })
    credit: number;

    @Column('decimal', { precision: 15, scale: 2 })
    balance: number;

    @Column({ default: false })
    reconciled: boolean;

    @Column({ type: 'date', nullable: true })
    reconciledDate: Date | null;

    @Column({ type: 'varchar', nullable: true })
    reconciledBy: string;

    @Column({ type: 'varchar', nullable: true })
    statementLineId: string;

    @Column({ type: 'uuid', nullable: true })
    journalEntryId: string | null;

    @CreateDateColumn()
    createdAt: Date;
}
