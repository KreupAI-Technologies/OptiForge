import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, Unique, Index } from 'typeorm';

/**
 * A "like" placed by a user on a CRM activity record. One row per
 * (activity, user); toggling a like inserts or deletes the row. The activity's
 * aggregate `likeCount` is derived from these rows.
 */
@Entity('crm_activity_likes')
@Unique('UQ_crm_activity_like_activity_user', ['activityId', 'userId'])
export class CrmActivityLike {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar' })
  activityId: string;

  @Column({ type: 'varchar' })
  userId: string;

  @CreateDateColumn()
  createdAt: Date;
}
