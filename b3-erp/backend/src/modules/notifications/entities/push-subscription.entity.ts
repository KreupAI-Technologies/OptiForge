import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/**
 * A browser (Web Push) subscription of one signed-in user. The endpoint is the
 * push service URL the browser handed out; p256dh/auth encrypt the payload.
 */
@Entity('notification_push_subscriptions')
@Index('UQ_notification_push_subscriptions_endpoint', ['endpoint'], { unique: true })
export class PushSubscriptionEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index('IDX_notification_push_subscriptions_company')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @Index('IDX_notification_push_subscriptions_user')
  @Column({ type: 'varchar', length: 36 })
  userId: string;

  @Column({ type: 'text' })
  endpoint: string;

  @Column({ type: 'varchar', length: 255 })
  p256dh: string;

  @Column({ type: 'varchar', length: 255 })
  auth: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  userAgent: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  lastSuccessAt: Date | null;

  @Column({ type: 'int', default: 0 })
  failureCount: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
