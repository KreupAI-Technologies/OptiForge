
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, OneToMany, JoinColumn, Index } from 'typeorm';
import { Project } from './project.entity';
import { BOQItem } from './boq-item.entity';

@Entity('boqs')
export class BOQ {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    projectId: string;

    @ManyToOne(() => Project)
    @JoinColumn({ name: 'projectId' })
    project: Project;

    @Column({ type: 'varchar', nullable: true })
    name: string;

    @Column({ default: 'draft' })
    status: string; // draft, pending_approval, approved, rejected

    @Column('decimal', { precision: 10, scale: 2, default: 0 })
    totalAmount: number;

    @OneToMany(() => BOQItem, item => item.boq, { cascade: true })
    items: BOQItem[];

    @Column({ type: 'varchar', nullable: true })
    createdBy: string;

    @Column({ type: 'varchar', nullable: true })
    approvedBy: string | null;

    @Column({ type: 'timestamp', nullable: true })
    approvedAt: Date | null;

    @Column({ type: 'text', nullable: true })
    rejectionReason: string | null;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
