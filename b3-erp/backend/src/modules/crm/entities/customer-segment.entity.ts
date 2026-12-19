import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('crm_customer_segments')
export class CustomerSegment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', nullable: true })
  companyId: string;

  @Column()
  name: string;

  @Column({ type: 'text', nullable: true })
  description: string;

  /** Rules `{ field, operator, value }` (engines/segment-criteria); older rows may hold free-text strings. */
  @Column({ type: 'jsonb', nullable: true })
  criteria: Array<{ field: string; operator: string; value: string } | string>;

  // Stored counts below are not maintained: CustomerSegmentService measures them on read.

  @Column({ type: 'int', default: 0 })
  customerCount: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  totalRevenue: number;

  @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
  avgLifetimeValue: number;

  @Column({ type: 'decimal', precision: 8, scale: 2, default: 0 })
  growthRate: number;

  @Column({ type: 'varchar', default: 'blue' })
  color: string;

  @Column({ type: 'varchar', default: 'active' })
  status: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
