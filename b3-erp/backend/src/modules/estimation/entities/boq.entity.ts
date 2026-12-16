import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index, Unique } from 'typeorm';

export enum BOQStatus {
    DRAFT = 'Draft',
    UNDER_REVIEW = 'Under Review',
    APPROVED = 'Approved',
    REJECTED = 'Rejected',
}

@Unique('UQ_estimation_boqs_company_boqNumber', ['companyId', 'boqNumber'])
@Entity('estimation_boqs')
export class BOQ {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({})
    boqNumber: string;

    @Column()
    projectName: string;

    @Column()
    clientName: string;

    @Column()
    projectLocation: string;

    @Column({ type: 'varchar', nullable: true })
    projectDuration: string;

    @Column({ default: 'USD' })
    currency: string;

    @Column({ type: 'float', default: 0 })
    estimatedValue: number;

    @Column({ type: 'text', nullable: true })
    notes: string;

    @Column({
        type: 'enum',
        enum: BOQStatus,
        default: BOQStatus.DRAFT,
    })
    status: BOQStatus;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}

@Entity('estimation_boq_items')
export class BOQItem {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    boqId: string;

    @Column()
    itemNo: string;

    @Column()
    description: string;

    @Column()
    unit: string;

    @Column({ type: 'float' })
    quantity: number;

    @Column({ type: 'float' })
    unitRate: number;

    @Column({ type: 'float' })
    totalAmount: number;

    @Column({ type: 'text', nullable: true })
    specifications: string;

    @Column()
    category: string;

    @ManyToOne(() => BOQ, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'boqId' })
    boq: BOQ;
}
