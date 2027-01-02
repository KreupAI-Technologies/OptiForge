import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ExtraFields } from '../../../common/validation/extra-fields';

@ExtraFields('description', 'milestoneCategory', 'isCritical', 'dependencyType', 'lagDays')
@Entity('pm_schedule_tasks')
export class PmScheduleTaskEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'varchar', default: 'default' })
  companyId: string;

  @Column({ type: 'varchar', nullable: true })
  name: string;

  @Column({ name: 'start_date', type: 'varchar', nullable: true })
  startDate: string;

  @Column({ name: 'end_date', type: 'varchar', nullable: true })
  endDate: string;

  @Column({ type: 'int', default: 0 })
  progress: number;

  @Column({ type: 'varchar', nullable: true })
  assignee: string;

  @Column({ type: 'jsonb', nullable: true })
  dependencies: any;

  @Column({ type: 'varchar', nullable: true })
  phase: string;

  @Column({ type: 'varchar', default: 'Not Started' })
  status: string;

  /** Planned dates when the schedule was last baselined. */
  @Column({ name: 'baseline_start', type: 'varchar', nullable: true })
  baselineStart: string;

  @Column({ name: 'baseline_end', type: 'varchar', nullable: true })
  baselineEnd: string;

  @Column({ name: 'baselined_at', type: 'timestamp', nullable: true })
  baselinedAt: Date;

  @Column({ name: 'baselined_by', type: 'varchar', nullable: true })
  baselinedBy: string;

  /** Fields without a column of their own, see ExtraFields. */
  @Column({ type: 'jsonb', nullable: true })
  details: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
