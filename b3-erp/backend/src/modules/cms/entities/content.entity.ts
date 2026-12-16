import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Index, Unique } from 'typeorm';

export enum ContentStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
  SCHEDULED = 'scheduled',
}

export enum ContentType {
  BLOG_POST = 'blog_post',
  PAGE = 'page',
  ANNOUNCEMENT = 'announcement',
  CASE_STUDY = 'case_study',
  DOCUMENTATION = 'documentation',
}

@Unique('UQ_cms_contents_company_slug', ['companyId', 'slug'])
@Entity('cms_contents')
export class Content {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 255 })
  title: string;

  @Column({ length: 255})
  slug: string;

  @Column({ type: 'text', nullable: true })
  excerpt: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'jsonb', nullable: true })
  contentJson: Record<string, unknown>;

  @Column({
    type: 'enum',
    enum: ContentType,
    default: ContentType.BLOG_POST,
  })
  type: ContentType;

  @Column({
    type: 'enum',
    enum: ContentStatus,
    default: ContentStatus.DRAFT,
  })
  status: ContentStatus;

  @Column({ type: 'varchar', nullable: true })
  featuredImage: string;

  @Column({ type: 'simple-array', nullable: true })
  tags: string[];

  @Column({ type: 'varchar', nullable: true })
  categoryId: string;

  @Column({ type: 'varchar', nullable: true })
  authorId: string;

  @Column({ type: 'varchar', nullable: true })
  authorName: string;

  // SEO Fields
  @Column({ length: 160, nullable: true })
  metaTitle: string;

  @Column({ length: 320, nullable: true })
  metaDescription: string;

  @Column({ type: 'simple-array', nullable: true })
  metaKeywords: string[];

  @Column({ type: 'varchar', nullable: true })
  canonicalUrl: string;

  @Column({ default: true })
  indexable: boolean;

  // Publishing
  @Column({ type: 'timestamp', nullable: true })
  publishedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  scheduledAt: Date;

  // Analytics
  @Column({ default: 0 })
  viewCount: number;

  @Column({ default: 0 })
  shareCount: number;

  // Versioning
  @Column({ default: 1 })
  version: number;

  @Column({ type: 'varchar', nullable: true })
  parentVersionId: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
