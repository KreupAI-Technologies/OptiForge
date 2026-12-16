
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity('notification_templates')
@Index(['companyId', 'code', 'channel'], { unique: true })
export class NotificationTemplate {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column()
    code: string; // e.g., 'APPROVAL_REQUESTED', 'ORDER_CONFIRMED'

    @Column()
    channel: 'email' | 'sms' | 'push' | 'in_app';

    @Column({ type: 'varchar', nullable: true })
    subjectTemplate: string; // Handlebars or simple string replacement

    @Column({ type: 'text' })
    bodyTemplate: string;

    @Column({ default: true })
    isActive: boolean;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
