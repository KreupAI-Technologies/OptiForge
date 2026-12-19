import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, Index } from 'typeorm';
import { Project } from './project.entity';

export enum DiscrepancyType {
    BOQ_VS_DWG = 'BOQ_VS_DWG',
    DWG_VS_SITE = 'DWG_VS_SITE',
    SPEC_MISMATCH = 'SPEC_MISMATCH',
}

export enum DiscrepancyStatus {
    OPEN = 'OPEN',
    RESOLVED = 'RESOLVED',
    ARCHIVED = 'ARCHIVED',
}

export enum DiscrepancySeverity {
    LOW = 'LOW',
    MEDIUM = 'MEDIUM',
    HIGH = 'HIGH',
    CRITICAL = 'CRITICAL',
}

@Entity('discrepancy_logs')
export class DiscrepancyLog {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    projectId: string;

    @ManyToOne(() => Project, { onDelete: 'CASCADE' })
    project: Project;

    @Column({
        type: 'enum',
        enum: DiscrepancyType,
    })
    type: DiscrepancyType;

    /** Short headline; detection-created rows leave it empty. */
    @Column({ type: 'varchar', length: 200, nullable: true })
    title: string | null;

    @Column('text')
    description: string;

    /** Who logged it (signed-in user); null for automatic detection. */
    @Column({ type: 'varchar', nullable: true })
    reportedBy: string | null;

    @Column({
        type: 'enum',
        enum: DiscrepancyStatus,
        default: DiscrepancyStatus.OPEN,
    })
    status: DiscrepancyStatus;

    @Column({
        type: 'enum',
        enum: DiscrepancySeverity,
        default: DiscrepancySeverity.MEDIUM,
    })
    severity: DiscrepancySeverity;

    @Column({ type: 'varchar', nullable: true })
    resolvedBy: string;

    @Column({ type: 'timestamp', nullable: true })
    resolvedAt: Date;

    @Column('text', { nullable: true })
    resolutionNotes: string;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
