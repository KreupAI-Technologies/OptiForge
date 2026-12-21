import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('as_troubleshooting_guides')
export class TroubleshootingGuide {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 300 })
  title: string;

  @Column({ length: 100, default: 'General' })
  category: string;

  @Column({ length: 20, default: 'medium' })
  difficulty: string;

  @Column({ length: 100, nullable: true })
  estimatedTime: string;

  @Column({ type: 'text', nullable: true })
  symptom: string;

  /** Solution steps, in order. */
  @Column({ type: 'jsonb', nullable: true })
  steps: string[];

  @Column({ type: 'jsonb', nullable: true })
  symptoms: string[] | null;

  @Column({ type: 'jsonb', nullable: true })
  causes: string[] | null;

  @Column({ type: 'jsonb', nullable: true })
  relatedProducts: string[] | null;

  @Column({ type: 'int', nullable: true })
  timeEstimateMinutes: number | null;

  @Column({ default: false })
  requiresService: boolean;

  @Column({ type: 'int', default: 0 })
  unhelpful: number;

  @Column({ type: 'int', default: 0 })
  views: number;

  @Column({ type: 'int', default: 0 })
  helpful: number;

  @Column({ type: 'numeric', precision: 4, scale: 2, default: 0 })
  successRate: number;

  @Column({ length: 20, default: 'published' })
  status: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
