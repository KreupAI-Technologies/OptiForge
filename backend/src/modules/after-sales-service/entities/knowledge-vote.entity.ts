import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/**
 * One reader's "was this helpful?" answer on an after-sales knowledge item
 * (article, FAQ or troubleshooting guide). One row per user and item; voting
 * again changes the answer. The helpful / unhelpful counters on the item are
 * recounted from these rows.
 */
@Entity('after_sales_knowledge_votes')
@Index('UQ_after_sales_knowledge_votes_item_user', ['companyId', 'itemType', 'itemId', 'userId'], {
  unique: true,
})
export class KnowledgeVote {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Owning company; set from the signed-in user. */
  @Index('IDX_after_sales_knowledge_votes_company')
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  /** article | faq | guide */
  @Column({ type: 'varchar', length: 20 })
  itemType: string;

  @Column({ type: 'uuid' })
  itemId: string;

  @Column({ type: 'varchar', length: 64 })
  userId: string;

  @Column()
  helpful: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
