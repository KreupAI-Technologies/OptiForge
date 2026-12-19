
import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { BOQ } from './boq.entity';
import { Item } from '../../core/entities/item.entity';

@Entity('boq_items')
export class BOQItem {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => BOQ, boq => boq.items, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'boqId' })
    boq: BOQ;

    @Column({ type: 'varchar', nullable: true })
    itemId: string;

    @ManyToOne(() => Item, { nullable: true })
    @JoinColumn({ name: 'itemId' })
    item: Item;

    @Column({ type: 'varchar', nullable: true })
    itemCode: string;

    @Column({ type: 'varchar', nullable: true })
    itemName: string;

    @Column()
    description: string;

    @Column()
    quantity: number;

    @Column()
    unit: string;

    @Column('decimal', { precision: 10, scale: 2 })
    rate: number;

    @Column('decimal', { precision: 10, scale: 2 })
    amount: number;

    @Column({ type: 'varchar', nullable: true })
    category: string; // e.g., 'material', 'labor', 'overhead'

    @Column({ type: 'varchar', nullable: true })
    specifications: string;

    /** Quantity counted on the drawing at the last BOQ-vs-drawing check. */
    @Column('decimal', { precision: 12, scale: 2, nullable: true })
    drawingQty: number | null;

    @Column('text', { nullable: true })
    drawingCheckNotes: string | null;

    @Column({ type: 'timestamp', nullable: true })
    drawingCheckedAt: Date | null;

    @Column({ type: 'varchar', nullable: true })
    drawingCheckedBy: string | null;
}
