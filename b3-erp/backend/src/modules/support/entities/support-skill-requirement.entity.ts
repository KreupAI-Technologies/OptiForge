import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** How many agents the support team needs with a skill; the gap is measured against the skills matrix. */
@Entity('support_skill_requirements')
@Index('IDX_support_skill_requirements_company', ['companyId'])
export class SupportSkillRequirement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  companyId: string;

  @Column()
  skill: string;

  @Column({ type: 'varchar', nullable: true })
  category: string | null;

  @Column({ type: 'int', default: 1 })
  requiredAgents: number;

  /** Lowest level that counts towards the requirement. */
  @Column({ type: 'varchar', default: 'Intermediate' })
  minimumLevel: string;

  @Column({ type: 'varchar', default: 'Medium' })
  priority: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
