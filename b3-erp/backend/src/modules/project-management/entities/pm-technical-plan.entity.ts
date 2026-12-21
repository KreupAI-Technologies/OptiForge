import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export interface ShutterSpecsDoc {
  glass: { type: string; thickness: string; finish: string; notes: string };
  wood: { core: string; finish: string; edgeBand: string; notes: string };
  stone: { material: string; thickness: string; edgeProfile: string; notes: string };
  metal: { material: string; gauge: string; finish: string; notes: string };
}

export interface DrawingPlanDoc {
  complexity: 'Low' | 'Medium' | 'High' | 'Complex';
  resources: number;
  startDate: string;
  estimatedDays: number;
  completionDate: string;
  confirmedBy: string | null;
  confirmedAt: string;
}

/**
 * Technical-design decisions of one project (step 3): shutter material specs
 * and the confirmed production-drawing plan. One row per project.
 */
@Entity('pm_technical_plans')
@Index('UQ_pm_technical_plans_company_project', ['companyId', 'projectId'], { unique: true })
export class PmTechnicalPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 36 })
  companyId: string;

  @Column({ type: 'varchar', length: 36 })
  projectId: string;

  @Column({ type: 'jsonb', nullable: true })
  shutterSpecs: ShutterSpecsDoc | null;

  @Column({ type: 'jsonb', nullable: true })
  drawingPlan: DrawingPlanDoc | null;

  /** Project task that schedules the drawing work (created on confirm). */
  @Column({ type: 'varchar', length: 36, nullable: true })
  drawingTaskId: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  updatedBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
