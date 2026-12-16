import { Entity, Column, PrimaryGeneratedColumn, ManyToOne, JoinColumn, Index } from 'typeorm';
import { QualityGate } from './quality-gate.entity';

@Entity('quality_gate_items')
export class QualityGateItem {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    qualityGateId: string;

    @Column({ type: 'text' })
    itemDescription: string;

    @Column({ type: 'varchar', nullable: true })
    passed: boolean;

    @Column({ type: 'text', nullable: true })
    comments: string;

    @Column({ type: 'simple-array', nullable: true })
    photos: string[]; // Array of S3 URLs

    @Column({ type: 'jsonb', nullable: true })
    metadata: Record<string, any>;

    @ManyToOne(() => QualityGate, (gate) => gate.items, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'qualityGateId' })
    qualityGate: QualityGate;
}
