import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, OneToMany, Index } from 'typeorm';
import { Project } from '../../project/entities/project.entity';
import { PackagingItem } from './packaging-item.entity';

export enum CrateStatus {
    OPEN = 'open',
    SEALED = 'sealed',
    DISPATCHED = 'dispatched',
}

@Entity('packaging_crates')
export class PackagingCrate {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'project_id' })
    projectId: string;

    @ManyToOne(() => Project)
    @JoinColumn({ name: 'project_id' })
    project: Project;

    @Column({ name: 'crate_number' })
    crateNumber: string;

    @Column({ type: 'varchar', nullable: true })
    dimensions: string;

    @Column({ name: 'actual_weight', type: 'decimal', precision: 10, scale: 2, default: 0 })
    actualWeight: number;

    @Column({ name: 'design_weight', type: 'decimal', precision: 10, scale: 2, default: 0 })
    designWeight: number;

    @Column({
        type: 'enum',
        enum: CrateStatus,
        default: CrateStatus.OPEN,
    })
    status: CrateStatus;

    @Column({ name: 'qr_code', type: 'varchar', nullable: true })
    qrCode: string;

    @OneToMany(() => PackagingItem, item => item.crate)
    items: PackagingItem[];

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
