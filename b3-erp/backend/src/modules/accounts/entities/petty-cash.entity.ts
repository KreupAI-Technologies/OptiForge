import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('petty_cash')
export class PettyCash {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    custodian: string; // Employee ID

    @Column('decimal', { precision: 10, scale: 2 })
    amount: number;

    @Column({ type: 'date' })
    date: Date;

    @Column()
    purpose: string;

    @Column()
    category: string;

    @Column({ type: 'varchar', nullable: true })
    receiptNumber: string;

    @Column({ type: 'varchar', nullable: true })
    approvedBy: string;

    @Column({ type: 'enum', enum: ['pending', 'approved', 'rejected'], default: 'pending' })
    status: string;

    @Column({ type: 'varchar', nullable: true })
    remarks: string;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
