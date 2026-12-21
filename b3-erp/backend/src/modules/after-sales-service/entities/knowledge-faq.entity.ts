import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

@Entity('as_knowledge_faqs')
export class KnowledgeFaq {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 500 })
  question: string;

  @Column({ type: 'text' })
  answer: string;

  @Column({ length: 100, default: 'General' })
  category: string;

  @Column({ type: 'int', default: 0 })
  helpful: number;

  @Column({ type: 'int', default: 0 })
  unhelpful: number;

  @Column({ type: 'int', default: 0 })
  views: number;

  @Column({ default: false })
  featured: boolean;

  /** active (published) | inactive (draft / withdrawn). */
  @Column({ length: 20, default: 'active' })
  status: string;

  @Column({ type: 'varchar', length: 150, nullable: true })
  author: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
