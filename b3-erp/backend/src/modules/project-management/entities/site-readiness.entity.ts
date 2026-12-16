import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { Project } from '../../project/entities/project.entity';

export enum ReadinessStatus {
    READY = 'ready',
    NOT_READY = 'not_ready',
    WAITING = 'waiting',
}

@Entity('site_readiness')
export class SiteReadiness {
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

    @Column()
    item: string; // e.g., "Electrical Power Availability", "Floor Levelling"

    @Column({
        type: 'enum',
        enum: ReadinessStatus,
        default: ReadinessStatus.WAITING,
    })
    status: ReadinessStatus;

    @Column({ name: 'verified_by', type: 'varchar', nullable: true })
    verifiedBy: string;

    @Column({ type: 'jsonb', nullable: true })
    photos: string[];

    @Column({ type: 'text', nullable: true })
    notes: string;

    @CreateDateColumn({ name: 'created_at' })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at' })
    updatedAt: Date;
}
