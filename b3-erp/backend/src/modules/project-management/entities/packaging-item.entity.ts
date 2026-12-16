import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, Index } from 'typeorm';
import { PackagingCrate } from './packaging-crate.entity';
import { Item } from '../../core/entities/item.entity';

@Entity('packaging_items')
export class PackagingItem {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'crate_id' })
    crateId: string;

    @ManyToOne(() => PackagingCrate, crate => crate.items)
    @JoinColumn({ name: 'crate_id' })
    crate: PackagingCrate;

    @Column({ name: 'item_id' })
    itemId: string;

    @ManyToOne(() => Item)
    @JoinColumn({ name: 'item_id' })
    item: Item;

    @Column({ type: 'decimal', precision: 10, scale: 2 })
    quantityPacked: number;
}
