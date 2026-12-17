import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  UpdateDateColumn,
} from 'typeorm';

@Entity('crm_activity_records')
@Index('IDX_crm_activity_records_related', ['relatedType', 'relatedId'])
@Index('IDX_crm_activity_records_customer', ['customerId'])
export class ActivityRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: true })
  companyId: string;

  // call | task | email | meeting
  @Column({ type: 'varchar', default: 'task' })
  type: string;

  @Column()
  subject: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  @Column({ type: 'varchar', default: 'pending' })
  status: string;

  @Column({ type: 'varchar', default: 'medium' })
  priority: string;

  @Column({ type: 'varchar', nullable: true })
  relatedTo: string;

  @Column({ type: 'varchar', nullable: true })
  relatedType: string;

  /** Id of the lead / opportunity / customer this activity is about. */
  @Column({ type: 'varchar', nullable: true })
  relatedId: string;

  /** CRM contact (crm_contacts.id) the activity was with, when known. */
  @Column({ type: 'varchar', nullable: true })
  contactId: string;

  @Column({ type: 'varchar', nullable: true })
  contactName: string;

  /**
   * Customer the activity concerns, also when relatedType is another record
   * (an opportunity of that customer), so the Customer 360 timeline finds it.
   */
  @Column({ type: 'varchar', nullable: true })
  customerId: string;

  @Column({ type: 'varchar', nullable: true })
  assignedTo: string;

  @Column({ type: 'timestamp', nullable: true })
  dueDate: Date;

  @Column({ type: 'timestamp', nullable: true })
  scheduledAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date;

  @Column({ type: 'int', nullable: true })
  durationMinutes: number;

  @Column({ type: 'varchar', nullable: true })
  outcome: string;

  @Column({ type: 'varchar', nullable: true })
  direction: string;

  @Column({ type: 'varchar', nullable: true })
  location: string;

  @Column({ type: 'varchar', nullable: true })
  meetingLink: string;

  @Column({ type: 'simple-array', nullable: true })
  tags: string[];

  @Column({ name: 'like_count', type: 'int', default: 0 })
  likeCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
