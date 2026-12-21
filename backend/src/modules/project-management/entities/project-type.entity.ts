import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

export enum ProjectTypeStatus {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

@Unique('UQ_project_types_company_code', ['companyId', 'code'])
@Entity('project_types')
export class ProjectTypeEntity {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 50 })
  code: string;

  @Column({ length: 100 })
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', nullable: true })
  icon: string;

  @Column({ length: 20, nullable: true })
  color: string;

  @Column({ type: 'int', default: 0 })
  sortOrder: number;

  @Column({ default: true })
  requiresBudget: boolean;

  @Column({ default: true })
  requiresTimeline: boolean;

  @Column({ default: false })
  isRecurring: boolean;

  @Column({ type: 'int', nullable: true })
  defaultDurationDays: number;

  @Column({ type: 'simple-array', nullable: true })
  requiredMilestones: string[];

  @Column({
    type: 'enum',
    enum: ProjectTypeStatus,
    default: ProjectTypeStatus.ACTIVE,
  })
  status: ProjectTypeStatus;

  @Column({ default: true })
  isSystem: boolean;

  @Column({ nullable: true, length: 100 })
  createdBy: string;

  @Column({ nullable: true, length: 100 })
  updatedBy: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
