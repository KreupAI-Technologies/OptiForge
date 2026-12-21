import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
  Unique,
} from 'typeorm';

// Net-new orphan settings entity backing /production/die-tool-assets.
// Dies and tools master (the old in-memory DiesToolsService mock was removed).
@Unique('UQ_production_die_tool_assets_company_assetCode', ['companyId', 'assetCode'])
@Entity('production_die_tool_assets')
export class DieToolAsset {
  /** Owning company; set from the signed-in user, filtered on every read (GAP-32). */
  @Index()
  @Column({ type: 'varchar', length: 36, nullable: true })
  companyId: string | null;

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'asset_code' })
  assetCode: string;

  @Column()
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'Tool' })
  type: string;

  @Column({ type: 'varchar', length: 20, default: 'Available' })
  status: string;

  @Column({ name: 'life_used', type: 'int', default: 0 })
  lifeUsed: number;

  @Column({ name: 'max_life', type: 'int', default: 0 })
  maxLife: number;

  @Column({ type: 'varchar', nullable: true })
  location: string | null;

  @Column({ name: 'current_work_order', type: 'varchar', nullable: true })
  currentWorkOrder: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
