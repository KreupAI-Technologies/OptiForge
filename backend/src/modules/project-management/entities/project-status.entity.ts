import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

export enum ProjectStatusState {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
}

@Unique('UQ_project_statuses_company_code', ['companyId', 'code'])
@Entity('project_statuses')
export class ProjectStatusEntity {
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

  @Column({ length: 20, nullable: true })
  color: string;

  @Column({ type: 'int', default: 0 })
  sequenceOrder: number;

  @Column({ default: false })
  isFinal: boolean;

  @Column({ default: false })
  isDefault: boolean;

  @Column({ default: false })
  allowTimeLogging: boolean;

  @Column({ default: true })
  allowTaskCreation: boolean;

  @Column({ default: true })
  allowBudgetModification: boolean;

  @Column({
    type: 'enum',
    enum: ProjectStatusState,
    default: ProjectStatusState.ACTIVE,
  })
  status: ProjectStatusState;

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
