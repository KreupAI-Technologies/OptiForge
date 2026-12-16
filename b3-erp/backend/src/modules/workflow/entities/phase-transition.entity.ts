
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Index } from 'typeorm';

@Entity('phase_transitions')
export class PhaseTransition {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    @Index()
    projectId: string;

    @Column({ type: 'varchar', nullable: true })
    fromPhase: number;

    @Column()
    toPhase: number;

    @Column({ type: 'varchar', nullable: true })
    fromStep: string;

    @Column({ type: 'varchar', nullable: true })
    toStep: string;

    @Column()
    transitionType: string;

    @Column({ type: 'varchar', nullable: true })
    triggeredBy: string;

    @Column('jsonb', { nullable: true })
    conditionsMet: any;

    @Column('jsonb', { nullable: true })
    metadata: any;

    @CreateDateColumn()
    @Index()
    triggeredAt: Date;
}
