import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Training planned for an agent on a skill. Completing it records the skill
 * at the target level on the agent's skills matrix.
 */
@Entity('support_training_plans')
@Index('IDX_support_training_plans_company_agent', ['companyId', 'agentId'])
export class SupportTrainingPlan {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  companyId: string;

  @Column()
  agentId: string;

  @Column()
  agentName: string;

  @Column()
  skill: string;

  @Column({ type: 'varchar', nullable: true })
  category: string | null;

  @Column({ type: 'varchar', default: 'Intermediate' })
  targetLevel: string;

  @Column({ type: 'date', nullable: true })
  dueDate: string | null;

  /** Planned | In Progress | Completed | Cancelled */
  @Column({ type: 'varchar', default: 'Planned' })
  status: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', nullable: true })
  certification: string | null;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
