import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * TrainingEnrollment (orphan-endpoint build)
 * Backs hr/training-enrollments. ADDITIVE ONLY.
 */
@Entity('hr_training_enrollments')
@Index('IDX_hr_training_enrollments_companyId', ['companyId'])
@Index('IDX_hr_training_enrollments_program', ['companyId', 'programId'])
export class TrainingEnrollment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  companyId: string;

  @Column({ type: 'varchar', nullable: true })
  employeeId: string;
  @Column({ type: 'varchar', nullable: true })
  employeeName: string;
  @Column({ type: 'varchar', nullable: true })
  programCode: string;
  @Column({ type: 'varchar', nullable: true })
  programTitle: string;
  @Column({ type: 'varchar', nullable: true })
  category: string;
  @Column({ type: 'varchar', nullable: true })
  startDate: string;
  @Column({ type: 'varchar', nullable: true })
  endDate: string;
  @Column({ type: 'numeric', precision: 8, scale: 2, nullable: true })
  duration: number;
  @Column({ type: 'int', default: 0 })
  progress: number;
  @Column({ type: 'int', default: 0 })
  attendance: number;
  @Column({ type: 'varchar', nullable: true })
  instructor: string;
  @Column({ type: 'varchar', nullable: true })
  location: string;
  @Column({ type: 'varchar', nullable: true })
  mode: string;
  @Column({ type: 'boolean', default: false })
  certification: boolean;
  @Column({ type: 'varchar', default: 'upcoming' })
  status: string;

  /** GAP-23 training workflow: which program / batch the seat is held on (text: shared with the Prisma model). */
  @Column({ type: 'text', nullable: true })
  programId: string | null;
  @Column({ type: 'text', nullable: true })
  scheduleId: string | null;
  @Column({ type: 'text', nullable: true })
  employeeCode: string | null;
  @Column({ type: 'text', nullable: true })
  department: string | null;
  @Column({ type: 'text', nullable: true })
  justification: string | null;
  @Column({ type: 'numeric', precision: 5, scale: 2, nullable: true })
  score: number | null;
  @Column({ type: 'boolean', nullable: true })
  passed: boolean | null;
  @Column({ type: 'varchar', nullable: true })
  certificateId: string | null;
  @Column({ type: 'varchar', nullable: true })
  decidedBy: string | null;
  @Column({ type: 'timestamp', nullable: true })
  decidedAt: Date | null;
  @Column({ type: 'text', nullable: true })
  decisionNote: string | null;
  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
