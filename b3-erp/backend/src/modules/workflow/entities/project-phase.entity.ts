
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('project_phases')
export class ProjectPhase {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    @Index()
    projectId: string;

    @Column({ default: 1 })
    currentPhase: number;

    @Column({ type: 'varchar', nullable: true })
    currentStep: string;

    @Column({ default: 'active' })
    status: string;

    @Column('jsonb', { nullable: true })
    blockingReasons: any;

    @Column('jsonb', { nullable: true })
    metadata: any;

    @Column({ type: 'date', nullable: true })
    targetCompletionDate: Date;

    @Column({ type: 'date', nullable: true })
    actualCompletionDate: Date;

    @Column({ type: 'varchar', nullable: true })
    createdBy: string;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
