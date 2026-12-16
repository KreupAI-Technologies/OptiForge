
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('workflow_rules')
export class WorkflowRule {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    name: string;

    @Column({ type: 'varchar', nullable: true })
    description: string;

    @Column('jsonb')
    conditions: any[];

    @Column('jsonb')
    actions: any[];

    @Column({ default: 0 })
    priority: number;

    @Column({ default: true })
    enabled: boolean;

    @Column({ type: 'varchar', nullable: true })
    triggerEvent: string; // Event that triggers this rule evaluation

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
