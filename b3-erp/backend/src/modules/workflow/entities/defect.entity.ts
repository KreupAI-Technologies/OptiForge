import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { QualityGate } from './quality-gate.entity';

@Entity('defects')
@Index(['projectId', 'status'])
@Index(['severity'])
export class Defect {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', nullable: true })
    qualityGateId: string;

    @Column()
    @Index()
    projectId: string;

    @Column()
    severity: 'critical' | 'major' | 'minor';

    @Column({ type: 'text' })
    description: string;

    @Column({ type: 'varchar', nullable: true })
    location: string;

    @Column({ type: 'varchar', nullable: true })
    assignedTo: string; // user ID

    @Column({ default: 'open' })
    @Index()
    status: 'open' | 'in_rework' | 'resolved' | 'closed' | 'rejected';

    @Column({ type: 'simple-array', nullable: true })
    photos: string[]; // Array of S3 URLs

    @Column({ type: 'text', nullable: true })
    resolutionNotes: string;

    @Column({ type: 'timestamp', nullable: true })
    resolvedAt: Date;

    @Column({ type: 'varchar', nullable: true })
    resolvedBy: string;

    @Column({ type: 'jsonb', nullable: true })
    metadata: Record<string, any>;

    @ManyToOne(() => QualityGate, (gate) => gate.defects, { nullable: true })
    @JoinColumn({ name: 'qualityGateId' })
    qualityGate: QualityGate;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
