import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index, Unique } from 'typeorm';

@Unique('UQ_after_sales_spare_parts_company_partNumber', ['companyId', 'partNumber'])
@Entity('after_sales_spare_parts')
export class SparePart {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ length: 50 })
    partNumber: string;

    @Column({ length: 255 })
    name: string;

    @Column({ type: 'text', nullable: true })
    description: string;

    @Column({ length: 100, nullable: true })
    category: string;

    @Column({ type: 'decimal', precision: 15, scale: 2, default: 0 })
    price: number;

    /**
     * Legacy after-sales stock count. No longer moved or shown: stock lives in
     * the inventory ledger under the linked item (itemId).
     */
    @Column({ type: 'int', default: 0 })
    stockLevel: number;

    /** The inventory item (items.id) this part is stocked and issued as. */
    @Column({ type: 'varchar', length: 36, nullable: true })
    itemId: string | null;

    @Column({ type: 'varchar', length: 100, nullable: true })
    itemCode: string | null;

    @Column({ type: 'varchar', length: 255, nullable: true })
    itemName: string | null;

    @Column({ type: 'varchar', nullable: true })
    imageUrl: string;

    @Column({ type: 'simple-array', nullable: true })
    compatibility: string[];

    @Column({ type: 'int', default: 0 })
    leadTimeDays: number;

    @Column({ default: true })
    isActive: boolean;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
